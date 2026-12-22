import './style.css';
import './backup-minigame/duel.css';
import { Game } from './game.js';
import { Input, opt, saveOpt } from './input.js';
import { MATES, MINI, USE_MINIGAME } from './config.js';
import { stageInfo, mapOf } from './stages.js';
import { hero } from './hunt.js';
import { battle, practice, versus, IDS, enabled, _cur } from './backup-minigame/duel.js';
import { unlock } from './audio.js';
import { lobbyInit, lobbyOpen, rematch, leave } from './lobby.js';

const $ = (s) => document.querySelector(s), show = (s, v) => { $(s).hidden = !v; };
const set = (el, k, v) => { if (el['_' + k] !== v) { el['_' + k] = v; if (k === 'text') el.textContent = v; else if (k === 'html') el.innerHTML = v; else el.style[k] = v; } };
const touch = matchMedia('(pointer:coarse)').matches;
const input = new Input($('#touch'), $('#stick'), $('#stick i'));
for (const k of ['attack', 'dash', 'jump', 'bat', 'feed', 'cross', 'zin', 'zout']) input.bindButton($('#b-' + k), k);

let toastT;
const ui = {
  toast(t, s, bad) { const e = $('#toast'); e.textContent = t; e.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => (e.className = bad ? 'bad' : ''), s * 1000); },
  hud(s) {
    set($('#hpN'), 'text', String(s.hpN)); $('#hud').classList.toggle('vs', !!s.foe); $('#foe').hidden = !s.foe;
    if (s.foe) { const f = $('#foe'); set(f.children[0], 'text', s.foe.name); set(f.querySelector('i'), 'transform', `scaleX(${s.foe.k.toFixed(3)})`); set(f.querySelector('em'), 'text', String(s.foe.n)); f.classList.toggle('hit', s.foe.hit); }
    set($('#hp'), 'transform', `scaleX(${s.hp.toFixed(3)})`); set($('#bl'), 'transform', `scaleX(${s.blood.toFixed(3)})`);
    let h = ''; for (let i = 0; i < Math.max(s.goal, s.fed); i++) h += `<i class="${i < s.fed ? 'on' : ''} ${i >= s.goal ? 'x' : ''}"></i>`; set($('#vict'), 'html', h);
    set($('#orb'), 'left', (s.k * 100).toFixed(1) + '%'); set($('#orb'), 'background', s.k > 0.9 ? '#ffd58a' : '#e9ecff');
    const m = Math.max(0, Math.ceil(s.left)), tm = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
    set($('#obj'), 'text', s.left <= 0 ? '햇빛을 피해 관으로!' : s.open ? `관으로 복귀 · 일출까지 ${tm}` : `시민 흡혈 ${s.fed}/${s.goal} · 일출까지 ${tm}`);
    if (s.text) set($('#obj'), 'text', s.text);
    else if (s.hunt) set($('#obj'), 'text', `부하 ${s.fed}/${s.goal} 또는 뱀파이어 ${s.lordN}/${s.lordG} · 일출까지 ${tm}`);
    $('#hud').classList.toggle('fly', s.fly); $('#hud').classList.toggle('hunt', !!s.hunt);
    const f = $('#b-feed'); set(f, 'text', s.carry ? '흡혈' : '납치'); f.classList.toggle('ready', s.target || (s.carry && !s.fly)); f.classList.toggle('off', !s.target && !s.carry);
    set($('#b-bat s'), 'transform', `scaleY(${s.blood.toFixed(2)})`); set($('#b-bat span'), 'text', s.fly ? '해제' : '박쥐'); $('#b-bat').classList.toggle('full', s.blood >= 0.995 || s.fly); $('#b-dash').classList.toggle('off', !s.dash && !s.fly); set($('#b-jump'), 'text', s.fly ? '상승' : '점프'); set($('#b-dash'), 'text', s.fly ? '하강' : '대시');
    if (s.hunt) {
      set(f, 'text', `마늘 ${s.items.garlic}`); f.classList.remove('ready'); f.classList.toggle('off', !s.items.garlic); const c = $('#b-cross'); set(c, 'text', `십자가 ${s.items.cross}`); c.classList.toggle('off', !s.items.cross);
      set($('#b-bat span'), 'text', s.lampOn ? '등불 끔' : '등불 켬'); $('#b-bat').classList.toggle('full', s.lampOn); set($('#b-attack'), 'text', s.gun ? `발사 ${s.ammo}` : '찌르기');
      const l = $('#lit'); set(l, 'text', s.bright ? '빛 속 · 공격력 온전함' : '어둠 속 · 공격력 40%'); l.classList.toggle('dark', !s.bright);
      set($('#lv span'), 'text', `레벨 ${s.level}`); set($('#lv i'), 'transform', `scaleX(${s.xp.toFixed(2)})`); set($('#mates'), 'html', s.mates.map(([n, h, c]) => `<div style="--c:${c}">${n}<b><i style="transform:scaleX(${Math.max(0, h).toFixed(2)})"></i></b></div>`).join(''));
    }
    set($('#feedbar'), 'visibility', s.feed > 0 ? 'visible' : 'hidden'); set($('#feedbar i'), 'transform', `scaleX(${Math.min(1, s.feed).toFixed(2)})`);
    set($('#fx-cross'), 'opacity', s.cross.toFixed(2)); set($('#fx-hurt'), 'opacity', Math.max(s.hurt, s.hp < 0.3 ? 0.45 : 0).toFixed(2)); set($('#fx-sun'), 'opacity', s.sun.toFixed(2));
    const k = $('#mark'); set(k, 'visibility', s.inside ? 'hidden' : 'visible'); set(k, 'transform', `translate(${(s.mx * innerWidth).toFixed(0)}px,${(s.my * innerHeight).toFixed(0)}px) translate(-50%,-50%)`); k.classList.toggle('open', s.open || !!s.reveal || !!s.scream || !!s.lord); set($('#mark span'), 'text', s.hunt ? `${s.coffin ? '관' : s.scream ? '비명' : s.lord ? '뱀파이어 흔적' : '부하 흔적'} ${s.dist}m` : `관 ${s.dist}m`);
  },
  duel(o, done) { show('#hud', false); input.reset(); input.releaseStick(); battle(o, (w) => { show('#hud', true); input.reset(); input.takeGyroLook(); done(w); }); },
  pick(h) {
    $('#luT').textContent = `레벨 ${h.level} 달성`; show('#hud', false); show('#levelup', true); input.reset(); input.releaseStick();
    $('#cards').innerHTML = Object.entries(MATES).map(([k, m]) => `<button data-a="${k}" class="a-${k}"><strong>${m.name}</strong><span>${m.desc}</span></button>`).join('');
    // 전투 중 연타로 잘못 고르지 않도록 잠깐 잠근다
    const t = performance.now(); $('#cards').querySelectorAll('button').forEach((b) => (b.onclick = () => { if (performance.now() - t < 450) return; show('#levelup', false); show('#hud', true); input.takeGyroLook(); game.hunt.choose(b.dataset.a); }));
  },
  end(r) {
    show('#hud', false); show('#end', true);
    if (r.vs) { $('#endT').textContent = r.win ? '승리' : '패배'; $('#endP').textContent = r.why || (r.win ? '무사히 관에 들었습니다.' : ''); $('#endS').innerHTML = r.rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); $('#again').textContent = r.left ? '대기실로' : '진영 바꿔 한 판 더'; return; }
    $('#endT').textContent = r.win ? (r.hunt ? '사냥을 마쳤습니다' : '무사히 관에 들었습니다') : '밤이 끝났습니다';
    $('#endP').textContent = r.win ? `스테이지 ${r.stage + 1} 완료 · ${r.score.toLocaleString()}점` : r.why;
    $('#endS').innerHTML = (r.rows || [['흡혈', `${r.fed}명`], ['쓰러뜨린 적', `${r.kills}명`], ['남은 체력', r.hp], ['일출까지', `${Math.ceil(r.left)}초`]]).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    if (r.win) { opt[lockKey()] = Math.max(opt[lockKey()] || 0, stage + 1); saveOpt(); }
    next = r.win ? stage + 1 : stage; $('#again').textContent = r.win ? `스테이지 ${stage + 2}로` : '다시 도전';
  },
};

