/* Texas Hold'em – Oberfläche, Ein-Geräte-Modus und Online-Modus */
{
'use strict';
const E = window.PokerEngine;
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const clean = s => String(s || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/g, '').trim().slice(0, 14);
const num = v => { const n = Math.floor(Number(v)); return isFinite(n) ? n : 0; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ohne Speicher */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ohne Speicher */ } }
};

/* ---------- Münzfarben ---------- */
const PAL = [
  { c: '#f3efe6', t: '#1b1b1b', e: '#2d6fd8', n: 'Weiß' }, { c: '#d3263a', t: '#fff', e: '#fff', n: 'Rot' },
  { c: '#1f8f50', t: '#fff', e: '#fff', n: 'Grün' }, { c: '#1c1c22', t: '#fff', e: '#e9b730', n: 'Schwarz' },
  { c: '#7a3cc8', t: '#fff', e: '#fff', n: 'Lila' }, { c: '#f0901c', t: '#1b1b1b', e: '#fff', n: 'Orange' },
  { c: '#2d6fd8', t: '#fff', e: '#fff', n: 'Blau' }, { c: '#e9c42e', t: '#1b1b1b', e: '#1c1c22', n: 'Gelb' }
];
const palOf = (col, j) => PAL[(num(col && col[j] != null ? col[j] : j) % PAL.length + PAL.length) % PAL.length];
const chipStyle = (col, j) => { const p = palOf(col, j); return `--c:${p.c};--t:${p.t};--e:${p.e}`; };
const chipLabel = v => { v = num(v); return v >= 1000 && v % 1000 === 0 ? (v / 1000) + 'k' : String(v); };

function pileHTML(cfg, counts) {
  let cols = '';
  for (let j = cfg.den.length - 1; j >= 0; j--) {
    const n = Math.min(num(counts[j]), 7);
    if (n <= 0) continue;
    cols += '<span class="col">' + `<span class="chip" style="${chipStyle(cfg.col, j)}"></span>`.repeat(n) + '</span>';
  }
  return `<span class="pile">${cols}</span>`;
}
const pileAmt = (cfg, amt) => pileHTML(cfg, E.breakdown(cfg.den, num(amt)));

function cardHTML(c, cls) {
  if (c == null) return `<div class="card back ${cls || ''}"></div>`;
  c = num(c);
  const r = E.rank(c), s = E.suit(c);
  return `<div class="card ${s === 1 || s === 2 ? 'r' : ''} ${cls || ''}"><b>${esc(E.RL[r])}</b><i>${E.SUIT[s]}\uFE0E</i></div>`;
}
const cc = s => s.split(' ').map(x => '23456789TJQKA'.indexOf(x[0]) * 4 + 'shdc'.indexOf(x[1]));

/* ---------- Ton ---------- */
const Snd = {
  on: store.get('pk_snd', true), ctx: null,
  play(kind) {
    if (!this.on) return;
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      const t = this.ctx.currentTime;
      const tone = (f1, f2, dur, vol, type, at) => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(f1, t + at); o.frequency.exponentialRampToValueAtTime(f2, t + at + dur);
        g.gain.setValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
        o.connect(g); g.connect(this.ctx.destination); o.start(t + at); o.stop(t + at + dur + 0.02);
      };
      if (kind === 'chip') { tone(2400, 1300, 0.05, 0.16, 'triangle', 0); tone(3100, 1800, 0.04, 0.08, 'triangle', 0.035); }
      else if (kind === 'card') tone(500, 160, 0.09, 0.08, 'sine', 0);
      else if (kind === 'turn') { tone(660, 660, 0.12, 0.12, 'sine', 0); tone(990, 990, 0.18, 0.1, 'sine', 0.12); }
      else if (kind === 'win') [523, 659, 784, 1046].forEach((f, k) => tone(f, f, 0.16, 0.1, 'triangle', k * 0.09));
    } catch (e) { /* kein Ton */ }
  }
};

/* ---------- Kleinkram ---------- */
let toastT = 0;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2800);
}
function show(name) {
  document.querySelectorAll('[data-s]').forEach(el => { el.hidden = el.dataset.s !== name; });
  S.screen = name;
  window.scrollTo(0, 0);
}
const newCode = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };

const CID = store.get('pk_cid', null) || (() => { const id = 'c' + (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/g, '').slice(0, 10); store.set('pk_cid', id); return id; })();
let myName = store.get('pk_name', '');

const DEF = { names: ['Spieler 1', 'Spieler 2'], den: [1, 5, 25, 100, 500], col: [0, 1, 2, 3, 4], same: true, common: [10, 8, 6, 3, 1], per: [], sb: 5, bb: 10, ante: 0, inc: 0, cover: true, free: true };
let D = Object.assign(JSON.parse(JSON.stringify(DEF)), store.get('pk_draft', {}));
const saveDraft = () => store.set('pk_draft', D);

const S = {
  screen: 'home', mode: null, G: null, PV: null, viewer: -1, lastBottom: 0, want: null,
  code: '', room: null, unsub: null, guests: new Map(), lobby: [], kicked: new Set(), stg: {}, err: null,
  encCache: new Map(), hole: null, holeHand: -1, holeX: '', hostPk: '', hostOnline: false, seq: 0, pendV: -1,
  rHand: -1, rBoard: 0, lastCat: -1, turnKey: ''
};

/* ---------- Verschlüsselung der verdeckten Karten (online) ---------- */
const b64 = u8 => { let s = ''; u8.forEach(b => { s += String.fromCharCode(b); }); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
const Crypt = {
  ok: false, kp: null, pub: '', keys: new Map(),
  async init() {
    try {
      this.kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
      const j = await crypto.subtle.exportKey('jwk', this.kp.publicKey);
      this.pub = j.x + '.' + j.y; this.ok = true;
    } catch (e) { this.ok = false; this.pub = ''; }
  },
  async key(pub) {
    if (!this.ok || typeof pub !== 'string' || pub.indexOf('.') < 0) return null;
    if (this.keys.has(pub)) return this.keys.get(pub);
    try {
      const [x, y] = pub.split('.');
      const pk = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, ext: true }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const k = await crypto.subtle.deriveKey({ name: 'ECDH', public: pk }, this.kp.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      this.keys.set(pub, k); return k;
    } catch (e) { return null; }
  },
  async enc(pub, obj) {
    const data = new TextEncoder().encode(JSON.stringify(obj));
    const k = await this.key(pub);
    if (!k) return 'p' + b64(data);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, data));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
    return 'x' + b64(out);
  },
  async dec(pub, str) {
    try {
      if (typeof str !== 'string') return null;
      if (str[0] === 'p') return JSON.parse(new TextDecoder().decode(unb64(str.slice(1))));
      const k = await this.key(pub); if (!k) return null;
      const raw = unb64(str.slice(1));
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, k, raw.slice(12));
      return JSON.parse(new TextDecoder().decode(pt));
    } catch (e) { return null; }
  }
};

/* ---------- Netz: Claude-Raum oder eigener WebSocket-Server ---------- */
function wsLobby() {
  return new Promise(res => {
    const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
    const rooms = new Map();
    let ws = null, me = null, conn = false, done = false;
    const finish = v => { if (!done) { done = true; res(v); } };
    const send = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
    function mk(name) {
      const r = {
        name, _p: {}, _peers: Object.freeze([]), _ls: new Set(),
        presence(patch) { Object.keys(patch).forEach(k => { if (patch[k] === null) delete r._p[k]; else r._p[k] = patch[k]; }); send({ t: 'pres', room: name, p: r._p }); return Promise.resolve(); },
        peers() { return r._peers; },
        onPeers(fn) { r._ls.add(fn); setTimeout(() => fn({ peers: r._peers }), 0); return () => r._ls.delete(fn); },
        connected() { return conn; },
        async leave() { send({ t: 'leave', room: name }); rooms.delete(name); },
        forget() { send({ t: 'drop', room: name }); }
      };
      rooms.set(name, r); send({ t: 'join', room: name });
      return r;
    }
    function connect() {
      try { ws = new WebSocket(url); } catch (e) { finish(null); return; }
      ws.onopen = () => {
        conn = true;
        rooms.forEach((r, n) => { send({ t: 'join', room: n }); send({ t: 'pres', room: n, p: r._p }); });
        if (!done) { const lobby = mk('lobby'); lobby.join = async n => rooms.get(n) || mk(n); finish(lobby); }
      };
      ws.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.t === 'hello') { me = m.peer; return; }
        if (m.t === 'peers') {
          const r = rooms.get(m.room); if (!r || !Array.isArray(m.peers)) return;
          r._peers = Object.freeze(m.peers.map(p => ({ peer: p.peer, presence: p.presence || {}, isMe: p.peer === me, sameTab: p.peer === me, kind: 'viewer', guest: false, offline: !!p.offline })));
          r._ls.forEach(f => f({ peers: r._peers }));
        }
      };
      ws.onclose = () => { conn = false; if (!done) { finish(null); return; } setTimeout(connect, 1500); };
      ws.onerror = () => { /* onclose folgt */ };
    }
    connect();
    setTimeout(() => finish(null), 4000);
  });
}

const Net = { kind: null, lobby: null };
Net.ready = (async () => {
  await Crypt.init();
  for (let t = 0; t < 25 && !(window.claude && typeof window.claude.use === 'function'); t++) await sleep(100);
  if (window.claude && typeof window.claude.use === 'function') {
    Net.kind = 'claude';
    try { const r = await window.claude.use('room'); if (r) { Net.lobby = r; return true; } } catch (e) { /* nicht verfügbar */ }
    return false;
  }
  if (/^https?:$/.test(location.protocol)) {
    const r = await wsLobby();
    if (r) { Net.kind = 'ws'; Net.lobby = r; return true; }
  }
  return false;
})();

