import * as THREE from 'three';
import { SKINS, WEAPONS, VEHICLE_TYPES } from './config.js';

const materials = new Map();
export const mat = (color, roughness = .85, metalness = 0) => {
  const key = `${color}-${roughness}-${metalness}`;
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  return materials.get(key);
};
const geometries = { box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(1, 12, 8), cylinder: new THREE.CylinderGeometry(1, 1, 1, 12), cone: new THREE.ConeGeometry(1, 1, 7) };
export function mesh(parent, shape, size, position, color, options = {}) {
  const item = new THREE.Mesh(geometries[shape] || geometries.box, typeof color === 'object' ? color : mat(color));
  item.scale.set(...size); item.position.set(...position); item.castShadow = options.shadow !== false; item.receiveShadow = true;
  if (options.rotation) item.rotation.set(...options.rotation);
  parent.add(item); return item;
}
export const box = (parent, size, pos, color, options) => mesh(parent, 'box', size, pos, color, options);

export function makeTrooper(skin = 0, team = 0) {
  const root = new THREE.Group();
  const colors = SKINS[skin] || SKINS[0];
  const body = new THREE.Group(); root.add(body);
  const capsule = new THREE.Mesh(new THREE.CapsuleGeometry(.4, .55, 6, 12), mat(colors.body));
  capsule.position.y = 1.06; capsule.castShadow = true; body.add(capsule);
  mesh(body, 'ball', [.405, .41, .405], [0, .72, 0], colors.suit);
  box(body, [.58, .46, .15], [0, .86, -.33], colors.suit);
  for (const x of [-.24, .24]) box(body, [.085, .48, .07], [x, 1.13, -.36], colors.suit);
  box(body, [.29, .23, .09], [0, .88, -.43], 0x3e4b40);
  box(body, [.12, .08, .025], [0, .9, -.485], 0xe2d5a1);
  // A silver goggle rim, recessed white eye and individual iris.
  for (const x of [-.18, .18]) {
    mesh(body, 'cylinder', [.205, .13, .205], [x, 1.34, -.355], mat(0xacb8b4, .3, .7), { rotation: [Math.PI / 2, 0, 0] });
    mesh(body, 'cylinder', [.16, .016, .16], [x, 1.34, -.43], 0xf9f5d8, { rotation: [Math.PI / 2, 0, 0] });
    mesh(body, 'ball', [.075, .09, .035], [x, 1.34, -.447], 0x78512d);
    mesh(body, 'ball', [.035, .055, .015], [x, 1.34, -.48], 0x16231f);
    mesh(body, 'ball', [.015, .02, .01], [x - .015, 1.37, -.493], 0xffffff);
  }
  box(body, [.79, .09, .5], [0, 1.34, .035], 0x353f37);
  // Rearrange goggles in front of strap (depth resolves naturally).
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(.45, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(colors.helmet));
  helmet.position.y = 1.55; helmet.scale.y = .8; helmet.castShadow = true; body.add(helmet);
  mesh(body, 'cylinder', [.47, .065, .47], [0, 1.55, 0], colors.helmet);
  box(body, [.2, .08, .025], [0, 1.7, -.39], team === 0 ? 0x63d6c2 : 0xef8c65);
  box(body, [.16, .025, .03], [0, 1.09, -.395], 0x6c4826);
  box(body, [.45, .5, .2], [0, 1.03, .4], 0x4c5946);
  const arms = [], hands = [], legs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * .43, 1.22, 0); body.add(arm);
    mesh(arm, 'cylinder', [.105, .38, .105], [side * .07, -.17, 0], colors.body, { rotation: [0, 0, side * .18] });
    mesh(arm, 'ball', [.15, .15, .15], [side * .1, -.39, -.015], 0x303e35);
    arms.push(arm);
    const hand = new THREE.Object3D(); hand.position.set(side * .1, -.4, 0); arm.add(hand); hands.push(hand);
    const leg = new THREE.Group(); leg.position.set(side * .19, .55, 0); body.add(leg);
    mesh(leg, 'cylinder', [.13, .31, .13], [0, -.13, 0], colors.suit);
    box(leg, [.29, .19, .4], [0, -.36, -.07], 0x303b34); legs.push(leg);
  }
  const gun = makeWeapon(0); gun.scale.setScalar(.7); gun.position.set(.43, 1.02, -.3); body.add(gun);
  root.userData = { body, arms, hands, legs, gun, phase: Math.random() * 8, skin, team };
  return root;
}

