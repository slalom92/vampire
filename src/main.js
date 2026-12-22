import './style.css';
import { Game } from './game.js';
import { Input, opt, saveOpt } from './input.js';
import { STAGES } from './config.js';
import { unlock } from './audio.js';

const $ = (s) => document.querySelector(s), show = (s, v) => { $(s).hidden = !v; };
const set = (el, k, v) => { if (el['_' + k] !== v) { el['_' + k] = v; if (k === 'text') el.textContent = v; else if (k === 'html') el.innerHTML = v; else el.style[k] = v; } };
const touch = matchMedia('(pointer:coarse)').matches;
const input = new Input($('#touch'), $('#stick'), $('#stick i'));
for (const k of ['attack', 'dash', 'jump', 'bat', 'feed']) input.bindButton($('#b-' + k), k);

let toastT;
const ui = {
  toast(t, s, bad) { const e = $('#toast'); e.textContent = t; e.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => (e.className = bad ? 'bad' : ''), s * 1000); },
  hud(s) {
    set($('#hp'), 'transform', `scaleX(${s.hp.toFixed(3)})`); set($('#bl'), 'transform', `scaleX(${s.blood.toFixed(3)})`);
    let h = ''; for (let i = 0; i < Math.max(s.goal, s.fed); i++) h += `<i class="${i < s.fed ? 'on' : ''} ${i >= s.goal ? 'x' : ''}"></i>`; set($('#vict'), 'html', h);
    set($('#orb'), 'left', (s.k * 100).toFixed(1) + '%'); set($('#orb'), 'background', s.k > 0.9 ? '#ffd58a' : '#e9ecff');
    const m = Math.max(0, Math.ceil(s.left)), tm = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
    set($('#obj'), 'text', s.left <= 0 ? '햇빛을 피해 관으로!' : s.open ? `관으로 복귀 · 일출까지 ${tm}` : `시민 흡혈 ${s.fed}/${s.goal} · 일출까지 ${tm}`);
    $('#hud').classList.toggle('fly', s.fly);
    const f = $('#b-feed'); set(f, 'text', s.carry ? '흡혈' : '납치'); f.classList.toggle('ready', s.target || (s.carry && !s.fly)); f.classList.toggle('off', !s.target && !s.carry);
    set($('#b-bat s'), 'transform', `scaleY(${s.blood.toFixed(2)})`); set($('#b-bat span'), 'text', s.fly ? '해제' : '박쥐'); $('#b-bat').classList.toggle('full', s.blood >= 0.995 || s.fly); $('#b-dash').classList.toggle('off', !s.dash);
    set($('#feedbar'), 'visibility', s.feed > 0 ? 'visible' : 'hidden'); set($('#feedbar i'), 'transform', `scaleX(${Math.min(1, s.feed).toFixed(2)})`);
    set($('#fx-cross'), 'opacity', s.cross.toFixed(2)); set($('#fx-hurt'), 'opacity', Math.max(s.hurt, s.hp < 0.3 ? 0.45 : 0).toFixed(2)); set($('#fx-sun'), 'opacity', s.sun.toFixed(2));
    const k = $('#mark'); set(k, 'visibility', s.inside ? 'hidden' : 'visible'); set(k, 'transform', `translate(${(s.mx * innerWidth).toFixed(0)}px,${(s.my * innerHeight).toFixed(0)}px) translate(-50%,-50%)`); k.classList.toggle('open', s.open); set($('#mark span'), 'text', `관 ${s.dist}m`);
  },
  end(r) {
    show('#hud', false); show('#end', true);
    $('#endT').textContent = r.win ? (r.last ? '모든 밤을 살아남았습니다' : '무사히 관에 들었습니다') : '밤이 끝났습니다';
    $('#endP').textContent = r.win ? `${r.score.toLocaleString()}점` : r.why;
    $('#endS').innerHTML = [['흡혈', `${r.fed}명`], ['쓰러뜨린 적', `${r.kills}명`], ['남은 체력', r.hp], ['일출까지', `${Math.ceil(r.left)}초`]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    if (r.win && !r.last) { opt.unlocked = Math.max(opt.unlocked || 0, stage + 1); saveOpt(); }
    next = r.win && !r.last ? stage + 1 : stage; $('#again').textContent = r.win && !r.last ? '다음 밤으로' : '다시 도전';
  },
};

const game = new Game($('#cv'), input, ui);
let stage = Math.min(opt.unlocked || 0, STAGES.length - 1), next = 0;

