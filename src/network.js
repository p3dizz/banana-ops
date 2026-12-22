import * as THREE from 'three';
import { makeTrooper, animateTrooper } from './models.js';

export class Network {
  constructor(game) { this.game = game; this.players = new Map(); this.connected = false; this.socket = null; this.timer = 0; this.code = ''; this.id = null; this.endsAt = 0; }
  connect(code = '') {
    if (location.hostname.endsWith('github.io')) {
      return Promise.reject(new Error('Сетевая комната отключена в статической версии GitHub Pages. Запусти локальный сервер для WebSocket-мультиплеера.'));
    }
    if (this.socket) this.disconnect();
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`); this.socket = socket;
      const timeout = setTimeout(() => { reject(new Error('Сервер не ответил')); socket.close(); }, 7000);
      socket.onopen = () => socket.send(JSON.stringify({ type: 'join', code, name: this.game.profile.name, skin: this.game.profile.skin }));
      socket.onerror = () => { clearTimeout(timeout); reject(new Error('Нет соединения с сервером')); };
      socket.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.type === 'welcome') {
          clearTimeout(timeout); this.connected = true; this.id = m.id; this.code = m.code; this.endsAt = m.endsAt;
          this.game.start({ mode: 'tdm', team: m.team, network: true });
          for (const p of m.players) if (p.id !== this.id) this.add(p);
          this.game.rules.scores = m.scores; resolve(m.code);
        } else if (m.type === 'error') { clearTimeout(timeout); reject(new Error(m.message)); socket.close(); }
        else this.message(m);
      };
      socket.onclose = () => {
        clearTimeout(timeout); if (this.socket !== socket) return;
        const wasConnected = this.connected; this.connected = false;
        if (wasConnected && this.game.running) { this.game.ui.toast('Связь с комнатой потеряна. Возврат в штаб.'); this.game.returnToMenu(); }
      };
    });
  }
  add(data) {
    if (this.players.has(data.id)) return;
    const model = makeTrooper(data.skin, data.team); this.game.scene.add(model);
    const p = { ...data, remote: true, model, position: new THREE.Vector3(...data.position), target: new THREE.Vector3(...data.position), velocity: new THREE.Vector3(), targetYaw: data.yaw, deadTime: 0 };
    model.position.copy(p.position); this.players.set(data.id, p);
  }
  message(m) {
    const g = this.game, p = this.players.get(m.id);
    if (m.type === 'joined') { this.add(m.player); g.ui.toast(`${m.player.name} подключился`); }
    if (m.type === 'left' && p) { g.scene.remove(p.model); this.players.delete(m.id); }
    if (m.type === 'state' && p) { p.target.set(...m.position); p.targetYaw = m.yaw; p.hands = m.hands; }
    if (m.type === 'shot' && p) { g.effects.tracer(p.position.clone().add(new THREE.Vector3(0, 1.3, 0)), new THREE.Vector3(...m.end)); g.audio.shot(m.weapon, p.position.distanceTo(g.player.position)); }
    if (m.type === 'health') {
      g.rules.scores = m.scores;
      const target = m.id === this.id ? g.player : p;
      if (target) {
        const was = target.hp; target.hp = m.hp;
        if (target === g.player) { g.audio.hurt(); g.ui.damageFlash(); }
        if (m.hp === 0 && was > 0) { target.deaths++; if (target === g.player) { target.deadTime = 4; g.profile.deaths++; } }
      }
    }
    if (m.type === 'kill') {
      g.ui.killfeed(m.killer, m.victim);
      const killer = m.killerId === this.id ? g.player : this.players.get(m.killerId);
      if (killer) killer.kills++;
      if (m.killerId === this.id) { g.reward(50, 15); g.profile.kills++; }
    }
    if (m.type === 'respawn') {
      if (m.player.id === this.id) g.player.spawn(new THREE.Vector3(...m.player.position).setY(0));
      else { const rp = this.players.get(m.player.id); if (rp) { rp.hp = 100; rp.target.set(...m.player.position); rp.position.copy(rp.target); } }
    }
    if (m.type === 'end') { g.rules.scores = m.scores; g.endMatch(m.scores[g.player.team] > m.scores[1 - g.player.team], 'Сетевой бой завершён'); }
  }
  send(data) { if (this.connected && this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(data)); }
  shot(weapon, target, end) { this.send({ type: 'shot', weapon, target, end: end.toArray() }); }
  update(dt) {
    if (!this.connected) return;
    const g = this.game; this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = .05;
      const hands = g.xr.active ? g.xr.handPositions() : null;
      this.send({ type: 'state', position: g.player.position.toArray(), yaw: g.player.yaw, weapon: g.player.weaponIndex, hands });
    }
    for (const p of this.players.values()) {
      const previous = p.position.clone(); p.position.lerp(p.target, Math.min(1, dt * 16)); p.model.position.copy(p.position);
      p.model.rotation.y = p.targetYaw; p.model.visible = p.hp > 0;
      animateTrooper(p.model, dt, previous.distanceTo(p.position) / Math.max(.001, dt), g.time);
      if (p.hands) for (let i = 0; i < 2; i++) {
        const world = new THREE.Vector3(...p.hands.slice(i * 3, i * 3 + 3));
        const shoulder = new THREE.Vector3(i ? .43 : -.43, 1.22, 0); p.model.localToWorld(shoulder);
        const dir = world.sub(shoulder).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), -p.model.rotation.y);
        p.model.userData.arms[i].quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      }
    }
  }
  disconnect() {
    this.connected = false; const socket = this.socket; this.socket = null; socket?.close();
    for (const p of this.players.values()) this.game.scene.remove(p.model); this.players.clear(); this.code = '';
  }
}
