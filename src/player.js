import * as THREE from 'three';
import { clamp, WEAPONS } from './config.js';
import { makeWeapon, mesh } from './models.js';
import { moveBody, sweepPalm, worldHit } from './physics.js';

export class Player {
  constructor(game) {
    this.game = game; this.position = new THREE.Vector3(-55, .5, 0); this.velocity = new THREE.Vector3();
    this.yaw = -Math.PI / 2; this.pitch = 0; this.hp = 100; this.team = 0; this.id = 'player'; this.name = game.profile.name;
    this.kills = 0; this.deaths = 0; this.grounded = false; this.deadTime = 0; this.invulnerable = 0;
    this.keys = new Set(); this.mouseDown = false; this.aiming = false; this.handsMode = false; this.thirdPerson = false; this.vehicle = null;
    this.weaponIndex = 0; this.ammo = WEAPONS.map(w => ({ magazine: w.magazine, reserve: w.reserve })); this.reloadTime = 0; this.cooldown = 0; this.recoil = 0; this.stepTimer = 0;
    this.strokes = [0, 0]; this.strokeHits = [false, false];
    this.rig = new THREE.Group(); game.scene.add(this.rig); this.rig.add(game.camera);
    this.view = new THREE.Group(); game.camera.add(this.view);
    this.gun = makeWeapon(0); this.view.add(this.gun);
    this.palms = [-1, 1].map(side => {
      const g = new THREE.Group(); mesh(g, 'cylinder', [.085, .4, .085], [0, .16, .1], 0xf1cb48, { rotation: [-.6, 0, 0] }); mesh(g, 'ball', [.12, .12, .14], [0, 0, 0], 0x35453b); g.position.set(side * .4, -.47, -.5); this.view.add(g); return g;
    });
    this.bindInput();
  }
  bindInput() {
    window.addEventListener('keydown', e => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (!this.game.running) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'Escape') this.game.ui.togglePause();
      if (e.code === 'Tab') this.game.ui.scoreboard(true);
      if (this.game.paused) return;
      if (/Digit[1-9]/.test(e.code)) this.switchWeapon(Number(e.code.slice(-1)) - 1);
      if (e.code === 'KeyR') this.reload();
      if (e.code === 'KeyF') { this.handsMode = !this.handsMode; this.game.ui.toast(this.handsMode ? 'РЕЖИМ РУК · Q / C — отталкивания, удерживай у стены' : 'ОРУЖИЕ ГОТОВО'); }
      if (e.code === 'KeyE') this.game.interact();
      if (e.code === 'KeyV' && !this.game.xr.active) this.thirdPerson = !this.thirdPerson;
      if (e.code === 'KeyQ') this.stroke(0);
      if (e.code === 'KeyC') this.stroke(1);
      if (e.code === 'Space' && this.grounded && !this.vehicle) { this.velocity.y = 7.6; this.grounded = false; this.game.audio.push(); }
    });
    window.addEventListener('keyup', e => { this.keys.delete(e.code); if (e.code === 'Tab') this.game.ui.scoreboard(false); });
    window.addEventListener('blur', () => { this.clearInput(); if (this.game.running && !this.game.xr.active) this.game.ui.setPause(true); });
    document.addEventListener('mousemove', e => {
      if (document.pointerLockElement !== this.game.renderer.domElement || this.game.paused || this.game.xr.active) return;
      const sensitivity = this.game.profile.settings.sensitivity * .002;
      this.yaw -= e.movementX * sensitivity; this.pitch = clamp(this.pitch - e.movementY * sensitivity, -1.45, 1.45);
    });
    this.game.renderer.domElement.addEventListener('mousedown', e => {
      if (!this.game.running || this.game.paused) return;
      if (document.pointerLockElement !== this.game.renderer.domElement) { this.game.lockPointer(); return; }
      if (e.button === 0) { this.mouseDown = true; if (this.handsMode) this.stroke(0); }
      if (e.button === 2) { this.aiming = true; if (this.handsMode) this.stroke(1); }
    });
    window.addEventListener('mouseup', e => { if (e.button === 0) this.mouseDown = false; if (e.button === 2) this.aiming = false; });
    window.addEventListener('contextmenu', e => { if (this.game.running) e.preventDefault(); });
    this.game.renderer.domElement.addEventListener('wheel', e => {
      if (!this.game.running || this.game.paused) return;
      e.preventDefault(); let n = this.weaponIndex;
      for (let i = 0; i < 9; i++) { n = (n + (e.deltaY > 0 ? 1 : 8)) % 9; if (this.hasWeapon(n)) { this.switchWeapon(n); break; } }
    }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.game.running && !this.game.xr.active && !this.game.ui.overlayOpen) this.game.ui.setPause(true);
    });
  }
  clearInput() { this.keys.clear(); this.mouseDown = false; this.aiming = false; }
  hasWeapon(i) { return this.game.mode === 'sandbox' || this.game.profile.weapons.includes(i) || this.temporaryWeapon === i; }
  switchWeapon(i) {
    if (!this.hasWeapon(i)) { this.game.ui.toast('Найди оружие на карте или открой его в арсенале'); return; }
    if (!WEAPONS[i]) return;
    this.weaponIndex = i; this.reloadTime = 0; this.view.remove(this.gun); this.gun = makeWeapon(i); this.view.add(this.gun); this.handsMode = false;
  }
  reload(manual = false) {
    if (this.hp <= 0 || this.reloadTime > 0 || this.handsMode) return false;
    const w = WEAPONS[this.weaponIndex], a = this.ammo[this.weaponIndex];
    if (a.magazine >= w.magazine || a.reserve <= 0) return false;
    if (manual) { this.finishReload(); return true; }
    if (this.game.xr.active) { this.game.ui.toast('Левая рука: возьми магазин у левого бедра и вставь в оружие'); return false; }
    this.reloadTime = w.reload; this.game.audio.reload(); return true;
  }
  finishReload() { const w = WEAPONS[this.weaponIndex], a = this.ammo[this.weaponIndex], count = Math.min(w.magazine - a.magazine, a.reserve); a.magazine += count; a.reserve -= count; this.reloadTime = 0; this.game.audio.pickup(); }
  stroke(side) { if (this.strokes[side] <= 0 && !this.vehicle && this.hp > 0) { this.strokes[side] = .38; this.strokeHits[side] = false; } }
  pcHands(dt) {
    const head = this.position.clone().add(new THREE.Vector3(0, 1.3, 0));
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    for (let i = 0; i < 2; i++) {
      const held = this.keys.has(i === 0 ? 'KeyQ' : 'KeyC') || (this.handsMode && (i === 0 ? this.mouseDown : this.aiming));
      if (held && this.strokes[i] <= 0) this.stroke(i);
      const t = this.strokes[i];
      if (t <= 0) continue;
      this.strokes[i] = Math.max(0, t - dt);
      const phase = 1 - t / .38;
      this.palms[i].position.set((i ? 1 : -1) * .42, -.4 - Math.sin(phase * Math.PI) * .65, -.4 - Math.sin(phase * Math.PI) * .25);
      if (phase < .36 || this.strokeHits[i]) continue;
      const wall = worldHit(head, forward, this.game.world.colliders, 1.6);
      const groundTarget = this.position.clone().addScaledVector(forward, .5); groundTarget.y -= .12;
      const ground = sweepPalm(head, groundTarget, this.game.world.colliders);
      if (wall.hit) {
        this.velocity.addScaledVector(forward, -2.8); this.velocity.y = Math.max(this.velocity.y, held && this.keys.has('KeyW') ? 8.2 : 6.5);
        if (held && this.keys.has('KeyW')) this.velocity.addScaledVector(forward, 5.5);
        this.game.effects.sparks(wall.point, 0xd8cf9b, 5, 1.5);
      } else if (ground && head.distanceTo(ground.point) < 1.95) {
        this.velocity.addScaledVector(forward, 5.3); this.velocity.y = Math.max(this.velocity.y, 4.6);
        this.game.effects.sparks(ground.point, 0xc8bd94, 5, 2);
      } else continue;
      this.velocity.clampLength(0, 19); this.strokeHits[i] = true; this.game.audio.push();
    }
  }
  spawn(position) {
    this.position.copy(position); this.position.y += .5; this.velocity.set(0, 0, 0); this.hp = 100; this.deadTime = 0; this.reloadTime = 0; this.invulnerable = 2;
    this.ammo = WEAPONS.map(w => ({ magazine: w.magazine, reserve: w.reserve })); this.clearInput(); this.handsMode = false;
  }
  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt); this.invulnerable = Math.max(0, this.invulnerable - dt); this.recoil *= Math.exp(-dt * 13);
    if (this.reloadTime > 0) { this.reloadTime -= dt; if (this.reloadTime <= 0) this.finishReload(); }
    if (this.hp <= 0) {
      this.deadTime -= dt;
      if (this.deadTime <= 0) {
        if (this.game.network.connected) { this.game.network.send({ type: 'respawn' }); this.deadTime = 1.2; }
        else this.game.respawn();
      }
      this.syncCamera(dt); return;
    }
    if (this.vehicle) { this.game.vehicles.drive(this.vehicle, dt); this.syncCamera(dt); return; }
    if (!this.game.xr.active) {
      const input = new THREE.Vector3(Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA')), 0, Number(this.keys.has('KeyS')) - Number(this.keys.has('KeyW')));
      input.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      const speed = this.keys.has('ShiftLeft') ? 9 : this.aiming ? 3.4 : 5.6;
      const acceleration = this.grounded ? 13 : 3;
      this.velocity.x += (input.x * speed - this.velocity.x) * Math.min(1, acceleration * dt);
      this.velocity.z += (input.z * speed - this.velocity.z) * Math.min(1, acceleration * dt);
      this.pcHands(dt);
    } else this.game.xr.locomotion(dt);
    this.velocity.y -= 19 * dt;
    this.grounded = moveBody(this.position, this.velocity, dt, this.game.world.colliders, .36, this.game.xr.active ? 1.45 : 1.65);
    if (this.grounded && Math.hypot(this.velocity.x, this.velocity.z) > 1) { this.stepTimer -= dt; if (this.stepTimer <= 0) { this.game.audio.step(); this.stepTimer = .35; } }
    if (this.mouseDown && !this.handsMode && !this.game.xr.active) this.game.combat.firePlayer();
    if (this.position.y < -10) this.game.damagePlayer(999, null);
    this.syncCamera(dt);
  }
  syncCamera(dt) {
    const camera = this.game.camera;
    this.rig.position.copy(this.position); this.rig.rotation.y = this.yaw;
    if (this.game.xr.active) { camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0); this.view.visible = false; return; }
    camera.rotation.set(this.pitch + this.recoil, 0, 0, 'YXZ');
    camera.position.set(0, this.hp > 0 ? 1.58 : .38, 0);
    if (this.thirdPerson) {
      const local = new THREE.Vector3(.6, 2.2, 4).applyAxisAngle(new THREE.Vector3(1, 0, 0), this.pitch * .4);
      const worldDirection = local.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).normalize();
      const start = this.position.clone().add(new THREE.Vector3(0, 1.5, 0));
      const hit = worldHit(start, worldDirection, this.game.world.colliders, local.length());
      camera.position.copy(local.normalize().multiplyScalar(Math.max(.4, hit.distance - .25))); camera.position.y += 1.5;
    }
    const targetFov = this.aiming && !this.handsMode ? this.weaponIndex === 3 ? 29 : 53 : 77;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 12); camera.updateProjectionMatrix();
    this.view.visible = this.hp > 0 && !this.thirdPerson;
    const reload = this.reloadTime > 0 ? Math.sin(this.reloadTime / WEAPONS[this.weaponIndex].reload * Math.PI) : 0;
    this.gun.position.set(this.aiming ? .015 : .29, (this.aiming ? -.2 : -.29) - reload * .35, -.49 + this.recoil * 1.5);
    this.gun.rotation.set(reload * .8 + this.recoil * 2, .015, -reload * .35);
    this.gun.visible = !this.handsMode;
    for (let i = 0; i < 2; i++) { this.palms[i].visible = this.handsMode; if (this.strokes[i] <= 0) this.palms[i].position.lerp(new THREE.Vector3((i ? 1 : -1) * .42, -.47, -.5), .2); }
  }
  aim() {
    if (this.game.xr.active) return this.game.xr.aim();
    this.game.camera.updateWorldMatrix(true, false);
    return { origin: this.game.camera.getWorldPosition(new THREE.Vector3()), direction: this.game.camera.getWorldDirection(new THREE.Vector3()) };
  }
}