function filteredRoom(room, code) {
  return {
    presence: patch => room.presence(Object.assign({ g: code }, patch)),
    peers: () => room.peers().filter(p => p.presence && p.presence.g === code),
    onPeers: fn => room.onPeers(() => fn()),
    leave: async () => room.presence({ g: null, r: null, s: null, e: null, k: null, a: null, sg: null, n: null, cid: null, ad: null })
  };
}
async function gameRoom(code) {
  try { if (typeof Net.lobby.join === 'function') return await Net.lobby.join('poker-' + code); } catch (e) { /* Rückfall */ }
  return filteredRoom(Net.lobby, code);
}
function leaveRoom() {
  if (S.unsub) { try { S.unsub(); } catch (e) { /* egal */ } S.unsub = null; }
  if (S.room && S.room.leave) S.room.leave().catch(() => {});
  if (Net.lobby && S.mode === 'host') Net.lobby.presence({ ad: null }).catch(() => {});
  S.room = null;
}

/* ---------- Ansicht ---------- */
const view = () => (S.mode === 'guest' ? S.PV : S.G);
function mySeat() {
  const G = view(); if (!G || !G.P) return -1;
  if (S.mode === 'local') return S.viewer;
  return G.P.findIndex(p => p.id === CID);
}
function myHole() {
  const G = view(), me = mySeat();
  if (!G || me < 0 || !G.P[me]) return null;
  if (S.mode === 'guest') return S.holeHand === G.hand && Array.isArray(S.hole) ? S.hole : (G.P[me].show ? G.P[me].h : null);
  return G.P[me].h && G.P[me].h.length === 2 ? G.P[me].h : null;
}
function bottomSeat() {
  const G = view();
  if (S.mode === 'local') {
    if (S.viewer >= 0) S.lastBottom = S.viewer;
    else if (G.ph === 'play' && G.turn >= 0) S.lastBottom = G.turn;
    return S.lastBottom;
  }
  const me = mySeat();
  return me >= 0 ? me : 0;
}
const isOwner = () => S.mode === 'local' || S.mode === 'host';

function pubState(G) {
  return {
    v: G.v, ph: G.ph, hand: G.hand, cfg: G.cfg, btn: G.btn, sbI: G.sbI, bbI: G.bbI, turn: G.turn, board: G.board,
    curBet: G.curBet, minR: G.minR, street: G.street, res: G.res, us: G.us, la: G.la || null, log: G.log.slice(-6),
    P: G.P.map(p => ({ id: p.id, name: p.name, ch: p.ch, bet: p.bet, tot: p.tot, st: p.st, acted: p.acted, last: p.last, lk: p.lk || '', show: p.show, hn: p.hn, h: p.show ? p.h : [] }))
  };
}

/* ---------- Tisch zeichnen ---------- */
function render() {
  const G = view();
  if (!G || !G.P) return;
  if (S.rHand !== G.hand) { S.rHand = G.hand; S.rBoard = 0; S.lastCat = -1; }
  const lk = G.la ? G.hand + ':' + G.la.i + ':' + G.la.k + ':' + G.la.to + ':' + G.la.s : '';
  S.laFlash = !!lk && S.laKey !== undefined && lk !== S.laKey;
  S.laKey = lk;
  renderTable(G); renderBar(G); renderPanel(G);
  if (G.board.length > S.rBoard) Snd.play('card');
  S.rBoard = G.board.length;
  const myTurn = S.mode !== 'local' && G.ph === 'play' && G.turn === mySeat();
  if (myTurn && !S.wasMyTurn) Snd.play('turn');
  S.wasMyTurn = myTurn;
}

function renderBar(G) {
  const c = G.cfg;
  $('#ginfo').textContent = 'Hand ' + num(G.hand) + ' · Blinds ' + num(c.sb) + '/' + num(c.bb) + (num(c.ante) ? ' · Ante ' + num(c.ante) : '') + (S.code && S.mode !== 'local' ? ' · Tisch ' + S.code : '');
}

// Meine beste Hand (nur für mich sichtbar) und die Gewinner der Hand.
function handInfo(G) {
  const win = new Set();
  if (G.ph === 'end' && G.res) (G.res.pots || []).forEach(pt => { if (!pt.r) (pt.w || []).forEach(w => win.add(num(w))); });
  const hole = myHole(), me = mySeat();
  let mine = null;
  const ring = new Set();
  if (hole && me >= 0 && G.P[me] && G.P[me].st !== 'fold' && G.P[me].st !== 'out') {
    mine = E.best(hole.map(num).concat(G.board.map(num)));
    if (mine && mine.cat > 0) mine.main.forEach(c => ring.add(c));
  }
  return { ring, win, mine };
}

const STREET = ['Vor dem Flop', 'Flop', 'Turn', 'River'];
// Letzte Aktion als gut lesbarer Hinweis: wer, was (Check/Call/Raise/Fold) und wie viel.
function actInfo(G) {
  const la = G.la, me = mySeat();
  if (!la || !G.P[la.i]) return null;
  const you = la.i === me && S.mode !== 'local';
  const n = you ? 'Du' : esc(G.P[la.i].name);
  let big = '', small = '';
  const k = la.k;
  if (k === 'check') { big = you ? 'Du hast gecheckt' : n + ' hat gecheckt'; small = 'Check ✓ – nichts gesetzt'; }
  else if (k === 'call') { big = (you ? 'Du gehst mit ' : n + ' geht mit ') + num(la.amt); small = 'Call – gleich viel wie vorher gesetzt'; }
  else if (k === 'bet') { big = (you ? 'Du setzt ' : n + ' setzt ') + num(la.to); small = 'Bet – erster Einsatz in dieser Runde'; }
  else if (k === 'raise') { big = (you ? 'Du erhöhst um ' : n + ' erhöht um ') + num(la.by) + ' auf ' + num(la.to); small = 'Raise – vorher lagen ' + num(la.from); }
  else if (k === 'allin') { big = (you ? 'Du gehst All-In: ' : n + ' geht All-In: ') + num(la.to); small = num(la.by) > 0 ? 'Damit um ' + num(la.by) + ' erhöht' : 'Alle restlichen Chips'; }
  else if (k === 'fold') { big = you ? 'Du bist ausgestiegen' : n + ' ist ausgestiegen'; small = 'Fold – spielt diese Hand nicht mehr mit'; }
  else return null;
  const old = num(la.s) !== num(G.street);
  return { k, big, small, old, st: STREET[Math.min(3, num(la.s))] };
}
function actBanner(G) {
  if (G.ph !== 'play') return '';
  const a = actInfo(G);
  if (!a) return '';
  if (a.old) return `<div class="actb k-none"><b>${STREET[Math.min(3, num(G.street))]}: noch keine Aktion</b><small>Davor (${a.st}): ${a.big}</small></div>`;
  return `<div class="actb k-${a.k}${S.laFlash ? ' flash' : ''}"><b>${a.big}</b><small>${a.small}</small></div>`;
}

function renderTable(G) {
  const n = G.P.length, b = bottomSeat(), me = mySeat(), cfg = G.cfg;
  const { ring, win } = handInfo(G);
  const off = S.mode === 'guest' ? (G.off || []) : (S.mode === 'host' ? G.P.map((p, i) => i).filter(i => G.P[i].id !== CID && !S.guests.has(G.P[i].id)) : []);
  let h = '<div class="tbl"></div>';
  const pot = G.P.reduce((s, p) => s + num(p.tot) - num(p.bet), 0);
  const potAll = G.P.reduce((s, p) => s + num(p.tot), 0);
  let board = '';
  for (let k = 0; k < 5; k++) {
    if (k < G.board.length) {
      const c = num(G.board[k]);
      const isNew = k >= S.rBoard;
      board += cardHTML(c, (ring.has(c) ? 'ring' : '') + (isNew ? ' new' : '')).replace('class="card', `style="animation-delay:${isNew ? (k - S.rBoard) * 0.18 : 0}s" class="card`);
    } else board += '<div class="card slot"></div>';
  }
  const st = Math.min(3, num(G.street));
  const steps = ['Vor dem Flop', 'Flop', 'Turn', 'River'].map((x, k) => `<span class="${G.ph === 'play' && k === st ? 'so' : (k < st || G.ph !== 'play' ? 'sd' : '')}">${x}</span>`).join('<i>›</i>');
  const ai = G.ph === 'play' ? actInfo(G) : null;
  const la = G.ph === 'play' ? (ai && !ai.old ? ai.big.replace(/<[^>]*>/g, '') : '') : (G.res && G.res.sd ? 'Showdown' : 'Hand vorbei');
  h += `<div class="center"><div class="pot">${pot > 0 ? pileAmt(cfg, pot) : ''}<span class="amt">Pot ${potAll}</span></div><div class="board">${board}</div><div class="steps">${steps}</div>${la ? `<div class="lastact${ai ? ' k-' + ai.k : ''}">${la}</div>` : ''}</div>`;
  const felt = $('#felt');
  const W = felt.clientWidth || 360, H = felt.clientHeight || 320, cx = W / 2, cy = H / 2;
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  G.P.forEach((p, i) => {
    const k = (i - b + n) % n, th = Math.PI / 2 + k * 2 * Math.PI / n;
    const sx = clampN(cx + 0.44 * W * Math.cos(th), 52, W - 52), sy = clampN(cy + 0.43 * H * Math.sin(th), 58, H - 48);
    const isMe = i === me && S.mode !== 'local';
    const cls = ['seat'];
    let ps = '';
    if (G.ph === 'play' && G.turn === i) { cls.push('turn'); ps = 'ist dran'; }
    if (p.st === 'fold') { cls.push('fold'); ps = ''; }
    if (p.st === 'out') { cls.push('out'); ps = 'raus'; }
    if (p.st === 'allin') ps = 'All-In';
    if (off.indexOf(i) >= 0) ps = 'offline';
    if (win.has(i)) { cls.push('win'); ps = 'Gewinner'; }
    if (isMe) cls.push('me');
    let cards = '';
    if (p.show && Array.isArray(p.h) && p.h.length === 2 && i !== me) cards = p.h.map(c => cardHTML(c)).join('');
    else if (i !== me && (p.st === 'in' || p.st === 'allin') && G.hand > 0) cards = cardHTML(null) + cardHTML(null);
    let tag = '';
    if (G.ph === 'end' && win.has(i) && p.show && p.hn) tag = `<span class="tag hn">${esc(p.hn)}</span>`;
    else if (G.ph === 'play' && p.last) tag = `<span class="tag k-${esc(p.lk || 'blind')}${S.laFlash && G.la && G.la.i === i ? ' flash' : ''}">${esc(p.last)}</span>`;
    const stack = E.val(cfg.den, p.ch);
    h += `<div class="${cls.join(' ')}" style="left:${sx}px;top:${sy}px"><div class="sc">${cards}</div><div class="plate"><span class="nm">${isMe ? 'Du' : esc(p.name)}</span><span class="stk">${stack} Chips</span>${ps ? `<span class="ps">${ps}</span>` : ''}</div>${tag}</div>`;
    // Einsatz zwischen Sitz und Tischmitte
    const dx0 = cx - sx, dy0 = cy - sy, dist = Math.hypot(dx0, dy0) || 1;
    const up = Math.sin(th) < -0.3, side = Math.abs(Math.cos(th)) > 0.5, t = Math.min(0.55, (side ? 112 : up ? 66 : 74) / dist);
    const bx = sx + dx0 * t, by = sy + dy0 * t;
    const sg = S.stg[i] || (i === me && S.want ? S.want : null);
    const stAmt = sg ? E.val(cfg.den, sg) : 0;
    if (num(p.bet) > 0 || stAmt > 0) {
      h += `<div class="bet" style="left:${bx}px;top:${by}px">${num(p.bet) > 0 ? pileAmt(cfg, p.bet) + `<span class="amt">${num(p.bet)}</span>` : ''}${stAmt > 0 ? `<span class="bet stg" style="position:static;transform:none">${pileHTML(cfg, sg)}<span class="amt">+${stAmt}</span></span>` : ''}</div>`;
    }
    if (i === G.btn && G.hand > 0) {
      const side = Math.abs(Math.cos(th)) < 0.3 ? -1 : (sx < cx ? 1 : -1);
      const pw = Math.min(124, Math.max(84, 0.22 * window.innerWidth));
      h += `<div class="dbtn" style="left:${clampN(sx + side * (pw / 2 + 16), 14, W - 14)}px;top:${sy + 8}px" title="Dealer">D</div>`;
    }
  });
  felt.innerHTML = h;
}

