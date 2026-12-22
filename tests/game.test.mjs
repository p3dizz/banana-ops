import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { clamp, defaultProfile, levelForXP, MODES, SKINS, VEHICLE_TYPES, WEAPONS } from '../src/config.js';
import { moveBody, rayBoxDistance, sphereContact, sweepPalm, worldHit } from '../src/physics.js';

test('weapon roster has playable stats, finite reserves and independent identities', () => {
  assert.equal(WEAPONS.length, 9);
  assert.equal(new Set(WEAPONS.map(w => w.id)).size, WEAPONS.length);
  for (const w of WEAPONS) {
    assert.ok(w.damage > 0 && w.interval > 0 && w.magazine > 0 && w.reserve > 0 && w.range > 0);
    assert.ok(w.reload > 0 && w.spread >= 0 && w.pellets >= 1);
    assert.equal(w.cost === undefined, w.unlock === 0);
  }
  assert.equal(WEAPONS.find(w => w.id === 'shotgun').pellets, 8);
  assert.equal(WEAPONS.find(w => w.id === 'rocket').explosive, true);
});

test('playable profiles and mode/vehicle configuration have valid defaults', () => {
  const p = defaultProfile();
  assert.deepEqual(p.weapons, [0, 1, 2, 3, 4]);
  assert.deepEqual(p.skins, [0]);
  assert.equal(levelForXP(0), 1); assert.equal(levelForXP(600), 3); assert.equal(levelForXP(1350), 4);
  assert.equal(Object.keys(MODES).length, 7); assert.equal(SKINS.length, 4);
  assert.deepEqual(Object.keys(VEHICLE_TYPES).sort(), ['apc', 'heli', 'jeep', 'plane', 'tank', 'truck', 'turret']);
  assert.equal(clamp(4, 0, 2), 2); assert.equal(clamp(-3, 0, 2), 0);
});

test('swept body motion collides with a wall, lands on a ledge and clamps the arena edge', () => {
  const wall = new THREE.Box3(new THREE.Vector3(1, 0, -2), new THREE.Vector3(2, 4, 2));
  const pos = new THREE.Vector3(0, 1, 0), vel = new THREE.Vector3(10, 0, 0);
  moveBody(pos, vel, .2, [wall]);
  assert.ok(pos.x <= .63); assert.equal(vel.x, 0);
  const ledge = new THREE.Box3(new THREE.Vector3(-2, 1, -2), new THREE.Vector3(2, 2, 2));
  const falling = new THREE.Vector3(0, 1.8, 0), speed = new THREE.Vector3(0, -7, 0);
  assert.equal(moveBody(falling, speed, .08, [ledge]), true);
  assert.equal(falling.y, 2); assert.equal(speed.y, 0);
  const edge = new THREE.Vector3(119.8, 2, 0), forward = new THREE.Vector3(15, 0, 0);
  moveBody(edge, forward, .3, []); assert.equal(edge.x, 120);
});

test('palms sweep walls and ray hits return the nearest collider or floor', () => {
  const box = new THREE.Box3(new THREE.Vector3(1, 0, -1), new THREE.Vector3(2, 3, 1));
  const contact = sphereContact(new THREE.Vector3(.85, 1, 0), .2, [box]);
  assert.ok(contact); assert.ok(contact.point.x < .82); assert.equal(contact.normal.x, -1);
  assert.ok(sweepPalm(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1.5, 1, 0), [box]));
  const hit = worldHit(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), [box], 20);
  assert.equal(hit.hit, true); assert.ok(Math.abs(hit.distance - 1) < .001); assert.equal(hit.normal.x, -1);
  const ground = worldHit(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0), [], 20);
  assert.equal(ground.hit, true); assert.equal(ground.point.y, 0);
  const rayDistance = rayBoxDistance(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), box);
  assert.ok(Math.abs(rayDistance - 1) < .001);
});

