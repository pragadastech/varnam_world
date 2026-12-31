'use strict';
const $ = i => document.getElementById(i);
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
let S = [], END = new Date(0), launch = false, filter = '', cur = null, photos = [], armed = false, own = false, busy = false, rows = [];
const rs = n => '₹' + n.toLocaleString('en-IN');
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const shown = s => launch || s.regular == null ? s.price : s.regular;
const day = () => END.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
const cats = () => [...new Set(S.map(s => s.category))];
// The later price that keeps the launch offer at 15%, rounded up to the next 5 rupees.
const later = n => Math.ceil(n / 0.85 / 5 - 1e-9) * 5;
function num(v, label) {
  v = v.replace(/[₹,\s]/g, '');
  if (!v) return null;
  if (!/^\d{1,7}$/.test(v) || !+v) throw Error(label + ': enter a whole number, such as 1300.');
  return +v;
}
let tt; const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 4000); };

async function call(method, url, data) {
  let r;
  try {
    r = await fetch('/api/' + url, { method, body: data instanceof Blob ? data : data && JSON.stringify(data), headers: data ? { 'Content-Type': data instanceof Blob ? 'application/octet-stream' : 'application/json' } : {} });
  } catch { throw Error('No connection. Check the internet and try again.'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== 'login') { signIn(); throw Error('You were signed out. Sign in again, then save.'); }
  if (!r.ok) throw Object.assign(Error(j.error || 'Something went wrong. Try again.'), { status: r.status });
  return j;
}

/* ---------- sign in ---------- */
function signIn(msg = '') { for (const d of ['dlg', 'pdlg']) if ($(d).open) $(d).close(); $('app').hidden = $('logout').hidden = true; $('login').hidden = false; $('lmsg').textContent = msg; $('pw').focus(); }
async function load() {
  const d = await call('GET', 'sarees');
  S = d.sarees; END = new Date(d.launchEnds || 0); launch = Date.now() < END;
  $('warn').hidden = d.saved; $('login').hidden = true; $('app').hidden = $('logout').hidden = false; draw();
}
$('login').onsubmit = async e => {
  e.preventDefault(); const b = $('login').querySelector('button'); b.disabled = true;
  try { await call('POST', 'login', { password: $('pw').value }); $('pw').value = ''; await load(); } catch (x) { $('lmsg').textContent = x.message; }
  b.disabled = false;
};
$('logout').onclick = async () => { try { await call('POST', 'logout'); signIn(); } catch (x) { toast(x.message); } };

/* ---------- list ---------- */
const chip = (t, on, fn) => { const b = el('button', { type: 'button', textContent: t, ariaPressed: String(on) }); b.onclick = fn; return b; };
function draw() {
  if (!cats().some(c => c === filter)) filter = '';
  $('filters').replaceChildren(chip(`All (${S.length})`, !filter, () => { filter = ''; draw(); }), ...cats().map(c => chip(`${c} (${S.filter(s => s.category === c).length})`, c === filter, () => { filter = c; draw(); })));
  const q = $('find').value.trim().toLowerCase();
  const list = S.filter(s => (!filter || s.category === filter) && (!q || [s.name, s.code, s.category].join(' ').toLowerCase().includes(q)));
  $('grid').replaceChildren(...(list.length ? list.map(s => {
    const f = el('figure', {}, el('img', { src: `/p/${s.photos[0]}-s.jpg`, alt: '', loading: 'lazy' })); if (s.sold) f.append(el('span', { textContent: 'Sold out' }));
    const b = el('button', { type: 'button', className: 'card' }, f, el('h3', { textContent: s.name }), el('p', { textContent: s.code + ', ' + s.category }), el('strong', { textContent: shown(s) == null ? 'No price' : rs(shown(s)) }));
    b.onclick = () => open(s); return b;
  }) : [el('p', { textContent: 'No sarees match.' })]));
}
$('find').oninput = draw;

/* ---------- add and edit ---------- */
function open(s) {
  cur = s; photos = s ? [...s.photos] : []; armed = false; own = !!s;
  $('dt').textContent = s ? 'Edit ' + s.code : 'Add saree'; $('emsg').textContent = '';
  $('cat').value = s ? s.category : filter; $('nm').value = s ? s.name : ''; $('tx').value = s ? s.text : '';
  $('pr').value = s ? shown(s) ?? '' : ''; $('rg').value = s && launch ? s.regular ?? '' : ''; $('sold').checked = !!s?.sold; $('split').checked = false;
  $('prl').textContent = launch ? 'Launch price (₹)' : 'Price (₹)'; $('rgl').textContent = `Price from ${day()} (₹)`;
  $('rgrow').hidden = $('rgn').hidden = !launch;
  $('rgn').textContent = `Filled in for you to keep the 15% launch offer. The shop really charges this price from ${day()}. Leave it empty for no offer.`;
  $('del').hidden = !s; $('del').textContent = 'Delete'; $('save').textContent = s ? 'Save changes' : 'Add to shop';
  chips(); shots(); $('dlg').showModal(); $('dlg').scrollTop = 0;
}
const chips = () => $('cats').replaceChildren(...cats().map(c => chip(c, same(c, $('cat').value), () => { $('cat').value = c; chips(); })));
$('cat').oninput = chips;
$('pr').oninput = () => { if (!launch || own) return; try { const n = num($('pr').value, ''); $('rg').value = n ? later(n) : ''; } catch { $('rg').value = ''; } };
$('rg').oninput = () => { own = true; };
// Changing the price of an existing saree refreshes the later price too, unless it was typed in.
$('pr').onfocus = () => { if (cur && launch && (cur.regular == null ? false : $('rg').value === String(cur.regular))) own = false; };
function shots() {
  $('shots').replaceChildren(...photos.map((id, n) => {
    const x = el('button', { type: 'button', className: 'x', textContent: '×', ariaLabel: 'Remove photo ' + (n + 1) }); x.onclick = () => { if (!busy) { photos = photos.filter(p => p !== id); shots(); } };
    const d = el('div', { className: 'shot' }, el('img', { src: `/p/${id}-s.jpg`, alt: 'Photo ' + (n + 1) }), x);
    if (!n) d.append(el('em', { textContent: 'Main photo' })); else { const m = el('button', { type: 'button', className: 'first', textContent: 'Make main' }); m.onclick = () => { if (!busy) { photos = [id, ...photos.filter(p => p !== id)]; shots(); } }; d.append(m); }
    return d;
  }));
  $('splitrow').hidden = !!cur || photos.length < 2;
}
const read = f => new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => ok([i, u]); i.onerror = () => { URL.revokeObjectURL(u); no(Error('unreadable')); }; i.src = u; });
function size(i, w, h, q) {
  const k = Math.min(1, w / i.naturalWidth, h / i.naturalHeight), c = el('canvas', { width: Math.max(1, Math.round(i.naturalWidth * k)), height: Math.max(1, Math.round(i.naturalHeight * k)) }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('unreadable')), 'image/jpeg', q));
}
async function upload(f) {
  const [i, u] = await read(f);
  try { const a = await size(i, 1200, 1500, .82), b = await size(i, 560, 760, .8), n = new DataView(new ArrayBuffer(4)); n.setUint32(0, a.size); return (await call('POST', 'photos', new Blob([n.buffer, a, b]))).id; } finally { URL.revokeObjectURL(u); }
}
function lock(v) { busy = v; for (const i of ['save', 'del', 'close', 'files']) $(i).disabled = v; }
async function take(files) {
  if (busy) return; const bad = [], keep = $('save').textContent; $('emsg').textContent = ''; lock(true); let n = 0;
  for (const f of files) {
    if (photos.length >= (cur ? 12 : 40)) { $('emsg').textContent = `Only ${cur ? 12 : 40} photos fit here.`; break; }
    $('save').textContent = `Uploading ${++n} of ${files.length}…`;
    try { photos.push(await upload(f)); shots(); } catch (x) { if (x.message === 'unreadable') bad.push(f.name); else { $('emsg').textContent = x.message; break; } }
  }
  if (bad.length) $('emsg').textContent = `Couldn't read ${bad.join(', ')}. If it is an iPhone HEIC photo, add it from the iPhone itself or save it as JPG first.`;
  $('save').textContent = keep; lock(false);
}
$('files').onchange = e => { const f = [...e.target.files]; e.target.value = ''; take(f); };
$('drop').ondrop = e => { e.preventDefault(); take([...e.dataTransfer.files]); };
for (const t of ['dragover', 'drop']) addEventListener(t, e => e.preventDefault());
$('close').onclick = () => $('dlg').close();
for (const d of ['dlg', 'pdlg']) $(d).addEventListener('cancel', e => { if (busy) e.preventDefault(); });
$('edit').onsubmit = async e => {
  e.preventDefault(); if (busy) return; let done = 0;
  try {
    const typed = $('cat').value.trim(), split = !cur && $('split').checked && photos.length > 1;
    const s = { category: cats().find(c => same(c, typed)) || typed, name: $('nm').value, text: $('tx').value, price: num($('pr').value, 'Price'), regular: launch ? num($('rg').value, 'Later price') : null, sold: $('sold').checked };
    if (!photos.length) throw Error('Add at least one photo.');
    if (!s.category) throw Error('Choose or type a category.');
    if (!s.name.trim()) throw Error('Give the saree a name.');
    if (!split && photos.length > 12) throw Error('One saree can have up to 12 photos.');
    lock(true); $('emsg').textContent = '';
    if (cur) { const r = await call('PUT', 'sarees/' + cur.code, { ...s, photos }); S = S.map(x => x.code === r.code ? r : x); toast(r.code + ' is updated in the shop.'); }
    else for (const g of split ? photos.map(p => [p]) : [photos]) { const r = await call('POST', 'sarees', { ...s, photos: g }); S.push(r); done++; photos = photos.filter(p => !g.includes(p)); toast(done > 1 ? done + ' sarees added to the shop.' : r.code + ' is added to the shop.'); }
    lock(false); $('dlg').close(); draw();
  } catch (x) { lock(false); $('emsg').textContent = (done ? done + ' added. The photos still shown were not. ' : '') + x.message; if (done) { shots(); draw(); } }
};
$('del').onclick = async () => {
  if (!armed) { armed = true; $('del').textContent = 'Delete for good?'; return; }
  lock(true);
  try { await call('DELETE', 'sarees/' + cur.code); S = S.filter(s => s.code !== cur.code); toast(cur.code + ' is deleted.'); $('dlg').close(); draw(); } catch (x) { $('emsg').textContent = x.message; }
  armed = false; $('del').textContent = 'Delete'; lock(false);
};
$('add').onclick = () => open(null);

