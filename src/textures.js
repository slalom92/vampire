import * as THREE from 'three';
import { rng } from './util.js';

// 32×32 픽셀 질감을 코드로 그려 한 장의 배열 텍스처로 묶는다. 값은 블록 색에 곱해지는 밝기.
export const T = { NOISE: 0, COBBLE: 1, BRICK: 2, PLASTER: 3, PLANK: 4, SHINGLE: 5, GRASS: 6, LEAF: 7, BARK: 8, WINDOW: 9, WATER: 10, SMOOTH: 11, STAINED: 12, DIRT: 13 };
const N = 32;

function draw(kind) {
  const r = rng(kind * 91 + 5), v = new Float32Array(N * N * 3).fill(1);
  const put = (x, y, a, b = a, c = a) => { x &= 31; y &= 31; const i = (y * N + x) * 3; v[i] = a; v[i + 1] = b; v[i + 2] = c; };
  const mul = (x, y, k) => { x &= 31; y &= 31; const i = (y * N + x) * 3; v[i] *= k; v[i + 1] *= k; v[i + 2] *= k; };
  const each = (f) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f(x, y); };
  const grain = (a) => each((x, y) => mul(x, y, 1 + (r() - 0.5) * a));
  if (kind === T.NOISE || kind === T.DIRT) { each((x, y) => put(x, y, 0.92)); for (let i = 0; i < 70; i++) { const x = r() * 32 | 0, y = r() * 32 | 0, k = 0.8 + r() * 0.35; mul(x, y, k); mul(x + 1, y, k); mul(x, y + 1, k); } grain(0.12); }
  else if (kind === T.COBBLE) {
    // 이어지는 보로노이 돌바닥
    const pts = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) pts.push([i * 8 + 1.5 + r() * 5 + (j % 2) * 3, j * 8 + 1.5 + r() * 5, 0.82 + r() * 0.3]);
    const w = (d) => { d = Math.abs(d); return Math.min(d, 32 - d); };
    each((x, y) => {
      let a = 99, b = 99, p = null; for (const q of pts) { const d = Math.hypot(w(x - q[0]), w(y - q[1])); if (d < a) { b = a; a = d; p = q; } else if (d < b) b = d; }
      const e = b - a; let k = e < 0.9 ? 0.42 : p[2]; if (e >= 0.9) { const ly = ((y - p[1] + 48) % 32) - 16, lx = ((x - p[0] + 48) % 32) - 16; k += (-lx + ly) * 0.022; if (e < 2) k *= 0.88; } put(x, y, k);
    }); grain(0.1);
  } else if (kind === T.BRICK) {
    each((x, y) => { const row = y >> 3, ox = (x + (row & 1) * 8) & 31, bx = ox >> 4, fx = ox & 15, fy = y & 7, s = 0.86 + (((row * 7 + bx * 13 + row * bx * 3) % 5) / 5) * 0.24; put(x, y, fx === 15 || fy === 0 ? 0.52 : fy === 7 || fx === 0 ? s * 1.13 : fy === 1 || fx === 14 ? s * 0.86 : s); }); grain(0.12);
  } else if (kind === T.PLASTER) {
    each((x, y) => put(x, y, 0.97)); for (let i = 0; i < 26; i++) { const x = r() * 32 | 0, y = r() * 32 | 0, l = 3 + r() * 6 | 0, k = 0.91 + r() * 0.16; for (let j = 0; j < l; j++) { mul(x + j, y, k); if (r() < 0.6) mul(x + j, y + 1, k); } } grain(0.07);
  } else if (kind === T.PLANK) {
    each((x, y) => { const p = y >> 3, fy = y & 7, s = 0.86 + ((p * 37) % 7) * 0.035, seam = (x + p * 11) % 32 === 0; put(x, y, fy === 0 || seam ? 0.5 : fy === 7 ? s * 1.12 : s * (1 + Math.sin(x * 0.5 + p * 4 + Math.sin(y) * 2) * 0.05)); }); grain(0.12);
  } else if (kind === T.SHINGLE) {
    each((x, y) => { const row = y >> 3, ox = (x + (row & 1) * 4) & 31, t = ox >> 3, fx = ox & 7, fy = y & 7, s = 0.8 + ((row * 5 + t * 11) % 7) * 0.05, cut = fy === 0 && (fx < 2 || fx > 5); put(x, y, fx === 0 || cut || fy === 7 ? 0.46 : fy === 0 ? 0.62 : s * (0.8 + (7 - fy) * 0.05)); }); grain(0.12);
  } else if (kind === T.GRASS) {
    each((x, y) => put(x, y, 0.86)); for (let i = 0; i < 190; i++) { const x = r() * 32 | 0, y = r() * 32 | 0, k = 0.76 + r() * 0.5; for (let j = 0; j < 2 + r() * 3; j++) { const q = (((y + j) & 31) * N + (x & 31)) * 3; v[q] = k * 0.95; v[q + 1] = k * 1.03; v[q + 2] = k * 0.85; } }
  } else if (kind === T.LEAF) {
    each((x, y) => put(x, y, 0.5)); for (let i = 0; i < 125; i++) { const x = r() * 32 | 0, y = r() * 32 | 0, k = 0.72 + r() * 0.55; put(x, y, k * 0.8, k * 0.86, k * 0.8); put(x + 1, y, k * 0.95, k, k * 0.9); put(x, y + 1, k * 1.05, k * 1.12, k * 0.95); put(x + 1, y + 1, k); }
  } else if (kind === T.BARK) {
    each((x, y) => { const c = Math.sin(x * 1.3 + Math.sin(y * 0.35) * 1.2); put(x, y, c > 0.72 ? 0.6 : 0.88 + c * 0.13); }); grain(0.18);
  } else if (kind === T.WINDOW) {
    each((x, y) => { const f = x < 3 || x > 28 || y < 3 || y > 28, m = x === 15 || x === 16 || y === 17 || y === 18; const d = Math.hypot(x - 16, y - 12) / 18; const k = 1.1 - d * 0.55; f || m ? put(x, y, 0.16, 0.11, 0.08) : put(x, y, k, k * 0.96, k * 0.88); });
  } else if (kind === T.STAINED) {
    const C = [[1.3, 0.1, 0.16], [0.1, 0.28, 1.4], [1.35, 0.68, 0.06], [0.08, 0.75, 0.32], [0.7, 0.12, 1.15]];
    each((x, y) => { const a = (x + y) & 31, b = (x - y + 32) & 31, lead = a % 16 < 2 || b % 16 < 2; const c = C[((a >> 4) * 2 + (b >> 4) + (y >> 3)) % 5]; lead ? put(x, y, 0.08) : put(x, y, ...c); });
  } else if (kind === T.WATER) each((x, y) => { const k = 0.85 + Math.sin((x + Math.sin(y * 0.39) * 3) * 0.39) * 0.12 + Math.sin((y + x) * 0.196 * 2) * 0.1; put(x, y, k); });
  else { each((x, y) => put(x, y, 0.95)); grain(0.05); }
  return v;
}

