import { Peer } from 'peerjs';
import { ICE } from './config.js';

/* 두 브라우저를 직접 잇는 연결. 방 코드로 서로를 찾을 때만 PeerJS 무료 서버를 거치고, 게임 정보는 기기끼리 바로 오간다. */
const PRE = 'dongteugi-';
const MSG = { 'peer-unavailable': '그 코드의 방이 없습니다. 코드를 다시 확인하세요.', 'browser-incompatible': '이 브라우저는 온라인 대전을 지원하지 않습니다.', network: '접속 서버에 연결할 수 없습니다. 인터넷 연결을 확인하세요.', 'server-error': '접속 서버가 응답하지 않습니다. 잠시 뒤 다시 시도하세요.', 'socket-error': '접속 서버와 연결이 끊겼습니다.', webrtc: '기기끼리 연결하지 못했습니다. 두 기기를 같은 와이파이에 연결해 보세요.' };
export class Net {
  constructor() { this.on = {}; this.ping = 0; this.ok = false; }
  emit(n, ...a) { this.on[n]?.(...a); }
  opts() { return { debug: 0, config: { iceServers: ICE }, ...(window.__peer || {}) }; }
  static blocked() { return window.claude ? '이 링크에서는 온라인 대전을 할 수 없습니다. 게임의 GitHub 주소로 접속하세요.' : typeof RTCPeerConnection === 'undefined' ? MSG['browser-incompatible'] : ''; }
  host(tries = 0) {
    this.isHost = true; const code = String(10000 + Math.floor(Math.random() * 90000)), p = this.peer = new Peer(PRE + code, this.opts());
    p.on('open', () => { this.code = code; this.emit('code', code); });
    p.on('connection', (c) => { if (this.conn) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; } this.bind(c); });
    p.on('error', (e) => { if (e.type === 'unavailable-id' && tries < 5) { p.destroy(); this.host(tries + 1); } else this.fail(e); });
  }
  join(code) {
    this.isHost = false; this.code = code; const p = this.peer = new Peer(this.opts());
    p.on('open', () => this.bind(p.connect(PRE + code, { reliable: true, serialization: 'json' }))); p.on('error', (e) => this.fail(e));
    this.wait = setTimeout(() => { if (!this.ok) this.fail({ type: 'webrtc' }); }, 20000);
  }
  bind(c) {
    this.conn = c; const t = setTimeout(() => { if (!this.ok && this.isHost) { this.conn = null; } }, 20000);
    c.on('open', () => { clearTimeout(t); clearTimeout(this.wait); this.ok = true; this.seen = performance.now(); this.beat = setInterval(() => { this.send({ t: 'p', at: performance.now() }); if (performance.now() - this.seen > 14000) this.lost(); }, 1000); this.emit('open'); });
    c.on('data', (m) => { this.seen = performance.now(); if (m.t === 'p') this.send({ t: 'q', at: m.at }); else if (m.t === 'q') this.ping = Math.round(performance.now() - m.at); else if (m.t === 'full') this.fail({ msg: '이미 두 명이 들어간 방입니다.' }); else if (m.t === 'bye') this.lost(); else this.emit('msg', m); });
    c.on('close', () => this.lost()); c.on('error', () => this.lost());
  }
  send(m) { if (this.ok && this.conn?.open) this.conn.send(m); }
  fail(e) { if (this.ok || this.dead) { return; } this.close(true); this.emit('fail', e.msg || MSG[e.type] || '연결하지 못했습니다. 다시 시도하세요.'); }
  lost() { if (this.dead) return; const was = this.ok; this.close(true); if (was) this.emit('lost'); }
  close(quiet) { if (this.dead) return; if (!quiet) this.send({ t: 'bye' }); this.dead = true; this.ok = false; clearInterval(this.beat); clearTimeout(this.wait); const p = this.peer; setTimeout(() => p?.destroy(), quiet ? 0 : 200); }
}
