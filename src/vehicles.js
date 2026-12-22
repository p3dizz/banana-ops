import * as THREE from 'three';
import { VEHICLE_TYPES, clamp } from './config.js';
import { makeVehicle } from './models.js';
import { moveBody } from './physics.js';

export class Vehicles {
  constructor(game) {
    this.game = game; this.list = [];
    const locations = [['jeep', -43, 8], ['tank', -66, 20], ['apc', 43, 11], ['truck', -57, -25], ['heli', 48, -38], ['plane', 69, -58], ['turret', -39, -12], ['tank', 66, 21], ['jeep', 52, -22], ['turret', 38, -12]];
    for (const [type, x, z] of locations) {
      const config = VEHICLE_TYPES[type], model = makeVehicle(type); game.scene.add(model);
      const bounds = new THREE.Box3(), position = new THREE.Vector3(x, 0, z);
      const v = { vehicleEntity: true, id: 'vehicle-' + this.list.length, type, config, model, position, home: position.clone(), hp: config.hp, speed: 0, yaw: 0, bounds, driver: null, respawn: 0, velocity: new THREE.Vector3(), invulnerable: 0 };
      this.list.push(v); game.world.colliders.push(bounds); this.sync(v);
    }
  }
  sync(v) {
    v.model.position.copy(v.position); v.model.rotation.y = v.yaw;
    const [w, h, l] = v.config.size, c = Math.abs(Math.cos(v.yaw)), s = Math.abs(Math.sin(v.yaw));
    const x = (w * c + l * s) / 2, z = (w * s + l * c) / 2;
    v.bounds.min.set(v.position.x - x, v.position.y, v.position.z - z); v.bounds.max.set(v.position.x + x, v.position.y + h * 1.45, v.position.z + z);
    if (v.hp <= 0) { v.bounds.min.set(10000, 10000, 10000); v.bounds.max.set(10001, 10001, 10001); }
  }
  nearest() {
    const p = this.game.player;
    return this.list.filter(v => v.hp > 0 && !v.driver && v.position.distanceTo(p.position) < Math.max(4.5, v.config.size[2] * .7)).sort((a, b) => a.position.distanceToSquared(p.position) - b.position.distanceToSquared(p.position))[0];
  }
  enter(v) {
    const g = this.game;
    if (g.network.connected) { g.ui.toast('В сетевом прототипе техника недоступна: синхронизируются только пехотные бои'); return; }
    if (!v || v.hp <= 0) return;
    v.driver = g.player; g.player.vehicle = v; g.player.yaw = v.yaw; g.player.handsMode = false; g.player.clearInput();
    g.ui.toast(`${v.config.name} · WASD — ход · E — выйти${v.config.flying ? ' · ПРОБЕЛ / CTRL — высота' : ''} · ЛКМ — огонь`);
  }
  exit() {
    const p = this.game.player, v = p.vehicle; if (!v) return;
    const candidates = [[v.config.size[0] * .7 + 1, 0], [-v.config.size[0] * .7 - 1, 0], [0, v.config.size[2] * .7 + 1]];
    let pos;
    for (const [x, z] of candidates) {
      pos = new THREE.Vector3(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.yaw).add(v.position);
      const occupied = this.game.world.colliders.some(b => b !== v.bounds && pos.x > b.min.x - .4 && pos.x < b.max.x + .4 && pos.z > b.min.z - .4 && pos.z < b.max.z + .4 && pos.y < b.max.y && pos.y + 1.7 > b.min.y);
      if (!occupied) break;
    }
    p.position.copy(pos); p.position.y += .5; p.velocity.set(0, 0, 0); p.vehicle = null; v.driver = null; p.thirdPerson = false;
  }
  drive(v, dt) {
    const g = this.game, p = g.player, keys = p.keys, xr = g.xr.active ? g.xr.driveInput() : null;
    const throttle = xr ? -xr.y : Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    const turn = xr ? -xr.x : Number(keys.has('KeyA')) - Number(keys.has('KeyD'));
    v.speed += (throttle * v.config.speed - v.speed) * Math.min(1, dt * 2.5);
    v.yaw += turn * v.config.turn * dt * (v.type === 'turret' ? 1 : .2 + Math.min(1, Math.abs(v.speed) / 5));
    const velocity = new THREE.Vector3(-Math.sin(v.yaw) * v.speed, v.velocity.y, -Math.cos(v.yaw) * v.speed);
    if (v.config.flying) {
      const climb = xr ? xr.climb : Number(keys.has('Space')) - Number(keys.has('ControlLeft'));
      velocity.y = climb * 10; v.position.y = clamp(v.position.y + velocity.y * dt, 0, 75);
      // Aircraft use arcade hover controls; no lift/stall simulation.
      const oldY = v.position.y; const colliders = g.world.colliders.filter(b => b !== v.bounds);
      moveBody(v.position, new THREE.Vector3(velocity.x, 0, velocity.z), dt, colliders, v.config.size[0] * .35, 2);
      v.position.y = oldY;
    } else {
      velocity.y -= 19 * dt;
      moveBody(v.position, velocity, dt, g.world.colliders.filter(b => b !== v.bounds), v.config.size[0] * .45, v.config.size[1]);
      v.velocity.copy(velocity);
    }
    this.sync(v);
    p.position.copy(v.position).add(new THREE.Vector3(0, v.type === 'tank' ? .8 : v.config.flying ? .2 : 0, 0));
    if (g.xr.active) p.yaw = v.yaw;
    if ((p.mouseDown || (xr && xr.fire)) && !g.paused) g.combat.firePlayer();
    if (v.config.speed && Math.abs(v.speed) > 6) for (const b of g.bots.list) if (b.hp > 0 && b.position.distanceTo(v.position) < 2.7 && b.team !== p.team) g.combat.damage(b, 300, p);
  }
  damage(v, amount, attacker) {
    v.hp = Math.max(0, v.hp - amount);
    if (v.hp === 0) {
      this.game.effects.explosion(v.position.clone().add(new THREE.Vector3(0, 1, 0))); this.game.audio.explosion(v.position.distanceTo(this.game.player.position));
      const occupied = v.driver;
      if (occupied) { this.exit(); this.game.damagePlayer(80, attacker); }
      v.model.visible = false; v.respawn = 25; this.sync(v);
    }
  }
  update(dt) {
    for (const v of this.list) {
      if (v.hp <= 0) { v.respawn -= dt; if (v.respawn <= 0) { v.hp = v.config.hp; v.position.copy(v.home); v.yaw = 0; v.model.visible = true; this.sync(v); } continue; }
      if (v.config.flying) v.model.userData.rotor.rotation.y += dt * (v.driver ? 45 : 3);
      for (const w of v.model.userData.wheels) w.rotation.x += v.speed * dt;
    }
  }
  reset() { this.exit(); for (const v of this.list) { v.position.copy(v.home); v.hp = v.config.hp; v.speed = 0; v.yaw = 0; v.driver = null; v.model.visible = true; this.sync(v); } }
}
