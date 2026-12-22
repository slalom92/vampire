import * as THREE from 'three';

export const HALF = 56;
export const NODES = [-48, -24, 0, 24, 48];

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- 충돌 ---------- */
const CELL = 8, OFF = 72, W = (OFF * 2) / CELL;
export class Colliders {
  constructor() { this.cells = Array.from({ length: W * W }, () => []); this.all = []; }
  add(x0, y0, z0, x1, y1, z1) {
    const b = { x0, y0, z0, x1, y1, z1 };
    this.all.push(b);
    this.each(x0, z0, x1, z1, (c) => c.push(b));
  }
  each(x0, z0, x1, z1, fn) {
    const c = (v) => Math.max(0, Math.min(W - 1, Math.floor((v + OFF) / CELL)));
    for (let i = c(x0); i <= c(x1); i++) for (let j = c(z0); j <= c(z1); j++) if (fn(this.cells[i * W + j]) === true) return;
  }
  hit(x, y, z, r, h) {
    let found = null;
    this.each(x - r, z - r, x + r, z + r, (cell) => {
      for (const b of cell) {
        if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && y + h > b.y0 && y < b.y1) { found = b; return true; }
      }
    });
    return found;
  }
  // 광선이 처음 부딪히는 거리. 막힘이 없으면 max를 돌려준다.
  ray(ox, oy, oz, dx, dy, dz, max) {
    let best = max;
    for (const b of this.all) {
      let t0 = 0, t1 = best;
      const ax = [[ox, dx, b.x0, b.x1], [oy, dy, b.y0, b.y1], [oz, dz, b.z0, b.z1]];
      for (const [o, d, lo, hi] of ax) {
        if (Math.abs(d) < 1e-7) { if (o < lo || o > hi) { t0 = 1; t1 = 0; break; } continue; }
        let a = (lo - o) / d, c = (hi - o) / d;
        if (a > c) { const s = a; a = c; c = s; }
        if (a > t0) t0 = a;
        if (c < t1) t1 = c;
        if (t0 > t1) break;
      }
      if (t0 <= t1 && t0 < best) best = t0;
    }
    return best;
  }
  clear(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    return this.ray(a.x, a.y, a.z, dx / l, dy / l, dz / l, l) >= l - 0.05;
  }
}

/* ---------- 블록 메시 ---------- */
const FACES = [
  { n: [1, 0, 0], u: 2, v: 1, s: 0.72 }, { n: [-1, 0, 0], u: 2, v: 1, s: 0.55 },
  { n: [0, 1, 0], u: 0, v: 2, s: 1 }, { n: [0, -1, 0], u: 0, v: 2, s: 0.35 },
  { n: [0, 0, 1], u: 0, v: 1, s: 0.85 }, { n: [0, 0, -1], u: 0, v: 1, s: 0.62 },
];

class BlockMesh {
  constructor(lamps) { this.lamps = lamps; this.p = []; this.uv = []; this.c = []; this.l = []; this.i = []; this.n = 0; }
  // 한 칸(1유닛)씩 나눠서 꼭짓점마다 가로등 빛을 미리 구워 둔다.
  box(x0, y0, z0, x1, y1, z1, color, { glow = 0, vary = 0.08, top = null, skip = '' } = {}) {
    const lo = [x0, y0, z0], hi = [x1, y1, z1];
    const base = new THREE.Color(color), topC = top ? new THREE.Color(top) : base;
    for (const f of FACES) {
      if (f.n[1] === -1 && y0 <= 0.01) continue;
      if (skip === 'sides' && f.n[1] !== 1) continue;
      const a = f.n[0] ? 0 : f.n[1] ? 1 : 2, pos = f.n[a] > 0;
      const nu = Math.max(1, Math.round(hi[f.u] - lo[f.u])), nv = Math.max(1, Math.round(hi[f.v] - lo[f.v]));
      const du = (hi[f.u] - lo[f.u]) / nu, dv = (hi[f.v] - lo[f.v]) / nv;
      const col = f.n[1] === 1 ? topC : base;
      const cross = (f.u === 0 && f.v === 1) ? 1 : (f.u === 2 && f.v === 1) ? -1 : -1; // u×v 방향 부호
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const k = 1 + (hash(lo[f.u] + i, lo[f.v] + j, lo[a] * 3 + a) - 0.5) * 2 * vary;
        for (const [q, r] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const v = [0, 0, 0];
          v[a] = pos ? hi[a] : lo[a];
          v[f.u] = lo[f.u] + (i + q) * du;
          v[f.v] = lo[f.v] + (j + r) * dv;
          this.p.push(...v); this.uv.push(q, r);
          this.c.push(col.r * k, col.g * k, col.b * k);
          this.l.push(glow ? 0.2 : f.s, glow || this.light(v, f.n));
        }
        const o = this.n;
        if ((cross > 0) === pos) this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
        else this.i.push(o, o + 2, o + 1, o, o + 3, o + 2);
        this.n += 4;
      }
    }
  }
  light(v, n) {
    let s = 0;
    for (const L of this.lamps) {
      const dx = L.x - v[0], dy = L.y - v[1], dz = L.z - v[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 144) continue;
      const d = Math.sqrt(d2) || 1, k = 1 - d / 12;
      s += k * k * (0.35 + 0.65 * Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / d)) * 4.6;
    }
    return s;
  }
  build(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('col', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('lit', new THREE.Float32BufferAttribute(this.l, 2));
    g.setIndex(this.i);
    return new THREE.Mesh(g, material);
  }
}