function holeBlock(G, mine) {
  const hole = myHole();
  if (!hole) return '';
  const { ring } = handInfo(G);
  const me = mySeat();
  const folded = me >= 0 && G.P[me] && G.P[me].st === 'fold';
  let badge = '', desc = '';
  const best = folded ? null : (mine || E.best(hole.map(num).concat(G.board.map(num))));
  if (best) {
    const pop = best.cat !== S.lastCat && S.lastCat !== -1 && best.cat > S.lastCat;
    S.lastCat = best.cat;
    badge = `<div class="hk">Deine Hand</div><div class="badge ${pop ? 'pop' : ''}">${esc(best.name)}</div>`;
    desc = `<div class="hdesc">${esc(best.desc)}</div>`;
  } else if (folded) badge = '<div class="hk">Deine Hand</div><div class="badge" style="opacity:.6">Ausgestiegen</div>';
  const stack = me >= 0 ? E.val(G.cfg.den, G.P[me].ch) : 0;
  return `<div class="mine"><div class="hole">${hole.map(c => cardHTML(c, (ring.has(num(c)) ? 'ring' : '') + (folded ? ' dim' : ''))).join('')}</div><div class="hinfo">${badge}${desc}<div class="mystk">Deine Chips: <b>${stack}</b></div><div class="priv">Nur du siehst deine Karten.</div></div></div>`;
}

function stagedSim(G, me) {
  const den = G.cfg.den, p = G.P[me];
  let rem = p.ch.slice();
  if (S.want) { const t = rem.slice(); if (E.take(den, t, S.want)) rem = t; else S.want = null; }
  return rem;
}

// Was passiert beim Bestätigen im Raise-Bereich?
function doneInfo(G, p, amt, stack) {
  const toCall = Math.max(0, num(G.curBet) - num(p.bet)), nb = num(p.bet) + amt;
  if (amt === 0) return { ok: false, sub: 'Tippe oben Münzen an' };
  if (amt === stack) {
    if (nb > num(G.curBet) && p.acted) return { ok: false, sub: 'Nur Mitgehen erlaubt' };
    return { ok: true, sub: 'All-In mit ' + amt };
  }
  if (nb < num(G.curBet)) return { ok: false, sub: 'Es fehlen noch ' + (num(G.curBet) - nb) };
  if (nb === num(G.curBet)) return { ok: false, sub: 'Das ist nur Call – leg mehr dazu' };
  if (p.acted) return { ok: false, sub: 'Erhöhen hier nicht erlaubt' };
  if (nb - num(G.curBet) < num(G.minR)) return { ok: false, sub: 'Zum Erhöhen mind. ' + (num(G.curBet) + num(G.minR) - num(p.bet)) + ' legen' };
  return { ok: true, sub: num(G.curBet) === 0 ? 'Bet ' + amt : 'Raise auf ' + nb + ' (+' + (nb - num(G.curBet)) + ')' };
}

function renderCover(G) {
  const el = $('#cover');
  const need = S.mode === 'local' && G.ph === 'play' && S.viewer < 0 && G.turn >= 0 && S.screen === 'game';
  el.hidden = !need;
  if (!need) { el.innerHTML = ''; return; }
  const tp = G.P[G.turn];
  const toCall = Math.max(0, num(G.curBet) - num(tp.bet));
  const undo = (G.us >= 0 && G.us !== G.turn && G.P[G.us]) ? `<button class="btn sm" data-a="undo" data-seat="${num(G.us)}">${esc(G.P[G.us].name)}: letzte Aktion zurücknehmen</button>` : '';
  el.innerHTML = `<div class="cbox"><div class="card back" style="--cw:64px"></div><h2>Gib das Gerät an<br>${esc(tp.name)}</h2>
  <p>Alle anderen bitte wegschauen.<br>${toCall > 0 ? `${esc(tp.name)} muss ${toCall} zahlen, um mitzugehen.` : 'Bisher hat niemand gesetzt.'}</p>
  <button class="btn pri" data-a="reveal">Ich bin ${esc(tp.name)} – Karten zeigen</button>${undo}</div>`;
}

