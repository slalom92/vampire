import * as THREE from 'three';
import { PLAYER as P, BAT, FEED, HUNTER as H, PRIEST, SUN, DUEL, USE_MINIGAME, VS } from './config.js';
import { buildWorld, animateWorld, plantMaterial, flyMaterial, snowMaterial } from './world.js';
import { blockMaterial, MOON_DIR, SUN_DIR } from './blocks.js';
import { blockTextures, glowTexture, mistTexture, moonTexture, plantTexture } from './textures.js';
import { makeVampire, makeHunter, makePriest, makeCitizen, makeBat, makeCoffin, makeSlash, swing, Particles, actorMat, rim, soften } from './actors.js';
import { Post, QUALITY, makeClouds, makeHills } from './gfx.js';
import { rng } from './util.js';
import { stageInfo } from './stages.js';
import { opt } from './input.js';
import { Hunt } from './hunt.js';
import { sfx, buzz, setMood } from './audio.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const turnTo = (a, b, max) => a + clamp(ang(b - a), -max, max);
const yawOf = (dx, dz) => Math.atan2(-dx, -dz); // 정면 -Z 기준
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
// 밤의 진행도에 따른 색: [진행도, 하늘 위, 하늘 아래(안개), 주변광]
const SKY = [
  [0, C('#080b20'), C('#2b3158'), C('#5f6aa6')], [0.72, C('#0f1632'), C('#3d3862'), C('#6a72ac')],
  [0.9, C('#2b3a78'), C('#c0637a'), C('#a58cc0')], [1, C('#5f92d8'), C('#ffb877'), C('#cdbfd8')],
];
const MOONLIGHT = C('#a3b4f4'), SUNLIGHT = C('#ffb36b');

const OUT = { y1: 999 }; // 지도 바깥

