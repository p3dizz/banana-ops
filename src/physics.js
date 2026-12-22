import * as THREE from 'three';
import { clamp } from './config.js';

// Upright capsule approximated by a swept cylinder, with substeps against AABBs.
// Collision/rendering use the same bounds; palms use sphere-versus-AABB contacts.
export function moveBody(position, velocity, dt, colliders, radius = .38, height = 1.65) {
  let grounded = false;
  const steps = Math.max(1, Math.ceil(velocity.length() * dt / .22));
  const step = dt / steps;
  for (let n = 0; n < steps; n++) {
    for (const axis of ['x', 'z', 'y']) {
      const oldY = position.y;
      position[axis] += velocity[axis] * step;
      for (const box of colliders) {
        if (position.x + radius <= box.min.x || position.x - radius >= box.max.x || position.z + radius <= box.min.z || position.z - radius >= box.max.z || position.y >= box.max.y - .001 || position.y + height <= box.min.y) continue;
        if (axis === 'y') {
          if (velocity.y <= 0 && oldY >= box.max.y - .12) { position.y = box.max.y; velocity.y = 0; grounded = true; }
          else if (velocity.y > 0) { position.y = box.min.y - height; velocity.y = 0; }
          else if (position.y > box.min.y) { position.y = box.max.y; velocity.y = 0; grounded = true; }
        } else if (velocity[axis] > 0) { position[axis] = box.min[axis] - radius; velocity[axis] = 0; }
        else if (velocity[axis] < 0) { position[axis] = box.max[axis] + radius; velocity[axis] = 0; }
      }
    }
    if (position.y <= 0) { position.y = 0; velocity.y = Math.max(0, velocity.y); grounded = true; }
    position.x = clamp(position.x, -120, 120); position.z = clamp(position.z, -120, 120);
  }
  return grounded;
}

export function sphereContact(point, radius, colliders) {
  if (point.y < radius) return { point: new THREE.Vector3(point.x, radius, point.z), normal: new THREE.Vector3(0, 1, 0) };
  for (const box of colliders) {
    const nearest = point.clone().clamp(box.min, box.max);
    const delta = point.clone().sub(nearest);
    if (delta.lengthSq() >= radius * radius) continue;
    if (delta.lengthSq() < .000001) {
      const faces = [
        [Math.abs(point.x - box.min.x), new THREE.Vector3(-1, 0, 0), 'x', box.min.x - radius],
        [Math.abs(box.max.x - point.x), new THREE.Vector3(1, 0, 0), 'x', box.max.x + radius],
        [Math.abs(point.y - box.min.y), new THREE.Vector3(0, -1, 0), 'y', box.min.y - radius],
        [Math.abs(box.max.y - point.y), new THREE.Vector3(0, 1, 0), 'y', box.max.y + radius],
        [Math.abs(point.z - box.min.z), new THREE.Vector3(0, 0, -1), 'z', box.min.z - radius],
        [Math.abs(box.max.z - point.z), new THREE.Vector3(0, 0, 1), 'z', box.max.z + radius]
      ].sort((a, b) => a[0] - b[0]);
      const result = point.clone(); result[faces[0][2]] = faces[0][3];
      return { point: result, normal: faces[0][1] };
    }
    delta.normalize();
    return { point: nearest.addScaledVector(delta, radius), normal: delta };
  }
  return null;
}

export function sweepPalm(from, to, colliders, radius = .13) {
  const steps = Math.min(32, Math.max(1, Math.ceil(from.distanceTo(to) / (radius * .7))));
  for (let i = 1; i <= steps; i++) {
    const p = from.clone().lerp(to, i / steps);
    const hit = sphereContact(p, radius, colliders);
    if (hit) return hit;
  }
  return null;
}

export function rayBoxDistance(origin, direction, box) {
  const hit = new THREE.Ray(origin, direction).intersectBox(box, new THREE.Vector3());
  return hit ? origin.distanceTo(hit) : Infinity;
}
export function worldHit(origin, direction, colliders, maxDistance = 300) {
  let distance = maxDistance;
  let normal = new THREE.Vector3(0, 1, 0);
  if (direction.y < -.00001 && origin.y > 0) distance = Math.min(distance, -origin.y / direction.y);
  for (const box of colliders) {
    const d = rayBoxDistance(origin, direction, box);
    if (d < distance && d > .035) {
      distance = d;
      const p = origin.clone().addScaledVector(direction, d);
      const candidates = [
        [Math.abs(p.x - box.min.x), -1, 0, 0], [Math.abs(p.x - box.max.x), 1, 0, 0],
        [Math.abs(p.y - box.min.y), 0, -1, 0], [Math.abs(p.y - box.max.y), 0, 1, 0],
        [Math.abs(p.z - box.min.z), 0, 0, -1], [Math.abs(p.z - box.max.z), 0, 0, 1]
      ].sort((a, b) => a[0] - b[0]);
      normal.set(...candidates[0].slice(1));
    }
  }
  return { distance, point: origin.clone().addScaledVector(direction, distance), normal, hit: distance < maxDistance };
}
