'use strict';
/**
 * Serve the iDrive7 emulator (+ design icons) on http://127.0.0.1:8765
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 8765);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

function resolveUrl(raw) {
  let url = decodeURIComponent((raw || '/').split('?')[0]);
  if (url === '/' || url === '/emulator' || url === '/emulator/') return '/emulator/index.html';
  if (url.endsWith('/')) url += 'index.html';
  return url;
}

const server = http.createServer((req, res) => {
  const url = resolveUrl(req.url);
  const file = path.normalize(path.join(ROOT, url.replace(/^\//, '')));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.stat(file, (err, st) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    const target = st.isDirectory() ? path.join(file, 'index.html') : file;
    fs.readFile(target, (e2, buf) => {
      if (e2) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(target)] || 'application/octet-stream' });
      res.end(buf);
    });
  });
});

function listen(port) {
  server.once('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.warn('port ' + port + ' busy — trying ' + (port + 1));
      listen(port + 1);
      return;
    }
    throw err;
  });
  server.listen(port, '127.0.0.1', () => {
    const url = 'http://127.0.0.1:' + port + '/emulator/';
    console.log('emulator ' + url);
    const open = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
    exec(open + ' ' + JSON.stringify(url));
  });
}

listen(PORT);
