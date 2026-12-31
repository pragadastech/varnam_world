// Varnam World: shop page, admin page and a small API. No packages needed.
// Saree data and new photos live in DATA_DIR, which must be a Railway volume so that updates survive a deploy.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const ADMIN = path.join(__dirname, 'admin');
const VOLUME = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH;
const DATA = VOLUME || path.join(__dirname, 'data');
const PHOTOS = path.join(DATA, 'photos');
const BACKUPS = path.join(DATA, 'backups');
const STORE = path.join(DATA, 'sarees.json');
const ORIGIN = (process.env.SITE_URL ||
  (process.env.RAILWAY_PUBLIC_DOMAIN ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN : 'http://localhost:' + PORT)).replace(/\/$/, '');
const SECURE = ORIGIN.startsWith('https:');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg' };

/* ---------- data ---------- */
fs.mkdirSync(PHOTOS, { recursive: true });
fs.mkdirSync(BACKUPS, { recursive: true });
if (!fs.existsSync(STORE)) fs.copyFileSync(path.join(__dirname, 'seed.json'), STORE);
let store = JSON.parse(fs.readFileSync(STORE, 'utf8'));

// Change a copy, write it to disk, and only then use it, so a failed write never shows on the site.
function save(change) {
  const next = structuredClone(store);
  const result = change(next);
  const backup = path.join(BACKUPS, `sarees-${new Date().toISOString().slice(0, 10)}.json`);
  if (!fs.existsSync(backup)) {
    fs.copyFileSync(STORE, backup);
    for (const old of fs.readdirSync(BACKUPS).sort().slice(0, -30)) fs.unlinkSync(path.join(BACKUPS, old));
  }
  fs.writeFileSync(STORE + '.tmp', JSON.stringify(next, null, 1));
  fs.renameSync(STORE + '.tmp', STORE);
  store = next;
  return result;
}

const photoFile = name => [PHOTOS, path.join(PUBLIC, 'p')].map(d => path.join(d, name)).find(f => fs.existsSync(f));

// Remove uploads that no saree has used for 30 days.
const used = new Set(store.sarees.flatMap(s => s.photos));
for (const f of fs.readdirSync(PHOTOS)) {
  const full = path.join(PHOTOS, f);
  if (!used.has(f.replace(/(-s)?\.jpg$/, '')) && Date.now() - fs.statSync(full).mtimeMs > 30 * 864e5) fs.unlinkSync(full);
}

/* ---------- checks on what the admin sends ---------- */
class Bad extends Error { constructor(message, code = 400) { super(message); this.code = code; } }
const text = (v, max, label, need) => {
  if (typeof v !== 'string') throw new Bad(`${label} is missing.`);
  v = v.trim();
  if (need && !v) throw new Bad(`${label} is missing.`);
  if (v.length > max) throw new Bad(`${label} is too long.`);
  return v;
};
const amount = (v, label) => {
  if (v === null || v === undefined) return null;
  if (!Number.isInteger(v) || v < 1 || v > 1e6) throw new Bad(`${label} must be a whole number of rupees.`);
  return v;
};
function prices(b) {
  const price = amount(b.price, 'The price'), regular = amount(b.regular, 'The later price');
  if (regular !== null && (price === null || regular <= price)) throw new Bad('The later price must be higher than the price now, or left empty.');
  return { price, regular };
}
function clean(b) {
  if (!Array.isArray(b.photos) || !b.photos.length || b.photos.length > 12) throw new Bad('Add between 1 and 12 photos.');
  for (const p of b.photos) if (typeof p !== 'string' || !/^[a-z0-9-]{1,40}$/.test(p) || !photoFile(p + '.jpg')) throw new Bad('A photo is missing. Upload it again.');
  return {
    category: text(b.category, 50, 'The category', true).replace(/\s+/g, ' '),
    name: text(b.name, 100, 'The name', true),
    text: text(b.text, 1500, 'The description'),
    ...prices(b), sold: b.sold === true, photos: [...new Set(b.photos)],
  };
}

