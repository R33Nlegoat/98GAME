// Serveur du jeu « 98 » : sert la page et garde les salons en mémoire.
// Aucune dépendance : il suffit de Node.js 18 ou plus.
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const rooms = new Map(); // code -> { v, s, t }
const live = new Map(); // code -> téléphones connectés en direct
const BOOT = Date.now().toString(36); // change à chaque redémarrage du serveur
const state = (code) => { const r = rooms.get(code); return { e: BOOT, v: r ? r.v : 0, s: r ? r.s : null }; };
setInterval(() => { for (const set of live.values()) for (const res of set) res.write(':\n\n'); }, 20000).unref();
setInterval(() => { for (const [c, r] of rooms) if (Date.now() - r.t > 12 * 3600e3) rooms.delete(c); }, 600000).unref();
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

function send(res, status, body, type) {
  const isRaw = typeof body === 'string' || Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(isRaw ? body : JSON.stringify(body));
}

// Une erreur imprévue ne doit pas couper les parties en cours.
process.on('uncaughtException', (e) => console.error('erreur', e));

// Les fichiers du jeu, gardés en mémoire et compressés une seule fois.
const files = new Map();
function getFile(file, done) {
  if (files.has(file)) return done(files.get(file));
  fs.readFile(file, (err, data) => {
    if (err) return done(null);
    const ext = path.extname(file);
    const f = { data, type: TYPES[ext] || 'application/octet-stream', tag: '"' + BOOT + '-' + data.length + '"', image: /^\.(png|jpg|webp)$/.test(ext) };
    if (!f.image) f.gz = zlib.gzipSync(data, { level: 9 });
    files.set(file, f); done(f);
  });
}

http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch (e) { return send(res, 400, 'adresse invalide', 'text/plain; charset=utf-8'); }

  // API des salons : GET /api/rooms/CODE  et  PUT /api/rooms/CODE
  if (url.pathname.startsWith('/api/rooms/')) {
    const [raw, direct] = url.pathname.slice('/api/rooms/'.length).split('/');
    const code = raw.toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) return send(res, 400, { error: 'code invalide' });

    if (req.method === 'GET' && direct === 'live') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
      res.write('retry: 1500\ndata: ' + JSON.stringify(state(code)) + '\n\n');
      if (!live.has(code)) live.set(code, new Set());
      live.get(code).add(res);
      req.on('close', () => { const l = live.get(code); if (l) { l.delete(res); if (!l.size) live.delete(code); } });
      return;
    }
    if (req.method === 'GET') return send(res, 200, state(code));
    if (req.method === 'PUT') {
      let body = '';
      req.setEncoding('utf8'); // les accents des prénoms arrivent toujours entiers
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 2000000) req.destroy();
      });
      req.on('end', () => {
        try {
          const j = JSON.parse(body);
          const r = rooms.get(code) || { v: 0, s: null };
          // ce téléphone n'avait pas la dernière version : on la lui renvoie, il rejoue son action dessus
          if (typeof j.base === 'number' && j.base !== r.v) return send(res, 409, state(code));
          r.v += 1;
          r.t = Date.now();
          r.s = typeof j.s === 'string' ? j.s : null;
          rooms.set(code, r);
          send(res, 200, { ok: true, e: BOOT, v: r.v });
          const msg = 'data: ' + JSON.stringify(state(code)) + '\n\n';
          for (const l of live.get(code) || []) l.write(msg);
        } catch (e) {
          send(res, 400, { error: 'json invalide' });
        }
      });
      return;
    }
    return send(res, 405, { error: 'méthode non permise' });
  }

  // Fichiers statiques (public/)
  const reqPath = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = path.normalize(path.join(PUB, reqPath));
  if (!file.startsWith(PUB + path.sep)) return send(res, 403, 'interdit', 'text/plain; charset=utf-8');
  getFile(file, (f) => {
    if (!f) return send(res, 404, 'introuvable', 'text/plain; charset=utf-8');
    // la page est toujours vérifiée, les images restent en mémoire sur le téléphone
    const head = { 'Content-Type': f.type, ETag: f.tag, Vary: 'Accept-Encoding', 'Cache-Control': f.image ? 'public, max-age=3600, stale-while-revalidate=604800' : 'no-cache' };
    if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, head); return res.end(); }
    let body = f.data;
    if (f.gz && /gzip/.test(req.headers['accept-encoding'] || '')) { body = f.gz; head['Content-Encoding'] = 'gzip'; }
    head['Content-Length'] = body.length;
    res.writeHead(200, head); res.end(body);
  });
}).listen(PORT, () => {
  console.log('98 en ligne sur le port ' + PORT);
});
