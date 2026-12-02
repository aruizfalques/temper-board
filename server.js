// Temper Board — servidor para usarlo online y dar clase en directo con pizarra compartida.
// Sin dependencias: `node server.js` (Node 18 o superior).
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const IDLE_MS = 6 * 60 * 60e3;          // una clase sin actividad se borra a las 6 horas
const MAX_BODY = 4e6;                   // 4 MB por mensaje

// clase: { key, doc, seq, open, text, clients:Set<res>, pres:Map<cid,popup>, last }
const classes = new Map();

// ---- misma lógica de parches que la página ----
const COLL = ['tiles', 'strokes', 'arrows', 'notes'];
const clone = x => JSON.parse(JSON.stringify(x));
function applyPatch(d, p) {
  if (!p || typeof p !== 'object') return d;
  for (const k of Object.keys(p.set || {})) { if (p.set[k] === null) delete d[k]; else d[k] = clone(p.set[k]); }
  for (const c of COLL) {
    const pc = p[c]; if (!pc) continue;
    const arr = d[c] = Array.isArray(d[c]) ? d[c] : [];
    const del = new Set(Array.isArray(pc.del) ? pc.del : []);
    if (del.size) d[c] = arr.filter(x => !del.has(x.id));
    for (const it of Array.isArray(pc.up) ? pc.up : []) {
      if (!it || typeof it.id !== 'string') continue;
      const i = d[c].findIndex(x => x.id === it.id);
      if (i >= 0) d[c][i] = clone(it); else d[c].push(clone(it));
    }
  }
  if (Array.isArray(p.order)) {
    const pos = new Map(p.order.map((id, i) => [id, i]));
    d.tiles.sort((x, y) => (pos.has(x.id) ? pos.get(x.id) : 1e9) - (pos.has(y.id) ? pos.get(y.id) : 1e9));
  }
  return d;
}

function code() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sin letras confusas (O/0, I/1)
  let c; do { c = Array.from({ length: 6 }, () => A[crypto.randomInt(A.length)]).join(''); } while (classes.has(c));
  return c;
}
function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function body(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > MAX_BODY) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}
const push = (res, obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
const broadcast = (cl, obj) => { for (const r of cl.clients) push(r, obj); };

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
function serveStatic(res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!file.startsWith(PUBLIC_DIR)) return send(res, 403, { error: 'forbidden' });
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (!p.startsWith('/api/')) return serveStatic(res, p);
    if (p === '/api/ping') return send(res, 200, { temperBoard: true, collab: true });

    // el profesor abre una clase
    if (p === '/api/live' && req.method === 'POST') {
      const b = await body(req);
      const c = code(), key = crypto.randomBytes(16).toString('hex');
      classes.set(c, { key, doc: { tiles: [], strokes: [], arrows: [], notes: [] }, seq: 0, open: true,
        text: typeof b.text === 'string' ? b.text.slice(0, 500000) : '', clients: new Set(), pres: new Map(), last: Date.now() });
      return send(res, 200, { code: c, key });
    }

    const m = p.match(/^\/api\/live\/([A-Z0-9]{6})(\/stream|\/patch|\/text|\/presence|\/settings|\/end)$/i);
    if (!m) return send(res, 404, { error: 'unknown endpoint' });
    const cl = classes.get(m[1].toUpperCase());
    if (!cl) return send(res, 404, { error: 'La clase no existe o ha caducado.' });
    const action = m[2];

    // todos (profesor y estudiantes) reciben la pizarra y sus cambios
    if (action === '/stream' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 2000\n\n');
      const cid = String(url.searchParams.get('cid') || '').slice(0, 40);
      cl.clients.add(res);
      push(res, { init: { set: { ...cl.doc, tiles: undefined, strokes: undefined, arrows: undefined, notes: undefined },
        tiles: { up: cl.doc.tiles, del: [] }, strokes: { up: cl.doc.strokes, del: [] }, arrows: { up: cl.doc.arrows, del: [] }, notes: { up: cl.doc.notes, del: [] } },
        seq: cl.seq, open: cl.open, text: cl.text });
      if (cl.pres.size) push(res, { presAll: [...cl.pres.values()] });
      broadcast(cl, { n: cl.clients.size });
      const ping = setInterval(() => res.write(': ping\n\n'), 20e3);
      req.on('close', () => {
        clearInterval(ping); cl.clients.delete(res);
        if (cid && cl.pres.delete(cid)) broadcast(cl, { pres: { cid, gone: true } });
        broadcast(cl, { n: cl.clients.size });
      });
      return;
    }

    const b = await body(req);
    const isHost = b.key === cl.key;

    // cualquiera envía un cambio (si la edición está abierta)
    if (action === '/patch' && req.method === 'POST') {
      if (!cl.open && !isHost) return send(res, 403, { error: 'La edición está bloqueada.' });
      applyPatch(cl.doc, b.patch);
      cl.seq++; cl.last = Date.now();
      broadcast(cl, { seq: cl.seq, cid: String(b.cid || ''), patch: b.patch });
      return send(res, 200, { seq: cl.seq });
    }
    // los popups de análisis que alguien tiene abiertos (no se guardan en la pizarra)
    if (action === '/presence' && req.method === 'POST') {
      const cid = String(b.cid || '').slice(0, 40); if (!cid) return send(res, 400, { error: 'cid' });
      const pres = { cid, role: b.role === 'host' ? 'host' : 'guest', state: b.state || null };
      if (pres.state) cl.pres.set(cid, pres); else cl.pres.delete(cid);
      broadcast(cl, { pres });
      return send(res, 200, { ok: true });
    }
    // el texto base compartido
    if (action === '/text' && req.method === 'POST') {
      if (!cl.open && !isHost) return send(res, 403, { error: 'La edición está bloqueada.' });
      cl.text = typeof b.text === 'string' ? b.text.slice(0, 500000) : '';
      broadcast(cl, { text: cl.text });
      return send(res, 200, { ok: true });
    }
    // solo el profesor: abrir o bloquear la edición
    if (action === '/settings' && req.method === 'POST') {
      if (!isHost) return send(res, 403, { error: 'Solo el profesor puede cambiar esto.' });
      cl.open = !!b.open;
      broadcast(cl, { open: cl.open });
      return send(res, 200, { ok: true });
    }
    // solo el profesor: terminar la clase
    if (action === '/end' && req.method === 'POST') {
      if (!isHost) return send(res, 403, { error: 'Solo el profesor puede terminar la clase.' });
      for (const r of cl.clients) { push(r, { ended: true }); r.end(); }
      classes.delete(m[1].toUpperCase());
      return send(res, 200, { ok: true });
    }
    send(res, 404, { error: 'unknown endpoint' });
  } catch (e) {
    send(res, 400, { error: e.message || 'bad request' });
  }
});

setInterval(() => {
  const now = Date.now();
  for (const [c, cl] of classes) if (now - cl.last > IDLE_MS && !cl.clients.size) classes.delete(c);
}, 10 * 60e3).unref();

server.listen(PORT, () => console.log(`\n  Temper Board: http://localhost:${PORT}\n`));