function drawStages() {
  $('#stages').innerHTML = STAGES.map((s, i) => `<button data-i="${i}" aria-pressed="${i === stage}" ${i > (opt.unlocked || 0) ? 'disabled style="opacity:.4"' : ''}>${s.name}</button>`).join('');
  $('#stages').querySelectorAll('button').forEach((b) => (b.onclick = () => { stage = +b.dataset.i; drawStages(); building(() => game.load(stage)); }));
}
$('#howto').innerHTML = (touch
  ? [['왼쪽 화면', '이동'], ['오른쪽 화면', '시점 회전'], ['걸을 때 자이로', '폰을 돌리면 시선도 돌아감'], ['박쥐일 때 자이로', '핸들처럼 기울여 선회']]
  : [['WASD', '이동, 비행 방향'], ['마우스 드래그', '시점 회전'], ['J / K / Space', '할퀴기 / 대시 / 점프'], ['F / E', '박쥐 변신 / 납치, 길게 흡혈']]
).map(([a, b]) => `<div><b>${a}</b> ${b}</div>`).join('');

document.querySelectorAll('[data-opts]').forEach((box) => {
  box.innerHTML = `<label><input type="checkbox" data-k="gyro"> 자이로</label><label>감도 <input type="range" min="0.5" max="2" step="0.1" data-k="sens"></label><label><input type="checkbox" data-k="invert"> 상하 반전</label><label><input type="checkbox" data-k="sound"> 소리</label><label>화질 <select data-k="quality"><option value="auto">자동</option><option value="high">높음</option><option value="mid">보통</option><option value="low">낮음</option></select></label>`;
});
const syncOpts = () => document.querySelectorAll('[data-k]').forEach((e) => { if (e.type === 'checkbox') e.checked = opt[e.dataset.k]; else e.value = opt[e.dataset.k]; });
document.querySelectorAll('[data-k]').forEach((e) => e.addEventListener('input', async () => { opt[e.dataset.k] = e.type === 'checkbox' ? e.checked : e.tagName === 'SELECT' ? e.value : +e.value; saveOpt(); syncOpts(); if (e.dataset.k === 'quality') game.setQuality(); if (e.dataset.k === 'gyro' && e.checked) await input.enableGyro(); }));

// 마을의 그림자를 굽는 동안 안내를 띄운다
function building(f) { if (game.si === stage) return f(); show('#build', true); setTimeout(() => { f(); show('#build', false); }, 40); }
function begin(i) { stage = i; building(() => { for (const s of ['#title', '#end', '#pause']) show(s, false); show('#hud', true); game.start(i); }); }
function toMenu() { for (const s of ['#end', '#pause', '#hud']) show(s, false); show('#title', true); stage = Math.min(stage, opt.unlocked || 0); game.load(stage); game.mode = 'menu'; drawStages(); }
function pause(on) { if (on && game.mode !== 'play') return; if (!on && game.mode !== 'pause') return; game.mode = on ? 'pause' : 'play'; show('#pause', on); input.reset(); input.releaseStick(); if (!on) { input.recenter(); input.takeGyroLook(); } }

$('#play').onclick = async () => {
  unlock();
  const g = opt.gyro ? input.enableGyro() : null; // 권한 요청은 터치 직후에 가장 먼저
  await g; // 허락 창이 전체 화면에 가려지지 않도록 먼저 기다린다
  if (touch) { try { await document.documentElement.requestFullscreen?.(); await screen.orientation?.lock?.('landscape'); } catch { /* iOS 등 미지원 */ } }
  begin(stage);
  if (touch && opt.gyro) setTimeout(() => { if (!input.gyroOk && game.mode === 'play') ui.toast('자이로 신호가 없어 터치로 조작합니다.', 3); }, 5500);
};
$('#again').onclick = () => begin(next);
$('#home').onclick = $('#quit').onclick = toMenu;
$('#resume').onclick = () => pause(false); $('#pauseB').onclick = () => pause(true);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
addEventListener('orientationchange', () => setTimeout(() => input.recenter(), 400));

drawStages(); syncOpts();
input.initPlatform().then((s) => { if (s === 'unavailable' && touch) show('#gyroNote', true); });
let last = performance.now();
function loop(now) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; game.watch(raw);
  if (input.take('pause')) pause(game.mode === 'play');
  game.frame(dt); if (!window.__hold) requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
if (import.meta.env.DEV || location.hash === '#test') Object.assign(window, { __game: game, __input: input, __begin: begin });
