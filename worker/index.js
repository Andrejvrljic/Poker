/* Cloudflare Worker: liefert die Seite aus (public/) und verbindet die Spieler.
   Ein Durable Object („PokerHub“) hält alle Räume und Verbindungen.
   Seine SQLite-Datenbank speichert den letzten Stand jedes Tisches, damit er
   einen Verbindungsabbruch des Gastgebers oder einen Neustart übersteht. */

import INDEX from '../public/index.html';
import ENGINE from '../public/js/engine.js';
import APP from '../public/js/app.js';

const FILES = {
  '/': [INDEX, 'text/html; charset=utf-8'],
  '/index.html': [INDEX, 'text/html; charset=utf-8'],
  '/js/engine.js': [ENGINE, 'text/javascript; charset=utf-8'],
  '/js/app.js': [APP, 'text/javascript; charset=utf-8']
};
const ROOM_RE = /^[a-z0-9][a-z0-9_.-]{0,47}$/;
const KEEP_MS = 3 * 24 * 60 * 60 * 1000; // gespeicherte Tische 3 Tage aufheben
const MAX_PRES = 8192;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      const hub = env.HUB.get(env.HUB.idFromName('hub'));
      return hub.fetch(request);
    }
    const f = FILES[url.pathname];
    if (!f) return new Response('Nicht gefunden', { status: 404 });
    return new Response(f[0], { headers: { 'Content-Type': f[1], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } });
  }
};

export class PokerHub {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.rooms = new Map(); // Raumname -> Map(socket -> presence)
    this.info = new Map(); // socket -> { peer, rooms:Set }
    this.seq = 0;
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS tables (room TEXT PRIMARY KEY, host TEXT NOT NULL, updated INTEGER NOT NULL)');
    this.lastClean = 0;
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket erwartet', { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    const peer = 'p' + (++this.seq).toString(36) + Math.random().toString(36).slice(2, 8);
    this.info.set(server, { peer, rooms: new Set() });
    server.send(JSON.stringify({ t: 'hello', peer }));
    server.addEventListener('message', ev => this.onMessage(server, ev.data));
    const bye = () => this.onClose(server);
    server.addEventListener('close', bye);
    server.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }

  onMessage(ws, raw) {
    const me = this.info.get(ws);
    if (!me || typeof raw !== 'string' || raw.length > MAX_PRES + 512) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    const name = typeof m.room === 'string' && ROOM_RE.test(m.room) ? m.room : null;
    if (!name) return;
    if (m.t === 'join') {
      if (me.rooms.size >= 16 && !me.rooms.has(name)) return;
      if (!this.rooms.has(name)) this.rooms.set(name, new Map());
      const r = this.rooms.get(name);
      if (!r.has(ws)) r.set(ws, {});
      me.rooms.add(name);
      this.broadcast(name);
    } else if (m.t === 'pres') {
      const r = this.rooms.get(name);
      if (!r || !r.has(ws) || !m.p || typeof m.p !== 'object' || Array.isArray(m.p)) return;
      const js = JSON.stringify(m.p);
      if (js.length > MAX_PRES) return;
      r.set(ws, m.p);
      if (m.p.r === 'h' && name.startsWith('poker-')) this.saveTable(name, js);
      this.broadcast(name);
    } else if (m.t === 'drop') {
      // Gastgeber beendet den Tisch: gespeicherten Stand löschen
      const r = this.rooms.get(name);
      if (r && r.has(ws)) { this.sql.exec('DELETE FROM tables WHERE room = ?', name); this.broadcast(name); }
    } else if (m.t === 'leave') this.leave(ws, name);
  }

  onClose(ws) {
    const me = this.info.get(ws);
    if (!me) return;
    for (const n of [...me.rooms]) this.leave(ws, n);
    this.info.delete(ws);
  }

  leave(ws, name) {
    const r = this.rooms.get(name);
    const me = this.info.get(ws);
    if (me) me.rooms.delete(name);
    if (!r) return;
    r.delete(ws);
    if (r.size === 0) this.rooms.delete(name); else this.broadcast(name);
  }

  saveTable(name, js) {
    const now = Date.now();
    this.sql.exec('INSERT INTO tables (room, host, updated) VALUES (?, ?, ?) ON CONFLICT(room) DO UPDATE SET host = excluded.host, updated = excluded.updated', name, js, now);
    if (now - this.lastClean > 60 * 60 * 1000) {
      this.lastClean = now;
      this.sql.exec('DELETE FROM tables WHERE updated < ?', now - KEEP_MS);
    }
  }

  savedTable(name) {
    if (!name.startsWith('poker-')) return null;
    const rows = this.sql.exec('SELECT host, updated FROM tables WHERE room = ?', name).toArray();
    if (!rows.length || Date.now() - rows[0].updated > KEEP_MS) return null;
    try { return JSON.parse(rows[0].host); } catch (e) { return null; }
  }

  broadcast(name) {
    const r = this.rooms.get(name);
    if (!r) return;
    const peers = [];
    let hostLive = false;
    for (const [ws, presence] of r) {
      const me = this.info.get(ws);
      if (!me) continue;
      if (presence && presence.r === 'h') hostLive = true;
      peers.push({ peer: me.peer, presence });
    }
    // Ist der Gastgeber gerade weg, sehen alle den zuletzt gespeicherten Tisch.
    if (!hostLive) {
      const saved = this.savedTable(name);
      if (saved) peers.push({ peer: 'saved', presence: saved, offline: true });
    }
    const msg = JSON.stringify({ t: 'peers', room: name, peers });
    for (const ws of r.keys()) {
      try { ws.send(msg); } catch (e) { /* Verbindung schon zu */ }
    }
  }
}
