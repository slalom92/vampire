import * as THREE from 'three';
import { BlockMesh, seg } from './blocks.js';
import { T } from './textures.js';
import { rng, hash } from './util.js';

export const HALF = 56;
export const NODES = [-48, -24, 0, 24, 48];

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
  solidAt(x, y, z) {
    if (y < 0) return true;
    const i = Math.floor((x + OFF) / CELL), j = Math.floor((z + OFF) / CELL); if (i < 0 || j < 0 || i >= W || j >= W) return false;
    for (const b of this.cells[i * W + j]) if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1) return true;
    return false;
  }
  // 빛 방향으로 막혀 있는지 격자를 따라가며 검사 (그림자 굽기용)
  blocked(x, y, z, d) {
    let i = Math.floor((x + OFF) / CELL), j = Math.floor((z + OFF) / CELL); const max = (24 - y) / d.y; if (max <= 0) return false;
    const si = Math.sign(d.x), sj = Math.sign(d.z), ti = CELL / Math.abs(d.x), tj = CELL / Math.abs(d.z);
    let ni = ((i + (si > 0 ? 1 : 0)) * CELL - OFF - x) / d.x, nj = ((j + (sj > 0 ? 1 : 0)) * CELL - OFF - z) / d.z, t = 0;
    while (t < max && i >= 0 && j >= 0 && i < W && j < W) {
      for (const b of this.cells[i * W + j]) if (b.y1 > y + d.y * t - 0.01 && seg(b, x, y, z, d.x, d.y, d.z, max)) return true;
      if (ni < nj) { t = ni; ni += ti; i += si; } else { t = nj; nj += tj; j += sj; }
    }
    return false;
  }
  clear(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    return this.ray(a.x, a.y, a.z, dx / l, dy / l, dz / l, l) >= l - 0.05;
  }
}

