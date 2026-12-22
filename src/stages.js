import { rng } from './util.js';
import { MAPS, THEMES } from './maps.js';

/* 끝없는 스테이지. i는 0부터 시작한다. 난이도를 바꾸려면 stageInfo의 식을 고치면 된다. */
const up = (i, per, max) => Math.min(max, 1 + i * per);
export function stageInfo(i) {
  const goal = Math.min(15, i < 5 ? 3 + i : 8 + Math.floor((i - 5) / 2)); // 목표 수: 3, 4, 5, 6, 7, 8, 8, 9, 9 …
  return {
    goal, lords: Math.min(3, 1 + Math.floor(i / 5)),            // 흡혈·부하 목표, 대신 잡아도 되는 뱀파이어 수
    night: Math.round(162 + goal * 16 - Math.min(70, i * 3.5)),  // 밤 길이(초). 목표가 늘면 길어지지만 한 명당 시간은 줄어든다
    lampRate: Math.min(1, 0.75 + i * 0.05),
    // 뱀파이어 편
    citizens: Math.min(26, goal + 10), hunters: Math.min(8, 2 + Math.round(i * 0.6)), priests: Math.min(5, 1 + Math.floor(i / 2)),
    hunterHp: up(i, 0.1, 2.2), hunterDamage: up(i, 0.06, 1.6), hunterSpeed: up(i, 0.015, 1.15),
    // 사냥꾼 편
    thralls: Math.min(20, goal + 4), folk: Math.min(12, 9 + Math.floor(i / 3)), foeHp: up(i, 0.22, 6), foeDamage: up(i, 0.13, 2.8), foeSpeed: up(i, 0.015, 1.16), lordHp: Math.round(320 * up(i, 0.3, 7)),
  };
}

/* ---------- 지도 자동 생성 ---------- */
const NAMES = { village: ['언덕 마을', '골짜기 마을', '숲가 마을', '방앗간 마을'], harbor: ['운하 항구', '안개 부두', '수문 거리', '등대 섬'], snow: ['설산 성채', '얼음 고개', '서리 요새', '눈보라 마을'], autumn: ['단풍 언덕', '낙엽 거리', '수확 마을', '붉은 숲'], canyon: ['붉은 협곡', '모래 절벽', '바람 고원', '메마른 요새'] };
const PRE = ['잊힌', '핏빛', '고요한', '저주받은', '달 없는', '무너진', '가장 깊은', '울부짖는', '버려진', '잿빛'];
const N = 7, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const cache = new Map();

export function mapOf(i) {
  if (i < MAPS.length) return MAPS[i];
  if (!cache.has(i)) { let m = null; for (let t = 0; !m && t < 400; t++) m = make(i, rng(7000 + i * 977 + t * 31)); cache.set(i, m || MAPS[i % MAPS.length]); }
  return cache.get(i);
}

