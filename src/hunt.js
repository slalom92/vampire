import * as THREE from 'three';
import { HUNT, THRALL, VAMP, MATES, DUEL, VS } from './config.js';
import { makeHero, makeThrall, makeLord, makeMate, makeTrap, makeTomb, makeBat, makeCitizen } from './actors.js';
import { opt, saveOpt } from './input.js';
import { sfx, buzz } from './audio.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a)), yawOf = (dx, dz) => Math.atan2(-dx, -dz);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const COLOR = { fire: '#ff8a2a', holy: '#ffe9a8', silver: '#cfe0ff', wind: '#9fe08a' };
const iga = (s) => s + ((s.charCodeAt(s.length - 1) - 0xac00) % 28 ? '이' : '가'); // 받침에 맞는 조사
const NAMES = ['엘리아', '바르톨', '미나', '로한', '세라', '가브리엘', '이졸데', '톰', '클라라', '빅터', '한나', '오스카', '리브', '마르코', '아델', '유진'];

/* 저장되는 사냥꾼 기록: 레벨, 살아 있는 동료, 전사자 */
export const hero = () => { if (!opt.hunter?.v) opt.hunter = { v: 1, xp: 0, level: 1, weapon: 'stake', mates: [], fallen: [], picks: 0, ...opt.hunter }; return opt.hunter; };
const need = (lv) => HUNT.xpPerLv * lv;

export class Hunt {
  constructor(game, R) {
    this.g = game; this.h = game.vs ? game.vs.profile : hero(); this.kills = 0; this.lords = 0; this.lost = []; this.reveal = 0; this.traps = []; this.tracers = [];
    this.items = { ...HUNT.items }; this.gun = this.h.weapon === 'gun'; this.clip = HUNT.gun.clip; this.reloadT = 0; this.lampOn = true; this.lit = true; this.healT = 0; this.traceT = 0; this.trace = null; this.gained = 0; this.pickT = 1.2;
    const p = game.p; p.pos.copy(game.world.hunterSpawn); p.yaw = game.camYaw = Math.PI; game.camPitch = -0.14; p.hp = this.maxHp;
    game.level.remove(p.body.g); p.body = makeHero(this.h.weapon); game.level.add(p.body.g);
    this.tracerGeo = new THREE.BoxGeometry(1, 1, 1); if (game.vs) return; // 대전에서는 상대와 부하를 versus.js가 배치한다
    // 배치: 시작 지점에서 떨어진 교차로
    const spots = []; const S = game.world.hunterSpawn; for (const [x, z] of game.world.nodes) if (Math.hypot(x - S.x, z - S.z) > 22) spots.push([x, z]); const base = [...spots];
    const take = (f = () => true) => { if (spots.length < 2) spots.push(...base); const c = spots.filter(([x, z]) => f(x, z)), s = c[Math.floor(R() * c.length)] || spots[0]; if (spots.length > 1) spots.splice(spots.indexOf(s), 1); return s; };
    const st = game.st; for (let i = 0; i < st.thralls; i++) { const [x, z] = i ? take() : take((x, z) => Math.hypot(x - S.x, z - S.z) < 45); this.foe('thrall', makeThrall(R), x, z, R, THRALL.hp * st.foeHp); }
    for (let i = 0; i < st.lords; i++) { const [x, z] = take((a, b) => Math.hypot(a - S.x, b - S.z) > 60), v = this.foe('vampire', makeLord(), x, z, R, st.lordHp); v.bat = makeBat(); v.bat.g.visible = false; game.level.add(v.bat.g); v.batCd = 3; v.fled = false; if (!i) this.vamp = v; }
    for (let i = 0; i < st.folk; i++) { const [x, z] = take(); game.addNpc('citizen', makeCitizen(R), x, z, R).mark.visible = false; }
    this.h.mates.forEach((m, i) => this.join(m, i));
    this.tracerGeo = new THREE.BoxGeometry(1, 1, 1);
  }
  get pending() { return this.h.picks; } // 아직 고르지 않은 동료 수. 저장되므로 쓰러져도 다음 밤에 고를 수 있다.
  set pending(v) { this.h.picks = v; saveOpt(); }
  get maxHp() { return this.g.vs ? VS.hunterHp : HUNT.hp + (this.h.level - 1) * HUNT.hpPerLv; }
  get mates() { return this.g.npcs.filter((n) => n.kind === 'mate' && !n.dead); }
  get foes() { return this.g.npcs.filter((n) => (n.kind === 'thrall' || n.kind === 'vampire') && !n.dead); }
  foe(kind, m, x, z, R, hp) { const n = this.g.addNpc(kind, m, x, z, R); n.hp = n.max = hp; n.cfg = kind === 'vampire' ? VAMP : THRALL; n.tg = null; n.preyCd = 6 + R() * 14; n.look = R() * 0.3; n.bar.material.color.set(kind === 'vampire' ? 0xff2d5a : 0xff7a3c); return n; }
  join(rec, i) {
    const g = this.g, p = g.p, a = (i + 1) * 1.9, n = g.addNpc('mate', makeMate(rec.attr), p.pos.x + Math.cos(a) * 1.3, p.pos.z + Math.abs(Math.sin(a)) * 1.1, Math.random);
    n.rec = rec; n.cfg = MATES[rec.attr]; n.hp = n.max = n.cfg.hp + this.h.level * 4; n.slot = i; n.cd = 1; n.yaw = p.yaw; n.pos.y = p.pos.y; n.bar.material.color.set(COLOR[rec.attr]); n.far = 0; g.snap(n); return n;
  }