function renderPanel(G) {
  renderCover(G);
  const pin = $('#pin');
  const me = mySeat(), p = me >= 0 ? G.P[me] : null;
  const cfg = G.cfg, den = cfg.den;
  let h = '';

  if (S.mode === 'local' && G.ph === 'play' && S.viewer < 0) { pin.innerHTML = ''; return; }

  if (G.ph === 'end' || G.ph === 'over') {
    const res = G.res || { pots: [] };
    const pots = (res.pots || []).filter(pt => !pt.r);
    const nm = w => (w === me && S.mode !== 'local' ? 'Du' : (G.P[w] ? esc(G.P[w].name) : '?'));
    let main = '';
    if (pots.length) {
      const pt = pots[0], ws = pt.w || [];
      const iWin = ws.indexOf(me) >= 0 && S.mode !== 'local';
      const who = ws.map(nm).join(' & ');
      const verb = ws.length > 1 ? 'teilen sich' : (iWin && ws.length === 1 ? 'gewinnst' : 'gewinnt');
      main = `<div class="rbig ${iWin ? 'me' : ''}">${who} ${verb} ${num(pt.a)}</div>`;
      if (res.sd && pt.n) {
        const wc = ws.filter(w => w !== me || S.mode === 'local').map(w => G.P[w] && G.P[w].show && Array.isArray(G.P[w].h) ? G.P[w].h.map(c => cardHTML(c)).join('') : '').join('');
        main += `<div class="rwith">mit <b>${esc(pt.n)}</b></div>${wc ? `<div class="rcards">${wc}</div>` : ''}`;
      } else if (!res.sd) main += '<div class="rwith">Alle anderen sind ausgestiegen.</div>';
      pots.slice(1).forEach(q => { main += `<div class="rside">Nebenpot ${num(q.a)}: ${(q.w || []).map(nm).join(' & ')}${q.n ? ' – ' + esc(q.n) : ''}</div>`; });
    }
    if (res.over) {
      const w = G.P.find(q => E.val(den, q.ch) > 0);
      main += `<div class="rbig">${esc(w ? w.name : '?')} hat alle Chips gewonnen!</div>`;
    }
    let btns = '';
    if (!res.over) btns = (S.mode === 'guest' && me < 0) ? '<p class="sub">Warte auf die nächste Hand …</p>' : '<button class="btn pri big" data-a="next">Nächste Hand</button>';
    else if (isOwner()) btns = '<div class="row"><button class="btn" data-menu="owner">Chips nachkaufen</button><button class="btn pri" data-a="newgame">Neues Spiel</button></div>';
    else btns = '<p class="sub">Der Gastgeber kann Chips nachkaufen lassen oder ein neues Spiel starten.</p>';
    h = `<div class="resbox">${main}</div>${S.mode === 'local' ? '' : holeBlock(G)}${btns}`;
    pin.innerHTML = h; return;
  }

  if (!p) {
    pin.innerHTML = `<div class="turnbar">${G.turn >= 0 && G.P[G.turn] ? esc(G.P[G.turn].name) + ' ist dran' : 'Spiel läuft'}</div><p class="sub">Du schaust zu.</p>`;
    return;
  }

  const { mine } = handInfo(G);
  const stack = E.val(den, p.ch), toCall = Math.max(0, num(G.curBet) - num(p.bet));
  const pend = S.mode === 'guest' && S.pendV >= 0;
  const myTurn = G.ph === 'play' && G.turn === me && !pend && p.st === 'in';
  if (!myTurn) { S.want = null; S.rz = false; S.foldAsk = false; }
  const who = S.mode === 'local' ? esc(p.name) + ', du' : 'Du';

  // Wer ist dran – und was ist zu tun?
  let bar, sub = '';
  if (S.mode === 'guest' && !S.hostOnline) { bar = 'Pause'; sub = 'Der Gastgeber ist gerade nicht verbunden. Es geht weiter, sobald er zurück ist.'; }
  else if (pend) { bar = 'Wird gesendet …'; }
  else if (myTurn) {
    bar = who + ' bist dran';
    if (S.rz) sub = toCall > 0 ? `Die ${toCall} zum Mitgehen liegen schon. Tippe Münzen dazu – das ist deine Erhöhung.` : 'Tippe die Münzen an, die du setzen willst.';
    else if (toCall === 0) sub = 'Wähle: <b>Check</b> (nichts setzen), <b>Raise</b> (setzen) oder <b>Fold</b>.';
    else if (stack <= toCall) sub = `Zum Mitgehen bräuchtest du ${toCall}, du hast ${stack}: All-In oder Fold.`;
    else sub = `Wähle: <b>Call ${toCall}</b> (mitgehen), <b>Raise</b> (erhöhen) oder <b>Fold</b>.`;
  } else if (p.st === 'fold') { bar = 'Du bist ausgestiegen'; sub = 'Warte auf die nächste Hand.'; }
  else if (p.st === 'allin') { bar = 'Du bist All-In'; sub = 'Du musst nichts mehr tun. Die Karten kommen von selbst.'; }
  else if (G.turn >= 0 && G.P[G.turn]) { bar = esc(G.P[G.turn].name) + ' ist dran'; sub = 'Warte, bis du dran bist.'; }
  else bar = 'Einen Moment …';
  h += `<div class="info2"><b>${STREET[Math.min(3, num(G.street))]}</b> · Pot ${G.P.reduce((a, q) => a + num(q.tot), 0)}</div>`;
  h += actBanner(G);
  h += `<div class="turnbar ${myTurn ? 'mine' : ''}">${bar}</div>${sub ? `<p class="sub">${sub}</p>` : ''}`;
  if (S.mode === 'host' && G.turn >= 0 && G.turn !== me && G.P[G.turn] && !S.guests.has(G.P[G.turn].id)) {
    h += `<button class="btn sm" data-a="forseat">${esc(G.P[G.turn].name)} ist offline: für ${esc(G.P[G.turn].name)} ${num(G.curBet) - num(G.P[G.turn].bet) > 0 ? 'aussteigen' : 'checken'}</button>`;
  }

  h += holeBlock(G, mine);

  if (myTurn) {
    const canR = !p.acted && stack > toCall;
    if (!S.rz) {
      const fold = `<button class="btn act k-fold" data-a="fold">Fold<small>${S.foldAsk ? 'Sicher? Check kostet nichts' : 'aussteigen'}</small></button>`;
      let mid;
      if (toCall === 0) mid = '<button class="btn act k-check" data-a="check">Check<small>nichts setzen</small></button>';
      else if (stack <= toCall) mid = `<button class="btn act k-allin" data-a="allin">All-In ${stack}<small>alles mitgehen</small></button>`;
      else mid = `<button class="btn act k-call" data-a="call">Call ${toCall}<small>mitgehen</small></button>`;
      const rz = `<button class="btn act k-raise" data-a="raise" ${canR ? '' : 'disabled'}>Raise<small>${canR ? (num(G.curBet) === 0 ? 'setzen' : 'erhöhen') : (p.acted ? 'hier nicht erlaubt' : 'zu wenig Chips')}</small></button>`;
      h += `<div class="acts acts3">${fold}${mid}${rz}</div>`;
    } else {
      const rem = stagedSim(G, me);
      const amt = S.want ? E.val(den, S.want) : 0;
      const nb = num(p.bet) + amt, by = Math.max(0, nb - num(G.curBet));
      h += `<div class="rzhead"><span>${num(G.curBet) === 0 ? 'Bet – wie viel?' : 'Raise – um wie viel?'}</span><b>${by > 0 ? (num(G.curBet) === 0 ? 'Bet ' + nb : '+' + by + ' → auf ' + nb) : '—'}</b></div>`;
      h += '<div class="tray">' + den.map((d, j) => {
        const t = rem.slice(), unit = den.map((x, k) => (k === j ? 1 : 0));
        const can = E.take(den, t, unit);
        return `<button class="chip" data-a="tap" data-j="${j}" style="${chipStyle(cfg.col, j)}" ${can ? '' : 'disabled'} aria-label="Münze ${d} legen"><span>${chipLabel(d)}</span><em>${num(rem[j])}</em></button>`;
      }).join('') + '</div>';
      let stg;
      if (amt > 0) stg = '<span class="lbl2">Gelegt:</span>' + den.map((d, j) => (S.want[j] > 0 ? `<button class="chip" data-a="untap" data-j="${j}" style="${chipStyle(cfg.col, j)}" aria-label="Münze ${d} zurücknehmen"><span>${chipLabel(d)}</span>${S.want[j] > 1 ? `<em>${S.want[j]}</em>` : ''}</button>` : '')).join('') + `<span class="sum">${amt}</span>`;
      else stg = '<span class="lbl2">Tippe oben auf Münzen. Antippen hier nimmt sie zurück.</span>';
      h += `<div class="staged">${stg}</div>`;
      const potAll = G.P.reduce((a, q) => a + num(q.tot), 0);
      const help = [`<button class="btn sm" data-a="q" data-q="min">Min (${Math.min(stack, toCall + num(G.minR))})</button>`];
      if (potAll > 0) help.push(`<button class="btn sm" data-a="q" data-q="half">½ Pot</button>`, `<button class="btn sm" data-a="q" data-q="pot">Pot</button>`);
      help.push(`<button class="btn sm" data-a="q" data-q="all">All-In (${stack})</button>`);
      if (amt > 0) help.push('<button class="btn sm" data-a="clear">Zurücknehmen</button>');
      h += `<div class="quick">${help.join('')}</div>`;
      const di = doneInfo(G, p, amt, stack);
      h += `<div class="acts"><button class="btn" data-a="rzback">Zurück</button><button class="btn pri done" data-a="done" ${di.ok ? '' : 'disabled'}>${di.ok ? esc(di.sub) + ' ✓' : 'Bestätigen'}<small>${di.ok ? 'Tippen zum Bestätigen' : esc(di.sub)}</small></button></div>`;
    }
  }
  if (S.mode === 'local') {
    if (G.us >= 0 && G.us !== G.turn && G.P[G.us]) h += `<button class="btn sm" data-a="undo" data-seat="${num(G.us)}">${esc(G.P[G.us].name)}: letzte Aktion zurücknehmen</button>`;
  } else if (G.us === me && G.turn !== me && G.ph === 'play') h += '<button class="btn sm" data-a="undo">Meine letzte Aktion zurücknehmen</button>';
  pin.innerHTML = h;
}

/* ---------- Aktionen ---------- */
function afterChange() {
  if (S.mode === 'local') {
    const G = S.G;
    if (G.ph === 'play') { if (G.turn !== S.viewer) { S.viewer = -1; S.want = null; } }
    else S.viewer = -1;
    store.set('pk_local', G);
  } else if (S.mode === 'host') { hostSave(); hostPublish(); }
  if (S.G && S.G.ph === 'end' && S.lastEnd !== S.G.hand) { S.lastEnd = S.G.hand; Snd.play('win'); }
  render();
}

function doAct(a, seat) {
  const G = view();
  if (S.mode === 'guest') {
    S.seq++;
    const msg = { t: a.t, n: S.seq, v: G.v };
    if (a.ch) msg.ch = a.ch;
    S.pendV = G.v; S.want = null;
    S.room.presence({ a: msg, sg: null }).catch(() => {});
    render();
    setTimeout(() => { if (S.pendV === msg.v && S.seq === msg.n) { S.pendV = -1; render(); } }, 8000);
    return;
  }
  const i = seat != null ? seat : mySeat();
  const r = E.apply(S.G, i, a);
  if (r.err) { toast(r.err); return; }
  S.G = r.G; S.want = null;
  afterChange();
}

function quickAmount(G, me, q) {
  const p = G.P[me], den = G.cfg.den;
  const stack = E.val(den, p.ch), toCall = Math.max(0, G.curBet - p.bet);
  let amt;
  if (q === 'all') amt = stack;
  else if (q === 'call') amt = toCall;
  else if (q === 'half' || q === 'pot') {
    const potAll = G.P.reduce((a, x) => a + x.tot, 0) + toCall;
    let r = q === 'pot' ? potAll : Math.floor(potAll / 2);
    r = Math.max(G.minR, Math.floor(r / den[0]) * den[0]);
    amt = toCall + r;
  } else amt = toCall + G.minR;
  if (amt > stack) amt = stack;
  const c = p.ch.slice();
  const t = E.payAmount(den, c, amt);
  if (!t) return null;
  const test = p.ch.slice();
  return E.take(den, test, t) ? t : null;
}

function sendStaged() {
  if (S.mode === 'guest' && S.room) S.room.presence({ sg: S.want && S.want.some(x => x > 0) ? S.want : null }).catch(() => {});
  if (S.mode === 'host') hostPublish();
}

