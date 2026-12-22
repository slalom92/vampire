import { Net } from './net.js';
import { Versus } from './versus.js';
import { stageInfo, mapOf } from './stages.js';
import { VS } from './config.js';
import { opt, saveOpt } from './input.js';

/* 온라인 대기실: 방 만들기/참가 → 진영과 맵 고르기 → 둘 다 준비하면 시작 */
const $ = (s) => document.querySelector(s), show = (s, v) => { $(s).hidden = !v; }, NAME = { vampire: '뱀파이어', hunter: '사냥꾼' }, flip = (s) => (s === 'vampire' ? 'hunter' : 'vampire');
let net = null, cfg = { side: 'vampire', stage: 0 }, me = false, you = false, rivalW = 'stake', api = null, vs = null;
export const lobbyInit = (a) => {
  api = a; $('#lbHost').onclick = () => open(true); $('#lbJoin').onclick = () => { const c = $('#lbCode').value.replace(/\D/g, ''); c.length === 5 ? open(false, c) : note('방 코드 숫자 5자리를 입력하세요.', true); };
  $('#lbCode').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') $('#lbJoin').click(); }; $('#lbBack').onclick = () => { leave(); show('#lobby', false); show('#title', true); };
  $('#lbCopy').onclick = async () => { const t = link(); try { await navigator.clipboard.writeText(t); note('초대 주소를 복사했습니다. 상대에게 보내세요.'); } catch { note(t); } };
  $('#lbSwap').onclick = () => { cfg.side = flip(cfg.side); sync(); }; $('#lbReady').onclick = async () => { if (me) return; $('#lbReady').disabled = true; await api.arm(); me = true; net?.send({ t: 'ready', w: opt.vsWeapon || 'stake' }); draw(); go(); };
  for (const b of document.querySelectorAll('[data-vm]')) b.onclick = () => { cfg.stage = Math.max(0, Math.min(29, cfg.stage + +b.dataset.vm)); sync(); }; for (const b of document.querySelectorAll('[data-vw]')) b.onclick = () => { opt.vsWeapon = b.dataset.vw; saveOpt(); draw(); };
  const m = /room-(\d{5})/.exec(location.hash); if (m) { lobbyOpen(); $('#lbCode').value = m[1]; note('초대받은 방입니다. 참가하기를 누르세요.'); }
};
const link = () => (location.protocol === 'file:' ? net.code : `${location.origin}${location.pathname}#room-${net.code}`);
const note = (t, bad) => { $('#lbNote').textContent = t; $('#lbNote').classList.toggle('bad', !!bad); };
export function lobbyOpen() { show('#title', false); show('#lobby', true); show('#lbStart', true); show('#lbWait', false); show('#lbRoom', false); const b = Net.blocked(); note(b || '친구와 1:1로 겨룹니다. 한 명은 뱀파이어, 한 명은 사냥꾼입니다.', !!b); $('#lbHost').disabled = $('#lbJoin').disabled = !!b; }
function open(host, code) {
  leave(); net = new Net(); me = you = false; $('#lbHost').disabled = $('#lbJoin').disabled = true; note(host ? '방을 만드는 중…' : '방에 들어가는 중… 최대 20초 걸릴 수 있습니다.');
  net.on = { code: (c) => { show('#lbStart', false); show('#lbWait', true); $('#lbNum').textContent = c; note('이 코드나 초대 주소를 상대에게 알려 주세요. 이 화면을 켜 두어야 합니다.'); }, open: () => { show('#lbStart', false); show('#lbWait', false); show('#lbRoom', true); note('연결되었습니다. 둘 다 준비하면 시작합니다.'); const n = net; setTimeout(async () => { const r = await n.route(); if (net === n && n.ok && !vs && r) note(`연결되었습니다 (${r} 연결, 지연 ${n.ping}ms). 둘 다 준비하면 시작합니다.`); }, 2200); if (host) sync(); else draw(); }, msg, fail: (t) => { net = null; lobbyOpen(); note(t, true); }, lost: () => { net = null; lobbyOpen(); note('상대가 나갔습니다.', true); } };
  host ? net.host() : net.join(code);
}
function msg(m) {
  if (m.t === 'cfg') { cfg = { side: flip(m.side), stage: m.stage }; me = you = false; draw(); } else if (m.t === 'ready') { you = true; rivalW = m.w === 'gun' ? 'gun' : 'stake'; draw(); go(); }
}
function sync() { if (!net?.isHost) return; me = you = false; net.send({ t: 'cfg', ...cfg }); draw(); }
function draw() {
  const h = !!net?.isHost; $('#lbMe').textContent = NAME[cfg.side]; $('#lbYou').textContent = NAME[flip(cfg.side)]; $('#lbMap').textContent = `${cfg.stage + 1}. ${mapOf(cfg.stage).name}`; $('#lbRule').textContent = cfg.side === 'vampire' ? `시민 ${VS.goal}명을 흡혈하고 관으로 돌아가면 승리합니다. 흡혈한 시민은 부하가 되어 사냥꾼을 덮칩니다.` : `뱀파이어를 쓰러뜨리면 승리합니다. 쓰러져도 ${VS.respawn}초 뒤 다시 일어납니다.`;
  $('#lbMeR').textContent = me ? '준비됨' : '준비 전'; $('#lbYouR').textContent = you ? '준비됨' : '준비 전'; $('#lbReady').disabled = me; $('#lbReady').textContent = me ? '상대를 기다리는 중' : '준비'; show('#lbSwap', h); for (const b of document.querySelectorAll('[data-vm]')) b.hidden = !h; show('#lbW', cfg.side === 'hunter'); for (const b of document.querySelectorAll('[data-vw]')) b.setAttribute('aria-pressed', b.dataset.vw === (opt.vsWeapon || 'stake'));
  $('#lbRoom').dataset.side = cfg.side;
}
function go() { if (!me || !you || !net) return; vs = new Versus(net, cfg.side, rivalW); vs.myWeapon = opt.vsWeapon || 'stake'; show('#lobby', false); api.begin(cfg.stage, cfg.side, vs); }
// 한 판이 끝난 뒤: 연결은 그대로 두고 진영을 바꿔 대기실로
export function rematch() { const n = net; if (!n?.ok) { lobbyOpen(); note('상대가 나갔습니다.', true); return; } vs = null; show('#lobby', true); show('#lbStart', false); show('#lbWait', false); show('#lbRoom', true); n.on.msg = msg; n.on.lost = () => { net = null; lobbyOpen(); note('상대가 나갔습니다.', true); }; note('진영을 바꿔 한 판 더! 둘 다 준비하면 시작합니다.'); me = false; you = false; cfg.side = flip(cfg.side); draw(); for (const m of (n.late || []).splice(0)) msg(m); }
export function leave() { net?.close(); net = null; vs = null; }
