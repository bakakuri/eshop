'use strict';
// Builds data/db.json from seed-core + seed-screens.   node scripts/seed.js
const fs = require('fs'); const path = require('path');
const core = require('./seed-core');
const list = require('./seed-screens');

const screens = {};
list.forEach(s => { screens[s.id] = s; });
// hero art cropped from the original designs (screens 41-50, 61-70, 91-96)
const fsx = require('fs'), pth = require('path');
for (const sc of Object.values(screens)) {
  const f = 'hero-' + sc.id + '.webp';
  if (!fsx.existsSync(pth.join(__dirname, '..', 'public', 'img', f))) continue;
  const h = (sc.blocks || []).find(b => b.t === 'hero');
  if (h) { h.img = f; h.art = true; }
}
// custom (code-rendered) screens still need registry entries for titles / menus
const custom = {
  '38': ['admin', 'ADMIN / OPERATIONS', 'შეკვეთების მართვა', 'ახალი შეკვეთები და სტატუსები'],
  '39': ['admin', 'ADMIN / CATALOG', 'პროდუქტების მართვა', 'კატალოგი, ფასები და სტატუსები'],
  '40': ['admin', 'ADMIN / WAREHOUSE', 'მარაგი და საწყობები', 'ნაშთები და შევსება'],
  '80': ['seller', 'SELLER / CATALOG', 'ჩემი პროდუქტები', 'კატალოგი და ხილვადობა'],
  '81': ['seller', 'SELLER / CATALOG', 'ახალი პროდუქტის დამატება', 'შექმენი პროდუქტის ახალი გვერდი'],
};
for (const [id, [mode, kicker, title, sub]] of Object.entries(custom)) screens[id] = { id, mode, kicker, title, sub, custom: true };

const T = (id, label, ic, to) => ({ id, label, ic, to });
const nav = {
  customer: [T('home', 'მთავარი', 'home', '#/home'), T('categories', 'კატეგორიები', 'grid', '#/categories'), T('wishlist', 'რჩეულები', 'heart', '#/wishlist'), T('cart', 'კალათა', 'cart', '#/cart'), T('profile', 'პროფილი', 'user', '#/profile')],
  admin: [T('37', 'დაფა', 'home', '#/screen/37'), T('38', 'შეკვეთები', 'list', '#/screen/38'), T('39', 'პროდუქტები', 'box', '#/screen/39'), T('40', 'საწყობი', 'store', '#/screen/40'), T('menu', 'მენიუ', 'menu', 'menu')],
  seller: [T('79', 'მთავარი', 'home', '#/screen/79'), T('80', 'პროდუქტები', 'box', '#/screen/80'), T('82', 'შეკვეთები', 'list', '#/screen/82'), T('85', 'ფინანსები', 'trend', '#/screen/85'), T('menu', 'მენიუ', 'menu', 'menu')],
  b2b: [T('91', 'კომპანია', 'home', '#/screen/91'), T('92', 'კატალოგი', 'store', '#/screen/92'), T('93', 'RFQ', 'doc', '#/screen/93'), T('94', 'PO', 'list', '#/screen/94'), T('menu', 'მენიუ', 'menu', 'menu')],
  menus: {
    admin: [['ოპერაციები', ['38', '40', '53', '54', '46', '51']], ['კატალოგი', ['39', '55', '73', '72', '58']], ['მარკეტინგი და CRM', ['43', '45', '44', '50', '74', '75', '63']], ['ფინანსები', ['49', '61', '67', '47', '62']], ['არხები და გუნდი', ['64', '65', '66', '52']], ['სისტემა', ['41', '42', '56', '57', '59', '60', '68', '69', '70', '71', '76', '77', '78', '48']]],
    seller: [['გამყიდველის ცენტრი', ['79', '80', '81', '82', '83', '84', '85', '86', '87', '88', '89', '90']]],
    b2b: [['B2B მოდულები', ['91', '92', '93', '94', '95', '96']]],
  },
};

const sellerProducts = core.products.filter(p => ['p_headphones', 'p_gaming', 'p_phone', 'p_watch', 'p_bag'].includes(p.id));
sellerProducts.forEach(p => { p.sellerId = 's_techplus'; });