const game = new Game($('#cv'), input, ui);
let side = opt.side === 'hunter' ? 'hunter' : 'vampire', next = 0;
const lockKey = () => (side === 'hunter' ? 'unlockedH' : 'unlocked'), open = () => opt[lockKey()] || 0;
let stage = open(), online = null; // online: 진행 중인 온라인 대전

let mapT = 0; // 화살표를 연달아 누를 때는 마지막 맵만 만든다
function drawStages() {
  const st = stageInfo(stage), h = side === 'hunter', t = `${Math.floor(st.night / 60)}:${String(st.night % 60).padStart(2, '0')}`;
  $('#stages').innerHTML = `<button data-d="-1" aria-label="이전 스테이지" ${stage ? '' : 'disabled'}>◀</button><div><strong>${stage + 1}. ${mapOf(stage).name}</strong><span>${h ? `부하 ${st.goal}명 또는 뱀파이어 ${st.lords}명 사냥` : `시민 ${st.goal}명 흡혈 · 사냥꾼 ${st.hunters}명`} · 밤 ${t}</span></div><button data-d="1" aria-label="다음 스테이지" ${stage < open() ? '' : 'disabled'}>▶</button>`;
  $('#stages').querySelectorAll('button').forEach((b) => (b.onclick = () => { stage = Math.max(0, Math.min(open(), stage + +b.dataset.d)); drawStages(); clearTimeout(mapT); mapT = setTimeout(() => building(() => game.load(stage, 'vampire')), 400); }));
}
const HOW = {
  vampire: touch ? [['왼쪽 화면', '이동'], ['오른쪽 화면', '시점 회전, 두 손가락으로 확대·축소'], ['걸을 때 자이로', '폰을 돌리면 시선도 돌아감'], ['박쥐일 때 자이로', '앞뒤로 기울여 이동, 좌우로 회전']]
    : [['WASD', '이동 (비행 중에는 Space 상승, 1 하강)'], ['마우스 / 휠', '시선 / 확대·축소'], ['클릭·E / Space', '할퀴기 / 점프'], ['1 / 2 / 3', '대시 / 박쥐 변신 / 납치, 길게 흡혈']],
  hunter: [...(touch ? [['왼쪽 / 오른쪽 화면', '이동 / 시점'], ['자이로', '폰을 돌려 조준']] : [['WASD, 마우스', '이동, 시선'], ['클릭·E / Space / 1 / 2', '공격 / 점프 / 대시 / 등불']]), ['빛', '어둠 속에서는 공격력이 40%로 떨어짐'], [touch ? '마늘, 십자가' : '3 / 4', touch ? '바닥에 숨겨 두는 함정' : '마늘 / 십자가 숨기기']],
};
function drawSide() {
  document.querySelectorAll('[data-side]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.side === side));
  $('#lead').textContent = side === 'hunter' ? '해가 뜨기 전에 부하들을 사냥하거나, 뱀파이어를 쓰러뜨리세요.' : '시민의 피를 마시고, 해가 뜨기 전에 관으로 돌아가세요.';
  $('#howto').innerHTML = HOW[side].map(([a, b]) => `<div><b>${a}</b> ${b}</div>`).join('');
  show('#hero', side === 'hunter'); const h = hero(); document.querySelectorAll('[data-w]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.w === h.weapon));
  $('#roster').textContent = `레벨 ${h.level} · 동료 ${h.mates.length ? h.mates.map((m) => `${m.name}(${MATES[m.attr].name})`).join(', ') : '없음'}${h.fallen.length ? ` · 전사 ${h.fallen.map((m) => m.name).join(', ')}` : ''}`; drawStages();
}
document.querySelectorAll('[data-side]').forEach((b) => (b.onclick = () => { side = opt.side = b.dataset.side; saveOpt(); stage = open(); drawSide(); }));
document.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => { hero().weapon = b.dataset.w; saveOpt(); drawSide(); }));

