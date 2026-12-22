import * as THREE from 'three';
import { WEAPONS } from './config.js';
import { worldHit, rayBoxDistance } from './physics.js';

export class Combat {
  constructor(game) { this.game = game; this.projectiles = []; }
  firePlayer() {
    const g = this.game, p = g.player;
    if (p.hp <= 0 || p.cooldown > 0 || p.reloadTime > 0 || g.paused || p.handsMode) return false;
    if (g.xr.active && !g.xr.weaponHeld && !p.vehicle) return false;
    if (g.mode === 'infection' && p.team === 1 && !p.vehicle) {
      const victim = [g.player, ...g.bots.list].filter(e => e !== p && e.hp > 0 && e.team !== p.team && e.position.distanceTo(p.position) < 2.15).sort((a,b)=>a.position.distanceTo(p.position)-b.position.distanceTo(p.position))[0];
      if (!victim) return false;
      p.cooldown = .8; g.effects.sparks(victim.position.clone().add(new THREE.Vector3(0, 1, 0)), 0x72dc85, 15, 4); g.audio.hurt(); this.damage(victim, 1000, p); return true;
    }
    const index = p.vehicle ? p.vehicle.config.gun : p.weaponIndex, w = WEAPONS[index], ammo = p.ammo[p.weaponIndex];
    if (!p.vehicle && ammo.magazine <= 0) { if (!g.xr.active) p.reload(); return false; }
    if (!p.vehicle) ammo.magazine--;
    p.cooldown = w.interval; p.recoil += w.recoil; const aim = p.aim();
    if (p.vehicle) { aim.origin.copy(p.position).add(new THREE.Vector3(0, 2.8, 0)); }
    g.audio.shot(index); g.xr.pulse(1, .35, 45);
    this.shoot(p, index, aim.origin, aim.direction, p.aiming || g.xr.twoHanded ? .45 : 1);
    return true;
  }
  shoot(shooter, index, origin, direction, accuracy = 1) {
    const g = this.game, w = WEAPONS[index];
    if (w.explosive) {
      const visual = new THREE.Mesh(new THREE.SphereGeometry(.1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffc774 })); visual.position.copy(origin); g.scene.add(visual);
      this.projectiles.push({ p: origin.clone(), velocity: direction.clone().multiplyScalar(43), shooter, index, life: 5, visual }); return;
    }
    for (let pellet = 0; pellet < w.pellets; pellet++) {
      const dir = direction.clone().add(new THREE.Vector3((Math.random() - .5) * w.spread * accuracy, (Math.random() - .5) * w.spread * accuracy, (Math.random() - .5) * w.spread * accuracy)).normalize();
      const hit = this.raycast(origin, dir, w.range, shooter);
      const muzzle = origin.clone().addScaledVector(direction, .55).add(new THREE.Vector3(0, -.1, 0));
      g.effects.tracer(muzzle, hit.point, index >= 7 ? WEAPONS[index].color : 0xffdfa0);
      if (hit.entity) {
        if (g.network.connected && shooter === g.player) g.network.shot(index, hit.entity.remote ? hit.entity.id : null, hit.point);
        if (!hit.entity.remote) this.damage(hit.entity, w.damage, shooter);
        g.effects.sparks(hit.point, 0xf6d665, 8, 3);
        if (shooter === g.player) { g.audio.hit(); g.ui.hitMarker(); }
      } else {
        g.effects.impact(hit);
        if (g.network.connected && shooter === g.player) g.network.shot(index, null, hit.point);
      }
    }
  }
  raycast(origin, direction, range, shooter) {
    const g = this.game, hit = worldHit(origin, direction, g.world.colliders, range);
    const entities = [g.player, ...g.bots.list, ...g.network.players.values()];
    for (const e of entities) {
      if (e === shooter || e.hp <= 0 || (g.rules.teams && e.team === shooter.team)) continue;
      const bounds = new THREE.Box3(e.position.clone().add(new THREE.Vector3(-.42, 0, -.42)), e.position.clone().add(new THREE.Vector3(.42, 1.87, .42)));
      const distance = rayBoxDistance(origin, direction, bounds);
      if (distance < hit.distance) { hit.distance = distance; hit.point.copy(origin).addScaledVector(direction, distance); hit.entity = e; hit.hit = true; }
    }
    // Vehicles are already in the world collider list; test their bounds at that distance.
    for (const v of g.vehicles.list) if (v !== shooter.vehicle && v.hp > 0) {
      const d = rayBoxDistance(origin, direction, v.bounds);
      if (d <= hit.distance + .005) { hit.distance = d; hit.point.copy(origin).addScaledVector(direction, d); hit.entity = v; hit.hit = true; }
    }
    return hit;
  }
  damage(entity, amount, attacker) {
    const g = this.game;
    if (entity.hp <= 0 || (entity.invulnerable || 0) > 0) return;
    if (entity.vehicleEntity) { g.vehicles.damage(entity, amount, attacker); return; }
    if (g.network.connected) return;
    if (g.mode === 'sandbox' && entity === g.player) return;
    if (entity === g.player) { g.damagePlayer(amount, attacker); return; }
    entity.hp = Math.max(0, entity.hp - amount); entity.hurt = .3;
    if (entity.hp === 0) { entity.deaths++; entity.deadTime = 4; entity.velocity.set(0, 0, 0); g.onKill(attacker, entity); }
  }
  explode(p, shooter, index) {
    const g = this.game; g.effects.explosion(p); g.audio.explosion(p.distanceTo(g.player.position));
    for (const e of [g.player, ...g.bots.list, ...g.vehicles.list]) {
      if (e.hp <= 0 || (e !== shooter && g.rules.teams && e.team === shooter.team)) continue;
      const distance = e.position.distanceTo(p);
      if (distance > 7) continue;
      const to = e.position.clone().add(new THREE.Vector3(0, .9, 0)).sub(p), obstruction = worldHit(p, to.clone().normalize(), g.world.colliders, to.length());
      if (obstruction.distance < to.length() - .8 && !e.vehicleEntity) continue;
      this.damage(e, WEAPONS[index].damage * Math.max(.15, 1 - distance / 7), shooter);
    }
  }
  update(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]; p.life -= dt; p.velocity.y -= 2 * dt;
      const travel = p.velocity.length() * dt, hit = this.raycast(p.p, p.velocity.clone().normalize(), travel, p.shooter);
      if (hit.hit || p.life <= 0) {
        this.explode(hit.point, p.shooter, p.index); this.game.scene.remove(p.visual); p.visual.geometry.dispose(); p.visual.material.dispose(); this.projectiles.splice(i, 1);
      } else { p.p.addScaledVector(p.velocity, dt); p.visual.position.copy(p.p); }
    }
  }
  clear() { for (const p of this.projectiles) { this.game.scene.remove(p.visual); p.visual.geometry.dispose(); p.visual.material.dispose(); } this.projectiles.length = 0; }
}
