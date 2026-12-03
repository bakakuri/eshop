/* E-Shop mobile — cart extras (save for later, promo hint), card form (Luhn + live preview), confetti, loader, recommendations, alerts */
(function () {
  'use strict';
  const { $, $$, esc, ic, img, money, toast } = E;
  const products = () => E.cached('products', '/products');

  // ───────────── save for later ─────────────
  const later = () => E.store.get('later', []);
  E.act('saveLater', el => {
    const i = E.me.cart.findIndex(c => c.id === el.dataset.id && (c.color || '') === el.dataset.c && (c.size || '') === (el.dataset.s || '')); if (i < 0) return;
    const [l] = E.me.cart.splice(i, 1); E.store.set('later', [...later(), l]); E.saveMe(); E.refreshNav(); E.render(); toast('გადავიდა „მოგვიანებით“ სიაში');
  });
  E.act('restoreLater', async el => {
    const arr = later(); const i = Number(el.dataset.i); const l = arr[i]; if (!l) return;
    if (await E.addToCart(l.id, l.qty, l.color, l.size)) { arr.splice(i, 1); E.store.set('later', arr); E.render(); }
  });
  E.act('dropLater', el => { const arr = later(); arr.splice(Number(el.dataset.i), 1); E.store.set('later', arr); E.render(); });

  // ───────────── card form: live preview, formatting, Luhn ─────────────
  const luhn = n => { let s = 0, d = false; for (let i = n.length - 1; i >= 0; i--) { let x = +n[i]; if (d) { x *= 2; if (x > 9) x -= 9; } s += x; d = !d; } return n.length >= 13 && s % 10 === 0; };
  const brandOf = n => (n[0] === '4' ? 'VISA' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : /^3[47]/.test(n) ? 'AMEX' : '');
  const expOk = v => { const m = /^(\d{2})\/(\d{2})$/.exec(v); if (!m) return false; const mo = +m[1], yr = 2000 + +m[2]; if (mo < 1 || mo > 12) return false; const now = new Date(); return yr > now.getFullYear() || (yr === now.getFullYear() && mo >= now.getMonth() + 1); };
  E.act('newCard', () => {
    const el = E.sheet(`<form data-form="card" class="stack" novalidate>
      <section class="vcard live" aria-hidden="true"><b id="cvBrand">CARD</b><span class="chip-ic"></span><div class="pan" id="cvPan">•••• •••• •••• ••••</div><div class="row between"><small id="cvName">CARD HOLDER</small><small id="cvExp">MM/YY</small></div></section>
      <label class="field"><span>მფლობელი</span><div class="field-in"><input name="holder" required autocomplete="cc-name" autocapitalize="characters" placeholder="LIKA GIORGADZE"></div></label>
      <label class="field"><span>ბარათის ნომერი</span><div class="field-in"><input name="number" required inputmode="numeric" autocomplete="cc-number" placeholder="1234 5678 9012 3456" maxlength="23"></div></label>
      <div class="two"><label class="field"><span>ვადა</span><div class="field-in"><input name="exp" required inputmode="numeric" autocomplete="cc-exp" placeholder="MM/YY" maxlength="5"></div></label><label class="field"><span>CVV</span><div class="field-in"><input name="cvv" required type="password" inputmode="numeric" autocomplete="cc-csc" placeholder="•••" maxlength="4"></div></label></div>
      <p class="muted small">დემო: ინახება მხოლოდ ბოლო 4 ციფრი.</p><button class="btn primary" type="submit">ბარათის დამატება</button></form>`, { title: 'ახალი ბარათი' });
    const f = $('form', el), q = n => f.elements[n];
    q('number').addEventListener('input', () => { const d = q('number').value.replace(/\D/g, '').slice(0, 19); q('number').value = d.replace(/(.{4})/g, '$1 ').trim(); $('#cvPan', el).textContent = (d + '•'.repeat(Math.max(0, 16 - d.length))).replace(/(.{4})/g, '$1 ').trim(); $('#cvBrand', el).textContent = brandOf(d) || 'CARD'; });
    q('exp').addEventListener('input', e => { let d = q('exp').value.replace(/\D/g, '').slice(0, 4); if (e.inputType !== 'deleteContentBackward' && d.length >= 2) d = d.slice(0, 2) + '/' + d.slice(2); q('exp').value = d; $('#cvExp', el).textContent = d || 'MM/YY'; });
    q('holder').addEventListener('input', () => { q('holder').value = q('holder').value.toUpperCase().replace(/[^A-Z .'-]/g, ''); $('#cvName', el).textContent = q('holder').value || 'CARD HOLDER'; });
    q('cvv').addEventListener('input', () => { q('cvv').value = q('cvv').value.replace(/\D/g, ''); });
  });
  E.form('card', async (f, d) => {
    const n = d.number.replace(/\D/g, '');
    if (!luhn(n)) throw new Error('ბარათის ნომერი არასწორია');
    if (!expOk(d.exp)) throw new Error('ვადა არასწორია ან გასულია (MM/YY)');
    if (!/^\d{3,4}$/.test(d.cvv)) throw new Error('CVV: 3–4 ციფრი');
    if (!d.holder.trim()) throw new Error('შეიყვანეთ მფლობელი');
    await E.post('/cards', { brand: brandOf(n) || 'Card', last4: n.slice(-4), holder: d.holder.toUpperCase(), exp: d.exp, kind: 'DEBIT CARD', default: false });
    E.closeSheet(); toast('ბარათი დაემატა ✓', 'ok'); E.render();
  });

  // ───────────── confetti ─────────────
  E.confetti = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.createElement('canvas'); c.className = 'confetti'; document.body.appendChild(c); const x = c.getContext('2d'); const W = (c.width = innerWidth), H = (c.height = innerHeight);
    const cols = ['#5b2bb8', '#ffc928', '#9b6bff', '#ffffff', '#ff7ac6']; const ps = Array.from({ length: 110 }, () => ({ x: W / 2, y: H * 0.38, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 13 - 3, s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cols[(Math.random() * cols.length) | 0] }));
    let t = 0; (function tick() { x.clearRect(0, 0, W, H); ps.forEach(p => { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6); x.restore(); }); if (++t < 150) requestAnimationFrame(tick); else c.remove(); })();
    E.vib && E.vib([30, 50, 30]);
  };

  // ───────────── price-drop / back-in-stock alerts (per product, stored on device) ─────────────
  const alerts = () => E.store.get('alerts', {});
  E.act('alertTog', async el => {
    const a = alerts(), id = el.dataset.id; const p = (await products()).find(x => x.id === id); if (!p) return;
    if (a[id]) { delete a[id]; toast('შეტყობინება გამოირთო'); } else { a[id] = { price: p.price, stock: p.stock, kind: el.dataset.kind }; toast(el.dataset.kind === 'stock' ? 'შეგატყობინებთ, როცა მარაგში დაბრუნდება ✓' : 'შეგატყობინებთ ფასის დაკლებისას ✓', 'ok'); if (window.Notification && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); }
    E.store.set('alerts', a); el.classList.toggle('on', !!a[id]);
  });
  // on every app start compare stored alerts with live data
  E.checkAlerts = async () => {
    const a = alerts(); const ids = Object.keys(a); if (!ids.length) return; const ps = await E.get('/products'); const fired = [];
    ids.forEach(id => { const p = ps.find(x => x.id === id); if (!p) return; const r = a[id];
      if (r.kind === 'stock' && r.stock === 0 && p.stock > 0) { fired.push([p, 'ისევ მარაგშია']); delete a[id]; }
      else if (r.kind === 'price' && p.price < r.price) { fired.push([p, `ფასი დაიკლო: ${money(r.price)} → ${money(p.price)}`]); delete a[id]; } });
    if (fired.length) { E.store.set('alerts', a); fired.forEach(([p, m], i) => setTimeout(() => { toast(`${p.title}: ${m}`, 'ok', { label: 'ნახვა', fn: () => E.go('#/product/' + p.id) }); try { if (window.Notification && Notification.permission === 'granted') new Notification(p.title, { body: m, icon: '/icons/icon-192.png' }); } catch (e) { /* ignore */ } }, 1200 + i * 800)); }
  };
  setTimeout(() => E.checkAlerts && E.checkAlerts().catch(() => {}), 2500);

  // ───────────── personalised recommendations ─────────────
  const recommend = async () => {
    const ps = await products(); const seen = E.store.get('recent', []); const wish = (E.me && E.me.wishlist) || []; const cart = ((E.me && E.me.cart) || []).map(c => c.id);
    const w = {}; [...seen.map(id => [id, 1]), ...wish.map(id => [id, 2]), ...cart.map(id => [id, 1.5])].forEach(([id, k]) => { const p = ps.find(x => x.id === id); if (p) { w['c:' + p.cat] = (w['c:' + p.cat] || 0) + k; w['s:' + p.sub] = (w['s:' + p.sub] || 0) + k * 1.5; w['b:' + p.brand] = (w['b:' + p.brand] || 0) + k * 0.8; } });
    if (!Object.keys(w).length) return [];
    const skip = new Set([...seen.slice(0, 3), ...cart]);
    return ps.filter(p => p.status !== 'draft' && p.status !== 'hidden' && p.stock > 0 && !skip.has(p.id)).map(p => ({ p, s: (w['c:' + p.cat] || 0) + (w['s:' + p.sub] || 0) + (w['b:' + p.brand] || 0) + p.rating * 0.1 + Math.min(p.sold, 2000) / 4000 })).sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.p);
  };

  E.hooks = E.hooks || [];
  E.hooks.push(async (path, view) => {
    const main = $('main', view); if (!main) return;
    if (path === '/cart') {
      $$('.cline', view).forEach(r => { const d = r.querySelector('[data-act=cartDel]'); const g = r.querySelector('.grow'); if (d && g && !g.querySelector('.later-btn')) { const b = document.createElement('button'); b.className = 'later-btn'; b.dataset.act = 'saveLater'; b.dataset.id = d.dataset.id; b.dataset.c = d.dataset.c; b.dataset.s = d.dataset.s || ''; b.textContent = 'მოგვიანებით'; g.appendChild(b); } });
      const L = later();
      if (L.length) { const ps = await products(); const sec = document.createElement('section'); sec.className = 'later'; sec.innerHTML = `<h3 class="sec-title">შენახული მოგვიანებისთვის (${L.length})</h3>` + L.map((l, i) => { const p = ps.find(x => x.id === l.id); if (!p) return ''; return `<div class="cline"><img src="${img(p.img)}" alt=""><div class="grow"><b>${esc(p.title)}</b><small class="muted">${l.size ? 'ზომა: ' + l.size + ' · ' : ''}${money(p.price)}</small><div class="row gap-s"><button class="btn soft sm" data-act="restoreLater" data-i="${i}">კალათაში</button><button class="later-btn" data-act="dropLater" data-i="${i}">წაშლა</button></div></div></div>`; }).join(''); const sum = $('.sum', main); (sum || main.lastElementChild).before(sec); }
      // promo suggestion
      if (!E.store.get('promo', null) && E.me.cart.length && !$('.promo-hint', main)) {
        const [cs, ps] = [await E.get('/coupons'), await products()]; const sub = E.me.cart.reduce((a, c) => a + ((ps.find(p => p.id === c.id) || {}).price || 0) * c.qty, 0);
        const best = cs.filter(c => c.active && sub >= (c.min || 0)).map(c => ({ c, save: c.type === 'percent' ? Math.round(sub * c.value) / 100 : c.value })).sort((a, b) => b.save - a.save)[0];
        const form = $('form[data-form=promo]', main);
        if (best && best.save > 0 && form) { const h = document.createElement('button'); h.type = 'button'; h.className = 'promo-hint'; h.dataset.act = 'applyHint'; h.dataset.code = best.c.code; h.innerHTML = `${ic('tag')}<span><b>${esc(best.c.code)}</b> — დაზოგეთ ${money(best.save)}</span><em>გამოყენება</em>`; form.before(h); }
      }
    }
    if (path === '/home' && !$('.recs', main)) {
      const rec = await recommend(); if (rec.length) { const s = document.createElement('section'); s.className = 'recs'; s.innerHTML = `<div class="sec-head"><h2>შენთვის რეკომენდებული</h2></div><div class="hscroll gap">${rec.map(r => `<div class="hitem">${E.pcard(r)}</div>`).join('')}</div>`; const rv = $('.recent', main); if (rv) rv.before(s); else main.appendChild(s); }
    }
    const m = /^\/product\/(.+)$/.exec(path);
    if (m) {
      const id = decodeURIComponent(m[1]); const p = (await products()).find(x => x.id === id); if (!p) return;
      const a = alerts(); const kind = p.stock === 0 ? 'stock' : 'price'; const host = $('.pd-price', view) || $('.pd-title', view);
      if (host && !$('.alert-btn', view)) { const b = document.createElement('button'); b.className = 'alert-btn ' + (a[id] ? 'on' : ''); b.dataset.act = 'alertTog'; b.dataset.id = id; b.dataset.kind = kind; b.innerHTML = `${ic('bell')}<span>${kind === 'stock' ? 'შემატყობინეთ მარაგში დაბრუნებისას' : 'შემატყობინეთ ფასის დაკლებისას'}</span>`; host.after(b); }
    }
    if (path.startsWith('/success/')) setTimeout(E.confetti, 250);
  });
  E.act('applyHint', el => { const i = $('form[data-form=promo] input[name=code]'); if (i) { i.value = el.dataset.code; i.form.requestSubmit(); } });

  // checkout: quick "add card" shortcut
  E.hooks.push(path => { if (path !== '/checkout') return; const cash = $('[data-act=pickPay][data-id=cash]'); if (cash && !$('.add-card-btn')) { const b = document.createElement('button'); b.className = 'opt add-card-btn'; b.dataset.act = 'newCard'; b.innerHTML = `${ic('plus')}<span><b>ახალი ბარათის დამატება</b></span>`; cash.after(b); } });


  // ───────────── review photos ─────────────
  document.addEventListener('change', async e => {
    if (!e.target.dataset || e.target.dataset.actChange !== 'rvPick') return; const box = $('#rvPh'); E._rvPh = E._rvPh || [];
    for (const f of [...e.target.files]) { if (E._rvPh.length >= 3) { toast('მაქსიმუმ 3 ფოტო', 'bad'); break; } try { const u = await E.readPhoto(f, 720); E._rvPh.push(u); } catch (err) { toast(err.message, 'bad'); } }
    e.target.value = ''; $$('.rv-ph', box).forEach(x => x.remove());
    E._rvPh.forEach((u, i) => { const d = document.createElement('div'); d.className = 'rv-ph'; d.innerHTML = `<img src="${u}" alt=""><button type="button" data-act="rvDel" data-i="${i}" aria-label="წაშლა">×</button>`; box.insertBefore(d, box.firstChild); });
    const pick = $('.photo-pick', box); if (pick) pick.hidden = E._rvPh.length >= 3;
  });
  E.act('rvDel', el => { E._rvPh.splice(Number(el.dataset.i), 1); const box = $('#rvPh'); $$('.rv-ph', box).forEach(x => x.remove()); E._rvPh.forEach((u, i) => { const d = document.createElement('div'); d.className = 'rv-ph'; d.innerHTML = `<img src="${u}" alt=""><button type="button" data-act="rvDel" data-i="${i}" aria-label="წაშლა">×</button>`; box.insertBefore(d, box.firstChild); }); $('.photo-pick', box).hidden = false; });
  // photo lightbox in reviews
  document.addEventListener('click', e => { const im = e.target.closest('.rphotos img'); if (im) E.lightbox(im.src); });

  // ───────────── live result count in the filter sheet ─────────────
  document.addEventListener('input', e => {
    const f = e.target.closest && e.target.closest('form[data-form=filter]'); if (!f || !E._pre) return; const d = Object.fromEntries(new FormData(f));
    const n = E._pre.filter(p => (!d.min || p.price >= +d.min) && (!d.max || p.price <= +d.max) && (!d.rating || p.rating >= +d.rating) && (!d.sale || p.oldPrice)).length;
    const b = $('button[type=submit]', f); if (b) b.textContent = `აჩვენე ${n} შედეგი`;
  });
  document.addEventListener('change', e => { const f = e.target.closest && e.target.closest('form[data-form=filter]'); if (f) f.dispatchEvent(new Event('input', { bubbles: true })); });
  E.hooks = E.hooks || [];
  // rating-option counts in the filter sheet
  const mo = new MutationObserver(() => { const f = $('form[data-form=filter]'); if (!f || f.dataset.cnt || !E._pre) return; f.dataset.cnt = 1;
    $$('.chip.radio', f).forEach(c => { const v = c.querySelector('input').value; if (v) { const n = E._pre.filter(p => p.rating >= +v).length; c.querySelector('i').insertAdjacentHTML('beforeend', ` <small>(${n})</small>`); } });
    f.dispatchEvent(new Event('input', { bubbles: true })); });
  mo.observe($('#app'), { childList: true, subtree: true });

  // ───────────── tracking map ─────────────
  const trackMap = (prog, big) => `<svg class="tmap ${big ? 'big' : ''}" viewBox="0 0 360 ${big ? 420 : 220}" role="img" aria-label="მიწოდების რუკა">
    <defs><linearGradient id="tg${big ? 'b' : 's'}" x1="0" x2="1"><stop offset="0" stop-color="#9b6bff"/><stop offset="1" stop-color="#5b2bb8"/></linearGradient></defs>
    <rect width="360" height="${big ? 420 : 220}" rx="22" fill="var(--p1)"/>
    <g stroke="var(--p2)" stroke-width="10" stroke-linecap="round" fill="none" opacity=".9"><path d="M-10 ${big ? 120 : 60}C90 ${big ? 150 : 90} 150 ${big ? 60 : 20} 380 ${big ? 130 : 70}"/><path d="M40 ${big ? 430 : 230}C60 ${big ? 300 : 170} 140 ${big ? 260 : 150} 200 ${big ? 150 : 90}S330 ${big ? 60 : 20} 370 ${big ? 20 : 0}"/><path d="M-10 ${big ? 330 : 180}C120 ${big ? 300 : 160} 250 ${big ? 360 : 200} 380 ${big ? 300 : 170}"/></g>
    <g fill="var(--p2)" opacity=".7"><rect x="250" y="${big ? 200 : 110}" width="60" height="38" rx="8"/><rect x="60" y="${big ? 60 : 30}" width="52" height="30" rx="8"/><rect x="130" y="${big ? 340 : 185}" width="70" height="28" rx="8"/></g>
    <path id="rt${big ? 'b' : 's'}" d="M50 ${big ? 340 : 180}C110 ${big ? 330 : 170} 140 ${big ? 230 : 120} 190 ${big ? 210 : 110}S270 ${big ? 130 : 60} 312 ${big ? 90 : 44}" fill="none" stroke="url(#tg${big ? 'b' : 's'})" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 10"/>
    <circle cx="50" cy="${big ? 340 : 180}" r="9" fill="#fff" stroke="var(--p6)" stroke-width="4"/><g transform="translate(312 ${big ? 90 : 44})"><circle r="13" fill="var(--y)"/><path d="M-5 1l5 -6 5 6v6h-10z" fill="var(--p9)"/></g>
    <g class="courier" data-prog="${prog}" data-rt="rt${big ? 'b' : 's'}"><circle class="pulse" r="16" fill="var(--p6)" opacity=".25"/><circle r="10" fill="var(--p6)" stroke="#fff" stroke-width="3"/></g></svg>`;
  const placeCourier = root => { $$('.courier', root).forEach(g => { const path = document.getElementById(g.dataset.rt); if (!path) return; const L = path.getTotalLength(); const pt = path.getPointAtLength(L * Math.min(1, Math.max(0, +g.dataset.prog))); g.setAttribute('transform', `translate(${pt.x} ${pt.y})`); }); };
  E.hooks.push(async (path, view) => {
    const m = /^\/tracking\/(.+)$/.exec(path); if (!m || $('.tmap', view)) return;
    const o = await E.get('/orders/' + decodeURIComponent(m[1])); const ev = o.events || []; const last = ev.map(x => x.done).lastIndexOf(true); const prog = o.status === 'delivered' ? 1 : o.status === 'cancelled' ? 0 : ev.length > 1 ? Math.max(0.05, last / (ev.length - 1)) : 0.1;
    E._trk = prog; const hero = $('.track-hero', view); if (!hero) return; const card = document.createElement('div'); card.className = 'card tmap-card'; card.innerHTML = trackMap(prog, false) + `<div class="row between tmap-foot"><span>${ic('truck')} ${prog >= 1 ? 'მიწოდებულია' : prog > 0.5 ? 'კურიერი ახლოსაა' : 'ამანათი მზადდება / გზაშია'}</span><b>${prog >= 1 ? '✓' : 'ETA: ' + (prog > 0.5 ? 'დღეს' : '1–2 დღე')}</b></div>`; hero.after(card); placeCourier(card);
    const btn = $('[data-act=toast][data-msg]', view); if (btn) { btn.dataset.act = 'bigMap'; btn.removeAttribute('data-msg'); }
  });
  E.act('bigMap', () => { const el = E.sheet(trackMap(E._trk || 0.3, true), { title: 'რუკა', cls: 'tall' }); placeCourier(el); });

  // branded loader: swap the plain spinner for the logo pulse
  const boot = $('.boot'); if (boot) boot.innerHTML = '<div class="brand-loader"><span></span></div>';
})();
