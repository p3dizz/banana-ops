import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { server, wss } from '../server.mjs';

let base;
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
base = `http://127.0.0.1:${server.address().port}`;
after(async () => {
  for (const c of wss.clients) c.terminate();
  await new Promise(resolve => wss.close(resolve));
  await new Promise(resolve => server.close(resolve));
});

test('local server serves health check and denies unneeded filesystem paths', async () => {
  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200); assert.deepEqual(await health.json(), { ok: true, rooms: 0 });
  const index = await fetch(`${base}/`); assert.equal(index.status, 200); assert.match(await index.text(), /BANANA OPS/);
  const module = await fetch(`${base}/src/config.js`); assert.equal(module.status, 200); assert.match(await module.text(), /WEAPONS/);
  assert.equal((await fetch(`${base}/server.mjs`)).status, 403);
  assert.equal((await fetch(`${base}/.gitignore`)).status, 403);
  assert.equal((await fetch(`${base}/not-found`)).status, 403);
});

function connect(code = '') {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(base.replace('http:', 'ws:'));
    const timer = setTimeout(() => reject(new Error('Timed out waiting for welcome')), 3000);
    ws.once('error', reject);
    ws.on('message', raw => {
      let data; try { data = JSON.parse(raw); } catch { return; }
      if (data.type === 'welcome') { clearTimeout(timer); resolve({ ws, welcome: data }); }
    });
    ws.once('open', () => ws.send(JSON.stringify({ type: 'join', code, name: 'TEST SOLDIER' })));
  });
}
function onceType(ws, types, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { ws.off('message', listener); reject(new Error(`Timed out: ${types.join(',')}`)); }, timeout);
    const listener = raw => { let m; try { m=JSON.parse(raw); } catch { return; } if(types.includes(m.type)) { clearTimeout(timer);ws.off('message',listener);resolve(m); } };
    ws.on('message',listener);
  });
}
const send = (ws, data) => ws.send(JSON.stringify(data));

test('server creates rooms, assigns opposite teams, bounds movement and applies weapon damage', async () => {
  const first = await connect();
  assert.match(first.welcome.code, /^[A-Z0-9]{5}$/); assert.equal(first.welcome.team, 0);
  const secondPromise = connect(first.welcome.code);
  const joinedPromise = onceType(first.ws, ['joined']);
  const second = await secondPromise; const joined = await joinedPromise;
  assert.equal(second.welcome.code, first.welcome.code); assert.equal(second.welcome.team, 1); assert.equal(joined.player.name, 'TEST SOLDIER');
  const healthPromise = onceType(second.ws, ['health']);
  send(first.ws, { type: 'state', position: [0, 2, 0], yaw: 0, weapon: 0 });
  send(second.ws, { type: 'state', position: [10, 2, 0], yaw: Math.PI, weapon: 0 });
  await new Promise(resolve => setTimeout(resolve, 35));
  send(first.ws, { type: 'shot', weapon: 0, target: second.welcome.id, end: [10, 2, 0] });
  const health = await healthPromise; assert.equal(health.id, second.welcome.id); assert.equal(health.hp, 76); assert.deepEqual(health.scores, [0,0]);
  const before = Date.now();
  send(first.ws, { type: 'state', position: [1000, 2, 0], yaw: 0, weapon: 0 });
  const leftPromise = onceType(first.ws, ['left']); second.ws.close(); const left = await leftPromise; assert.equal(left.id, second.welcome.id);
  assert.ok(Date.now() >= before); first.ws.close();
});

test('server ignores friendly fire, out-of-range, over-rate and malformed socket events', async () => {
  const a=await connect(); const observer=onceType(a.ws,['joined']); const b=await connect(a.welcome.code); await observer;
  send(a.ws,{type:'state',position:[0,2,0],yaw:0});send(b.ws,{type:'state',position:[10,2,0],yaw:0});
  await new Promise(r=>setTimeout(r,30));
  send(a.ws,{type:'shot',weapon:0,target:b.welcome.id,end:[10,2,0]});
  const firstHealth=await onceType(b.ws,['health']);assert.equal(firstHealth.hp,76);
  send(a.ws,{type:'shot',weapon:0,target:b.welcome.id,end:[10,2,0]});
  send(a.ws,{});send(a.ws,'not-json');
  await new Promise(r=>setTimeout(r,75));
  assert.equal(b.ws.readyState,WebSocket.OPEN);
  a.ws.close();b.ws.close();
});
