import { MINI } from '../config.js';
import { tone, sfx, buzz } from '../audio.js';

/* 미니게임 공통 규칙
   new Game(root, { rand, level, factor, two }) → goal, time(초, 0이면 제한 없음), score, over/won, tick(dt), key(code, down) */
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; parent?.append(e); return e; };
const press = (b, down, up) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('down'); down(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { b.classList.remove('down'); up?.(); }); };
function canvas(root, cls, w, h) { const c = el('canvas', cls, root), r = Math.min(2, devicePixelRatio || 1); c.width = w * r; c.height = h * r; const g = c.getContext('2d'); g.scale(r, r); return [c, g]; }
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const INK = '#0b0a16', BONE = '#ece6da';

/* ---------- 1. 리듬 ---------- */
const LANE = ['#e0213f', '#ffb454', '#8fb4ff', '#c58cff'], SCALE = [62, 64, 65, 67, 69, 70, 73, 74, 76, 77];
class Rhythm {
  constructor(root, o) {
    const M = MINI.rhythm, bt = 60 / M.bpm[o.level], r = o.rand; this.t = -1.8; this.beat = bt; this.nextBeat = 0; this.notes = []; this.score = 0; this.combo = 0; this.fx = [0, 0, 0, 0]; this.txt = ''; this.txtT = 0; this.time = 0;
    // 두 마디 악구를 만들고 조금씩 바꿔 되풀이한다 (매번 새로 만들어지는 곡)
    const phrase = () => { let k = 3 + Math.floor(r() * 4); const p = []; for (let s = 0; s < 16; s++) { const strong = s % 4 === 0, w = strong ? 0.95 : s % 2 === 0 ? 0.55 + o.level * 0.1 : 0.06 + o.level * 0.09; if (r() < w) { k = Math.max(0, Math.min(9, k + Math.round((r() - 0.5) * 5))); p.push([s, k]); } } return p; };
    const A = phrase(), B = phrase(), form = [A, B, A, phrase(), A, B]; let prev = -1;
    form.forEach((p, i) => p.forEach(([s, k]) => { let lane = Math.floor(k * 0.4); if (lane === prev && r() < 0.6) lane = (lane + 1 + Math.floor(r() * 3)) % 4; prev = lane; const t = (i * 16 + s) * bt * 0.5; this.notes.push({ t, lane, m: SCALE[k] }); if (o.level > 1 && s % 8 === 0 && r() < 0.5) this.notes.push({ t, lane: (lane + 2) % 4, m: SCALE[k] - 12 }); }));
    this.max = this.notes.length * 100; this.goal = Math.round((this.max * Math.min(0.9, M.goal[o.level] * o.factor)) / 10) * 10; this.end = this.notes.at(-1).t + 0.8; this.time = this.end + 1.8;
    [this.c, this.g] = canvas(root, 'g-rhythm', 400, 300); const pads = el('div', 'pads four', root); this.p = LANE.map((c, i) => { const b = el('button', '', pads, 'DFJK'[i]); b.style.setProperty('--c', c); press(b, () => this.hit(i)); return b; });
    this.c.addEventListener('pointerdown', (e) => { const q = this.c.getBoundingClientRect(); this.hit(Math.max(0, Math.min(3, Math.floor(((e.clientX - q.left) / q.width) * 4)))); });
  }
  hit(i) {
    this.fx[i] = 1; const n = this.notes.find((q) => !q.done && q.lane === i && Math.abs(q.t - this.t) < 0.16); if (!n) return;
    const d = Math.abs(n.t - this.t), perfect = d < 0.065; n.done = true; this.combo++; this.score += perfect ? 100 : 60; this.txt = perfect ? '완벽' : '좋음'; this.txtT = 0.5; this.txtC = perfect ? '#ffe08a' : '#9fe0c0'; tone(hz(n.m), hz(n.m), 0.5, 'triangle', 0.16); tone(hz(n.m + 12), hz(n.m + 12), 0.25, 'sine', 0.05); buzz(8);
  }
  key(k, down) { const i = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'].indexOf(k); if (i >= 0 && down) this.hit(i); }
  tick(dt) {
    this.t += dt; if (this.t >= this.nextBeat * this.beat && this.t < this.end) { const b = this.nextBeat++; tone(b % 4 ? 110 : 82, 45, 0.12, 'sine', 0.22); if (b % 2) sfx.tick(); if (b % 4 === 0) tone(hz([38, 34, 43, 45][(b >> 2) % 4]), hz([38, 34, 43, 45][(b >> 2) % 4]), this.beat * 3, 'sawtooth', 0.035); }
    for (const n of this.notes) if (!n.done && this.t > n.t + 0.16) { n.done = true; n.miss = true; this.combo = 0; this.txt = '놓침'; this.txtC = '#ff6f86'; this.txtT = 0.4; }
    if (this.t > this.end) this.over = true; this.txtT -= dt; this.draw(dt);
  }
  draw(dt) {
    const g = this.g, W = 400, H = 300, L = W / 4, Y = 262; g.fillStyle = '#0d0b1a'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { if (i % 2) { g.fillStyle = '#17132a'; g.fillRect(i * L, 0, L, H); } if (this.fx[i] > 0) { g.globalAlpha = this.fx[i] * 0.35; g.fillStyle = LANE[i]; g.fillRect(i * L, 60, L, H - 60); g.globalAlpha = 1; this.fx[i] -= dt * 5; } }
    g.fillStyle = BONE; g.fillRect(0, Y - 2, W, 4);
    for (const n of this.notes) { if (n.done && !n.miss) continue; const y = Y - (n.t - this.t) * 215; if (y < -16 || y > H + 16) continue; g.globalAlpha = n.miss ? 0.25 : 1; g.fillStyle = LANE[n.lane]; g.fillRect(n.lane * L + 8, y - 8, L - 16, 16); g.fillStyle = '#ffffff88'; g.fillRect(n.lane * L + 8, y - 8, L - 16, 4); g.globalAlpha = 1; }
    g.textAlign = 'center'; if (this.t < 0) { g.fillStyle = BONE; g.font = '700 44px G'; g.fillText(Math.ceil(-this.t / 0.6), W / 2, 140); }
    if (this.txtT > 0) { g.fillStyle = this.txtC; g.font = '700 26px G'; g.fillText(this.txt, W / 2, 118); } if (this.combo > 2) { g.fillStyle = BONE; g.font = '18px G'; g.fillText(`${this.combo}연속`, W / 2, 146); }
  }
}

/* ---------- 2. 좌우 연타 ---------- */
class Mash {
  constructor(root, o) {
    const M = MINI.mash; this.goal = Math.max(10, Math.round(M.goal[o.level] * o.factor)); this.time = M.time[o.level]; this.total = this.time; this.score = 0; this.last = -1; this.t = 0; this.k = 0.5; this.o = o;
    const w = el('div', 'tug', root); this.bar = el('i', '', w); el('span', 'l', w, o.me || '나'); el('span', 'r', w, o.foe || '상대'); this.n = el('p', 'big', root, '0');
    const pads = el('div', 'pads two', root); this.p = ['◀ 왼쪽', '오른쪽 ▶'].map((t, i) => { const b = el('button', '', pads, t); b.style.setProperty('--c', i ? '#ffb454' : '#e0213f'); press(b, () => this.hit(i)); return b; }); this.hint();
  }
  hint() { this.p.forEach((b, i) => b.classList.toggle('want', i !== this.last)); }
  hit(i) { if (i === this.last || this.over) return; this.last = i; this.score++; this.n.textContent = this.score; tone(130 + this.score * 5, 90 + this.score * 4, 0.07, 'square', 0.07); buzz(10); this.hint(); }
  key(k, down) { if (!down) return; if (k === 'KeyA' || k === 'ArrowLeft') this.hit(0); if (k === 'KeyD' || k === 'ArrowRight') this.hit(1); }
  tick(dt) { this.t += dt; const need = (this.goal * this.t) / this.total, k = Math.max(0.06, Math.min(0.94, 0.5 + (this.score - need) / (this.goal * 0.55))); this.k += (k - this.k) * Math.min(1, dt * 9); this.bar.style.transform = `scaleX(${this.k})`; }
}

/* ---------- 3. 블록 ---------- */
// 3칸, 4칸 조각을 섞고 8×14칸 관을 채우는 독자 규칙
const SHAPES = [['111'], ['11', '10'], ['11', '11'], ['111', '010'], ['110', '011'], ['011', '110'], ['1111'], ['101', '111']], SC = ['#c9546a', '#d98a4a', '#cdb04e', '#6fae7a', '#5b9fc0', '#7a7fd0', '#b06fc0', '#9aa2b8'];
class Block {
  constructor(root, o) {
    const M = MINI.block; this.W = 8; this.H = 14; this.r = o.rand; this.goal = Math.round((M.goal[o.level] * o.factor) / 10) * 10; this.time = M.time[o.level]; this.fall = M.fall[o.level]; this.score = 0; this.acc = 0; this.rep = {}; this.msg = ''; this.msgT = 0;
    this.b = Array.from({ length: this.H }, () => Array(this.W).fill(-1)); const hole = Math.floor(this.r() * this.W); for (let y = 0; y < 3; y++) for (let x = 0; x < this.W; x++) if (x !== hole && x !== (hole + 1) % this.W) this.b[this.H - 1 - y][x] = 7;
    this.bag = []; this.nx = this.draw1(); const row = el('div', 'blk', root), A = el('div', 'side', row); [this.c, this.g] = canvas(row, 'g-block', 224, 308); const B = el('div', 'side', row);
    const btn = (p, t, n, k) => { const b = el('button', '', p, t); b.setAttribute('aria-label', n); press(b, () => { this.act(k); if (k !== 'rot' && k !== 'drop') this.rep[k] = 0.24; }, () => delete this.rep[k]); }; btn(A, '◀', '왼쪽', 'l'); btn(A, '▼', '내리기', 'd'); btn(B, '▶', '오른쪽', 'r'); btn(B, '⟳', '돌리기', 'rot'); btn(B, '⤓', '떨어뜨리기', 'drop'); this.nc = null; const nb = el('div', 'next', null, '다음'); A.prepend(nb); [this.nc, this.ng] = canvas(nb, '', 56, 40); this.spawn();
  }
  draw1() { if (!this.bag.length) { this.bag = [0, 1, 2, 3, 4, 5, 6, 0, 1, 7]; for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } } const k = this.bag.pop(); return { k, m: SHAPES[k].map((s) => [...s].map(Number)) }; }
  spawn() { this.p = this.nx; this.nx = this.draw1(); this.p.x = Math.floor((this.W - this.p.m[0].length) / 2); this.p.y = 0; if (this.bad(this.p.m, this.p.x, 0)) { for (const r of this.b) r.fill(-1); this.score = Math.max(0, this.score - 100); this.say('가득 참 −100'); sfx.hurt(); } const g = this.ng; g.clearRect(0, 0, 56, 40); this.nx.m.forEach((r, y) => r.forEach((v, x) => { if (v) this.cell(g, 4 + x * 12, 6 + y * 12, 12, SC[this.nx.k]); })); }
  bad(m, x, y) { return m.some((r, j) => r.some((v, i) => v && (x + i < 0 || x + i >= this.W || y + j >= this.H || (y + j >= 0 && this.b[y + j][x + i] >= 0)))); }
  say(t) { this.msg = t; this.msgT = 0.9; }
  act(k) {
    const p = this.p; if (k === 'l' && !this.bad(p.m, p.x - 1, p.y)) p.x--; if (k === 'r' && !this.bad(p.m, p.x + 1, p.y)) p.x++; if (k === 'd') this.down();
    if (k === 'rot') { const m = p.m[0].map((_, i) => p.m.map((r) => r[i]).reverse()); for (const d of [0, -1, 1, -2, 2]) if (!this.bad(m, p.x + d, p.y)) { p.m = m; p.x += d; tone(300, 340, 0.05, 'triangle', 0.06); break; } }
    if (k === 'drop') { while (!this.bad(p.m, p.x, p.y + 1)) p.y++; this.lock(); }
  }
  down() { const p = this.p; if (this.bad(p.m, p.x, p.y + 1)) this.lock(); else p.y++; this.acc = 0; }
  lock() {
    const p = this.p; p.m.forEach((r, j) => r.forEach((v, i) => { if (v && p.y + j >= 0) this.b[p.y + j][p.x + i] = p.k; })); const keep = this.b.filter((r) => r.some((v) => v < 0)), n = this.H - keep.length; while (keep.length < this.H) keep.unshift(Array(this.W).fill(-1)); this.b = keep; tone(120, 70, 0.08, 'square', 0.08); buzz(8);
    if (n) { const v = [0, 100, 250, 450, 700][n]; this.score += v; this.say(`${n}줄 +${v}`); [0, 4, 7, 12].slice(0, n + 1).forEach((s, i) => tone(hz(62 + s), hz(62 + s), 0.3, 'triangle', 0.1, i * 0.06)); } this.spawn(); this.acc = 0;
  }
  key(k, down) { const m = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowDown: 'd', KeyS: 'd', ArrowUp: 'rot', KeyW: 'rot', KeyE: 'rot', Space: 'drop' }[k]; if (!m) return; if (down) { this.act(m); if (m !== 'rot' && m !== 'drop') this.rep[m] = 0.2; } else delete this.rep[m]; }
  tick(dt) { for (const k in this.rep) if ((this.rep[k] -= dt) <= 0) { this.act(k); if (k in this.rep) this.rep[k] = 0.06; } if ((this.acc += dt) > this.fall) this.down(); this.msgT -= dt; this.draw(); }
  cell(g, x, y, s, c) { g.fillStyle = c; g.fillRect(x, y, s - 1, s - 1); g.fillStyle = '#ffffff40'; g.fillRect(x, y, s - 1, 3); g.fillRect(x, y, 3, s - 1); g.fillStyle = '#00000040'; g.fillRect(x, y + s - 4, s - 1, 3); }
  draw() {
    const g = this.g, S = 22, ox = 24; g.fillStyle = '#2a1712'; g.fillRect(0, 0, 224, 308); g.fillStyle = '#0d0b1a'; g.fillRect(ox, 0, S * 8, 308); g.fillStyle = '#ffffff0a'; for (let x = 0; x < 8; x += 2) g.fillRect(ox + x * S, 0, S, 308);
    this.b.forEach((r, y) => r.forEach((v, x) => { if (v >= 0) this.cell(g, ox + x * S, y * S, S, SC[v]); })); const p = this.p; let gy = p.y; while (!this.bad(p.m, p.x, gy + 1)) gy++;
    p.m.forEach((r, j) => r.forEach((v, i) => { if (!v) return; g.strokeStyle = SC[p.k]; g.strokeRect(ox + (p.x + i) * S + 1.5, (gy + j) * S + 1.5, S - 4, S - 4); this.cell(g, ox + (p.x + i) * S, (p.y + j) * S, S, SC[p.k]); }));
    if (this.msgT > 0) { g.textAlign = 'center'; g.font = '700 22px G'; g.fillStyle = INK; g.fillText(this.msg, 114, 112); g.fillStyle = '#ffe08a'; g.fillText(this.msg, 112, 110); }
  }
}

