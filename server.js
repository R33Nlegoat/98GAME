// Serveur du jeu « 98 » : sert la page et garde les salons en mémoire.
// Aucune dépendance : il suffit de Node.js 18 ou plus.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const rooms = new Map(); // code -> { v, s }
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

function send(res, status, body, type) {
  const isRaw = typeof body === 'string' || Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(isRaw ? body : JSON.stringify(body));
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  // API des salons : GET /api/rooms/CODE  et  PUT /api/rooms/CODE
  if (url.pathname.startsWith('/api/rooms/')) {
    const code = decodeURIComponent(url.pathname.slice('/api/rooms/'.length)).toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) return send(res, 400, { error: 'code invalide' });

    if (req.method === 'GET') {
      const r = rooms.get(code);
      return send(res, 200, r ? { v: r.v, s: r.s } : { v: 0, s: null });
    }
    if (req.method === 'PUT') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 2000000) req.destroy();
      });
      req.on('end', () => {
        try {
          const j = JSON.parse(body);
          const r = rooms.get(code) || { v: 0, s: null };
          r.v += 1;
          r.s = typeof j.s === 'string' ? j.s : null;
          rooms.set(code, r);
          send(res, 200, { ok: true, v: r.v });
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
  if (!file.startsWith(PUB)) return send(res, 403, 'interdit', 'text/plain; charset=utf-8');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'introuvable', 'text/plain; charset=utf-8');
    send(res, 200, data, TYPES[path.extname(file)] || 'application/octet-stream');
  });
}).listen(PORT, () => {
  console.log('98 en ligne sur le port ' + PORT);
});