  /* ---------- 빛 ---------- */
  lamps() { // 움직이는 불빛: 등불과 불 속성 동료
    const p = this.g.p, r = []; if (this.lampOn && p.blood > 0) r.push([p.pos.x - Math.cos(p.yaw) * 0.45, p.pos.y + 1.1, p.pos.z + Math.sin(p.yaw) * 0.45, 1]);
    for (const m of this.mates) if (m.rec.attr === 'fire' && r.length < 3) r.push([m.pos.x, m.pos.y + 1.6, m.pos.z, 0.95]); return r;
  }
  bright(pos) { return this.g.inLight(pos) || this.lamps().some((l) => Math.hypot(l[0] - pos.x, l[2] - pos.z) < HUNT.lantern.radius && Math.abs(l[1] - pos.y) < 5); }
  power() { return (this.lit ? 1 : HUNT.dark.deal) * (1 + (this.h.level - 1) * HUNT.dmgPerLv); }

  /* ---------- 매 프레임 ---------- */
  update(dt) {
    const g = this.g, p = g.p, i = g.input;
    if (i.take('bat')) { if (p.blood <= 1 && !this.lampOn) g.say('등불 기름이 없습니다. 가로등 옆에서 채워집니다.', 2.2); else { this.lampOn = !this.lampOn; sfx.grab(); } }
    const atLamp = g.world.lamps.some((L) => Math.hypot(L.x - p.pos.x, L.z - p.pos.z) < 4.2);
    if (atLamp) p.blood = Math.min(100, p.blood + HUNT.lantern.refill * dt); else if (this.lampOn) { p.blood -= (100 / HUNT.lantern.time) * dt; if (p.blood <= 0) { p.blood = 0; this.lampOn = false; g.say('등불이 꺼졌습니다! 가로등 옆에서 기름을 채우세요.', 3, true); } }
    const was = this.lit; this.lit = this.bright(p.pos); if (was && !this.lit) g.tip('dark', '어둠 속에서는 공격력이 크게 떨어지고 더 아픕니다. 등불을 켜거나 가로등 아래에서 싸우세요.', 4.5);
    if (i.take('feed')) this.place('garlic'); if (i.take('cross')) this.place('cross');
    if (this.reloadT > 0 && (this.reloadT -= dt) <= 0) { this.clip = HUNT.gun.clip; sfx.jump(); }
    if (this.reveal > 0) this.reveal -= dt;
    // 신성 동료의 회복
    if ((this.healT -= dt) <= 0) { this.healT = 0.5; for (const m of this.mates) if (m.rec.attr === 'holy') { const a = m.cfg.heal * 0.5; if (flat(m.pos, p.pos) < 9 && p.hp > 0) p.hp = Math.min(this.maxHp, p.hp + a); for (const o of this.mates) if (flat(o.pos, m.pos) < 9) o.hp = Math.min(o.max, o.hp + a); } }
    this.runTraps(dt); this.runTracers(dt); this.track(dt);
    if (this.pending && (this.pickT -= dt) <= 0) this.askMate();
  }
  // 가장 가까운 적의 흔적. 5초마다 갱신되어 조금 낡은 정보다.
  track(dt) {
    if ((this.traceT -= dt) > 0) return; this.traceT = 5; const p = this.g.p.pos, f = this.foes.sort((a, b) => flat(a.pos, p) - flat(b.pos, p))[0];
    this.trace = f ? { x: f.pos.x, z: f.pos.z, lord: f.kind === 'vampire' } : null;
  }