/* ---------- sign in ---------- */
const PASSWORD = process.env.ADMIN_PASSWORD || '';
const READY = PASSWORD.length >= 10;
const DAYS = 14;
// The signing key comes from the password, so changing the password signs everyone out.
const KEY = READY ? crypto.scryptSync(PASSWORD, 'varnam-world-session', 32) : null;
const hash = v => crypto.createHash('sha256').update(v).digest();
const sign = v => crypto.createHmac('sha256', KEY).update(v).digest('base64url');
const cookie = (v, age) => `vw=${v}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${age}${SECURE ? '; Secure' : ''}`;
function signedIn(req) {
  const m = /(?:^|;\s*)vw=(\d+)\.([\w-]+)/.exec(req.headers.cookie || '');
  if (!READY || !m || +m[1] < Date.now()) return false;
  const a = Buffer.from(m[2]), b = Buffer.from(sign(m[1]));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const fails = new Map();
setInterval(() => fails.clear(), 15 * 60e3).unref();
function tryLogin(req, password) {
  const ip = req.headers['x-real-ip'] || req.socket.remoteAddress;
  if ((fails.get(ip) || 0) >= 8 || (fails.get('all') || 0) >= 200) throw new Bad('Too many wrong passwords. Wait 15 minutes and try again.', 429);
  if (typeof password !== 'string' || !crypto.timingSafeEqual(hash(password), hash(PASSWORD))) {
    for (const k of [ip, 'all']) fails.set(k, (fails.get(k) || 0) + 1);
    throw new Bad('That password is not right.', 401);
  }
  fails.delete(ip);
}

/* ---------- requests ---------- */
function body(req, max) {
  return new Promise((ok, no) => {
    const parts = []; let size = 0;
    req.on('data', d => {
      size += d.length;
      if (size > max) { no(new Bad('That is too large to upload.', 413)); req.removeAllListeners('data'); req.resume(); } else parts.push(d);
    });
    req.on('end', () => ok(Buffer.concat(parts)));
    req.on('error', no);
  });
}
async function json(req) {
  try { const v = JSON.parse(await body(req, 200e3)); if (v && typeof v === 'object') return v; } catch (e) { if (e instanceof Bad) throw e; }
  throw new Bad('That request could not be read.');
}
const jpeg = b => b.length > 100 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

async function api(req, url, reply) {
  if (!READY) throw new Bad('The admin page is not set up yet. Add an ADMIN_PASSWORD variable of at least 10 characters in Railway.', 503);
  if (req.method !== 'GET' && req.headers.origin !== ORIGIN) throw new Bad('Open the admin page at ' + ORIGIN + '/admin and try again.', 403);
  const route = req.method + ' ' + url;
  if (route === 'POST /api/login') {
    tryLogin(req, (await json(req)).password);
    const until = String(Date.now() + DAYS * 864e5);
    return reply({ ok: true }, { 'Set-Cookie': cookie(until + '.' + sign(until), DAYS * 86400) });
  }
  if (route === 'POST /api/logout') return reply({ ok: true }, { 'Set-Cookie': cookie('', 0) });
  if (!signedIn(req)) throw new Bad('Please sign in.', 401);

  if (route === 'GET /api/sarees') return reply({ ...store, saved: !!VOLUME });
  if (route === 'POST /api/sarees') {
    const s = clean(await json(req));
    return reply(save(d => { const n = { code: 'VW-' + String(d.next++).padStart(3, '0'), ...s }; d.sarees.push(n); return n; }));
  }
  if (route === 'POST /api/prices') {
    const list = await json(req);
    if (!Array.isArray(list) || list.length > 2000) throw new Bad('That request could not be read.');
    const set = list.map(x => ({ code: x?.code, ...prices(x || {}) }));
    save(d => { for (const { code, ...p } of set) { const s = d.sarees.find(s => s.code === code); if (!s) throw new Bad(`${code} no longer exists.`, 404); Object.assign(s, p); } });
    return reply({ ok: true });
  }
  if (route === 'POST /api/photos') {
    // Body: 4 bytes with the length of the large photo, the large photo, then the small one.
    const b = await body(req, 8e6), n = b.length > 4 ? b.readUInt32BE(0) : 0, big = b.subarray(4, 4 + n), small = b.subarray(4 + n);
    if (!jpeg(big) || !jpeg(small)) throw new Bad('That photo could not be read.');
    const id = 'ph-' + crypto.randomBytes(8).toString('hex');
    fs.writeFileSync(path.join(PHOTOS, id + '-s.jpg'), small);
    fs.writeFileSync(path.join(PHOTOS, id + '.jpg'), big);
    return reply({ id });
  }
  const m = /^\/api\/sarees\/(VW-\d+)$/.exec(url);
  if (m && (req.method === 'PUT' || req.method === 'DELETE')) {
    const s = req.method === 'PUT' ? clean(await json(req)) : null;
    return reply(save(d => {
      const i = d.sarees.findIndex(x => x.code === m[1]);
      if (i < 0) throw new Bad('That saree no longer exists.', 404);
      if (!s) { d.sarees.splice(i, 1); return { ok: true }; }
      return d.sarees[i] = { code: m[1], ...s };
    }));
  }
  throw new Bad('Not found', 404);
}

const page = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8').replaceAll('__ORIGIN__', ORIGIN);
const COMMON = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };
const LOCKED = {
  'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
};

