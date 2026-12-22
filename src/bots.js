import * as THREE from 'three';
import { makeTrooper, animateTrooper } from './models.js';
import { moveBody, worldHit } from './physics.js';
import { WEAPONS } from './config.js';

const NAMES = ['MANGO', 'BOB', 'KEVIN', 'STUART', 'SCOUT', 'TANGO', 'PAPAYA', 'ROCKET', 'OTTO', 'BUNKER', 'COCO', 'DIESEL', 'PILOT', 'LIMA', 'BRAVO', 'ECHO'];
export class Bots {
  constructor(game) { this.game = game; this.list = []; }
  create(count) {
    this.clear(); const g = this.game;
    for (let i = 0; i < count; i++) {
      const team = g.mode === 'infection' ? (i === 0 ? 1 : 0) : (i % 2 ? 0 : 1), skin = team ? 1 : 2;
      const model = makeTrooper(skin, team); g.scene.add(model);
      const bot = { id: 'bot-' + i, name: NAMES[i % NAMES.length], team, model, position: new THREE.Vector3(), velocity: new THREE.Vector3(), hp: 100, kills: 0, deaths: 0, cooldown: Math.random(), weaponIndex: i % 5, path: [], pathTimer: 0, deadTime: 0, hurt: 0, invulnerable: 2, grounded: false, wander: new THREE.Vector3((Math.random() - .5) * 60, 0, (Math.random() - .5) * 60) };
      this.list.push(bot); this.spawn(bot);
    }
  }
  spawn(bot) {
    const g = this.game;
    let pos = g.world.spawns[bot.team].clone();
    if (g.mode === 'ffa' || g.mode === 'infection') pos.set((Math.random() - .5) * 72, 0, (Math.random() - .5) * 72);
    pos.x += (Math.random() - .5) * 12; pos.z += (Math.random() - .5) * 10;
    bot.position.copy(pos); bot.position.y += .6; bot.velocity.set(0, 0, 0); bot.hp = 100; bot.deadTime = 0; bot.invulnerable = 2; bot.model.visible = true; bot.model.userData.body.rotation.z = 0;
  }
  objective(bot) {
    const g = this.game;
    if (g.mode === 'ctf') {
      const own = g.world.flags[bot.team], enemy = g.world.flags[1 - bot.team];
      if (enemy.carrier === bot) return own.home;
      if (own.carrier || own.group.position.distanceTo(own.home) > 1) return own.group.position;
      return enemy.carrier ? enemy.carrier.position : enemy.group.position;
    }
    if (g.mode === 'hill') return new THREE.Vector3(0, 0, 0);
    if (g.mode === 'military') {
      const points = g.world.points.filter(p => p.owner !== bot.team);
      const p = points.length ? points[Number(bot.id.split('-')[1]) % points.length] : g.world.points[0]; return new THREE.Vector3(p.x, 0, p.z);
    }
    return null;
  }
  update(dt) {
    const g = this.game, entities = [g.player, ...this.list];
    for (const b of this.list) {
      b.invulnerable = Math.max(0, b.invulnerable - dt); b.cooldown -= dt; b.pathTimer -= dt; b.hurt -= dt;
      if (b.hp <= 0) {
        b.deadTime -= dt; animateTrooper(b.model, dt, 0, g.time, 'dead');
        if (b.deadTime < 2.8) b.model.visible = false;
        if (b.deadTime <= 0) this.spawn(b); continue;
      }
      let target = null, distance = Infinity;
      for (const e of entities) {
        if (e === b || e.hp <= 0 || (g.rules.teams && e.team === b.team)) continue;
        const d = b.position.distanceTo(e.position); if (d < distance) { target = e; distance = d; }
      }
      const origin = b.position.clone().add(new THREE.Vector3(0, 1.35, 0));
      const aim = target ? target.position.clone().add(new THREE.Vector3(0, 1.05, 0)).sub(origin) : new THREE.Vector3(0, 0, -1);
      const line = target && distance < 85 && worldHit(origin, aim.clone().normalize(), g.world.colliders, aim.length()).distance >= aim.length() - .1;
      let destination = this.objective(b);
      const infected = g.mode === 'infection' && b.team === 1;
      if (!destination || (line && distance < 17)) destination = target ? target.position : b.wander;
      if (g.mode === 'infection' && b.team === 0 && target && distance < 15) destination = b.position.clone().add(b.position.clone().sub(target.position).normalize().multiplyScalar(15));
      if (destination && b.pathTimer <= 0) { b.path = g.world.path(b.position, destination); b.pathTimer = 1.4 + Math.random() * .6; }
      while (b.path.length && b.position.clone().setY(0).distanceTo(b.path[0]) < 1.6) b.path.shift();
      let direction = b.path.length ? b.path[0].clone().sub(b.position).setY(0).normalize() : new THREE.Vector3();
      if (line && !destination && distance < 15 && !infected) direction.set(0, 0, 0);
      const speed = infected ? 7.3 : 4.3;
      b.velocity.x = direction.x * speed; b.velocity.z = direction.z * speed; b.velocity.y -= 19 * dt;
      b.grounded = moveBody(b.position, b.velocity, dt, g.world.colliders);
      if (b.grounded && direction.lengthSq() > .1 && Math.random() < dt * .6) b.velocity.y = 5.5;
      if (line && target) {
        b.model.rotation.y = Math.atan2(-aim.x, -aim.z);
        if (b.cooldown <= 0 && distance < (infected ? 1.85 : WEAPONS[b.weaponIndex].range)) {
          if (infected) { g.combat.damage(target, 1000, b); b.cooldown = 1; }
          else {
            const dir = aim.normalize().add(new THREE.Vector3((Math.random() - .5) * .12, (Math.random() - .5) * .1, (Math.random() - .5) * .12)).normalize();
            g.combat.shoot(b, b.weaponIndex, origin, dir, 2.2); b.cooldown = WEAPONS[b.weaponIndex].interval * (2.5 + Math.random() * 2);
            if (distance < 90) g.audio.shot(b.weaponIndex, b.position.distanceTo(g.player.position));
          }
        }
      } else if (direction.lengthSq() > .1) b.model.rotation.y = Math.atan2(-direction.x, -direction.z);
      b.model.position.copy(b.position); b.model.userData.gun.visible = !infected;
      animateTrooper(b.model, dt, Math.hypot(b.velocity.x, b.velocity.z), g.time, b.hurt > 0 ? 'hurt' : 'idle');
    }
  }
  clear() { for (const b of this.list) this.game.scene.remove(b.model); this.list.length = 0; }
}