  /* ---------- 공격 ---------- */
  attack() { this.gun ? this.shoot() : this.stab(); }
  stab() {
    const g = this.g, p = g.p; if (g.vs) g.vs.atk++; const S = HUNT.stake; p.atkCd = S.cooldown; p.atkT = 0; p.side *= -1; sfx.slash();
    const list = this.foes.filter((n) => n.pos.distanceTo(p.pos) < 5 && n.state !== 'bat').sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
    p.yaw = list[0] ? yawOf(list[0].pos.x - p.pos.x, list[0].pos.z - p.pos.z) : p.moving ? p.yaw : g.camYaw; g.vs?.lunge(list[0]);
    g.slash.visible = true; g.slash.position.set(p.pos.x, p.pos.y + 1.1, p.pos.z); g.slash.rotation.set(-Math.PI / 2 + 0.22, p.yaw, 0.3 * p.side); g.slash.material.uniforms.side.value = p.side; g.slash.material.uniforms.k.value = 0;
    let hit = 0; for (const n of list) {
      const dx = n.pos.x - p.pos.x, dz = n.pos.z - p.pos.z; if (Math.hypot(dx, dz) > S.range + (n.remote ? VS.reach : 0) || Math.abs(ang(yawOf(dx, dz) - p.yaw)) > 0.95 || hit++ > 1) continue;
      if (g.mini) { this.duel(n, ['walk', 'prey', 'stun', 'stagger', 'fear'].includes(n.state)); return; }
      if (n.state === 'windup' && n.timer > n.cfg.windup * 0.3) { // 받아치기
        n.state = 'stagger'; n.timer = 0; p.inv = Math.max(p.inv, 0.35); sfx.alert(); g.tip('parry', '받아치기 성공! 비틀거리는 적을 찌르면 3배 피해로 처형합니다.', 4); g.fx.burst(n.pos.x, n.pos.y + 1.4, n.pos.z, '#fff0b0', 10, 5, 0.1, 3); this.hurtFoe(n, S.damage * 0.5 * this.power(), p.pos, 4);
      } else if (n.state === 'stagger') { this.hurtFoe(n, S.damage * (n.cfg.crit || S.crit) * this.power(), p.pos, 9); n.state = n.dead ? 'dead' : 'chase'; g.stop = 0.12; g.fx.burst(n.pos.x, n.pos.y + 1.2, n.pos.z, '#ffe08a', 16, 6, 0.12, 3); }
      else this.hurtFoe(n, S.damage * this.power(), p.pos, 7);
    }
  }
  shoot() {
    const g = this.g, p = g.p, G = HUNT.gun; if (this.reloadT > 0) return;
    p.atkCd = G.cooldown; p.atkT = 0; p.yaw = g.camYaw; this.clip--; if (this.clip <= 0) { this.reloadT = G.reload; }
    const o = g.cam.position, f = new THREE.Vector3(0, 0, -1).applyQuaternion(g.cam.quaternion), muzzle = new THREE.Vector3(p.pos.x - Math.sin(p.yaw) * 0.7 + Math.cos(p.yaw) * 0.38, p.pos.y + 1.4, p.pos.z - Math.cos(p.yaw) * 0.7 - Math.sin(p.yaw) * 0.38);
    let best = null, ba = (G.assist * Math.PI) / 180, bp = null;
    for (const n of this.foes) { const c = new THREE.Vector3(n.pos.x, n.pos.y + (n.state === 'bat' ? 0.4 : 1.15), n.pos.z), d = c.distanceTo(muzzle); if (d > G.range) continue; const a = f.angleTo(c.clone().sub(o)), k = d < 3 ? 0.45 : 0; if (a - k < ba && g.col.clear(muzzle, c)) { ba = a - k; best = n; bp = c; } }
    if (!bp) { const t = g.col.ray(o.x, o.y, o.z, f.x, f.y, f.z, G.range + 6); bp = o.clone().addScaledVector(f, t); g.fx.burst(bp.x, bp.y, bp.z, '#b8b4c4', 4, 2, 0.08); }
    this.tracer(muzzle, bp, '#e6f0ff'); if (g.vs) { g.vs.atk++; g.vs.shot(muzzle, bp); } sfx.shot(); buzz(25); g.shake = Math.max(g.shake, 0.14); g.camPitch = Math.min(0.75, g.camPitch + 0.012); this.flash = 0.07; g.fx.burst(muzzle.x, muzzle.y, muzzle.z, '#ffd890', 4, 3, 0.07, 3);
    if (best) { this.hurtFoe(best, G.damage * this.power() * (best.state === 'stagger' ? 1.6 : 1), p.pos, 5, true); }
    if (this.clip <= 0) g.tip('reload', '은탄환을 다 썼습니다. 재장전하는 동안 거리를 벌리세요.', 3);
  }
  tracer(a, b, c) { const m = new THREE.Mesh(this.tracerGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.copy(a).lerp(b, 0.5); m.scale.set(0.035, 0.035, a.distanceTo(b)); m.lookAt(b); this.g.level.add(m); this.tracers.push({ m, t: 0.12 }); }
  runTracers(dt) { this.flash = Math.max(0, (this.flash || 0) - dt); this.tracers = this.tracers.filter((q) => { q.t -= dt; q.m.material.opacity = Math.max(0, q.t / 0.12); if (q.t > 0) return true; this.g.level.remove(q.m); q.m.material.dispose(); return false; }); }

  /* 미니게임 대결: 준비를 잘할수록 목표 점수가 낮아진다 */
  duel(n, first) {
    const g = this.g, p = g.p; if (g.mode !== 'play' || n.dead) return; const has = (a) => this.mates.some((m) => m.rec.attr === a), lord = n.kind === 'vampire', notes = []; let f = 1, t = 1;
    if (!this.lit) { f *= DUEL.dark; notes.push(['어둠 속: 목표 +25%', false]); } if (first) { f *= DUEL.first; notes.push(['기습: 목표 −15%', true]); }
    const w = Math.min(3, Math.round(n.weak || 0)); if (w) { f *= 1 - DUEL.weak * w; notes.push([`약화 ${w}단계: 목표 −${w * 12}%`, true]); } const lv = Math.min(0.2, (this.h.level - 1) * DUEL.level); if (lv) { f *= 1 - lv; notes.push([`레벨 ${this.h.level}: 목표 −${Math.round(lv * 100)}%`, true]); }
    if (has('silver')) { f *= DUEL.silver; notes.push(['은 동료: 목표 −10%', true]); } if (has('wind')) { t = DUEL.wind; notes.push(['바람 동료: 시간 +15%', true]); } if (has('holy')) notes.push(['신성 동료: 지면 피해 절반', true]);
    g.mode = 'duel'; g.ui.duel({ side: 'hunter', me: '사냥꾼', foe: lord ? '뱀파이어' : '부하', level: Math.min(3, g.si + (lord ? 1 : 0)), factor: f, timeMul: t, notes, winText: lord && !n.fled ? '뱀파이어가 크게 다쳤습니다. 달아나면 한 번 더 이겨야 합니다.' : '적을 쓰러뜨렸습니다.', loseText: '상처를 입었습니다. 적이 비틀거리는 사이 거리를 벌리세요.' }, (won) => {
      g.mode = 'play'; n.weak = 0; if (won) { p.inv = 1; if (lord && !n.fled) { n.hp = n.max * 0.3; n.state = 'chase'; n.timer = 0; } else { n.hp = 0; this.slay(n); } } else { g.hurt(DUEL.loss * (lord ? 1.3 : 1) * (has('holy') ? DUEL.holy : 1), n, lord ? '뱀파이어와의 대결에서 졌습니다.' : '부하와의 대결에서 졌습니다.'); p.inv = DUEL.safe; n.hp = n.max; n.state = 'stun'; n.timer = 0; }
    });
  }
  hurtFoe(n, v, from, push = 5, shot = false) {
    if (n.dead) return; if (n.remote) { this.g.vs.hit(n, v * (shot ? VS.gun : VS.stake), shot); return; }
    if (this.g.mini) { // 원거리 공격, 함정, 동료의 공격은 적을 약화시키기만 하고 승부는 대결로 가린다
      n.weak = Math.min(3, (n.weak || 0) + (from === this.g.p.pos ? 1 : shot || push < 5 ? 0.34 : 2)); v = 0; n.hp = n.max * (1 - Math.round(n.weak) * 0.18); if (from === this.g.p.pos) this.g.tip('weak', '적이 약해졌습니다! 최대 3단계까지 대결 목표 점수가 낮아집니다.', 3.5);
    } const g = this.g, l = flat(n.pos, from) || 1; n.hp -= v; n.hitT = 0.16; const k = n.kind === 'vampire' ? 0.55 : 1; n.kx = ((n.pos.x - from.x) / l) * push * k; n.kz = ((n.pos.z - from.z) / l) * push * k;
    sfx.hit(); g.fx.burst(n.pos.x, n.pos.y + 1.1, n.pos.z, n.kind === 'vampire' ? '#c3183a' : '#6f1a34', 8, 4); if (from === g.p.pos) { g.stop = Math.max(g.stop, 0.045); g.shake = Math.max(g.shake, 0.14); buzz(18); }
    if (n.state === 'bat' && shot) { this.unbat(n); n.state = 'stagger'; n.timer = 0; g.say('박쥐를 격추했습니다!', 1.6); }
    if (n.state === 'walk' || n.state === 'prey') this.wake(n, g.p); if (n.hp <= 0) this.slay(n); else if (g.vs) g.vs.ally(false);
  }
  slay(n) {
    const g = this.g; if (n.bat) this.unbat(n); n.dead = true; n.state = 'dead'; n.timer = 1.4; n.mark.visible = n.bar.visible = false; g.fx.burst(n.pos.x, n.pos.y + 1, n.pos.z, '#4a4458', 26, 4, 0.2); g.fx.burst(n.pos.x, n.pos.y + 1, n.pos.z, '#ff7a3c', 12, 5, 0.1, 2.5); this.traceT = 0;
    if (g.vs) { this.kills++; g.vs.ally(true); g.say('부하를 처치했습니다. 진짜 목표는 뱀파이어입니다.', 2); return; }
    if (n.kind === 'vampire') this.lords++; else this.kills++;
    this.addXp(HUNT.xp[n.kind]); if (n.kind === 'vampire') g.say(this.lords < g.st.lords ? `뱀파이어를 처치했습니다! ${g.st.lords - this.lords}명 남았습니다.` : '뱀파이어를 처치했습니다!', 3); else if (this.kills < g.st.goal) g.say(`부하를 처치했습니다. ${this.g.st.goal - this.kills}명 남았습니다.`);
    if (this.lords >= this.g.st.lords || this.kills >= this.g.st.goal) this.won = true;
  }
  addXp(v) { const h = this.h; h.xp += v; this.gained += v; let up = 0; while (h.xp >= need(h.level)) { h.xp -= need(h.level); h.level++; up++; } if (up) { this.pending += up; this.pickT = 0.9; this.g.p.hp = this.maxHp; sfx.win(); } saveOpt(); }
  // 레벨업: 동료를 고르는 동안 게임이 멈춘다
  askMate() {
    if (this.h.mates.length >= HUNT.maxMates) { this.pending = 0; for (const m of this.mates) m.hp = m.max = m.cfg.hp + this.h.level * 4; this.g.say(`레벨 ${this.h.level}! 동료가 모두 회복되었습니다.`, 3); return; }
    if (this.g.mode !== 'play' && this.g.mode !== 'over') return; this.back = this.g.mode; this.g.mode = 'pick'; this.g.ui.pick(this.h);
  }
  choose(attr) {
    const used = [...this.h.mates, ...this.h.fallen].map((m) => m.name), free = NAMES.filter((x) => !used.includes(x)), pool = free.length ? free : NAMES, rec = { attr, name: pool[Math.floor(Math.random() * pool.length)] };
    this.h.mates.push(rec); saveOpt(); this.pending--; this.pickT = 0.5; this.g.mode = this.back; if (this.back === 'play') { const n = this.join(rec, this.h.mates.length - 1); this.g.fx.burst(n.pos.x, n.pos.y + 1, n.pos.z, COLOR[attr], 20, 4, 0.12, 2.5); this.g.say(`${MATES[attr].name}의 동료 ${iga(rec.name)} 합류했습니다. 쓰러지면 돌아오지 않습니다.`, 4); }
  }

  /* ---------- 은닉 아이템 ---------- */
  place(kind) {
    const g = this.g, p = g.p; if (!this.items[kind]) { g.say(kind === 'garlic' ? '마늘이 없습니다.' : '십자가가 없습니다.', 1.6); return; } if (!p.ground) return;
    this.items[kind]--; const m = makeTrap(kind); let x = p.pos.x - Math.sin(p.yaw) * 1.1, z = p.pos.z - Math.cos(p.yaw) * 1.1; if (g.col.hit(x, p.pos.y + 0.05, z, 0.3, 0.4)) { x = p.pos.x; z = p.pos.z; } m.position.set(x, p.pos.y, z); g.level.add(m); this.traps.push({ kind, m, t: 0 }); sfx.grab();
    g.tip('trap', '은닉 아이템을 숨겼습니다. 발동하면 적과 나의 위치가 서로에게 드러납니다.', 4.5);
  }
  runTraps(dt) {
    const g = this.g; this.traps = this.traps.filter((t) => {
      t.t += dt; if (t.t < 0.7) return true; const P = t.m.position, near = this.foes.some((n) => n.state !== 'bat' && flat(n.pos, P) < (t.kind === 'garlic' ? 2.3 : 3) && Math.abs(n.pos.y - P.y) < 2); if (!near) return true;
      const gl = t.kind === 'garlic', rad = gl ? 4.8 : 6.5; g.level.remove(t.m); g.fx.burst(P.x, P.y + 0.5, P.z, gl ? '#dbe8b0' : '#e8f2ff', 46, 7, 0.2, gl ? 1.4 : 3); sfx.bell(1); if (!gl) this.burstAt = { x: P.x, y: P.y + 1.4, z: P.z, t: 0.8 };
      this.reveal = HUNT.reveal; for (const n of this.foes) { const d = flat(n.pos, P); if (d < rad) { if (n.remote) { g.vs.trap(t.kind, P); continue; } if (n.bat) this.unbat(n); this.hurtFoe(n, gl ? 16 : 48, P, gl ? 5 : 10); if (!n.dead) { n.state = gl ? 'stun' : 'fear'; n.timer = 0; n.fear = P.clone(); } } else if (n.state === 'walk' || n.state === 'prey') this.wake(n, g.p, true); }
      g.say(gl ? '마늘 발동! 적이 비틀거립니다. 서로의 위치가 드러났습니다.' : '십자가 발동! 적이 달아납니다. 서로의 위치가 드러났습니다.', 3.2, true); return false;
    });
    if (this.burstAt && (this.burstAt.t -= dt) <= 0) this.burstAt = null;
  }

  /* ---------- 적 ---------- */
  wake(n, tg, quiet) { n.state = 'chase'; n.timer = 0; n.tg = tg; n.last = tg.pos.clone(); n.nav = false; if (!quiet) { sfx.alert(); this.g.tip('foe', this.gun ? '부하가 달려듭니다! 가까이 오기 전에 쏘아 약하게 만드세요.' : this.g.mini ? '부하가 달려듭니다! 먼저 찌르거나 함정으로 약하게 만드세요.' : '부하가 달려듭니다! 표시가 붉어질 때 찌르면 받아칠 수 있습니다.', 4.5); } }
  see(n, t, dist, fov) { const dx = t.pos.x - n.pos.x, dz = t.pos.z - n.pos.z; if (Math.hypot(dx, dz) > dist || Math.abs(ang(yawOf(dx, dz) - n.yaw)) > fov) return false; return this.g.col.clear(this.g.eye(n), this.g.eye(t, 1.3)); }
  pickTarget(n, fov) {
    const p = this.g.p; let b = null, bd = 99; for (const t of [p, ...this.mates]) { const d = flat(t.pos, n.pos) + (t === p ? 0 : 1.5), r = t === p ? (this.lit ? 21 : 12) : 14; if (d < bd && this.see(n, t, n.state === 'chase' ? r * 1.4 : r, fov)) { bd = d; b = t; } } return b;
  }
  toward(n, pos, sp, dt, saw) { const g = this.g; if ((saw || flat(pos, n.pos) < 11) && g.sameLv(n.pos, pos)) { n.nav = false; return g.go(n, pos.x, pos.z, sp, dt); } if (!n.nav) { n.nav = true; g.snap(n); } g.roam(n, sp, dt, pos); return false; }
  strike(n, t) {
    const g = this.g, p = g.p, c = n.cfg; if (t.dead || flat(t.pos, n.pos) > c.range + 0.15 || Math.abs(t.pos.y - n.pos.y) > 1.6 || Math.abs(ang(yawOf(t.pos.x - n.pos.x, t.pos.z - n.pos.z) - n.yaw)) > 1) return;
    if (t === p && g.mini) { if (p.inv <= 0) this.duel(n, false); return; }
    if (t === p) { if (p.inv > 0) return; g.hurt(c.damage * g.st.foeDamage * (this.lit ? 1 : HUNT.dark.taken), n, n.kind === 'vampire' ? '뱀파이어에게 피를 모두 빼앗겼습니다.' : '부하의 발톱에 쓰러졌습니다.'); if (n.kind === 'vampire') n.hp = Math.min(n.max, n.hp + 10); } else this.hurtMate(t, c.damage * g.st.foeDamage, n);
  }
  unbat(n) { if (n.bat && n.bat.g.visible) { n.bat.g.visible = false; n.vy = 0; sfx.bat(); this.g.fx.burst(n.pos.x, n.pos.y + 0.8, n.pos.z, '#2a2238', 16, 4, 0.2); } n.batCd = VAMP.batEvery; }
  // 박쥐로 날아 거리를 좁히거나 달아난다. 이동 전체를 직접 처리하므로 true를 돌려준다.
  batMove(n, dt) {
    const g = this.g, t = n.flee ? n.flee : n.tg.pos, dx = t.x - n.pos.x, dz = t.z - n.pos.z, d = Math.hypot(dx, dz) || 1, gr = g.world.h(n.pos.x, n.pos.z) ?? n.pos.y, hy = gr + (n.flee ? 12 : Math.min(9, 1 + d * 0.55)); n.timer += dt; n.hitT -= dt; n.vy = 0;
    n.yaw = yawOf(dx, dz); g.slide(n, (dx / d) * VAMP.batSpeed * dt, clamp(hy - n.pos.y, -9 * dt, 9 * dt), (dz / d) * VAMP.batSpeed * dt, false) && g.slide(n, 0, 9 * dt, 0, false);
    const b = n.bat, w = Math.sin(g.time * 20) * 0.75; b.g.visible = true; n.m.g.visible = false; b.g.position.copy(n.pos); b.g.position.y += 0.4; b.g.rotation.set(0, n.yaw, 0, 'YXZ'); b.l.a.rotation.z = -w; b.r.a.rotation.z = w; b.l.b.rotation.z = -w * 0.7; b.r.b.rotation.z = w * 0.7;
    if (d < (n.flee ? 3 : 2.2) || n.timer > (n.flee ? 7 : 3)) { this.unbat(n); n.m.g.visible = true; if (n.flee) { n.flee = null; n.state = 'walk'; g.snap(n); } else { n.state = 'chase'; } n.timer = 0; }
  }
  foeAI(n, dt) {
    const g = this.g, p = g.p, c = n.cfg, hot = this.reveal > 0; n.arm = undefined; n.preyCd -= dt; n.batCd -= dt;
    const d0 = flat(p.pos, n.pos); n.mark.visible = hot || !['walk', 'prey'].includes(n.state) || (d0 < 20 && this.see(p, n, 20, 4)); n.mark.material.color.set(n.state === 'windup' ? 0xff2038 : n.state === 'stagger' || n.state === 'stun' ? 0x9fe8ff : n.kind === 'vampire' ? 0xff3a8c : 0xffa03f); n.mark.scale.setScalar((n.state === 'windup' ? 0.5 : 0.32) * clamp(d0 / 16, 1, 2.4));
    if (n.kind === 'vampire' && n.m.cape) { n.m.cape.rotation.x = n.moving ? 0.6 : 0.12; n.m.cape.low.rotation.x = Math.sin(g.time * 9) * 0.12 + 0.1; }
    if (n.kind === 'vampire' && !n.fled && n.hp < n.max * 0.35 && !(g.mini && n.weak) && !['stagger', 'stun'].includes(n.state)) { n.fled = true; const f = g.world.nodes.map(([x, z]) => ({ x, z })).filter((q) => Math.hypot(q.x - p.pos.x, q.z - p.pos.z) > 40); n.flee = f[Math.floor(Math.random() * f.length)]; n.state = 'bat'; n.timer = 0; sfx.bat(); g.say('뱀파이어가 상처를 입고 달아났습니다! 흔적을 쫓으세요.', 3.5); return; }
    if ((n.look -= dt) <= 0) { n.look = 0.25; const t = this.pickTarget(n, n.state === 'chase' ? 3.2 : 1.05); n.saw = !!t; if (t) { if (n.state === 'walk' || n.state === 'prey') this.wake(n, t); n.tg = t; n.last = t.pos.clone(); } }
    if (hot && n.state === 'chase' && !n.saw) { n.last = p.pos.clone(); n.tg = p; n.timer = 0; }
    if (n.tg?.dead) { n.tg = p; n.saw = false; }
    switch (n.state) {
      case 'walk': {
        if (n.preyCd <= 0 && !g.vs) { const q = g.npcs.find((x) => x.kind === 'citizen' && !x.dead && flat(x.pos, n.pos) < 15); n.preyCd = 5; if (q) { n.prey = q; n.state = 'prey'; n.timer = 0; } }
        g.roam(n, c.walk, dt); return;
      }
      case 'prey': { // 시민 습격: 비명이 위치를 알려 준다
        const q = n.prey; if (q.dead || n.timer > 9) { n.state = 'walk'; n.preyCd = 14; g.snap(n); return; }
        if (q.state === 'walk' && flat(q.pos, n.pos) < 6) { q.state = 'flee'; q.timer = 0; q.from = n; g.snap(q); sfx.scream(); this.trace = { x: q.pos.x, z: q.pos.z, scream: true }; this.traceT = 6; g.say('비명이 들렸습니다! 표시를 따라가세요.', 2.6); }
        if (flat(q.pos, n.pos) < 1.3) { q.dead = true; q.state = 'dead'; q.timer = 0; q.mark.visible = false; n.hp = Math.min(n.max, n.hp + 20); n.state = 'walk'; n.preyCd = 24; g.snap(n); g.fx.burst(q.pos.x, q.pos.y + 1, q.pos.z, '#c3183a', 12, 4); } else this.toward(n, q.pos, c.chase, dt, false); return;
      }
      case 'chase': {
        if (n.saw) n.timer = 0; if (n.timer > c.lose) { n.state = 'walk'; n.nav = false; g.snap(n); return; }
        const t = n.tg, d = flat(t.pos, n.pos); if (g.mini && t === p && n.saw && d < c.range && Math.abs(t.pos.y - n.pos.y) < 1.6) { if (p.inv <= 0) this.duel(n, false); return; }
        if (n.saw && d < c.range - 0.4 && Math.abs(t.pos.y - n.pos.y) < 1.6) { n.state = 'windup'; n.timer = 0; return; }
        if (n.kind === 'vampire' && n.batCd <= 0 && n.saw && d > 7) { n.state = 'bat'; n.timer = 0; sfx.bat(); g.fx.burst(n.pos.x, n.pos.y + 1, n.pos.z, '#2a2238', 16, 4, 0.2); return; }
        this.toward(n, n.saw ? t.pos : n.last, c.chase * g.st.foeSpeed * (this.bright(n.pos) ? 0.88 : 1), dt, n.saw); return;
      }
      case 'windup': { const t = n.tg; n.arm = 2.6; n.yaw += clamp(ang(yawOf(t.pos.x - n.pos.x, t.pos.z - n.pos.z) - n.yaw), -3 * dt, 3 * dt); if (n.timer > c.windup) { n.state = 'recover'; n.timer = 0; sfx.slash(); n.kx = -Math.sin(n.yaw) * 6; n.kz = -Math.cos(n.yaw) * 6; this.strike(n, t); } return; }
      case 'stagger': n.arm = 0.2; n.m.b.rotation.x = 0.3; if (n.timer > 1.7) { n.state = 'chase'; n.timer = 0; n.m.b.rotation.x = 0; } return;
      case 'stun': n.m.b.rotation.x = 0.25 + Math.sin(g.time * 8) * 0.1; if (n.timer > 3.6) { n.state = 'chase'; n.timer = 0; n.m.b.rotation.x = 0; } return;
      case 'fear': { const f = n.fear, l = flat(n.pos, f) || 1; g.go(n, n.pos.x + ((n.pos.x - f.x) / l) * 6, n.pos.z + ((n.pos.z - f.z) / l) * 6, c.chase * 1.1, dt); if (n.timer > 3) { n.state = 'chase'; n.timer = 0; } return; }
      default: n.arm = 1.4; n.m.b.rotation.x = 0; if (n.timer > c.recover) { n.state = 'chase'; n.timer = 0; }
    }
  }

  /* ---------- 동료 ---------- */
  hurtMate(n, v, from) {
    if (n.dead) return; const g = this.g; n.hp -= v; n.hitT = 0.16; const l = flat(n.pos, from.pos) || 1; n.kx = ((n.pos.x - from.pos.x) / l) * 4; n.kz = ((n.pos.z - from.pos.z) / l) * 4; sfx.hit(); g.fx.burst(n.pos.x, n.pos.y + 1.1, n.pos.z, '#c3183a', 7, 4); if (n.hp > 0) return;
    // 영구 사망: 기록에서 바로 지운다
    n.dead = true; n.state = 'dead'; n.timer = 0; n.mark.visible = n.bar.visible = false; this.lost.push(n.rec.name); this.h.mates = this.h.mates.filter((m) => m !== n.rec); this.h.fallen = [...this.h.fallen, n.rec].slice(-8); saveOpt();
    const t = makeTomb(COLOR[n.rec.attr]); t.position.copy(n.pos); t.rotation.y = n.yaw; g.level.add(t); sfx.lose(); buzz(120); g.say(`${iga(n.rec.name)} 쓰러졌습니다. 다시는 돌아오지 않습니다.`, 4, true);
  }
  mateAI(n, dt) {
    const g = this.g, p = g.p, c = n.cfg, dp = flat(p.pos, n.pos); n.arm = undefined; n.cd -= dt; n.mark.visible = false;
    if (dp > 26 || Math.abs(p.pos.y - n.pos.y) > 4 && dp > 12) n.far += dt; else n.far = 0; if (n.far > 4) { n.far = 0; n.pos.set(p.pos.x + Math.sin(p.yaw) * 1.4, p.pos.y, p.pos.z + Math.cos(p.yaw) * 1.4); if (g.col.hit(n.pos.x, n.pos.y + 0.02, n.pos.z, n.r, n.h)) n.pos.copy(p.pos); n.nav = false; }
    if ((n.look = (n.look || 0) - dt) <= 0) { n.look = 0.3; n.enemy = this.foes.filter((f) => flat(f.pos, p.pos) < (c.range > 5 ? 20 : 11) && !['walk', 'prey'].includes(f.state) && (f.state !== 'bat' || c.range > 5) && g.col.clear(g.eye(n), g.eye(f))).sort((a, b) => flat(a.pos, n.pos) - flat(b.pos, n.pos))[0]; }
    const e = n.enemy && !n.enemy.dead ? n.enemy : null;
    if (n.hitting > 0) { n.hitting -= dt; n.arm = 2.4; if (n.hitting <= 0 && e) { if (c.range > 5) { this.tracer(g.eye(n, 1.3), g.eye(e, 1.1), '#c8f0a0'); sfx.dash(); this.hurtFoe(e, c.damage * (1 + this.h.level * 0.06), n.pos, 2, true); } else if (flat(e.pos, n.pos) < c.range + 0.5) { sfx.slash(); this.hurtFoe(e, c.damage * (1 + this.h.level * 0.06), n.pos, 3); } } return; }
    if (e) { const d = flat(e.pos, n.pos); n.yaw += clamp(ang(yawOf(e.pos.x - n.pos.x, e.pos.z - n.pos.z) - n.yaw), -8 * dt, 8 * dt); if (d < c.range && n.cd <= 0) { n.hitting = 0.32; n.cd = c.every; return; } if (c.range < 5 && d > c.range - 0.5) { this.toward(n, e.pos, 5.6, dt, true); return; } if (c.range > 5 && d < 5) { g.go(n, n.pos.x * 2 - e.pos.x, n.pos.z * 2 - e.pos.z, 4.6, dt); return; } if (d < c.range) { n.arm = c.range > 5 ? 1.4 : undefined; return; } }
    // 대형을 이뤄 따라오기
    const a = p.yaw + [1.3, -1.3, 0.75, -0.75][n.slot % 4], r = n.slot % 4 < 2 ? 2.1 : 3, q = { x: p.pos.x - Math.sin(a) * r, z: p.pos.z - Math.cos(a) * r }, dq = flat(q, n.pos); if (dq > 1.1) this.toward(n, dp > 4 || !g.sameLv(q, p.pos) ? p.pos : q, dp > 6 ? 7.4 : 5.2, dt, dp < 11); else if (!p.moving) n.yaw += clamp(ang(p.yaw - n.yaw), -4 * dt, 4 * dt);
  }

  /* ---------- 자세, 화면 ---------- */
  pose(b) {
    const g = this.g, p = g.p, on = this.lampOn && p.blood > 0; b.lampOn.visible = on; b.lampOff.visible = !on; b.armL.rotation.x = 0.75 + (p.moving ? Math.sin(p.walkT) * 0.12 : 0); b.armL.low.rotation.x = 0.35;
    if (this.gun) { const k = p.atkT < 0.9 || g.input.held.has('attack'); if (this.reloadT > 0) { b.armR.rotation.x = 0.7; b.armR.low.rotation.x = 0.9 + Math.sin(g.time * 14) * 0.15; } else if (k) { b.armR.rotation.x = 1.5 + Math.max(0, 0.16 - p.atkT) * 2.6; b.armR.low.rotation.x = 0; } }
    else if (p.atkT < 0.24) { const k = p.atkT / 0.24; b.armR.rotation.x = k < 0.4 ? 1.7 : 1.35; b.armR.low.rotation.x = k < 0.4 ? 0.9 : -0.1; b.b.rotation.y = 0.5 - k * 0.7; }
  }
  hud(base) {
    const g = this.g, p = g.p, G = HUNT.gun; return { ...base, hunt: true, hp: clamp(p.hp / this.maxHp, 0, 1), blood: p.blood / 100, fed: this.kills, goal: this.g.st.goal, lordN: this.lords, lordG: this.g.st.lords, lampOn: this.lampOn, bright: this.lit, items: this.items, gun: this.gun, ammo: this.reloadT > 0 ? '장전' : `${this.clip}/${G.clip}`, level: this.h.level, xp: this.h.xp / need(this.h.level), reveal: this.reveal > 0, mates: this.mates.map((m) => [m.rec.name, m.hp / m.max, COLOR[m.rec.attr]]), lord: this.trace?.lord, scream: this.trace?.scream, coffin: this.trace?.coffin };
  }
  result(win) {
    const h = this.h; return { rows: [['처치한 부하', `${this.kills}명`], ['뱀파이어', `${this.lords}명`], ['얻은 경험치', this.gained], ['사냥꾼 레벨', h.level], ['잃은 동료', this.lost.length ? this.lost.join(', ') : '없음']], score: win ? Math.round(1000 + Math.max(0, this.g.st.night - this.g.t) * 8 + this.lords * 1200 + this.kills * 200 + this.mates.length * 250) : 0 };
  }
}
