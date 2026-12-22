// 배경음악. 음원 파일 없이 이 게임을 위해 새로 쓴 곡을 코드로 연주한다.
// 구성: 낮은 지속음 + 느린 화음 + 오르골 선율 + 바람 + 먼 종소리, 쫓길 때는 심장 박동과 떨리는 현이 더해진다.
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const BEAT = 60 / 63, SPAN = 8; // 화음 하나가 8박

// [베이스, 화음, 선율(박, 음)] — D 단조에 반음 관계 화음을 섞어 불안하게
const SONG = [
  [38, [50, 57, 65], [[0, 77], [1.5, 76], [2, 74], [5, 69], [6.5, 70]]],
  [34, [49, 58, 65], [[0, 73], [3, 77], [3.5, 73], [6, 70]]],
  [43, [50, 58, 67], [[0.5, 74], [2, 79], [4.5, 78], [5, 74], [7, 70]]],
  [45, [49, 58, 64], [[0, 73], [2.5, 76], [3, 70], [6, 69]]],
  [38, [53, 57, 62], [[1, 81], [2.5, 77], [4, 76], [4.5, 77], [7, 69]]],
  [39, [51, 58, 67], [[0, 75], [2, 70], [3.5, 74], [4, 75], [6.5, 67]]],
  [43, [50, 55, 64], [[0, 76], [1, 74], [4, 67], [5.5, 70]]],
  [45, [49, 55, 64], [[1, 69], [2, 70], [3, 73], [6, 76]]],
];

