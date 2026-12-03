'use strict';
// Core shop data: catalog, users, orders, content. Run through scripts/seed.js
const crypto = require('crypto');
const hash = (pw, salt = 'demo0001') => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const daysAgo = (n, h = 12) => { const d = new Date('2026-11-30T' + String(h).padStart(2, '0') + ':00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString(); };

const categories = [
  { id: 'electronics', title: 'ელექტრონიკა', sub: '248 პროდუქტი', img: 'headphones.webp', color: '#ece3ff' },
  { id: 'fashion', title: 'მოდა', sub: '1,204 პროდუქტი', img: 'se-tshirt.webp', color: '#fff1c9' },
  { id: 'home', title: 'სახლი და ბაღი', sub: '612 პროდუქტი', img: 'se-sofa.webp', color: '#e9e0ff' },
  { id: 'beauty', title: 'სილამაზე', sub: '389 პროდუქტი', img: 'perfume.webp', color: '#fde7f3' },
  { id: 'kids', title: 'ბავშვები', sub: '276 პროდუქტი', img: 'se-teddy.webp', color: '#fff1c9' },
  { id: 'sport', title: 'სპორტი', sub: '198 პროდუქტი', img: 'se-dumbbell.webp', color: '#e3f6ee' },
  { id: 'grocery', title: 'სურსათი', sub: '540 პროდუქტი', img: 'se-groceries.webp', color: '#fff1c9' },
  { id: 'auto', title: 'ავტო და ხელსაწყოები', sub: '167 პროდუქტი', img: 'se-tools.webp', color: '#ece3ff' },
];
const subcategories = [
  { id: 'phones', cat: 'electronics', title: 'სმარტფონები', sub: '248 პროდუქტი', img: 'phone.webp' },
  { id: 'audio', cat: 'electronics', title: 'ყურსასმენები', sub: '186 პროდუქტი', img: 'headphones.webp' },
  { id: 'watches', cat: 'electronics', title: 'ჭკვიანი საათები', sub: '92 პროდუქტი', img: 'watch.webp' },
  { id: 'accessories', cat: 'electronics', title: 'აქსესუარები', sub: '315 პროდუქტი', img: 'shoppingbag.webp' },
  { id: 'women', cat: 'fashion', title: 'ქალის ტანსაცმელი', sub: '480 პროდუქტი', img: 'bag.webp' },
  { id: 'shoes', cat: 'fashion', title: 'ფეხსაცმელი', sub: '312 პროდუქტი', img: 'sneakers.webp' },
  { id: 'furniture', cat: 'home', title: 'ავეჯი', sub: '210 პროდუქტი', img: 'chair.webp' },
  { id: 'fragrance', cat: 'beauty', title: 'პარფიუმერია', sub: '94 პროდუქტი', img: 'perfume.webp' },
];
const brands = [
  { id: 'nova', title: 'Nova', sub: 'ტექნოლოგიები', img: 'phone.webp', letter: 'N', rating: 4.8, products: 128 },
  { id: 'motion', title: 'Motion', sub: 'სპორტი', img: 'sneakers.webp', letter: 'M', rating: 4.7, products: 96 },
  { id: 'pulse', title: 'Pulse', sub: 'ჭკვიანი მოწყობილობები', img: 'watch.webp', letter: 'P', rating: 4.8, products: 74 },
  { id: 'luna', title: 'Luna', sub: 'ჩანთები', img: 'bag.webp', letter: 'L', rating: 4.9, products: 128 },
  { id: 'violet', title: 'Violet', sub: 'სილამაზე', img: 'perfume.webp', letter: 'V', rating: 4.8, products: 58 },
  { id: 'form', title: 'Form', sub: 'სახლი', img: 'chair.webp', letter: 'F', rating: 4.6, products: 112 },
  { id: 'soundmax', title: 'SoundMax', sub: 'აუდიო', img: 'se-headphones-purple.webp', letter: 'S', rating: 4.8, products: 41 },
  { id: 'atelier', title: 'Atelier', sub: 'მოდა', img: 'se-tshirt.webp', letter: 'A', rating: 4.5, products: 63 },
  { id: 'arcadia', title: 'Arcadia', sub: 'სახლი', img: 'se-sofa.webp', letter: 'A', rating: 4.4, products: 37 },
  { id: 'aura', title: 'Aura', sub: 'სილამაზე', img: 'se-cosmetics.webp', letter: 'A', rating: 4.7, products: 52 },
];

const P = (id, title, brand, cat, sub, price, old, img, extra = {}) => ({ id: 'p_' + id, title, brand, cat, sub, price, oldPrice: old || null, img, gallery: [img], rating: 4.5, reviews: 24, stock: 40, sold: 100, sku: 'ES-' + id.slice(0, 2).toUpperCase() + '-' + String(100 + Object.keys(extra).length + id.length), colors: [], tags: [], desc: 'ხარისხიანი პროდუქტი, კომფორტული დიზაინი და თანამედროვე ფუნქციები. 12 თვიანი გარანტია და უფასო დაბრუნება 14 დღის განმავლობაში.', specs: [], status: 'active', ...extra });

const products = [
  P('headphones', 'Wireless ყურსასმენები Pro', 'SoundMax', 'electronics', 'audio', 279, 399, 'se-headphones-purple.webp', {
    rating: 4.8, reviews: 1245, stock: 248, sold: 1840, badge: '-30%', hot: true, sku: 'ES-HP-01', tags: ['top', 'sale'],
    gallery: ['se-headphones-purple.webp', 'se-headphones-black.webp', 'se-headphones-pink.webp', 'se-earbuds.webp', 'headphones.webp'],
    colors: [{ id: 'purple', hex: '#862cdb', img: 'se-headphones-purple.webp' }, { id: 'black', hex: '#1e1d26', img: 'se-headphones-black.webp' }, { id: 'white', hex: '#f4f1ff', img: 'headphones.webp' }, { id: 'pink', hex: '#fda6bc', img: 'se-headphones-pink.webp' }],
    specs: [['ბატარეა', '40 საათი'], ['ბლუთუზი', '5.3'], ['ხმაურის გაუქმება', 'ANC'], ['წონა', '250 გ'], ['დამუხტვა', 'USB-C']] }),
  P('gaming', 'Gaming ყურსასმენები', 'SoundMax', 'electronics', 'audio', 199, 249, 'se-headphones-black.webp', { rating: 4.6, reviews: 389, stock: 62, badge: '-20%', tags: ['sale'], sku: 'ES-HP-02', specs: [['ბატარეა', '30 საათი'], ['ბლუთუზი', '5.2'], ['ხმაურის გაუქმება', '—'], ['წონა', '270 გ']] }),
  P('earbuds', 'Wireless Earbuds TWS', 'SoundMax', 'electronics', 'audio', 79, 99, 'se-earbuds.webp', { rating: 4.7, reviews: 189, stock: 130, badge: '-20%', tags: ['sale', 'new'], sku: 'ES-EB-01' }),
  P('phone', 'სმარტფონი Nova X', 'Nova', 'electronics', 'phones', 1299, null, 'phone.webp', { rating: 4.9, reviews: 312, stock: 54, sku: 'ES-MB-02', tags: ['top', 'new'], colors: [{ id: 'violet', hex: '#7a3fd9', img: 'phone.webp' }, { id: 'lilac', hex: '#b69bff', img: 'se-phone-purple.webp' }], specs: [['ეკრანი', '6.7″ OLED'], ['მეხსიერება', '256 GB'], ['კამერა', '108 MP'], ['ბატარეა', '5000 mAh']] }),
  P('galaxy', 'სმარტფონი Galaxy S24', 'Nova', 'electronics', 'phones', 2899, null, 'se-phone-purple.webp', { rating: 4.8, reviews: 98, stock: 24, sku: 'ES-MB-03', tags: ['top'] }),
  P('watch', 'ჭკვიანი საათი Fit 3', 'Pulse', 'electronics', 'watches', 199, 249, 'watch.webp', { rating: 4.9, reviews: 124, stock: 9, badge: '-20%', sku: 'ES-SW-04', tags: ['sale', 'top'] }),
  P('watchx', 'Smart Watch X Series', 'Pulse', 'electronics', 'watches', 299, null, 'se-watch-yellow.webp', { rating: 4.7, reviews: 154, stock: 33, sku: 'ES-SW-05', tags: ['new'] }),
  P('bag', 'ქალის ჩანთა Luna', 'Luna', 'fashion', 'women', 189, 239, 'bag.webp', { rating: 4.8, reviews: 124, stock: 7, badge: '-21%', sku: 'ES-BG-03', tags: ['top', 'sale'] }),
  P('bag2', 'ჩანთა Purple Mood', 'Luna', 'fashion', 'women', 159, null, 'shoppingbag.webp', { rating: 4.6, reviews: 66, stock: 18, sku: 'ES-BG-04' }),
  P('perfume', 'სუნამო Violet', 'Violet', 'beauty', 'fragrance', 119, 159, 'perfume.webp', { rating: 4.8, reviews: 124, stock: 51, badge: '-25%', sku: 'ES-PF-01', tags: ['sale'] }),
  P('cosmetics', 'მოვლის კომპლექტი Aura', 'Aura', 'beauty', 'fragrance', 89, null, 'se-cosmetics.webp', { rating: 4.5, reviews: 41, stock: 70, sku: 'ES-CS-02', tags: ['new'] }),
  P('sneakers', 'სპორტული ფეხსაცმელი Runner', 'Motion', 'fashion', 'shoes', 229, null, 'sneakers.webp', { rating: 4.7, reviews: 81, stock: 42, sku: 'ES-SN-01', tags: ['top'] }),
  P('sneakers2', 'სნიკერსი Pulse Lite', 'Motion', 'fashion', 'shoes', 159, 199, 'se-sneakers.webp', { rating: 4.5, reviews: 37, stock: 28, badge: '-20%', sku: 'ES-SN-02', tags: ['sale'] }),
  P('chair', 'სავარძელი Soft', 'Form', 'home', 'furniture', 449, 549, 'chair.webp', { rating: 4.7, reviews: 52, stock: 12, badge: '-18%', sku: 'ES-CH-01', tags: ['sale'] }),
  P('sofa', 'დივანი Cloud', 'Arcadia', 'home', 'furniture', 1190, null, 'se-sofa.webp', { rating: 4.6, reviews: 19, stock: 5, sku: 'ES-SF-01' }),
  P('tshirt', 'ბამბის მაისური Basic', 'Atelier', 'fashion', 'women', 45, 59, 'se-tshirt.webp', { rating: 4.4, reviews: 210, stock: 320, badge: '-24%', sku: 'ES-TS-01', tags: ['sale'] }),
  P('dumbbell', 'ჰანტელების კომპლექტი', 'Motion', 'sport', null, 129, null, 'se-dumbbell.webp', { rating: 4.6, reviews: 33, stock: 40, sku: 'ES-DB-01' }),
  P('teddy', 'რბილი დათუნია', 'Aura', 'kids', null, 39, null, 'se-teddy.webp', { rating: 4.9, reviews: 58, stock: 90, sku: 'ES-TD-01', tags: ['new'] }),
  P('groceries', 'ორგანული პროდუქტების ყუთი', 'Aura', 'grocery', null, 65, null, 'se-groceries.webp', { rating: 4.5, reviews: 27, stock: 25, sku: 'ES-GR-01' }),
  P('tools', 'ხელსაწყოების ნაკრები 86 ც.', 'Form', 'auto', null, 149, 189, 'se-tools.webp', { rating: 4.7, reviews: 44, stock: 3, badge: '-21%', sku: 'ES-TL-01', tags: ['sale'] }),
  P('giftbox', 'საჩუქრის ყუთი Surprise', 'Luna', 'home', null, 59, null, 'gift.webp', { rating: 4.8, reviews: 46, stock: 60, sku: 'ES-GF-01', tags: ['new'] }),
];
products.forEach(p => { if (p.colors.length === 0) p.colors = [{ id: 'main', hex: '#7a3fd9', img: p.img }]; if (!p.specs.length) p.specs = [['ბრენდი', p.brand], ['მდგომარეობა', 'ახალი'], ['გარანტია', '12 თვე'], ['წარმოშობა', 'EU']]; });

const reviews = [
  { id: 'rv1', productId: 'p_headphones', author: 'ნინო ბ.', verified: true, rating: 5, text: 'ძალიან კარგი ხმაა, კომფორტულია და ბატარეა დიდხანს გრძელდება. რეკომენდებულია ყველასთვის! ❤️', date: daysAgo(21), likes: 128, replies: 5, photos: ['se-headphones-purple.webp', 'se-earbuds.webp', 'headphones.webp'] },
  { id: 'rv2', productId: 'p_headphones', author: 'გიორგი ა.', verified: true, rating: 4, text: 'ხმაურის გაუქმება შესანიშნავია, მაგრამ ბევრი ხანი რომ ატარო, ყურზე ოდნავ აწვება.', date: daysAgo(33), likes: 41, replies: 1 },
  { id: 'rv3', productId: 'p_headphones', author: 'მარიამ ქ.', verified: false, rating: 5, text: 'სწრაფი მიწოდება, ლამაზი შეფუთვა. ფერი ზუსტად ისეთია, როგორიც ფოტოზე.', date: daysAgo(40), likes: 17, replies: 0 },
  { id: 'rv4', productId: 'p_bag', author: 'თამარ დ.', verified: true, rating: 5, text: 'ყვითელი დეტალები ძალიან მიყვარს, ხარისხი სანდოა.', date: daysAgo(12), likes: 22, replies: 2 },
  { id: 'rv5', productId: 'p_watch', author: 'ლევან მ.', verified: true, rating: 5, text: 'ბატარეა 6 დღე გრძელდება, ეკრანი ძალიან ნათელია.', date: daysAgo(8), likes: 15, replies: 0 },
];
const ev = (done, h) => [
  { t: 'შეკვეთა მიღებულია', d: done >= 0 ? daysAgo(h, 10) : null, done: done >= 0 },
  { t: 'მზადდება გასაგზავნად', d: done >= 1 ? daysAgo(h, 14) : null, done: done >= 1 },
  { t: 'გაგზავნილია', d: done >= 2 ? daysAgo(Math.max(h - 1, 0), 9) : null, done: done >= 2 },
  { t: 'მიწოდებულია', d: done >= 3 ? daysAgo(Math.max(h - 2, 0), 16) : null, done: done >= 3 },
];
const it = (pid, qty = 1, color) => { const p = products.find(x => x.id === 'p_' + pid); return { id: p.id, title: p.title, img: p.img, price: p.price, qty, color: color || null }; };
const tot = items => items.reduce((a, i) => a + i.price * i.qty, 0);
const mkOrder = (n, status, ago, items, extra = {}) => { const subtotal = tot(items); return { id: 'o_' + n, no: 'ES-' + n, userId: 'u_demo', status, date: daysAgo(ago, 16), items, subtotal, discount: 0, couponCode: null, shipping: 0, total: subtotal, delivery: 'courier', address: 'თბილისი, ვაკე, ჭავჭავაძის გამზ. 24', payment: 'card', tracking: { carrier: 'DHL', number: '4567891230' }, events: ev({ processing: 0, packed: 1, shipped: 2, delivered: 3, cancelled: 0 }[status], ago), ...extra }; };
const orders = [
  mkOrder(784562, 'shipped', 17, [it('headphones'), it('galaxy'), it('watch')]),
  mkOrder(784421, 'delivered', 22, [it('sneakers2'), it('tshirt', 2)]),
  mkOrder(783990, 'cancelled', 26, [it('perfume')]),
  mkOrder(784601, 'processing', 1, [it('bag')], { userId: 'u_giorgi' }),
  mkOrder(784602, 'packed', 2, [it('phone')], { userId: 'u_nino' }),
  mkOrder(784603, 'processing', 0, [it('watchx'), it('earbuds')], { userId: 'u_nino' }),
];

const users = [
  { id: 'u_demo', name: 'ლიკა', surname: 'გიორგაძე', email: 'lika@example.com', phone: '+995 599 12 34 56', birth: '1996-05-14', password: hash('demo1234'), points: 15420, tier: 'Gold', joined: daysAgo(400), settings: { orders: true, promo: true, price: true, wishlist: false, email: false, push: true }, twoFA: true },
  { id: 'u_giorgi', name: 'გიორგი', surname: 'მაისურაძე', email: 'giorgi@example.com', phone: '+995 555 22 33 44', password: hash('demo1234'), points: 2120, tier: 'Silver', joined: daysAgo(180), settings: {}, twoFA: false },
  { id: 'u_nino', name: 'ნინო', surname: 'კაპანაძე', email: 'nino@example.com', phone: '+995 577 44 55 66', password: hash('demo1234'), points: 9810, tier: 'Gold', joined: daysAgo(310), settings: {}, twoFA: false },
];

const addresses = [
  { id: 'a1', userId: 'u_demo', label: 'სახლი', icon: 'home', name: 'ლიკა გიორგაძე', line: 'თბილისი, ვაკე, ჭავჭავაძის გამზ. 24, ბინა 12', zip: '0179', phone: '+995 599 12 34 56', default: true },
  { id: 'a2', userId: 'u_demo', label: 'სამსახური', icon: 'office', name: 'ლიკა გიორგაძე', line: 'თბილისი, საბურთალო, ვაჟა-ფშაველას 15', zip: '0160', phone: '+995 599 12 34 56', default: false },
];
const cards = [
  { id: 'c1', userId: 'u_demo', brand: 'VISA', last4: '2846', holder: 'LIKA GIORGADZE', exp: '08/29', kind: 'DEBIT CARD', default: true },
  { id: 'c2', userId: 'u_demo', brand: 'Mastercard', last4: '7321', holder: 'LIKA GIORGADZE', exp: '05/28', kind: 'CREDIT CARD', default: false },
];

const notifications = [
  { id: 'n1', userId: 'u_demo', type: 'order', title: 'თქვენი შეკვეთა ES-784562', sub: 'გზაშია — კურიერთან', time: daysAgo(0, 9), unread: true, ref: 'o_784562' },
  { id: 'n2', userId: 'u_demo', type: 'promo', title: 'სპეციალური შეთავაზება! 🎉', sub: 'ყურსასმენებზე -40%, მხოლოდ დღეს', time: daysAgo(1, 11), unread: true },
  { id: 'n3', userId: 'u_demo', type: 'price', title: 'ფასი დაიკლო', sub: 'Galaxy S24 ახლა ₾2,899', time: daysAgo(2, 15), unread: true },
  { id: 'n4', userId: 'u_demo', type: 'loyalty', title: 'დაბადების დღის ბონუსი! 🎁', sub: '+500 ლოიალობის ქულა', time: daysAgo(14, 10), unread: false },
];

const coupons = [
  { id: 'cp1', code: 'HELLO20', type: 'percent', value: 20, title: '20% პირველ შეკვეთაზე', min: 100, active: true, used: 842, limit: 2000 },
  { id: 'cp2', code: 'FREESHIP', type: 'fixed', value: 10, title: 'უფასო მიწოდება', min: 50, active: true, used: 612, limit: 1500 },
  { id: 'cp3', code: 'SPRING25', type: 'percent', value: 25, title: '25% გაზაფხულის კოლექციაზე', min: 150, active: true, used: 355, limit: 800 },
  { id: 'cp4', code: 'VIP50', type: 'fixed', value: 50, title: '₾50 VIP-ებისთვის', min: 300, active: false, used: 91, limit: 200 },
];
const promotions = [
  { id: 'pr1', title: '-60%-მდე', sub: 'დღის ფლეშ-გაყიდვა', img: 'gift.webp', ends: '2026-12-01T23:59:59+04:00', filter: 'sale' },
  { id: 'pr2', title: 'ყურსასმენები -30%', sub: 'SoundMax კოლექცია', img: 'se-headphones-purple.webp', filter: 'audio' },
];
const collections = [
  { id: 'purple-mood', title: 'Purple Mood', sub: '24 პროდუქტი', img: 'bag.webp', ids: ['p_bag', 'p_bag2', 'p_phone', 'p_headphones'] },
  { id: 'gift-ideas', title: 'იდეები საჩუქრად', sub: '46 პროდუქტი', img: 'gift.webp', ids: ['p_giftbox', 'p_perfume', 'p_watch', 'p_teddy'] },
  { id: 'active', title: 'აქტიური დღე', sub: '38 პროდუქტი', img: 'sneakers.webp', ids: ['p_sneakers', 'p_sneakers2', 'p_dumbbell', 'p_watchx'] },
  { id: 'beauty-edit', title: 'Beauty Edit', sub: '29 პროდუქტი', img: 'perfume.webp', ids: ['p_perfume', 'p_cosmetics'] },
  { id: 'cozy-home', title: 'Soft & Sunny', sub: '31 პროდუქტი', img: 'chair.webp', ids: ['p_chair', 'p_sofa', 'p_giftbox'] },
];
const returns = [
  { id: 'rt1', userId: 'u_demo', no: 'RMA-2026-0148', orderNo: 'ES-784421', productId: 'p_sneakers2', reason: 'პროდუქტი არ შეესაბამება მოლოდინს', comment: '', date: daysAgo(2), stage: 2, amount: 159 },
];
const giftcards = [{ id: 'g1', code: 'GIFT-AB12-77XQ', amount: 100, balance: 100, from: 'ლიკა', to: 'ნინო', date: daysAgo(10) }];
const deliveryMethods = [
  { id: 'courier', title: 'კურიერით მიწოდება', sub: '1–2 სამუშაო დღე', price: 0, img: 'van.webp', tag: '1-2 დღე' },
  { id: 'pickup', title: 'პუნქტიდან გატანა', sub: 'მიიღეთ ახლომდებარე პუნქტში', price: 0, img: 'shoppingbag.webp', tag: 'უფასო' },
  { id: 'express', title: 'ექსპრეს მიწოდება', sub: 'იმავე დღეს (თბილისი)', price: 10, img: 'se-delivery-bolt.webp', tag: '3 საათი' },
];
const faq = [
  { id: 'f1', q: 'როგორ გავაუქმო შეკვეთა?', a: 'გახსენით „ჩემი შეკვეთები“, აირჩიეთ შეკვეთა და დააჭირეთ „გაუქმებას“. გაგზავნილი შეკვეთის გაუქმება შეუძლებელია — ამ შემთხვევაში გამოიყენეთ დაბრუნება.' },
  { id: 'f2', q: 'როგორ მოვახდინო დაბრუნება?', a: 'პროფილიდან გახსენით „დაბრუნების მოთხოვნა“, აირჩიეთ პროდუქტი და მიზეზი. დაბრუნება შესაძლებელია 14 დღის განმავლობაში.' },
  { id: 'f3', q: 'რამდენ ხანში მივიღებ შეკვეთას?', a: 'თბილისში 1–2 სამუშაო დღეში, რეგიონებში 2–4 დღეში. ექსპრეს მიწოდება — იმავე დღეს.' },
  { id: 'f4', q: 'რა გადახდის მეთოდებია ხელმისაწვდომი?', a: 'ბარათით (VISA / Mastercard), Apple Pay, Google Pay და ნაღდი ანგარიშსწორება კურიერთან.' },
  { id: 'f5', q: 'როგორ გამოვიყენო ლოიალობის ქულები?', a: 'ქულები გადაიცვალეთ პრომოკოდებზე, უფასო მიწოდებაზე და ექსკლუზიურ ფასდაკლებებზე „ლოიალობის“ გვერდიდან.' },
];
const legal = [
  { id: 'l1', title: 'გამოყენების წესები', sub: 'განახლებულია 2026 წ. ნოემბერი', icon: 'doc', body: 'ეს წესები არეგულირებს E-Shop-ის პლატფორმის გამოყენებას. პლატფორმაზე რეგისტრაციით თქვენ ეთანხმებით ქვემოთ მოცემულ პირობებს: ანგარიშის უსაფრთხოება, შეკვეთების გაფორმება, ფასები და მიწოდება.' },
  { id: 'l2', title: 'კონფიდენციალურობის პოლიტიკა', sub: 'როგორ ვამუშავებთ მონაცემებს', icon: 'shield', body: 'ჩვენ ვაგროვებთ მხოლოდ იმ მონაცემებს, რომლებიც აუცილებელია შეკვეთის შესასრულებლად. თქვენ შეგიძლიათ ნებისმიერ დროს მოითხოვოთ მონაცემების ექსპორტი ან წაშლა.' },
  { id: 'l3', title: 'დაბრუნებისა და გაცვლის პირობები', sub: '14 დღიანი დაბრუნება', icon: 'return', body: 'პროდუქტის დაბრუნება შესაძლებელია მიღებიდან 14 დღის განმავლობაში, თუ ის არ არის გამოყენებული და ინახავს ორიგინალ შეფუთვას.' },
  { id: 'l4', title: 'მიწოდების პირობები', sub: 'ვადები და ტარიფები', icon: 'truck', body: 'თბილისში მიწოდება — 1–2 სამუშაო დღე. შეკვეთა ₾150-ზე მეტი ღირებულებით მიწოდება უფასოა.' },
];
const customers = []; const campaigns = []; const tickets = [];

const meta = { name: 'E-Shop', currency: '₾', freeShippingFrom: 150, orderSeq: 784603, phone: '+995 32 2 000 000', email: 'help@e-shop.ge', tiers: [{ n: 'Silver', from: 0 }, { n: 'Gold', from: 5000 }, { n: 'Platinum', from: 20000 }] };

module.exports = { meta, categories, subcategories, brands, products, reviews, orders, users, addresses, cards, notifications, coupons, promotions, collections, returns, giftcards, deliveryMethods, faq, legal, customers, campaigns, tickets, sessions: {} };