function make(i, r) {
  const kinds = Object.keys(THEMES), theme = kinds[(i + Math.floor(i / 5)) % kinds.length], style = theme === 'harbor' ? 'canal' : ['hills', 'terrace', 'fortress', 'valley'][Math.floor(r() * 4)];
  const g = Array.from({ length: N }, () => Array(N).fill(0)), int = (n) => Math.floor(r() * n);
  // 1. 바탕 높이
  const cx = 1.5 + r() * 3, cy = 1.5 + r() * 3, a = r() * 6.28, hx = int(7), hy = int(7), top = 4 + int(3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.max(Math.abs(x - cx), Math.abs(y - cy)); let h;
    if (style === 'fortress') h = top - Math.round(d) * 1.6; else if (style === 'valley') h = Math.round(d) * 1.5; else if (style === 'terrace') h = ((x - 3) * Math.cos(a) + (y - 3) * Math.sin(a) + 4) * 0.75; else if (style === 'canal') h = 1 + int(3) * (r() < 0.5 ? 1 : 0.5); else h = 4.5 * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / 5) + 3.5 * Math.exp(-((x - hx) ** 2 + (y - hy) ** 2) / 4);
    g[y][x] = Math.max(theme === 'harbor' ? 1 : 0, Math.min(7, Math.round(h + (r() - 0.5) * 0.8)));
  }
  // 2. 바깥쪽을 깎아 모양을 다르게
  let cut = 8 + int(8); for (let t = 0; cut > 0 && t < 300; t++) { const x = int(N), y = int(N); if (g[y][x] === null) continue; const edge = x === 0 || y === 0 || x === N - 1 || y === N - 1 || D4.some(([p, q]) => inb(x + p, y + q) && g[y + q][x + p] === null); if (!edge || r() < 0.25) continue; const v = g[y][x]; g[y][x] = null; if (whole(g)) cut--; else g[y][x] = v; }
  // 3. 물길
  const W = g.map((q) => q.map(() => false)); if (style === 'canal') { const c = 1 + int(5), w = 1 + int(5); for (let k = 0; k < N; k++) { W[k][c] = true; if (r() < 0.85) W[w][k] = true; } }
  // 4. 묘지, 교회, 분수는 네 구역의 높이가 같은 곳에. 서로 멀리 떨어뜨린다
  const spots = []; for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) if ([[0, 0], [1, 0], [0, 1], [1, 1]].every(([p, q]) => g[y + q][x + p] !== null && !W[y + q][x + p])) spots.push([x, y]);
  if (spots.length < 3) return null; const far = (p, q) => Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])); const grave = spots[int(spots.length)], c1 = spots.filter((s) => far(s, grave) >= 3); if (!c1.length) return null; const church = c1[int(c1.length)], c2 = spots.filter((s) => far(s, grave) >= 2 && far(s, church) >= 2); if (!c2.length) return null; const park = c2[int(c2.length)], sets = [grave, church, park];
  const own = (x, y) => sets.findIndex(([p, q]) => x >= p && x <= p + 1 && y >= q && y <= q + 1), put = (k, v) => { const [p, q] = sets[k]; for (const [m, n] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g[q + n][p + m] = v; };
  sets.forEach(([p, q], k) => put(k, Math.round((g[q][p] + g[q][p + 1] + g[q + 1][p] + g[q + 1][p + 1]) / 4))); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (W[y][x]) { if (g[y][x] !== null) g[y][x] = 0; }
  // 5. 한 번에 오르내리는 높이는 3단까지로 다듬는다
  for (let again = true, t = 0; again && t < 80; t++) { again = false; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [p, q] of D4) if (g[y][x] !== null && inb(x + p, y + q) && g[y + q][x + p] !== null && g[y][x] - g[y + q][x + p] > 3) { const v = g[y + q][x + p] + 3, k = own(x, y); if (k >= 0) put(k, v); else g[y][x] = v; again = true; } }
  const low = Math.min(...g.flat().filter((v) => v !== null)); if (theme !== 'harbor' && low > 0) for (const q of g) q.forEach((v, x) => { if (v !== null) q[x] = v - low; });
  // 6. 충분히 넓고, 모두 이어지고, 오르내릴 곳이 많은 지도만 쓴다
  let climbs = 0, dry = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (g[y][x] !== null) { if (!W[y][x]) dry++; for (const [p, q] of [[1, 0], [0, 1]]) if (inb(x + p, y + q) && g[y + q][x + p] !== null && g[y + q][x + p] !== g[y][x]) climbs++; }
  if (dry < 24 || climbs < 14 || !whole(g)) return null;
  const n = i - MAPS.length, pool = NAMES[theme], name = `${PRE[(n * 3 + int(3)) % PRE.length]} ${pool[Math.floor(n / 5) % pool.length]}`;
  return { name, theme, grave, church, park, rows: g.map((q, y) => q.map((v, x) => (v === null ? '.' : W[y][x] ? '~' : v)).join('')) };
}
// 한 덩어리로 이어져 있는지
function whole(g) { let s = null, n = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (g[y][x] !== null) { n++; s ||= [x, y]; } if (!s) return false; const seen = new Set([s[1] * N + s[0]]), q = [s]; for (const [x, y] of q) for (const [a, b] of D4) { const k = (y + b) * N + x + a; if (inb(x + a, y + b) && g[y + b][x + a] !== null && !seen.has(k)) { seen.add(k); q.push([x + a, y + b]); } } return seen.size === n; }