export class Music {
  constructor(ctx, out) {
    this.c = ctx; this.i = 0; this.next = ctx.currentTime + 0.15; this.side = 'vampire'; this.danger = 0; this.dawn = 0; this.pulse = this.next;
    const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.master = G(0, out); this.dry = G(0.8, this.master);
    // 돌로 된 묘당 같은 긴 울림을 직접 만든다
    const n = Math.floor(ctx.sampleRate * 3), ir = ctx.createBuffer(2, n, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let k = 0; k < n; k++) { const e = k / n, a = 0.55 - e * 0.42; lp += (Math.random() * 2 - 1 - lp) * a; d[k] = lp * (1 - e) ** 2.6; } }
    const rv = ctx.createConvolver(); rv.buffer = ir; rv.connect(G(0.55, this.master)); this.wet = G(1, rv);
    this.bus = { pad: G(0.85, this.dry), box: G(0.95, this.dry), low: G(0.36, this.dry), tense: G(0, this.dry), wind: G(0.5, this.dry) }; for (const [k, v] of [['pad', 0.5], ['box', 0.9], ['tense', 0.35]]) this.bus[k].connect(G(v, this.wet));
    this.drone(); this.wind(); this.strings();
  }
  lfo(f, depth, param) { const o = this.c.createOscillator(), g = this.c.createGain(); o.frequency.value = f; g.gain.value = depth; o.connect(g).connect(param); o.start(); }
  drone() {
    const f = this.c.createBiquadFilter(), g = this.c.createGain(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 2; g.gain.value = 0.13; f.connect(g).connect(this.bus.low); this.lfo(0.05, 110, f.frequency);
    for (const [m, d] of [[38, -5], [38, 6], [45, 3], [50, -4]]) { const o = this.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; const a = this.c.createGain(); a.gain.value = m === 38 ? 0.5 : 0.22; o.connect(a).connect(f); o.start(); }
  }
  wind() {
    const c = this.c, n = c.sampleRate * 5, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let p = 0; for (let k = 0; k < n; k++) { p = p * 0.97 + (Math.random() * 2 - 1) * 0.12; d[k] = p; } for (let k = 0; k < 4000; k++) d[k] = d[k] * (k / 4000) + d[n - 4000 + k] * (1 - k / 4000); // 이음매
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopEnd = (n - 4000) / c.sampleRate; f.type = 'bandpass'; f.frequency.value = 480; f.Q.value = 2.4; g.gain.value = 0.17; s.connect(f).connect(g).connect(this.bus.wind); this.lfo(0.071, 230, f.frequency); this.lfo(0.113, 0.1, g.gain); s.start();
  }
  strings() { // 쫓길 때 떨리는 높은 현. 반음으로 부딪힌다.
    const f = this.c.createBiquadFilter(), g = this.c.createGain(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.8; g.gain.value = 0.045; f.connect(g).connect(this.bus.tense); this.lfo(7.3, 0.03, g.gain);
    for (const m of [74, 75, 81]) { const o = this.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.connect(f); o.start(); this.lfo(5 + m * 0.01, 5, o.detune); }
  }
  tone(bus, type, m, t, a, d, v, cut) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = hz(m); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0003, t + a + d); if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f).connect(g); } else o.connect(g); g.connect(this.bus[bus]); o.start(t); o.stop(t + a + d + 0.05); return o; }
  pad(m, t, len, v) { const c = this.c, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(980, t + len * 0.5); f.frequency.linearRampToValueAtTime(380, t + len * 1.25); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + len * 0.35); g.gain.setValueAtTime(v, t + len * 0.8); g.gain.linearRampToValueAtTime(0, t + len * 1.3); f.connect(g).connect(this.bus.pad); for (const q of [-7, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = q; o.connect(f); o.start(t); o.stop(t + len * 1.32); } }
  box(m, t, v) { this.tone('box', 'sine', m, t, 0.004, 1.9, v); this.tone('box', 'sine', m + 24.1, t, 0.002, 0.45, v * 0.22); this.tone('box', 'triangle', m + 12, t, 0.003, 0.9, v * 0.16); }
  organ(m, t, d, v) { this.tone('box', 'triangle', m - 12, t, 0.12, d, v * 0.9); this.tone('box', 'sine', m, t, 0.15, d * 0.9, v * 0.35); }
  bell(t) { for (const [r, v, d] of [[1, 0.16, 6], [2.02, 0.09, 4], [2.74, 0.07, 3], [4.1, 0.04, 1.6]]) this.tone('box', 'sine', 50 + 12 * Math.log2(r), t, 0.004, d, v); }

  // 지금부터 until까지의 음을 예약한다
  schedule(until) {
    while (this.next < until) {
      const t = this.next, len = BEAT * SPAN, [bass, chord, tune] = SONG[this.i % 8], round = Math.floor(this.i / 8), hunter = this.side === 'hunter';
      for (const m of chord) this.pad(m, t, len, 0.05);
      this.tone('low', 'triangle', bass, t, 0.5, len * 0.95, 0.24, 500); this.tone('low', 'sawtooth', bass + 12, t, 0.8, len * 0.8, 0.05, 420);
      // 선율은 돌 때마다 음을 조금씩 빼고, 가끔 한 구절을 통째로 쉰다
      if (!(round % 2 === 1 && this.i % 4 === 2) && Math.random() > 0.08) for (const [b, m] of tune) { if (Math.random() < 0.16) continue; const at = t + b * BEAT + Math.random() * 0.025; if (hunter && round % 2 === 0) this.organ(m, at, 1.7, 0.12); else { this.box(m, at, 0.13); if (Math.random() < 0.18) this.box(m + 12, at + BEAT, 0.045); } }
      // 사냥꾼: 발걸음 같은 낮은 뜯는 소리
      if (hunter) for (let b = 0; b < SPAN; b += 2) { this.tone('low', 'sawtooth', bass + 12, t + b * BEAT, 0.005, 0.38, 0.13, 640); this.tone('low', 'sawtooth', chord[0] + (b % 4 ? 0 : 7), t + (b + 1.5) * BEAT, 0.005, 0.25, 0.06, 760); }
      if (this.i % 8 === 0) this.bell(t + 0.05); if (this.i % 8 === 5 && Math.random() < 0.6) this.bell(t + BEAT * 5);
      this.i++; this.next += len;
    }
    while (this.pulse < until - 0.6) { // 심장 박동. 'tense' 음량이 0이면 들리지 않는다.
      const k = Math.max(this.danger, this.dawn * 0.7), t = Math.max(this.pulse, this.c.currentTime + 0.02); if (k > 0.05) for (const [o, v] of [[0, 1], [0.2, 0.7]]) { const q = this.tone('tense', 'sine', 40, t + o, 0.008, 0.24, 0.75 * v); q.frequency.setValueAtTime(130, t + o); q.frequency.exponentialRampToValueAtTime(52, t + o + 0.12); }
      this.pulse = t + BEAT * (1 - 0.3 * k);
    }
  }
  set(volume, danger, dawn, side) {
    const t = this.c.currentTime; this.danger = danger; this.dawn = dawn; this.side = side;
    if (Math.abs(volume - (this.vol ?? -1)) > 0.004) { this.vol = volume; this.master.gain.setTargetAtTime(volume * 2.3, t, 0.35); }
    const k = Math.round(Math.max(danger, dawn * 0.6) * 20) / 20; if (k !== this.k) { this.k = k; this.bus.tense.gain.setTargetAtTime(k * 0.42, t, danger ? 0.5 : 1.8); this.bus.box.gain.setTargetAtTime(0.95 - k * 0.35, t, 0.8); }
  }
}