/* ---------- 마을 ---------- */
export function buildWorld(stage, stageIndex, shared) {
  const R = rng(101 + stageIndex * 37), D = rng(555 + stageIndex); // R: 배치, D: 장식
  const col = new Colliders(), lamps = [], smoke = [], flies = [], mist = [];
  for (const x of NODES) for (const z of NODES) {
    if (x <= -24 && z <= -24 && !(x === -24 && z === -24)) continue; // 묘지 주변은 어둡게
    if (R() < stage.lampRate) lamps.push({ x: x + 3.6, y: 4.4, z: z + 3.6 });
  }
  const group = new THREE.Group(), m = new BlockMesh(col, lamps);
  const solid = (x0, y0, z0, x1, y1, z1, c, o) => { m.box(x0, y0, z0, x1, y1, z1, c, o); col.add(x0, y0, z0, x1, y1, z1); };
  const bark = { tex: T.BARK }, plank = { tex: T.PLANK }, brick = { tex: T.BRICK }, stone = { tex: T.BRICK, topTex: T.NOISE };

  // 땅
  const road = (x, z) => NODES.some((n) => Math.abs(x + 0.5 - n) < 3) || NODES.some((n) => Math.abs(z + 0.5 - n) < 3);
  for (let x = -60; x < 60; x++) for (let z = -60; z < 60; z++) {
    const inTown = Math.abs(x + 0.5) < 51 && Math.abs(z + 0.5) < 51, h = hash(x, z, 1), rd = inTown && road(x, z);
    const edge = !rd && inTown && (road(x + 1, z) || road(x - 1, z) || road(x, z + 1) || road(x, z - 1));
    const c = rd ? (h > 0.6 ? '#7d7a88' : h > 0.25 ? '#73707f' : '#696676') : edge ? '#8b8792' : h > 0.93 ? '#6b5f45' : h > 0.5 ? '#557a45' : '#4c6f41';
    m.box(x, -1, z, x + 1, 0, z + 1, c, { skip: '01345', tex: rd ? T.COBBLE : edge ? T.BRICK : h > 0.93 ? T.DIRT : T.GRASS });
  }
  m.box(-260, -1.2, -260, 260, -0.05, 260, '#33482f', { skip: '01345', tex: T.GRASS, cell: 65 });
  // 성벽과 바깥 숲
  for (const [a, b, c, d] of [[-58, -58, 58, -56], [-58, 56, 58, 58], [-58, -56, -56, 56], [56, -56, 58, 56]]) solid(a, 0, b, c, 5, d, '#7a7686', stone);
  for (let k = -57; k < 57; k += 3) for (const s of [-58, 57]) { m.box(k, 5, s, k + 1.6, 6, s + 1, '#7a7686', stone); m.box(s, 5, k, s + 1, 6, k + 1.6, '#7a7686', stone); }
  for (const x of [-57, 57]) for (const z of [-57, 57]) { solid(x - 2.5, 0, z - 2.5, x + 2.5, 8, z + 2.5, '#75717f', stone); for (let i = 0; i < 4; i++) m.box(x - 3 + i * 0.75, 8 + i, z - 3 + i * 0.75, x + 3 - i * 0.75, 9 + i, z + 3 - i * 0.75, '#3a3f5c', { tex: T.SHINGLE }); }
  for (let i = 0; i < 74; i++) { const a = (i / 74) * 6.283, d = 66 + D() * 22, x = Math.cos(a) * d * 1.12, z = Math.sin(a) * d * 1.12, h = 7 + D() * 7; m.box(x - 0.5, 0, z - 0.5, x + 0.5, 3, z + 0.5, '#4a3a30', { tex: T.BARK, cell: 3 }); for (let k = 0; k < 3; k++) { const w = 2.7 - k * 0.8; m.box(x - w, 2 + (h * k) / 3, z - w, x + w, 2 + (h * (k + 1)) / 3, z + w, '#2b4632', { tex: T.LEAF, cell: 2.5, vary: 0.12 }); } }

  const tree = (x, z, dead) => {
    const h = 3 + Math.floor(R() * 2);
    solid(x + 0.1, 0, z + 0.1, x + 0.9, h + (dead ? 2 : 0), z + 0.9, dead ? '#6a5f5c' : '#7a5c44', bark);
    for (const [a, b] of [[-0.2, 0.3], [0.8, 0.4], [0.3, -0.2], [0.4, 0.8]]) m.box(x + a, 0, z + b, x + a + 0.4, 0.35, z + b + 0.4, dead ? '#6a5f5c' : '#6d523d', bark);
    if (dead) {
      m.box(x + 0.9, h, z + 0.3, x + 2.7, h + 0.4, z + 0.7, '#6a5f5c', bark); m.box(x + 2.3, h + 0.4, z + 0.35, x + 2.6, h + 1.7, z + 0.65, '#6a5f5c', bark); m.box(x - 1.6, h + 1, z + 0.3, x + 0.1, h + 1.4, z + 0.7, '#6a5f5c', bark); m.box(x - 1.6, h + 1.4, z + 0.35, x - 1.3, h + 2.7, z + 0.65, '#6a5f5c', bark); m.box(x + 0.35, h + 0.5, z - 1.3, x + 0.65, h + 0.8, z + 0.1, '#6a5f5c', bark); return;
    }
    const L = (o) => ({ tex: T.LEAF, vary: 0.13, ...o }), g = D() < 0.25 ? '#8a7a3a' : D() < 0.5 ? '#4f7d46' : '#457049';
    solid(x - 1, h, z - 1, x + 2, h + 2, z + 2, g, L());
    m.box(x - 1.6, h + 0.4, z - 0.4, x - 1, h + 1.6, z + 1.4, g, L()); m.box(x + 2, h + 0.3, z - 0.6, x + 2.6, h + 1.5, z + 1.2, g, L()); m.box(x - 0.5, h + 0.3, z + 2, x + 1.4, h + 1.7, z + 2.6, g, L()); m.box(x - 0.3, h + 0.4, z - 1.6, x + 1.5, h + 1.6, z - 1, g, L());
    m.box(x - 0.4, h + 2, z - 0.4, x + 1.4, h + 3, z + 1.4, g, L());
  };
  const barrel = (x, z) => { solid(x - 0.38, 0, z - 0.38, x + 0.38, 1, z + 0.38, '#8a6240', plank); for (const y of [0.18, 0.72]) m.box(x - 0.41, y, z - 0.41, x + 0.41, y + 0.1, z + 0.41, '#4a4852', { tex: T.SMOOTH, skip: '23' }); };
  const crate = (x, z, s = 0.85) => { const a = s / 2; solid(x - a, 0, z - a, x + a, s, z + a, '#a57c4f', plank); for (const q of [-a, a - 0.12]) for (const w of [-a, a - 0.12]) m.box(x + q - 0.02, 0, z + w - 0.02, x + q + 0.14, s + 0.02, z + w + 0.14, '#6d4d30', bark); };

  const PAL = [['#c9b191', '#8a4a43'], ['#b3a79c', '#56628c'], ['#d6bf98', '#7a5645'], ['#a3aab6', '#86505f'], ['#c0997a', '#4d6f78']];
  const house = (cx, cz, w, d) => {
    const [wall, roof] = PAL[Math.floor(R() * PAL.length)], h = 4 + Math.floor(R() * 3);
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, wood = '#6b4a35', dark = '#573b2a';
    solid(x0, 0, z0, x1, h, z1, wall, { tex: T.PLASTER, vary: 0.04 });
    m.box(x0 - 0.12, 0, z0 - 0.12, x1 + 0.12, 1, z1 + 0.12, '#85818f', stone);
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) m.box(x - 0.2, 0, z - 0.2, x + 0.2, h, z + 0.2, wood, bark);
    // 목조 가로보와 가새
    for (const y of h > 4 ? [2.95, h - 0.3] : [h - 0.3]) { m.box(x0 - 0.1, y, z0 - 0.1, x1 + 0.1, y + 0.26, z0, wood, plank); m.box(x0 - 0.1, y, z1, x1 + 0.1, y + 0.26, z1 + 0.1, wood, plank); m.box(x0 - 0.1, y, z0, x0, y + 0.26, z1, wood, plank); m.box(x1, y, z0, x1 + 0.1, y + 0.26, z1, wood, plank); }
    const win = (ax, x, y, z, s) => {
      const on = R() < 0.45, q = on ? { glow: 1.5, vary: 0.05, tex: T.WINDOW, fit: true } : { vary: 0.08, tex: T.WINDOW, fit: true }, c = on ? '#ffa850' : '#53618a', sh = D() < 0.6 ? roof : null;
      if (on && y < 2) m.spill.push(ax === 'z' ? { x, y: y + 0.5, z: z + s * 0.7 } : { x: x + s * 0.7, y: y + 0.5, z });
      const B = (a0, y0, a1, y1, o0, o1, cc, oo) => { const i = Math.min(s * o0, s * o1), j = Math.max(s * o0, s * o1); if (ax === 'z') m.box(x + a0, y0, z + i, x + a1, y1, z + j, cc, oo); else m.box(x + i, y0, z + a0, x + j, y1, z + a1, cc, oo); };
      B(-0.5, y, 0.5, y + 1.2, 0, 0.07, c, q); B(-0.62, y - 0.14, 0.62, y, 0, 0.2, wood, plank); B(-0.58, y + 1.2, 0.58, y + 1.32, 0, 0.13, wood, plank);
      if (sh) { B(-0.93, y, -0.53, y + 1.2, 0, 0.09, sh, plank); B(0.53, y, 0.93, y + 1.2, 0, 0.09, sh, plank); }
      if (y < 2 && D() < 0.3) { B(-0.5, y - 0.02, 0.5, y + 0.14, 0.08, 0.32, '#7a5138', plank); B(-0.45, y + 0.14, 0.45, y + 0.34, 0.1, 0.32, D() < 0.5 ? '#b5485c' : '#c79a4a', { tex: T.LEAF }); }
    };
    for (let y = 1.7; y < h - 1; y += 2.4) {
      const yy = y < 2 ? 1.55 : 3.45; if (yy + 1.35 > h - 0.2 && y > 2) break;
      for (let x = x0 + 1.5; x < x1 - 0.9; x += 2) { if (Math.abs(x - cx) > 1.1 || y > 2) win('z', x, yy, z1, 1); win('z', x, yy, z0, -1); }
      for (let z = z0 + 1.5; z < z1 - 0.9; z += 2) { win('x', x0, yy, z, -1); win('x', x1, yy, z, 1); }
    }
    // 문, 계단, 문등
    m.box(cx - 0.55, 0.2, z1, cx + 0.55, 2.3, z1 + 0.1, '#7a4a30', plank); m.box(cx - 0.72, 0, z1, cx - 0.55, 2.45, z1 + 0.16, dark, bark); m.box(cx + 0.55, 0, z1, cx + 0.72, 2.45, z1 + 0.16, dark, bark); m.box(cx - 0.8, 2.3, z1, cx + 0.8, 2.5, z1 + 0.45, roof, { tex: T.SHINGLE });
    m.box(cx + 0.3, 1.15, z1 + 0.1, cx + 0.42, 1.27, z1 + 0.16, '#d0b060', { tex: T.SMOOTH }); m.box(cx - 0.8, 0, z1, cx + 0.8, 0.2, z1 + 0.6, '#8b8792', stone);
    // 지붕
    const alongX = w >= d, half = (alongX ? d : w) / 2 + 0.5, sh = { tex: T.SHINGLE, vary: 0.09 };
    for (let i = 0; i < Math.ceil(half); i++) {
      const o = 0.5 - i;
      if (alongX) { solid(x0 - 0.5, h + i, z0 - o, x1 + 0.5, h + i + 1, z1 + o, roof, sh); for (const x of [x0 - 0.62, x1 + 0.5]) m.box(x, h + i, z0 - o - 0.06, x + 0.12, h + i + 1.05, z1 + o + 0.06, dark, plank); }
      else { solid(x0 - o, h + i, z0 - 0.5, x1 + o, h + i + 1, z1 + 0.5, roof, sh); for (const z of [z0 - 0.62, z1 + 0.5]) m.box(x0 - o - 0.06, h + i, z, x1 + o + 0.06, h + i + 1.05, z + 0.12, dark, plank); }
    }
    const ch = h + half + 1.4; m.box(x0 + 1, h, z0 + 1, x0 + 2, ch, z0 + 2, '#8d6a66', brick); m.box(x0 + 0.9, ch, z0 + 0.9, x0 + 2.1, ch + 0.25, z0 + 2.1, '#6f6b78', stone);
    if (D() < 0.55) smoke.push([x0 + 1.5, ch + 0.3, z0 + 1.5]);
    // 벽가 소품
    if (D() < 0.6) barrel(x1 - 0.55, z1 + 0.55); if (D() < 0.45) { crate(x0 + 0.6, z1 + 0.6); if (D() < 0.5) crate(x0 + 1.45, z1 + 0.5, 0.6); }
    if (D() < 0.5) for (let i = 0; i < 9; i++) { const a = D() * 1.5, b = D() * (h - 1); m.box(x0 - 0.09, b, z0 + a, x0 + 0.02, b + 0.8, z0 + a + 0.6, '#4d7a40', { tex: T.LEAF }); }
  };

  const church = (cx, cz) => {
    const st = '#a5a2b0', rf = '#525a86';
    solid(cx - 4, 0, cz - 7, cx + 4, 9, cz + 4, st, brick); m.box(cx - 4.2, 0, cz - 7.2, cx + 4.2, 1.2, cz + 4.2, '#87838f', stone);
    for (let i = 0; i < 5; i++) solid(cx - 4.5 + i, 9 + i, cz - 7.5, cx + 4.5 - i, 10 + i, cz + 4, rf, { tex: T.SHINGLE });
    for (const s of [-1, 1]) for (let z = cz - 6.5; z < cz + 4; z += 3) { const x = cx + s * 4.3; m.box(x - 0.35, 0, z - 0.35, x + 0.35, 6, z + 0.35, '#94909e', brick); m.box(x - 0.25, 6, z - 0.25, x + 0.25, 7.2, z + 0.25, '#94909e', stone); }
    solid(cx - 2.5, 0, cz + 4, cx + 2.5, 17, cz + 8, '#9a97a6', brick);
    for (const y of [5, 11, 16.6]) m.box(cx - 2.7, y, cz + 3.8, cx + 2.7, y + 0.4, cz + 8.2, '#b5b2bf', stone);
    for (let i = 0; i < 3; i++) solid(cx - 3 + i, 17 + i * 2, cz + 3.5 + i, cx + 3 - i, 19 + i * 2, cz + 8.5 - i, rf, { tex: T.SHINGLE });
    m.box(cx - 0.15, 23, cz + 5.85, cx + 0.15, 25, cz + 6.15, '#c9ab5a', { tex: T.SMOOTH });
    for (const s of [-1, 1]) { m.box(cx - 0.8, 12.5, cz + (s > 0 ? 8 : 3.93), cx + 0.8, 15.5, cz + (s > 0 ? 8.07 : 4), '#171520', { tex: T.SMOOTH }); m.box(cx + (s > 0 ? 2.5 : -2.57), 12.5, cz + 5.2, cx + (s > 0 ? 2.57 : -2.5), 15.5, cz + 6.8, '#171520', { tex: T.SMOOTH }); }
    m.box(cx - 1, 0, cz + 8, cx + 1, 3, cz + 8.14, '#6b4530', plank); m.box(cx - 1.35, 0, cz + 8, cx - 1, 3.4, cz + 8.3, '#b5b2bf', stone); m.box(cx + 1, 0, cz + 8, cx + 1.35, 3.4, cz + 8.3, '#b5b2bf', stone); m.box(cx - 1.35, 3, cz + 8, cx + 1.35, 3.4, cz + 8.3, '#b5b2bf', stone);
    const gl = { glow: 0.8, vary: 0, tex: T.STAINED }; m.box(cx - 1, 6, cz + 8, cx + 1, 9.5, cz + 8.06, '#ffffff', gl); m.spill.push({ x: cx, y: 1.5, z: cz + 9 });
    for (const s of [-1, 1]) for (let z = cz - 5; z < cz + 3; z += 3) { const x = cx + s * 4; m.box(Math.min(x, x + s * 0.06), 3, z, Math.max(x, x + s * 0.06), 7, z + 1, '#ffffff', gl); m.box(x - 0.12, 2.8, z - 0.15, x + 0.12, 3, z + 1.15, '#b5b2bf', stone); m.spill.push({ x: x + s * 1.1, y: 1, z: z + 0.5 }); }
  };

  const coffin = new THREE.Vector3(-36, 0, -41);
  const graveyard = (cx, cz) => {
    const fence = (x0, z0, x1, z1) => { col.add(x0, 0, z0, x1, 1.5, z1); const lx = x1 - x0 > z1 - z0, I = { tex: T.SMOOTH }; for (const y of [0.35, 1.15]) lx ? m.box(x0, y, z0 + 0.11, x1, y + 0.08, z1 - 0.11, '#4b4858', I) : m.box(x0 + 0.11, y, z0, x1 - 0.11, y + 0.08, z1, '#4b4858', I); for (const o of [0.1, 0.43, 0.76]) { const x = lx ? x0 + o : x0 + 0.11, z = lx ? z0 + 0.11 : z0 + o; m.box(x, 0, z, x + 0.08, 1.5, z + 0.08, '#4b4858', I); } };
    for (let k = -9; k < 9; k++) { if (Math.abs(k + 0.5) > 2) fence(cx + k, cz + 8.7, cx + k + 1, cz + 9); fence(cx - 9, cz + k, cx - 8.7, cz + k + 1); fence(cx + 8.7, cz + k, cx + 9, cz + k + 1); }
    for (const s of [-1, 1]) { solid(cx + s * 2.35 - 0.35, 0, cz + 8.5, cx + s * 2.35 + 0.35, 2.4, cz + 9.2, '#85818f', stone); m.box(cx + s * 2.35 - 0.45, 2.4, cz + 8.4, cx + s * 2.35 + 0.45, 2.65, cz + 9.3, '#97939f', stone); }
    // 관이 놓인 묘당: 앞이 트여 있고 지붕이 햇빛을 막는다
    const s1 = '#8e8a99';
    solid(cx - 4, 0, cz - 9, cx + 4, 5, cz - 8, s1, brick); solid(cx - 4, 0, cz - 8, cx - 3, 5, cz - 2, s1, brick); solid(cx + 3, 0, cz - 8, cx + 4, 5, cz - 2, s1, brick);
    solid(cx - 4.5, 5, cz - 9.5, cx + 4.5, 6, cz - 1.5, '#7b7786', stone); solid(cx - 3.5, 6, cz - 8.5, cx + 3.5, 7, cz - 2.5, '#6d6a7b', stone); m.box(cx - 2.2, 7, cz - 7.5, cx + 2.2, 7.7, cz - 3.5, '#65627a', stone);
    for (const s of [-1, 1]) { m.box(cx + s * 3.5 - 0.6, 0, cz - 2.1, cx + s * 3.5 + 0.6, 0.5, cz - 1.5, '#a19daa', stone); m.box(cx + s * 3.5 - 0.35, 0.5, cz - 2, cx + s * 3.5 + 0.35, 4.6, cz - 1.7, '#a19daa', stone); m.box(cx + s * 2.7 - 0.1, 0, cz - 5.2, cx + s * 2.7 + 0.1, 0.9, cz - 5, '#d9d2c0', { tex: T.SMOOTH }); m.box(cx + s * 2.7 - 0.05, 0.9, cz - 5.15, cx + s * 2.7 + 0.05, 1.08, cz - 5.05, '#ff9a4a', { glow: 3, vary: 0 }); m.spill.push({ x: cx + s * 2.3, y: 1.2, z: cz - 5 }); }
    m.box(cx - 0.8, 5.15, cz - 1.5, cx + 0.8, 5.85, cz - 1.4, '#7d1f33', { tex: T.SMOOTH });
    for (let i = 0; i < 14; i++) {
      const x = cx - 7 + (i % 5) * 3.3, z = cz + 0.5 + Math.floor(i / 5) * 2.8; if (Math.abs(x - cx) < 2) continue;
      const h = 1 + hash(i, 1, 2) * 0.4, c = i % 3 ? '#96929f' : '#857f90'; solid(x - 0.45, 0, z, x + 0.45, h, z + 0.3, c, stone); m.box(x - 0.32, h, z, x + 0.32, h + 0.18, z + 0.3, c, stone); m.box(x - 0.55, 0, z - 0.1, x + 0.55, 0.16, z + 0.4, '#77737f', stone); m.box(x - 0.25, 0.55, z + 0.3, x + 0.25, 0.62, z + 0.33, '#5a5666', stone); m.box(x - 0.45, 0, z + 0.45, x + 0.45, 0.12, z + 1.9, '#6b5a45', { tex: T.DIRT });
      if (i % 4 === 1) { m.box(x + 0.5, 0, z + 0.5, x + 0.66, 0.32, z + 0.66, '#d9d2c0', { tex: T.SMOOTH }); m.box(x + 0.54, 0.32, z + 0.54, x + 0.62, 0.46, z + 0.62, '#ff9a4a', { glow: 3, vary: 0 }); m.spill.push({ x: x + 0.6, y: 0.5, z: z + 0.6 }); }
    }
    tree(cx - 7, cz - 5, true); tree(cx + 6, cz - 4, true);
    for (let i = 0; i < 9; i++) mist.push([cx - 9 + D() * 18, 0.55 + D() * 0.5, cz - 4 + D() * 15]); flies.push([cx, cz, 9]);
  };

  const park = (cx, cz) => {
    solid(cx - 2.5, 0, cz - 2.5, cx + 2.5, 0.8, cz + 2.5, '#9a96a4', stone); m.box(cx - 2.65, 0.66, cz - 2.65, cx + 2.65, 0.82, cz + 2.65, '#aeaab7', stone);
    m.box(cx - 2.1, 0.7, cz - 2.1, cx + 2.1, 0.86, cz + 2.1, '#3f86a8', { tex: T.WATER });
    solid(cx - 0.4, 0, cz - 0.4, cx + 0.4, 3, cz + 0.4, '#aeaab7', stone); m.box(cx - 1, 2, cz - 1, cx + 1, 2.25, cz + 1, '#aeaab7', stone); m.box(cx - 0.85, 2.25, cz - 0.85, cx + 0.85, 2.32, cz + 0.85, '#4f9cbd', { tex: T.WATER });
    for (const s of [-1, 1]) { m.box(cx + s * 0.95 - 0.06, 0.86, cz - 0.2, cx + s * 0.95 + 0.06, 2.2, cz + 0.2, '#7fc3dd', { tex: T.WATER }); m.box(cx - 0.2, 0.86, cz + s * 0.95 - 0.06, cx + 0.2, 2.2, cz + s * 0.95 + 0.06, '#7fc3dd', { tex: T.WATER }); }
    for (const [x, z] of [[-7, -7], [6, -6], [-6, 5], [5, 6], [-1, -8], [7, 0], [-8, -1]]) tree(cx + x, cz + z);
    for (const s of [-1, 1]) { solid(cx + s * 4.6 - 0.35, 0.4, cz - 1, cx + s * 4.6 + 0.35, 0.55, cz + 1, '#9a7048', plank); for (const q of [-0.85, 0.65]) m.box(cx + s * 4.6 - 0.3, 0, cz + q, cx + s * 4.6 + 0.3, 0.4, cz + q + 0.2, '#4a4852', { tex: T.SMOOTH }); m.box(cx + s * 4.9 - 0.06, 0.7, cz - 1, cx + s * 4.9 + 0.06, 1.1, cz + 1, '#9a7048', plank); }
    flies.push([cx, cz, 9]);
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
    const I = { tex: T.SMOOTH }, c = '#4b4858'; col.add(L.x - 0.15, 0, L.z - 0.15, L.x + 0.15, 4, L.z + 0.15);
    m.box(L.x - 0.28, 0, L.z - 0.28, L.x + 0.28, 0.45, L.z + 0.28, c, I); m.box(L.x - 0.09, 0.45, L.z - 0.09, L.x + 0.09, 3.85, L.z + 0.09, c, I); m.box(L.x - 0.16, 3.1, L.z - 0.16, L.x + 0.16, 3.22, L.z + 0.16, c, I); m.box(L.x - 0.36, 3.85, L.z - 0.36, L.x + 0.36, 3.95, L.z + 0.36, c, I);
    m.box(L.x - 0.25, 3.95, L.z - 0.25, L.x + 0.25, 4.6, L.z + 0.25, '#ffc070', { glow: 2.6, vary: 0 }); for (const a of [-0.32, 0.24]) for (const b of [-0.32, 0.24]) m.box(L.x + a, 3.95, L.z + b, L.x + a + 0.08, 4.6, L.z + b + 0.08, c, I);
    m.box(L.x - 0.42, 4.6, L.z - 0.42, L.x + 0.42, 4.72, L.z + 0.42, c, I); m.box(L.x - 0.24, 4.72, L.z - 0.24, L.x + 0.24, 4.92, L.z + 0.24, c, I);
    const s = new THREE.Sprite(shared.halo); s.position.set(L.x, 4.3, L.z); s.scale.setScalar(5.5); group.add(s);
  }
  group.add(m.build(shared.blockMat));

  // 흔들리는 풀과 꽃
  const plants = [], up = new THREE.Vector3(0, 1, 0), o = new THREE.Object3D();
  for (let i = 0; i < 9000 && plants.length < 2600; i++) {
    const x = (D() - 0.5) * 104, z = (D() - 0.5) * 104; if (road(Math.floor(x), Math.floor(z)) && Math.abs(x) < 51 && Math.abs(z) < 51) continue;
    if (col.hit(x, 0.02, z, 0.25, 0.6)) continue; const lm = m.lamp(x, 0.1, z, 1, 1), mo = col.blocked(x, 0.1, z, up.set(-0.46, 0.72, 0.52).normalize()) ? 0 : 1; plants.push([x, z, lm, mo, D()]);
  }
  const pg = new THREE.InstancedBufferGeometry(), q = 0.5; pg.setAttribute('position', new THREE.Float32BufferAttribute([-q, 0, 0, q, 0, 0, q, 1, 0, -q, 1, 0, 0, 0, -q, 0, 0, q, 0, 1, q, 0, 1, -q], 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2)); pg.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const ia = [], ib = []; for (const [x, z, lm, mo, r] of plants) { ia.push(x, z, r * 6.28, 0.5 + r * 0.45); ib.push(lm, mo, r < 0.8 ? 0 : 1 + Math.floor((r - 0.8) * 14.9)); }
  pg.setAttribute('ia', new THREE.InstancedBufferAttribute(new Float32Array(ia), 4)); pg.setAttribute('ib', new THREE.InstancedBufferAttribute(new Float32Array(ib), 3)); pg.instanceCount = plants.length;
  const grass = new THREE.Mesh(pg, shared.plantMat); grass.frustumCulled = false; group.add(grass);

  // 반딧불, 묘지 안개, 굴뚝 연기
  const fp = []; for (const [x, z, r] of flies) for (let i = 0; i < 34; i++) fp.push(x + (D() - 0.5) * 2 * r, 0.5 + D() * 2.6, z + (D() - 0.5) * 2 * r);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); const fire = new THREE.Points(fg, shared.flyMat); fire.frustumCulled = false; group.add(fire);
  const mists = mist.map(([x, y, z]) => { const s = new THREE.Sprite(shared.mistMat); s.position.set(x, y, z); s.scale.set(9 + D() * 4, 2.6, 1); s.userData = { x, p: D() * 6 }; group.add(s); return s; });
  const smokes = []; smoke.slice(0, 14).forEach(([x, y, z]) => { for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(shared.smokeMat.clone()); s.userData = { x, y, z, p: i / 3 + D() * 0.1, tmp: true }; group.add(s); smokes.push(s); } });
  return { group, col, lamps, coffin, grass, mists, smokes, plantCount: plants.length };
}