/* ---------- all prices ---------- */
$('setp').onclick = () => {
  $('pmsg').textContent = '';
  $('ph').textContent = launch ? `Changing a launch price also fills in the price from ${day()}, which keeps the 15% offer.` : 'Type each price in rupees, then save once at the end.';
  const box = (id, v, label) => el('input', { id, value: v ?? '', inputMode: 'numeric', maxLength: 10, ariaLabel: label });
  rows = S.filter(s => !filter || s.category === filter).map(s => {
    const r = { s, p: box('p-' + s.code, shown(s), s.code + ' price now'), g: box('g-' + s.code, launch ? s.regular : null, s.code + ' later price') }; r.was = r.p.value + '|' + r.g.value;
    r.p.oninput = () => { try { const n = num(r.p.value, ''); r.g.value = n ? later(n) : ''; } catch { } }; r.g.hidden = !launch; return r;
  });
  $('prows').replaceChildren(el('div', { className: 'pr head' }, el('i'), el('div', { textContent: 'Saree' }), el('div', { textContent: launch ? 'Launch' : 'Price' }), el('div', { textContent: launch ? 'From ' + day() : '' })),
    ...rows.map(({ s, p, g }) => el('div', { className: 'pr' }, el('img', { src: `/p/${s.photos[0]}-s.jpg`, alt: '', loading: 'lazy' }), el('div', {}, el('b', { textContent: s.name }), el('span', { textContent: s.code })), p, g)));
  $('pdlg').showModal();
};
$('pclose').onclick = () => $('pdlg').close();
$('plist').onsubmit = async e => {
  e.preventDefault(); if (busy) return;
  try {
    const list = rows.filter(r => r.p.value + '|' + r.g.value !== r.was).map(r => { const x = { code: r.s.code, price: num(r.p.value, r.s.code), regular: launch ? num(r.g.value, r.s.code) : null }; if (x.regular !== null && !(x.price && x.regular > x.price)) throw Error(r.s.code + ': the later price must be higher than the price now, or empty.'); return x; });
    if (!list.length) { $('pdlg').close(); return; }
    busy = $('psave').disabled = $('pclose').disabled = true;
    await call('POST', 'prices', list); for (const x of list) Object.assign(S.find(s => s.code === x.code), x);
    $('pdlg').close(); draw(); toast(list.length + (list.length > 1 ? ' prices are' : ' price is') + ' updated in the shop.');
  } catch (x) { $('pmsg').textContent = x.message; }
  busy = $('psave').disabled = $('pclose').disabled = false;
};

load().catch(x => signIn(x.status === 401 || /signed out/.test(x.message) ? '' : x.message));
