import * as THREE from 'three';
import { VS } from './config.js';
import { makeHero, makeVampire, makeBat, makeCitizen, makeThrall, swing } from './actors.js';
import { rng } from './util.js';
import { sfx, buzz } from './audio.js';

/* 온라인 1:1. 각자 자기 캐릭터를 계산한다. 시민은 뱀파이어 쪽, 부하는 사냥꾼 쪽 기기가 맡고 상대에게 위치를 보낸다.
   맞았는지는 맞는 쪽이 정하므로, 내 화면에서 대시로 피했으면 피한 것이다. */
const r1 = (v) => Math.round(v * 100) / 100, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), ang = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = () => Math.random();
export class Versus {
  constructor(net, side, rivalWeapon) { this.net = net; this.side = side; this.w = rivalWeapon; this.atk = 0; this.sendT = 0; this.tick = 0; this.wait = true; this.freeze = 0; this.down = 0; this.traceT = 3; this.id = 100; this.kills = 0; this.downs = 0; this.trapT = 0; this.queue = []; net.on.msg = (m) => this.recv(m); net.on.lost = () => this.gone(); }
  get profile() { return { level: 1, xp: 0, weapon: this.myWeapon || 'stake', mates: [], fallen: [], picks: 0 }; }
  stage(st) { return { ...st, goal: VS.goal, night: VS.night, citizens: VS.citizens, hunters: 0, priests: 0, thralls: 0, lords: 1, folk: 0, foeHp: 1, foeDamage: 0.8, foeSpeed: 1, hunterHp: 1, hunterDamage: 1, hunterSpeed: 1 }; }

  /* ---------- 준비 ---------- */
  setup(g) {
    this.g = g; const w = g.world;
    if (this.side === 'vampire') {
      const far = w.nodes.filter(([x, z]) => Math.hypot(x - w.coffin.x, z - w.coffin.z) > 26);
      for (let i = 0; i < g.st.citizens; i++) { const [x, z] = i ? far[Math.floor(rnd() * far.length)] : w.gate, n = g.addNpc('citizen', makeCitizen(rng(5000 + i)), x + (i ? rnd() * 4 - 2 : 0), z + (i ? rnd() * 4 - 2 : 0), rnd); n.id = i; g.snap(n); }
      this.rival = g.addNpc('hunter', makeHero(this.w), w.hunterSpawn.x, w.hunterSpawn.z, rnd); this.rival.max = this.rival.hp = VS.hunterHp;
    } else {
      this.rival = g.hunt.foe('vampire', makeVampire(), w.spawn.x, w.spawn.z, rnd, 100); this.rival.bat = makeBat(); this.rival.bat.g.visible = false; g.level.add(this.rival.bat.g); g.p.hp = VS.hunterHp;
    }
    const n = this.rival; n.remote = true; n.state = 'rival'; n.net = { x: n.pos.x, y: n.pos.y, z: n.pos.z, yaw: n.yaw }; n.atkT = 9; n.name = '상대'; this.send({ t: 'up' }); for (const m of this.queue.splice(0)) this.recv(m);
  }
  send(m) { this.net.send(m); }
  // 내 화면을 다 만들기 전에 온 메시지는 모아 둔다
  begin() { if (!this.wait) return; this.wait = false; this.g.t = 0; sfx.bell(2); this.g.say(this.side === 'hunter' ? `상대는 뱀파이어입니다! ${VS.goal}명을 흡혈하고 관으로 돌아가기 전에 쓰러뜨리세요.` : `${VS.goal}명을 흡혈하고 관으로 돌아가세요. 상대 사냥꾼이 쫓고 있습니다!`, 5); }