export function animateTrooper(root, dt, speed = 0, time = 0, state = 'idle') {
  const { body, arms, legs, phase } = root.userData;
  const stride = Math.sin(time * 11 + phase) * Math.min(1, speed / 5);
  body.position.y = Math.abs(stride) * .055;
  legs[0].rotation.x = stride * .7; legs[1].rotation.x = -stride * .7;
  arms[0].rotation.x = -stride * .45 - .35; arms[1].rotation.x = -.85;
  body.rotation.z *= Math.exp(-dt * 8);
  if (state === 'hurt') body.rotation.z = Math.sin(time * 50) * .12;
  if (state === 'victory') { arms[0].rotation.x = -2.5; arms[1].rotation.x = -2.5; body.position.y += Math.abs(Math.sin(time * 5)) * .18; }
  if (state === 'dead') body.rotation.z = Math.min(Math.PI / 2, body.rotation.z + dt * 5);
}

export function makeWeapon(index = 0) {
  const w = WEAPONS[index] || WEAPONS[0], g = new THREE.Group();
  const dark = 0x303c38, steel = mat(0x697771, .35, .65);
  const pistol = w.id === 'pistol', rocket = w.id === 'rocket', sniper = ['sniper', 'rail'].includes(w.id), lmg = w.id === 'lmg';
  const length = pistol ? .34 : sniper ? 1.05 : rocket ? 1.25 : .72;
  if (rocket) {
    mesh(g, 'cylinder', [.13, length, .13], [0, 0, -.33], w.color, { rotation: [Math.PI / 2, 0, 0] });
    mesh(g, 'cone', [.18, .25, .18], [0, 0, -.99], dark, { rotation: [-Math.PI / 2, 0, 0] });
  } else {
    box(g, [.15, .18, length * .55], [0, 0, -length * .25], w.color);
    mesh(g, 'cylinder', [.028, length * .5, .028], [0, .012, -length * .75], steel, { rotation: [Math.PI / 2, 0, 0] });
    box(g, [.11, .05, length * .7], [0, .115, -length * .3], dark);
    if (!pistol) {
      box(g, [.12, .18, .3], [0, -.025, .18], dark);
      box(g, [.17, .24, .055], [0, -.025, .34], dark);
      box(g, [.13, .14, .25], [0, -.025, -length * .55], dark);
    }
    if (sniper) {
      mesh(g, 'cylinder', [.07, .34, .07], [0, .2, -.22], dark, { rotation: [Math.PI / 2, 0, 0] });
      mesh(g, 'cylinder', [.056, .015, .056], [0, .2, -.395], mat(0x69c9c0, .15, .4), { rotation: [Math.PI / 2, 0, 0] });
    } else box(g, [.04, .06, .04], [0, .17, -.3], dark);
    const mag = box(g, [lmg ? .25 : .1, lmg ? .19 : .26, .16], [0, -.2, -.1], dark); mag.name = 'magazine';
  }
  box(g, [.09, .23, .1], [0, -.18, .07], dark, { rotation: [.2, 0, 0] });
  if (['plasma', 'rail'].includes(w.id)) {
    const glow = new THREE.MeshStandardMaterial({ color: w.color, emissive: w.color, emissiveIntensity: 2 });
    for (const side of [-1, 1]) box(g, [.018, .05, .4], [side * .085, 0, -.3], glow);
  }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .01, rocket ? -1.13 : -length); g.add(muzzle);
  g.userData.muzzle = muzzle; g.userData.index = index;
  return g;
}

