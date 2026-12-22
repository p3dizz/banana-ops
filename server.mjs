import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { WEAPONS } from './src/config.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8' };
export const server = http.createServer((req, res) => {
  let requested;
  try { requested = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  if (requested === '/api/health') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, rooms: rooms.size })); return; }
  const file = path.resolve(root, '.' + (requested === '/' ? '/index.html' : requested));
  const relative = path.relative(root, file);
  const allowed = relative === 'index.html' || relative === 'style.css' || relative === '.nojekyll' || relative.startsWith('src' + path.sep) || relative.startsWith('vendor' + path.sep) || relative.startsWith('node_modules' + path.sep + 'three' + path.sep + 'build' + path.sep);
  if (!allowed || relative.startsWith('..') || path.isAbsolute(relative)) { res.writeHead(403).end('Forbidden'); return; }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  });
});

const rooms = new Map();
let nextId = 1;
const send = (ws, data) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); };
const broadcast = (room, data, except) => { for (const p of room.players.values()) if (p.ws !== except) send(p.ws, data); };
const finiteArray = (a, size) => Array.isArray(a) && a.length === size && a.every(n => Number.isFinite(n) && Math.abs(n) < 10000);
const publicPlayer = p => ({ id: p.id, name: p.name, team: p.team, hp: p.hp, kills: p.kills, deaths: p.deaths, position: p.position, yaw: p.yaw, skin: p.skin });
export const wss = new WebSocketServer({ server, maxPayload: 8192 });
wss.on('connection', ws => {
  let room, player, windowStart = Date.now(), messages = 0;
  ws.on('message', raw => {
    const now = Date.now();
    if (now - windowStart > 1000) { windowStart = now; messages = 0; }
    if (++messages > 90) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.type === 'join' && !room) {
      const code = String(m.code || '').trim().toUpperCase();
      if (code) {
        room = rooms.get(code);
        if (!room) { send(ws, { type: 'error', message: 'Комната не найдена' }); return; }
        if (room.players.size >= 12) { room = null; send(ws, { type: 'error', message: 'Комната заполнена' }); return; }
      } else {
        let id; do { id = Math.random().toString(36).slice(2, 7).toUpperCase(); } while (rooms.has(id));
        room = { code: id, players: new Map(), endsAt: now + 300000, scores: [0, 0], ended: false };
        rooms.set(id, room);
      }
      const id = String(nextId++);
      const count = [...room.players.values()].filter(p => p.team === 0).length;
      const team = count <= room.players.size / 2 ? 0 : 1;
      player = { id, ws, name: String(m.name || 'Боец').slice(0, 18), team, hp: 100, kills: 0, deaths: 0, position: [team ? 55 : -55, 2, 0], yaw: 0, skin: Number(m.skin) % 4 || 0, lastShot: 0, lastState: now, diedAt: 0 };
      room.players.set(id, player);
      send(ws, { type: 'welcome', id, code: room.code, team, endsAt: room.endsAt, scores: room.scores, players: [...room.players.values()].map(publicPlayer) });
      broadcast(room, { type: 'joined', player: publicPlayer(player) }, ws);
      return;
    }
    if (!player || !room || room.ended) return;
    if (m.type === 'state' && finiteArray(m.position, 3) && Number.isFinite(m.yaw)) {
      const elapsed = Math.min(1, (now - player.lastState) / 1000);
      const distance = Math.hypot(...m.position.map((v, i) => v - player.position[i]));
      if (distance > 8 + elapsed * 65 || Math.abs(m.position[0]) > 123 || Math.abs(m.position[2]) > 123 || m.position[1] < -5 || m.position[1] > 100) return;
      player.position = m.position; player.yaw = m.yaw; player.lastState = now;
      const hands = finiteArray(m.hands, 6) ? m.hands : null;
      broadcast(room, { type: 'state', id: player.id, position: player.position, yaw: player.yaw, hands, weapon: Math.max(0, Math.min(8, m.weapon | 0)) }, ws);
    }
    if (m.type === 'shot' && player.hp > 0) {
      const gun = WEAPONS[m.weapon | 0];
      if (!gun || now - player.lastShot < gun.interval * 850) return;
      player.lastShot = now;
      broadcast(room, { type: 'shot', id: player.id, weapon: m.weapon, end: finiteArray(m.end, 3) ? m.end : player.position }, ws);
      const target = room.players.get(String(m.target));
      if (!target || target.hp <= 0 || target.team === player.team) return;
      if (Math.hypot(...target.position.map((v, i) => v - player.position[i])) > gun.range + 5) return;
      target.hp = Math.max(0, target.hp - gun.damage);
      if (target.hp === 0) {
        target.deaths++; target.diedAt = now; player.kills++; room.scores[player.team]++;
        broadcast(room, { type: 'kill', killer: player.name, victim: target.name, killerId: player.id });
      }
      broadcast(room, { type: 'health', id: target.id, hp: target.hp, attacker: player.id, scores: room.scores });
    }
    if (m.type === 'respawn' && player.hp === 0 && now - player.diedAt > 3500) {
      player.hp = 100; player.position = [player.team ? 55 : -55, 2, (Math.random() - .5) * 12]; player.lastState = now;
      broadcast(room, { type: 'respawn', player: publicPlayer(player) });
    }
  });
  ws.on('close', () => {
    if (!room || !player) return;
    room.players.delete(player.id);
    broadcast(room, { type: 'left', id: player.id });
    if (!room.players.size) rooms.delete(room.code);
  });
});
const interval = setInterval(() => {
  for (const room of rooms.values()) {
    if (!room.ended && (Date.now() > room.endsAt || Math.max(...room.scores) >= 30)) {
      room.ended = true;
      broadcast(room, { type: 'end', scores: room.scores, players: [...room.players.values()].map(publicPlayer) });
    }
  }
}, 1000);
interval.unref();
const port = Number(process.env.PORT) || 3000;
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) server.listen(port, '0.0.0.0', () => console.log(`BANANA OPS: http://localhost:${port}\nLAN: http://<your-PC-IP>:${port} (PC). VR requires HTTPS or localhost.`));