export function blockTextures() {
  const n = Object.keys(T).length, data = new Uint8Array(N * N * 4 * n);
  for (let k = 0; k < n; k++) { const v = draw(k); for (let i = 0; i < N * N; i++) { for (let c = 0; c < 3; c++) data[(k * N * N + i) * 4 + c] = Math.max(0, Math.min(255, v[i * 3 + c] * 170)); data[(k * N * N + i) * 4 + 3] = 255; } }
  const t = new THREE.DataArrayTexture(data, N, N, n);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
export function glowTexture() {
  return new THREE.CanvasTexture(canvas(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(0.25, 'rgba(255,255,255,.33)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }));
}
export function mistTexture() {
  const r = rng(12);
  return new THREE.CanvasTexture(canvas(128, 64, (g) => { for (let i = 0; i < 26; i++) { const x = 28 + r() * 72, y = 26 + r() * 14, s = 12 + r() * 14, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,.16)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 64); } }));
}
export function moonTexture() {
  const r = rng(33), t = new THREE.CanvasTexture(canvas(20, 20, (g) => {
    const cr = Array.from({ length: 9 }, () => [3 + r() * 14, 3 + r() * 14, 1 + r() * 2.4]);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) { if (Math.hypot(x - 9.5, y - 9.5) > 9.6) continue; let k = 236 + r() * 14; for (const c of cr) { const d = Math.hypot(x - c[0], y - c[1]); if (d < c[2]) k -= 34; else if (d < c[2] + 0.9 && y > c[1]) k += 10; } k -= Math.max(0, (x - 9 + (y - 9) * 0.6)) * 4; g.fillStyle = `rgb(${k - 6},${k - 2},${Math.min(255, k + 10)})`; g.fillRect(x, y, 1, 1); }
  }));
  t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// 풀, 꽃 (가로 4칸)
export function plantTexture() {
  const r = rng(8), t = new THREE.CanvasTexture(canvas(64, 16, (g) => {
    const fl = [null, '#e9dff5', '#d8566b', '#e8c457'];
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < (k ? 6 : 13); i++) { let x = 2 + r() * 12; const h = 5 + r() * (k ? 5 : 10), l = (r() - 0.5) * 0.5; for (let y = 0; y < h; y++) { const c = 90 + y * 9 + r() * 22; g.fillStyle = `rgb(${c * 0.72},${c},${c * 0.58})`; g.fillRect(k * 16 + Math.max(0, Math.min(15, Math.round(x))), 15 - y, 1, 1); x += l; } }
      if (fl[k]) for (let i = 0; i < 3; i++) { const x = k * 16 + 3 + i * 4 + Math.round(r()), y = 3 + Math.round(r() * 5); g.fillStyle = 'rgb(80,120,60)'; g.fillRect(x + 1, y + 2, 1, 14 - y); g.fillStyle = fl[k]; g.fillRect(x, y, 3, 1); g.fillRect(x + 1, y - 1, 1, 3); g.fillStyle = '#fff3c0'; g.fillRect(x + 1, y, 1, 1); }
    }
  }));
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t;
}