  /* ---------- 매 프레임 ---------- */
  // true면 이번 프레임의 게임 진행을 건너뛴다
  update(dt) {
    const g = this.g, p = g.p; this.frameAt = performance.now(); if (this.wait) return true; this.freeze -= dt;
    if (this.down > 0) { this.down -= dt; if (this.down <= 0) { p.pos.copy(g.world.hunterSpawn); p.vel.set(0, 0, 0); p.hp = VS.hunterHp; p.inv = 3; this.safe = performance.now() + 3000; p.body.g.visible = true; g.hunt.lampOn = true; p.blood = 100; g.say('다시 일어났습니다. 뱀파이어를 쫓으세요!', 2.5); } }
    if (this.side === 'hunter' && (this.traceT -= dt) <= 0) { this.traceT = VS.trace; const q = this.rival.net; g.hunt.trace = this.opened ? { x: g.world.coffin.x, z: g.world.coffin.z, coffin: true } : { x: q.x, z: q.z, lord: true }; g.hunt.traceT = 99; }
    if ((this.sendT -= dt) <= 0) { this.sendT = 1 / VS.rate; this.push(); }
    return false;
  }
  push() {
    const g = this.g, p = g.p, m = { t: 's', at: Math.round(performance.now()), p: [r1(p.pos.x), r1(p.pos.y), r1(p.pos.z), r1(p.yaw)], a: this.atk, h: Math.round(p.hp), d: p.dashT > 0 ? 1 : 0 }; this.tick++;
    if (this.side === 'vampire') { Object.assign(m, { f: p.fly ? 1 : 0, c: p.carry ? 1 : 0, e: g.fed, T: r1(g.t) }); if (this.tick % 3 === 0) m.n = g.npcs.filter((n) => n.kind === 'citizen').map((n) => [n.id, r1(n.pos.x), r1(n.pos.y), r1(n.pos.z), r1(ang(n.yaw)), n.dead ? 2 : n.state === 'held' ? 3 : n.state === 'flee' ? 1 : 0]); }
    else { Object.assign(m, { l: g.hunt.lampOn && p.blood > 0 ? 1 : 0, x: this.down > 0 ? 1 : 0 }); if (this.tick % 3 === 0) m.n = g.npcs.filter((n) => n.kind === 'thrall').map((n) => [n.id, r1(n.pos.x), r1(n.pos.y), r1(n.pos.z), r1(ang(n.yaw)), n.dead ? 2 : 0]); }
    this.send(m);
  }
  recv(m) {
    if (m.t === 'cfg' || m.t === 'ready') { (this.net.late ||= []).push(m); return; } // 상대가 먼저 대기실로 돌아간 경우
    const g = this.g; if (!g) { this.queue.push(m); return; } const n = this.rival, p = g.p;
    if (m.t === 'up') { this.send({ t: 'go' }); this.begin(); return; } if (m.t === 'go') { this.begin(); return; }
    if (m.t === 'end') { if (g.mode === 'play') { this.quiet = true; g.finish(!m.win, m.why); } return; }
    if (g.mode !== 'play') return;
    if (m.t === 's') {
      this.clock(m.at); n.net = { x: m.p[0], y: m.p[1], z: m.p[2], yaw: m.p[3] }; this.snap(n, m.at); if (m.a !== n.a) { n.a = m.a; n.atkT = 0; if (flat(n.pos, p.pos) < 26) sfx.slash(); } n.hp = m.h; n.fly = !!m.f; n.carry = !!m.c; n.dash = !!m.d; n.lamp = m.l !== 0; n.out = !!m.x;
      if (m.T !== undefined && Math.abs(m.T - g.t) > 0.6) g.t = m.T;
      if (m.e !== undefined) { this.fed = m.e; if (m.e >= VS.goal && !this.opened) { this.opened = true; this.traceT = 0; g.coffin.beam.visible = true; sfx.bell(3); g.say('뱀파이어가 흡혈을 마쳤습니다! 관으로 가는 길을 막으세요.', 4.5, true); } }
      if (m.n) this.sync(m.n, m.at);
    } else if (m.t === 'hit') {
      // 무적은 실제 시계로 잰다. 화면이 멈춰 있어도(다른 창에 가려짐, 느린 폰) 피해가 정상으로 들어간다.
      const now = performance.now(), dodge = p.dashT > 0 && p.inv > 0 && now - (this.frameAt || 0) < 250; if (this.down > 0 || now < (this.safe || 0) || dodge) { this.send({ t: 'took', h: Math.round(p.hp), d: dodge ? 1 : 0 }); return; } if (p.fly && m.s) { g.unbat(); g.say('총에 맞아 박쥐 변신이 풀렸습니다!', 2, true); }
      g.hurt(m.d * (this.side === 'hunter' && !g.hunt.lit ? 1.25 : 1), n, this.side === 'hunter' ? '뱀파이어의 발톱에 쓰러졌습니다.' : '사냥꾼에게 쓰러졌습니다.'); p.inv = VS.inv; p.dashT = 0.1; this.safe = now + VS.inv * 1000; this.haste = now + 1100; this.send({ t: 'took', h: Math.max(0, Math.round(p.hp)), v: 1 });
    } else if (m.t === 'took') { // 상대가 실제로 받은 결과
      n.hp = m.h; if (m.d) g.say('상대가 대시로 피했습니다!', 1);
    } else if (m.t === 'trap') {
      const [d, s] = m.k === 'garlic' ? VS.garlic : VS.cross; if (p.fly) g.unbat(); if (p.carry) g.drop(); g.hurt(d, { pos: new THREE.Vector3(m.x, p.pos.y, m.z) }, '사냥꾼의 함정에 쓰러졌습니다.'); this.freeze = s; this.show = 6; g.say(m.k === 'garlic' ? '마늘 함정! 몸이 굳었습니다. 서로의 위치가 드러났습니다.' : '은십자가 함정! 서로의 위치가 드러났습니다.', 3, true);
    } else if (m.t === 'fed') { this.spawn(m); }
    else if (m.t === 'scream') { g.hunt.trace = { x: m.x, z: m.z, scream: true }; this.traceT = 6; sfx.scream(); g.say('비명이 들렸습니다! 표시를 따라가세요.', 2.6); }
    else if (m.t === 'ally') { if (g.time - (this.allyT || -9) > 6) { this.allyT = g.time; g.say(m.k ? '부하가 쓰러졌습니다.' : '부하가 공격받고 있습니다! 사냥꾼이 그쪽에 있습니다.', 2.6); this.show = 3; } }
    else if (m.t === 'down') { p.blood = 100; this.downs++; g.say(`사냥꾼을 쓰러뜨렸습니다! ${VS.respawn}초 뒤 교회에서 다시 나타납니다.`, 3.5); sfx.win(); }
    else if (m.t === 'shot') { this.tracer(m.a, m.b); sfx.shot(); }
  }
  // 상대 기기가 맡은 시민이나 부하를 맞춰 그린다
  // 보낸 쪽 시계와 내 시계의 차이, 도착 간격의 흔들림을 잰다
  clock(at) { const d = performance.now() - at; if (this.off === undefined || d < this.off) this.off = d; else this.off += (d - this.off) * 0.02; this.jit = (this.jit || 0) + (Math.min(200, d - this.off) - (this.jit || 0)) * 0.1; }
  snap(n, t) { const b = n.buf ||= []; if (b.length && t <= b.at(-1).t) return; b.push({ t, ...n.net }); if (b.length > 24) b.shift(); }
  // 받은 위치들 사이를 이어 지금 그릴 위치를 구한다
  sample(n, wait) {
    const b = n.buf; if (!b?.length) return n.net; const t = performance.now() - this.off - Math.min(wait + 160, wait + (this.jit || 0) * 1.5); let i = b.length - 1; while (i > 0 && b[i].t > t) i--;
    const a = b[i], c = b[i + 1]; if (t <= a.t) return a; if (!c) { const o = b[i - 1]; if (!o || Math.hypot(a.x - o.x, a.z - o.z) > 4) return a; const f = Math.min(110, t - a.t) / Math.max(20, a.t - o.t); return { x: a.x + (a.x - o.x) * f, y: a.y, z: a.z + (a.z - o.z) * f, yaw: a.yaw }; }
    if (Math.hypot(c.x - a.x, c.z - a.z) > 9) return c; const f = (t - a.t) / (c.t - a.t); return { x: a.x + (c.x - a.x) * f, y: a.y + (c.y - a.y) * f, z: a.z + (c.z - a.z) * f, yaw: a.yaw + ang(c.yaw - a.yaw) * f };
  }
  // 상대를 향해 살짝 파고들며 공격한다
  lunge(n) { if (n !== this.rival) return; const p = this.g.p, d = flat(n.pos, p.pos); if (d < 1.7) return; const s = Math.min(6, (d - 1.5) * 4) / d; p.mx += (n.pos.x - p.pos.x) * s; p.mz += (n.pos.z - p.pos.z) * s; }
  sync(list, at) {
    const g = this.g, kind = this.side === 'hunter' ? 'citizen' : 'ally', seen = new Set();
    for (const [id, x, y, z, yaw, s] of list) {
      seen.add(id); let n = g.npcs.find((q) => q.id === id && q.kind === kind); if (!n) { if (s === 2) continue; n = g.addNpc(kind, kind === 'citizen' ? makeCitizen(rng(5000 + id)) : makeThrall(rng(6000 + id)), x, z, rnd); n.id = id; n.remote = true; n.pos.set(x, y, z); n.mark.visible = false; if (n.bar) n.bar.visible = false; g.fx.burst(x, y + 1, z, '#4a4458', 8, 2, 0.12); }
      n.net = { x, y, z, yaw }; this.snap(n, at); n.st = s; if (s === 2 && !n.dead) { n.dead = true; n.timer = 0; }
    }
    for (const n of g.npcs) if (n.kind === kind && n.remote && !seen.has(n.id) && !n.dead) { n.dead = true; n.timer = 0; }
  }
  // 흡혈당한 시민은 잠시 뒤 부하로 일어나 사냥꾼을 노린다
  spawn(m) { const g = this.g; if (g.hunt.foes.length - 1 >= VS.thralls) return; const id = this.id++, n = g.hunt.foe('thrall', makeThrall(rng(6000 + id)), m.x, m.z, rnd, 48); n.id = id; n.pos.y = m.y; g.snap(n); n.wait = 2.5; g.fx.burst(m.x, m.y + 0.5, m.z, '#7a1732', 18, 3); }