document.querySelectorAll('[data-opts]').forEach((box) => {
  box.innerHTML = `<label><input type="checkbox" data-k="gyro"> 자이로</label><label>감도 <input type="range" min="0.5" max="2" step="0.1" data-k="sens"></label>${input.mouse ? '<label>마우스 감도 <input type="range" min="0.3" max="3" step="0.1" data-k="mouse"></label>' : ''}<label><input type="checkbox" data-k="invert"> 비행 앞뒤 반전</label><label><input type="checkbox" data-k="sound"> 효과음</label><label>음악 <input type="range" min="0" max="1" step="0.05" data-k="music"></label><label>화질 <select data-k="quality"><option value="auto">자동</option><option value="high">높음</option><option value="mid">보통</option><option value="low">낮음</option></select></label>${USE_MINIGAME ? '<label>전투 <select data-k="combat"><option value="action">실시간 액션</option><option value="mini">미니게임</option></select></label>' : ''}`;
});
const syncOpts = () => document.querySelectorAll('[data-k]').forEach((e) => { if (e.type === 'checkbox') e.checked = opt[e.dataset.k]; else e.value = opt[e.dataset.k]; });
document.querySelectorAll('[data-k]').forEach((e) => e.addEventListener('input', async () => { opt[e.dataset.k] = e.type === 'checkbox' ? e.checked : e.tagName === 'SELECT' ? e.value : +e.value; saveOpt(); syncOpts(); if (e.dataset.k === 'quality') game.setQuality(); if (e.dataset.k === 'gyro' && e.checked) await input.enableGyro(); }));

