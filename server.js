'use strict';
/**
 * E-Shop mobile — zero-dependency Node server.
 * Serves /public and a small REST API on top of data/db.json.
 * Run:  node server.js   (PORT=8080 by default)
 */
const http = require('http');
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DB_FILE = process.env.DB_FILE || path.join(ROOT, 'data', 'db.json');

// ───────────────────────── database (JSON file) ─────────────────────────
let db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DB_FILE);
  }, 150);
}
process.on('SIGINT', () => { if (saveTimer) { clearTimeout(saveTimer); fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); } process.exit(0); });

const uid = (p = 'id') => p + '_' + crypto.randomBytes(5).toString('hex');
const hashPw = (pw, salt = crypto.randomBytes(8).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const checkPw = (pw, stored) => { const [salt] = String(stored).split(':'); return hashPw(pw, salt) === stored; };

// collections the generic CRUD endpoint may touch (users/sessions are protected)
const OPEN = new Set(['products', 'categories', 'subcategories', 'brands', 'collections', 'promotions', 'coupons', 'orders', 'reviews',
  'notifications', 'addresses', 'cards', 'returns', 'giftcards', 'faq', 'legal', 'tickets', 'deliveryMethods', 'customers', 'campaigns']);

// ───────────────────────── helpers ─────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

function send(res, code, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(code, { 'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let d = ''; req.on('data', c => { d += c; if (d.length > 4e6) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { reject(e); } });
  });
}
function sessionOf(req) {
  const t = req.headers['x-token'];
  return t && db.sessions[t] ? db.sessions[t] : null;
}
const publicUser = u => { if (!u) return null; const { password, ...rest } = u; return rest; };
const nextOrderNo = () => 'ES-' + (db.meta.orderSeq = (db.meta.orderSeq || 784562) + 1);

function filterList(list, q) {
  let out = list;
  for (const [k, v] of Object.entries(q)) {
    if (['q', 'sort', 'order', 'limit', 'offset'].includes(k)) continue;
    out = out.filter(r => String(r[k]) === v || (Array.isArray(r[k]) && r[k].map(String).includes(v)));
  }
  if (q.q) { const s = q.q.toLowerCase(); out = out.filter(r => JSON.stringify([r.title, r.name, r.brand, r.id, r.tags, r.sub]).toLowerCase().includes(s)); }
  if (q.sort) { const dir = q.order === 'desc' ? -1 : 1; out = [...out].sort((a, b) => (a[q.sort] > b[q.sort] ? 1 : a[q.sort] < b[q.sort] ? -1 : 0) * dir); }
  if (q.limit) out = out.slice(Number(q.offset) || 0, (Number(q.offset) || 0) + Number(q.limit));
  return out;
}

// ───────────────────────── API router ─────────────────────────
async function api(req, res, url) {
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const q = Object.fromEntries(url.searchParams);
  const m = req.method;
  const body = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(m) ? await readBody(req).catch(() => ({})) : {};
  const [r0, r1, r2, r3, r4] = parts;

  // --- sessions / auth ---
  if (r0 === 'session' && m === 'POST') {
    const token = crypto.randomBytes(16).toString('hex');
    db.sessions[token] = { userId: null, cart: [], wishlist: ['p_headphones'], compare: ['p_headphones', 'p_gaming'], created: Date.now() };
    save(); return send(res, 200, { token });
  }
  if (r0 === 'me') {
    const s = sessionOf(req); if (!s) return send(res, 401, { error: 'no session' });
    if (m === 'GET') return send(res, 200, { user: publicUser(db.users.find(u => u.id === s.userId)), cart: s.cart, wishlist: s.wishlist, compare: s.compare });
    if (m === 'PATCH') {
      for (const k of ['cart', 'wishlist', 'compare']) if (Array.isArray(body[k])) s[k] = body[k];
      if (body.user && s.userId) { const u = db.users.find(x => x.id === s.userId); for (const k of ['name', 'surname', 'email', 'phone', 'birth', 'settings', 'twoFA', 'avatar']) if (k in body.user) u[k] = body.user[k]; }
      save(); return send(res, 200, { ok: true, user: publicUser(db.users.find(u => u.id === s.userId)) });
    }
  }
  if (r0 === 'auth') {
    const s = sessionOf(req); if (!s) return send(res, 401, { error: 'no session' });
    if (r1 === 'login' && m === 'POST') {
      const u = db.users.find(x => x.email.toLowerCase() === String(body.email || '').toLowerCase() || x.phone === body.email);
      if (!u || !checkPw(String(body.password || ''), u.password)) return send(res, 400, { error: 'არასწორი ელ. ფოსტა ან პაროლი' });
      s.userId = u.id; save(); return send(res, 200, { user: publicUser(u) });
    }
    if (r1 === 'register' && m === 'POST') {
      const { name, email, phone, password } = body;
      if (!name || !email || !password || String(password).length < 6) return send(res, 400, { error: 'შეავსეთ ყველა ველი (პაროლი მინ. 6 სიმბოლო)' });
      if (db.users.some(x => x.email.toLowerCase() === String(email).toLowerCase())) return send(res, 400, { error: 'ეს ელ. ფოსტა უკვე რეგისტრირებულია' });
      const [first, ...rest] = String(name).trim().split(/\s+/);
      const u = { id: uid('u'), name: first, surname: rest.join(' '), email, phone: phone || '', password: hashPw(String(password)), points: 100, tier: 'Silver', joined: new Date().toISOString(), settings: {}, twoFA: false };
      db.users.push(u); s.userId = u.id;
      db.notifications.unshift({ id: uid('n'), userId: u.id, type: 'promo', title: 'კეთილი იყოს შენი მობრძანება! 🎁', sub: '+100 ლოიალობის ქულა გაჩუქეთ', time: new Date().toISOString(), unread: true });
      save(); return send(res, 200, { user: publicUser(u) });
    }
    if (r1 === 'logout' && m === 'POST') { s.userId = null; save(); return send(res, 200, { ok: true }); }
    if (r1 === 'password' && m === 'POST') {
      const u = db.users.find(x => x.id === s.userId); if (!u) return send(res, 401, { error: 'შედით ანგარიშში' });
      if (!checkPw(String(body.current || ''), u.password)) return send(res, 400, { error: 'მიმდინარე პაროლი არასწორია' });
      if (String(body.next || '').length < 6) return send(res, 400, { error: 'ახალი პაროლი მინ. 6 სიმბოლო' });
      u.password = hashPw(body.next); save(); return send(res, 200, { ok: true });
    }
  }

  // --- checkout ---
  if (r0 === 'checkout' && m === 'POST') {
    const s = sessionOf(req); if (!s) return send(res, 401, { error: 'no session' });
    if (!s.userId) return send(res, 401, { error: 'შეკვეთისთვის შედით ანგარიშში' });
    if (!s.cart.length) return send(res, 400, { error: 'კალათა ცარიელია' });
    const items = [];
    for (const c of s.cart) {
      const p = db.products.find(x => x.id === c.id); if (!p) continue;
      if (p.stock < c.qty) return send(res, 400, { error: `„${p.title}“ — მარაგში მხოლოდ ${p.stock} ცალია` });
      if (p.sizes) { const sz = p.sizes.find(x => x.id === c.size); if (!sz) return send(res, 400, { error: `„${p.title}“ — აირჩიეთ ზომა` }); if (sz.stock < c.qty) return send(res, 400, { error: `„${p.title}“ (${sz.id}) — მარაგში მხოლოდ ${sz.stock} ცალია` }); }
      items.push({ id: p.id, title: p.title, img: p.img, price: p.price, qty: c.qty, color: c.color || null, size: c.size || null });
    }
    const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0);
    const dm = db.deliveryMethods.find(d => d.id === body.delivery) || db.deliveryMethods[0];
    let discount = 0, couponCode = null;
    if (body.promo) { const c = db.coupons.find(x => x.code === String(body.promo).toUpperCase() && x.active); if (c) { discount = c.type === 'percent' ? Math.round(subtotal * c.value) / 100 : c.value; couponCode = c.code; c.used = (c.used || 0) + 1; } }
    const shipping = subtotal - discount >= (db.meta.freeShippingFrom || 150) && dm.price === 0 ? 0 : dm.price;
    const total = Math.max(0, +(subtotal - discount + shipping).toFixed(2));
    const no = nextOrderNo();
    const now = new Date();
    const order = { id: uid('o'), no, userId: s.userId, status: 'processing', date: now.toISOString(), items, subtotal, discount, couponCode, shipping, total, delivery: dm.id, address: body.address || null, payment: body.payment || 'card', tracking: { carrier: 'DHL', number: String(Math.floor(4e9 + Math.random() * 1e9)) },
      events: [{ t: 'შეკვეთა მიღებულია', d: now.toISOString(), done: true }, { t: 'მზადდება გასაგზავნად', d: null, done: false }, { t: 'გაგზავნილია', d: null, done: false }, { t: 'მიწოდებულია', d: null, done: false }] };
    for (const c of s.cart) { const p = db.products.find(x => x.id === c.id); if (p) { p.stock -= c.qty; p.sold = (p.sold || 0) + c.qty; const sz = p.sizes && p.sizes.find(x => x.id === c.size); if (sz) sz.stock -= c.qty; } }
    db.orders.unshift(order);
    const u = db.users.find(x => x.id === s.userId); u.points = (u.points || 0) + Math.round(total);
    db.notifications.unshift({ id: uid('n'), userId: s.userId, type: 'order', title: `თქვენი შეკვეთა ${no}`, sub: 'მიღებულია და მუშავდება', time: now.toISOString(), unread: true, ref: order.id });
    s.cart = []; save();
    return send(res, 200, { order });
  }

  // --- loyalty: exchange points for a coupon ---
  if (r0 === 'loyalty' && r1 === 'redeem' && m === 'POST') {
    const s = sessionOf(req); const u = s && db.users.find(x => x.id === s.userId);
    if (!u) return send(res, 401, { error: 'შედით ანგარიშში' });
    const pts = Number(body.points); const value = { 500: 10, 1000: 25, 2500: 70 }[pts];
    if (!value) return send(res, 400, { error: 'არასწორი არჩევანი' });
    if (u.points < pts) return send(res, 400, { error: 'ქულები არასაკმარისია' });
    u.points -= pts;
    const c = { id: uid('cp'), code: 'LOY-' + crypto.randomBytes(3).toString('hex').toUpperCase(), type: 'fixed', value, title: `₾${value} ლოიალობის კუპონი`, min: 0, active: true, used: 0, limit: 1, owner: u.id };
    db.coupons.push(c); save(); return send(res, 200, c);
  }

  // --- screens (block-driven admin / seller / b2b pages) ---
  if (r0 === 'screens') {
    const sc = db.screens[r1]; if (!sc) return send(res, 404, { error: 'screen not found' });
    if (!r2 && m === 'GET') return send(res, 200, sc);
    // /screens/:id/blocks/:bi/rows[/:ri]
    if (r2 === 'blocks') {
      const b = sc.blocks[Number(r3)]; if (!b) return send(res, 404, { error: 'block' });
      if (r4 === 'rows') {
        const ri = parts[5];
        b.rows = b.rows || [];
        if (m === 'POST') { const row = { id: uid('r'), ...body }; b.rows.unshift(row); save(); return send(res, 200, row); }
        const row = b.rows.find(x => String(x.id) === String(ri)) || b.rows[Number(ri)];
        if (!row) return send(res, 404, { error: 'row' });
        if (m === 'PATCH') { Object.assign(row, body); save(); return send(res, 200, row); }
        if (m === 'DELETE') { b.rows.splice(b.rows.indexOf(row), 1); save(); return send(res, 200, { ok: true }); }
      }
      if (m === 'PATCH') { Object.assign(b, body); save(); return send(res, 200, b); }
    }
  }

  // --- generic collections ---
  if (r0 === 'meta' && m === 'GET') return send(res, 200, db.meta);
  if (r0 === 'config' && m === 'GET') return send(res, 200, { meta: db.meta, nav: db.nav, screens: Object.values(db.screens).map(x => ({ id: x.id, mode: x.mode, title: x.title, kicker: x.kicker })) });
  if (r0 === 'stats' && m === 'GET') return send(res, 200, {
    orders: db.orders.length, revenue: db.orders.reduce((a, o) => a + o.total, 0), products: db.products.length, customers: db.users.length });

  if (r0 === 'orders' && m === 'GET') {
    const s = sessionOf(req);
    let list = db.orders;
    if (q.scope !== 'all') list = s && s.userId ? list.filter(o => o.userId === s.userId) : [];
    delete q.scope;
    if (r1) { const o = db.orders.find(x => x.id === r1 || x.no === r1); return o ? send(res, 200, o) : send(res, 404, { error: 'not found' }); }
    return send(res, 200, filterList(list, q));
  }
  for (const k of ['notifications', 'addresses', 'cards', 'returns']) {
    if (r0 === k) {
      const s = sessionOf(req);
      if (m === 'GET' && !r1) { const mine = s && s.userId ? db[k].filter(x => x.userId === s.userId) : []; return send(res, 200, q.scope === 'all' ? db[k] : mine); }
      if (m === 'POST') { if (!s || !s.userId) return send(res, 401, { error: 'შედით ანგარიშში' }); const row = { id: uid(k[0]), userId: s.userId, ...body }; if (k === 'notifications') row.time = new Date().toISOString(); db[k].unshift(row); save(); return send(res, 200, row); }
      if (r1 && (m === 'PATCH' || m === 'DELETE')) {
        const row = db[k].find(x => x.id === r1); if (!row) return send(res, 404, { error: 'not found' });
        if (m === 'DELETE') { db[k].splice(db[k].indexOf(row), 1); save(); return send(res, 200, { ok: true }); }
        if (body.default && (k === 'addresses' || k === 'cards')) db[k].filter(x => x.userId === row.userId).forEach(x => (x.default = false));
        Object.assign(row, body); save(); return send(res, 200, row);
      }
    }
  }
  if (r0 === 'reviews' && r1 && m === 'POST' && r2 === 'like') {
    const s = sessionOf(req); const rv = db.reviews.find(x => x.id === r1); if (!rv) return send(res, 404, { error: 'not found' });
    const key = (s && s.userId) || req.headers['x-token'] || 'anon'; rv.likedBy = rv.likedBy || []; const i = rv.likedBy.indexOf(key);
    if (i >= 0) { rv.likedBy.splice(i, 1); rv.likes = Math.max(0, (rv.likes || 0) - 1); } else { rv.likedBy.push(key); rv.likes = (rv.likes || 0) + 1; }
    save(); return send(res, 200, { likes: rv.likes, liked: i < 0 });
  }
  if (r0 === 'reviews' && m === 'POST') {
    const s = sessionOf(req); const u = s && db.users.find(x => x.id === s.userId);
    const rv = { id: uid('rv'), productId: body.productId, author: u ? `${u.name} ${(u.surname || '')[0] || ''}.` : 'სტუმარი', verified: !!u, rating: Number(body.rating) || 5, text: String(body.text || '').slice(0, 800), date: new Date().toISOString(), likes: 0, replies: 0 };
    const ph = (Array.isArray(body.photos) ? body.photos : []).filter(x => typeof x === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(x) && x.length < 900000).slice(0, 3); if (ph.length) rv.photos = ph;
    db.reviews.unshift(rv); const p = db.products.find(x => x.id === rv.productId);
    if (p) { const all = db.reviews.filter(x => x.productId === p.id); p.rating = +(all.reduce((a, x) => a + x.rating, 0) / all.length).toFixed(1); p.reviews = (p.reviews || 0) + 1; }
    save(); return send(res, 200, rv);
  }
  if (r0 === 'products' && m === 'POST' && body.sellerId) body.id = body.id || uid('p');

  if (OPEN.has(r0)) {
    const col = db[r0];
    if (m === 'GET') {
      if (r1) { const row = col.find(x => x.id === r1 || x.slug === r1); return row ? send(res, 200, row) : send(res, 404, { error: 'not found' }); }
      return send(res, 200, filterList(col, q));
    }
    if (m === 'POST') { const row = { id: uid(r0[0]), ...body }; col.unshift(row); save(); return send(res, 200, row); }
    if (r1 && m === 'PATCH') {
      const row = col.find(x => x.id === r1); if (!row) return send(res, 404, { error: 'not found' });
      Object.assign(row, body);
      if (r0 === 'orders' && body.status) {
        const idx = { processing: 1, packed: 1, shipped: 2, delivered: 3 }[body.status];
        if (idx != null && row.events) row.events.forEach((e, i) => { e.done = i <= idx; if (e.done && !e.d) e.d = new Date().toISOString(); });
        db.notifications.unshift({ id: uid('n'), userId: row.userId, type: 'order', title: `შეკვეთა ${row.no}`, sub: { shipped: 'გაიგზავნა', delivered: 'მიწოდებულია', packed: 'იფუთება', cancelled: 'გაუქმდა' }[body.status] || 'სტატუსი შეიცვალა', time: new Date().toISOString(), unread: true, ref: row.id });
      }
      save(); return send(res, 200, row);
    }
    if (r1 && m === 'DELETE') { const i = col.findIndex(x => x.id === r1); if (i < 0) return send(res, 404, { error: 'not found' }); col.splice(i, 1); save(); return send(res, 200, { ok: true }); }
  }
  return send(res, 404, { error: 'unknown endpoint' });
}

// ───────────────────────── static files ─────────────────────────
const GZ = new Map();
function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { // SPA fallback
      return fs.readFile(path.join(PUBLIC, 'index.html'), (e, d) => e ? send(res, 404, 'Not found') : (res.writeHead(200, { 'Content-Type': MIME['.html'] }), res.end(d)));
    }
    const ext = path.extname(file).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': (ext === '.png' || ext === '.webp') ? 'public, max-age=86400' : 'no-cache', 'Vary': 'Accept-Encoding' };
    if (['.js', '.css', '.html', '.json', '.svg', '.webmanifest'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      const key = file + st.mtimeMs, hit = GZ.get(key);
      const done = buf => { res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': buf.length }); res.end(buf); };
      if (hit) return done(hit);
      return fs.readFile(file, (e, d) => e ? send(res, 500, 'error') : zlib.gzip(d, { level: 9 }, (e2, z) => { if (e2) return send(res, 500, 'error'); GZ.set(key, z); done(z); }));
    }
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    serveStatic(req, res, url);
  } catch (e) { console.error(e); send(res, 500, { error: 'server error' }); }
}).listen(PORT, HOST, () => console.log(`E-Shop mobile → http://localhost:${PORT}`));
