import * as THREE from 'three';

export class Effects {
  constructor(scene) {
    this.scene = scene; this.tracers = []; this.particles = []; this.decals = []; this.explosions = [];
    this.geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(600 * 3); this.colors = new Float32Array(600 * 3);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3)); this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setDrawRange(0, 0);
    this.points = new THREE.Points(this.geometry, new THREE.PointsMaterial({ size: .14, vertexColors: true, transparent: true, opacity: .85, sizeAttenuation: true, depthWrite: false }));
    this.points.frustumCulled = false; scene.add(this.points);
    for (let i = 0; i < 72; i++) {
      const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xffe0a1, transparent: true, opacity: .8 })); line.visible = false; line.frustumCulled = false; scene.add(line); this.tracers.push({ line, life: 0 });
    }
    const decalGeo = new THREE.PlaneGeometry(.11, .11);
    for (let i = 0; i < 64; i++) { const m = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ color: 0x3d4438, transparent: true, opacity: .65, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.visible = false; scene.add(m); this.decals.push(m); }
    this.decalIndex = 0;
  }
  tracer(start, end, color = 0xffe1a0) {
    const t = this.tracers.find(t => t.life <= 0) || this.tracers[0];
    const a = t.line.geometry.attributes.position;
    a.setXYZ(0, start.x, start.y, start.z); a.setXYZ(1, end.x, end.y, end.z); a.needsUpdate = true;
    t.line.material.color.setHex(color); t.line.visible = true; t.life = .075;
  }
  sparks(position, color = 0xf8d596, count = 9, power = 3) {
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 600) this.particles.shift();
      this.particles.push({ p: position.clone(), v: new THREE.Vector3((Math.random() - .5) * power, Math.random() * power, (Math.random() - .5) * power), life: .25 + Math.random() * .7, c });
    }
  }
  impact(hit) {
    this.sparks(hit.point, 0xc5b793, 5, 2);
    if (!hit.hit) return;
    const m = this.decals[this.decalIndex++ % this.decals.length];
    m.position.copy(hit.point).addScaledVector(hit.normal, .008); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), hit.normal); m.visible = true;
  }
  explosion(position) {
    this.sparks(position, 0xf8b850, 55, 14); this.sparks(position, 0x9e9e88, 35, 7);
    const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffc674, transparent: true, opacity: .8, depthWrite: false }));
    sphere.position.copy(position); this.scene.add(sphere); this.explosions.push({ sphere, life: .45 });
  }
  update(dt) {
    for (const t of this.tracers) { t.life -= dt; t.line.visible = t.life > 0; }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]; p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.v.y -= 8 * dt; p.p.addScaledVector(p.v, dt);
      if (p.p.y < .05) { p.p.y = .05; p.v.y *= -.25; p.v.x *= .8; p.v.z *= .8; }
    }
    for (let i = 0; i < this.particles.length; i++) { const p = this.particles[i]; this.positions.set([p.p.x, p.p.y, p.p.z], i * 3); this.colors.set([p.c.r, p.c.g, p.c.b], i * 3); }
    this.geometry.setDrawRange(0, this.particles.length); this.geometry.attributes.position.needsUpdate = true; this.geometry.attributes.color.needsUpdate = true;
    for (let i = this.explosions.length - 1; i >= 0; i--) { const e = this.explosions[i]; e.life -= dt; e.sphere.scale.setScalar(1 + (1 - e.life / .45) * 5); e.sphere.material.opacity = Math.max(0, e.life * 1.8); if (e.life <= 0) { this.scene.remove(e.sphere); e.sphere.geometry.dispose(); e.sphere.material.dispose(); this.explosions.splice(i, 1); } }
  }
}