// 마을의 그림자를 굽는 동안 안내를 띄운다
function building(f) { if (game.si === stage) return f(); show('#build', true); setTimeout(() => { f(); show('#build', false); }, 40); }
function begin(i) { clearTimeout(mapT); stage = i; building(() => { for (const s of ['#title', '#end', '#pause']) show(s, false); show('#hud', true); setHud(); game.start(i, side); }); }
function setHud() { const h = side === 'hunter', w = online ? online.myWeapon : hero().weapon; for (const q of ['#lit', '#lv', '#b-cross']) show(q, h && !(online && q === '#lv')); show('#aim', h && w === 'gun'); $('#blN').textContent = h ? '기름' : '혈액'; $('#mates').innerHTML = ''; $('#mates')._html = ''; $('#b-attack')._text = null; $('#b-attack').textContent = '할퀴기'; }
function toMenu() { for (const s of ['#end', '#pause', '#hud']) show(s, false); show('#title', true); stage = Math.min(stage, open()); game.load(stage, 'vampire'); game.mode = 'menu'; drawSide(); }
function pause(on) { if (online) { show('#pause', on && game.mode === 'play'); input.reset(); input.releaseStick(); if (!on) { input.recenter(); input.takeGyroLook(); } return; } if (on && game.mode !== 'play') return; if (!on && game.mode !== 'pause') return; game.mode = on ? 'pause' : 'play'; show('#pause', on); input.reset(); input.releaseStick(); if (!on) { input.recenter(); input.takeGyroLook(); } }

