// Small static file server with no dependencies. Railway sets PORT.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, 'public');
const PORT = process.env.PORT || 3000;
// Set SITE_URL when you add your own domain, for example https://varnamworld.com
const ORIGIN = (process.env.SITE_URL ||
  (process.env.RAILWAY_PUBLIC_DOMAIN ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN : 'http://localhost:' + PORT)).replace(/\/$/, '');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg' };
const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replaceAll('__ORIGIN__', ORIGIN);

http.createServer((req, res) => {
  const send = (code, type, body, cache = 'no-cache') => {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'Method not allowed');
  let name;
  try { name = decodeURIComponent(req.url.split('?')[0]); } catch { return send(400, 'text/plain', 'Bad request'); }
  if (name === '/' || name === '/index.html') return send(200, TYPES['.html'], page);
  const file = path.join(ROOT, path.normalize(name));
  const type = TYPES[path.extname(file)];
  if (!type || !file.startsWith(ROOT + path.sep)) return send(404, 'text/plain', 'Not found');
  fs.readFile(file, (err, body) => err
    ? send(404, 'text/plain', 'Not found')
    : send(200, type, body, type === 'image/jpeg' ? 'public, max-age=86400' : 'no-cache'));
}).listen(PORT, '0.0.0.0', () => console.log('Varnam World is running at ' + ORIGIN));