document.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-a]');
  if (!btn || btn.disabled) return;
  const G = view(); if (!G) return;
  const a = btn.dataset.a, me = mySeat();
  if (a === 'reveal') { S.viewer = G.turn; S.lastCat = -1; S.rz = false; S.foldAsk = false; render(); return; }
  if (a === 'next') { doAct({ t: 'next' }, me >= 0 ? me : 0); return; }
  if (a === 'newgame') { closeModal(); newGame(); return; }
  if (a === 'undo') { doAct({ t: 'undo' }, btn.dataset.seat != null ? num(btn.dataset.seat) : me); return; }
  if (a === 'forseat') { const t = G.turn; doAct({ t: G.curBet - G.P[t].bet > 0 ? 'fold' : 'check' }, t); return; }
  if (me < 0) return;
  const den = G.cfg.den;
  if (a === 'tap') {
    const j = num(btn.dataset.j);
    const w = S.want ? S.want.slice() : den.map(() => 0);
    w[j]++;
    if (!E.take(den, G.P[me].ch.slice(), w)) { btn.classList.add('shake'); return; }
    S.want = w; Snd.play('chip'); sendStaged(); render(); return;
  }
  if (a === 'untap') {
    const j = num(btn.dataset.j);
    if (S.want && S.want[j] > 0) { S.want[j]--; if (!S.want.some(x => x > 0)) S.want = null; Snd.play('chip'); sendStaged(); render(); }
    return;
  }
  if (a === 'clear') { S.want = null; sendStaged(); render(); return; }
  if (a === 'q') { const t = quickAmount(G, me, btn.dataset.q); if (t) { S.want = t; Snd.play('chip'); sendStaged(); render(); } return; }
  if (a === 'fold') {
    if (G.curBet - G.P[me].bet <= 0 && !S.foldAsk) { S.foldAsk = true; render(); return; }
    S.foldAsk = false; S.rz = false; doAct({ t: 'fold' }); return;
  }
  if (a === 'check') { S.rz = false; S.foldAsk = false; doAct({ t: 'check' }); return; }
  if (a === 'call') { S.rz = false; S.foldAsk = false; doAct({ t: 'call' }); return; }
  if (a === 'allin') { S.rz = false; S.foldAsk = false; doAct({ t: 'allin' }); return; }
  if (a === 'raise') {
    S.rz = true; S.foldAsk = false;
    const toCall = Math.max(0, G.curBet - G.P[me].bet);
    S.want = toCall > 0 ? quickAmount(G, me, 'call') : null;
    Snd.play('chip'); sendStaged(); render(); return;
  }
  if (a === 'rzback') { S.rz = false; S.want = null; sendStaged(); render(); return; }
  if (a === 'done') {
    const amt = S.want ? E.val(den, S.want) : 0;
    if (amt === 0) return;
    S.rz = false; doAct({ t: 'put', ch: S.want.slice() });
  }
});

/* ---------- Dialoge ---------- */
function openModal(html) { const m = $('#modal'); m.innerHTML = `<div class="mbox" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false; }
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }
$('#modal').addEventListener('click', ev => { if (ev.target.id === 'modal' || ev.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !$('#modal').hidden) closeModal(); });

const RANKS = [
  ['Royal Flush', 'As Ks Qs Js Ts', 'Ass bis Zehn in einer Farbe.'],
  ['Straight Flush', '9h 8h 7h 6h 5h', 'Fünf Karten in Reihe, alle in einer Farbe.'],
  ['Vierling', 'Kc Kd Kh Ks 3d', 'Vier Karten mit gleichem Wert.'],
  ['Full House', 'Qs Qh Qd 7c 7s', 'Ein Drilling und ein Paar.'],
  ['Flush', 'Ad Jd 8d 5d 2d', 'Fünf Karten in einer Farbe.'],
  ['Straße', 'Tc 9d 8s 7h 6c', 'Fünf Karten in Reihe. Ass zählt hoch oder niedrig (A-2-3-4-5).'],
  ['Drilling', '8c 8d 8h Ks 2d', 'Drei Karten mit gleichem Wert.'],
  ['Zwei Paare', 'Jh Jc 4s 4d Ah', 'Zwei verschiedene Paare.'],
  ['Ein Paar', '9s 9h Kd 6c 3s', 'Zwei Karten mit gleichem Wert.'],
  ['Höchste Karte', 'Ah Qd 9c 6s 3h', 'Nichts davon: die höchste Karte zählt.']
];
function openRanks() {
  openModal(`<div class="mhead"><h3>Hand-Rangfolge</h3><button class="btn sm" data-close>Schließen</button></div>
  <div class="ranks">${RANKS.map(r => { const ev = E.evalCards(cc(r[1])); const ring = new Set(ev.main); return `<div><b>${esc(r[0])}</b><div class="mini">${cc(r[1]).map(c => cardHTML(c, ring.has(c) ? 'ring' : '')).join('')}</div><span class="mut">${esc(r[2])}</span></div>`; }).join('')}</div>
  <p class="mut">Jeder bekommt 2 eigene Karten, 5 liegen offen in der Mitte. Aus diesen 7 zählt die beste Kombination aus 5 Karten. Bei gleicher Hand entscheiden die Beikarten, sonst wird der Pot geteilt.</p>`);
}
function openLog() {
  const G = view();
  openModal(`<div class="mhead"><h3>Verlauf</h3><button class="btn sm" data-close>Schließen</button></div><div class="logl">${(G.log || []).slice().reverse().map(l => `<div>${esc(l)}</div>`).join('') || '<div>Noch nichts passiert.</div>'}</div>`);
}
function openOwner() {
  const G = S.G; if (!G) return;
  const c = G.nextCfg || G.cfg, den = G.cfg.den;
  const between = G.ph !== 'play';
  const rows = G.P.map((p, i) => `<div class="box"><div class="row"><b>${esc(p.name)}</b><span class="mut">${E.val(den, p.ch)} Chips</span></div><div class="row" style="margin-top:8px">${den.map((d, j) => `<label class="field" style="width:84px"><span><span class="chip" style="${chipStyle(G.cfg.col, j)};--s:22px;font-size:0"></span> ${d}</span><input type="number" min="0" inputmode="numeric" value="0" data-rb="${i}.${j}"></label>`).join('')}<button class="btn sm" data-rebuy="${i}">Geben</button></div></div>`).join('');
  openModal(`<div class="mhead"><h3>Tisch</h3><button class="btn sm" data-close>Schließen</button></div>
  ${S.mode === 'host' ? `<p>Tisch-Code: <span class="code" style="font-size:28px">${esc(S.code)}</span></p>` : ''}
  <div class="box"><h3>Blinds</h3><div class="grid2"><label class="field"><span>Small Blind</span><input type="number" id="oSb" value="${num(c.sb)}"></label><label class="field"><span>Big Blind</span><input type="number" id="oBb" value="${num(c.bb)}"></label><label class="field"><span>Ante</span><input type="number" id="oAnte" value="${num(c.ante)}"></label></div><p class="mut">Gilt ab der nächsten Hand.</p><button class="btn pri" data-oblinds>Übernehmen</button></div>
  <h3 style="margin-top:18px;font-size:19px">Chips nachkaufen</h3>${between ? rows : '<p class="mut">Das geht zwischen zwei Händen.</p>'}
  <div class="row" style="margin-top:18px"><button class="btn red" data-oend>Spiel beenden</button></div>`);
}
$('#modal').addEventListener('click', ev => {
  const G = S.G;
  if (ev.target.closest('[data-oblinds]') && G) {
    const unit = G.cfg.den[0];
    const sb = num($('#oSb').value), bb = num($('#oBb').value), ante = num($('#oAnte').value);
    if (sb <= 0 || bb < sb || sb % unit || bb % unit || ante < 0 || ante % unit) { toast('Blinds müssen Vielfache von ' + unit + ' sein, Big Blind ≥ Small Blind.'); return; }
    G.nextCfg = { sb, bb, ante }; G.v++;
    toast('Neue Blinds gelten ab der nächsten Hand.'); closeModal(); afterChange();
  }
  const rb = ev.target.closest('[data-rebuy]');
  if (rb && G && G.ph !== 'play') {
    const i = num(rb.dataset.rebuy);
    const ch = G.cfg.den.map((d, j) => Math.max(0, num(($(`[data-rb="${i}.${j}"]`) || {}).value)));
    if (!ch.some(x => x > 0)) { toast('Trage ein, wie viele Münzen dazukommen.'); return; }
    E.addChips(G, i, ch); toast(G.P[i].name + ' hat jetzt ' + E.val(G.cfg.den, G.P[i].ch) + ' Chips.');
    afterChange(); openOwner();
  }
  if (ev.target.closest('[data-oend]')) {
    openModal(`<h3>Spiel wirklich beenden?</h3><p class="mut">Der Spielstand wird gelöscht.</p><div class="row"><button class="btn red" data-oendyes>Beenden</button><button class="btn" data-close>Abbrechen</button></div>`);
  }
  if (ev.target.closest('[data-oendyes]')) {
    if (S.mode === 'local') store.del('pk_local');
    if (S.mode === 'host') { store.del('pk_host'); S.G = null; if (S.room && S.room.forget) S.room.forget(); }
    closeModal(); goHome();
  }
  if (ev.target.closest('[data-leaveyes]')) { closeModal(); goHome(); }
});
const HELP = [
  ['Karten', 'Jeder bekommt 2 eigene Karten. Nur du siehst deine. In der Mitte kommen nacheinander 5 Karten für alle dazu: erst 3 (Flop), dann 1 (Turn), dann 1 (River).'],
  ['Wer ist dran?', 'Der Spieler mit dem gelben Namensschild. Unten steht groß „Du bist dran“, sobald du an der Reihe bist.'],
  ['Deine Knöpfe', 'Wenn du dran bist, wählst du: Fold (rot) = aussteigen, Check (blau) = nichts setzen, Call (grün) = gleich viel wie der Gegner legen, Raise (orange) = erhöhen.'],
  ['Raise', 'Nach „Raise“ liegt der Betrag zum Mitgehen schon bereit. Tippe Münzen dazu – das ist deine Erhöhung. Gelegte Münzen antippen nimmt sie zurück. Schon die kleinste Münze mehr reicht. Dann unten bestätigen.'],
  ['Was hat der Gegner gemacht?', 'Über „Du bist dran“ steht farbig die letzte Aktion, z. B. „Max erhöht um 100 auf 150“ oder „Max hat gecheckt“. Am Sitz jedes Spielers steht dasselbe als farbiges Schild.'],
  ['Fold', 'Du gibst deine Karten ab. Was du schon gesetzt hast, ist weg. Wenn du kostenlos checken könntest, fragt das Spiel einmal nach.'],
  ['Deine Hand', 'Unter deinen Karten steht deine beste Hand (z. B. Straße). Die Karten dazu sind rot umrandet. Das siehst nur du.'],
  ['Gewinnen', 'Die beste Hand aus 5 der 7 Karten gewinnt den Pot. Am Ende deckt nur der Gewinner seine Karten auf. Oder alle anderen steigen aus.'],
  ['Vertippt?', 'Solange der Nächste noch nichts gemacht hat, kannst du deine letzte Aktion zurücknehmen.']
];
function openHelp() {
  openModal(`<div class="mhead"><h3>So funktioniert's</h3><button class="btn sm" data-close>Verstanden</button></div><div class="helpl">${HELP.map(x => `<div><b>${esc(x[0])}</b><span>${esc(x[1])}</span></div>`).join('')}</div><button class="btn sm" data-menu="ranks" style="margin-top:14px">Welche Hand ist besser? Rangfolge ansehen</button>`);
}
function openMenu() {
  const items = [
    ['help', "So funktioniert's"], ['ranks', 'Welche Hand ist besser?'], ['log', 'Was ist passiert? (Verlauf)']
  ];
  if (isOwner() && S.G) items.push(['owner', 'Tisch: Blinds & Chips nachkaufen']);
  items.push(['sound', Snd.on ? 'Ton ausschalten' : 'Ton einschalten'], ['leave', 'Zum Hauptmenü']);
  openModal(`<div class="mhead"><h3>Menü</h3><button class="btn sm" data-close>Schließen</button></div><div class="mlist">${items.map(x => `<button class="btn" data-menu="${x[0]}">${esc(x[1])}</button>`).join('')}</div>`);
}
document.addEventListener('click', ev => {
  const o = ev.target.closest('[data-menu]');
  if (!o) return;
  const k = o.dataset.menu;
  if (k === 'help') openHelp();
  else if (k === 'ranks') openRanks();
  else if (k === 'log') openLog();
  else if (k === 'owner') openOwner();
  else if (k === 'sound') { Snd.on = !Snd.on; store.set('pk_snd', Snd.on); if (Snd.on) Snd.play('chip'); openMenu(); }
  else if (k === 'leave') {
    const txt = S.mode === 'guest' ? 'Du verlässt den Tisch. Mit demselben Code kommst du wieder auf deinen Platz.' : 'Das Spiel bleibt gespeichert. Du kannst es im Hauptmenü fortsetzen.';
    openModal(`<h3>Zum Hauptmenü?</h3><p class="mut">${txt}</p><div class="row"><button class="btn pri" data-leaveyes>Zum Hauptmenü</button><button class="btn" data-close>Abbrechen</button></div>`);
  }
});
$('#bMenu').addEventListener('click', openMenu);