// 미니게임 연습과 2인 대전
let arcLv = 0;
function drawArcade() {
  $('#arcLv').innerHTML = ['쉬움', '보통', '어려움', '매우 어려움'].map((t, i) => `<button data-l="${i}" aria-pressed="${i === arcLv}">${t}</button>`).join('');
  $('#arcLv').querySelectorAll('button').forEach((b) => (b.onclick = () => { arcLv = +b.dataset.l; drawArcade(); }));
  const on = enabled(); $('#arcL').innerHTML = IDS.map((k) => `<div><h3>${MINI[k].name}<label><input type="checkbox" data-m="${k}" ${on.includes(k) ? 'checked' : ''}> 전투에 나옴</label></h3><p>${MINI[k].rule}${opt.best?.[k + arcLv] ? ` · 최고 ${opt.best[k + arcLv]}점` : ''}</p><div class="row"><button data-p="${k}">연습</button><button data-v="${k}">2인 대전</button></div></div>`).join('');
  const back = () => { show('#arcade', true); drawArcade(); };
  $('#arcL').querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { unlock(); show('#arcade', false); practice(b.dataset.p, arcLv, back); })); $('#arcL').querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => { unlock(); show('#arcade', false); versus(b.dataset.v, arcLv, back); }));
  $('#arcL').querySelectorAll('[data-m]').forEach((b) => (b.onchange = () => { const off = IDS.filter((k) => !$(`[data-m=${k}]`).checked); opt.miniOff = off.length < IDS.length ? off : off.filter((k) => k !== b.dataset.m); saveOpt(); drawArcade(); }));
}
show('#arcB', USE_MINIGAME);
$('#arcB').onclick = () => { show('#title', false); show('#arcade', true); drawArcade(); };
$('#arcBack').onclick = () => { show('#arcade', false); show('#title', true); };

// 소리, 자이로, 전체 화면은 터치 직후에만 허락받을 수 있다
async function arm() {
  unlock(); const g = opt.gyro ? input.enableGyro() : null; await g; // 허락 창이 전체 화면에 가려지지 않도록 먼저 기다린다
  if (touch) { try { await document.documentElement.requestFullscreen?.(); await screen.orientation?.lock?.('landscape'); } catch { /* iOS 등 미지원 */ } }
}
const gyroHint = () => { if (touch && opt.gyro) setTimeout(() => { if (!input.gyroOk && game.mode === 'play') ui.toast('자이로 신호가 없어 터치로 조작합니다.', 3); }, 5500); };
$('#play').onclick = async () => { await arm(); begin(stage); gyroHint(); };
$('#vsB').onclick = () => lobbyOpen();
lobbyInit({ arm, begin: (i, sd, vs) => { side = sd; stage = i; online = vs; show('#build', true); setTimeout(() => { show('#build', false); show('#hud', true); setHud(); game.start(i, sd, vs); }, 40); } });
const exit = () => { if (online) { online = null; leave(); side = opt.side === 'hunter' ? 'hunter' : 'vampire'; stage = open(); if (location.hash.startsWith('#room')) history.replaceState(null, '', location.pathname + location.search); } toMenu(); };
$('#again').onclick = () => { if (online) { online = null; show('#end', false); show('#hud', false); rematch(); } else begin(next); };
$('#home').onclick = $('#quit').onclick = exit;
$('#resume').onclick = () => { pause(false); show('#pause', false); }; $('#pauseB').onclick = () => pause(true);
document.addEventListener('visibilitychange', () => { if (document.hidden && !online) pause(true); });
input.onUnlock = () => pause(true); // Esc를 누르면 브라우저가 마우스를 풀어 준다. 그때 일시정지 창을 띄운다
addEventListener('orientationchange', () => setTimeout(() => input.recenter(), 400));

drawSide(); syncOpts();
input.initPlatform().then((s) => { if (s === 'unavailable' && touch) show('#gyroNote', true); });
let last = performance.now();
function loop(now) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; game.watch(raw);
  show('#lockHint', input.mouseTick(game.mode === 'play' && $('#pause').hidden && !$('#hud').hidden));
  if (input.take('pause') && now - input.freeAt > 350) pause(online ? $('#pause').hidden : game.mode === 'play');
  game.frame(dt); if (!window.__hold) requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
// 온라인 대전 중 화면이 가려지면 그리기만 쉬고 게임은 계속 진행한다
let hid = performance.now();
setInterval(() => { const now = performance.now(), s = Math.min(1.2, (now - hid) / 1000); hid = now; if (!document.hidden || !online || window.__hold) return; for (let t = s; t > 0; t -= 0.05) if (game.mode === 'play') game.update(Math.min(0.05, t)); last = now; }, 100);
if (import.meta.env.DEV || location.hash === '#test') Object.assign(window, { __game: game, __input: input, __cur: _cur, __opt: opt, __begin: (i, s) => { if (s) side = s; begin(i); } });