/* ---------- 지붕 점프 ---------- */
// 저절로 달리는 지붕 위에서 틈과 굴뚝을 넘고 영혼 불꽃을 모은다. 떨어지거나 부딪히면 점수를 잃고 다음 지붕에서 다시 달린다.
class Jump {
  constructor(root, o) {
    const M = MINI.jump, r = o.rand, L = o.level; this.goal = Math.round((M.goal[L] * o.factor) / 10) * 10; this.time = M.time[L]; this.v = M.speed[L]; this.hunter = o.side === 'hunter'; this.score = 0; this.x = 40; this.vy = 0; this.t = 0; this.safe = 1; this.jumps = 0; this.held = false; this.msgT = 0; this.dust = [];
    // 코스는 시작할 때 모두 만들어 둔다. 대전에서는 두 사람이 똑같은 코스를 달린다.
    this.roofs = [{ x: -60, w: 420, y: 165, c: 0 }]; this.items = []; this.blocks = []; let y = 165; const len = this.v * this.time * 1.5;
    while (this.roofs.at(-1).x < len) { const p = this.roofs.at(-1), gap = this.v * (0.26 + r() * (0.2 + L * 0.04)), w = this.v * (0.85 + r() * 0.85); y = Math.max(125, Math.min(195, y + (r() - 0.5) * 60)); const q = { x: p.x + p.w + gap, w, y, c: Math.floor(r() * 3) }; this.roofs.push(q);
      if (r() < 0.35 + L * 0.12) { const h = 16 + r() * 14; this.blocks.push({ x: q.x + w * (0.48 + r() * 0.18), w: 14, h, y }); for (const d of [-14, 8, 30]) this.items.push({ x: this.blocks.at(-1).x + d, y: y - h - 30 + Math.abs(d - 8) * 0.4 }); }
      else if (r() < 0.75) for (let i = 0; i < 3; i++) this.items.push({ x: q.x + w * 0.35 + i * 22, y: y - 16 - (r() < 0.4 ? 34 : 0) }); if (r() < 0.5) this.items.push({ x: q.x - gap / 2, y: Math.min(y, p.y) - 46 }); }
    this.y = 165; this.on = this.roofs[0]; this.passed = 0; [this.c, this.g] = canvas(root, 'g-jump', 400, 240); this.b = el('button', 'jumpB', root, '점프'); press(this.b, () => this.down(), () => this.up()); this.c.addEventListener('pointerdown', (e) => { e.preventDefault(); this.down(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) this.c.addEventListener(n, () => this.up());
  }
  down() { this.held = true; if (this.jumps < 2 && !this.over) { this.vy = this.jumps ? -285 : -315; this.jumps++; this.on = null; tone(this.jumps > 1 ? 320 : 240, this.jumps > 1 ? 560 : 420, 0.12, 'triangle', 0.1); buzz(8); for (let i = 0; i < 5; i++) this.dust.push({ x: this.x + Math.random() * 8 - 4, y: this.y, vx: -30 - Math.random() * 40, vy: -Math.random() * 40, t: 0.35 }); } }
  up() { this.held = false; }
  key(k, down) { if (['Space', 'KeyW', 'ArrowUp', 'KeyE'].includes(k)) down ? this.down() : this.up(); }
  say(t, c) { this.msg = t; this.msgC = c; this.msgT = 0.7; }
  fail(t) { this.score = Math.max(0, this.score - 20); this.say(`${t} −20`, '#ff8296'); sfx.hurt(); buzz(60); this.safe = 1.3; }
  tick(dt) {
    this.t += dt; this.safe -= dt; this.msgT -= dt; this.x += this.v * dt; const y0 = this.y; this.vy += (this.held && this.vy < 0 ? 640 : 1180) * dt; this.y += this.vy * dt; const R = this.roofs;
    let on = null; for (const q of R) if (this.x + 6 > q.x && this.x - 6 < q.x + q.w && y0 <= q.y + 3 && this.y >= q.y) on = q; if (on) { this.y = on.y; this.vy = 0; if (!this.on) { this.jumps = 0; } this.on = on; } else if (this.on) { this.on = null; this.jumps = Math.max(1, this.jumps); }
    // 처마에 부딪히거나 떨어지면 다음 지붕으로 옮겨 다시 시작
    if (this.y > 262) { const q = R.find((a) => a.x > this.x - 20) || R.at(-1); this.x = q.x + 14; this.y = q.y - 40; this.vy = 0; this.jumps = 0; this.fail('추락'); }
    while (R[this.passed + 1] && this.x > R[this.passed + 1].x + 12) { this.passed++; if (this.safe <= 0.2) { this.score += 20; } }
    for (const b of this.blocks) if (!b.hit && Math.abs(b.x - this.x) < 11 && this.y > b.y - b.h + 3) { b.hit = true; if (this.safe <= 0) this.fail('충돌'); }
    for (const i of this.items) if (!i.got && Math.abs(i.x - this.x) < 15 && Math.abs(i.y - (this.y - 13)) < 21) { i.got = true; this.score += 10; tone(660, 990, 0.12, 'sine', 0.08); }
    for (const d of this.dust) { d.t -= dt; d.x += d.vx * dt; d.y += d.vy * dt; } this.dust = this.dust.filter((d) => d.t > 0); this.draw();
  }
  draw() {
    const g = this.g, W = 400, H = 240, cx = this.x - 95; g.fillStyle = '#11153a'; g.fillRect(0, 0, W, H); g.fillStyle = '#23224f'; g.fillRect(0, 130, W, 110); g.fillStyle = '#dfe4ff'; for (let i = 0; i < 26; i++) g.fillRect((i * 97 + 31) % W, (i * 53) % 118, i % 5 ? 1 : 2, i % 5 ? 1 : 2);
    g.fillStyle = '#e9ecff'; g.fillRect(312, 26, 34, 34); g.fillRect(306, 32, 46, 22); g.fillRect(318, 20, 22, 46); g.fillStyle = '#c4cbea'; g.fillRect(320, 34, 7, 6); g.fillRect(334, 46, 5, 5);
    for (const [k, c, h, s] of [[0.15, '#1b1c45', 70, 46], [0.35, '#15153a', 48, 60]]) { g.fillStyle = c; const off = (cx * k) % s; for (let i = -1; i < W / s + 2; i++) { const n = Math.floor((cx * k) / s) + i, q = h + (((n * 7919) % 5) + 5) % 5 * 9; g.fillRect(i * s - off, H - q, s - 6, q); g.fillRect(i * s - off + 8, H - q - 9, s - 22, 9); } }
    const RC = [['#8a4a43', '#6d3934'], ['#56628c', '#424c70'], ['#4d6f78', '#3a565e']];
    for (const q of this.roofs) { const x = q.x - cx; if (x > W || x + q.w < 0) continue; g.fillStyle = '#c9b191'; g.fillRect(x + 6, q.y + 16, q.w - 12, H); g.fillStyle = '#6b4a35'; for (let a = 6; a < q.w - 8; a += 48) g.fillRect(x + a, q.y + 16, 5, H); g.fillStyle = '#ffb85c'; for (let a = 24; a < q.w - 26; a += 48) g.fillRect(x + a, q.y + 28, 14, 16); g.fillStyle = RC[q.c][1]; g.fillRect(x, q.y, q.w, 17); g.fillStyle = RC[q.c][0]; for (let a = 0; a < q.w; a += 12) g.fillRect(x + a, q.y, Math.min(10, q.w - a), 8); for (let a = 6; a < q.w - 4; a += 12) g.fillRect(x + a, q.y + 9, Math.min(10, q.w - a), 7); }
    for (const b of this.blocks) { const x = b.x - cx; if (x < -20 || x > W + 20) continue; g.fillStyle = b.hit ? '#6a5450' : '#a5665c'; g.fillRect(x - 7, b.y - b.h, 14, b.h); g.fillStyle = '#d8d4e2'; g.fillRect(x - 9, b.y - b.h - 4, 18, 5); }
    for (const i of this.items) { const x = i.x - cx; if (i.got || x < -10 || x > W + 10) continue; const f = Math.sin(this.t * 9 + i.x) * 1.5; g.fillStyle = this.hunter ? '#ffb454' : '#ff4a66'; g.fillRect(x - 4, i.y - 4 + f, 8, 9); g.fillRect(x - 2, i.y - 8 + f, 4, 5); g.fillStyle = '#fff3d0'; g.fillRect(x - 1.5, i.y - 1 + f, 3, 4); }
    g.fillStyle = '#d8d4e2'; for (const d of this.dust) { g.globalAlpha = d.t * 2; g.fillRect(d.x - cx, d.y - 3, 4, 4); } g.globalAlpha = 1;
    if (!(this.safe > 0 && this.t > 1 && Math.sin(this.t * 40) > 0.2)) { const x = 95, y = this.y, run = this.on ? Math.sin(this.t * 22) * 5 : 4; g.fillStyle = this.hunter ? '#3a271c' : '#15121b'; g.fillRect(x - 5 + run, y - 9, 4, 9); g.fillRect(x + 1 - run, y - 9, 4, 9); if (this.hunter) { g.fillStyle = '#4f6684'; g.fillRect(x - 7, y - 23, 13, 15); g.fillStyle = '#c4483c'; g.fillRect(x - 13, y - 23, 8, 4); } else { g.fillStyle = '#c41d44'; g.fillRect(x - 15, y - 23 + (this.on ? 0 : -3), 11, 14); g.fillStyle = '#4a3d64'; g.fillRect(x - 17, y - 25 + (this.on ? 0 : -3), 11, 14); g.fillStyle = '#383048'; g.fillRect(x - 7, y - 23, 13, 15); } g.fillStyle = this.hunter ? '#e4b28e' : '#e6e0f0'; g.fillRect(x - 5, y - 33, 11, 10); g.fillStyle = this.hunter ? '#26303e' : '#ff2440'; g.fillRect(x + 3, y - 30, 2, 3); if (this.hunter) { g.fillStyle = '#3c4a5e'; g.fillRect(x - 10, y - 35, 21, 3); g.fillRect(x - 5, y - 41, 11, 7); } else { g.fillStyle = '#17131f'; g.fillRect(x - 6, y - 36, 13, 4); g.fillRect(x - 7, y - 34, 4, 8); } }
    if (this.msgT > 0) { g.textAlign = 'center'; g.font = '700 20px G'; g.fillStyle = INK; g.fillText(this.msg, 202, 72); g.fillStyle = this.msgC; g.fillText(this.msg, 200, 70); }
  }
}

/* ---------- 4. 스도쿠 ---------- */
class Sudoku {
  constructor(root, o) {
    const M = MINI.sudoku; this.N = o.level > 1 ? 6 : 4; this.bh = 2; this.bw = this.N / 2; this.r = o.rand; this.goal = Math.round((M.goal[o.level] * o.factor) / 10) * 10; this.time = M.time[o.level]; this.score = 0; this.sel = -1;
    const row = el('div', 'sdk', root); this.box = el('div', 'grid', row); this.box.style.setProperty('--n', this.N); const pad = el('div', 'num', row); for (let v = 1; v <= this.N; v++) { const b = el('button', '', pad, v); press(b, () => this.put(v)); } this.make();
  }
  shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  count(g, lim = 2) { // 답이 하나뿐인지 센다
    const N = this.N; let best = -1, opts = null; for (let i = 0; i < N * N; i++) if (!g[i]) { const c = []; for (let v = 1; v <= N; v++) if (this.fits(g, i, v)) c.push(v); if (!opts || c.length < opts.length) { best = i; opts = c; } } if (best < 0) return 1; let n = 0; for (const v of opts) { g[best] = v; n += this.count(g, lim - n); g[best] = 0; if (n >= lim) break; } return n;
  }
  fits(g, i, v) { const N = this.N, x = i % N, y = Math.floor(i / N); for (let k = 0; k < N; k++) if (g[y * N + k] === v || g[k * N + x] === v) return false; const bx = Math.floor(x / this.bw) * this.bw, by = Math.floor(y / this.bh) * this.bh; for (let a = 0; a < this.bh; a++) for (let b = 0; b < this.bw; b++) if (g[(by + a) * N + bx + b] === v) return false; return true; }
  make() {
    const N = this.N, bands = Array.from({ length: N / this.bh }, (_, i) => i), stacks = Array.from({ length: N / this.bw }, (_, i) => i), rows = this.shuffle(bands).flatMap((b) => this.shuffle([...Array(this.bh).keys()]).map((k) => b * this.bh + k)), cols = this.shuffle(stacks).flatMap((b) => this.shuffle([...Array(this.bw).keys()]).map((k) => b * this.bw + k)), d = this.shuffle([...Array(N).keys()].map((v) => v + 1));
    this.sol = rows.flatMap((y) => cols.map((x) => d[(y * this.bw + Math.floor(y / this.bh) + x) % N])); this.g = [...this.sol]; let left = N === 4 ? 8 : 16; for (const i of this.shuffle([...Array(N * N).keys()])) { if (!left) break; const v = this.g[i]; this.g[i] = 0; if (this.count([...this.g]) !== 1) this.g[i] = v; else left--; }
    this.box.innerHTML = ''; this.cells = this.g.map((v, i) => { const x = i % N, y = Math.floor(i / N), b = el('button', `${v ? 'fix' : ''} ${(x + 1) % this.bw === 0 && x < N - 1 ? 'br' : ''} ${(y + 1) % this.bh === 0 && y < N - 1 ? 'bb' : ''}`, this.box, v || ''); press(b, () => this.pick(i)); return b; }); this.pick(this.g.indexOf(0));
  }
  pick(i) { this.sel = i; const v = this.g[i], N = this.N; this.cells.forEach((c, k) => { c.classList.toggle('sel', k === i); c.classList.toggle('same', !!v && this.g[k] === v); c.classList.toggle('line', k !== i && (k % N === i % N || Math.floor(k / N) === Math.floor(i / N))); }); }
  put(v) {
    const i = this.sel; if (i < 0 || this.g[i] || this.over) return; const c = this.cells[i];
    if (this.sol[i] !== v) { this.score = Math.max(0, this.score - 5); c.classList.remove('bad'); void c.offsetWidth; c.classList.add('bad'); tone(160, 110, 0.18, 'square', 0.07); buzz(40); return; }
    this.g[i] = v; c.textContent = v; c.classList.add('ok'); this.score += 10; tone(hz(62 + v * 2), hz(62 + v * 2), 0.3, 'triangle', 0.1); buzz(8); const n = this.g.indexOf(0); if (n < 0) { this.score += 40; sfx.win(); this.make(); } else { let k = i; do k = (k + 1) % this.g.length; while (this.g[k]); this.pick(k); }
  }
  key(k, down) { if (!down) return; const m = /^(?:Digit|Numpad)(\d)$/.exec(k); if (m && +m[1] >= 1 && +m[1] <= this.N) return this.put(+m[1]); const N = this.N, d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -N, KeyW: -N, ArrowDown: N, KeyS: N }[k]; if (d) this.pick((this.sel + d + N * N) % (N * N)); }
  tick() {}
}

/* ---------- 5. 오목 ---------- */
const DIR = [[1, 0], [0, 1], [1, 1], [1, -1]];
export class Omok {
  constructor(root, o) {
    const M = MINI.omok; this.N = 11; this.o = o; this.two = o.two; this.r = o.rand; this.slip = M.slip[o.level]; this.goal = 0; this.time = 0; this.turnMax = M.turn; this.left = M.turn; this.score = 0; this.b = new Int8Array(121); this.turn = 1; this.last = -1; this.ghost = -1; this.wait = 0; this.n = 0;
    const row = el('div', 'omk', root); [this.c, this.g] = canvas(row, 'g-omok', 330, 330); const s = el('div', 'info', row); this.lab = el('p', '', s); this.ok = el('button', '', s, '여기에 두기'); press(this.ok, () => this.ghost >= 0 && this.play(this.ghost));
    // 유리하면 미리 놓인 돌로 시작하고, 불리하면 상대가 먼저 둔다
    if (!this.two) { const free = Math.max(0, Math.min(2, Math.floor((1.02 - o.factor) / 0.15))); if (free) { this.b[48] = 1; if (free > 1) this.b[72] = 1; } if (o.factor > 1.1) { this.turn = 2; this.wait = 0.6; } }
    this.c.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.over || (!this.two && this.turn === 2)) return; const q = this.c.getBoundingClientRect(), x = Math.round(((e.clientX - q.left) / q.width) * 11 - 0.5), y = Math.round(((e.clientY - q.top) / q.height) * 11 - 0.5); if (x < 0 || y < 0 || x > 10 || y > 10 || this.b[y * 11 + x]) return; const i = y * 11 + x; if (e.pointerType === 'mouse' || i === this.ghost) this.play(i); else { this.ghost = i; this.draw(); } }); this.draw();
  }
  line(i, c, [dx, dy]) { const x = i % 11, y = Math.floor(i / 11); let n = 1, open = 0; for (const s of [1, -1]) { let a = x + dx * s, b = y + dy * s; while (a >= 0 && b >= 0 && a < 11 && b < 11 && this.b[b * 11 + a] === c) { n++; a += dx * s; b += dy * s; } if (a >= 0 && b >= 0 && a < 11 && b < 11 && !this.b[b * 11 + a]) open++; } return [n, open]; }
  worth(i, c) { let s = 0, threat = 0; for (const d of DIR) { const [n, o] = this.line(i, c, d); if (n >= 5) return 1e6; if (n === 4) { s += o === 2 ? 5e4 : o ? 4e3 : 0; if (o) threat++; } else if (n === 3) { s += o === 2 ? 3e3 : o ? 250 : 0; if (o === 2) threat++; } else if (n === 2) s += o === 2 ? 130 : o ? 25 : 0; else s += o * 4; } return s + (threat > 1 ? 2e4 : 0); }
  best(c, slip = 0) { const l = []; for (let i = 0; i < 121; i++) if (!this.b[i]) { const x = i % 11, y = Math.floor(i / 11); l.push([this.worth(i, c) * 1.1 + this.worth(i, 3 - c) + 10 - Math.abs(x - 5) - Math.abs(y - 5) + this.r(), i]); } l.sort((a, b) => b[0] - a[0]); if (this.r() < slip && l[0][0] < 9e5) return l[1 + Math.floor(this.r() * Math.min(5, l.length - 1))][1]; return l[0][1]; }
  play(i) {
    if (this.b[i] || this.over) return; this.b[i] = this.turn; this.last = i; this.ghost = -1; this.n++; tone(this.turn === 1 ? 420 : 330, 180, 0.07, 'triangle', 0.16); buzz(12);
    if (DIR.some((d) => this.line(i, this.turn, d)[0] >= 5)) { this.over = true; this.won = this.turn === 1; this.winner = this.turn; } else if (!this.b.includes(0)) { this.over = true; this.won = false; this.winner = 0; }
    this.turn = 3 - this.turn; this.left = this.turnMax; this.wait = 0.45; this.draw();
  }
  key(k, down) { if (!down || this.over || (!this.two && this.turn === 2)) return; const d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -11, KeyW: -11, ArrowDown: 11, KeyS: 11 }[k]; if (d) { this.ghost = ((this.ghost < 0 ? 60 : this.ghost + d) + 121) % 121; this.draw(); } if ((k === 'Space' || k === 'Enter' || k === 'KeyE') && this.ghost >= 0) this.play(this.ghost); }
  tick(dt) {
    if (this.over) return; if (!this.two && this.turn === 2) { if ((this.wait -= dt) <= 0) this.play(this.best(2, this.slip)); return; }
    if ((this.left -= dt) <= 0) { this.turn = 3 - this.turn; this.left = this.turnMax; this.wait = 0.4; this.ghost = -1; sfx.hurt(); } this.label();
  }
  label() { const me = this.turn === 1, t = this.over ? '' : `${this.two ? (me ? '검은 돌 차례' : '흰 돌 차례') : me ? '내 차례' : '상대 차례'} · ${Math.ceil(this.left)}초`; if (t !== this._t) { this._t = t; this.lab.textContent = t; } this.ok.disabled = this.ghost < 0; }
  draw() {
    const g = this.g, S = 30; g.fillStyle = '#b98a55'; g.fillRect(0, 0, 330, 330); g.fillStyle = '#5b3d22'; for (let i = 0; i < 11; i++) { g.fillRect(15, 14.5 + i * S, 300, 1.4); g.fillRect(14.5 + i * S, 15, 1.4, 300); } g.fillRect(162, 162, 7, 7);
    const st = (i, c, a) => { const x = (i % 11) * S + 15, y = Math.floor(i / 11) * S + 15; g.globalAlpha = a; g.fillStyle = c === 1 ? '#1b1626' : '#f2ede2'; g.beginPath(); g.arc(x, y, 12.5, 0, 7); g.fill(); g.fillStyle = c === 1 ? '#6d5f92' : '#ffffff'; g.beginPath(); g.arc(x - 4, y - 4, 3, 0, 7); g.fill(); g.globalAlpha = 1; };
    this.b.forEach((c, i) => c && st(i, c, 1)); if (this.ghost >= 0) { st(this.ghost, this.turn, 0.6); const x = (this.ghost % 11) * S + 15, y = Math.floor(this.ghost / 11) * S + 15; g.strokeStyle = '#e0213f'; g.lineWidth = 2; g.strokeRect(x - 14, y - 14, 28, 28); } if (this.last >= 0) { g.fillStyle = '#e0213f'; g.fillRect((this.last % 11) * S + 12, Math.floor(this.last / 11) * S + 12, 6, 6); } this.label();
  }
}
export const GAMES = { rhythm: Rhythm, mash: Mash, block: Block, jump: Jump, sudoku: Sudoku, omok: Omok };
