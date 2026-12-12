/* Kleiner Server für Online-Spiele: liefert die Seite aus und verbindet die Spieler
   über WebSockets (Räume mit „Presence“, wie der Claude-Raum). Start: npm start */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p !== '/index.html' && !/^\/js\/[\w.-]+\.js$/.test(p)) { res.writeHead(404); res.end('Nicht gefunden'); return; }
  fs.readFile(path.join(ROOT, p), (err, data) => {
    if (err) { res.writeHead(404); res.end('Nicht gefunden'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
const rooms = new Map(); // Raumname -> Map(socket -> presence)
let seq = 0;

function broadcast(name) {
  const r = rooms.get(name);
  if (!r) return;
  const peers = [...r].map(([ws, presence]) => ({ peer: ws.peerId, presence }));
  const msg = JSON.stringify({ t: 'peers', room: name, peers });
  for (const ws of r.keys()) if (ws.readyState === 1) ws.send(msg);
}
function leave(ws, name) {
  const r = rooms.get(name);
  if (!r) return;
  r.delete(ws);
  ws.rooms.delete(name);
  if (r.size === 0) rooms.delete(name); else broadcast(name);
}

wss.on('connection', ws => {
  ws.peerId = 'p' + (++seq).toString(36) + Math.random().toString(36).slice(2, 8);
  ws.rooms = new Set();
  ws.alive = true;
  ws.send(JSON.stringify({ t: 'hello', peer: ws.peerId }));
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    const name = typeof m.room === 'string' && /^[a-z0-9][a-z0-9_.-]{0,47}$/.test(m.room) ? m.room : null;
    if (!name) return;
    if (m.t === 'join') {
      if (ws.rooms.size >= 16 && !ws.rooms.has(name)) return;
      if (!rooms.has(name)) rooms.set(name, new Map());
      const r = rooms.get(name);
      if (!r.has(ws)) r.set(ws, {});
      ws.rooms.add(name);
      broadcast(name);
    } else if (m.t === 'pres') {
      const r = rooms.get(name);
      if (!r || !r.has(ws) || !m.p || typeof m.p !== 'object') return;
      if (JSON.stringify(m.p).length > 8192) return;
      r.set(ws, m.p);
      broadcast(name);
    } else if (m.t === 'leave') leave(ws, name);
    // 'drop' (Tisch löschen) braucht hier nichts: dieser Server speichert keine Tische.
  });
  ws.on('close', () => { for (const n of [...ws.rooms]) leave(ws, n); });
});

setInterval(() => {
  wss.clients.forEach(ws => {
    if (!ws.alive) { ws.terminate(); return; }
    ws.alive = false;
    ws.ping();
  });
}, 30000);

server.listen(PORT, () => console.log('Poker läuft auf http://localhost:' + PORT));
