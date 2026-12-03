/* E-Shop mobile — core: api, state, helpers, icons, router */
(function () {
  'use strict';
  const E = (window.E = { acts: {}, routes: [], forms: {}, cache: {} });

  // ───────────── helpers ─────────────
  E.$ = (s, r = document) => r.querySelector(s);
  E.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  E.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  E.cur = '₾';
  E.money = n => E.cur + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const MON = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ'];
  E.date = (iso, withTime) => { if (!iso) return '—'; const d = new Date(iso); return `${d.getDate()} ${MON[d.getMonth()]}, ${d.getFullYear()}` + (withTime ? ` · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : ''); };
  E.ago = iso => { const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000)); if (m < 60) return m + ' წთ წინ'; if (m < 1440) return Math.round(m / 60) + ' სთ წინ'; return Math.round(m / 1440) + ' დღის წინ'; };
  E.img = n => (String(n).startsWith('data:') || String(n).startsWith('/')) ? n : '/img/' + n;
  E.store = { get(k, d) { try { const v = localStorage.getItem('es_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('es_' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

  // ───────────── theme ─────────────
  E.theme = () => E.store.get('theme', 'auto');
  E.applyTheme = () => { const t = E.theme(); const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light'; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#140c28' : '#5b2bb8'; };
  E.applyTheme(); try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', E.applyTheme); } catch { /* old browsers */ }

  // ───────────── api ─────────────
  E.token = (() => { try { return localStorage.getItem('es_token'); } catch { return null; } })();
  async function raw(method, url, body) {
    const r = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json', 'x-token': E.token || '' }, body: body ? JSON.stringify(body) : undefined });
    let data = null; try { data = await r.json(); } catch { /* empty */ }
    if (!r.ok) { const err = new Error((data && data.error) || 'შეცდომა'); err.status = r.status; throw err; }
    return data;
  }
  E.api = (method, url, body) => raw(method, url, body);
  E.get = url => raw('GET', url);
  E.post = (url, b) => raw('POST', url, b || {});
  E.patch = (url, b) => raw('PATCH', url, b || {});
  E.del = url => raw('DELETE', url);
  E.cached = async (key, url) => (E.cache[key] ||= await E.get(url));
  E.bust = (...keys) => keys.forEach(k => delete E.cache[k]);

  E.me = { user: null, cart: [], wishlist: [], compare: [] };
  E.boot = async function () {
    if (E.token) { try { E.me = await E.get('/me'); return; } catch { /* expired */ } }
    const { token } = await E.post('/session');
    E.token = token; try { localStorage.setItem('es_token', token); } catch { /* ignore */ }
    E.me = await E.get('/me');
  };
  E.saveMe = () => E.patch('/me', { cart: E.me.cart, wishlist: E.me.wishlist, compare: E.me.compare }).catch(() => {});
  E.cartCount = () => E.me.cart.reduce((a, c) => a + c.qty, 0);

  // ───────────── icons (24px stroke set) ─────────────
  const I = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    heart: '<path d="M12 20.5s-7.5-4.6-9.2-9.4C1.7 7.700 3.700 4.500 7 4.500c2 0 3.400 1.100 5 3 1.600-1.900 3-3 5-3 3.300 0 5.300 3.200 4.200 6.600C19.500 15.900 12 20.500 12 20.500z"/>',
    cart: '<path d="M3 4h2.300l2 11.200a1.500 1.500 0 0 0 1.500 1.300h8.500a1.500 1.500 0 0 0 1.500-1.100L20.500 8H6.200"/><circle cx="9.500" cy="20" r="1.300"/><circle cx="17" cy="20" r="1.300"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4 3.800-6.500 8-6.500s7.400 2.500 8 6.500"/>',
    search: '<circle cx="11" cy="11" r="6.500"/><path d="m20 20-4.200-4.200"/>',
    bell: '<path d="M6 17V11a6 6 0 1 1 12 0v6l1.500 2H4.500z"/><path d="M10 21.500h4"/>',
    back: '<path d="m14.500 5-7 7 7 7"/>', chev: '<path d="m9 5 7 7-7 7"/>', down: '<path d="m5 9 7 7 7-7"/>', up: '<path d="m5 15 7-7 7 7"/>',
    arrow: '<path d="M4 12h16M14 6l6 6-6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>', check: '<path d="m4.500 12.500 5 5 10-11"/>',
    star: '<path d="m12 3.300 2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 17l-5.400 3 1.100-6.100L3.200 9.700l6.100-.8z"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>', sort: '<path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>', scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/>',
    share: '<path d="M12 15V3.500M7.500 8 12 3.500 16.500 8"/><path d="M5 12.500V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6.500"/>',
    trash: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7M10 11v5M14 11v5"/>',
    edit: '<path d="M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16z"/>', pin: '<path d="M12 21s7-6.100 7-11.500a7 7 0 1 0-14 0C5 14.900 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>',
    truck: '<path d="M2.500 6.500h11v10h-11zM13.500 10h4l3 3v3.500h-7"/><circle cx="7" cy="17.500" r="1.800"/><circle cx="17" cy="17.500" r="1.800"/>',
    box: '<path d="m12 2.800 8 4.200v10l-8 4.200L4 17V7z"/><path d="m4 7 8 4.200L20 7M12 11.200v10"/>',
    card: '<rect x="2.500" y="5" width="19" height="14" rx="3"/><path d="M2.500 10h19M6.500 15h4"/>',
    shield: '<path d="M12 3 4.500 6v5.500c0 4.600 3.100 8.200 7.500 9.500 4.400-1.300 7.500-4.900 7.500-9.500V6z"/><path d="m9 12 2.200 2.200L15.500 10"/>',
    lock: '<rect x="4.500" y="10.500" width="15" height="10" rx="3"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7.500 8 6 8-6"/>',
    phone: '<path d="M5 4h4l1.500 4-2.200 1.400a11 11 0 0 0 5.300 5.300L15 12.500l4 1.500v4a2 2 0 0 1-2 2A14 14 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    chat: '<path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M8 10h8M8 13h5"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.600 2.600 0 1 1 3.700 2.300c-.8.500-1.200 1-1.200 1.900M12 17h.01"/>',
    gift: '<rect x="3.500" y="9" width="17" height="11" rx="2"/><path d="M12 9v11M3.500 13h17M12 9S10.500 4 8 4.500 7 9 12 9zm0 0s1.500-5 4-4.500S17 9 12 9z"/>',
    tag: '<path d="M3 12V4.500a1 1 0 0 1 1-1H11.500L21 13l-8 8z"/><circle cx="8" cy="8.500" r="1.400"/>',
    crown: '<path d="m3.500 8 4.500 4 4-7 4 7 4.500-4-1.500 10.500H5z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
    fire: '<path d="M12 21c4 0 6.500-2.700 6.500-6.200 0-2.800-1.700-4.600-3-6.300-.6 1.400-1.500 2.200-2.500 2.600.4-3-.7-5.600-3.500-7.600.2 3.200-1.500 4.800-3 6.700C5.700 12.100 5.500 13.400 5.500 14.800 5.500 18.300 8 21 12 21z"/>',
    return: '<path d="M4 9h11a5 5 0 0 1 0 10H9"/><path d="m8 5-4 4 4 4"/>', doc: '<path d="M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5M8.500 13h7M8.500 17h5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', store: '<path d="M4 9.500 5.500 4h13L20 9.500M4 9.500a2.700 2.700 0 0 0 5.300 0 2.700 2.700 0 0 0 5.400 0 2.700 2.700 0 0 0 5.300 0M5 12v8h14v-8M10 20v-5h4v5"/>',
    trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>', megaphone: '<path d="M4 10v4a1 1 0 0 0 1 1h2l8 4V5L7 9H5a1 1 0 0 0-1 1zM18.500 9.500a4 4 0 0 1 0 5"/>',
    bolt: '<path d="M13 3 5 13.500h6L10 21l8-10.500h-6z"/>', building: '<rect x="5" y="3.500" width="14" height="17" rx="2"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M10 20.500v-4h4v4"/>',
    image: '<rect x="3.500" y="4.500" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.700"/><path d="m4 17 5-4.500 4 3.500 3-2.500 4 3.500"/>', key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l3 3"/>',
    db: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.700 3.100 3 7 3s7-1.300 7-3V6M5 12c0 1.700 3.100 3 7 3s7-1.300 7-3"/>', upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>', download: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.200"/>', leaf: '<path d="M5 19c0-8 4-13 14-14 0 9-5 14-13 14zM5 19c2-4 5-7 9-9"/>', bank: '<path d="M3 9.500 12 4l9 5.500M5 10v8M9.500 10v8M14.500 10v8M19 10v8M3 20h18"/>',
    eye: '<path d="M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', eyeoff: '<path d="M3 3l18 18M10.500 6.200A9.800 9.800 0 0 1 12 6c6.500 0 10 6 10 6a17 17 0 0 1-3 3.700M6.500 7.500C3.800 9.300 2 12 2 12s3.500 6 10 6c1.500 0 2.800-.3 4-.8"/>',
    office: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V4.500h6V7M4 13h16"/>', copy: '<rect x="8.500" y="8.500" width="12" height="12" rx="2.500"/><path d="M15.500 8.500V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.500a2 2 0 0 0 2 2h2.500"/>',
    compare: '<path d="M8 4v16M16 4v16M4 8l4-4 4 4M12 16l4 4 4-4"/>', logout: '<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9"/>', camera: '<path d="M4 8h3l1.500-2.500h7L17 8h3v11H4z"/><circle cx="12" cy="13.500" r="3.500"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.500M12 18.500V21M4.200 7.500l2.100 1.200M17.700 15.300l2.100 1.200M4.200 16.500l2.100-1.200M17.700 8.700l2.100-1.200"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500h.01"/>', send: '<path d="m4 12 16-8-5 16-3.500-6.500z"/>', percent: '<path d="m19 5-14 14"/><circle cx="7" cy="7" r="2.200"/><circle cx="17" cy="17" r="2.200"/>',
    ai: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2"/><circle cx="12" cy="12" r="3"/>', pause: '<path d="M8 5v14M16 5v14"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', dots: '<circle cx="5" cy="12" r="1.400" fill="currentColor"/><circle cx="12" cy="12" r="1.400" fill="currentColor"/><circle cx="19" cy="12" r="1.400" fill="currentColor"/>',
  };
  E.ic = (n, cls = '', size) => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" ${size ? `style="width:${size}px;height:${size}px"` : ''} aria-hidden="true">${I[n] || I.info}</svg>`;
  E.icFill = (n, cls = '') => E.ic(n, cls + ' fill');

  // ───────────── ui primitives ─────────────
  E.toast = (msg, tone = '', opt) => {
    const host = E.$('#toasts'); if (!host) return;
    const t = document.createElement('div'); t.className = 'toast ' + tone; t.textContent = msg;
    if (opt && opt.fn) { const b = document.createElement('button'); b.className = 'toast-act'; b.textContent = opt.label || 'დაბრუნება'; b.onclick = () => { t.remove(); opt.fn(); }; t.appendChild(b); t.classList.add('has-act'); }
    host.appendChild(t); if (E.vib) E.vib(tone === 'bad' ? [20, 40, 20] : 6);
    requestAnimationFrame(() => t.classList.add('in')); setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, opt && opt.fn ? 4500 : 2400);
  };
  E.sheet = (html, opts = {}) => {
    E.closeSheet();
    const el = document.createElement('div'); el.className = 'sheet-wrap'; el.id = 'sheet';
    el.innerHTML = `<div class="sheet-bg" data-act="closeSheet"></div><div class="sheet ${opts.cls || ''}" role="dialog" aria-modal="true"><div class="sheet-grab"></div>${opts.title ? `<div class="sheet-head"><h3>${opts.title}</h3><button class="icon-btn sm" data-act="closeSheet" aria-label="დახურვა">${E.ic('x')}</button></div>` : ''}<div class="sheet-body">${html}</div></div>`;
    E.$('#app').appendChild(el); requestAnimationFrame(() => el.classList.add('open')); document.body.classList.add('noscroll');
    return el;
  };
  E.closeSheet = () => { const s = E.$('#sheet'); if (s) { s.classList.remove('open'); setTimeout(() => s.remove(), 220); } document.body.classList.remove('noscroll'); };
  E.confirm = (title, text, yes = 'დიახ') => new Promise(res => {
    const el = E.sheet(`<p class="muted" style="margin:0 0 16px">${text}</p><div class="row gap"><button class="btn ghost grow" data-x="no">გაუქმება</button><button class="btn primary grow" data-x="yes">${yes}</button></div>`, { title });
    el.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (b) { E.closeSheet(); res(b.dataset.x === 'yes'); } });
    el.querySelector('.sheet-bg').addEventListener('click', () => res(false));
  });
  // photo picker: reads a file, downsizes to <=maxPx JPEG data URL
  E.readPhoto = (file, maxPx = 640) => new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) return rej(new Error('აირჩიეთ სურათი'));
    const fr = new FileReader(); fr.onerror = () => rej(new Error('ფაილი ვერ წაიკითხა'));
    fr.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('სურათი დაზიანებულია')); im.onload = () => { const k = Math.min(1, maxPx / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.82)); }; im.src = fr.result; };
    fr.readAsDataURL(file);
  });
  E.stars = (r, n = 5) => `<span class="stars" aria-label="${r} / 5">${[...Array(n)].map((_, i) => `<i class="${i < Math.round(r) ? 'on' : ''}">★</i>`).join('')}</span>`;
  E.badge = (txt, tone = 'info') => `<span class="badge ${tone}">${E.esc(txt)}</span>`;
  E.logo = () => `<span class="logo"><span class="logo-mark"><svg viewBox="0 0 24 24"><path d="M6 8.500h12l-1 11H7z" fill="#5b2bb8"/><path d="M9 8.500V7a3 3 0 0 1 6 0v1.500" stroke="#5b2bb8" stroke-width="1.800" fill="none" stroke-linecap="round"/></svg></span><b>E-Shop</b></span>`;

  // product price block
  E.price = p => `<span class="price"><b>${E.money(p.price)}</b>${p.oldPrice ? `<del>${E.money(p.oldPrice)}</del>` : ''}</span>`;
  E.inWish = id => E.me.wishlist.includes(id);

  // ───────────── actions ─────────────
  E.act = (name, fn) => (E.acts[name] = fn);
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const fn = E.acts[el.dataset.act]; if (!fn) return;
    if (el.tagName === 'A') e.preventDefault();
    e.stopPropagation(); Promise.resolve(fn(el, e)).catch(err => { console.error(err); E.toast(err.message || 'შეცდომა', 'bad'); });
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
    const fn = E.forms[f.dataset.form]; if (!fn) return;
    const btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
    Promise.resolve(fn(f, Object.fromEntries(new FormData(f)))).catch(err => { E.toast(err.message || 'შეცდომა', 'bad'); }).finally(() => { if (btn) btn.disabled = false; });
  });
  E.form = (name, fn) => (E.forms[name] = fn);
  E.act('closeSheet', () => E.closeSheet());
  E.act('go', el => E.go(el.dataset.to));
  E.act('back', () => E.back(E.$('[data-act=back]')?.dataset.fb));
  E.act('toast', el => E.toast(el.dataset.msg));
  E.act('copy', async el => { try { await navigator.clipboard.writeText(el.dataset.v); } catch { /* ignore */ } E.toast('დაკოპირდა: ' + el.dataset.v); });

  // ───────────── router ─────────────
  E.route = (pattern, handler, meta = {}) => {
    const keys = []; const re = new RegExp('^' + pattern.replace(/:[a-zA-Z]+/g, m => { keys.push(m.slice(1)); return '([^/]+)'; }) + '/?$');
    E.routes.push({ re, keys, handler, meta });
  };
  E.parse = () => {
    const h = location.hash.replace(/^#/, '') || '/welcome'; const [path, qs] = h.split('?');
    return { path, q: Object.fromEntries(new URLSearchParams(qs || '')) };
  };
  E.go = to => { if (to.startsWith('#')) { if (location.hash === to) E.render(); else location.hash = to; } else location.hash = '#' + to; };
  let navDepth = 0; E.back = fb => { if (navDepth > 0 && history.length > 1) history.back(); else E.go(fb || '#/home'); };
  window.addEventListener('hashchange', () => { navDepth++; E.render(); });

  E.mode = () => E.store.get('mode', 'customer');
  E.setMode = m => E.store.set('mode', m);
  let renderToken = 0;
  E.render = async function () {
    const { path, q } = E.parse(); const tok = ++renderToken; const view = E.$('#view');
    for (const r of E.routes) {
      const m = r.re.exec(path); if (!m) continue;
      const params = {}; r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
      view.classList.add('loading'); const skT = setTimeout(() => { if (tok === renderToken && view.classList.contains('loading')) view.innerHTML = E.skeleton(); }, 160);
      let out;
      try { out = await r.handler({ params, q, path }); } catch (err) { console.error(err); out = { html: `<div class="empty"><h3>ვერ ჩაიტვირთა</h3><p class="muted">${E.esc(err.message)}</p><button class="btn primary" data-act="go" data-to="#/home">მთავარზე</button></div>` }; }
      clearTimeout(skT); if (tok !== renderToken) return;
      if (typeof out === 'string') out = { html: out };
      view.innerHTML = out.html; view.classList.remove('loading');
      view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
      window.scrollTo(0, 0); E.renderNav(out.nav === undefined ? r.meta.nav : out.nav, out.mode || r.meta.mode);
      if (out.after) out.after(view);
      (E.hooks || []).forEach(h => { try { h(path, view, params); } catch (e) { console.error(e); } });
      return;
    }
    view.innerHTML = '<div class="empty"><h3>გვერდი ვერ მოიძებნა</h3><button class="btn primary" data-act="go" data-to="#/home">მთავარზე</button></div>'; E.renderNav(null);
  };

  E.skeleton = () => '<div class="skel"><div class="sk h1"></div><div class="sk bn"></div><div class="g"><div class="sk row2"></div><div class="sk row2"></div></div><div class="sk t"></div><div class="sk t" style="width:55%"></div></div>';

  // ───────────── gestures: edge-swipe back, pull-to-refresh, gallery swipe ─────────────
  (function () {
    let sx = 0, sy = 0, t0 = 0, atTop = false, onScroller = false;
    document.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; t0 = Date.now(); atTop = window.scrollY <= 0; onScroller = !!e.target.closest('.hscroll,.chips.scroll,.filterbar,.sheet,.thumbs'); }, { passive: true });
    document.addEventListener('touchend', e => {
      const t = e.changedTouches[0]; const dx = t.clientX - sx, dy = t.clientY - sy; if (Date.now() - t0 > 700) return;
      if (sx < 26 && dx > 80 && Math.abs(dy) < 50 && !E.$('#sheet')) { const p = E.parse().path; if (!/^\/(home|welcome|login)$/.test(p)) E.back(); return; }
      const hero = e.target.closest('.pd-hero');
      if (hero && Math.abs(dx) > 50 && Math.abs(dy) < 40) { const th = E.$$('.thumbs button'); const i = th.findIndex(b => b.classList.contains('on')); const n = th[(i + (dx < 0 ? 1 : -1) + th.length) % th.length]; if (n) n.click(); return; }
      if (atTop && !onScroller && dy > 110 && Math.abs(dx) < 60 && !E.$('#sheet')) { let el = E.$('.ptr'); if (!el) { el = document.createElement('div'); el.className = 'ptr'; el.textContent = '↻ ახლდება...'; E.$('#app').appendChild(el); } el.classList.add('on'); E.cache = {}; E.render().finally(() => setTimeout(() => el.classList.remove('on'), 400)); }
    }, { passive: true });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') E.closeSheet(); });
  })();

  // ───────────── inline validation (Georgian messages) ─────────────
  document.addEventListener('invalid', e => {
    const i = e.target; e.preventDefault(); const v = i.validity; const box = i.closest('.field'); if (!box) return;
    const msg = v.valueMissing ? 'შეავსეთ ეს ველი' : v.typeMismatch ? (i.type === 'email' ? 'შეიყვანეთ სწორი ელ. ფოსტა' : 'არასწორი ფორმატი') : v.tooShort ? `მინიმუმ ${i.minLength} სიმბოლო` : v.rangeUnderflow || v.rangeOverflow ? 'მნიშვნელობა დიაპაზონს სცდება' : 'არასწორი მნიშვნელობა';
    let er = box.querySelector('.field-err'); if (!er) { er = document.createElement('small'); er.className = 'field-err'; box.appendChild(er); } er.textContent = msg; (i.closest('.field-in') || i).classList.add('bad');
    if (!document.querySelector('.field-err.focused')) { er.classList.add('focused'); i.focus({ preventScroll: false }); setTimeout(() => er.classList.remove('focused'), 50); }
  }, true);
  document.addEventListener('input', e => { const box = e.target.closest && e.target.closest('.field'); if (box) { const er = box.querySelector('.field-err'); if (er) er.remove(); const fi = box.querySelector('.field-in'); if (fi) fi.classList.remove('bad'); } });

  // bottom nav (per mode)
  E.renderNav = async function (active, mode) {
    const host = E.$('#nav'); if (active === null || active === undefined) { host.innerHTML = ''; host.classList.add('hide'); document.body.classList.remove('has-nav'); return; }
    const m = mode || E.mode(); const cfg = (E.config.nav[m] || E.config.nav.customer);
    host.classList.remove('hide'); document.body.classList.add('has-nav');
    host.innerHTML = `<div class="nav-bar ${m}">` + cfg.map(t => {
      const cnt = t.id === 'cart' ? E.cartCount() : 0;
      return `<button class="nav-item ${t.id === active ? 'active' : ''}" data-act="${t.to === 'menu' ? 'openMenu' : 'go'}" data-to="${t.to}" aria-label="${t.label}"><span class="nav-ico">${E.ic(t.ic)}${cnt ? `<em class="nav-count">${cnt}</em>` : ''}</span><span>${t.label}</span></button>`;
    }).join('') + '</div>';
  };
  E.refreshNav = () => { const a = E.$('.nav-item.active'); if (a && E.$('#nav .nav-bar')) { const id = [...E.$$('.nav-item')].indexOf(a); const cfg = E.config.nav[E.mode()]; E.renderNav(cfg[id] ? cfg[id].id : null); } };
})();