  /* ---------- 상대 그리기 ---------- */
  puppet(n, dt) {
    const g = this.g, q = this.sample(n, n === this.rival ? 70 : 180), k = 1 - Math.exp(-28 * dt), oy = n.pos.y, ox = n.pos.x, oz = n.pos.z, far = Math.hypot(q.x - ox, q.z - oz); if (far > 9) n.pos.set(q.x, q.y, q.z); else { n.pos.x += (q.x - ox) * k; n.pos.y += (q.y - n.pos.y) * k; n.pos.z += (q.z - oz) * k; }
    n.yaw += ang(q.yaw - n.yaw) * k; const v = Math.hypot(n.pos.x - ox, n.pos.z - oz) / Math.max(dt, 0.001), m = n.m, d = flat(n.pos, g.p.pos); n.hitT -= dt; n.atkT += dt; n.timer += dt; n.v = (n.v || 0) + (Math.min(v, 14) - (n.v || 0)) * (1 - Math.exp(-14 * dt)); n.vu = (n.vu || 0) + ((n.pos.y - oy) / Math.max(dt, 0.001) - (n.vu || 0)) * (1 - Math.exp(-14 * dt)); n.t += Math.min(n.v, 9) * dt * 1.7;
    m.g.position.copy(n.pos); m.g.rotation.y = n.yaw; m.g.visible = d < 78; m.g.scale.setScalar(n.hitT > 0 ? 1.1 : 1);
    if (n.dead) { m.b.rotation.x = Math.min(Math.PI / 2, m.b.rotation.x + dt * 5); m.b.position.y = 0.2; n.mark.visible = false; if (n.timer > 3) { g.level.remove(m.g); n.gone = true; } return; }
    swing(m, n.t, 0.75 * Math.min(1, n.v / 4)); if (Math.abs(n.vu) > 2.5 && !n.fly) { m.legL.rotation.x = 0.5; m.legL.low.rotation.x = -0.9; m.legR.rotation.x = -0.15; m.legR.low.rotation.x = -0.5; } if (n.kind === 'citizen') { if (n.st === 1 || n.st === 3) m.armL.rotation.x = m.armR.rotation.x = 2.6; return; } if (n !== this.rival) return;
    n.state = this.side === 'hunter' && n.fly && n.pos.y - g.p.pos.y > 1.6 ? 'bat' : 'rival'; if (n.atkT < 0.24) m.armR.rotation.x = 2.2 - n.atkT * 6; if (n.carry) m.armL.rotation.x = m.armR.rotation.x = 1.4; if (m.cape) m.cape.rotation.x = 0.1 + 0.45 * Math.min(1, n.v / 5);
    if (m.lampOn) { m.lampOn.visible = n.lamp; m.lampOff.visible = !n.lamp; } if (n.out) m.g.visible = false;
    if (n.bat) { const b = n.bat, w = Math.sin(g.time * 18) * 0.75; if (b.g.visible !== n.fly) g.fx.burst(n.pos.x, n.pos.y + 0.8, n.pos.z, '#2a2238', 14, 4, 0.18); b.g.visible = n.fly; if (n.fly) { m.g.visible = false; b.g.position.copy(n.pos); b.g.position.y += 0.4; b.g.rotation.set(0, n.yaw, 0, 'YXZ'); b.l.a.rotation.z = -w; b.r.a.rotation.z = w; b.l.b.rotation.z = -w * 0.7; b.r.b.rotation.z = w * 0.7; } }
    // 보일 때, 함정이 발동했을 때만 상대 위치를 표시한다
    this.show = Math.max(0, (this.show || 0) - dt); const seen = d < 24 && g.col.clear(g.eye(g.p, 1.5), g.eye(n, 1.3)); n.mark.visible = !n.out && (seen || this.show > 0 || (g.hunt?.reveal || 0) > 0); n.mark.material.color.set(0xff2d5a); n.mark.scale.setScalar(0.34 * Math.max(0.5, Math.min(2.6, d < 16 ? d / 9 : d / 16))); n.mark.position.y = 2.8; n.bar.visible = seen && !n.fly && !n.out; g.gauge(n, Math.max(0.55, Math.min(1.5, d / 7)));
  }
  tracer(a, b) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, A.distanceTo(B)), new THREE.MeshBasicMaterial({ color: new THREE.Color('#e6f0ff').multiplyScalar(2.4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); m.position.copy(A).lerp(B, 0.5); m.lookAt(B); this.g.level.add(m); setTimeout(() => { m.parent?.remove(m); m.geometry.dispose(); m.material.dispose(); }, 110); }

  /* ---------- 내가 한 일을 알리기 ---------- */
  hit(n, v, shot) { const g = this.g; n.hitT = 0.16; sfx.hit(); buzz(18); g.stop = Math.max(g.stop, 0.04); g.shake = Math.max(g.shake, 0.14); g.fx.burst(n.pos.x, n.pos.y + 1.1, n.pos.z, '#c3183a', 9, 4); this.send({ t: 'hit', d: r1(v), s: shot ? 1 : 0 }); }
  shot(a, b) { this.send({ t: 'shot', a: a.toArray().map(r1), b: b.toArray().map(r1) }); }
  scream(q) { this.send({ t: 'scream', x: r1(q.x), z: r1(q.z) }); }
  fedOne(q) { this.send({ t: 'fed', x: r1(q.x), y: r1(q.y), z: r1(q.z) }); }
  trap(k, P) { this.send({ t: 'trap', k, x: r1(P.x), z: r1(P.z) }); }
  ally(dead) { if (dead) this.kills++; this.send({ t: 'ally', k: dead ? 1 : 0 }); }
  // 사냥꾼은 쓰러져도 잠시 뒤 다시 나타난다
  fall() { const g = this.g, p = g.p; this.down = VS.respawn; this.downs++; p.hp = 1; p.inv = 99; p.body.g.visible = false; g.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, '#c3183a', 26, 5); sfx.lose(); buzz(200); this.send({ t: 'down' }); g.say(`쓰러졌습니다. ${VS.respawn}초 뒤 교회 앞에서 다시 일어납니다.`, 4, true); }
  over(win, why) { if (this.quiet) return why; this.quiet = true; this.send({ t: 'end', win, why: this.side === 'vampire' ? (win ? '뱀파이어가 관으로 돌아갔습니다.' : '뱀파이어를 쓰러뜨렸습니다.') : why }); return why; }
  gone() { const g = this.g; this.left = true; if (g?.mode === 'play') { this.quiet = true; g.finish(true, '상대의 연결이 끊겼습니다.'); } else this.onLeft?.(); }
  text(left, tm) { return this.wait ? '상대를 기다리는 중…' : this.down > 0 ? `${Math.ceil(this.down)}초 뒤 다시 일어납니다` : this.side === 'hunter' ? `상대 흡혈 ${this.fed || 0}/${VS.goal} · 일출까지 ${tm}` : left <= 0 ? '햇빛을 피해 관으로!' : this.g.open ? `관으로 돌아가면 승리 · ${tm}` : `흡혈 ${this.g.fed}/${VS.goal} · 일출까지 ${tm}`; }
}
