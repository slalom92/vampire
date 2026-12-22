import * as THREE from 'three';

const geo = new THREE.BoxGeometry(1, 1, 1);
const mats = new Map();
const mat = (c, emissive = 0) => {
  const k = c + ':' + emissive;
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, emissive: emissive ? c : 0, emissiveIntensity: emissive }));
  return mats.get(k);
};
function block(parent, w, h, d, x, y, z, c, e) {
  const m = new THREE.Mesh(geo, mat(c, e)); m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
}
function limb(parent, w, h, d, x, y, z, c, tip) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  block(g, w, h, d, 0, -h / 2, 0, c); block(g, w + 0.02, 0.18, d + 0.02, 0, -h + 0.08, 0, tip); return g;
}

// 사람 모형. 정면은 -Z.
export function person({ skin = '#d9a583', coat = '#7a6a58', pants = '#3b3a48', hair = '#3a2a22', hat, cape, robe, eyes = '#1b1820', eyeGlow = 0 }) {
  const g = new THREE.Group(), b = new THREE.Group(); g.add(b);
  const legL = limb(b, 0.26, 0.75, 0.28, -0.15, 0.75, 0, robe || pants, '#211d22'), legR = limb(b, 0.26, 0.75, 0.28, 0.15, 0.75, 0, robe || pants, '#211d22');
  block(b, 0.6, 0.72, 0.34, 0, 1.1, 0, coat);
  if (robe) block(b, 0.66, 0.6, 0.42, 0, 0.55, 0, robe);
  const armL = limb(b, 0.2, 0.7, 0.24, -0.41, 1.44, 0, coat, skin), armR = limb(b, 0.2, 0.7, 0.24, 0.41, 1.44, 0, coat, skin);
  const head = new THREE.Group(); head.position.y = 1.46; b.add(head);
  block(head, 0.46, 0.46, 0.46, 0, 0.23, 0, skin);
  block(head, 0.5, 0.16, 0.5, 0, 0.42, 0.01, hair); block(head, 0.5, 0.3, 0.12, 0, 0.3, 0.2, hair);
  for (const s of [-1, 1]) block(head, 0.09, 0.08, 0.02, s * 0.11, 0.24, -0.235, eyes, eyeGlow);
  if (hat) { block(head, 0.86, 0.07, 0.86, 0, 0.47, 0, hat); block(head, 0.46, 0.26, 0.46, 0, 0.62, 0, hat); }
  let capeG = null;
  if (cape) {
    capeG = new THREE.Group(); capeG.position.set(0, 1.46, 0.19); b.add(capeG);
    block(capeG, 0.86, 1.3, 0.06, 0, -0.65, 0.03, cape); block(capeG, 0.8, 1.24, 0.03, 0, -0.65, -0.01, '#9c1230');
    block(b, 0.7, 0.26, 0.12, 0, 1.52, 0.22, '#9c1230');
  }
  return { g, b, legL, legR, armL, armR, head, cape: capeG };
}

export const makeVampire = () => {
  const p = person({ skin: '#dcd6e6', coat: '#1d1a26', pants: '#17151f', hair: '#0d0b12', cape: '#15121d', eyes: '#ff2d46', eyeGlow: 1 });
  block(p.b, 0.2, 0.4, 0.02, 0, 1.2, -0.18, '#b3163a');
  return p;
};
export const makeHunter = () => {
  const p = person({ coat: '#6b4425', pants: '#33291f', hat: '#38241a', hair: '#5a3a24' });
  block(p.b, 0.64, 0.1, 0.38, 0, 0.82, 0, '#1f1712');
  block(p.armR, 0.1, 0.1, 0.95, 0, -0.66, -0.4, '#a98458'); block(p.armR, 0.05, 0.05, 0.25, 0, -0.66, -0.95, '#d8c09a');
  block(p.armL, 0.2, 0.28, 0.2, 0, -0.86, 0, '#ffb14d', 1);
  return p;
};
export const makePriest = () => {
  const p = person({ coat: '#e6e2d6', robe: '#e6e2d6', hair: '#9a948a', skin: '#d6ab8b' });
  block(p.b, 0.16, 1.1, 0.03, 0, 0.85, -0.22, '#b8923f');
  const cross = new THREE.Group(); cross.position.set(0, 1.35, -0.62); p.b.add(cross);
  block(cross, 0.13, 0.95, 0.1, 0, 0, 0, '#e8f2ff', 1); block(cross, 0.58, 0.13, 0.1, 0, 0.18, 0, '#e8f2ff', 1);
  p.cross = cross; p.armR.rotation.x = p.armL.rotation.x = 1.35;
  return p;
};
const COATS = ['#4f7f8c', '#a65f45', '#6f8f4e', '#8a5f8f', '#c09a4c', '#54699c'], HAIRS = ['#3a2a22', '#7a4f2a', '#c79a55', '#1f1b20'];
export const makeCitizen = (r) => person({ coat: COATS[Math.floor(r() * COATS.length)], hair: HAIRS[Math.floor(r() * HAIRS.length)], pants: r() < 0.5 ? '#4a4557' : '#5a4a3a' });

