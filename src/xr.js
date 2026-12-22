import * as THREE from 'three';
import { mesh, makeWeapon } from './models.js';
import { moveBody, sweepPalm, sphereContact } from './physics.js';
import { WEAPONS } from './config.js';

export class XRSystem {
  constructor(game) {
    this.game = game; this.active = false; this.supported = false; this.controllers = []; this.grips = []; this.previous = [null, null]; this.sources = [null, null];
    this.weaponHeld = false; this.twoHanded = false; this.magazineHeld = false; this.snapLatch = false; this.lastWeapon = -1; this.panelOpen = false; this.hudTimer = 0;
    this.headLocal = new THREE.Vector3(); this.headRotation = new THREE.Quaternion(); this.trackingValid = false;
    this.previousLocal = [null, null];
    const renderer = game.renderer; renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
    for (let i = 0; i < 2; i++) {
      const controller = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i);
      game.player.rig.add(controller); game.player.rig.add(grip);
      const glove = new THREE.Group(); mesh(glove, 'ball', [.09, .065, .11], [0, 0, 0], 0x34483d); mesh(glove, 'cylinder', [.065, .12, .065], [0, .015, .1], 0xf4cb45, { rotation: [Math.PI / 2, 0, 0] }); grip.add(glove);
      const ray = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -3)]), new THREE.LineBasicMaterial({ color: 0x74d5c3, transparent: true, opacity: .5 })); controller.add(ray);
      controller.addEventListener('connected', e => { this.sources[i] = e.data; this.resetHand(i); });
      controller.addEventListener('disconnected', () => { this.sources[i] = null; this.resetHand(i); });
      controller.addEventListener('selectstart', () => this.select(i));
      controller.addEventListener('selectend', () => { controller.userData.trigger = false; });
      controller.addEventListener('squeezestart', () => this.squeeze(i, true));
      controller.addEventListener('squeezeend', () => this.squeeze(i, false));
      this.controllers.push(controller); this.grips.push(grip);
    }
    this.weapon = makeWeapon(0); this.weapon.visible = false; game.scene.add(this.weapon);
    this.magazine = new THREE.Group(); mesh(this.magazine, 'box', [.07, .18, .1], [0, 0, 0], 0x5a6b5c); this.magazine.visible = false; game.scene.add(this.magazine);
    this.canvas = document.createElement('canvas'); this.canvas.width = 1024; this.canvas.height = 512;
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace;
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(.66, .33), new THREE.MeshBasicMaterial({ map: this.texture, side: THREE.DoubleSide, transparent: true, depthTest: false }));
    this.panel.renderOrder = 20; this.panel.visible = false; game.scene.add(this.panel);
    this.probeSupport();
  }
  async probeSupport() {
    try { this.supported = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch { this.supported = false; }
    this.game.ui?.updateVR(this.supported);
  }
  async enter() {
    if (!this.supported) { this.game.ui.toast('VR не обнаружена. Нужны WebXR-браузер, подключённый шлем и HTTPS / localhost.'); return; }
    try {
      const session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['bounded-floor'] });
      if (!this.game.running) this.game.start({ mode: 'sandbox', team: 0, noLock: true });
      this.game.player.thirdPerson = false; this.game.player.clearInput(); document.exitPointerLock?.();
      // Discard the desktop menu camera's aerial transform before the first XR frame.
      this.game.camera.position.set(0, 0, 0); this.game.camera.rotation.set(0, 0, 0);
      this.syncRig(); this.game.player.velocity.set(0, 0, 0); this.resetLocomotion();
      await this.game.renderer.xr.setSession(session); this.active = true; this.game.paused = false; this.game.ui.hideOverlays(); this.game.ui.hud.classList.add('xr-hidden');
      this.game.player.handsMode = true; this.weaponHeld = false;
      this.game.renderer.xr.getReferenceSpace()?.addEventListener('reset', () => { this.resetLocomotion(); this.game.player.velocity.set(0, 0, 0); });
      session.addEventListener('end', () => { this.active = false; this.resetLocomotion(); this.weapon.visible = false; this.panel.visible = false; this.magazine.visible = false; this.game.player.velocity.set(0, 0, 0); this.game.ui.hud.classList.remove('xr-hidden'); this.game.player.handsMode = false; this.game.ui.setPause(true); });
      this.game.audio.start();
    } catch (error) { this.game.ui.toast('Не удалось войти в VR: ' + error.message); }
  }
  sideIndex(side) { return this.sources.findIndex(s => s?.handedness === side); }
  position(index) { return this.grips[index]?.getWorldPosition(new THREE.Vector3()) || new THREE.Vector3(); }
  resetHand(i) {
    this.previous[i] = null; this.previousLocal[i] = null;
    if (this.grips[i]) this.grips[i].userData.contact = false;
  }
  resetLocomotion() { for (let i = 0; i < 2; i++) this.resetHand(i); this.trackingValid = false; }
  syncRig() {
    const p = this.game.player;
    p.rig.position.copy(p.position); p.rig.rotation.y = p.yaw; p.rig.updateWorldMatrix(true, true);
  }
  captureTracking() {
    const xr = this.game.renderer.xr, frame = xr.getFrame(), space = xr.getReferenceSpace();
    const pose = frame && space ? frame.getViewerPose(space) : null;
    if (!pose) { this.resetLocomotion(); return; }
    this.headLocal.copy(pose.transform.position); this.headRotation.copy(pose.transform.orientation); this.trackingValid = true;
  }
  headPosition() { return this.game.player.rig.localToWorld(this.headLocal.clone()); }
  handTracked(i) {
    const source = this.sources[i];
    return this.trackingValid && !!source?.gripSpace && source.targetRayMode === 'tracked-pointer' && this.grips[i].visible;
  }
  select(i) {
    if (!this.active) return;
    this.controllers[i].userData.trigger = true;
    if (this.panelOpen && this.tryPanel(i)) return;
    if (this.sources[i]?.handedness === 'left') { this.panelOpen = !this.panelOpen; return; }
    if (!this.weaponHeld) this.game.interact();
  }
  tryPanel(i) {
    this.panel.updateWorldMatrix(true, false);
    const origin = this.controllers[i].getWorldPosition(new THREE.Vector3());
    const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(this.controllers[i].getWorldQuaternion(new THREE.Quaternion()));
    const ray = new THREE.Raycaster(origin, direction), hit = ray.intersectObject(this.panel)[0];
    if (!hit?.uv) return false;
    const y = 1 - hit.uv.y;
    if (y > .47 && y < .7) { this.panelOpen = false; this.game.player.switchWeapon((this.game.player.weaponIndex + 1) % 5); }
    if (y >= .7 && y < .89) { this.panelOpen = false; this.weaponHeld = !this.weaponHeld; this.game.player.handsMode = !this.weaponHeld; }
    if (y >= .89) this.game.renderer.xr.getSession()?.end();
    return true;
  }
  squeeze(i, down) {
    if (!this.active) return;
    const side = this.sources[i]?.handedness, p = this.game.player;
    if (side === 'right' && down) {
      if (p.vehicle) { this.game.vehicles.exit(); return; }
      const near = this.game.vehicles.nearest();
      if (near && !this.weaponHeld) { this.game.vehicles.enter(near); return; }
      this.weaponHeld = !this.weaponHeld; p.handsMode = !this.weaponHeld; this.pulse(i, .4, 60);
    }
    if (side === 'left') {
      const hand = this.position(i), hip = p.position.clone().add(new THREE.Vector3(-.25, .8, .05).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw));
      if (down && this.weaponHeld && hand.distanceTo(hip) < .65 && p.ammo[p.weaponIndex].reserve > 0) { this.magazineHeld = true; this.magazine.visible = true; this.game.audio.reload(); this.pulse(i, .3, 45); }
      if (!down && this.magazineHeld) {
        const insertion = this.weapon.localToWorld(new THREE.Vector3(0, -.16, -.1));
        if (hand.distanceTo(insertion) < .27) { p.reload(true); this.pulse(i, .65, 90); }
        this.magazineHeld = false; this.magazine.visible = false;
      }
      this.grips[i].userData.squeeze = down;
    }
  }
  locomotion(dt) {
    const g = this.game, p = g.player;
    this.syncRig();
    if (!this.trackingValid) return;
    // XR's ArrayCamera is parentless: getWorldPosition() on it returns tracking-
    // space coordinates, not the player's world position. Always use the rig.
    const head = this.headPosition(), correction = new THREE.Vector3(), push = new THREE.Vector3(), normals = [];
    let contacts = 0, pushes = 0;
    for (let i = 0; i < 2; i++) {
      if (!this.handTracked(i)) { this.resetHand(i); continue; }
      const target = this.position(i), side = this.sources[i].handedness;
      const shoulder = head.clone().add(new THREE.Vector3(side === 'left' ? -.18 : .18, -.2, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw));
      const delta = target.clone().sub(shoulder); if (delta.length() > 1.25) target.copy(shoulder).add(delta.setLength(1.25));
      const local = p.rig.worldToLocal(target.clone()), previous = this.previous[i], previousLocal = this.previousLocal[i];
      const localMotion = previousLocal ? local.clone().sub(previousLocal) : new THREE.Vector3();
      this.previous[i] = target.clone(); this.previousLocal[i] = local;
      // Reacquisition, teleport or a tracking jump must never impart momentum.
      if (!previous || !previousLocal || localMotion.length() > .35 || previous.distanceTo(target) > 1) { this.grips[i].userData.contact = false; continue; }
      if ((side === 'right' && this.weaponHeld) || (side === 'left' && this.magazineHeld)) { this.grips[i].userData.contact = false; continue; }
      const hit = sphereContact(target, .11, g.world.colliders) || sweepPalm(previous, target, g.world.colliders, .11);
      let touching = false;
      if (hit) {
        const penetration = hit.point.clone().sub(target).dot(hit.normal);
        // Resolve only along the surface normal. Moving away releases the hand.
        if (penetration > 0 && penetration < .35) {
          const c = hit.normal.clone().multiplyScalar(Math.min(.15, penetration));
          correction.add(c); normals.push(hit.normal); contacts++; touching = true;
          this.previous[i].add(c);
          // Gravity/depenetration moves the rig, not the physical controller.
          // Only an actual inward hand stroke can create a launch velocity.
          const motion = localMotion.applyAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
          if (motion.dot(hit.normal) < -.003) {
            push.add(motion.multiplyScalar(-1 / Math.max(dt, .008))); pushes++;
          }
          if (!this.grips[i].userData.contact) this.pulse(i, .22, 25);
        }
      }
      this.grips[i].userData.contact = touching;
    }
    if (contacts) {
      correction.divideScalar(contacts);
      moveBody(p.position, correction.divideScalar(dt), dt, g.world.colliders, .36, 1.45);
      for (const normal of normals) {
        const inward = p.velocity.dot(normal);
        if (inward < 0) p.velocity.addScaledVector(normal, -inward);
      }
      if (pushes) { push.divideScalar(pushes).clampLength(0, 8); push.y = Math.min(push.y, 6); p.velocity.copy(push); }
      this.syncRig();
    } else { const drag = Math.exp(-dt * (p.grounded ? 10 : 1.2)); p.velocity.x *= drag; p.velocity.z *= drag; }
    const headHit = sphereContact(this.headPosition(), .17, g.world.colliders);
    if (headHit) {
      const separation = headHit.point.sub(this.headPosition());
      // Head overlap cannot teleport the rig upwards or become jump momentum.
      if (separation.length() < .25) moveBody(p.position, separation.divideScalar(dt), dt, g.world.colliders, .36, 1.45);
    }
    const left = this.sideIndex('left'), right = this.sideIndex('right'), leftPad = this.sources[left]?.gamepad, rightPad = this.sources[right]?.gamepad;
    const axes = leftPad?.axes || [], x = axes[2] || 0, z = axes[3] || 0;
    if (g.profile.settings.vrMove && Math.hypot(x, z) > .15) {
      const move = new THREE.Vector3(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw).multiplyScalar(4.5); p.velocity.x = move.x; p.velocity.z = move.z;
    }
    const turn = rightPad?.axes[2] || 0;
    if (g.profile.settings.snap) { if (Math.abs(turn) > .7 && !this.snapLatch) { p.yaw -= Math.sign(turn) * Math.PI / 6; this.snapLatch = true; this.resetHand(0); this.resetHand(1); } if (Math.abs(turn) < .3) this.snapLatch = false; }
    else if (Math.abs(turn) > .2) { p.yaw -= turn * dt * 1.5; this.resetHand(0); this.resetHand(1); }
    // Touching the wrist panel also activates its buttons (in addition to rays).
    if (this.panelOpen && right >= 0) {
      const local = this.panel.worldToLocal(this.position(right));
      if (Math.abs(local.z) < .035 && Math.abs(local.x) < .33 && Math.abs(local.y) < .165 && !this.touchLatch) { this.touchLatch = true; this.tryPanel(right); }
      if (Math.abs(local.z) > .08) this.touchLatch = false;
    }
  }
  update(dt) {
    if (!this.active || !this.trackingValid) { this.weapon.visible = false; this.panel.visible = false; this.magazine.visible = false; return; }
    const g = this.game, p = g.player, right = this.sideIndex('right'), left = this.sideIndex('left');
    if (right >= 0) {
      if (this.lastWeapon !== p.weaponIndex) { g.scene.remove(this.weapon); this.weapon = makeWeapon(p.weaponIndex); g.scene.add(this.weapon); this.lastWeapon = p.weaponIndex; }
      this.weapon.position.copy(this.position(right)); this.weapon.quaternion.copy(this.grips[right].getWorldQuaternion(new THREE.Quaternion()));
      this.weapon.rotateX(-.18); this.weapon.visible = this.weaponHeld && p.hp > 0;
      const off = left >= 0 ? this.position(left) : null;
      const foregrip = this.weapon.localToWorld(new THREE.Vector3(0, 0, -.4));
      this.twoHanded = !!off && !this.magazineHeld && !!this.grips[left].userData.squeeze && off.distanceTo(foregrip) < .4;
      if (this.twoHanded) this.weapon.lookAt(off);
      if (this.controllers[right].userData.trigger && (this.weaponHeld || p.vehicle) && !this.panelOpen) g.fire();
    }
    if (this.magazineHeld && left >= 0) { this.magazine.position.copy(this.position(left)); this.magazine.quaternion.copy(this.grips[left].getWorldQuaternion(new THREE.Quaternion())); }
    this.panel.visible = p.hp > 0;
    if (left >= 0) { this.panel.position.copy(this.position(left)).add(new THREE.Vector3(0, .14, -.12)); this.panel.lookAt(this.headPosition()); }
    else this.panel.visible = false;
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) { this.hudTimer = .15; this.drawPanel(); }
  }
  drawPanel() {
    const c = this.canvas.getContext('2d'), g = this.game, p = g.player, a = p.ammo[p.weaponIndex];
    c.clearRect(0, 0, 1024, 512); c.fillStyle = '#172d26f2'; c.fillRect(0, 0, 1024, 512); c.strokeStyle = '#80d7be'; c.lineWidth = 8; c.strokeRect(4, 4, 1016, 504);
    c.fillStyle = '#f8d875'; c.font = 'bold 54px sans-serif'; c.fillText('BANANA OPS', 36, 70);
    c.fillStyle = '#f4efd7'; c.font = '38px sans-serif'; c.fillText(`HP ${Math.ceil(p.hp)}     ${a.magazine} / ${a.reserve}     ${g.rules.scores.join(' : ')}`, 36, 133);
    c.font = '29px sans-serif'; c.fillText(WEAPONS[p.weaponIndex].name, 36, 187);
    if (this.panelOpen) {
      for (const [y, text] of [[260, 'СЛЕДУЮЩЕЕ ОРУЖИЕ'], [365, this.weaponHeld ? 'УБРАТЬ ОРУЖИЕ / РУКИ' : 'ДОСТАТЬ ОРУЖИЕ'], [467, 'ВЫЙТИ ИЗ VR']]) { c.fillStyle = '#355449'; c.fillRect(20, y - 30, 984, 75); c.fillStyle = '#f3e7bd'; c.font = 'bold 33px sans-serif'; c.fillText(text, 42, y + 16); }
    } else { c.font = '29px sans-serif'; c.fillStyle = '#aed5c1'; c.fillText('ЛЕВЫЙ ТРИГГЕР — МЕНЮ', 36, 275); c.fillText('ПРАВЫЙ ХВАТ — ОРУЖИЕ / РУКИ', 36, 337); c.fillText('МАГАЗИН: ЛЕВОЕ БЕДРО → ОРУЖИЕ', 36, 403); }
    this.texture.needsUpdate = true;
  }
  aim() {
    const right = this.sideIndex('right');
    if (this.weaponHeld && right >= 0) return { origin: this.weapon.localToWorld(new THREE.Vector3(0, 0, -.3)), direction: new THREE.Vector3(0, 0, -1).applyQuaternion(this.weapon.getWorldQuaternion(new THREE.Quaternion())).normalize() };
    const rotation = this.game.player.rig.getWorldQuaternion(new THREE.Quaternion()).multiply(this.headRotation);
    return { origin: this.headPosition(), direction: new THREE.Vector3(0, 0, -1).applyQuaternion(rotation) };
  }
  driveInput() { const pad = this.sources[this.sideIndex('left')]?.gamepad, r = this.sources[this.sideIndex('right')]?.gamepad; return { x: pad?.axes[2] || 0, y: pad?.axes[3] || 0, climb: r?.axes[3] ? -r.axes[3] : 0, fire: this.controllers[this.sideIndex('right')]?.userData.trigger }; }
  handPositions() { const left = this.sideIndex('left'), right = this.sideIndex('right'); return left >= 0 && right >= 0 ? [...this.position(left).toArray(), ...this.position(right).toArray()] : null; }
  pulse(index, strength, duration) { this.sources[index]?.gamepad?.hapticActuators?.[0]?.pulse(strength, duration)?.catch?.(() => {}); }
}