export function animateWorld(w, t, fogC) {
  for (const s of w.mists) s.position.x = s.userData.x + Math.sin(t * 0.12 + s.userData.p) * 2.2;
  for (const s of w.smokes) { const u = s.userData, k = (t * 0.11 + u.p) % 1; s.position.set(u.x + k * k * 2.4, u.y + k * 5, u.z + k * 0.6); s.scale.setScalar(0.7 + k * 3); s.material.opacity = 0.34 * Math.sin(Math.min(1, k * 1.15) * Math.PI); s.material.color.copy(fogC).lerp(WHITE, 0.16); }
}
const WHITE = new THREE.Color('#cfcbe0');

export function plantMaterial(map) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { map: { value: map }, sky: { value: new THREE.Color() }, moonC: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, fogC: { value: new THREE.Color() }, time: { value: 0 }, who: { value: new THREE.Vector3() }, lan: { value: null } },
    vertexShader: `attribute vec4 ia; attribute vec3 ib; uniform float time; uniform vec3 who; uniform vec4 lan[3]; varying vec2 vU; varying vec3 vB; varying float vD,vH;
      void main(){ float c=cos(ia.z),s=sin(ia.z),h=ia.w; vec3 p=vec3(position.x*c-position.z*s,position.y,position.x*s+position.z*c)*h; p.xz+=ia.xy;
        float w=position.y*position.y; p.x+=w*h*.16*sin(time*1.6+ia.x*.6+ia.y*.4); p.z+=w*h*.1*cos(time*1.3+ia.x*.4);
        vec2 a=p.xz-who.xz; float d=length(a); p.xz+=normalize(a+.001)*w*max(0.,1.-d/1.1)*.45*step(who.y,1.2); // 지나가면 풀이 눕는다
        vB=ib; for(int i=0;i<3;i++){ float k=max(0.,1.-distance(lan[i].xyz,p)/8.5); vB.x+=k*k*lan[i].w*1.3; } vU=vec2((uv.x+ib.z)/4.,uv.y); vH=position.y; vec4 q=viewMatrix*vec4(p,1.); vD=length(q.xyz); gl_Position=projectionMatrix*q; if(vD>46.) gl_Position=vec4(2.,2.,2.,0.); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 sky,moonC,sunC,fogC; varying vec2 vU; varying vec3 vB; varying float vD,vH;
      void main(){ vec4 t=texture2D(map,vU); if(t.a<.5) discard; vec3 L=sky*(.35+.65*vH)+(moonC*.8+sunC*.6)*vB.y+vec3(1.3,.68,.27)*vB.x*1.1;
        float f=1.-exp(-.0125*.0125*vD*vD*1.9); gl_FragColor=vec4(mix(t.rgb*L,fogC,f),1.);
        #include <colorspace_fragment>
      }`,
  });
}
export function flyMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, k: { value: 1 }, px: { value: 1 } },
    vertexShader: `uniform float time,px; varying float a; void main(){ float r=fract(sin(dot(position.xz,vec2(12.9,78.2)))*43758.5); vec3 p=position+vec3(sin(time*.5+r*40.),sin(time*.8+r*70.)*.5,cos(time*.4+r*90.))*.9; a=pow(max(0.,sin(time*(1.+r)+r*50.)),3.); vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=px*clamp(46./-q.z,1.5,9.); }`,
    fragmentShader: `uniform float k; varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.5,1.7,.5)*a*k*smoothstep(.5,.0,d)*1.6,1.); }`,
  });
}
