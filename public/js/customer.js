/* E-Shop mobile — customer screens (design batches 01–04, screens 01–36) */
(function () {
  'use strict';
  const { ic, esc, money, img, route, act, form: onForm, go, toast } = E;
  const R = (p, h, m) => route(p, h, m);

  // ───────────── shared view helpers ─────────────
  const top = ({ back = true, fb = '#/home', right } = {}) => `<header class="topbar">${back ? `<button class="icon-btn" data-act="back" data-fb="${fb}" aria-label="უკან">${ic('back')}</button>` : '<span class="icon-btn ghosted"></span>'}${E.logo()}<div class="row gap-s">${right ?? `<button class="icon-btn" data-act="go" data-to="#/search" aria-label="ძებნა">${ic('search')}</button><button class="icon-btn has-dot" data-act="go" data-to="#/notifications" aria-label="შეტყობინებები">${ic('bell')}${unread() ? '<i class="dot"></i>' : ''}</button>`}</div></header>`;
  let unreadN = 0; const unread = () => unreadN;
  const title = (kicker, t, sub) => `<div class="titleblock">${kicker ? `<small>${kicker}</small>` : ''}<h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div>`;
  const banner = ({ tone = 'purple', eyebrow, title: t, text, img: im, cta, to, small }) => `<section class="banner ${tone} ${small ? 'small' : ''}" ${to ? `data-act="go" data-to="${to}"` : ''}><div class="banner-copy">${eyebrow ? `<span class="eyebrow">${eyebrow}</span>` : ''}<h2>${t}</h2>${text ? `<p>${text}</p>` : ''}${cta ? `<span class="pill-cta">${cta} ${ic('arrow')}</span>` : ''}</div>${im ? `<img src="${img(im)}" alt="" loading="lazy">` : ''}</section>`;
  const sectionHead = (t, link, to) => `<div class="sec-head"><h2>${t}</h2>${link ? `<a href="${to}" class="link">${link} →</a>` : ''}</div>`;
  const empty = (t, p, btn, to, im = 'se-shopping-bags.webp') => `<div class="empty"><img src="${img(im)}" alt=""><h3>${t}</h3><p class="muted">${p}</p>${btn ? `<button class="btn primary" data-act="go" data-to="${to}">${btn}</button>` : ''}</div>`;
  const cta = (label, extra = '') => `<div class="sticky-cta"><button class="btn cta" ${extra}>${label}</button></div>`;
  const field = (name, label, o = {}) => `<label class="field"><span>${label}</span><div class="field-in">${o.ic ? ic(o.ic) : ''}<input name="${name}" type="${o.type || 'text'}" placeholder="${o.ph || ''}" value="${esc(o.value || '')}" ${o.req ? 'required' : ''} ${o.min ? `minlength="${o.min}"` : ''} autocomplete="${o.ac || 'off'}">${o.type === 'password' ? `<button type="button" class="eye" data-act="eye" aria-label="ჩვენება">${ic('eye')}</button>` : ''}</div></label>`;
  act('eye', el => { const i = el.parentElement.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; el.innerHTML = ic(i.type === 'password' ? 'eye' : 'eyeoff'); });
  const toggle = (id, on, extra = '') => `<button type="button" class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${!!on}" data-act="sw" data-id="${id}" ${extra}><i></i></button>`;
  act('sw', el => { el.classList.toggle('on'); el.setAttribute('aria-checked', el.classList.contains('on')); if (el.dataset.after && E.acts[el.dataset.after]) E.acts[el.dataset.after](el); });

  const products = async () => (await E.cached('products', '/products'));
  const prod = async id => (await products()).find(p => p.id === id);
  const cats = () => E.cached('categories', '/categories');

  function pcard(p, opt = {}) {
    const wish = E.inWish(p.id);
    return `<article class="pcard ${opt.row ? 'row' : ''}" data-act="go" data-to="#/product/${p.id}">
      <div class="pimg">${p.badge ? `<span class="tag-y">${p.badge}</span>` : ''}<button class="heart ${wish ? 'on' : ''}" data-act="wish" data-id="${p.id}" aria-label="რჩეულებში">${ic('heart')}</button><img src="${img(p.img)}" alt="${esc(p.title)}" loading="lazy"></div>
      <div class="pbody"><div class="rate">★ ${p.rating} <small>(${p.reviews})</small></div><h4>${esc(p.title)}</h4>
      <div class="pfoot">${E.price(p)}<button class="add" data-act="add" data-id="${p.id}" aria-label="კალათაში">${ic('plus')}</button></div></div></article>`;
  }
  E.pcard = pcard;

  // ───────────── cart / wishlist actions ─────────────
  act('wish', async el => {
    const id = el.dataset.id; const w = E.me.wishlist; const i = w.indexOf(id);
    if (i >= 0) w.splice(i, 1); else w.push(id);
    E.saveMe(); E.$$(`.heart[data-id="${id}"]`).forEach(h => h.classList.toggle('on', i < 0));
    if (i < 0) toast('დაემატა რჩეულებში'); else toast('წაიშალა რჩეულებიდან', '', { fn: () => E.acts.wish({ dataset: { id } }) });
    if (E.parse().path === '/wishlist') E.render();
  });
  E.addToCart = async (id, qty = 1, color, size) => {
    const p = await prod(id); if (!p) return;
    const line = E.me.cart.find(c => c.id === id && (c.color || null) === (color || null) && (c.size || null) === (size || null));
    const lim = p.sizes && size ? (p.sizes.find(x => x.id === size) || { stock: 0 }).stock : p.stock;
    if ((line ? line.qty : 0) + qty > lim) { toast(`მარაგში მხოლოდ ${lim} ცალია`, 'bad'); return false; }
    if (line) line.qty += qty; else E.me.cart.push({ id, qty, color: color || null, size: size || null });
    E.saveMe(); E.refreshNav(); return true;
  };
  act('add', async el => { if (await E.addToCart(el.dataset.id)) { toast('დაემატა კალათაში ✓', 'ok'); el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 400); } });

  // ───────────── 01 welcome ─────────────
  R('/welcome', () => `<main class="welcome">
    <div class="orb"></div><img class="w-art" src="${img('se-shopping-bags.webp')}" alt="">
    <h1 class="w-logo"><span>E-Shop</span></h1><p class="w-sub">თქვენი საყვარელი<br>ონლაინ მაღაზია</p>
    <div class="w-feats"><div>${ic('truck')}<b>სწრაფი<br>მიწოდება</b></div><div>${ic('shield')}<b>უსაფრთხო<br>გადახდა</b></div><div>${ic('star')}<b>ორიგინალი<br>პროდუქტები</b></div></div>
    <div class="dots"><i class="on"></i><i></i><i></i></div>
    <button class="btn cta w-btn" data-act="go" data-to="#/home">დაიწყე შოპინგი ${ic('arrow')}</button>
    <button class="link-btn" data-act="go" data-to="#/login">უკვე გაქვთ ანგარიში? შესვლა</button></main>`, { nav: null });

  // ───────────── 02 login / 03 register ─────────────
  R('/login', ({ q }) => `<main class="auth">${top({ fb: '#/welcome', right: '<span></span>' })}
    <div class="auth-head"><div><h1>შესვლა</h1><p class="muted">კეთილი იყოს შენი დაბრუნება</p></div><img src="${img('se-login-lock.webp')}" alt=""></div>
    <form data-form="login" data-next="${esc(q.next || '#/home')}" class="stack">
      ${field('email', 'ელ. ფოსტა ან ტელეფონი', { ic: 'mail', req: 1, ph: 'lika@example.com', ac: 'username' })}
      ${field('password', 'პაროლი', { ic: 'lock', type: 'password', req: 1, ph: '••••••••', ac: 'current-password' })}
      <div class="row between"><label class="check"><input type="checkbox" checked><i></i>დამახსოვრება</label><button type="button" class="link-btn" data-act="toast" data-msg="აღდგენის ბმული გამოგზავნილია (დემო)">პაროლი დაგავიწყდათ?</button></div>
      <button class="btn primary" type="submit">შესვლა</button>
      <button class="btn soft" type="button" data-act="demoLogin">${ic('bolt')} დემო შესვლა (lika@example.com)</button></form>
    <div class="divider"><span>ან შედით</span></div>
    <div class="social"><button data-act="toast" data-msg="დემო ვერსია">G <small>Google</small></button><button data-act="toast" data-msg="დემო ვერსია">● <small>Apple</small></button><button data-act="toast" data-msg="დემო ვერსია">f <small>Facebook</small></button></div>
    <p class="center muted">არ გაქვთ ანგარიში? <a class="link" href="#/register">რეგისტრაცია</a></p></main>`, { nav: null });
  async function afterAuth(next) { E.me = await E.get('/me'); unreadN = 0; E.bust('notif'); toast('მოგესალმებით, ' + E.me.user.name + '!', 'ok'); go(next || '#/home'); }
  onForm('login', async (f, d) => { await E.post('/auth/login', d); await afterAuth(f.dataset.next); });
  act('demoLogin', async () => { await E.post('/auth/login', { email: 'lika@example.com', password: 'demo1234' }); await afterAuth('#/home'); });
  R('/register', () => `<main class="auth">${top({ fb: '#/login', right: '<span></span>' })}
    <div class="auth-head"><div><h1>რეგისტრაცია</h1><p class="muted">შექმენით ახალი ანგარიში და მიიღეთ 100 ქულა</p></div><img src="${img('se-register-user.webp')}" alt=""></div>
    <form data-form="register" class="stack">
      ${field('name', 'სახელი და გვარი', { ic: 'user', req: 1, ph: 'ლიკა გიორგაძე' })}${field('email', 'ელ. ფოსტა', { ic: 'mail', type: 'email', req: 1, ph: 'name@example.com' })}
      ${field('phone', 'ტელეფონი', { ic: 'phone', type: 'tel', req: 1, ph: '+995 5XX XX XX XX' })}${field('password', 'პაროლი', { ic: 'lock', type: 'password', req: 1, min: 6, ph: 'მინ. 6 სიმბოლო' })}${field('repeat', 'გაიმეორეთ პაროლი', { ic: 'lock', type: 'password', req: 1, min: 6 })}
      <label class="check"><input type="checkbox" required><i></i><span>ვეთანხმები <a class="link" href="#/legal">პირობებს</a> და კონფიდენციალურობის პოლიტიკას</span></label>
      <button class="btn primary" type="submit">რეგისტრაცია</button></form></main>`, { nav: null });
  onForm('register', async (f, d) => { if (d.password !== d.repeat) throw new Error('პაროლები არ ემთხვევა'); await E.post('/auth/register', d); await afterAuth('#/home'); });

  // ───────────── 04 home ─────────────
  R('/home', async () => {
    const [ps, cs, brands, promos] = await Promise.all([products(), cats(), E.cached('brands', '/brands'), E.cached('promos', '/promotions')]);
    if (E.me.user) { const n = await E.get('/notifications'); unreadN = n.filter(x => x.unread).length; }
    const featured = ps.filter(p => (p.tags || []).includes('top')).slice(0, 8);
    const sale = ps.filter(p => p.oldPrice).slice(0, 6);
    const slides = [
      { tone: 'purple', t: 'მაღალი ფასდაკლება<br><b>-50%-მდე</b>', cta: 'დეტალურად', to: '#/promotions', im: 'se-headphones-purple.webp' },
      { tone: 'yellow', t: 'ახალი კოლექცია<br><b>Purple Mood</b>', cta: 'ნახვა', to: '#/collection/purple-mood', im: 'bag.webp' },
      { tone: 'purple', t: 'უფასო მიწოდება<br><b>₾150-დან</b>', cta: 'იყიდე', to: '#/results', im: 'van.webp' },
    ];
    return { nav: 'home', html: `<main class="page home">
      <header class="topbar">${E.logo()}<div class="row gap-s"><button class="icon-btn has-dot" data-act="go" data-to="#/notifications" aria-label="შეტყობინებები">${ic('bell')}${unreadN ? '<i class="dot"></i>' : ''}</button><button class="icon-btn" data-act="go" data-to="#/wishlist" aria-label="რჩეულები">${ic('heart')}</button></div></header>
      <div class="searchline"><button class="search-fake" data-act="go" data-to="#/search">${ic('search')}<span>რას ეძებთ?</span></button><button class="icon-btn solid" data-act="toast" data-msg="სკანერი მალე დაემატება">${ic('scan')}</button></div>
      <div class="hscroll snap carousel" id="hero">${slides.map(s => `<section class="slide banner ${s.tone}" data-act="go" data-to="${s.to}"><div class="banner-copy"><h2>${s.t}</h2><span class="pill-cta">${s.cta} ${ic('arrow')}</span></div><img src="${img(s.im)}" alt=""><span class="sale-sign">%</span></section>`).join('')}</div>
      <div class="dots" id="heroDots">${slides.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
      <div class="quick">${[['se-promo-fire.webp', 'აქციები', '#/promotions'], ['se-promo-star.webp', 'ახალი', '#/results?tag=new'], ['se-promo-trophy.webp', 'ტოპები', '#/results?tag=top'], ['se-promo-gift.webp', 'კოლექციები', '#/collections']].map(([i, l, t]) => `<button data-act="go" data-to="${t}"><span><img src="${img(i)}" alt=""></span><b>${l}</b></button>`).join('')}</div>
      ${sectionHead('გამორჩეული პროდუქტები', 'ყველა', '#/results?tag=top')}
      <div class="hscroll gap">${featured.map(p => `<div class="hitem">${pcard(p)}</div>`).join('')}</div>
      ${sectionHead('კატეგორიები', 'ყველა', '#/categories')}
      <div class="hscroll gap cat-row">${cs.map(c => `<button class="cat-chip" data-act="go" data-to="#/category/${c.id}"><span style="background:${c.color}"><img src="${img(c.img)}" alt=""></span><b>${c.title}</b></button>`).join('')}</div>
      <section class="flash" data-act="go" data-to="#/promotions"><div><small>დღის შეთავაზება</small><h3>${promos[0].title} ფასდაკლება</h3><p>მხოლოდ დღეს · <span id="flashClock">--:--:--</span></p></div><img src="${img('gift.webp')}" alt=""></section>
      ${sectionHead('პოპულარული ბრენდები', 'ყველა', '#/brands')}
      <div class="hscroll gap">${brands.slice(0, 6).map(b => `<button class="brand-pill" data-act="go" data-to="#/brand/${b.id}"><span>${b.letter}</span>${b.title}</button>`).join('')}</div>
      ${sectionHead('ფასდაკლებული', 'ყველა', '#/results?tag=sale')}
      <div class="pgrid">${sale.map(p => pcard(p)).join('')}</div></main>`,
      after() {
        const h = E.$('#hero'), dots = E.$$('#heroDots i'); if (h) h.addEventListener('scroll', () => { const i = Math.round(h.scrollLeft / h.clientWidth); dots.forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });
        const end = new Date(); end.setHours(23, 59, 59, 0); const tick = () => { const el = E.$('#flashClock'); if (!el) return clearInterval(E._ft); const s = Math.max(0, Math.floor((end - Date.now()) / 1000)); el.textContent = [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':'); };
        clearInterval(E._ft); tick(); E._ft = setInterval(tick, 1000);
      } };
  });

  // ───────────── 05 categories / 21 subcategories ─────────────
  R('/categories', async () => {
    const cs = await cats();
    return { nav: 'categories', html: `<main class="page">${top({ back: false })}${title('აღმოაჩინე', 'კატეგორიები', 'აირჩიე შენთვის საინტერესო მიმართულება')}
      <button class="search-fake wide" data-act="go" data-to="#/search">${ic('search')}<span>მოძებნე კატეგორია ან პროდუქტი</span></button>
      <div class="cgrid">${cs.map(c => `<button class="ccard" style="--c:${c.color}" data-act="go" data-to="#/category/${c.id}"><img src="${img(c.img)}" alt=""><b>${c.title}</b><small>${c.sub}</small></button>`).join('')}</div>
      <div class="two"><button class="tile" data-act="go" data-to="#/brands">${ic('tag')}<b>ბრენდები</b></button><button class="tile" data-act="go" data-to="#/collections">${ic('gift')}<b>კოლექციები</b></button></div></main>` };
  });
  R('/category/:id', async ({ params }) => {
    const [cs, subs, ps] = await Promise.all([cats(), E.cached('subs', '/subcategories'), products()]);
    const c = cs.find(x => x.id === params.id); if (!c) throw new Error('კატეგორია ვერ მოიძებნა');
    const mine = subs.filter(s => s.cat === c.id); const list = ps.filter(p => p.cat === c.id);
    return { nav: 'categories', html: `<main class="page">${top({ fb: '#/categories' })}${title(`კატეგორიები / ${c.title}`, c.title, 'აღმოაჩინე ახალი კოლექცია საუკეთესო ფასად')}
      ${banner({ eyebrow: 'სპეციალური შეთავაზება', title: `ყველაფერი ${c.title}-სთვის`, text: 'ახალი კოლექცია · -35%-მდე', img: c.img, cta: 'აღმოაჩინე', to: `#/results?cat=${c.id}` })}
      ${sectionHead('ქვეკატეგორიები', 'ყველა', `#/results?cat=${c.id}`)}
      ${mine.length ? `<div class="subgrid">${mine.map(s => `<button class="subcard" data-act="go" data-to="#/results?cat=${c.id}&sub=${s.id}"><img src="${img(s.img)}" alt=""><div><b>${s.title}</b><small>${s.sub}</small></div></button>`).join('')}</div>` : '<p class="muted pad">ქვეკატეგორიები მალე დაემატება.</p>'}
      ${sectionHead('პოპულარული პროდუქტები', 'ყველა', `#/results?cat=${c.id}`)}<div class="pgrid">${list.slice(0, 6).map(p => pcard(p)).join('') || '<p class="muted pad">პროდუქტები მალე დაემატება.</p>'}</div></main>` };
  });

  // ───────────── 06 search / 07 results ─────────────
  R('/search', () => {
    const hist = E.store.get('hist', ['iPhone', 'ყურსასმენები', 'საათი']);
    return { nav: 'categories', html: `<main class="page">${top({ fb: '#/home' })}
      <div class="searchline"><label class="search-box">${ic('search')}<input id="q" placeholder="რას ეძებთ?" autocomplete="off" autofocus enterkeyhint="search"><button class="clear" data-act="clearQ" aria-label="გასუფთავება">${ic('x')}</button><button class="mic" data-act="voice" aria-label="ხმოვანი ძებნა">${ic('mic')}</button></label></div>
      <div id="sugg"></div>
      <div id="idle"><h3 class="sec-title">პოპულარული ძიებები</h3><div class="chips">${['ყურსასმენები', 'სმარტფონი', 'საათი', 'ჩანთა', 'სუნამო', 'სნიკერსი'].map(s => `<button class="chip" data-act="doSearch" data-q="${s}">${s}</button>`).join('')}</div>
      <h3 class="sec-title">ბოლო ძიებები</h3><div class="hist">${hist.map(h => `<div class="hist-row"><button data-act="doSearch" data-q="${esc(h)}">${ic('clock')}<span>${esc(h)}</span></button><button class="icon-btn sm" data-act="delHist" data-q="${esc(h)}" aria-label="წაშლა">${ic('x')}</button></div>`).join('') || '<p class="muted">ისტორია ცარიელია</p>'}</div>
      <img class="search-art" src="${img('se-shopping-bags.webp')}" alt=""></div></main>`,
      after() {
        const inp = E.$('#q'); let t; inp.focus();
        inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => { const v = inp.value.trim().toLowerCase(); E.$('#idle').hidden = !!v; const box = E.$('#sugg'); if (!v) { box.innerHTML = ''; return; } const ps = (await products()).filter(p => (p.title + ' ' + p.brand).toLowerCase().includes(v)).slice(0, 6); box.innerHTML = ps.length ? `<div class="sugg">${ps.map(p => `<a href="#/product/${p.id}" class="sugg-row"><img src="${img(p.img)}" alt=""><div><b>${esc(p.title)}</b><small>${p.brand}</small></div><span>${money(p.price)}</span></a>`).join('')}<button class="btn soft" data-act="doSearch" data-q="${esc(inp.value)}">ყველა შედეგი: „${esc(inp.value)}“</button></div>` : '<p class="muted pad">ვერაფერი მოიძებნა. სცადეთ სხვა სიტყვა.</p>'; }, 150); });
        inp.addEventListener('keydown', e => { if (e.key === 'Enter' && inp.value.trim()) E.acts.doSearch({ dataset: { q: inp.value.trim() } }); });
      } };
  });
  act('clearQ', () => { const i = E.$('#q'); i.value = ''; i.dispatchEvent(new Event('input')); i.focus(); });
  act('voice', el => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return toast('ხმოვანი ძებნა ამ ბრაუზერში მიუწვდომელია', 'bad');
    const r = new SR(); r.lang = 'ka-GE'; r.interimResults = false; el.classList.add('rec'); toast('გისმენთ... 🎤');
    r.onresult = e => { const t = e.results[0][0].transcript; const i = E.$('#q'); i.value = t; i.dispatchEvent(new Event('input')); };
    r.onerror = () => toast('ხმა ვერ ამოვიცანი, სცადეთ თავიდან', 'bad'); r.onend = () => el.classList.remove('rec'); r.start();
  });
  act('doSearch', el => { const q = el.dataset.q; const h = E.store.get('hist', []).filter(x => x !== q); h.unshift(q); E.store.set('hist', h.slice(0, 6)); go('#/results?q=' + encodeURIComponent(q)); });
  act('delHist', el => { E.store.set('hist', E.store.get('hist', []).filter(x => x !== el.dataset.q)); E.render(); });

  const SORTS = { rel: 'რელევანტური', low: 'ფასი: დაბლიდან მაღლა', high: 'ფასი: მაღლიდან დაბლა', rate: 'რეიტინგი', pop: 'პოპულარობა' };
  R('/results', async ({ q }) => {
    const [ps, cs, subs] = await Promise.all([products(), cats(), E.cached('subs', '/subcategories')]);
    let list = [...ps]; let heading = 'ძიების შედეგები';
    if (q.q) { const s = q.q.toLowerCase(); const map = { 'ყურსასმენ': ['headphones', 'earbuds'], 'სმარტფონ': ['phone', 'galaxy'], 'საათ': ['watch'], 'ჩანთ': ['bag'], 'სუნამო': ['perfume'], 'სნიკერს': ['sneakers'] }; const extra = Object.entries(map).filter(([k]) => s.includes(k.slice(0, 5))).flatMap(([, v]) => v); list = list.filter(p => (p.title + ' ' + p.brand + ' ' + p.id).toLowerCase().includes(s) || extra.some(x => p.id.includes(x))); heading = `„${q.q}“`; }
    if (q.cat) { list = list.filter(p => p.cat === q.cat); heading = cs.find(c => c.id === q.cat)?.title || heading; }
    if (q.sub) { list = list.filter(p => p.sub === q.sub); heading = subs.find(s => s.id === q.sub)?.title || heading; }
    if (q.brand) { list = list.filter(p => p.brand.toLowerCase() === q.brand.toLowerCase()); heading = q.brand; }
    if (q.tag) { list = list.filter(p => q.tag === 'sale' ? p.oldPrice : (p.tags || []).includes(q.tag)); heading = { sale: 'ფასდაკლებული', new: 'ახალი', top: 'ტოპ პროდუქტები' }[q.tag] || heading; }
    if (q.ids) { const ids = q.ids.split(','); list = list.filter(p => ids.includes(p.id)); heading = q.name || 'კოლექცია'; }
    E._pre = [...list];
    if (q.min) list = list.filter(p => p.price >= Number(q.min)); if (q.max) list = list.filter(p => p.price <= Number(q.max));
    if (q.rating) list = list.filter(p => p.rating >= Number(q.rating)); if (q.sale === '1') list = list.filter(p => p.oldPrice);
    const sort = q.sort || 'rel'; if (sort === 'low') list.sort((a, b) => a.price - b.price); if (sort === 'high') list.sort((a, b) => b.price - a.price); if (sort === 'rate') list.sort((a, b) => b.rating - a.rating); if (sort === 'pop') list.sort((a, b) => b.sold - a.sold);
    const active = ['min', 'max', 'rating', 'sale'].filter(k => q[k]).length;
    const base = Object.entries(q).filter(([k]) => !['sort', 'min', 'max', 'rating', 'sale'].includes(k)).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    E._res = { q, base };
    return { nav: 'categories', html: `<main class="page">${top({ fb: '#/categories' })}
      <div class="searchline"><button class="search-fake" data-act="go" data-to="#/search">${ic('search')}<span>${esc(q.q || heading)}</span></button></div>
      <div class="filterbar"><button class="fpill ${active ? 'on' : ''}" data-act="openFilter">${ic('filter')}ფილტრი${active ? ` (${active})` : ''}</button><button class="fpill" data-act="openSort">${ic('sort')}${SORTS[sort]}</button><button class="fpill" data-act="go" data-to="#/compare">${ic('compare')}შედარება</button></div>
      <div class="result-note"><b>${esc(heading)}</b> · ნაპოვნია ${list.length} პროდუქტი</div>
      ${list.length ? `<div class="pgrid">${list.map(p => pcard(p)).join('')}</div>` : empty('პროდუქტი ვერ მოიძებნა', 'სცადეთ სხვა სიტყვა ან შეცვალეთ ფილტრები.', 'ყველა პროდუქტი', '#/results')}</main>` };
  });
  const resUrl = (extra = {}) => { const { q, base } = E._res; const m = { ...q, ...extra }; Object.keys(m).forEach(k => (m[k] === '' || m[k] == null) && delete m[k]); return '#/results?' + Object.entries(m).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&'); };
  act('openSort', () => { const cur = E._res.q.sort || 'rel'; E.sheet(Object.entries(SORTS).map(([k, v]) => `<button class="opt ${k === cur ? 'on' : ''}" data-act="setSort" data-k="${k}"><span>${v}</span>${k === cur ? ic('check') : ''}</button>`).join(''), { title: 'დალაგება' }); });
  act('setSort', el => { E.closeSheet(); go(resUrl({ sort: el.dataset.k })); });
  act('openFilter', () => {
    const q = E._res.q;
    E.sheet(`<form data-form="filter" class="stack"><div class="two"><label class="field"><span>ფასი: მინ.</span><div class="field-in"><input name="min" type="number" inputmode="numeric" value="${q.min || ''}" placeholder="0"></div></label><label class="field"><span>ფასი: მაქს.</span><div class="field-in"><input name="max" type="number" inputmode="numeric" value="${q.max || ''}" placeholder="3000"></div></label></div>
      <div><span class="lbl">მინიმალური რეიტინგი</span><div class="chips">${['', '4', '4.5', '4.8'].map(r => `<label class="chip radio"><input type="radio" name="rating" value="${r}" ${String(q.rating || '') === r ? 'checked' : ''}><i>${r ? '★ ' + r + '+' : 'ყველა'}</i></label>`).join('')}</div></div>
      <div class="row between"><b>მხოლოდ ფასდაკლებული</b><label class="switch ${q.sale ? 'on' : ''}"><input type="checkbox" name="sale" value="1" ${q.sale ? 'checked' : ''} hidden onchange="this.parentElement.classList.toggle('on',this.checked)"><i></i></label></div>
      <div class="row gap"><button type="button" class="btn ghost grow" data-act="resetFilter">გასუფთავება</button><button class="btn primary grow" type="submit">გამოყენება</button></div></form>`, { title: 'ფილტრი' });
  });
  onForm('filter', (f, d) => { E.closeSheet(); go(resUrl({ min: d.min, max: d.max, rating: d.rating, sale: d.sale })); });
  act('resetFilter', () => { E.closeSheet(); go(resUrl({ min: '', max: '', rating: '', sale: '' })); });

  // ───────────── 08 product details ─────────────
  R('/product/:id', async ({ params, q }) => {
    const p = await prod(params.id); if (!p) throw new Error('პროდუქტი ვერ მოიძებნა');
    const rv = await E.get('/reviews?productId=' + p.id);
    const tab = q.tab || 'desc'; const color = p.colors.find(c => c.id === q.color) || p.colors[0];
    E._pd = { id: p.id, color: color.id, qty: 1, size: null, hasSizes: !!p.sizes };
    const related = (await products()).filter(x => x.cat === p.cat && x.id !== p.id).slice(0, 4);
    const bundle = (await products()).filter(x => x.id !== p.id && !x.sizes && x.stock > 0 && x.status !== 'draft' && x.status !== 'hidden').sort((a, b) => (b.cat === p.cat) - (a.cat === p.cat) || b.sold - a.sold).slice(0, 2);
    const disc = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    return { nav: null, html: `<main class="page pdp">
      <div class="pd-hero"><div class="pd-top"><button class="icon-btn" data-act="back" data-fb="#/home" aria-label="უკან">${ic('back')}</button><div class="row gap-s"><button class="icon-btn heart ${E.inWish(p.id) ? 'on' : ''}" data-act="wish" data-id="${p.id}" aria-label="რჩეულები">${ic('heart')}</button><button class="icon-btn" data-act="share" data-id="${p.id}" aria-label="გაზიარება">${ic('share')}</button></div></div>
        <img id="pdImg" src="${img(color.img)}" alt="${esc(p.title)}"><span class="badge360">360°</span></div>
      <div class="thumbs">${[...new Set(p.gallery.concat(p.colors.map(c => c.img)))].map(g => `<button class="${g === color.img ? 'on' : ''}" data-act="thumb" data-img="${g}"><img src="${img(g)}" alt=""></button>`).join('')}</div>
      <h1 class="pd-title">${esc(p.title)}</h1>
      <div class="row between"><a class="rate-link" href="#/reviews/${p.id}">${E.stars(p.rating)} <b>${p.rating}</b> <small>(${p.reviews} შეფასება)</small></a><span class="badge ${p.stock > 5 ? 'ok' : p.stock ? 'warn' : 'bad'}">${p.stock > 5 ? 'მარაგშია' : p.stock ? `დარჩა ${p.stock}` : 'ამოიწურა'}</span></div>
      <div class="muted pd-brand">ბრენდი: <a class="link" href="#/brand/${p.brand.toLowerCase()}">${p.brand}</a></div>
      <div class="pd-price"><b>${money(p.price)}</b>${p.oldPrice ? `<del>${money(p.oldPrice)}</del><span class="tag-y">-${disc}%</span>` : ''}</div>
      <div class="pd-opts"><div><span class="lbl">ფერი</span><div class="swatches">${p.colors.map(c => `<button class="sw ${c.id === color.id ? 'on' : ''}" style="--c:${c.hex}" data-act="pickColor" data-id="${c.id}" data-img="${c.img}" aria-label="${c.id}"></button>`).join('')}</div></div>
        ${p.sizes ? `<div class="grow"><span class="lbl">ზომა <small class="muted" id="szHint"></small></span><div class="sizes">${p.sizes.map(z => `<button class="szb" ${z.stock ? '' : 'disabled'} data-act="pickSize" data-id="${z.id}" data-st="${z.stock}">${z.id}</button>`).join('')}</div></div>` : ''}
        <div><span class="lbl">რაოდენობა</span><div class="stepper"><button data-act="pdQty" data-d="-1" aria-label="ნაკლები">${ic('minus')}</button><b id="pdQty">1</b><button data-act="pdQty" data-d="1" aria-label="მეტი">${ic('plus')}</button></div></div></div>
      <div class="tabs">${[['desc', 'აღწერა'], ['specs', 'მახასიათებლები'], ['rev', `შეფასებები (${p.reviews})`]].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="go" data-to="#/product/${p.id}?tab=${k}${q.color ? '&color=' + q.color : ''}">${l}</button>`).join('')}</div>
      <div class="tabbody">${tab === 'desc' ? `<p>${esc(p.desc)}</p><ul class="perks"><li>${ic('truck')}უფასო მიწოდება ₾150-დან</li><li>${ic('return')}14 დღიანი დაბრუნება</li><li>${ic('shield')}12 თვიანი გარანტია</li></ul>` : tab === 'specs' ? `<div class="specs">${p.specs.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>` : `<div class="stack">${rv.slice(0, 3).map(reviewCard).join('') || '<p class="muted">შეფასებები ჯერ არ არის.</p>'}<a class="btn soft" href="#/reviews/${p.id}">ყველა შეფასება</a></div>`}</div>
      ${bundle.length && !p.sizes ? `<section class="bundle card"><h3>ხშირად ყიდულობენ ერთად</h3><div class="bundle-row">${[p, ...bundle].map((b, i) => `<button type="button" class="bi ${i ? 'on' : 'on lock'}" data-act="bundleTog" data-id="${b.id}" data-price="${b.price}" aria-pressed="true"><img src="${img(b.img)}" alt=""><span>${money(b.price)}</span><i>${ic('check')}</i></button>${i < bundle.length ? '<em>+</em>' : ''}`).join('')}</div><div class="row between"><div><small class="muted">სულ</small> <b id="bundleTot">${money(p.price + bundle.reduce((a, b) => a + b.price, 0))}</b></div><button class="btn cta sm" data-act="bundleAdd" data-main="${p.id}">${ic('cart')} ყველას დამატება</button></div></section>` : ''}
      ${related.length ? `${sectionHead('მსგავსი პროდუქტები')}<div class="hscroll gap">${related.map(r => `<div class="hitem">${pcard(r)}</div>`).join('')}</div>` : ''}
      <div class="sticky-cta two-btn"><button class="btn ghost" data-act="toggleCompare" data-id="${p.id}">${ic('compare')}</button><button class="btn cta grow" data-act="pdAdd" ${p.stock ? '' : 'disabled'}>${ic('cart')} კალათაში დამატება</button></div></main>` };
  });
  act('thumb', el => { E.$('#pdImg').src = img(el.dataset.img); E.$$('.thumbs button').forEach(b => b.classList.toggle('on', b === el)); });
  act('pickColor', el => { E._pd.color = el.dataset.id; E.$('#pdImg').src = img(el.dataset.img); E.$$('.sw').forEach(b => b.classList.toggle('on', b === el)); E.$$('.thumbs button').forEach(b => b.classList.toggle('on', b.dataset.img === el.dataset.img)); });
  act('bundleTog', el => { if (el.classList.contains('lock')) return; el.classList.toggle('on'); el.setAttribute('aria-pressed', el.classList.contains('on')); const sum = E.$$('.bundle .bi.on').reduce((a, b) => a + Number(b.dataset.price), 0); E.$('#bundleTot').textContent = money(sum); });
  act('bundleAdd', async el => { const ids = E.$$('.bundle .bi.on').map(b => b.dataset.id); const color = ids.includes(E._pd.id) ? E._pd.color : null; let ok = 0; for (const id of ids) { const c = id === E._pd.id ? color : (await prod(id)).colors[0]?.id; if (await E.addToCart(id, 1, c)) ok++; } if (ok) toast(`დაემატა ${ok} პროდუქტი ✓`, 'ok'); });
  act('pdQty', el => { E._pd.qty = Math.max(1, Math.min(20, E._pd.qty + Number(el.dataset.d))); E.$('#pdQty').textContent = E._pd.qty; });
  act('pickSize', el => { E._pd.size = el.dataset.id; E.$$('.szb').forEach(b => b.classList.toggle('on', b === el)); const st = Number(el.dataset.st); E.$('#szHint').textContent = st <= 5 ? `· დარჩა ${st}` : ''; });
  act('pdAdd', async () => { if (E._pd.hasSizes && !E._pd.size) { E.$$('.sizes').forEach(x => { x.classList.remove('shake'); void x.offsetWidth; x.classList.add('shake'); }); return toast('აირჩიეთ ზომა', 'bad'); } if (await E.addToCart(E._pd.id, E._pd.qty, E._pd.color, E._pd.size)) { toast('კალათაში დაემატა ✓', 'ok'); } });
  act('share', async el => { const url = location.origin + '/#/product/' + el.dataset.id; try { if (navigator.share) await navigator.share({ title: 'E-Shop', url }); else { await navigator.clipboard.writeText(url); toast('ბმული დაკოპირდა'); } } catch { /* cancelled */ } });
  act('toggleCompare', async el => { const c = E.me.compare, i = c.indexOf(el.dataset.id); if (i >= 0) c.splice(i, 1); else { if (c.length >= 3) c.shift(); c.push(el.dataset.id); } E.saveMe(); toast(i >= 0 ? 'ამოღებულია შედარებიდან' : 'დაემატა შედარებაში', 'ok'); });

  function reviewCard(r) {
    return `<article class="review"><div class="row between"><div class="row gap-s"><span class="av">${esc(r.author[0])}</span><div><b>${esc(r.author)} ${r.verified ? `<span class="vf">${ic('check')}</span>` : ''}</b>${E.stars(r.rating)}</div></div><small class="muted">${E.date(r.date)}</small></div><p>${esc(r.text)}</p>
      ${r.photos ? `<div class="rphotos">${r.photos.map(ph => `<img src="${img(ph)}" alt="">`).join('')}</div>` : ''}<div class="row gap muted rfoot"><button class="${E.store.get('liked', []).includes(r.id) ? 'liked' : ''}" data-act="likeRev" data-id="${r.id}">👍 ${r.likes}</button><span>💬 ${r.replies}</span></div></article>`;
  }
  act('likeRev', async el => { const r = await E.post('/reviews/' + el.dataset.id + '/like', {}); el.textContent = '👍 ' + r.likes; el.classList.toggle('liked', r.liked); const L = E.store.get('liked', []).filter(x => x !== el.dataset.id); if (r.liked) L.push(el.dataset.id); E.store.set('liked', L); });

  // ───────────── 09 cart ─────────────
  const cartCalc = async () => {
    const ps = await products(); const lines = E.me.cart.map(c => ({ ...c, p: ps.find(p => p.id === c.id) })).filter(l => l.p);
    const subtotal = lines.reduce((a, l) => a + l.p.price * l.qty, 0); const promo = E.store.get('promo', null);
    const discount = promo ? (promo.type === 'percent' ? Math.round(subtotal * promo.value) / 100 : promo.value) : 0;
    const dm = E.store.get('delivery', 'courier'); const dprice = { courier: 0, pickup: 0, express: 10 }[dm] || 0;
    const shipping = (subtotal - discount >= 150 && dprice === 0) ? 0 : (dm === 'pickup' ? 0 : dprice || (subtotal ? 7 : 0));
    return { lines, subtotal, discount, shipping, total: Math.max(0, subtotal - discount + shipping), promo, dm };
  };
  R('/cart', async () => {
    const c = await cartCalc(); const left = Math.max(0, 150 - c.subtotal + c.discount);
    return { nav: 'cart', html: `<main class="page">${top({ fb: '#/home' })}${title('ჩემი კალათა', `კალათა <span class="count-pill">${E.cartCount()}</span>`, c.lines.length ? '' : null)}
      ${c.lines.length ? `<div class="freebar"><div class="row between"><span>${left ? `დაგჭირდებათ კიდევ <b>${money(left)}</b> უფასო მიწოდებისთვის` : '🎉 მიწოდება უფასოა!'}</span></div><div class="bar"><i style="width:${Math.min(100, (c.subtotal / 150) * 100)}%"></i></div></div>
      <div class="stack">${c.lines.map(l => `<article class="cline"><img src="${img((l.p.colors.find(x => x.id === l.color) || l.p.colors[0]).img)}" alt=""><div class="grow"><a href="#/product/${l.p.id}"><b>${esc(l.p.title)}</b></a><small class="muted">${[l.color && l.color !== 'main' ? 'ფერი: ' + l.color : '', l.size ? 'ზომა: ' + l.size : ''].filter(Boolean).join(' · ') || l.p.brand}</small><div class="row between">${E.price(l.p)}<div class="stepper sm"><button data-act="cartQty" data-id="${l.id}" data-c="${l.color || ''}" data-s="${l.size || ''}" data-d="-1">${ic('minus')}</button><b>${l.qty}</b><button data-act="cartQty" data-id="${l.id}" data-c="${l.color || ''}" data-s="${l.size || ''}" data-d="1">${ic('plus')}</button></div></div></div><button class="icon-btn sm" data-act="cartDel" data-id="${l.id}" data-c="${l.color || ''}" data-s="${l.size || ''}" aria-label="წაშლა">${ic('trash')}</button></article>`).join('')}</div>
      <form data-form="promo" class="promo"><div class="field-in">${ic('tag')}<input name="code" placeholder="პრომო-კოდი (მაგ. HELLO20)" value="${esc(c.promo?.code || '')}" autocapitalize="characters"></div><button class="btn soft" type="submit">${c.promo ? 'შეცვლა' : 'გამოყენება'}</button></form>
      <div class="card sum"><div class="row between"><span>ჯამი (${E.cartCount()} პროდუქტი)</span><b>${money(c.subtotal)}</b></div>${c.discount ? `<div class="row between ok-t"><span>ფასდაკლება (${c.promo.code})</span><b>−${money(c.discount)}</b></div>` : ''}<div class="row between"><span>მიწოდება</span><b>${c.shipping ? money(c.shipping) : 'უფასო'}</b></div><div class="row between total"><span>სულ გადასახდელი</span><b>${money(c.total)}</b></div></div>
      <div class="spacer"></div><div class="sticky-cta"><button class="btn cta" data-act="go" data-to="#/checkout">შეკვეთის გაფორმება ${ic('arrow')}</button></div>` : empty('კალათა ცარიელია', 'დაამატეთ თქვენთვის სასურველი პროდუქტი.', 'პროდუქტების ნახვა', '#/home')}</main>` };
  });
  const line = el => E.me.cart.find(c => c.id === el.dataset.id && (c.color || '') === el.dataset.c && (c.size || '') === (el.dataset.s || ''));
  act('cartQty', async el => { const l = line(el), p = await prod(l.id); const n = l.qty + Number(el.dataset.d); if (n < 1) return; const lim = p.sizes && l.size ? (p.sizes.find(x => x.id === l.size) || { stock: 0 }).stock : p.stock; if (n > lim) return toast(`მარაგში მხოლოდ ${lim} ცალია`, 'bad'); l.qty = n; E.saveMe(); E.render(); });
  act('cartDel', el => { const l = line(el); const i = E.me.cart.indexOf(l); if (i < 0) return; E.me.cart.splice(i, 1); E.saveMe(); E.refreshNav(); E.render(); toast('პროდუქტი წაიშალა', '', { fn: () => { E.me.cart.splice(Math.min(i, E.me.cart.length), 0, l); E.saveMe(); E.refreshNav(); E.render(); } }); });
  onForm('promo', async (f, d) => { const code = String(d.code || '').trim().toUpperCase(); if (!code) { E.store.set('promo', null); return E.render(); } const [c] = await E.get('/coupons?code=' + encodeURIComponent(code)); if (!c || !c.active) throw new Error('პრომო-კოდი არასწორია ან ვადაგასულია'); const sub = (await cartCalc()).subtotal; if (sub < (c.min || 0)) throw new Error(`მინიმალური შეკვეთა ${money(c.min)}`); E.store.set('promo', c); toast(`კოდი გააქტიურდა: ${c.title}`, 'ok'); E.render(); });

  // ───────────── 10 checkout + success ─────────────
  R('/checkout', async () => {
    if (!E.me.user) return go('#/login?next=' + encodeURIComponent('#/checkout')) || '';
    if (!E.me.cart.length) return go('#/cart') || '';
    const [c, addrs, cards, dms] = await Promise.all([cartCalc(), E.get('/addresses'), E.get('/cards'), E.cached('dm', '/deliveryMethods')]);
    const sel = E.store.get('co', {}); const a = addrs.find(x => x.id === sel.addr) || addrs.find(x => x.default) || addrs[0]; const pay = sel.pay || (cards.find(x => x.default)?.id) || 'cash';
    E._co = { addr: a?.id, pay, delivery: c.dm };
    return { nav: null, html: `<main class="page">${top({ fb: '#/cart', right: '<span></span>' })}${title('ნაბიჯი 1–3', 'შეკვეთის გაფორმება')}
      <div class="steps3"><div class="done"><i>${ic('check')}</i>მისამართი</div><div class="done"><i>${ic('check')}</i>მიწოდება</div><div class="now"><i>3</i>გადახდა</div></div>
      <h3 class="sec-title">მისამართი <button class="link-btn" data-act="go" data-to="#/addresses">შეცვლა</button></h3>
      ${a ? `<div class="card sel"><div class="row gap-s">${ic('pin')}<div><b>${esc(a.label)}</b><div class="muted">${esc(a.line)}</div></div></div></div>` : `<button class="btn soft" data-act="go" data-to="#/addresses">${ic('plus')} მისამართის დამატება</button>`}
      <h3 class="sec-title">მიწოდების მეთოდი</h3><div class="stack">${dms.map(d => `<button class="opt big ${d.id === c.dm ? 'on' : ''}" data-act="pickDelivery" data-id="${d.id}"><img src="${img(d.img)}" alt=""><span><b>${d.title}</b><small>${d.sub}</small></span><em>${d.price ? money(d.price) : 'უფასო'}</em></button>`).join('')}</div>
      <h3 class="sec-title">გადახდის მეთოდი</h3><div class="stack">${cards.map(k => `<button class="opt ${k.id === pay ? 'on' : ''}" data-act="pickPay" data-id="${k.id}">${ic('card')}<span><b>${k.brand} •••• ${k.last4}</b><small>ვადა ${k.exp}</small></span>${k.id === pay ? ic('check') : ''}</button>`).join('')}<button class="opt ${pay === 'cash' ? 'on' : ''}" data-act="pickPay" data-id="cash">${ic('bank')}<span><b>ნაღდი ანგარიშსწორება</b><small>გადახდა კურიერთან</small></span>${pay === 'cash' ? ic('check') : ''}</button></div>
      <div class="card sum"><div class="row between"><span>ჯამი</span><b>${money(c.subtotal)}</b></div>${c.discount ? `<div class="row between ok-t"><span>ფასდაკლება</span><b>−${money(c.discount)}</b></div>` : ''}<div class="row between"><span>მიწოდება</span><b>${c.shipping ? money(c.shipping) : 'უფასო'}</b></div><div class="row between total"><span>სულ გადასახდელი</span><b>${money(c.total)}</b></div></div>
      <p class="muted center small">დემო ვერსია — რეალური თანხა არ ჩამოიჭრება.</p><div class="spacer"></div>
      <div class="sticky-cta"><button class="btn cta" data-act="placeOrder">${ic('lock')} შეკვეთის დადასტურება · ${money(c.total)}</button></div></main>` };
  });
  act('pickDelivery', el => { E.store.set('delivery', el.dataset.id); E.render(); });
  act('pickPay', el => { E.store.set('co', { ...E.store.get('co', {}), pay: el.dataset.id }); E.render(); });
  act('placeOrder', async el => {
    el.disabled = true;
    try {
      const addrs = await E.get('/addresses'); const a = addrs.find(x => x.id === E._co.addr);
      const { order } = await E.post('/checkout', { address: a ? a.line : null, delivery: E.store.get('delivery', 'courier'), payment: E._co.pay, promo: E.store.get('promo', null)?.code });
      E.store.set('promo', null); E.me.cart = []; E.bust('products'); E.refreshNav(); go('#/success/' + order.id);
    } catch (e) { el.disabled = false; throw e; }
  });
  R('/success/:id', async ({ params }) => {
    const o = await E.get('/orders/' + params.id);
    return { nav: null, html: `<main class="page success"><div class="ok-ring">${ic('check')}</div><h1>შეკვეთა მიღებულია! 🎉</h1><p class="muted">თქვენი შეკვეთა <b>${o.no}</b> წარმატებით გაფორმდა. დეტალები გამოგეგზავნებათ შეტყობინებაში.</p>
      <div class="card sum"><div class="row between"><span>სულ</span><b>${money(o.total)}</b></div><div class="row between"><span>მიწოდება</span><b>${o.shipping ? money(o.shipping) : 'უფასო'}</b></div><div class="row between ok-t"><span>დაგროვდა ქულა</span><b>+${Math.round(o.total)}</b></div></div>
      <div class="stack"><button class="btn cta" data-act="go" data-to="#/tracking/${o.id}">${ic('truck')} მიწოდების თვალყური</button><button class="btn ghost" data-act="go" data-to="#/home">მთავარზე დაბრუნება</button></div></main>` };
  });

  E.customer = { top, title, banner, sectionHead, empty, field, toggle, cta, pcard, reviewCard, products, prod, cats, setUnread: n => (unreadN = n) };
})();