export function makeBat() {
  const g = new THREE.Group(), c = '#241e30';
  block(g, 0.5, 0.45, 0.7, 0, 0, 0, c); block(g, 0.42, 0.4, 0.36, 0, 0.12, -0.48, '#2e2740');
  for (const s of [-1, 1]) { block(g, 0.12, 0.26, 0.08, s * 0.13, 0.42, -0.44, c); block(g, 0.08, 0.08, 0.02, s * 0.1, 0.16, -0.67, '#ff2d46', 1); }
  const wing = (s) => {
    const a = new THREE.Group(); a.position.set(s * 0.24, 0.08, 0); g.add(a);
    block(a, 0.8, 0.07, 0.75, s * 0.4, 0, 0.05, '#4a2440');
    const b = new THREE.Group(); b.position.x = s * 0.8; a.add(b);
    block(b, 0.75, 0.06, 0.5, s * 0.37, 0, 0, '#5a2a48'); return { a, b };
  };
  return { g, l: wing(-1), r: wing(1) };
}

export function makeCoffin() {
  const g = new THREE.Group();
  block(g, 1.7, 0.75, 3, 0, 0.375, 0, '#3a1d18'); block(g, 1.4, 0.1, 2.7, 0, 0.72, 0, '#8d1230', 0.25);
  const lid = new THREE.Group(); lid.position.set(0, 0.86, 0); g.add(lid);
  block(lid, 1.8, 0.2, 3.1, 0, 0, 0, '#4b261e'); block(lid, 0.16, 0.06, 1.6, 0, 0.12, 0, '#c39a4d');
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 70, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xff2347, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
  beam.position.y = 42; beam.visible = false; g.add(beam);
  return { g, lid, beam };
}

export function swing(p, t, amt) {
  const s = Math.sin(t) * amt;
  p.legL.rotation.x = s; p.legR.rotation.x = -s; p.armL.rotation.x = -s * 0.8; p.armR.rotation.x = s * 0.8;
  p.b.position.y = Math.abs(Math.cos(t)) * 0.05 * amt;
}

/* 블록 파티클 */
export class Particles {
  constructor(scene, n = 160) {
    this.m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), n);
    this.m.frustumCulled = false; this.p = Array.from({ length: n }, () => ({ life: 0 })); this.i = 0; this.o = new THREE.Object3D(); this.c = new THREE.Color();
    for (let i = 0; i < n; i++) this.m.setColorAt(i, this.c.set('#fff'));
    scene.add(this.m); this.update(0);
  }
  burst(x, y, z, color, n = 10, speed = 4, size = 0.14) {
    for (let k = 0; k < n; k++) {
      const i = this.i = (this.i + 1) % this.p.length, a = Math.random() * 6.28;
      Object.assign(this.p[i], { x, y, z, vx: Math.cos(a) * speed * Math.random(), vy: speed * (0.2 + Math.random() * 0.8), vz: Math.sin(a) * speed * Math.random(), life: 0.35 + Math.random() * 0.4, s: size * (0.6 + Math.random()) });
      this.m.setColorAt(i, this.c.set(color));
    }
    this.m.instanceColor.needsUpdate = true;
  }
  update(dt) {
    this.p.forEach((q, i) => {
      if (q.life > 0) { q.life -= dt; q.vy -= 12 * dt; q.x += q.vx * dt; q.y = Math.max(0.05, q.y + q.vy * dt); q.z += q.vz * dt; this.o.position.set(q.x, q.y, q.z); this.o.scale.setScalar(q.s * Math.min(1, q.life * 4)); }
      else this.o.scale.setScalar(0);
      this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix);
    });
    this.m.instanceMatrix.needsUpdate = true;
  }
}
