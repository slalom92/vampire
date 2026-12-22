import { MINI } from '../config.js';
import { GAMES } from './mini.js';
import { rng } from '../util.js';
import { opt, saveOpt } from '../input.js';
import { sfx, setDuck } from '../audio.js';

/* 미니게임 진행: 소개 → 플레이 → 결과. 전투(목표 점수 돌파), 연습(최고 점수), 2인 대전에서 함께 쓴다. */
const $ = (s) => document.querySelector(s);
export const IDS = Object.keys(MINI);
export const enabled = () => { const l = IDS.filter((k) => !(opt.miniOff || []).includes(k)); return l.length ? l : IDS; };
let bag = [];
export function nextGame() { const l = enabled(); bag = bag.filter((k) => l.includes(k)); if (!bag.length) { bag = [...l].sort(() => Math.random() - 0.5); if (bag.length > 1 && bag[bag.length - 1] === nextGame.last) bag.reverse(); } return (nextGame.last = bag.pop()); }

let cur = null, raf = 0, last = 0;
const card = (html) => { $('#dCard').innerHTML = html; $('#dCard').hidden = false; $('#dPlay').hidden = true; };
const btn = (id, f) => { const b = $(id), t = performance.now(); b.onclick = () => { if (performance.now() - t > 280) f(); }; };
export const duelOpen = () => !$('#duel').hidden;

// 한 판을 실행하고 끝나면 done({ won, score })
function run(id, o, done) {
  const M = MINI[id], root = $('#dStage'); root.innerHTML = ''; root.className = 'st-' + id; $('#dCard').hidden = true; $('#dPlay').hidden = false; $('#dName').textContent = o.label || M.name;
  const g = new GAMES[id](root, { rand: rng(o.seed), level: o.level, factor: o.factor, two: o.two, side: o.side, me: o.me, foe: o.foe }), total = g.time * (o.timeMul || 1); let left = total, ended = false; const race = !!o.battle;
  const end = (won) => { if (ended) return; ended = true; g.over = true; cancelAnimationFrame(raf); setTimeout(() => { cur = null; done({ won, score: g.score, goal: g.goal, winner: g.winner }); }, 650); };
  const step = (dt) => {
    if (ended) return; g.tick(dt); if (total) left = id === 'rhythm' ? g.end - g.t : left - dt;
    $('#dScore').textContent = g.goal ? (race ? `${g.score} / ${g.goal}` : `${g.score}점`) : ''; $('#dGoal i').style.transform = `scaleX(${g.goal && race ? Math.min(1, g.score / g.goal) : total ? Math.max(0, left / total) : 1})`; $('#dTime').textContent = total ? `${Math.max(0, Math.ceil(left))}초` : ''; $('#dTime').classList.toggle('low', !!total && left < 6);
    if (g.goal && race && g.score >= g.goal) end(true); else if (g.over) end(g.goal ? !race : !!g.won); else if (total && left <= 0 && id !== 'rhythm') end(!race);
  };
  cur = { g, step, end }; $('#dQuit').textContent = race ? '포기' : '그만두기'; $('#dQuit').onclick = () => end(false); last = performance.now(); setDuck(id === 'rhythm' ? 0 : 0.45);
  const loop = (now) => { if (cur?.g !== g || ended) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!window.__hold) step(dt); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
}
const close = () => { $('#duel').hidden = true; setDuck(1); };