/* ---------- Einrichtung ---------- */
function setupPlayers() {
  if (S.mode === 'host') return S.lobby.filter(p => !S.kicked.has(p.id));
  return D.names.map((n, i) => ({ id: 'L' + i, name: n }));
}
const countsFor = i => (D.same ? D.common : (D.per[i] || D.common));

function renderSetup() {
  const host = S.mode === 'host';
  const pl = setupPlayers();
  while (D.per.length < Math.max(pl.length, 6)) D.per.push(D.common.slice());
  D.per = D.per.map(r => D.den.map((d, j) => num(r[j])));
  let players;
  if (host) {
    players = `<div class="box"><h3>Tisch-Code</h3><div class="code">${esc(S.code)}</div>
    <p class="mut">Mitspieler öffnen diese Seite auf ihrem Gerät, tippen auf „Online beitreten“ und wählen deinen Tisch oder geben den Code ein.${Net.kind === 'claude' ? ' Dafür musst du die Seite oben über „Teilen“ mit ihnen teilen; sie brauchen ein Claude-Konto.' : ''}</p>
    <label class="field" style="max-width:320px;margin-top:10px"><span>Dein Name</span><input type="text" maxlength="14" data-hostname value="${esc(S.lobby[0] ? S.lobby[0].name : '')}"></label>
    <div class="plist">${pl.map((p, i) => `<div><span class="dot ${p.id === CID || S.guests.has(p.id) ? '' : 'off'}"></span><span class="sp">${esc(p.name)}${p.id === CID ? ' (du, Gastgeber)' : ''}</span>${p.id !== CID ? `<button class="x" data-kick="${esc(p.id)}">entfernen</button>` : ''}</div>`).join('')}</div>
    ${pl.length < 2 ? '<p class="mut">Warte auf Mitspieler …</p>' : ''}</div>`;
  } else {
    players = `<div class="box"><h3>Spieler</h3><div class="row" style="margin-bottom:10px"><span class="stepper"><button class="btn sm" data-np="-1" aria-label="Weniger Spieler">−</button><b>${D.names.length}</b><button class="btn sm" data-np="1" aria-label="Mehr Spieler">+</button></span><span class="mut">2 bis 6 Spieler</span></div>
    <div class="names">${D.names.map((n, i) => `<input type="text" maxlength="14" data-name="${i}" value="${esc(n)}" aria-label="Name Spieler ${i + 1}">`).join('')}</div>
    <p class="mut" style="margin-top:8px">Vor jedem Zug wird der Bildschirm verdeckt, bis der nächste Spieler „Karten zeigen“ tippt.</p></div>`;
  }
  const head = D.den.map((d, j) => `<th><div class="denh"><button class="chip" data-col="${j}" style="${chipStyle(D.col, j)};--s:44px" title="Farbe ändern" aria-label="Farbe der Münze ${d} ändern"><span>${chipLabel(d)}</span></button><input type="number" min="1" inputmode="numeric" data-den="${j}" value="${d}" aria-label="Wert der Münze">${D.den.length > 1 ? `<button class="x" data-rmden="${j}">entfernen</button>` : ''}</div></th>`).join('');
  const rowsSrc = D.same ? [{ name: 'Jeder Spieler', i: 0 }] : pl.map((p, i) => ({ name: p.name, i }));
  const rows = rowsSrc.map(r => `<tr><td>${esc(r.name)}</td>${D.den.map((d, j) => `<td><input type="number" min="0" inputmode="numeric" data-cnt="${r.i}.${j}" value="${num(countsFor(r.i)[j])}" aria-label="Anzahl Münzen ${d}"></td>`).join('')}<td class="tot" data-tot="${r.i}">${E.val(D.den, countsFor(r.i))}</td></tr>`).join('');
  const html = `<div class="top"><button class="btn sm" data-back>← Menü</button></div>
  <div class="page"><h2>${host ? 'Online-Tisch' : 'Neues Spiel'}</h2><p class="mut">${host ? 'Du bist der Gastgeber und legst die Regeln fest.' : 'Abwechselnd auf diesem Gerät spielen.'}</p>
  ${players}
  <div class="box"><h3>Münzen: wer bekommt wie viele?</h3>
    <label class="chk"><input type="checkbox" data-same ${D.same ? 'checked' : ''}> Alle bekommen gleich viele</label>
    <div class="ctab"><table><thead><tr><th>Wert</th>${head}<th>Summe</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="row" style="margin-top:10px"><button class="btn sm" data-addden>+ Münzsorte</button><span class="mut">Tippe auf eine Münze, um ihre Farbe zu ändern.</span></div>
  </div>
  <div class="box"><h3>Blinds</h3><div class="grid2">
    <label class="field"><span>Small Blind</span><input type="number" min="1" data-cfg="sb" value="${num(D.sb)}"></label>
    <label class="field"><span>Big Blind</span><input type="number" min="1" data-cfg="bb" value="${num(D.bb)}"></label>
    <label class="field"><span>Ante (0 = keine)</span><input type="number" min="0" data-cfg="ante" value="${num(D.ante)}"></label>
    <label class="field"><span>Blinds verdoppeln alle … Hände (0 = nie)</span><input type="number" min="0" data-cfg="inc" value="${num(D.inc)}"></label>
  </div></div>
  <div class="box"><h3>Setzen &amp; Erhöhen</h3>
    <label class="chk"><input type="checkbox" data-free ${D.free !== false ? 'checked' : ''}> Schon mit der kleinsten Münze setzen und erhöhen</label>
    <p class="mut" style="margin:4px 0 0">Man muss nur mindestens so viel legen wie der Spieler davor. Ohne Haken gilt die offizielle Turnierregel: Mindesteinsatz = Big Blind, jede Erhöhung mindestens so groß wie die letzte.</p>
  </div>
  <div class="errs" id="serr"></div></div>
  <div class="sticky"><button class="btn pri" data-start ${host && pl.length < 2 ? 'disabled' : ''}>Spiel starten</button></div>`;
  $('#setup').innerHTML = html;
}

function validate() {
  const errs = [];
  const den = D.den.map(num);
  if (den.some(d => d < 1)) errs.push('Jeder Münzwert muss mindestens 1 sein.');
  if (new Set(den).size !== den.length) errs.push('Zwei Münzsorten haben denselben Wert.');
  const unit = Math.min.apply(null, den);
  if (den.some(d => d % unit)) errs.push('Alle Münzwerte müssen Vielfache der kleinsten Münze (' + unit + ') sein.');
  if (D.sb < 1 || D.sb % unit) errs.push('Der Small Blind muss ein Vielfaches von ' + unit + ' sein.');
  if (D.bb < D.sb || D.bb % unit) errs.push('Der Big Blind muss mindestens so groß wie der Small Blind und ein Vielfaches von ' + unit + ' sein.');
  if (D.ante < 0 || D.ante % unit) errs.push('Die Ante muss 0 oder ein Vielfaches von ' + unit + ' sein.');
  const pl = setupPlayers();
  if (pl.length < 2) errs.push('Es braucht mindestens 2 Spieler.');
  pl.forEach((p, i) => { if (E.val(den, countsFor(i)) <= 0) errs.push((p.name || 'Ein Spieler') + ' hat keine Münzen.'); });
  return errs;
}
function sortedCfg() {
  const idx = D.den.map((d, j) => j).sort((a, b) => D.den[a] - D.den[b]);
  return { idx, den: idx.map(j => num(D.den[j])), col: idx.map(j => num(D.col[j])) };
}
function startGame() {
  const errs = validate();
  if (errs.length) { $('#serr').innerHTML = errs.map(esc).join('<br>'); return; }
  saveDraft();
  const { idx, den, col } = sortedCfg();
  const cfg = { den, col, sb: num(D.sb), bb: num(D.bb), ante: num(D.ante), inc: num(D.inc), free: D.free !== false };
  const pl = setupPlayers();
  const players = pl.map((p, i) => ({ id: p.id, name: clean(p.name) || 'Spieler ' + (i + 1), ch: idx.map(j => num(countsFor(i)[j])) }));
  if (S.mode === 'host') players.forEach(p => { if (p.id !== CID && !S.guests.has(p.id)) p.offlineAtStart = true; });
  const G = E.newGame(cfg, players.filter(p => !p.offlineAtStart));
  if (G.P.length < 2) { toast('Es sind nicht genug Spieler online.'); return; }
  E.startHand(G);
  S.G = G; S.viewer = -1; S.want = null; S.rHand = -1;
  if (S.mode === 'host') { S.encCache.clear(); }
  enterGame(); afterChange();
}
function enterGame() {
  show('game'); render();
  if (!store.get('pk_help', false)) { store.set('pk_help', true); openHelp(); }
}