http.createServer(async (req, res) => {
  const send = (code, type, content, extra = {}) => {
    res.writeHead(code, { ...COMMON, 'Content-Type': type, 'Cache-Control': 'no-cache', ...extra });
    res.end(req.method === 'HEAD' ? undefined : content);
  };
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); } catch { return send(400, 'text/plain', 'Bad request'); }

  if (url.startsWith('/api/')) {
    const reply = (data, extra) => send(200, 'application/json', JSON.stringify(data), { 'Cache-Control': 'no-store', ...extra });
    try { return await api(req, url, reply); } catch (e) {
      if (!(e instanceof Bad)) console.error(e);
      const full = e.code === 'ENOSPC';
      return send(e instanceof Bad ? e.code : 500, 'application/json',
        JSON.stringify({ error: e instanceof Bad ? e.message : full ? 'Storage is full. Make the Railway volume larger.' : 'Something went wrong. Nothing was changed.' }), { 'Cache-Control': 'no-store' });
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'Method not allowed');
  if (url === '/' || url === '/index.html') return send(200, TYPES['.html'], page);
  if (url === '/data.js') return send(200, TYPES['.js'], `window.LAUNCH_ENDS=${JSON.stringify(store.launchEnds)};\nwindow.SAREES=${JSON.stringify(store.sarees)};\n`);
  if (url === '/admin' || url === '/admin/') return send(200, TYPES['.html'], fs.readFileSync(path.join(ADMIN, 'index.html')), LOCKED);
  if (url === '/admin/admin.js') return send(200, TYPES['.js'], fs.readFileSync(path.join(ADMIN, 'admin.js')), LOCKED);
  const p = /^\/p\/([a-z0-9-]+)\.jpg$/.exec(url);
  // A photo without a small version falls back to the large one.
  const file = p ? photoFile(p[1] + '.jpg') || photoFile(p[1].replace(/-s$/, '') + '.jpg')
    : ['/logo.jpg', '/hero.jpg'].includes(url) ? path.join(PUBLIC, url) : null;
  if (!file) return send(404, 'text/plain', 'Not found');
  fs.readFile(file, (err, b) => err ? send(404, 'text/plain', 'Not found') : send(200, TYPES['.jpg'], b, { 'Cache-Control': 'public, max-age=86400' }));
}).listen(PORT, '0.0.0.0', () => {
  console.log('Varnam World is running at ' + ORIGIN);
  if (!READY) console.log('Admin is off: set ADMIN_PASSWORD (10 or more characters).');
  if (!VOLUME) console.log('Warning: no volume is attached, so admin changes will be lost at the next deploy.');
});