// size variants (per-size stock sums to product stock)
for (const pr of core.products) {
  const list = pr.sub === 'shoes' ? ['38', '39', '40', '41', '42', '43', '44', '45'] : pr.id === 'p_tshirt' ? ['S', 'M', 'L', 'XL'] : null;
  if (!list) continue;
  const w = list.map((_, i) => (i === 0 ? 0 : Math.max(1, 4 - Math.abs(i - list.length / 2 + 0.5) | 0)));
  const tot = w.reduce((a, b) => a + b, 0) || 1; let left = pr.stock;
  pr.sizes = list.map((id, i) => { const st = i === list.length - 1 ? left : Math.min(left, Math.round(pr.stock * w[i] / tot)); left -= st; return { id, stock: Math.max(0, st) }; });
}

// ── demo order history (90 days) + customer directory, so admin analytics have real data to aggregate ──
{
  let seed = 20260101; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const names = [['ნინო', 'კაპანაძე', 'თბილისი'], ['გიორგი', 'მაისურაძე', 'ბათუმი'], ['დავით', 'ბერიძე', 'ქუთაისი'], ['მარიამ', 'ჯაფარიძე', 'თბილისი'], ['ანა', 'წულაძე', 'რუსთავი'], ['ლევან', 'გელაშვილი', 'თბილისი'], ['თამარ', 'ხარაიშვილი', 'ბათუმი'], ['საბა', 'ლომიძე', 'თბილისი']];
  const hu = names.map(([name, surname, city], i) => ({ id: 'u_h' + (i + 1), name, surname, email: `h${i + 1}@example.com`, city, joined: new Date(Date.now() - (60 + i * 25) * 864e5).toISOString() }));
  const prods = core.products.filter(p => p.status !== 'draft' && p.price < 1500);
  const now = Date.now(); let no = 700000;
  for (let n = 0; n < 72; n++) {
    const age = Math.floor(Math.pow(rnd(), 0.8) * 89); const u = rnd() < 0.18 ? core.users[(rnd() * core.users.length) | 0] : hu[(rnd() * hu.length) | 0];
    const date = new Date(now - age * 864e5 - rnd() * 864e5 * 0.9).toISOString(); const k = 1 + ((rnd() * 3) | 0);
    const items = Array.from({ length: k }, () => { const p = prods[(rnd() * prods.length) | 0]; return { id: p.id, title: p.title, img: p.img, price: p.price, qty: 1 + ((rnd() * 5) < 0.7 ? 0 : 1), color: null, size: p.sizes ? p.sizes[2].id : null }; });
    const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0); const shipping = subtotal >= 150 ? 0 : 7; const r = rnd();
    const status = age < 2 ? (r < 0.6 ? 'processing' : 'packed') : age < 5 ? (r < 0.5 ? 'shipped' : r < 0.8 ? 'packed' : 'delivered') : r < 0.08 ? 'cancelled' : 'delivered';
    const done = { processing: 1, packed: 2, shipped: 3, delivered: 4, cancelled: 1 }[status];
    core.orders.push({ id: 'o_h' + (++no), no: 'ES-' + no, userId: u.id, status, date, items, subtotal, discount: 0, couponCode: null, shipping, total: subtotal + shipping, delivery: 'courier', address: u.city || 'თბილისი', payment: 'card', tracking: { carrier: 'DHL', number: String(Math.floor(4e9 + rnd() * 1e9)) },
      events: ['შეკვეთა მიღებულია', 'მზადდება გასაგზავნად', 'გაგზავნილია', 'მიწოდებულია'].map((t, i) => ({ t, d: i < done ? date : null, done: i < done })) });
  }
  core.orders.sort((a, b) => b.date.localeCompare(a.date));
  core.customers = [...core.users.map(u => ({ id: u.id, name: u.name, surname: u.surname, email: u.email, city: 'თბილისი', joined: u.joined || null, tier: u.tier })), ...hu];
}
const db = { ...core, screens, nav };
fs.mkdirSync(path.join(__dirname, '..', 'data'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'data', 'db.json'), JSON.stringify(db, null, 2));
console.log('db.json written —', Object.keys(db).length, 'collections,', Object.keys(screens).length, 'screens');