const setupEl = $('#setup');
setupEl.addEventListener('input', ev => {
  const t = ev.target;
  if (t.dataset.name != null) { D.names[num(t.dataset.name)] = t.value; saveDraft(); }
  else if (t.dataset.hostname != null) { const n = clean(t.value); if (S.lobby[0]) S.lobby[0].name = n || 'Gastgeber'; myName = n; store.set('pk_name', n); hostPublish(); }
  else if (t.dataset.cfg) { D[t.dataset.cfg] = Math.max(0, num(t.value)); saveDraft(); }
  else if (t.dataset.den != null) { D.den[num(t.dataset.den)] = Math.max(0, num(t.value)); const ch = setupEl.querySelector(`[data-col="${t.dataset.den}"] span`); if (ch) ch.textContent = chipLabel(t.value); updTotals(); saveDraft(); }
  else if (t.dataset.cnt) {
    const [i, j] = t.dataset.cnt.split('.').map(num);
    const v = Math.max(0, num(t.value));
    if (D.same) D.common[j] = v; else D.per[i][j] = v;
    updTotals(); saveDraft();
  }
});
function updTotals() { setupEl.querySelectorAll('[data-tot]').forEach(el => { el.textContent = E.val(D.den.map(num), countsFor(num(el.dataset.tot))); }); }
setupEl.addEventListener('change', ev => {
  const t = ev.target;
  if (t.dataset.free != null) { D.free = t.checked; saveDraft(); }
  if (t.dataset.same != null) { if (!t.checked) D.per = D.per.map(() => D.common.slice()); D.same = t.checked; saveDraft(); renderSetup(); }
});
setupEl.addEventListener('click', ev => {
  const t = ev.target.closest('button'); if (!t) return;
  if (t.dataset.back != null) { goHome(); return; }
  if (t.dataset.np) { const n = D.names.length + num(t.dataset.np); if (n >= 2 && n <= 6) { if (n > D.names.length) D.names.push('Spieler ' + n); else D.names.pop(); saveDraft(); renderSetup(); } return; }
  if (t.dataset.col != null) { const j = num(t.dataset.col); D.col[j] = (num(D.col[j]) + 1) % PAL.length; saveDraft(); renderSetup(); return; }
  if (t.dataset.rmden != null) { const j = num(t.dataset.rmden); D.den.splice(j, 1); D.col.splice(j, 1); D.common.splice(j, 1); D.per.forEach(r => r.splice(j, 1)); saveDraft(); renderSetup(); return; }
  if (t.dataset.addden != null) {
    if (D.den.length >= 8) { toast('Höchstens 8 Münzsorten.'); return; }
    const mx = Math.max.apply(null, D.den.map(num).concat([1]));
    const used = new Set(D.col.map(num)); let c = 0; while (used.has(c) && c < PAL.length - 1) c++;
    D.den.push(mx * 2); D.col.push(c); D.common.push(0); D.per.forEach(r => r.push(0)); saveDraft(); renderSetup(); return;
  }
  if (t.dataset.kick) { S.kicked.add(t.dataset.kick); S.lobby = S.lobby.filter(p => p.id !== t.dataset.kick); renderSetup(); hostPublish(); return; }
  if (t.dataset.start != null) startGame();
});

/* ---------- Gastgeber (online) ---------- */
function hostSave() { if (S.mode === 'host') store.set('pk_host', { code: S.code, G: S.G, lobby: S.lobby }); }

let pubBusy = false, pubAgain = false, lastPub = '', lastAd = '';
async function buildHostPresence() {
  let s;
  const e = {};
  if (!S.G) s = { ph: 'lobby', v: 0, L: setupPlayers().map(p => ({ n: p.name, o: p.id === CID || S.guests.has(p.id) ? 1 : 0 })) };
  else {
    const G = S.G;
    s = pubState(G);
    s.off = G.P.map((p, i) => i).filter(i => G.P[i].id !== CID && !S.guests.has(G.P[i].id));
    if (S.err) s.err = S.err;
    for (const p of G.P) {
      if (p.id === CID || !Array.isArray(p.h) || p.h.length !== 2) continue;
      const g = S.guests.get(p.id); if (!g) continue;
      const key = p.id + '|' + G.hand + '|' + g.pk + '|' + p.h.join(',');
      let x = S.encCache.get(key);
      if (!x) { x = await Crypt.enc(g.pk, p.h); S.encCache.set(key, x); }
      e[p.id] = { h: G.hand, x };
    }
  }
  const pres = { r: 'h', cid: CID, s, k: Crypt.pub, e, sg: S.want && S.want.some(x => x > 0) ? S.want : null };
  if (JSON.stringify(pres).length > 3900 && s.log) s.log = s.log.slice(-2);
  if (JSON.stringify(pres).length > 3900) s.log = [];
  return pres;
}
async function hostPublish() {
  if (S.mode !== 'host' || !S.room) return;
  if (pubBusy) { pubAgain = true; return; }
  pubBusy = true;
  try {
    do {
      pubAgain = false;
      const pres = await buildHostPresence();
      const js = JSON.stringify(pres);
      if (js !== lastPub) { lastPub = js; await S.room.presence(pres).catch(() => {}); }
      const ad = { g: S.code, n: (S.lobby[0] && S.lobby[0].name) || 'Gastgeber', c: S.G ? S.G.P.length : setupPlayers().length, ph: S.G ? 'play' : 'lobby' };
      const ajs = JSON.stringify(ad);
      if (ajs !== lastAd && Net.lobby) { lastAd = ajs; Net.lobby.presence({ ad }).catch(() => {}); }
    } while (pubAgain);
  } finally { pubBusy = false; }
}

function hostPeers() {
  if (S.mode !== 'host' || !S.room) return;
  const gs = new Map();
  for (const p of S.room.peers()) {
    if (p.sameTab) continue;
    const pr = p.presence || {};
    if (pr.r !== 'g' || typeof pr.cid !== 'string' || !/^c[a-z0-9]{3,16}$/.test(pr.cid) || pr.cid === CID) continue;
    gs.set(pr.cid, { name: clean(pr.n) || 'Gast', pk: typeof pr.k === 'string' ? pr.k.slice(0, 200) : '', a: pr.a, sg: pr.sg });
  }
  const before = [...S.guests.keys()].join();
  S.guests = gs;
  if (!S.G) {
    let changed = before !== [...gs.keys()].join();
    for (const [cid, g] of gs) {
      if (S.kicked.has(cid)) continue;
      const ex = S.lobby.find(x => x.id === cid);
      if (!ex) { if (S.lobby.length < 6) { S.lobby.push({ id: cid, name: g.name }); changed = true; } }
      else if (ex.name !== g.name) { ex.name = g.name; changed = true; }
    }
    if (changed && S.screen === 'setup') {
      const f = document.activeElement && document.activeElement.closest && document.activeElement.closest('#setup') ? document.activeElement : null;
      if (!f) renderSetup();
      else { const pl = $('.plist'); if (pl) renderSetupPlayersOnly(); }
    }
    hostSave(); hostPublish();
    return;
  }
  const G = S.G;
  let changed = false;
  S.stg = {};
  for (const [cid, g] of gs) {
    const seat = S.G.P.findIndex(p => p.id === cid);
    if (seat < 0) continue;
    if (G.P[seat].name !== g.name && g.name) { G.P[seat].name = g.name; }
    const a = g.a;
    if (a && typeof a === 'object' && a.v === S.G.v && typeof a.t === 'string') {
      const act = { t: String(a.t).slice(0, 8) };
      if (Array.isArray(a.ch)) act.ch = a.ch.slice(0, 8).map(x => Math.max(0, num(x)));
      if (act.t === 'next') act.t = 'next';
      const r = E.apply(S.G, seat, act);
      if (r.err) S.err = { i: seat, m: r.err, n: num(a.n), v: S.G.v };
      else { S.G = r.G; S.err = null; changed = true; }
    }
    if (Array.isArray(g.sg) && S.G.turn === seat) S.stg[seat] = g.sg.slice(0, 8).map(x => Math.max(0, num(x)));
  }
  if (changed) { S.want = S.G.turn === mySeat() ? S.want : null; afterChange(); }
  else { hostPublish(); if (S.screen === 'game') render(); }
}
function renderSetupPlayersOnly() {
  const pl = setupPlayers();
  const el = $('.plist'); if (!el) return;
  el.innerHTML = pl.map(p => `<div><span class="dot ${p.id === CID || S.guests.has(p.id) ? '' : 'off'}"></span><span class="sp">${esc(p.name)}${p.id === CID ? ' (du, Gastgeber)' : ''}</span>${p.id !== CID ? `<button class="x" data-kick="${esc(p.id)}">entfernen</button>` : ''}</div>`).join('');
  const st = $('[data-start]'); if (st) st.disabled = pl.length < 2;
}