export class Game {
  constructor(canvas, input, ui) {
    this.input = input; this.ui = ui;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: opt.quality === 'low', powerPreference: 'high-performance' });
    this.r.shadowMap.type = THREE.PCFShadowMap; this.canPost = Post.ok(this.r); this.post = this.canPost ? new Post(this.r) : null;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0x1c1b3d, 0.0135);
    this.cam = new THREE.PerspectiveCamera(68, 1, 0.1, 420);
    const glow = glowTexture(), add = { map: glow, blending: THREE.AdditiveBlending, depthWrite: false };
    this.shared = { glow, halo: new THREE.SpriteMaterial({ ...add, color: 0xff9a40, opacity: 0.34 }), mistMat: new THREE.SpriteMaterial({ map: mistTexture(), color: 0x8f9be0, opacity: 0.2, depthWrite: false }), smokeMat: new THREE.SpriteMaterial({ map: glow, depthWrite: false, transparent: true }), plantMat: plantMaterial(plantTexture()), flyMat: flyMaterial(), snowMat: snowMaterial(), blockMat: blockMaterial(blockTextures()) };
    this.shared.plantMat.uniforms.lan.value = this.shared.blockMat.uniforms.lan.value;
    this.hemi = new THREE.HemisphereLight(0x8f9cff, 0x4a4060, 1.9); this.sunL = new THREE.DirectionalLight(0xffffff, 2);
    const sc = this.sunL.shadow; sc.mapSize.set(1024, 1024); Object.assign(sc.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 }); sc.bias = -0.0008; sc.normalBias = 0.03; sc.radius = 2.5;
    this.lampL = new THREE.PointLight(0xffa04a, 0, 11, 1.1); this.scene.add(this.hemi, this.sunL, this.sunL.target, this.lampL);
    this.makeSky();
    this.fx = new Particles(this.scene);
    this.slash = makeSlash(); this.scene.add(this.slash);
    this.mode = 'menu'; this.time = 0;
    this.auto = matchMedia('(pointer:coarse)').matches ? 'mid' : 'high'; this.slow = 0; this.setQuality(); addEventListener('resize', () => this.resize());
    this.load(0);
  }
  setQuality() {
    const name = QUALITY[opt.quality] ? opt.quality : this.auto, q = this.q = QUALITY[name]; this.qName = name;
    this.usePost = q.post && this.canPost; this.r.shadowMap.enabled = q.shadow; this.sunL.castShadow = q.shadow;
    for (const m of [this.shared.blockMat, actorMat, this.fx?.m.material]) if (m) m.needsUpdate = true;
    if (this.world) this.world.grass.geometry.instanceCount = Math.round(this.world.plantCount * q.plants);
    this.resize();
  }
  // 자동 화질: 계속 느리면 한 단계 낮춘다
  watch(raw) {
    if (QUALITY[opt.quality] || this.mode !== 'play' || this.qName === 'low' || raw > 0.4) return;
    this.slow = clamp(this.slow + (raw > 1 / 38 ? raw : -raw * 1.5), 0, 4);
    if (this.slow > 3) { this.slow = 0; this.auto = this.qName === 'high' ? 'mid' : 'low'; this.setQuality(); }
  }
  resize() {
    const ratio = Math.min(devicePixelRatio, this.q.ratio); this.r.setPixelRatio(ratio); this.r.setSize(innerWidth, innerHeight, false);
    if (this.usePost) this.post.size(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio), this.q.msaa);
    this.shared.flyMat.uniforms.px.value = this.shared.snowMat.uniforms.px.value = ratio; this.cam.aspect = innerWidth / innerHeight; this.cam.fov = innerWidth < innerHeight ? 78 : 64; this.cam.updateProjectionMatrix();
  }
  draw() { this.usePost ? this.post.render(this.scene, this.cam, this.time, this.day) : this.r.render(this.scene, this.cam); }

  makeSky() {
    this.skyU = { a: { value: C('#000') }, b: { value: C('#000') } };
    this.sky = new THREE.Group(); this.scene.add(this.sky);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 20, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.skyU,
      vertexShader: 'varying float h; void main(){ h=normalize(position).y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 a; uniform vec3 b; varying float h; void main(){ gl_FragColor=vec4(mix(b,a,pow(smoothstep(-.03,.62,h),.72)),1.);\n#include <colorspace_fragment>\n}' }));
    dome.renderOrder = -2;
    const s = [], n = 420;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, y = 0.08 + Math.random() * 0.9, q = Math.sqrt(1 - y * y); s.push(Math.cos(a) * q * 280, y * 280, Math.sin(a) * q * 280); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(s, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe4ff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    const sq = (o, w) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.MeshBasicMaterial({ fog: false, depthWrite: false, transparent: true, ...o })); m.renderOrder = -1.5; this.sky.add(m); return m; };
    this.sky.add(dome, this.stars); this.stars.renderOrder = -1.8;
    this.moon = sq({ map: moonTexture(), color: C('#ffffff').multiplyScalar(1.25) }, 30); this.sun = sq({ color: C('#ffe2a0').multiplyScalar(2.2) }, 30);
    for (const [m, c, k] of [[this.moon, 0x7f95ff, 0.42], [this.sun, 0xffa04a, 0.8]]) { const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.shared.glow, color: c, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: k })); g.scale.setScalar(150); g.renderOrder = -1.6; m.add(g); }
    const R = rng(77); this.clouds = makeClouds(R); this.hills = makeHills(R); this.sky.add(this.clouds, ...this.hills);
  }

  /* ---------- 스테이지 준비 ---------- */
  load(i, side = this.side || 'vampire', vs = null) {
    this.side = side; this.vs = vs; this.hunt = null;
    if (this.level) { this.scene.remove(this.level); this.level.traverse((o) => { if (o.userData.own) o.geometry.dispose(); }); }
    if (!this.world || this.si !== i) { // 같은 마을이면 다시 굽지 않는다
      if (this.world) { this.scene.remove(this.world.group); this.world.group.traverse((o) => { if (o.geometry && !o.isSprite) o.geometry.dispose(); if (o.userData.tmp) o.material.dispose(); }); }
      this.world = buildWorld(stageInfo(i), i, this.shared); this.scene.add(this.world.group); this.world.grass.geometry.instanceCount = Math.round(this.world.plantCount * this.q.plants);
    }
    this.si = i; this.st = vs ? vs.stage(stageInfo(i)) : stageInfo(i); const w = this.world; this.col = w.col;
    this.level = new THREE.Group(); this.scene.add(this.level);
    this.coffin = makeCoffin(); this.coffin.g.position.copy(w.coffin); this.level.add(this.coffin.g);
    const body = makeVampire(), bat = makeBat(); this.level.add(body.g, bat.g); bat.g.visible = false;
    this.p = { pos: w.spawn.clone(), vel: v3(0, 0, 0), yaw: Math.PI, pitch: 0, roll: 0, r: 0.4, h: 1.75, hp: P.hp, blood: P.startBlood, ground: true, body, bat, fly: false, carry: null, feedT: 0, dashT: 0, dashCd: 0, atkCd: 0, atkT: 9, side: 1, inv: 0, walkT: 0, fall: 0, mx: 0, mz: 0 };
    this.camYaw = Math.PI; this.camPitch = -0.17; this.camD = 6; this.shake = 0; this.stop = 0;
    this.t = 0; this.fed = 0; this.open = false; this.lidT = 0; this.crossI = 0; this.hurtI = 0; this.sunI = 0; this.beat = 0; this.warned = false; this.kills = 0; this.tips = new Set();
    this.npcs = [];
    if (side === 'hunter') { this.hunt = new Hunt(this, rng(1700 + i * 53)); if (vs) vs.setup(this); this.updateSky(); this.placeCamera(1); return; }
    if (vs) { vs.setup(this); this.updateSky(); this.placeCamera(1); return; }
    const R = rng(900 + i * 31), spots = [];
    const cf = w.coffin, far = (x, z) => Math.hypot(x - cf.x, z - cf.z - 5); for (const [x, z] of w.nodes) if (far(x, z) > 28) spots.push([x, z]); const base = [...spots];
    const take = (f = () => true) => { if (spots.length < 2) spots.push(...base); const c = spots.filter(([x, z]) => f(x, z)); const s = c[Math.floor(R() * c.length)] || spots[0]; if (spots.length > 1) spots.splice(spots.indexOf(s), 1); return s; };
    // 첫 먹잇감은 묘지 가까이에
    this.snap(this.addNpc('citizen', makeCitizen(R), w.gate[0], w.gate[1], R));
    for (let k = 1; k < this.st.citizens; k++) { const [x, z] = take(); this.addNpc('citizen', makeCitizen(R), x, z, R); }
    for (let k = 0; k < this.st.hunters; k++) { const [x, z] = take((a, b) => far(a, b) > 45); const n = this.addNpc('hunter', makeHunter(), x, z, R); n.hp = n.max = H.hp * this.st.hunterHp; }
    for (let k = 0; k < this.st.priests; k++) { const [x, z] = take((a, b) => far(a, b) < 75); this.addNpc('priest', makePriest(), x, z, R); }
    this.updateSky(); this.placeCamera(1);
  }
  addNpc(kind, m, x, z, R) {
    const n = { kind, m, pos: v3(x, this.world.h(x, z) ?? 0, z), yaw: R() * 6.28, r: 0.38, h: 1.75, vy: 0, node: [x, z], prev: null, off: (R() - 0.5) * 3.4, t: R() * 6, state: 'walk', timer: 0, wait: R() * 2, hp: kind === 'hunter' ? H.hp : kind === 'priest' ? PRIEST.hp : 1, max: kind === 'hunter' ? H.hp : PRIEST.hp, stuck: 0, hitT: 0, kx: 0, kz: 0 };
    this.level.add(m.g);
    const spr = (c, s, o = {}) => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ color: c, fog: false, depthWrite: false, ...o })); q.scale.set(s, s, 1); m.g.add(q); return q; };
    if (kind === 'citizen') { n.mark = spr(0xff3350, 0.3, { depthTest: false, rotation: Math.PI / 4 }); n.mark.position.y = 2.5; }
    else {
      n.mark = spr(0xffd23f, 0.32, { depthTest: false, rotation: Math.PI / 4 }); n.mark.position.y = 2.75; n.mark.visible = false;
      n.bar = spr(kind === 'hunter' ? 0xff7a3c : 0xe8f2ff, 1); n.bar.position.y = 2.45; n.bar.visible = false;
    }
    if (kind === 'hunter') { const g = spr(0xffa040, 2.6, { map: this.shared.glow, blending: THREE.AdditiveBlending, opacity: 0.7 }); g.position.set(-0.42, 0.55, 0); g.material.opacity = 0.4; }
    if (kind === 'priest') { const g = n.halo = spr(0xa9c8ff, 3.6, { map: this.shared.glow, blending: THREE.AdditiveBlending, opacity: 0.5 }); g.position.set(0, 1.4, -0.65); }
    this.npcs.push(n); return n;
  }
  start(i, side, vs) { this.load(i, side, vs); this.mode = 'play'; this.input.reset(); this.input.takeGyroLook(); if (vs) return; this.say(this.hunt ? `해가 뜨기 전에 부하 ${this.st.goal}명이나 뱀파이어 ${this.st.lords}명을 사냥하세요. 흔적 표시를 따라가면 됩니다.` : `관에서 깨어났습니다. ${this.st.goal}명을 흡혈하고 돌아오세요. 첫 먹잇감은 묘지 앞 길에 있습니다.`, 4.5); }
  say(t, s = 2.6, bad = false) { this.ui.toast(t, s, bad); }
  tip(k, t, s = 4) { if (this.si === 0 && !this.tips.has(k)) { this.tips.add(k); this.say(t, s); } }

  /* ---------- 공통 물리 ---------- */
  slide(e, dx, dy, dz, step = true) {
    let bumped = false; const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.35));
    dx /= n; dy /= n; dz /= n; const c = this.col, p = e.pos;
    for (let i = 0; i < n; i++) {
      for (const [ax, d] of [['x', dx], ['z', dz]]) {
        if (!d) continue; p[ax] += d;
        const b = c.hit(p.x, p.y + 0.02, p.z, e.r, e.h) || (this.world.h(p.x, p.z) === null ? OUT : null);
        if (!b) continue;
        const up = b.y1 - p.y;
        if (step && up > 0 && up <= 1.05 && !c.hit(p.x, b.y1 + 0.02, p.z, e.r, e.h)) { p.y = b.y1; continue; }
        p[ax] -= d; bumped = true;
      }
      if (dy) {
        p.y += dy; const b = c.hit(p.x, p.y, p.z, e.r, e.h);
        if (b) { if (dy < 0) { p.y = b.y1; e.landed = true; } else p.y -= dy; dy = 0; }
        if (p.y <= 0) { p.y = 0; e.landed = true; }
      }
    }
    return bumped;
  }
  inLight(p) { return this.world.lamps.some((L) => Math.hypot(L.x - p.x, L.z - p.z) < 6.2 && Math.abs(p.y - L.y + 4.4) < 6); }
  eye(e, h = 1.5) { return v3(e.pos.x, e.pos.y + h, e.pos.z); }

  /* ---------- 매 프레임 ---------- */
  // 쫓기거나 십자가에 노출되면 음악이 긴장된다
  mood() {
    const m = this.mode, calm = ['walk', 'prey', 'dead', 'held', 'fall', 'flee'], p = this.p.pos; let k = 0;
    if (m === 'play') { if (this.npcs.some((n) => n.kind !== 'citizen' && n.kind !== 'mate' && !n.dead && !calm.includes(n.state) && n.pos.distanceTo(p) < 34)) k = 0.85; k = Math.max(k, this.crossI, this.p.hp < 30 ? 1 : 0); }
    setMood(k, m === 'play' ? clamp((this.t - this.st.night + 35) / 35, 0, 1) : 0, m === 'menu' ? 'vampire' : this.side, m === 'pause' || m === 'pick' || m === 'duel' ? 0.4 : m === 'over' ? 0.55 : 1);
  }
  frame(dt) {
    this.time += dt; if ((this.moodT = (this.moodT || 0) - dt) <= 0) { this.moodT = 0.25; this.mood(); }
    if (this.mode === 'play') { if (this.stop > 0) this.stop -= dt; else this.update(dt); }
    else if (this.mode === 'menu') this.menuCam();
    else if (this.mode === 'over') this.outro(dt);
    this.fx.update(this.mode === 'pause' ? 0 : dt);
    if (this.mode === 'duel') return; // 대결 중에는 뒤 화면을 멈춰 배터리를 아낀다
    this.lights(); this.draw();
  }
  menuCam() {
    const a = this.time * 0.05 + 2.4; this.p.body.g.position.copy(this.p.pos);
    this.cam.position.set(Math.cos(a) * 58, 32, Math.sin(a) * 58); this.cam.lookAt(0, 4, 0); this.sky.position.copy(this.cam.position);
  }
  update(dt) {
    if (this.vs?.update(dt)) { this.placeCamera(dt); this.pose(dt); this.hud(); return; }
    this.t += dt; const p = this.p;
    this.updateSky();
    p.inv -= dt; p.dashCd -= dt; p.atkCd -= dt; p.atkT += dt;
    const look = this.input.takeGyroLook();
    const lx = this.input.lookX + (p.fly ? 0 : look.x), ly = this.input.lookY + (p.fly ? 0 : look.y); this.input.lookX = this.input.lookY = 0;
    this.input.zoomTick(dt); this.camYaw += lx; this.camPitch = clamp(this.camPitch + ly, -1.15, 0.75);
    if (this.hunt) { this.hunt.update(dt); if (this.mode !== 'play') return; this.walk(dt); }
    else { if (this.input.take('bat')) this.toggleBat(); if (p.fly) this.fly(dt, lx); else this.walk(dt); this.feed(dt); }
    for (const n of this.npcs) { this.npc(n, dt); if (!n.moving && n.sp) n.sp *= Math.exp(-9 * dt); if (!n.dead && n.state !== 'held' && n.m.g.visible) soften(n.m, dt, n.state === 'windup' || n.atkT < 0.24 ? 34 : 20); }
    this.npcs = this.npcs.filter((n) => !n.gone);
    this.placeCamera(dt); this.pose(dt); this.dangers(dt); this.coffinCheck(dt); this.hud();
    if (this.hunt?.won && !this.hunt.pending) this.finish(true);
    if (this.vs && this.hunt && p.hp <= 0) { this.vs.fall(); return; }
    if (p.hp <= 0) this.finish(false, this.lastHit || '밤이 당신을 삼켰습니다.');
  }

  toggleBat() {
    const p = this.p;
    if (p.fly) { this.unbat(); return; }
    if (p.blood < P.blood - 0.5) { this.say('혈액 게이지가 가득 차야 변신할 수 있습니다.', 2); return; }
    p.fly = true; p.pitch = 0; p.yaw = this.camYaw; p.feedT = 0; p.vel.set(0, 7, 0); this.camPitch = -0.2; p.r = 0.45; p.h = 0.9; p.pos.y += 0.8;
    this.input.recenter(); sfx.bat(); buzz(30); this.fx.burst(p.pos.x, p.pos.y + 0.8, p.pos.z, '#2a2238', 22, 5, 0.2);
    this.tip('fly', this.input.gyroOk ? '폰을 앞으로 기울이면 전진, 좌우로 기울이면 회전합니다. 높이는 [상승], [하강]으로 조절하세요.' : '움직이는 방향으로 납니다. 높이는 [상승], [하강]으로 조절하세요.', 5);
  }
  unbat() {
    const p = this.p; p.fly = false; p.r = 0.4; p.h = 1.75; p.vel.set(0, 0, 0); p.ground = false;
    // 좁은 틈에서 풀리면 위로 밀어 올린다
    for (let i = 0; i < 30 && this.col.hit(p.pos.x, p.pos.y + 0.02, p.pos.z, p.r, p.h); i++) p.pos.y += 0.5;
    sfx.bat(); this.fx.burst(p.pos.x, p.pos.y + 0.8, p.pos.z, '#2a2238', 18, 4, 0.2);
  }
  // 입력한 방향으로만 난다. 아무것도 누르지 않으면 제자리에 떠 있다.
  fly(dt) {
    const p = this.p, a = this.input.axis(), g = this.input.gyroSteer(), H = this.input.held;
    this.camYaw -= g.x * BAT.turn * dt; // 폰을 좌우로 기울이면 방향 전환
    const x = a.x, y = clamp(a.y - g.y, -1, 1), up = (H.has('jump') ? 1 : 0) - (H.has('dash') ? 1 : 0), s = Math.sin(this.camYaw), c = Math.cos(this.camYaw);
    // 위나 아래를 보면서 전진하면 그쪽으로 오르내린다. 정면 근처에서는 높이를 유지한다.
    const v = this.camPitch + 0.2, tilt = clamp(Math.sign(v) * Math.max(0, Math.abs(v) - 0.16) * 1.3, -1.1, 1.1), sp = BAT.speed * (p.carry ? 0.8 : 1), f = y * Math.cos(tilt);
    let wx = (x * c - f * s) * sp, wz = (-x * s - f * c) * sp, wy = y * Math.sin(tilt) * sp + up * BAT.lift; if (p.pos.y > 40) wy = Math.min(wy, 0);
    const k = 1 - Math.exp(-(x || y || up ? 6 : 8) * dt); p.vel.x += (wx - p.vel.x) * k; p.vel.y += (wy - p.vel.y) * k; p.vel.z += (wz - p.vel.z) * k;
    if (p.vel.length() < 0.05) p.vel.set(0, 0, 0);
    const y0 = p.pos.y, h = Math.hypot(p.vel.x, p.vel.z);
    if (this.slide(p, p.vel.x * dt, p.vel.y * dt, p.vel.z * dt, false) && h > 7) { if (!this.bumpT || this.time - this.bumpT > 0.5) { this.shake = 0.2; sfx.hit(); this.bumpT = this.time; } p.vel.x *= 0.3; p.vel.z *= 0.3; }
    if (p.pos.y < 0.5) p.pos.y = Math.max(0.5, Math.min(y0, 0.5));
    const want = h > 1 ? yawOf(p.vel.x, p.vel.z) : this.camYaw, dy = ang(want - p.yaw); p.yaw += dy * (1 - Math.exp(-8 * dt));
    p.roll = lerp(p.roll, clamp(g.x * 0.8 - dy * 0.9, -1, 1), 1 - Math.exp(-7 * dt)); p.pitch = lerp(p.pitch, clamp(p.vel.y / BAT.speed, -0.8, 0.8) - h * 0.012, 1 - Math.exp(-6 * dt));
    p.blood -= (P.blood / BAT.duration) * dt;
    if (this.time - (this.flapT || 0) > 0.33) { this.flapT = this.time; sfx.flap(); }
    if (p.blood <= 0) { p.blood = 0; this.unbat(); this.say('혈액이 바닥나 사람 모습으로 돌아왔습니다.'); }
    for (const q of ['attack', 'dash', 'jump']) this.input.take(q);
  }
  walk(dt) {
    const stuck = this.vs && (this.vs.freeze > 0 || this.vs.down > 0); if (stuck) this.input.pressed.clear(); const p = this.p, a = stuck ? { x: 0, y: 0 } : this.input.axis(), m = Math.hypot(a.x, a.y), s = Math.sin(this.camYaw), c = Math.cos(this.camYaw);
    const wx = a.x * c - a.y * s, wz = -a.x * s - a.y * c, feeding = p.feedT > 0;
    if (this.input.take('dash') && p.dashCd <= 0 && !feeding) {
      if (p.carry) this.drop();
      p.dashT = P.dashTime; p.dashCd = P.dashCooldown; p.inv = Math.max(p.inv, P.dashTime + 0.06);
      const l = m > 0.1; p.dx = l ? wx / m : -Math.sin(p.yaw); p.dz = l ? wz / m : -Math.cos(p.yaw); sfx.dash(); this.fx.burst(p.pos.x, p.pos.y + 0.6, p.pos.z, '#7a1732', 8, 2);
    }
    if (this.input.take('jump') && p.ground && !feeding) { p.vel.y = P.jump; p.ground = false; sfx.jump(); }
    const hit = this.input.take('attack');
    if (this.hunt) { if ((hit || (this.hunt.gun && this.input.held.has('attack') && !stuck)) && p.atkCd <= 0) this.hunt.attack(); }
    else if (hit && p.atkCd <= 0 && !p.carry && !feeding) this.claw();
    let vx = 0, vz = 0;
    if (p.dashT > 0) { p.dashT -= dt; vx = p.dx * P.dashSpeed; vz = p.dz * P.dashSpeed; p.vel.y = 0; p.mx = vx * 0.3; p.mz = vz * 0.3; }
    else if (!feeding) {
      const sp = P.walk * (p.carry ? P.carryMul : 1) * (p.atkT < 0.2 ? (this.vs ? 0.65 : 0.45) : 1) * (this.vs?.haste > performance.now() ? 1.3 : 1), ac = 1 - Math.exp(-(p.ground ? (m > 0.1 ? 17 : 24) : 11) * dt);
      p.mx += (wx * sp - p.mx) * ac; p.mz += (wz * sp - p.mz) * ac; if (m < 0.1 && Math.hypot(p.mx, p.mz) < 0.15) p.mx = p.mz = 0; vx = p.mx; vz = p.mz; // 가속과 감속
      if (m > 0.1 && p.atkT > 0.25) p.yaw = turnTo(p.yaw, yawOf(wx, wz), 13 * dt);
      p.vel.y -= P.gravity * dt;
    } else p.mx = p.mz = 0;
    p.walkT += Math.hypot(vx, vz) * dt * 1.7; p.moving = Math.hypot(vx, vz) > 0.5;
    p.landed = false; const vy = p.vel.y; this.slide(p, vx * dt, p.vel.y * dt, vz * dt);
    p.ground = p.landed; if (p.landed) { if (vy < -14) { this.shake = 0.3; this.fx.burst(p.pos.x, p.pos.y, p.pos.z, '#7d7890', 10, 3); } p.vel.y = Math.max(p.vel.y, -1); if (p.vel.y < 0) p.vel.y = -1; }
  }
  claw() {
    const p = this.p; if (this.vs) this.vs.atk++; p.atkCd = P.clawCooldown; p.atkT = 0; p.side *= -1; sfx.slash();
    const foes = this.npcs.filter((n) => n.kind !== 'citizen' && n.kind !== 'ally' && !n.dead && !n.out && n.pos.distanceTo(p.pos) < 5).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
    p.yaw = foes[0] ? yawOf(foes[0].pos.x - p.pos.x, foes[0].pos.z - p.pos.z) : p.moving ? p.yaw : this.camYaw; this.vs?.lunge(foes[0]); // 가까운 적 자동 조준
    this.slash.visible = true; this.slash.position.set(p.pos.x, p.pos.y + 1.1, p.pos.z); this.slash.rotation.set(-Math.PI / 2 + 0.22, p.yaw, 0.35 * p.side); this.slash.material.uniforms.side.value = p.side; this.slash.material.uniforms.k.value = 0;
    for (const n of foes) {
      const dx = n.pos.x - p.pos.x, dz = n.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > P.clawRange + (n.remote ? VS.reach : 0) || Math.abs(ang(yawOf(dx, dz) - p.yaw)) > 1.1) continue;
      if (n.remote) { p.blood = Math.min(P.blood, p.blood + P.clawBlood); this.vs.hit(n, VS.claw); continue; }
      if (this.mini && n.kind === 'hunter') { this.duel(n, n.state === 'walk'); return; }
      n.hp -= P.clawDamage; n.hitT = 0.18; n.kx = (dx / (d || 1)) * 7; n.kz = (dz / (d || 1)) * 7; p.blood = Math.min(P.blood, p.blood + P.clawBlood);
      this.stop = 0.055; this.shake = 0.18; sfx.hit(); buzz(20); this.fx.burst(n.pos.x, n.pos.y + 1.2, n.pos.z, '#c3183a', 9, 4);
      if (n.kind === 'hunter' && n.state === 'walk') this.alert(n);
      if (n.hp <= 0) this.kill(n);
    }
  }
  kill(n) {
    n.dead = true; n.state = 'dead'; n.timer = 0; n.mark.visible = false; if (n.bar) n.bar.visible = false; if (n.halo) n.halo.visible = false; this.kills++;
    this.p.blood = P.blood; this.say(n.kind === 'hunter' ? '사냥꾼을 쓰러뜨렸습니다. 혈액이 가득 찼습니다.' : '은십자가의 빛이 꺼졌습니다. 혈액이 가득 찼습니다.');
  }

  /* ---------- 납치와 흡혈 ---------- */
  nearest() {
    const p = this.p; let b = null, bd = FEED.range + (p.fly ? 1.2 : 0);
    for (const n of this.npcs) if (n.kind === 'citizen' && !n.dead && n.state !== 'held') { const d = Math.hypot(n.pos.x - p.pos.x, n.pos.z - p.pos.z), y = Math.abs(n.pos.y - p.pos.y); if (d < bd && y < (p.fly ? 2.6 : 1.8)) { bd = d; b = n; } }
    return b;
  }
  drop() { const n = this.p.carry; if (!n) return; this.p.carry = null; this.p.feedT = 0; n.state = 'fall'; n.vy = 0; n.timer = 0; }
  feed(dt) {
    const p = this.p, tap = this.input.take('feed'), hold = this.input.held.has('feed');
    this.target = p.carry ? null : this.nearest();
    if (tap && !p.carry && this.target) {
      p.carry = this.target; this.target.state = 'held'; this.target.mark.visible = false; sfx.grab(); buzz(25); this.needUp = true;
      this.tip('carry', '납치 성공! 어두운 곳으로 옮긴 뒤 [흡혈]을 길게 누르세요. 불빛 아래면 들킵니다.', 5);
    }
    if (!hold) this.needUp = false;
    if (p.carry && hold && !this.needUp && !p.fly && p.ground) {
      if (p.feedT === 0) { this.gulp = 0; if (this.inLight(p.pos)) { sfx.scream(); this.noise(p.pos, 45); this.say('불빛 아래에서 들켰습니다!', 2.2, true); } }
      p.feedT += dt; if ((this.gulp -= dt) <= 0) { this.gulp = 0.38; sfx.gulp(); buzz(15); this.fx.burst(p.pos.x - Math.sin(p.yaw) * 0.5, p.pos.y + 1.5, p.pos.z - Math.cos(p.yaw) * 0.5, '#d01a3c', 4, 2, 0.1); }
      if (p.feedT >= FEED.time) this.fedOne();
    } else p.feedT = 0;
  }
  fedOne() {
    const p = this.p, n = p.carry; p.carry = null; p.feedT = 0; this.needUp = true; n.dead = true; n.state = 'dead'; n.timer = 0; n.vy = 0;
    this.fed++; if (this.vs) this.vs.fedOne(n.pos); p.hp = Math.min(P.hp, p.hp + FEED.hp); p.blood = Math.min(P.blood, p.blood + FEED.blood);
    if (this.fed === this.st.goal) { this.open = true; this.coffin.beam.visible = true; sfx.bell(3); this.say('관이 열렸습니다. 해가 뜨기 전에 돌아가세요. 더 마시면 추가 점수입니다.', 5); }
    else if (this.fed < this.st.goal) this.say(`흡혈 완료. ${this.st.goal - this.fed}명 남았습니다.`);
    else this.say('추가 흡혈! 이제 돌아갈 시간을 확인하세요.');
  }

  /* ---------- NPC ---------- */
  noise(pos, rad) { if (this.vs) this.vs.scream(pos); for (const n of this.npcs) if (n.kind === 'hunter' && !n.dead && n.pos.distanceTo(pos) < rad) { if (n.state === 'walk') this.alert(n); n.last = pos.clone(); } }
  alert(n) { n.state = 'chase'; n.timer = 0; n.last = this.p.pos.clone(); sfx.alert(); this.tip('hunter', this.mini ? '사냥꾼이 쫓아옵니다! 붙잡히면 대결이 시작됩니다. 어둠 속에서 기습하면 유리합니다.' : '사냥꾼이 쫓아옵니다! 머리 위 표시가 붉어지면 대시로 피하고 반격하세요.', 4.5); }
  sees(n, dist, fov) {
    const p = this.p, dx = p.pos.x - n.pos.x, dz = p.pos.z - n.pos.z, d = Math.hypot(dx, dz);
    if (d > dist || Math.abs(ang(yawOf(dx, dz) - n.yaw)) > fov) return false;
    return this.col.clear(this.eye(n), this.eye(p, p.fly ? 0.4 : 1.4));
  }
  nextNode(n, toward) {
    const w = this.world; if (toward) return w.next(n.node, w.nearest(toward.x, toward.z));
    let opts = w.beside(n.node, true); if (!opts.length) return n.node;
    const o = opts.filter((q) => !n.prev || q[0] !== n.prev[0] || q[1] !== n.prev[1]);
    return (o.length ? o : opts)[Math.floor(Math.random() * (o.length || opts.length))];
  }
  go(n, x, z, sp, dt) {
    const dx = x - n.pos.x, dz = z - n.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.6) return true;
    sp = n.sp = (n.sp || 0) + (sp - (n.sp || 0)) * (1 - Math.exp(-9 * dt)); // 서서히 빨라진다
    n.yaw = turnTo(n.yaw, yawOf(dx, dz), 7 * dt);
    let mx = dx / d, mz = dz / d; n.free = false;
    if (n.stuck > 0) { n.stuck -= dt; const s = n.sSide || 1; [mx, mz] = [mx * 0.2 - mz * s, mz * 0.2 + mx * s]; }
    if (this.slide(n, mx * sp * dt, 0, mz * sp * dt)) {
      // 턱을 만나면 뛰어오른다
      if (n.landed) { const ax = n.pos.x + mx * 0.35, az = n.pos.z + mz * 0.35, b = this.col.hit(ax, n.pos.y + 0.1, az, n.r, 0.9), up = b ? b.y1 - n.pos.y : 9; if (up > 0.9 && up < 1.65 && !this.col.hit(ax, b.y1 + 0.05, az, n.r, n.h)) { n.vy = 8.4; n.pos.y += 0.03; n.t += sp * dt * 1.8; n.moving = true; return false; } }
      else if (n.vy > 0) { n.moving = true; return false; }
    }
    else n.free = true;
    if (!n.free && n.stuck <= 0) { n.stuck = 0.5; n.sSide = n.sSide === 1 ? -1 : 1; }
    n.t += sp * dt * 1.8; n.moving = true; return false;
  }
  roam(n, sp, dt, toward) {
    if (n.wait > 0 && !toward) { n.wait -= dt; return; }
    // 두 칸 옆에서 밀려났다면 가장 가까운 교차로부터 다시 시작
    if (this.go(n, n.node[0] + n.off, n.node[1] + n.off * 0.7, sp, dt)) { const nx = this.nextNode(n, toward); n.prev = n.node; n.node = nx; if (!toward && Math.random() < 0.3) n.wait = 1 + Math.random() * 3; }
  }
  snap(n) { n.node = this.world.nearest(n.pos.x, n.pos.z); n.prev = null; }
  // 같은 높이의 땅이면 곧장, 아니면 길(디딤돌)을 따라가야 한다
  sameLv(a, b) { return Math.abs((this.world.h(a.x, a.z) ?? 0) - (this.world.h(b.x, b.z) ?? 0)) < 1.7; }
  npc(n, dt) {
    if (n.remote) { this.vs.puppet(n, dt); return; }
    if (n.state === 'bat' && !n.dead) { this.hunt.batMove(n, dt); return; }
    const p = this.p, m = n.m; n.moving = false; n.timer += dt; n.hitT -= dt;
    const d = Math.hypot(p.pos.x - n.pos.x, p.pos.z - n.pos.z);
    if (n.kx || n.kz) { this.slide(n, n.kx * dt, 0, n.kz * dt); const k = Math.exp(-9 * dt); n.kx *= k; n.kz *= k; if (Math.hypot(n.kx, n.kz) < 0.2) n.kx = n.kz = 0; }
    if (n.state === 'held') {
      const f = p.fly ? 0 : 0.62; n.pos.set(p.pos.x - Math.sin(p.yaw) * f, p.fly ? p.pos.y - 1.7 : p.pos.y + 0.12, p.pos.z - Math.cos(p.yaw) * f); n.yaw = p.yaw;
      m.armL.rotation.x = m.armR.rotation.x = p.feedT > 0 ? 0.2 : 2.4 + Math.sin(this.time * 14) * 0.4; m.legL.rotation.x = Math.sin(this.time * 12) * (p.feedT > 0 ? 0.1 : 0.5); m.legR.rotation.x = -m.legL.rotation.x; m.head.rotation.z = p.feedT > 0 ? 0.6 : 0;
      m.g.position.copy(n.pos); m.g.rotation.y = n.yaw; m.g.visible = !(p.fly && p.pos.y < 1.2); return;
    }
    m.g.visible = d < 78; // 안개 너머는 그리지 않는다
    // 낙하
    n.vy -= 20 * dt; n.landed = false; this.slide(n, 0, n.vy * dt, 0); if (n.landed) n.vy = 0;
    if (n.dead) {
      m.b.rotation.x = Math.min(Math.PI / 2, m.b.rotation.x + dt * 5); m.b.position.y = 0.2; m.head.rotation.z = 0;
      if (n.timer > 3) { this.fx.burst(n.pos.x, n.pos.y + 0.3, n.pos.z, '#4a4458', 16, 2.5, 0.2); this.level.remove(m.g); n.gone = true; }
      m.g.position.copy(n.pos); return;
    }
    if (n.kind === 'citizen') {
      if (this.hunt && n.state === 'walk') { this.roam(n, 1.9, dt); }
      else if (n.state === 'fall') { if (n.landed) { n.state = 'flee'; n.timer = 0; this.snap(n); sfx.scream(); this.noise(n.pos, 30); } }
      else if (n.state === 'walk') {
        this.roam(n, 1.9, dt);
        const scary = p.carry || p.feedT > 0;
        if (!p.fly && ((scary && this.sees(n, 14, 1.1)) || (d < (this.inLight(p.pos) ? 7 : 4.2) && this.sees(n, 7, 0.95)))) { n.state = 'flee'; n.timer = 0; this.snap(n); sfx.scream(); this.noise(n.pos, 34); }
      } else if (n.state === 'flee') {
        const f = (n.from || p).pos, ax = n.pos.x + (n.pos.x - f.x) * 4, az = n.pos.z + (n.pos.z - f.z) * 4; this.roam(n, 4.6, dt, { x: ax, z: az });
        if (n.timer > 7) { n.state = 'walk'; n.wait = 0.5; }
      }
      n.mark.visible = !this.hunt && d < 46 && !p.carry; n.mark.material.color.set(n.state === 'flee' ? 0xffd23f : 0xff3350); const k = clamp(d / 22, 0.8, 1.9) * 0.3; n.mark.scale.set(k, k, 1);
      if (n === this.target) n.mark.scale.multiplyScalar(1.7);
    } else if (n.kind === 'hunter') this.hunter(n, d, dt);
    else if (n.kind === 'mate') this.hunt.mateAI(n, dt);
    else if (this.hunt) this.hunt.foeAI(n, dt);
    else {
      const saw = d < PRIEST.crossRange * 0.8 && this.sees(n, PRIEST.crossRange * 0.8, 1.2);
      if (saw) n.yaw = turnTo(n.yaw, yawOf(p.pos.x - n.pos.x, p.pos.z - n.pos.z), 1.5 * dt); else this.roam(n, PRIEST.walk, dt);
      n.halo.material.opacity = 0.45 + Math.sin(this.time * 5) * 0.15;
    }
    const lift = n.kind === 'citizen' && n.state === 'flee';
    if (n.kind === 'priest') { const s = n.moving ? Math.sin(n.t) * 0.4 : 0; m.legL.rotation.x = s; m.legR.rotation.x = -s; m.b.position.y = Math.abs(s) * 0.05; }
    else { swing(m, n.t, n.moving ? (lift ? 0.9 : 0.55) : 0); if (lift) m.armL.rotation.x = m.armR.rotation.x = 2.7; if (n.arm !== undefined) { m.armR.rotation.x = n.arm; m.armR.low.rotation.x = 0.1; if (n.kind === 'vampire' || n.kind === 'thrall') m.armL.rotation.x = n.arm * 0.7; } }
    if (n.bar) { n.bar.visible = n.hp < n.max; this.gauge(n); }
    m.g.position.copy(n.pos); m.g.rotation.y = n.yaw;
    const red = n.hitT > 0 ? 1.12 : n.state === 'windup' ? 1 + Math.sin(this.time * 40) * 0.05 : 1; m.g.scale.setScalar(red);
  }
  // 머리 위 체력: 왼쪽부터 차 있고, 줄어든 만큼 어두운 바탕이 보인다
  gauge(n, k = 1) {
    const w = 1.1 * k, f = clamp(n.hp / n.max, 0, 1), b = n.bar;
    if (!n.back) { n.back = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0b0a16, fog: false, depthWrite: false, transparent: true, opacity: 0.85 })); n.back.position.copy(b.position); n.back.renderOrder = 1; b.renderOrder = 2; b.parent.add(n.back); }
    n.back.visible = b.visible; n.back.scale.set(w + 0.07 * k, 0.18 * k, 1); b.scale.set(Math.max(0.001, w * f), 0.11 * k, 1); b.center.set(0.5 / Math.max(0.001, f), 0.5);
  }
  hunter(n, d, dt) {
    const p = this.p, near = Math.abs(p.pos.y - n.pos.y) < 1.6; n.arm = undefined; n.mark.visible = n.state !== 'walk'; n.mark.material.color.set(n.state === 'windup' ? 0xff2038 : 0xffd23f);
    n.mark.scale.setScalar(n.state === 'windup' ? 0.5 : 0.32);
    const sight = p.fly ? 11 : this.inLight(p.pos) ? H.sightLit : H.sight;
    if (n.state === 'walk') { this.roam(n, H.walk, dt); if (this.sees(n, sight, 1.0)) this.alert(n); return; }
    if (n.state === 'chase') {
      const saw = this.sees(n, sight * 1.3, 3.2); if (saw) { n.last = p.pos.clone(); n.timer = 0; }
      if (n.timer > H.lose) { n.state = 'walk'; n.nav = false; this.snap(n); return; }
      if (this.mini && saw && d < H.range && near) { if (p.inv <= 0 && !p.fly) this.duel(n, false); return; }
      if (saw && d < H.range - 0.5 && near) { n.state = 'windup'; n.timer = 0; return; }
      if (saw && this.sameLv(n.pos, p.pos)) { n.nav = false; if (d > 1.3) this.go(n, p.pos.x, p.pos.z, H.chase * this.st.hunterSpeed, dt); }
      else { if (!n.nav) { n.nav = true; this.snap(n); } if (Math.hypot(n.last.x - n.pos.x, n.last.z - n.pos.z) < 11 && this.sameLv(n.pos, n.last)) this.go(n, n.last.x, n.last.z, H.chase * this.st.hunterSpeed, dt); else this.roam(n, H.chase * this.st.hunterSpeed, dt, n.last); }
      return;
    }
    if (n.state === 'windup') { // 예고 동작: 대시로 피할 시간
      n.arm = 2.6; n.yaw = turnTo(n.yaw, yawOf(p.pos.x - n.pos.x, p.pos.z - n.pos.z), 3 * dt);
      if (n.timer > H.windup) {
        n.state = 'recover'; n.timer = 0; sfx.slash(); n.kx = -Math.sin(n.yaw) * 6; n.kz = -Math.cos(n.yaw) * 6;
        const a = Math.abs(ang(yawOf(p.pos.x - n.pos.x, p.pos.z - n.pos.z) - n.yaw));
        if (d < H.range && near && a < 0.9 && p.inv <= 0) { const dark = !this.inLight(n.pos); this.hurt(H.damage * this.st.hunterDamage * (dark ? H.darkMul : 1), n, '사냥꾼의 말뚝에 쓰러졌습니다.'); }
      }
      return;
    }
    n.arm = 1.5; if (n.timer > H.recover) { n.state = 'chase'; n.timer = 0; }
  }
  hurt(v, n, why) {
    const p = this.p; p.hp -= v; p.inv = 0.7; this.hurtI = 1; this.shake = 0.5; this.stop = 0.07; this.lastHit = why; sfx.hurt(); buzz(80); this.fx.burst(p.pos.x, p.pos.y + 1.1, p.pos.z, '#c3183a', 14, 5);
    const l = Math.hypot(p.pos.x - n.pos.x, p.pos.z - n.pos.z) || 1; p.dx = ((p.pos.x - n.pos.x) / l) * 0.45; p.dz = ((p.pos.z - n.pos.z) / l) * 0.45; p.dashT = 0.14; this.drop();
  }

  /* ---------- 미니게임 대결 (뱀파이어 쪽) ---------- */
  get mini() { return USE_MINIGAME && opt.combat === 'mini'; }
  duel(n, first) {
    if (this.mode !== 'play' || n.dead || this.p.fly) return; if (this.p.carry) this.drop();
    const lit = this.inLight(n.pos), notes = [[lit ? '사냥꾼이 불빛 아래 있음: 목표 +25%' : '어둠이 내 편: 목표 −15%', !lit]]; let f = lit ? DUEL.dark : DUEL.lit; if (first) { f *= DUEL.first; notes.push(['기습: 목표 −15%', true]); }
    this.mode = 'duel'; this.ui.duel({ side: 'vampire', me: '뱀파이어', foe: '사냥꾼', level: Math.min(3, this.si), factor: f, notes, winText: '사냥꾼을 쓰러뜨리고 혈액을 가득 채웁니다.', loseText: '상처를 입었습니다. 사냥꾼이 숨을 고르는 사이 달아나세요.' }, (won) => {
      this.mode = 'play'; const p = this.p; if (won) { n.hp = 0; this.fx.burst(n.pos.x, n.pos.y + 1.2, n.pos.z, '#c3183a', 26, 5); this.kill(n); p.inv = 1; } else { this.hurt(DUEL.loss, n, '사냥꾼과의 대결에서 졌습니다.'); p.inv = DUEL.safe; n.state = 'recover'; n.timer = -DUEL.safe; }
    });
  }

  /* ---------- 십자가, 햇빛 ---------- */
  dangers(dt) {
    if (this.hunt) { this.hurtI = Math.max(0, this.hurtI - dt * 2); this.crossI = 0; this.sunI = 0; const left = this.st.night - this.t; if (left < SUN.warnAt && !this.warned) { this.warned = true; sfx.bell(2); this.say(this.vs ? '곧 해가 뜹니다. 햇빛이 뱀파이어를 태웁니다!' : '곧 해가 뜹니다. 해가 뜨면 사냥감이 숨어 버립니다!', 4, true); } if (left <= 0 && !this.vs) this.finish(false, '해가 떠서 뱀파이어들이 모두 숨어 버렸습니다.'); if (this.p.hp < 30 && this.time - this.beat > 0.85) { this.beat = this.time; sfx.heart(); } return; }
    const p = this.p, q = new THREE.Vector3(); let on = 0;
    this.cam.updateMatrixWorld();
    for (const n of this.npcs) if (n.kind === 'priest' && !n.dead) {
      const a = v3(n.pos.x - Math.sin(n.yaw) * 0.62, n.pos.y + 1.4, n.pos.z - Math.cos(n.yaw) * 0.62), d = a.distanceTo(p.pos);
      if (d > PRIEST.crossRange) continue;
      if (Math.abs(ang(yawOf(p.pos.x - n.pos.x, p.pos.z - n.pos.z) - n.yaw)) > 1.7) continue; // 등 뒤는 안전
      q.copy(a).project(this.cam); if (q.z > 1 || Math.abs(q.x) > 0.92 || Math.abs(q.y) > 0.95) continue; // 화면(시야) 안에 있을 때만
      if (this.col.clear(this.eye(p, 1.4), a) && this.col.clear(this.cam.position, a)) on = Math.max(on, 1 - (d / PRIEST.crossRange) * 0.45);
    }
    this.crossI = lerp(this.crossI, on, 1 - Math.exp(-(on ? 7 : 4) * dt));
    if (on) { p.hp -= PRIEST.crossDamage * on * dt; this.lastHit = '은십자가의 빛에 타버렸습니다.'; if (this.time - (this.crT || 0) > 0.28) { this.crT = this.time; sfx.cross(); buzz(12); } this.tip('cross', '은십자가다! 시선을 돌리세요. 등 뒤에서는 공격할 수 있습니다.', 4); }
    const left = this.st.night - this.t; let burn = 0;
    if (left < SUN.warnAt && !this.warned) { this.warned = true; sfx.bell(2); this.say('곧 해가 뜹니다. 관으로 돌아가세요!', 4, true); }
    if (left <= 0) {
      if (!this.dawn) { this.dawn = true; this.say('해가 떴습니다! 그늘에 숨어 관까지 이동하세요.', 4, true); }
      const s = this.sunDir, e = this.eye(p, 1.2); if (this.col.ray(e.x, e.y, e.z, s.x, s.y, s.z, 120) >= 120) burn = 1;
      if (burn) { p.hp -= SUN.damage * dt; this.lastHit = '햇빛에 재가 되었습니다.'; this.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, '#ff9a3c', 1, 3, 0.16); if (this.time - (this.buT || 0) > 0.22) { this.buT = this.time; sfx.burn(); } }
    } else this.dawn = false;
    this.sunI = lerp(this.sunI, burn, 1 - Math.exp(-6 * dt)); this.hurtI = Math.max(0, this.hurtI - dt * 2);
    if (p.hp < 30 && this.time - this.beat > 0.85) { this.beat = this.time; sfx.heart(); }
  }
  coffinCheck(dt) {
    if (this.hunt) { if (this.vs) { this.lidT = clamp(this.lidT + (this.vs.opened ? dt : -dt), 0, 1); this.coffin.lid.position.x = this.lidT * 1.5; this.coffin.beam.material.uniforms.time.value = this.time; } return; }
    const c = this.world.coffin, p = this.p, d = Math.hypot(c.x - p.pos.x, c.z - p.pos.z);
    this.lidT = clamp(this.lidT + (this.open ? dt : -dt), 0, 1); this.coffin.lid.position.x = this.lidT * 1.5; this.coffin.lid.rotation.z = -this.lidT * 0.7; this.coffin.lid.position.y = 0.86 - this.lidT * 0.3;
    this.coffin.beam.material.uniforms.time.value = this.time;
    if (this.open && d < 2.4 && Math.abs(p.pos.y - c.y) < 3 && !p.carry) this.finish(true);
    else if (!this.open && d < 2.6 && this.t > 5) this.tip('shut', `관은 ${this.st.goal}명을 흡혈해야 열립니다.`, 3);
  }

  updateSky() {
    const k = clamp(this.t / this.st.night, 0, 1); let i = 0; while (i < SKY.length - 2 && k > SKY[i + 1][0]) i++;
    const a = SKY[i], b = SKY[i + 1], f = clamp((k - a[0]) / (b[0] - a[0]), 0, 1), u = this.shared.blockMat.uniforms, pu = this.shared.plantMat.uniforms;
    const top = this.skyU.a.value.lerpColors(a[1], b[1], f), low = this.skyU.b.value.lerpColors(a[2], b[2], f); u.sky.value.lerpColors(a[3], b[3], f);
    const day = this.day = clamp((k - 0.85) / 0.15, 0, 1), mk = clamp((0.92 - k) / 0.08, 0, 1), sk = clamp((k - 0.93) / 0.07, 0, 1);
    u.moonC.value.copy(MOONLIGHT).multiplyScalar(1.15 * mk); u.sunC.value.copy(SUNLIGHT).multiplyScalar(2.1 * sk); u.fogC.value.copy(low).multiplyScalar(0.8); this.scene.fog.color.copy(u.fogC.value);
    const lit = sk > 0 ? SUN_DIR : MOON_DIR; u.inD.value.copy(lit); u.inC.value.copy(sk > 0 ? SUNLIGHT : MOONLIGHT).multiplyScalar(sk > 0 ? sk : mk * 0.8); this.lit = lit;
    for (const c of ['sky', 'moonC', 'sunC', 'fogC']) pu[c].value.copy(u[c].value);
    this.stars.material.opacity = 1 - day; this.hemi.color.copy(u.sky.value).lerp(MOONLIGHT, 0.25 * (1 - day)); this.hemi.intensity = 2.5; this.sunL.color.copy(sk > 0 ? SUNLIGHT : MOONLIGHT); this.sunL.intensity = 0.001 + (sk > 0 ? sk * 4 : mk * 2.6); rim.value.copy(MOONLIGHT).lerp(SUNLIGHT, day);
    this.shared.flyMat.uniforms.k.value = 1 - day; this.shared.mistMat.color.copy(low).lerp(MOONLIGHT, 0.45 * (1 - day)); this.shared.halo.opacity = 0.34 * (1 - day * 0.7);
    this.clouds.material.color.copy(low).lerp(MOONLIGHT, 0.16 * (1 - day)).multiplyScalar(1.15); this.hills[0].material.color.copy(low).lerp(top, 0.3).multiplyScalar(0.72); this.hills[1].material.color.copy(low).lerp(top, 0.35).multiplyScalar(0.46);
    const el = lerp(-0.12, 0.42, day) + Math.max(0, this.t - this.st.night) * 0.004; this.sunDir = v3(Math.cos(el) * 0.92, Math.sin(el), -Math.cos(el) * 0.39).normalize();
    this.sun.position.copy(this.sunDir).multiplyScalar(260); this.sun.visible = day > 0; this.moon.position.copy(MOON_DIR).multiplyScalar(260); this.moon.position.y -= k * k * 190; this.moon.material.opacity = 1 - day * 0.8;
    for (const m of [this.sun, this.moon]) m.lookAt(this.sky.position);
  }
  // 움직이는 빛: 그림자 범위와 가까운 가로등이 주인공을 따라온다
  lights() {
    const p = this.p, t = this.time, L = this.sunL, step = 34 / 1024; let best = null, bd = 11;
    L.target.position.set(Math.round(p.pos.x / step) * step, p.pos.y, Math.round(p.pos.z / step) * step); L.position.copy(L.target.position).addScaledVector(this.lit, 45);
    for (const q of this.world.lamps) { const d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z); if (d < bd) { bd = d; best = q; } }
    if (best) this.lampL.position.set(best.x, best.y - 0.4, best.z); this.lampL.intensity = best ? 13 * (1 - bd / 11) * (0.95 + 0.05 * Math.sin(t * 9)) : 0;
    const U = this.shared.blockMat.uniforms.lan.value, list = this.hunt && this.mode !== 'menu' ? this.hunt.lamps() : []; if (this.hunt?.burstAt) list.unshift([this.hunt.burstAt.x, this.hunt.burstAt.y, this.hunt.burstAt.z, this.hunt.burstAt.t * 6]); else if (this.hunt?.flash) list.unshift([p.pos.x, p.pos.y + 1.4, p.pos.z, 2]);
    for (let i = 0; i < 3; i++) list[i] ? U[i].set(...list[i].slice(0, 3), list[i][3] * (0.94 + 0.06 * Math.sin(t * 11 + i * 2))) : U[i].set(0, -99, 0, 0);
    if (list.length && this.lampL.intensity < 7) { this.lampL.position.set(U[0].x, U[0].y + 0.7, U[0].z); this.lampL.intensity = 7 * Math.min(1.4, U[0].w); }
    this.shared.blockMat.uniforms.time.value = this.shared.plantMat.uniforms.time.value = this.shared.flyMat.uniforms.time.value = this.shared.snowMat.uniforms.time.value = t; this.shared.plantMat.uniforms.who.value.copy(p.pos); this.clouds.rotation.y = t * 0.004; animateWorld(this.world, t, this.shared.blockMat.uniforms.fogC.value);
  }

  /* ---------- 카메라, 자세, 화면 ---------- */
  placeCamera(dt) {
    const p = this.p, c = Math.cos(this.camPitch), f = v3(-Math.sin(this.camYaw) * c, Math.sin(this.camPitch), -Math.cos(this.camYaw) * c), e = this.eye(p, p.fly ? 1.1 : 2.45);
    if (this.hunt?.gun) { const s = Math.min(0.75, this.col.ray(e.x, e.y, e.z, Math.cos(this.camYaw), 0, -Math.sin(this.camYaw), 1.2) - 0.35); if (s > 0) { e.x += Math.cos(this.camYaw) * s; e.z -= Math.sin(this.camYaw) * s; } }
    const want = (p.fly ? 7 : p.carry ? 5 : 5.6) * opt.zoom, hit = this.col.ray(e.x, e.y, e.z, -f.x, -f.y, -f.z, want + 0.4) - 0.4;
    this.camD = hit < this.camD ? Math.max(0.6, hit) : lerp(this.camD, Math.min(want, hit), 1 - Math.exp(-5 * dt));
    this.cam.position.copy(e).addScaledVector(f, -this.camD); this.cam.position.y = Math.max(0.35, this.cam.position.y);
    if (this.shake > 0) { this.shake -= dt; const s = Math.max(0, this.shake) * 0.35; this.cam.position.x += (Math.random() - 0.5) * s; this.cam.position.y += (Math.random() - 0.5) * s; }
    this.cam.rotation.set(this.camPitch, this.camYaw, p.fly ? -p.roll * 0.22 : 0, 'YXZ'); this.sky.position.copy(this.cam.position);
  }
  pose(dt) {
    const p = this.p, b = p.body, t = p.bat; b.g.visible = !p.fly && this.camD > 1.1 && !(this.vs?.down > 0); t.g.visible = p.fly;
    if (p.fly) {
      t.g.position.copy(p.pos); t.g.position.y += 0.45; t.g.rotation.set(p.pitch * 0.8, p.yaw, -p.roll * 0.75, 'YXZ');
      const w = Math.sin(this.time * (p.pitch > 0.1 ? 24 : 17)) * (p.pitch < -0.35 ? 0.2 : 0.75); t.l.a.rotation.z = -w; t.r.a.rotation.z = w; t.l.b.rotation.z = -w * 0.7; t.r.b.rotation.z = w * 0.7;
    } else {
      const vy = p.vyaw ?? p.yaw; p.vyaw = vy + ang(p.yaw - vy) * (1 - Math.exp(-26 * dt)); b.g.position.copy(p.pos); b.g.rotation.y = p.vyaw; swing(b, p.walkT, p.moving && p.ground ? 0.75 : 0);
      if (!p.ground) { b.armL.rotation.z = -0.5; b.armR.rotation.z = 0.5; } else b.armL.rotation.z = b.armR.rotation.z = 0;
      if (this.hunt) this.hunt.pose(b);
      else if (p.atkT < 0.22) { const a = p.side > 0 ? b.armR : b.armL; a.rotation.x = 2.4 - (p.atkT / 0.22) * 2; a.low.rotation.x = 0.1; b.b.rotation.y = p.side * (0.45 - (p.atkT / 0.22) * 0.9); }
      if (p.carry) { b.armL.rotation.x = b.armR.rotation.x = 1.3; b.armL.low.rotation.x = b.armR.low.rotation.x = 0.3; }
      b.head.rotation.x = p.feedT > 0 ? -0.35 + Math.sin(this.time * 9) * 0.08 : 0;
      b.cape.low.rotation.x = b.cape.rotation.x * 0.55 + (p.moving ? Math.sin(this.time * 11 - 1) * 0.12 : Math.sin(this.time * 1.7) * 0.04);
      b.b.rotation.x = p.dashT > 0 ? -0.35 : p.moving && p.ground ? -0.09 : 0; if (!p.ground) { b.legL.rotation.x = 0.5; b.legL.low.rotation.x = -0.9; b.legR.rotation.x = -0.15; b.legR.low.rotation.x = -0.5; } b.cape.rotation.x = lerp(b.cape.rotation.x, p.dashT > 0 ? 1.2 : !p.ground ? 1 : p.moving ? 0.5 + Math.sin(this.time * 9) * 0.07 : 0.07, 1 - Math.exp(-9 * dt));
      soften(b, dt, p.atkT < 0.24 || p.dashT > 0 ? 36 : 22);
      b.g.visible = b.g.visible && !(p.inv > 0 && p.dashT <= 0 && Math.sin(this.time * 45) > 0.3);
    }
    if (this.slash.visible) { const k = p.atkT / 0.24; this.slash.material.uniforms.k.value = k; this.slash.scale.setScalar(0.95 + k * 0.2); if (k >= 1) this.slash.visible = false; }
  }
  hud() {
    const p = this.p, w = this.hunt ? this.hunt.trace || { x: p.pos.x, z: p.pos.z } : this.world.coffin, c = v3(w.x, (w.y ?? this.world.h(w.x, w.z) ?? 0) + 1.6, w.z), d = Math.hypot(w.x - p.pos.x, w.z - p.pos.z), v = c.clone().applyMatrix4(this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert()), q = c.project(this.cam);
    let x = q.x, y = q.y; if (v.z > 0) { x = x > 0 ? -1 : 1; y = 0; }
    const S = { hpN: Math.max(0, Math.ceil(p.hp)), hp: clamp(p.hp / P.hp, 0, 1), blood: p.blood / P.blood, k: clamp(this.t / this.st.night, 0, 1), left: this.st.night - this.t, fed: this.fed, goal: this.st.goal, open: this.open, fly: p.fly, carry: !!p.carry, target: !!this.target, lit: this.inLight(p.pos), feed: p.feedT / FEED.time, dash: p.dashCd <= 0,
      cross: this.crossI, hurt: this.hurtI, sun: this.sunI, mx: clamp((x + 1) / 2, 0.07, 0.93), my: clamp((1 - y) / 2, 0.24, 0.6), dist: Math.round(d), inside: d < 3 }; if (this.vs) { const m = Math.max(0, Math.ceil(S.left)); S.text = this.vs.text(S.left, `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`); S.ping = this.vs.net.ping; const r = this.vs.rival; S.foe = r && { name: this.vs.side === 'hunter' ? '상대 뱀파이어' : '상대 사냥꾼', n: Math.max(0, Math.ceil(r.out ? 0 : r.hp)), k: r.out ? 0 : clamp(r.hp / r.max, 0, 1), hit: r.hitT > 0 }; } this.ui.hud(this.hunt ? this.hunt.hud(S) : S);
  }
  finish(win, why) {
    if (this.mode !== 'play') return; if (this.vs) this.vs.over(win, why); this.mode = 'over'; this.won = win; this.overT = 0; const p = this.p; if (p.carry) this.drop();
    p.fly = false; p.bat.g.visible = false; p.body.g.visible = !!(this.hunt && win);
    if (win) sfx.win(); else { sfx.lose(); buzz(250); this.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, '#3a3344', 50, 5, 0.22); this.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, '#c3183a', 20, 5); }
    const left = Math.max(0, this.st.night - this.t), extra = Math.max(0, this.fed - this.st.goal);
    this.result = { win, why, left, fed: this.fed, extra, kills: this.kills, hp: Math.max(0, Math.round(p.hp)), score: win ? Math.round(1000 + left * 10 + extra * 500 + this.kills * 300 + p.hp * 5) : 0, stage: this.si, ...(this.hunt ? { hunt: true, ...this.hunt.result(win) } : {}) };
    if (this.vs) { const v = this.vs, h = v.side === 'hunter'; Object.assign(this.result, { vs: true, left: v.left, rows: [['내 진영', h ? '사냥꾼' : '뱀파이어'], ['뱀파이어의 흡혈', `${h ? v.fed || 0 : this.fed}/${VS.goal}명`], ['사냥꾼이 쓰러진 횟수', `${v.downs}번`], ['밤이 지난 시간', `${Math.floor(this.t / 60)}분 ${Math.floor(this.t % 60)}초`]] }); }
  }
  outro(dt) {
    this.overT += dt;
    if (this.won && !this.hunt) { this.lidT = Math.max(0, this.lidT - dt * 1.2); this.coffin.lid.position.x = this.lidT * 1.5; this.coffin.lid.rotation.z = -this.lidT * 0.7; this.coffin.lid.position.y = 0.86 - this.lidT * 0.3; }
    if (this.overT > 1.5 && this.result) { const r = this.result; this.result = null; this.ui.end(r); }
  }
}
