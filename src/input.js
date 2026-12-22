import * as THREE from 'three';
import { GYRO, ZOOM } from './config.js';

const load = () => { try { return JSON.parse(localStorage.getItem('vampire-opt')) || {}; } catch { return {}; } };
export const opt = { gyro: true, sens: 1, mouse: 1, invert: false, sound: true, music: 0.6, combat: 'action', quality: 'auto', zoom: 1, ...load() };
export const saveOpt = () => { try { localStorage.setItem('vampire-opt', JSON.stringify(opt)); } catch { /* 저장 불가 환경 */ } };

const D = Math.PI / 180;
export class Input {
  constructor(stage, stick, knob) {
    this.move = { x: 0, y: 0 }; this.lookX = 0; this.lookY = 0;
    this.pressed = new Set(); this.held = new Set(); this.keys = new Set();
    this.gyroOk = false; this.up = null; this.base = { tilt: 0, roll: 0 }; this.steer = { x: 0, y: 0 };
    this.q = new THREE.Quaternion(); this.last = null;
    this.bindTouch(stage, stick, knob); this.bindKeys(); this.bindMouse(stage);
  }
  // 값이 클수록 멀리서 본다. 저장은 손을 멈춘 뒤 한 번만.
  zoomBy(k) { opt.zoom = Math.max(ZOOM.min, Math.min(ZOOM.max, opt.zoom * k)); clearTimeout(this.zoomT); this.zoomT = setTimeout(saveOpt, 400); }
  zoomTick(dt) {
    for (const [n, s] of [['zin', -1], ['zout', 1]]) { if (this.take(n)) this.zoomBy(1 + s * ZOOM.step); else if (this.held.has(n)) this.zoomBy(Math.exp(s * ZOOM.speed * dt)); }
  }
  reset() { this.pressed.clear(); this.held.clear(); this.keys.clear(); this.move.x = this.move.y = 0; this.lookX = this.lookY = 0; }

  /* ---------- PC 마우스 시점 ---------- */
  // 커서를 화면에 고정해 FPS처럼 움직이는 대로 시선이 돈다. 고정할 수 없는 환경에서는 드래그로 돌린다.
  bindMouse(el) {
    this.stage = el; this.locked = false; this.clickAt = -1e9; this.freeAt = -1e9; this.lockFail = 0; this.want = false;
    this.mouse = !!el.requestPointerLock && matchMedia('(hover:hover) and (pointer:fine)').matches;
    addEventListener('click', () => { this.clickAt = performance.now(); }, true);
    document.addEventListener('pointerlockchange', () => {
      const on = document.pointerLockElement === el; if (on === this.locked) return; this.locked = on; this.held.delete('attack');
      if (on) { this.lockFail = 0; this.releaseLook(); if (!this.want) document.exitPointerLock(); } else { this.freeAt = performance.now(); if (this.want) this.onUnlock?.(); }
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked || Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return; // 일부 브라우저가 가끔 보내는 튀는 값은 버린다
      this.lookX -= e.movementX * 0.0024 * opt.mouse; this.lookY -= e.movementY * 0.0021 * opt.mouse;
    });
    document.addEventListener('mousedown', (e) => { if (!this.locked || e.button) return; e.preventDefault(); this.pressed.add('attack'); this.held.add('attack'); });
    document.addEventListener('mouseup', (e) => { if (this.locked && !e.button) this.held.delete('attack'); });
  }
  async lock() {
    if (!this.mouse || this.locked || this.locking) return; this.locking = true; this.lockTry = performance.now();
    try { await this.stage.requestPointerLock(); } catch { this.lockFail++; } this.locking = false;
  }
  // 매 프레임: 플레이 중이면 고정하고, 메뉴가 뜨면 푼다. 안내가 필요하면 true
  mouseTick(want) {
    if (!this.mouse) return false; this.want = want; if (!want) { if (this.locked) document.exitPointerLock(); return false; }
    const now = performance.now(); if (!this.locked && now - this.clickAt < 4000 && now - (this.lockTry || -1e9) > 400) this.lock();
    return !this.locked && this.lockFail < 12 && now - this.clickAt > 1500;
  }

