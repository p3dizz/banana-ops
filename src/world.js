import * as THREE from 'three';
import { box, mesh, mat, label } from './models.js';

export class World {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.colliders = []; this.pickups = []; this.flags = []; this.points = [];
    this.spawns = [new THREE.Vector3(-55, 0, 0), new THREE.Vector3(55, 0, 0)];
    this.zones = [
      { x: -58, z: 0, name: 'БАЗА «КЕДР»', color: '#65d6c1' }, { x: 55, z: 0, name: 'БАЗА «ДЮНА»', color: '#ee9974' },
      { x: -63, z: -62, name: 'СОСНОВЫЙ ЛЕС' }, { x: 0, z: -60, name: 'СТАРЫЙ ГОРОД' },
      { x: 62, z: -65, name: 'АЭРОДРОМ' }, { x: 67, z: 65, name: 'СУХОЕ ПЛАТО' },
      { x: -65, z: 65, name: 'СКАЛЬНЫЙ ХРЕБЕТ' }, { x: 0, z: 60, name: 'ТОННЕЛИ' }, { x: 0, z: 0, name: 'ПЕРЕКРЁСТОК' }
    ];
    this.build(); this.buildNavigation();
  }
  solid(size, position, color, parent = this.group) {
    const m = box(parent, size, position, color);
    this.colliders.push(new THREE.Box3(new THREE.Vector3(position[0] - size[0] / 2, position[1] - size[1] / 2, position[2] - size[2] / 2), new THREE.Vector3(position[0] + size[0] / 2, position[1] + size[1] / 2, position[2] + size[2] / 2)));
    return m;
  }
  sign(text, pos, rotation = 0, color) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.75), label(text, color)); sign.position.set(...pos); sign.rotation.y = rotation; this.group.add(sign); return sign;
  }
  build() {
    const g = this.group;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), mat(0xaaa981));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
    for (const [x, z, r, color] of [[-65, -65, 46, 0x7c9572], [62, 60, 48, 0xc4b080], [-64, 62, 46, 0x969c83], [0, -63, 42, 0x9e9f88]]) {
      const patch = new THREE.Mesh(new THREE.CircleGeometry(r, 12), mat(color)); patch.rotation.x = -Math.PI / 2; patch.position.set(x, .012, z); patch.receiveShadow = true; g.add(patch);
    }
    // Road network with broken centre lines.
    for (const [sx, sz] of [[238, 9], [9, 238]]) box(g, [sx, .025, sz], [0, .02, 0], 0x7d8473, { shadow: false });
    for (let i = -112; i <= 112; i += 8) {
      box(g, [3.4, .012, .12], [i, .04, 0], 0xe2d3a1, { shadow: false });
      box(g, [.12, .012, 3.4], [0, .04, i], 0xe2d3a1, { shadow: false });
    }
    // Bases with open entrances, climbable towers and hangars.
    for (let team = 0; team < 2; team++) {
      const x = team ? 55 : -55, color = team ? 0xbd8e6d : 0x718d78;
      this.solid([28, .3, 27], [x, .15, 0], 0x929981);
      this.building(x, 11, 15, 8, 7, color, true);
      this.building(x - 9, -9, 8, 6, 6, color, false);
      this.tower(x + 11, -10, team);
      for (const z of [-15, 15]) for (const dx of [-9, 8]) this.solid([9, 1.35, .7], [x + dx, .675, z], 0x7f8871);
      this.sign(team ? 'DUNE / 02' : 'CEDAR / 01', [x, 7.1, 3.4], 0, team ? '#efae88' : '#8ae2cf');
      const flag = new THREE.Group(); flag.position.set(x, .3, 0); g.add(flag);
      mesh(flag, 'cylinder', [.065, 5, .065], [0, 2.5, 0], 0xd1d2b8);
      const cloth = box(flag, [1.7, 1.1, .045], [.85, 4.15, 0], team ? 0xed936a : 0x5bcbb6);
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.5, 40), new THREE.MeshBasicMaterial({ color: team ? 0xed936a : 0x5bcbb6, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = .02; flag.add(ring);
      this.flags.push({ group: flag, cloth, home: flag.position.clone(), team, carrier: null });
    }
    // Central elevated parkour objective; each step is a real collider.
    this.solid([17, 1.2, 17], [0, .6, 0], 0x89967c);
    for (let i = 0; i < 5; i++) this.solid([4, .38 * (i + 1), 2], [-7, .19 * (i + 1), 11 - i * 1.8], 0xa9ac8e);
    this.solid([6, 3, 6], [0, 2.7, 0], 0xa8ae92);
    for (const x of [-7, 7]) for (const z of [-7, 7]) this.solid([1.2, 4.3, 1.2], [x, 2.15, z], 0x667b66);
    this.solid([17, .5, 2], [0, 4.5, -7], 0x72876e);
    this.solid([2, .5, 17], [7, 4.5, 0], 0x72876e);
    this.sign('OUTPOST / 07', [0, 3.1, 3.04]);
    // Town: openings and multiple roof heights, rather than sealed visual boxes.
    const buildings = [[-21, -48, 11, 8, 10], [-6, -58, 10, 13, 12], [13, -48, 12, 7, 9], [19, -71, 13, 16, 11], [-20, -75, 12, 11, 12], [1, -83, 9, 8, 10]];
    buildings.forEach(([x, z, w, h, d], i) => this.building(x, z, w, h, d, [0xb6ae8e, 0x899789, 0xa3a58d][i % 3], true));
    this.solid([22, .35, 2.4], [-5, 8.1, -48], 0x6a7866);
    this.solid([2.4, .35, 22], [19, 7, -59], 0x6a7866);
    // Forest, deterministic placement, trunks collide and branches are platforms.
    let seed = 741;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 58; i++) {
      const x = -103 + rand() * 66, z = -108 + rand() * 74, h = 7 + rand() * 11;
      if (Math.abs(x + 55) < 9 && z > -40) continue;
      this.solid([.75, h, .75], [x, h / 2, z], 0x7b7254);
      for (let j = 0; j < 3; j++) mesh(g, 'cone', [3.3 - j * .6, h * .48, 3.3 - j * .6], [x, h * .65 + j * h * .16, z], [0x4c7254, 0x587b55, 0x64865e][j]);
      if (i % 3 === 0) this.solid([4, .3, 2], [x + 1, h * .48, z], 0x7e805e);
    }
    this.solid([18, .3, 3], [-62, 7, -56], 0x8d8b63);
    // Runway, hangar, control tower.
    box(g, [23, .04, 90], [69, .035, -67], 0x777f71);
    for (let z = -104; z < -25; z += 9) box(g, [.45, .02, 4], [69, .065, z], 0xe7dec3, { shadow: false });
    for (const x of [59, 79]) box(g, [.2, .02, 86], [x, .065, -67], 0xdfd7b7, { shadow: false });
    this.building(98, -64, 21, 9, 22, 0x7a8b78, true);
    this.tower(46, -89, 0); this.sign('AIRFIELD 04', [98, 7, -52.9]);
    // Desert rocks and a military obstacle course.
    for (let i = 0; i < 23; i++) {
      const x = 36 + rand() * 70, z = 35 + rand() * 72, h = 1 + rand() * 5;
      this.solid([3 + rand() * 4, h, 3 + rand() * 4], [x, h / 2, z], [0xb4a582, 0xc1ae85, 0xa69d7b][i % 3]);
    }
    for (let i = 0; i < 7; i++) {
      this.solid([2, .6 + i * .35, 2], [26 + i * 3.5, .3 + i * .175, 30], 0x798774);
      this.solid([.5, 3.5, 4], [27 + i * 5, 1.75, 43], 0x818a6f);
    }
    this.sign('TRAINING / PARKOUR', [40, 4, 44]);
    // Mountain stairs with ledges and a summit pickup.
    for (let i = 0; i < 9; i++) this.solid([20 - i * 1.3, 2 + i * 1.8, 15], [-80 + i * 3.7, 1 + i * .9, 73 + i * 2], [0x8c9482, 0x99a08b, 0x858e7b][i % 3]);
    for (let i = 0; i < 14; i++) this.solid([3, .85, 3.2], [-94 + i * 3.2, .425 + i * .85, 60], 0x9ca18a);
    // Traversable underground-style covered bunker. Door openings are genuine.
    this.solid([38, .25, 14], [0, .125, 70], 0x8f9883);
    this.solid([38, 4, 1], [0, 2, 63], 0x737e6d);
    this.solid([38, 4, 1], [0, 2, 77], 0x737e6d);
    this.solid([38, 1, 15], [0, 4.5, 70], 0x8a947e);
    for (const x of [-12, 0, 12]) {
      this.solid([.6, 4, 4], [x, 2, 65.5], 0x647361);
      box(g, [3, .06, .2], [x, 3.92, 70], mat(0xb4e1be, .5));
    }
    this.sign('BUNKER / 09', [-19.55, 3, 70], -Math.PI / 2);
    // Cover, supply boxes, barrels. Real geometry is also used by bullets.
    for (let i = 0; i < 52; i++) {
      const angle = rand() * Math.PI * 2, radius = 17 + rand() * 23;
      const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
      if (Math.abs(x) < 6 || Math.abs(z) < 6) continue;
      const h = .8 + rand() * 1.3;
      this.solid([1.5, h, 1.5], [x, h / 2, z], i % 2 ? 0x8d8f69 : 0x7a876a);
      box(g, [1.55, .1, 1.55], [x, h * .75, z], 0x545f4d);
    }
    for (let i = 0; i < 10; i++) this.solid([2.5, .6, 1], [-38 + i * 8.5, .3, 17], 0xb1a980);
    // Distant non-playable ridgeline.
    for (let i = 0; i < 44; i++) {
      const a = i * Math.PI * 2 / 44, r = 170 + rand() * 15, h = 13 + rand() * 29;
      mesh(g, 'cone', [18 + rand() * 14, h, 18 + rand() * 14], [Math.sin(a) * r, h / 2 - 1, Math.cos(a) * r], i % 2 ? 0x839684 : 0x8b9d8b, { shadow: false });
    }
    // Capture rings: one for hill, three for military.
    for (const [x, z, name] of [[0, 0, 'A'], [-31, -49, 'B'], [27, 67, 'C']]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(6.5, 6.8, 48), new THREE.MeshBasicMaterial({ color: 0xf1d477, transparent: true, opacity: .7, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, x === 0 ? 1.22 : .06, z); g.add(ring);
      this.points.push({ x, z, name, ring, owner: -1, progress: 0 });
    }
    const supplies = [[-45, 1, 7, 'ammo'], [45, 1, -7, 'ammo'], [0, 5.5, 0, 'weapon', 7], [-55, 8.1, -56, 'weapon', 3], [99, 1, -64, 'weapon', 6], [-50, 18, 89, 'secret'], [0, 1, 72, 'health'], [24, 1, -49, 'health'], [-23, 1, 26, 'weapon', 2], [31, 1, 27, 'ammo'], [-64, 1, -76, 'health'], [53, 1, 72, 'weapon', 8]];
    for (const [x, y, z, type, index] of supplies) {
      const item = new THREE.Group(); item.position.set(x, y, z); g.add(item);
      const color = type === 'health' ? 0x6be0ac : type === 'ammo' ? 0xe8cf75 : type === 'secret' ? 0xf6d44d : 0x8ce1d7;
      const core = box(item, [.6, .45, .5], [0, 0, 0], color);
      if (type === 'health') { box(item, [.13, .32, .02], [0, 0, -.26], 0xffffff); box(item, [.32, .1, .02], [0, 0, -.27], 0xffffff); }
      if (type === 'secret') mesh(item, 'ball', [.23, .6, .23], [0, .2, 0], 0xffdf45);
      const ring = new THREE.Mesh(new THREE.RingGeometry(.55, .62, 24), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: .55 })); ring.rotation.x = -Math.PI / 2; ring.position.y = -.65; item.add(ring);
      this.pickups.push({ group: item, core, baseY: y, type, index, cooldown: 0, found: false });
    }
  }
  building(x, z, w, h, d, color, open) {
    this.solid([w, .25, d], [x, .125, z], color);
    this.solid([w, h, .45], [x, h / 2, z - d / 2], color);
    this.solid([.45, h, d], [x - w / 2, h / 2, z], color);
    this.solid([.45, h, d], [x + w / 2, h / 2, z], color);
    const door = open ? Math.min(5, w * .4) : 2.1;
    for (const side of [-1, 1]) this.solid([(w - door) / 2, h, .45], [x + side * (w + door) / 4, h / 2, z + d / 2], color);
    if (h > 3) this.solid([door, h - 3, .45], [x, 3 + (h - 3) / 2, z + d / 2], color);
    this.solid([w + .5, .45, d + .5], [x, h, z], 0x697d6b);
    // Climbable exterior scaffold steps.
    for (let i = 0; i < Math.ceil(h / .65); i++) this.solid([1.6, .22, .75], [x + w / 2 + .9, .35 + i * .65, z - d * .35 + (i % 2) * .65], 0x8c977b);
    for (const side of [-1, 1]) for (let floor = 3.8; floor < h - 1; floor += 3) {
      box(this.group, [1.3, 1.4, .025], [x + side * w * .3, floor, z + d / 2 + .24], 0x3e5c50);
      box(this.group, [1.4, .07, .15], [x + side * w * .3, floor - .7, z + d / 2 + .28], 0xd4c8a0);
    }
  }
  tower(x, z, team) {
    for (const dx of [-1.6, 1.6]) for (const dz of [-1.6, 1.6]) this.solid([.35, 8, .35], [x + dx, 4, z + dz], 0x697e68);
    this.solid([4.5, .4, 4.5], [x, 6.8, z], 0x7c8c71);
    this.solid([4.5, .3, 4.5], [x, 9.2, z], 0x5d7764);
    for (const dx of [-2, 2]) this.solid([.3, 1, 4.5], [x + dx, 7.5, z], 0x89967b);
    for (let i = 0; i < 12; i++) this.solid([1.3, .18, .5], [x - 2.7, .3 + i * .57, z + (i % 2) * .5], 0x8f9a7b);
    box(this.group, [.8, .6, .08], [x, 8, z - 1.8], team ? 0xda9572 : 0x66bfa9);
  }
  update(dt, time) {
    for (const p of this.pickups) {
      p.cooldown = Math.max(0, p.cooldown - dt); p.group.visible = p.cooldown === 0;
      p.group.position.y = p.baseY + Math.sin(time * 2 + p.baseY) * .12; p.core.rotation.y = time * .7;
    }
    for (const f of this.flags) f.cloth.rotation.y = Math.sin(time * 3) * .08;
  }
  buildNavigation() {
    this.navSize = 61; this.navStep = 4; this.blocked = new Uint8Array(61 * 61);
    for (let z = 0; z < 61; z++) for (let x = 0; x < 61; x++) {
      const px = x * 4 - 120, pz = z * 4 - 120;
      this.blocked[z * 61 + x] = this.colliders.some(b => b.max.y > .5 && b.min.y < 1.7 && px > b.min.x - .6 && px < b.max.x + .6 && pz > b.min.z - .6 && pz < b.max.z + .6) ? 1 : 0;
    }
  }
  path(start, end) {
    const size = this.navSize;
    const cell = p => [Math.max(0, Math.min(60, Math.round((p.x + 120) / 4))), Math.max(0, Math.min(60, Math.round((p.z + 120) / 4)))];
    const [sx, sz] = cell(start), [ex, ez] = cell(end), from = sz * size + sx, target = ez * size + ex;
    const queue = [from], prev = new Int32Array(size * size).fill(-1); prev[from] = from;
    let found = from, best = Infinity;
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i], x = id % size, z = Math.floor(id / size), h = Math.abs(x - ex) + Math.abs(z - ez);
      if (h < best) { best = h; found = id; } if (id === target) { found = id; break; }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz, ni = nz * size + nx;
        if (nx < 0 || nz < 0 || nx >= size || nz >= size || prev[ni] !== -1 || this.blocked[ni]) continue;
        prev[ni] = id; queue.push(ni);
      }
    }
    const result = [];
    for (let n = found; n !== from && prev[n] !== -1; n = prev[n]) result.push(new THREE.Vector3((n % size) * 4 - 120, 0, Math.floor(n / size) * 4 - 120));
    return result.reverse();
  }
}
