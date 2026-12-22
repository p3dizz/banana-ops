import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { XRSystem } from '../src/xr.js';
import { moveBody } from '../src/physics.js';

// Exercise the real XR locomotion code with synthetic local-floor poses. No
// headset/DOM constructor is required; physics must not query the render camera.
function fixture() {
  const player = { position: new THREE.Vector3(-55, .3, 0), velocity: new THREE.Vector3(), yaw: 0, rig: new THREE.Group(), grounded: true };
  const head = new THREE.Vector3(0, 1.65, 0);
  let tracking = true;
  const space = {};
  const game = {
    player,
    profile: { settings: { vrMove: false, snap: true } },
    world: { colliders: [
      new THREE.Box3(new THREE.Vector3(-69, 0, -13.5), new THREE.Vector3(-41, .3, 13.5)),
      // Where an incorrectly untransformed headset used to collide every frame.
      new THREE.Box3(new THREE.Vector3(-3, 1.2, -3), new THREE.Vector3(3, 4.2, 3))
    ] },
    renderer: { xr: {
      getFrame: () => ({ getViewerPose: () => tracking ? { transform: { position: head, orientation: new THREE.Quaternion() } } : null }),
      getReferenceSpace: () => space,
      getCamera: () => { throw new Error('Render-camera coordinates must not drive gameplay physics'); }
    } }
  };
  const xr = Object.create(XRSystem.prototype);
  Object.assign(xr, {
    game, active: true, headLocal: new THREE.Vector3(), headRotation: new THREE.Quaternion(), trackingValid: false,
    previous: [null, null], previousLocal: [null, null], weaponHeld: false, magazineHeld: false, panelOpen: false,
    sources: ['left', 'right'].map(handedness => ({ handedness, gripSpace: {}, targetRayMode: 'tracked-pointer', gamepad: { axes: [0, 0, 0, 0] } })),
    grips: [new THREE.Group(), new THREE.Group()], pulse: () => {}
  });
  xr.grips.forEach((grip, i) => { grip.position.set(i ? .3 : -.3, 1.05, -.4); player.rig.add(grip); });
  const step = (dt = 1 / 90) => {
    xr.captureTracking(); xr.locomotion(dt);
    player.velocity.y -= 19 * dt;
    player.grounded = moveBody(player.position, player.velocity, dt, game.world.colliders, .36, 1.45);
    xr.syncRig();
  };
  return { game, xr, player, head, step, track: value => { tracking = value; } };
}

test('XR head and aim are transformed from local-floor through the player rig', () => {
  const { xr, player, step } = fixture();
  player.yaw = Math.PI / 2; step();
  const worldHead = xr.headPosition(), aim = xr.aim();
  assert.ok(Math.abs(worldHead.x + 55) < 1e-8);
  assert.ok(Math.abs(worldHead.y - 1.95) < 1e-8);
  assert.ok(aim.origin.distanceTo(worldHead) < 1e-8);
  assert.ok(aim.direction.distanceTo(new THREE.Vector3(-1, 0, 0)) < 1e-8);
});

test('stationary XR controllers do not fly or gain velocity over 1,800 frames', () => {
  const { xr, player, step } = fixture();
  for (let frame = 0; frame < 1800; frame++) step();
  assert.ok(Math.abs(player.position.y - .3) < 1e-8);
  assert.equal(player.velocity.y, 0);
  assert.ok(Math.abs(player.position.x + 55) < 1e-8);
  assert.ok(xr.headPosition().y < 2);
});

test('palms resting against a surface do not convert depenetration into thrust', () => {
  const { xr, player, head, step } = fixture();
  head.y = 1.2; // Crouch so the floor is within the avatar's arm reach.
  xr.grips.forEach(grip => { grip.position.y = .08; });
  let maxHeight = 0, maxVelocity = 0;
  for (let i = 0; i < 900; i++) { step(); maxHeight = Math.max(maxHeight, player.position.y); maxVelocity = Math.max(maxVelocity, player.velocity.y); }
  assert.ok(maxHeight < .35, `resting height grew to ${maxHeight}`);
  assert.equal(maxVelocity, 0);
});

test('a real downward palm stroke launches once and gravity returns the player', () => {
  const { xr, player, head, step } = fixture();
  head.y = 1.2;
  xr.grips.forEach(grip => { grip.position.y = .17; }); step();
  xr.grips.forEach(grip => { grip.position.y = .08; }); step();
  assert.ok(player.velocity.y > 0 && player.velocity.y <= 6);
  assert.ok(player.position.y > .3);
  xr.grips.forEach(grip => { grip.position.y = 1.05; });
  let peak = player.position.y;
  for (let i = 0; i < 450; i++) { step(); peak = Math.max(peak, player.position.y); }
  assert.ok(peak < 1.6, `a single stroke climbed to ${peak}`);
  assert.ok(Math.abs(player.position.y - .3) < 1e-8);
  assert.equal(player.velocity.y, 0);
});

test('lost, invisible and reacquired controller poses cannot impart launch momentum', () => {
  const { xr, player, step, track } = fixture();
  step(); track(false); xr.grips.forEach(grip => { grip.position.set(0, -10, 0); });
  for (let i = 0; i < 30; i++) step();
  assert.equal(player.position.y, .3);
  track(true); xr.grips.forEach(grip => { grip.visible = false; });
  for (let i = 0; i < 30; i++) step();
  xr.grips.forEach(grip => { grip.visible = true; grip.position.y = .08; }); step();
  assert.equal(player.velocity.y, 0);
  assert.equal(player.position.y, .3);
  xr.resetLocomotion(); xr.grips.forEach(grip => { grip.position.y = 1.05; }); step();
  assert.equal(player.velocity.y, 0);
});

test('a player already in the air falls even when headset tracking temporarily disappears', () => {
  const { player, step, track } = fixture();
  player.position.y = 6; track(false);
  for (let i = 0; i < 180; i++) step();
  assert.equal(player.position.y, .3); assert.equal(player.velocity.y, 0);
});