  bindTouch(el, stick, knob) {
    let js = null, look = null, pin = null; const R = 52;
    const show = (x, y) => { stick.style.transform = `translate(${x}px,${y}px)`; stick.classList.add('on'); };
    const release = () => { js = null; this.move.x = this.move.y = 0; stick.classList.remove('on'); knob.style.transform = ''; };
    this.releaseStick = release; this.releaseLook = () => { look = pin = null; };
    el.addEventListener('pointerdown', (e) => {
      const touch = e.pointerType !== 'mouse'; if (!touch && this.locked) return;
      if (touch && !js && e.clientX < innerWidth * 0.45) { js = { id: e.pointerId, x: e.clientX, y: e.clientY }; show(js.x, js.y); }
      else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      else if (touch && !pin) pin = { id: e.pointerId, x: e.clientX, y: e.clientY }; // 오른쪽에 두 번째 손가락 → 벌려서 확대
      try { el.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ }
    });
    el.addEventListener('pointermove', (e) => {
      if (js && e.pointerId === js.id) {
        let dx = e.clientX - js.x, dy = e.clientY - js.y; const l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        knob.style.transform = `translate(${dx}px,${dy}px)`; this.move.x = dx / R; this.move.y = -dy / R;
      } else if (pin && look && (e.pointerId === pin.id || e.pointerId === look.id)) {
        const q = e.pointerId === pin.id ? pin : look, d0 = Math.hypot(pin.x - look.x, pin.y - look.y); q.x = e.clientX; q.y = e.clientY;
        const d1 = Math.hypot(pin.x - look.x, pin.y - look.y); if (d0 > 12 && d1 > 12) this.zoomBy(d0 / d1);
      } else if (look && e.pointerId === look.id) {
        this.lookX -= (e.clientX - look.x) * 0.0062; this.lookY -= (e.clientY - look.y) * 0.005; look.x = e.clientX; look.y = e.clientY;
      }
    });
    const end = (e) => { if (js && e.pointerId === js.id) release(); if (pin && e.pointerId === pin.id) pin = null; else if (look && e.pointerId === look.id) { look = pin; pin = null; } };
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.002)); }, { passive: false });
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  bindButton(el, name) {
    const up = () => { this.held.delete(name); el.classList.remove('down'); };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.pressed.add(name); this.held.add(name); el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch { /* */ } });
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  bindKeys() {
    const map = { KeyE: 'attack', Space: 'jump', ShiftLeft: 'dash', Equal: 'zin', NumpadAdd: 'zin', Minus: 'zout', NumpadSubtract: 'zout', Escape: 'pause' };
    // 스킬은 숫자키 1~4 (숫자패드 포함)
    ['dash', 'bat', 'feed', 'cross'].forEach((n, i) => { map['Digit' + (i + 1)] = map['Numpad' + (i + 1)] = n; });
    addEventListener('keydown', (e) => { if (map[e.code]) { if (!e.repeat) this.pressed.add(map[e.code]); this.held.add(map[e.code]); if (e.code === 'Space') e.preventDefault(); } this.keys.add(e.code); });
    addEventListener('keyup', (e) => { if (map[e.code]) this.held.delete(map[e.code]); this.keys.delete(e.code); });
    addEventListener('blur', () => { this.keys.clear(); this.held.clear(); });
  }
  axis() {
    const k = (a, b) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    let x = this.move.x + k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = this.move.y + k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  take(name) { return this.pressed.delete(name); }

  /* ---------- 자이로 ---------- */
  // claude.ai 링크로 열었을 때는 센서 사용을 먼저 허락받아야 한다. 일반 웹 주소에서는 그냥 지나간다.
  async initPlatform() {
    try {
      this.perm = await window.claude?.use?.('permissions');
      if (this.perm) this.motionState = await this.perm.state('motion');
    } catch { this.perm = null; }
    return this.motionState;
  }
  // iOS는 반드시 터치 이벤트 안에서 권한을 요청해야 한다.
  async enableGyro() {
    if (typeof DeviceOrientationEvent === 'undefined' || this.motionState === 'unavailable') return false;
    if (this.perm && this.motionState !== 'granted') {
      try { await Promise.race([this.perm.request(['motion']), new Promise((r) => setTimeout(r, 20000))]); this.motionState = await this.perm.state('motion'); } catch { return false; }
    }
    // 브라우저마다 응답이 달라서, 명확히 거절된 경우만 빼고 일단 센서 신호를 기다린다.
    let answer = 'granted';
    try { answer = (await DeviceOrientationEvent.requestPermission?.()) ?? 'granted'; } catch { answer = 'error'; }
    if (!this.listening) { this.listening = true; addEventListener('deviceorientation', (e) => this.onGyro(e)); }
    return answer === 'granted';
  }
  onGyro(e) {
    if (e.beta == null || e.gamma == null) return;
    this.gyroOk = true;
    const a = (e.alpha || 0) * D, b = e.beta * D, g = e.gamma * D, o = (screen.orientation?.angle ?? window.orientation ?? 0) * D;
    // 화면 기준 '위쪽' 벡터 → 핸들 기울기(roll)와 앞뒤 기울기(tilt)
    const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b), uz = Math.cos(b) * Math.cos(g);
    const sx = ux * Math.cos(o) - uy * Math.sin(o), sy = ux * Math.sin(o) + uy * Math.cos(o);
    this.up = { roll: Math.asin(Math.max(-1, Math.min(1, -sx))) / D, tilt: Math.atan2(uz, sy) / D };
    // 걸을 때: 직전 자세와의 차이만큼 시점을 돌린다
    this.q.setFromEuler(new THREE.Euler(b, a, -g, 'YXZ')).multiply(Q1).multiply(new THREE.Quaternion().setFromAxisAngle(Z, -o));
    if (this.last && opt.gyro && this.orient === o) {
      const inv = this.last.clone().invert(), w = this.q.clone().multiply(inv), l = inv.multiply(this.q);
      const sw = w.w < 0 ? -2 : 2, dy = w.y * sw, dx = l.x * sw;
      if (Math.abs(dy) < 0.5 && Math.abs(dx) < 0.5) { this.gx = (this.gx || 0) + dy * GYRO.look * opt.sens; this.gy = (this.gy || 0) + dx * GYRO.look * opt.sens; }
    }
    this.orient = o; this.last = (this.last || new THREE.Quaternion()).copy(this.q);
  }
  recenter() { if (this.up) this.base = { ...this.up }; }
  takeGyroLook() { const r = { x: this.gx || 0, y: this.gy || 0 }; this.gx = this.gy = 0; return r; }
  gyroSteer() {
    if (!opt.gyro || !this.up) return { x: 0, y: 0 };
    const f = (v) => { v = ((v + 540) % 360) - 180; const m = Math.max(0, Math.abs(v) - GYRO.dead) / (GYRO.full - GYRO.dead) * opt.sens; return Math.sign(v) * Math.min(1, m); };
    return { x: f(this.up.roll - this.base.roll), y: -f(this.up.tilt - this.base.tilt) * (opt.invert ? -1 : 1) }; // y>0 상승
  }
}
const Q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), Z = new THREE.Vector3(0, 0, 1);