export function makeVehicle(type) {
  const c = VEHICLE_TYPES[type], g = new THREE.Group(), [w, h, l] = c.size;
  const dark = 0x303e37, tire = 0x303734, glass = mat(0x7dafa5, .2, .35);
  const wheels = [], rotor = new THREE.Group();
  if (type === 'turret') {
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3;
      const leg = box(g, [.12, 1.2, .12], [Math.sin(a) * .4, .5, Math.cos(a) * .4], dark); leg.rotation.z = Math.sin(a) * .5; leg.rotation.x = Math.cos(a) * .5;
    }
    box(g, [.8, .4, .5], [0, 1.4, 0], c.color);
    box(g, [.14, .14, 1.7], [0, 1.45, -.85], dark);
    box(g, [.9, .6, .1], [0, 1.35, -.25], c.color);
  } else if (type === 'heli' || type === 'plane') {
    mesh(g, 'ball', [w * .4, h * .6, l * .42], [0, 1.6, 0], c.color);
    mesh(g, 'ball', [w * .35, h * .4, l * .21], [0, 1.75, -l * .24], glass);
    box(g, [.3, .3, l * .65], [0, 1.65, l * .5], c.color);
    box(g, [type === 'plane' ? w : 2.5, .12, .8], [0, 1.8, l * .7], c.color);
    box(g, [.12, 1.3, .8], [0, 2.25, l * .64], c.color);
    for (const s of [-1, 1]) box(g, [.15, .15, 3.6], [s * .9, .5, 0], dark);
    if (type === 'heli') {
      box(g, [.15, .8, .15], [0, 2.9, 0], dark);
      rotor.position.y = 3.25; g.add(rotor);
      box(rotor, [9, .045, .22], [0, 0, 0], dark); box(rotor, [.22, .045, 9], [0, 0, 0], dark);
    } else {
      box(g, [w * 1.65, .14, 1.2], [0, 1.45, .1], c.color);
      rotor.position.set(0, 1.5, -3); rotor.rotation.x = Math.PI / 2; g.add(rotor);
      box(rotor, [3, .06, .13], [0, 0, 0], dark); box(rotor, [.13, .06, 3], [0, 0, 0], dark);
    }
  } else {
    box(g, [w, h * .65, l], [0, h * .65, 0], c.color);
    if (type === 'tank') {
      for (const s of [-1, 1]) {
        box(g, [.65, 1, l * 1.03], [s * w * .43, .6, 0], tire);
        for (let i = 0; i < 6; i++) mesh(g, 'cylinder', [.34, .67, .34], [s * w * .43, .62, (i - 2.5) * .79], dark, { rotation: [0, 0, Math.PI / 2] });
      }
      mesh(g, 'cylinder', [1.18, .68, 1.18], [0, 2, .2], c.color);
      box(g, [.23, .23, 3.8], [0, 2.1, -2.1], dark);
      box(g, [.6, .12, .8], [.3, 2.4, .1], dark);
    } else {
      const axles = type === 'apc' || type === 'truck' ? [-l * .34, l * .05, l * .34] : [-l * .32, l * .32];
      for (const s of [-1, 1]) for (const z of axles) {
        const wheel = mesh(g, 'cylinder', [.57, .4, .57], [s * w * .5, .58, z], tire, { rotation: [0, 0, Math.PI / 2] }); wheels.push(wheel);
        mesh(g, 'cylinder', [.25, .42, .25], [s * w * .5, .58, z], dark, { rotation: [0, 0, Math.PI / 2] });
      }
      box(g, [w * .85, h * .55, l * .38], [0, h * 1.1, -l * .08], c.color);
      box(g, [w * .73, h * .31, .06], [0, h * 1.13, -l * .28], glass);
      for (const s of [-1, 1]) box(g, [.04, h * .3, l * .28], [s * w * .433, h * 1.13, -l * .08], glass);
      if (type === 'truck') box(g, [w * .95, 1.35, l * .5], [0, 2.2, l * .24], 0x6c795b);
      if (type === 'apc') { box(g, [.8, .4, 1], [0, 2.6, .2], dark); box(g, [.12, .12, 1.8], [0, 2.75, -.75], dark); }
    }
    for (const s of [-1, 1]) {
      box(g, [.3, .18, .06], [s * w * .33, 1.05, -l * .505], 0xffdf9c);
      box(g, [.24, .15, .06], [s * w * .33, 1.05, l * .505], 0x994d38);
    }
  }
  g.userData = { wheels, rotor, type };
  return g;
}

export function label(text, color = '#eae5cc', width = 512, height = 128) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#1c3029'; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.strokeRect(6, 6, width - 12, height - 12);
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `bold ${height * .43}px sans-serif`; ctx.fillText(text, width / 2, height / 2, width - 24);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
}