// 싱글 전투: 목표를 넘기면 승리
export function battle(o, done) {
  const id = o.id || nextGame(), M = MINI[id]; $('#duel').hidden = false; $('#duel').dataset.side = o.side; sfx.bell(1);
  card(`<p class="vs"><b>${o.me}</b><i>대결</i><b class="foe">${o.foe}</b></p><h2>${M.name}</h2><p class="lead">${M.rule}</p><p class="aim">${id === 'omok' ? '유리하면 내 돌이 미리 놓이고, 불리하면 상대가 먼저 둡니다' : '제한 시간 안에 목표 점수를 넘기면 승리합니다'}</p>${o.notes.length ? `<ul>${o.notes.map(([t, good]) => `<li class="${good ? 'good' : 'bad'}">${t}</li>`).join('')}</ul>` : ''}<button id="dGo" class="main">대결 시작</button>`);
  btn('#dGo', () => run(id, { ...o, battle: true, seed: (Math.random() * 1e9) | 0 }, (r) => {
    r.won ? sfx.win() : sfx.lose(); card(`<h2>${r.won ? '승리' : '패배'}</h2><p class="lead">${r.goal ? `${r.score}점 / 목표 ${r.goal}점` : r.won ? '다섯 개를 먼저 이었습니다' : '상대가 앞섰습니다'}</p><p>${r.won ? o.winText : o.loseText}</p><button id="dGo" class="main">계속하기</button>`); btn('#dGo', () => { close(); done(r.won); });
  }));
}
// 연습: 최고 점수 기록
export function practice(id, level, back) {
  $('#duel').hidden = false; $('#duel').dataset.side = 'hunter'; run(id, { level, factor: 1, seed: (Math.random() * 1e9) | 0, me: '나', foe: '기준' }, (r) => {
    const key = `${id}${level}`, best = opt.best?.[key] || 0, rec = r.goal && r.score > best; if (rec) { opt.best = { ...opt.best, [key]: r.score }; saveOpt(); }
    card(`<h2>${r.goal ? `${r.score}점` : r.won ? '승리' : '패배'}</h2><p class="lead">${r.goal ? (rec ? '새 최고 기록입니다' : `최고 기록 ${best}점`) + ` · 전투 기준 ${r.goal}점` : ''}</p><div class="row"><button id="dGo" class="main">다시 하기</button><button id="dBack">목록으로</button></div>`); btn('#dGo', () => practice(id, level, back)); btn('#dBack', () => { close(); back(); });
  });
}
// 한 기기 2인 대전: 오목은 번갈아 두고, 나머지는 같은 문제를 차례로 풀어 점수를 겨룬다
export function versus(id, level, back) {
  const seed = (Math.random() * 1e9) | 0, N = ['뱀파이어', '사냥꾼'], M = MINI[id]; $('#duel').hidden = false; $('#duel').dataset.side = 'vampire';
  const over = (t, sub) => { sfx.win(); card(`<h2>${t}</h2><p class="lead">${sub}</p><div class="row"><button id="dGo" class="main">다시 대결</button><button id="dBack">목록으로</button></div>`); btn('#dGo', () => versus(id, level, back)); btn('#dBack', () => { close(); back(); }); };
  if (id === 'omok') { card(`<p class="vs"><b>${N[0]}</b><i>대결</i><b class="foe">${N[1]}</b></p><h2>${M.name}</h2><p class="lead">뱀파이어가 검은 돌로 먼저 둡니다. 번갈아 두세요.</p><button id="dGo" class="main">시작</button>`); btn('#dGo', () => run(id, { two: true, level, factor: 1, seed }, (r) => over(r.winner ? `${N[r.winner - 1]} 승리` : '무승부', r.winner ? '다섯 개를 먼저 이었습니다' : '승부가 나지 않았습니다'))); return; }
  const s = []; const turn = (i) => { card(`<h2>${N[i]} 차례</h2><p class="lead">${i ? `${N[0]}는 ${s[0]}점입니다. 기기를 넘겨받으세요.` : `${M.rule}. 두 사람이 똑같은 문제를 풉니다.`}</p><button id="dGo" class="main">시작</button>`); btn('#dGo', () => run(id, { level, factor: 1, seed, side: i ? 'hunter' : 'vampire', label: `${N[i]} · ${M.name}`, me: N[i], foe: N[1 - i] }, (r) => { s.push(r.score); if (i) over(s[0] === s[1] ? '무승부' : `${N[s[0] > s[1] ? 0 : 1]} 승리`, `${N[0]} ${s[0]}점 · ${N[1]} ${s[1]}점`); else turn(1); })); }; turn(0);
}
// 대결 중에는 키 입력이 뒤쪽 게임으로 가지 않게 막는다
for (const [t, d] of [['keydown', true], ['keyup', false]]) addEventListener(t, (e) => { if (!duelOpen()) return; e.stopPropagation(); if (cur) { if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); if (!e.repeat) cur.g.key(e.code, d); } else if (d && !e.repeat && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); $('#dGo')?.click(); } }, true);
export const _cur = () => cur;
