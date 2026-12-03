// Zero-dependency API tests:  node --test tests/api.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const PORT = 18000 + Math.floor(Math.random() * 1000), BASE = `http://localhost:${PORT}/api`;
const DB = path.join(os.tmpdir(), `eshop-test-${process.pid}.json`); let srv, tok;
const call = async (m, p, body, t = tok) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { 'x-token': t } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };

test.before(async () => {
  fs.copyFileSync(path.join(__dirname, '..', 'data', 'db.json'), DB);
  srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DB_FILE: DB }, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { await fetch(BASE + '/config'); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  tok = (await call('POST', '/session', {}, null)).j.token;
});
test.after(() => { srv.kill(); fs.rmSync(DB, { force: true }); });

test('config + catalogue load', async () => { assert.equal((await call('GET', '/config')).s, 200); const p = await call('GET', '/products'); assert.ok(p.j.length > 10); });
test('login rejects wrong password, accepts demo user', async () => {
  assert.equal((await call('POST', '/auth/login', { email: 'lika@example.com', password: 'nope' })).s, 400);
  const ok = await call('POST', '/auth/login', { email: 'lika@example.com', password: 'demo1234' }); assert.equal(ok.s, 200); assert.equal(ok.j.user.password, undefined);
});
test('checkout requires size for sized products and decrements per-size stock', async () => {
  const shoe = (await call('GET', '/products')).j.find(p => p.sizes); const size = shoe.sizes.find(z => z.stock > 1);
  await call('PATCH', '/me', { cart: [{ id: shoe.id, qty: 1, color: null }] });
  assert.equal((await call('POST', '/checkout', { delivery: 'courier', payment: 'cash', address: 'Tbilisi' })).s, 400);
  await call('PATCH', '/me', { cart: [{ id: shoe.id, qty: 1, color: null, size: size.id }] });
  const r = await call('POST', '/checkout', { delivery: 'courier', payment: 'cash', address: 'Tbilisi' }); assert.equal(r.s, 200); assert.equal(r.j.order.items[0].size, size.id);
  const after = (await call('GET', '/products')).j.find(p => p.id === shoe.id); assert.equal(after.sizes.find(z => z.id === size.id).stock, size.stock - 1); assert.equal(after.stock, shoe.stock - 1);
});
test('checkout refuses more than available stock', async () => {
  const p = (await call('GET', '/products')).j.find(x => !x.sizes && x.stock > 0); await call('PATCH', '/me', { cart: [{ id: p.id, qty: p.stock + 5, color: null }] });
  assert.equal((await call('POST', '/checkout', { delivery: 'courier', payment: 'cash', address: 'x' })).s, 400);
});
test('orders: status change reaches the customer', async () => {
  const o = (await call('GET', '/orders')).j[0]; const r = await call('PATCH', '/orders/' + o.id, { status: 'packed' }); assert.equal(r.s, 200);
  assert.equal((await call('GET', '/orders/' + o.id)).j.status, 'packed');
});
test('reviews: create with photo, helpful vote toggles', async () => {
  const px = 'data:image/png;base64,iVBORw0KGgo='; const pid = (await call('GET', '/products')).j[0].id;
  const rv = await call('POST', '/reviews', { productId: pid, rating: 5, text: 'test review', photos: [px, 'javascript:alert(1)'] }); assert.equal(rv.s, 200); assert.deepEqual(rv.j.photos, [px]);
  const a = await call('POST', `/reviews/${rv.j.id}/like`, {}); assert.equal(a.j.likes, 1); const b = await call('POST', `/reviews/${rv.j.id}/like`, {}); assert.equal(b.j.likes, 0);
});
test('static files are gzip-compressed', async () => { const r = await fetch(`http://localhost:${PORT}/js/core.js`, { headers: { 'accept-encoding': 'gzip' } }); assert.equal(r.headers.get('content-encoding'), 'gzip'); });
