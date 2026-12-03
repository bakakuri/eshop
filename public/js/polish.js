/* E-Shop mobile — premium interactions, recently viewed, filter chips, share, scanner, install prompt */
(function () {
  'use strict';
  const { $, $$, esc, ic, img, money } = E;
  E.hooks = E.hooks || [];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ───────────── haptics ─────────────
  E.vib = p => { try { if (!reduce && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* ignore */ } };
  document.addEventListener('click', e => { const t = e.target.closest('.btn,.nav-item,.add,.heart,.chip,.fpill,.switch,.stepper button'); if (t) E.vib(6); }, true);

  // ───────────── sheet: drag the handle / header down to close ─────────────
  (function () {
    let sh = null, y0 = 0, dy = 0, t0 = 0;
    document.addEventListener('touchstart', e => {
      const g = e.target.closest('.sheet-grab,.sheet-head'); if (!g) return;
      sh = g.closest('.sheet'); y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); sh.style.transition = 'none';
    }, { passive: true });
    document.addEventListener('touchmove', e => { if (!sh) return; dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
    document.addEventListener('touchend', () => {
      if (!sh) return; const s = sh; sh = null; s.style.transition = '';
      if (dy > 90 || (dy > 40 && Date.now() - t0 < 220)) { s.style.transform = 'translateY(100%)'; E.closeSheet(); } else s.style.transform = '';
    }, { passive: true });
  })();

  // ───────────── swipe left to delete (cart lines, wishlist rows) ─────────────
  (function () {
    let el = null, x0 = 0, y0 = 0, dx = 0, lock = '';
    const sel = '.cline,.wrow';
    document.addEventListener('touchstart', e => {
      el = e.target.closest(sel); if (!el || e.target.closest('button,input')) { el = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; lock = '';
    }, { passive: true });
    document.addEventListener('touchmove', e => {
      if (!el) return; const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (!lock) lock = Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) ? 'x' : Math.abs(my) > 10 ? 'y' : '';
      if (lock !== 'x') return; dx = Math.min(0, mx); el.style.transition = 'none'; el.style.transform = `translateX(${dx}px)`; el.classList.toggle('swipe-del', dx < -70);
    }, { passive: true });
    document.addEventListener('touchend', () => {
      if (!el) return; const r = el; el = null; r.style.transition = ''; r.classList.remove('swipe-del');
      if (lock === 'x' && dx < -110) {
        r.style.transform = 'translateX(-110%)'; r.style.opacity = '0'; E.vib(12);
        const b = r.querySelector('[data-act=cartDel],[data-act=wish]'); setTimeout(() => b && b.click(), 180);
      } else r.style.transform = '';
    }, { passive: true });
  })();

  // ───────────── product image lightbox: pinch, pan, double-tap ─────────────
  E.lightbox = src => {
    const o = document.createElement('div'); o.className = 'lb'; o.innerHTML = `<button class="lb-x icon-btn" aria-label="დახურვა">${ic('x')}</button><img src="${src}" alt="" draggable="false"><small>ორჯერ დააჭირეთ გასადიდებლად</small>`;
    $('#app').appendChild(o); requestAnimationFrame(() => o.classList.add('in'));
    const im = $('img', o); let s = 1, tx = 0, ty = 0, d0 = 0, s0 = 1, lx = 0, ly = 0, last = 0, drag = false;
    const apply = () => { im.style.transform = `translate(${tx}px,${ty}px) scale(${s})`; };
    const close = () => { o.classList.remove('in'); setTimeout(() => o.remove(), 200); };
    $('.lb-x', o).onclick = close;
    const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    o.addEventListener('touchstart', e => {
      if (e.touches.length === 2) { d0 = dist(e.touches); s0 = s; } else { lx = e.touches[0].clientX; ly = e.touches[0].clientY; drag = true; const n = Date.now(); if (n - last < 280 && e.target === im) { s = s > 1 ? 1 : 2.6; if (s === 1) { tx = ty = 0; } im.style.transition = 'transform .2s'; apply(); setTimeout(() => (im.style.transition = ''), 220); } last = n; }
    }, { passive: true });
    o.addEventListener('touchmove', e => {
      if (e.touches.length === 2) { s = Math.min(5, Math.max(1, s0 * dist(e.touches) / d0)); apply(); return; }
      if (!drag) return; const x = e.touches[0].clientX, y = e.touches[0].clientY; tx += x - lx; ty += y - ly; lx = x; ly = y;
      if (s === 1) tx = 0; apply();
    }, { passive: true });
    o.addEventListener('touchend', e => { if (e.touches.length) return; drag = false; if (s <= 1.02) { if (ty > 120) return close(); tx = ty = 0; s = 1; im.style.transition = 'transform .2s'; apply(); setTimeout(() => (im.style.transition = ''), 220); } });
    o.addEventListener('click', e => { if (e.target === o) close(); });
    const esc2 = e => { if (e.key === 'Escape') { close(); removeEventListener('keydown', esc2); } }; addEventListener('keydown', esc2);
  };
  document.addEventListener('click', e => { const h = e.target.closest('.pd-hero > img'); if (h) E.lightbox(h.currentSrc || h.src); });

  // ───────────── recently viewed ─────────────
  const recent = () => E.store.get('recent', []);
  const products = () => E.cached('products', '/products');
  const recentSection = async (host, title) => {
    const ids = recent(); if (!ids.length) return; const ps = await products(); const list = ids.map(i => ps.find(p => p.id === i)).filter(Boolean).slice(0, 8); if (!list.length) return;
    const s = document.createElement('section'); s.className = 'recent';
    s.innerHTML = `<div class="sec-head"><h2>${title}</h2><button class="link" data-act="clearRecent">გასუფთავება</button></div><div class="hscroll">${list.map(p => `<a class="rcard" href="#/product/${p.id}"><img src="${img(p.img)}" alt="" loading="lazy"><b>${esc(p.title)}</b><span>${money(p.price)}</span></a>`).join('')}</div>`;
    host.appendChild(s);
  };
  E.act('clearRecent', () => { E.store.set('recent', []); $$('.recent').forEach(x => x.remove()); E.toast('ისტორია გასუფთავდა'); });

  // ───────────── share ─────────────
  E.act('share', async el => {
    const data = { title: el.dataset.t || document.title, text: el.dataset.t || '', url: location.href };
    if (navigator.share) { try { await navigator.share(data); } catch (e) { /* cancelled */ } return; }
    try { await navigator.clipboard.writeText(location.href); E.toast('ბმული დაკოპირდა ✓', 'ok'); } catch (e) { E.toast(location.href); }
  });

  // ───────────── barcode / SKU scanner ─────────────
  const findByCode = async code => { const c = String(code).trim().toLowerCase(); if (!c) return null; return (await products()).find(p => (p.sku || '').toLowerCase() === c || p.id.toLowerCase() === c || (p.barcode || '') === c); };
  E.act('scan', () => {
    const can = 'BarcodeDetector' in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    const el = E.sheet(`<div class="scan">${can ? '<div class="scan-view"><video playsinline muted></video><i class="scan-line"></i></div><p class="muted">მიმართეთ კამერა შტრიხკოდს ან QR-ს</p>' : '<p class="muted">ამ ბრაუზერში კამერით სკანირება მიუწვდომელია. შეიყვანეთ კოდი ხელით.</p>'}
      <form data-form="scanCode" class="row gap"><div class="field-in grow"><input name="code" placeholder="SKU, მაგ. ES-HP-01" autocapitalize="characters" required></div><button class="btn primary" type="submit">ძებნა</button></form></div>`, { title: 'კოდის სკანერი' });
    if (!can) return; let stream, stop = false;
    const close = () => { stop = true; if (stream) stream.getTracks().forEach(t => t.stop()); };
    new MutationObserver((m, ob) => { if (!document.body.contains(el)) { close(); ob.disconnect(); } }).observe($('#app'), { childList: true });
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(async st => {
      stream = st; const v = $('video', el); v.srcObject = st; await v.play(); const det = new BarcodeDetector();
      const tick = async () => { if (stop) return; try { const r = await det.detect(v); if (r[0]) { const p = await findByCode(r[0].rawValue); if (p) { close(); E.closeSheet(); E.vib(30); return E.go('#/product/' + p.id); } E.toast('ასეთი პროდუქტი ვერ მოიძებნა: ' + r[0].rawValue, 'bad'); await new Promise(r2 => setTimeout(r2, 1500)); } } catch (e) { /* frame */ } requestAnimationFrame(tick); };
      tick();
    }).catch(() => { $('.scan-view', el).outerHTML = '<p class="muted">კამერაზე წვდომა უარყოფილია. შეიყვანეთ კოდი ხელით.</p>'; });
  });
  E.form('scanCode', async (f, d) => { const p = await findByCode(d.code); if (!p) throw new Error('პროდუქტი ამ კოდით ვერ მოიძებნა'); E.closeSheet(); E.go('#/product/' + p.id); });

  // ───────────── PWA install prompt ─────────────
  let deferred = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  E.act('install', async () => { if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; $$('.install').forEach(x => x.remove()); } else E.sheet('<p>Safari-ში დააჭირეთ <b>გაზიარებას</b> და აირჩიეთ <b>„მთავარ ეკრანზე დამატება“</b>.</p>', { title: 'აპის დაყენება' }); });
  E.act('hideInstall', () => { E.store.set('noInstall', Date.now()); $$('.install').forEach(x => x.remove()); });

  // ───────────── per-route enhancements ─────────────
  E.hooks.push(async (path, view) => {
    $$('img', view).forEach((im, i) => { if (i > 1 && !im.hasAttribute('loading')) im.loading = 'lazy'; im.decoding = 'async'; if (!im.hasAttribute('alt')) im.alt = ''; });
    $$('button', view).forEach(b => { if (!b.textContent.trim() && !b.getAttribute('aria-label') && !b.title) b.setAttribute('aria-label', (b.querySelector('svg') && b.dataset.act) || 'ღილაკი'); });
    $$('a', view).forEach(a => { if (!a.textContent.trim() && !a.getAttribute('aria-label') && a.querySelector('img')) { a.setAttribute('aria-hidden', 'true'); a.tabIndex = -1; } });
    $$('input:not([type=hidden]):not([type=checkbox]):not([type=radio])', view).forEach(i => { if (!i.getAttribute('aria-label') && !i.closest('label') && i.placeholder) i.setAttribute('aria-label', i.placeholder); });
    const main = $('main', view); if (!main) return;
    if (path === '/home') {
      await recentSection(main, 'ბოლოს ნანახი');
      if (!standalone() && (deferred || isIOS) && Date.now() - E.store.get('noInstall', 0) > 7 * 864e5 && !$('.install')) {
        const b = document.createElement('div'); b.className = 'install';
        b.innerHTML = `<img src="/icons/icon-192.png" alt=""><div class="grow"><b>დააყენეთ E-Shop</b><small>სწრაფი წვდომა და ოფლაინ რეჟიმი</small></div><button class="btn sm cta" data-act="install">დაყენება</button><button class="icon-btn sm" data-act="hideInstall" aria-label="დახურვა">${ic('x')}</button>`;
        main.insertBefore(b, main.children[1] || null);
      }
    }
    const m = /^\/product\/(.+)$/.exec(path);
    if (m) {
      const id = decodeURIComponent(m[1]); E.store.set('recent', [id, ...recent().filter(x => x !== id)].slice(0, 12));
      const t = (($('h1', view) || $('h2', view) || {}).textContent || '').trim(); $$('[data-act=share]', view).forEach(x => (x.dataset.t = t));
    }
    if (path === '/search') {
      const mic = $('.mic', view); if (mic && !$('.scan-btn', view)) { const b = document.createElement('button'); b.type = 'button'; b.className = 'mic scan-btn'; b.dataset.act = 'scan'; b.setAttribute('aria-label', 'სკანერი'); b.innerHTML = ic('scan'); mic.before(b); }
      const idle = $('#idle', view); if (idle) { const holder = document.createElement('div'); idle.insertBefore(holder, idle.querySelector('.search-art')); recentSection(holder, 'ბოლოს ნანახი'); }
    }
    if (/^\/screen\/(\d+)$/.test(path) && !['38', '39', '80'].includes(path.split('/').pop()) && $$('.lrow', view).length && !$('.adm-tools', view)) {
      const b = document.createElement('div'); b.className = 'adm-tools'; b.innerHTML = `<span></span><button class="chip" data-act="csvDom">${ic('db')} CSV</button>`; const first = $('.card.block, .block', view); if (first) first.before(b);
    }
    if (path === '/results' && E._res) {
      const q = E._res.q; const chips = [];
      const url = k => { const m2 = { ...q }; delete m2[k]; return '#/results?' + Object.entries(m2).map(([a, b]) => `${a}=${encodeURIComponent(b)}`).join('&'); };
      if (q.min) chips.push(['min', `მინ. ${money(q.min)}`]); if (q.max) chips.push(['max', `მაქს. ${money(q.max)}`]); if (q.rating) chips.push(['rating', `★ ${q.rating}+`]); if (q.sale) chips.push(['sale', 'ფასდაკლებული']);
      const fb = $('.filterbar', view);
      if (chips.length && fb) { const r = document.createElement('div'); r.className = 'chips scroll active-chips'; r.innerHTML = chips.map(([k, t]) => `<button class="chip on" data-act="go" data-to="${url(k)}">${t} ${ic('x')}</button>`).join('') + `<button class="chip" data-act="go" data-to="${['min', 'max', 'rating', 'sale'].reduce((u, k) => { const m2 = { ...q }; ['min', 'max', 'rating', 'sale'].forEach(z => delete m2[z]); return '#/results?' + Object.entries(m2).map(([a, b]) => `${a}=${encodeURIComponent(b)}`).join('&'); }, '')}">გასუფთავება</button>`; fb.after(r); }
    }
  });

  E.act('csvDom', () => {
    const rows = [['Title', 'Details', 'Value']]; $$('#view .lrow').forEach(r => { const t = (r.querySelector('.grow b') || r.querySelector('b') || {}).textContent || '', d = (r.querySelector('small') || {}).textContent || '', v = (r.querySelector('.rr') || {}).textContent || ''; rows.push([t.trim(), d.trim(), v.trim()]); });
    const q = v => { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'export.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); E.toast(`CSV: ${rows.length - 1} ჩანაწერი ✓`, 'ok');
  });

  // ───────────── add-to-cart flight animation (button → cart icon) ─────────────
  E.act_flyOnAdd = true;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act=add],[data-act=pdAdd]'); if (!b || reduce) return;
    const nav = $('.nav-item [class~=nav-ico]') && [...$$('.nav-item')].find(n => /cart/.test(n.getAttribute('data-to') || '')); if (!nav) return;
    const a = b.getBoundingClientRect(), c = nav.getBoundingClientRect(); const dot = document.createElement('i'); dot.className = 'fly';
    dot.style.cssText = `left:${a.left + a.width / 2}px;top:${a.top + a.height / 2}px`; document.body.appendChild(dot);
    requestAnimationFrame(() => { dot.style.transform = `translate(${c.left + c.width / 2 - a.left - a.width / 2}px,${c.top + c.height / 2 - a.top - a.height / 2}px) scale(.3)`; dot.style.opacity = '.2'; });
    setTimeout(() => { dot.remove(); const ic2 = nav.querySelector('.nav-ico'); if (ic2) { ic2.classList.remove('bump'); void ic2.offsetWidth; ic2.classList.add('bump'); } }, 620);
  }, true);

  // ───────────── heart pop ─────────────
  document.addEventListener('click', e => { const h = e.target.closest('.heart'); if (h) { h.classList.remove('beat'); void h.offsetWidth; h.classList.add('beat'); } }, true);
})();