function hash(a, b, c) { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); }

export function blockTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 16;
  const g = cv.getContext('2d'), r = rng(7);
  for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) {
    const edge = x === 0 || y === 0 ? -22 : 0, v = Math.round(232 + (r() - 0.5) * 38 + edge);
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1, 1);
  }
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function glowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.25, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

/* ---------- 마을 ---------- */
export function buildWorld(stage, stageIndex, shared) {
  const R = rng(101 + stageIndex * 37);
  const col = new Colliders();
  const lamps = [];
  for (const x of NODES) for (const z of NODES) {
    if (x <= -24 && z <= -24 && !(x === -24 && z === -24)) continue; // 묘지 주변은 어둡게
    if (R() < stage.lampRate) lamps.push({ x: x + 3.6, y: 4.4, z: z + 3.6 });
  }
  const group = new THREE.Group();
  const m = new BlockMesh(lamps);
  const solid = (x0, y0, z0, x1, y1, z1, c, o) => { m.box(x0, y0, z0, x1, y1, z1, c, o); col.add(x0, y0, z0, x1, y1, z1); };

  // 땅
  const road = (x, z) => NODES.some((n) => Math.abs(x + 0.5 - n) < 3) || NODES.some((n) => Math.abs(z + 0.5 - n) < 3);
  for (let x = -64; x < 64; x++) for (let z = -64; z < 64; z++) {
    const inTown = Math.abs(x + 0.5) < 51 && Math.abs(z + 0.5) < 51;
    const h = hash(x, z, 1);
    const c = inTown && road(x, z) ? (h > 0.6 ? '#6d6a78' : h > 0.25 ? '#625f6e' : '#575463') : (h > 0.5 ? '#48643f' : '#415a3a');
    m.box(x, -1, z, x + 1, 0, z + 1, c, { skip: 'sides' });
  }
  // 성벽
  for (const [a, b, c, d] of [[-58, -58, 58, -56], [-58, 56, 58, 58], [-58, -56, -56, 56], [56, -56, 58, 56]]) solid(a, 0, b, c, 5, d, '#5c5868');
  for (let k = -57; k < 57; k += 3) for (const s of [-58, 57]) { m.box(k, 5, s, k + 1, 6, s + 1, '#524e5e'); m.box(s, 5, k, s + 1, 6, k + 1, '#524e5e'); }

  const tree = (x, z, dead) => {
    const h = 3 + Math.floor(R() * 2);
    solid(x, 0, z, x + 1, h + (dead ? 2 : 0), z + 1, dead ? '#3f3733' : '#5b4331');
    if (dead) { m.box(x + 1, h, z, x + 3, h + 1, z + 1, '#3f3733'); m.box(x - 2, h + 1, z, x, h + 2, z + 1, '#3f3733'); return; }
    solid(x - 1, h, z - 1, x + 2, h + 2, z + 2, '#355c37', { vary: 0.2 });
    m.box(x, h + 2, z, x + 1, h + 3, z + 1, '#3d683d', { vary: 0.2 });
  };

  const PAL = [['#a08a72', '#6e3b36'], ['#8d8178', '#3f4660'], ['#b09a78', '#5a4038'], ['#7f8590', '#6b3a4a'], ['#97765c', '#39505a']];
  const house = (cx, cz, w, d) => {
    const [wall, roof] = PAL[Math.floor(R() * PAL.length)], h = 4 + Math.floor(R() * 3);
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    solid(x0, 0, z0, x1, h, z1, wall);
    m.box(x0 - 0.12, 0, z0 - 0.12, x1 + 0.12, 1, z1 + 0.12, '#5a5663');
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) m.box(x - 0.3, 0, z - 0.3, x + 0.3, h, z + 0.3, '#4a3527');
    const lit = () => R() < 0.45;
    const win = (ax, x, y, z) => {
      const on = lit(), c = on ? '#ffc46b' : '#232a3d', o = on ? { glow: 1.15, vary: 0.04 } : { vary: 0.1 };
      if (ax === 'z') m.box(x - 0.5, y, z - 0.08, x + 0.5, y + 1.2, z + 0.08, c, o); else m.box(x - 0.08, y, z - 0.5, x + 0.08, y + 1.2, z + 0.5, c, o);
    };
    for (let y = 1.7; y < h - 1; y += 2.4) {
      for (let x = x0 + 1.5; x < x1 - 0.9; x += 2) { if (Math.abs(x - cx) > 0.6 || y > 2) win('z', x, y, z1); win('z', x, y, z0); }
      for (let z = z0 + 1.5; z < z1 - 0.9; z += 2) { win('x', x0, y, z); win('x', x1, y, z); }
    }
    m.box(cx - 0.6, 0, z1 - 0.1, cx + 0.6, 2.2, z1 + 0.14, '#3a271c');
    const alongX = w >= d, half = (alongX ? d : w) / 2 + 0.5;
    for (let i = 0; i < Math.ceil(half); i++) {
      const o = 0.5 - i;
      if (alongX) solid(x0 - 0.5, h + i, z0 - o, x1 + 0.5, h + i + 1, z1 + o, roof, { vary: 0.14 });
      else solid(x0 - o, h + i, z0 - 0.5, x1 + o, h + i + 1, z1 + 0.5, roof, { vary: 0.14 });
    }
    m.box(x0 + 1, h, z0 + 1, x0 + 2, h + half + 1.4, z0 + 2, '#54464a');
  };

  const church = (cx, cz) => {
    solid(cx - 4, 0, cz - 7, cx + 4, 9, cz + 4, '#8d8b99');
    for (let i = 0; i < 5; i++) solid(cx - 4.5 + i, 9 + i, cz - 7.5, cx + 4.5 - i, 10 + i, cz + 4, '#3c4060', { vary: 0.14 });
    solid(cx - 2.5, 0, cz + 4, cx + 2.5, 17, cz + 8, '#7d7b8a');
    for (let i = 0; i < 3; i++) solid(cx - 3 + i, 17 + i * 2, cz + 3.5 + i, cx + 3 - i, 19 + i * 2, cz + 8.5 - i, '#343855', { vary: 0.14 });
    m.box(cx - 1, 0, cz + 7.9, cx + 1, 3, cz + 8.15, '#33241c');
    m.box(cx - 1, 6, cz + 7.95, cx + 1, 9, cz + 8.1, '#c9546a', { glow: 0.85, vary: 0.35 });
    for (const s of [-1, 1]) for (let z = cz - 5; z < cz + 3; z += 3) m.box(cx + s * 4 - 0.1, 3, z, cx + s * 4 + 0.1, 7, z + 1, z % 2 ? '#5b7fd0' : '#c98d4a', { glow: 0.75, vary: 0.35 });
  };

  const coffin = new THREE.Vector3(-36, 0, -41);
  const graveyard = (cx, cz) => {
    for (let k = -9; k < 9; k++) {
      if (Math.abs(k + 0.5) > 2) solid(cx + k, 0, cz + 8.7, cx + k + 1, 1.5, cz + 9, '#2b2933');
      solid(cx - 9, 0, cz + k, cx - 8.7, 1.5, cz + k + 1, '#2b2933');
      solid(cx + 8.7, 0, cz + k, cx + 9, 1.5, cz + k + 1, '#2b2933');
    }
    // 관이 놓인 묘당: 앞이 트여 있고 지붕이 햇빛을 막는다
    solid(cx - 4, 0, cz - 9, cx + 4, 5, cz - 8, '#6b6878');
    solid(cx - 4, 0, cz - 8, cx - 3, 5, cz - 2, '#6b6878');
    solid(cx + 3, 0, cz - 8, cx + 4, 5, cz - 2, '#6b6878');
    solid(cx - 4.5, 5, cz - 9.5, cx + 4.5, 6, cz - 1.5, '#4d4a5c');
    solid(cx - 3.5, 6, cz - 8.5, cx + 3.5, 7, cz - 2.5, '#454254');
    for (let i = 0; i < 14; i++) {
      const x = cx - 7 + (i % 5) * 3.3, z = cz + 0.5 + Math.floor(i / 5) * 2.8;
      if (Math.abs(x - cx) < 2) continue;
      solid(x - 0.45, 0, z, x + 0.45, 1.1 + hash(i, 1, 2) * 0.5, z + 0.35, '#7b7887');
    }
    tree(cx - 7, cz - 5, true); tree(cx + 6, cz - 4, true);
  };

  const park = (cx, cz) => {
    solid(cx - 2.5, 0, cz - 2.5, cx + 2.5, 0.8, cz + 2.5, '#787585');
    m.box(cx - 2, 0.6, cz - 2, cx + 2, 0.86, cz + 2, '#2f5f7d', { vary: 0.2 });
    solid(cx - 0.5, 0, cz - 0.5, cx + 0.5, 3, cz + 0.5, '#8a8797');
    for (const [x, z] of [[-7, -7], [6, -6], [-6, 5], [5, 6], [-1, -8], [7, 0], [-8, -1]]) tree(cx + x, cz + z);
  };

  const mids = [-36, -12, 12, 36];
  for (const x of mids) for (const z of mids) {
    if (x === -36 && z === -36) graveyard(x, z);
    else if (x === 12 && z === -12) church(x, z);
    else if (x === -12 && z === 12) park(x, z);
    else {
      const t = R();
      if (t < 0.5) { for (const a of [-4, 4]) for (const b of [-4, 4]) if (R() < 0.9) house(x + a, z + b, 5.5, 5.5); else tree(x + a, z + b); }
      else if (t < 0.8) { house(x - 4, z, 6, 12); house(x + 4, z - 3, 5, 6); tree(x + 4, z + 4); }
      else { house(x, z - 1, 12, 9); tree(x - 6, z + 5); tree(x + 5, z + 5); }
    }
  }
  // 가로등
  for (const L of lamps) {
    solid(L.x - 0.15, 0, L.z - 0.15, L.x + 0.15, 4, L.z + 0.15, '#2a2832');
    m.box(L.x - 0.35, 4, L.z - 0.35, L.x + 0.35, 4.8, L.z + 0.35, '#ffd58a', { glow: 1.6, vary: 0 });
    m.box(L.x - 0.45, 4.8, L.z - 0.45, L.x + 0.45, 5, L.z + 0.45, '#2a2832');
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: shared.glow, color: 0xffa94a, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 }));
    s.position.set(L.x, 4.4, L.z); s.scale.setScalar(5); group.add(s);
  }

  group.add(m.build(shared.blockMat));
  return { group, col, lamps, coffin, rand: R };
}

export function blockMaterial(texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: texture }, sky: { value: new THREE.Color() }, fogC: { value: new THREE.Color() }, fogD: { value: 0.016 },
    },
    vertexShader: `attribute vec3 col; attribute vec2 lit; varying vec3 vC; varying vec2 vL; varying vec2 vU; varying float vD;
      void main(){ vC=col; vL=lit; vU=uv; vec4 p=modelViewMatrix*vec4(position,1.); vD=length(p.xyz); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 sky; uniform vec3 fogC; uniform float fogD; varying vec3 vC; varying vec2 vL; varying vec2 vU; varying float vD;
      void main(){ float t=texture2D(map,vU).r; vec3 c=vC*t*(sky*vL.x+vec3(1.25,.72,.34)*vL.y);
        float f=1.-exp(-fogD*fogD*vD*vD); gl_FragColor=vec4(mix(c,fogC,f),1.);
        #include <colorspace_fragment>
      }`,
  });
}