async function hostOpen(resume) {
  if (!(await Net.ready)) { toast('Online ist hier nicht verfügbar.'); return; }
  S.mode = 'host'; S.G = null; S.guests = new Map(); S.kicked = new Set(); S.stg = {}; S.err = null; lastPub = ''; lastAd = '';
  if (resume) { S.code = resume.code; S.G = resume.G; S.lobby = resume.lobby || []; }
  else { S.code = newCode(); S.lobby = [{ id: CID, name: myName || 'Gastgeber' }]; }
  S.room = await gameRoom(S.code);
  S.unsub = S.room.onPeers(() => hostPeers());
  hostSave();
  if (S.G) enterGame(); else { show('setup'); renderSetup(); }
  hostPublish();
}

/* ---------- Mitspieler (online) ---------- */
async function guestJoin(code) {
  code = String(code || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  if (!code) { toast('Bitte gib den Tisch-Code ein.'); return; }
  if (!myName) { toast('Bitte gib zuerst deinen Namen ein.'); return; }
  if (!(await Net.ready)) { toast('Online ist hier nicht verfügbar.'); return; }
  S.mode = 'guest'; S.code = code; S.PV = null; S.hole = null; S.holeHand = -1; S.holeX = ''; S.pendV = -1; S.stg = {}; S.hostOnline = false;
  S.room = await gameRoom(code);
  await S.room.presence({ r: 'g', cid: CID, n: myName, k: Crypt.pub, a: null, sg: null }).catch(() => {});
  S.unsub = S.room.onPeers(() => guestPeers());
  store.set('pk_guest', { code });
  show('wait'); renderWait();
  setTimeout(() => { if (S.mode === 'guest' && !S.PV) renderWait(); }, 5000);
}
async function guestPeers() {
  if (S.mode !== 'guest' || !S.room) return;
  const peers = S.room.peers();
  const host = peers.find(p => !p.sameTab && p.presence && p.presence.r === 'h' && p.presence.s && typeof p.presence.s === 'object');
  if (!host) { const was = S.hostOnline; S.hostOnline = false; if (S.screen === 'wait') renderWait(); else if (S.screen === 'game') { if (was) toast('Der Gastgeber ist gerade nicht verbunden …'); render(); } return; }
  S.hostOnline = !host.offline;
  const pr = host.presence, s = pr.s;
  if (s.ph !== 'lobby' && (!Array.isArray(s.P) || !s.cfg || !Array.isArray(s.cfg.den) || !Array.isArray(s.board))) return;
  S.PV = s; S.hostPk = typeof pr.k === 'string' ? pr.k : '';
  S.stg = {};
  if (Array.isArray(s.P)) {
    const seatOf = cid => s.P.findIndex(q => q.id === cid);
    peers.forEach(p => { const q = p.presence || {}; if (!p.sameTab && q.r === 'g' && Array.isArray(q.sg)) { const i = seatOf(q.cid); if (i >= 0 && i === s.turn) S.stg[i] = q.sg; } });
    if (Array.isArray(pr.sg)) { const i = seatOf(pr.cid); if (i >= 0 && i === s.turn) S.stg[i] = pr.sg; }
  }
  const mine = pr.e && pr.e[CID];
  if (mine && (mine.h !== S.holeHand || mine.x !== S.holeX)) {
    const h = await Crypt.dec(S.hostPk, mine.x);
    if (Array.isArray(h) && h.length === 2) { S.hole = h.map(num); S.holeHand = mine.h; S.holeX = mine.x; }
  }
  if (S.pendV >= 0) {
    if (s.v !== S.pendV) S.pendV = -1;
    else if (s.err && s.err.n === S.seq) { toast(s.err.m); S.pendV = -1; }
  }
  if (s.ph === 'lobby') { if (S.screen !== 'wait') show('wait'); renderWait(); }
  else { if (S.screen !== 'game') { S.rHand = -1; show('game'); } render(); }
}
function renderWait() {
  const s = S.PV;
  let body;
  if (!S.hostOnline && !s) body = '<p class="status">Suche den Tisch … Falls nichts passiert: Stimmt der Code und hat der Gastgeber den Tisch offen?</p>';
  else if (!S.hostOnline) body = '<p class="status">Der Gastgeber ist gerade nicht verbunden. Warte kurz …</p>';
  else body = `<div class="box"><h3>Am Tisch</h3><div class="plist">${(s && s.L ? s.L : []).map(p => `<div><span class="dot ${p.o ? '' : 'off'}"></span><span class="sp">${esc(p.n)}</span></div>`).join('')}</div></div><p class="status" style="margin-top:16px">Warte, bis der Gastgeber das Spiel startet …</p>`;
  $('#wait').innerHTML = `<div class="top"><button class="btn sm" data-back2>← Menü</button></div><div class="page"><h2>Tisch ${esc(S.code)}</h2><p class="mut">Du spielst als <b>${esc(myName)}</b>.</p>${body}</div>`;
}
$('#wait').addEventListener('click', ev => { if (ev.target.closest('[data-back2]')) goHome(); });

function renderJoin() {
  const ads = [];
  if (Net.lobby) Net.lobby.peers().forEach(p => { const ad = p.presence && p.presence.ad; if (ad && typeof ad.g === 'string' && !p.sameTab) ads.push(ad); });
  const list = ads.length ? ads.map(ad => `<div><span class="dot"></span><span class="sp"><b>${esc(clean(ad.n))}</b> · ${num(ad.c)} Spieler · Code ${esc(String(ad.g).slice(0, 12))}${ad.ph === 'play' ? ' · läuft' : ''}</span><button class="btn sm pri" data-jcode="${esc(String(ad.g).slice(0, 12))}">Beitreten</button></div>`).join('') : '<p class="mut">Gerade ist kein offener Tisch zu sehen. Du kannst auch den Code eingeben.</p>';
  const nameEl = $('#jName');
  if (nameEl && S.screen === 'join') { $('#ads').innerHTML = list; return; }
  $('#join').innerHTML = `<div class="top"><button class="btn sm" data-back3>← Menü</button></div><div class="page"><h2>Online beitreten</h2>
  <div class="box"><label class="field" style="max-width:320px"><span>Dein Name</span><input id="jName" type="text" maxlength="14" value="${esc(myName)}"></label></div>
  <div class="box"><h3>Offene Tische</h3><div class="plist" id="ads">${list}</div></div>
  <div class="box"><h3>Mit Code beitreten</h3><div class="row"><input id="jCode" type="text" maxlength="12" placeholder="z. B. k7m2p" autocapitalize="off" autocomplete="off" style="max-width:220px"><button class="btn pri" data-jgo>Beitreten</button></div></div></div>`;
}
$('#join').addEventListener('input', ev => { if (ev.target.id === 'jName') { myName = clean(ev.target.value); store.set('pk_name', myName); } });
$('#join').addEventListener('click', ev => {
  if (ev.target.closest('[data-back3]')) { goHome(); return; }
  const j = ev.target.closest('[data-jcode]'); if (j) { guestJoin(j.dataset.jcode); return; }
  if (ev.target.closest('[data-jgo]')) guestJoin($('#jCode').value);
});

/* ---------- Start & Menü ---------- */
function newGame() {
  if (S.mode === 'local') { store.del('pk_local'); S.G = null; show('setup'); renderSetup(); }
  else if (S.mode === 'host') { store.del('pk_host'); S.G = null; S.stg = {}; hostSave(); show('setup'); renderSetup(); hostPublish(); }
}
function goHome() {
  if (S.mode === 'host' || S.mode === 'guest') leaveRoom();
  S.mode = null; S.G = null; S.PV = null; S.want = null; S.viewer = -1;
  closeModal(); show('home'); $('#cover').hidden = true; renderResume();
if (window.ResizeObserver) { const feltRO = new ResizeObserver(() => { const G = view(); if (S.screen === 'game' && G && G.P) renderTable(G); }); feltRO.observe($('#felt')); }
}
function renderResume() {
  const loc = store.get('pk_local', null), host = store.get('pk_host', null), gst = store.get('pk_guest', null);
  let h = '';
  if (loc && loc.P && loc.ph !== 'over') h += `<button class="btn" data-res="local">Weiterspielen: ${esc(loc.P.map(p => p.name).join(', '))} (Hand ${num(loc.hand)})</button>`;
  if (host && host.code) h += `<button class="btn" data-res="host" ${Net.lobby ? '' : 'disabled'}>Online-Tisch ${esc(host.code)} fortsetzen</button>`;
  if (gst && gst.code && myName) h += `<button class="btn" data-res="guest" ${Net.lobby ? '' : 'disabled'}>Wieder an Tisch ${esc(gst.code)} setzen</button>`;
  $('#resume').innerHTML = h;
}
$('#resume').addEventListener('click', ev => {
  const b = ev.target.closest('[data-res]'); if (!b) return;
  const k = b.dataset.res;
  if (k === 'local') { S.mode = 'local'; S.G = store.get('pk_local', null); S.viewer = -1; S.rHand = -1; enterGame(); }
  if (k === 'host') hostOpen(store.get('pk_host', null));
  if (k === 'guest') guestJoin(store.get('pk_guest', {}).code);
});
$('#bLocal').addEventListener('click', () => { S.mode = 'local'; show('setup'); renderSetup(); });
$('#bHost').addEventListener('click', () => hostOpen(null));
$('#bJoin').addEventListener('click', () => { show('join'); renderJoin(); });

$('#bHost').disabled = true; $('#bJoin').disabled = true;
Net.ready.then(ok => {
  $('#bHost').disabled = !ok; $('#bJoin').disabled = !ok;
  $('#netline').textContent = ok ? 'Online bereit: Tisch eröffnen oder beitreten.'
    : (Net.kind === 'claude' ? 'Online ist in dieser Ansicht nicht verfügbar. Auf einem Gerät spielen geht immer.'
      : 'Für Online-Spiele muss die Seite über den mitgelieferten Server laufen (siehe Anleitung). Auf einem Gerät spielen geht immer.');
  if (ok) Net.lobby.onPeers(() => { if (S.screen === 'join') renderJoin(); });
  renderResume();
});
renderResume();
if (window.ResizeObserver) { const feltRO = new ResizeObserver(() => { const G = view(); if (S.screen === 'game' && G && G.P) renderTable(G); }); feltRO.observe($('#felt')); }
}
