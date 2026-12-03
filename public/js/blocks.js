/* E-Shop mobile — block-driven screens for admin (37–78), seller (79–90), B2B (91–96) */
(function () {
  'use strict';
  const { ic, esc, money, img, route: R, act, form: onForm, go, toast } = E;
  const { top, title, empty, field, toggle } = E.customer;
  const BAD = /უარყოფ|დაბლოკ|ვადაგას|გაუქმ|შეცდომა|კრიტიკ/;
  const toneFor = (state, states) => BAD.test(state) ? 'bad' : (states.indexOf(state) === 0 ? 'warn' : states.indexOf(state) === states.length - 1 ? 'ok' : 'info');
  const BTONE = { ok: 'ok', warn: 'warn', bad: 'bad', info: 'info', mute: 'mute' };
  let SC = null; const tabState = {};

  // header for non-customer modes
  const MODE_TAG = { admin: 'ADMIN', seller: 'SELLER', b2b: 'BUYER · B2B', customer: '' };
  E.modeBar = (mode, back) => `<header class="topbar adm">${back ? `<button class="icon-btn" data-act="back" data-fb="#/screen/${mode === 'admin' ? 37 : mode === 'seller' ? 79 : 91}" aria-label="უკან">${ic('back')}</button>` : `<button class="icon-btn" data-act="openMenu" aria-label="მენიუ">${ic('menu')}</button>`}<span class="logo-wrap">${E.logo()}<em class="mode-pill">${MODE_TAG[mode]}</em></span><div class="row gap-s"><button class="icon-btn has-dot" data-act="toast" data-msg="ახალი შეტყობინება არ არის">${ic('bell')}</button><button class="avatar sm" data-act="openMenu" aria-label="პროფილი">${esc(mode === 'seller' ? 'ს' : mode === 'b2b' ? 'ა' : 'ა')}</button></div></header>`;

  // ─────────────── menu sheet ───────────────
  act('openMenu', () => {
    const mode = E.mode(); const cfg = E.config; const idx = Object.fromEntries(cfg.screens.map(s => [s.id, s]));
    const groups = cfg.nav.menus[mode] || [];
    const wsel = [['customer', 'მომხმარებელი', 'home', '#/home'], ['admin', 'ადმინი', 'store', '#/screen/37'], ['seller', 'სელერი', 'box', '#/screen/79'], ['b2b', 'B2B', 'building', '#/screen/91']];
    E.sheet(`<div class="ws sm">${wsel.map(([m, l, i, to]) => `<button class="${m === mode ? 'on' : ''}" data-act="setWs2" data-m="${m}" data-to="${to}"><span>${ic(i)}</span><b>${l}</b></button>`).join('')}</div>
      ${groups.map(([g, ids]) => `<h4 class="menu-g">${g}</h4><div class="menu-list">${ids.map(id => idx[id] ? `<a href="#/screen/${id}" data-act="menuGo" data-to="#/screen/${id}"><i>${id}</i><span>${idx[id].title}</span>${ic('chev')}</a>` : '').join('')}</div>`).join('')}`, { title: 'მენიუ', cls: 'tall' });
  });
  act('setWs2', el => { E.setMode(el.dataset.m); E.closeSheet(); go(el.dataset.to); });
  act('menuGo', el => { E.closeSheet(); go(el.dataset.to); });

  // ─────────────── screen route ───────────────
  R('/screen/:id', async ({ params }) => {
    let sc = await E.get('/screens/' + params.id); SC = sc; E.setMode(sc.mode);
    const navIds = (E.config.nav[sc.mode] || []).map(t => t.id); const active = navIds.includes(sc.id) ? sc.id : 'menu';
    const head = `${E.modeBar(sc.mode, active === 'menu' && !['37', '79', '91'].includes(sc.id) ? true : false)}<div class="titleblock"><small>${esc(sc.kicker)}</small><h1>${esc(sc.title)}</h1>${sc.sub ? `<p>${esc(sc.sub)}</p>` : ''}</div>`;
    const custom = E.customScreens[sc.id];
    if (custom) return { nav: active, mode: sc.mode, html: `<main class="page adm-page">${head}${await custom(sc)}</main>` };
    let bar = ''; if (E.live && E.live[sc.id]) { const r = await E.live[sc.id](sc.blocks); sc = { ...sc, blocks: r.blocks }; bar = r.bar; }
    const stats = !E.live[sc.id] && sc.id === '37' ? await Promise.all([E.get('/stats'), E.cached('products', '/products')]) : null;
    const body = (await Promise.all(sc.blocks.map((b, i) => renderBlock(b, i, sc, stats)))).join('');
    const hasCta = sc.blocks.some(b => b.t === 'cta');
    return { nav: active, mode: sc.mode, html: `<main class="page adm-page ${hasCta ? 'has-cta' : ''}">${head}${bar}${body}</main>`, after() { applyTabs(sc.id); } };
  });
  E.customScreens = {};

  // ─────────────── renderers ───────────────
  const tone = t => BTONE[t] || 'info';
  const rowLeft = r => r.img ? `<span class="rimg"><img src="${img(r.img)}" alt=""></span>` : r.av ? `<span class="av">${esc(r.av)}</span>` : r.ic ? `<span class="nico">${ic(r.ic)}</span>` : '';
  function rowHtml(r, bi, ri, b) {
    const key = r.id ?? ri; const states = r.states || b.states;
    const badge = r.b ? `<button class="badge ${tone(r.b[1])} ${states ? 'tap' : ''}" ${states ? `data-act="cycle" data-bi="${bi}" data-ri="${key}"` : 'tabindex="-1"'}>${esc(r.b[0])}</button>` : '';
    const right = r.toggle ? toggle('', r.on, `data-act="rowSw" data-bi="${bi}" data-ri="${key}"`) : '';
    return `<div class="lrow ${b.addable || r.go ? 'tappable' : ''}" data-tag="${esc(r.tag || '')}" data-bi="${bi}" data-ri="${key}" ${b.addable && !states ? `data-act="rowMenu" data-bi="${bi}" data-ri="${key}"` : r.go ? 'data-act="toast" data-msg="მალე დაემატება"' : ''}>${rowLeft(r)}<div class="grow"><b class="${r.strong ? 'strong' : ''}">${esc(r.title)}</b>${r.sub ? `<small class="muted">${esc(r.sub)}</small>` : ''}</div><div class="rr">${r.r ? `<b>${esc(r.r)}</b>` : ''}${badge}${right}${r.go ? ic('chev') : ''}</div></div>`;
  }

  async function renderBlock(b, i, sc, stats) {
    switch (b.t) {
      case 'hero': return `<section class="banner purple"><div class="banner-copy"><h2>${esc(b.title)}</h2><p>${esc(b.text || '')}</p>${b.cta ? `<button class="pill-cta" data-act="toast" data-msg="${esc(b.cta)} ✓">${esc(b.cta)} ${ic('arrow')}</button>` : ''}</div>${b.img ? `<img class="${b.art ? "art" : ""}" src="${img(b.img)}" alt="" onerror="this.style.display='none'">` : ''}</section>`;
      case 'kpis': { const items = b.items.map(([l, v, d, live]) => { let val = v; if (stats && live) { const [s, ps] = stats; val = live === 'revenue' ? money(Math.round(s.revenue + 48200 - 0)) : live === 'orders' ? (1278 + s.orders).toLocaleString('en-US') : live === 'customers' ? (8407 + s.customers).toLocaleString('en-US') : String(ps.filter(p => p.stock < 10).length); } return `<div class="kpi"><small>${esc(l)}</small><b>${esc(val)}</b>${d ? `<em class="${/^↗|\+/.test(d) ? 'up' : /^•|−|↘/.test(d) ? 'down' : ''}">${esc(d)}</em>` : ''}</div>`; }).join(''); return `<div class="kpis n${Math.min(4, b.items.length)}">${items}</div>`; }
      case 'tabs': return `<div class="chips scroll" data-tabs="${b.id}">${b.items.map((t, k) => `<button class="chip ${k === 0 ? 'on' : ''}" data-act="tab" data-id="${b.id}" data-v="${esc(t)}" data-k="${k}">${esc(t)}</button>`).join('')}</div>`;
      case 'list': return `<section class="card block" data-bi="${i}" ${b.tabs ? `data-for="${b.tabs}"` : ''}><div class="sec-head in"><h3>${esc(b.title)}</h3>${b.link ? `<a class="link" href="${b.link[1]}">${b.link[0]} →</a>` : ''}</div><div class="rows">${b.rows.map((r, ri) => rowHtml(r, i, ri, b)).join('')}</div>${b.hint ? `<small class="muted hint">${esc(b.hint)}</small>` : ''}${b.addable ? `<button class="btn soft sm add-row" data-act="addRow" data-bi="${i}">${ic('plus')} დამატება</button>` : ''}</section>`;
      case 'bars': { const mx = Math.max(...b.data.map(d => d[1])); return `<section class="card block"><div class="sec-head in"><h3>${esc(b.title)}</h3>${b.badge ? E.badge(b.badge, 'ok') : ''}</div>${b.sub ? `<div class="big-v">${esc(b.sub)}</div>` : ''}<div class="bars">${b.data.map(([l, v], k) => `<div class="bcol"><i class="${k % 2 ? 'y' : ''}" style="height:${Math.max(6, (v / mx) * 100)}%" title="${v}"></i><small>${esc(l)}</small></div>`).join('')}</div></section>`; }
      case 'prog': return `<section class="card block"><div class="sec-head in"><h3>${esc(b.title)}</h3></div>${b.rows.map(([l, p, t], k) => `<div class="prog"><div class="row between"><span>${esc(l)}</span><b>${esc(String(t).startsWith('#') ? p + '%' : t)}</b></div><div class="bar ${k % 2 ? 'y' : ''}"><i style="width:${Math.min(100, p)}%"></i></div></div>`).join('')}</section>`;
      case 'donut': { const c = 2 * Math.PI * 42; const dash = (b.pct / 100) * c; return `<section class="card block"><div class="sec-head in"><h3>${esc(b.title)}</h3></div><div class="donut-wrap"><svg viewBox="0 0 100 100" class="donut"><circle cx="50" cy="50" r="42" class="bg"/><circle cx="50" cy="50" r="42" class="fg" stroke-dasharray="${dash} ${c}" transform="rotate(-90 50 50)"/><text x="50" y="48" text-anchor="middle" class="dv">${b.pct}%</text><text x="50" y="62" text-anchor="middle" class="dl">${esc(b.label)}</text></svg><div class="legend">${b.legend.map(([l, v], k) => `<div><i class="c${k % 4}"></i><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div></div></section>`; }
      case 'line': { const mx = Math.max(...b.data), mn = Math.min(...b.data); const pts = b.data.map((v, k) => [(k / (b.data.length - 1)) * 300, 70 - ((v - mn) / (mx - mn || 1)) * 56]); const path = pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' '); return `<section class="card block"><div class="sec-head in"><h3>${esc(b.title)}</h3>${b.badge ? E.badge(b.badge, 'ok') : ''}</div>${b.sub ? `<div class="big-v">${esc(b.sub)}</div>` : ''}<svg viewBox="0 0 300 80" class="line" preserveAspectRatio="none"><defs><linearGradient id="lg${i}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8a4bff" stop-opacity=".35"/><stop offset="1" stop-color="#8a4bff" stop-opacity="0"/></linearGradient></defs><path d="${path} L300 80 L0 80 Z" fill="url(#lg${i})"/><path d="${path}" fill="none" stroke="#6a2fd6" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/></svg></section>`; }
      case 'toggles': return `<section class="card block"><div class="sec-head in"><h3>${esc(b.title)}</h3></div>${b.rows.map((r, k) => `<div class="setrow"><span><b>${esc(r.label)}</b><small class="muted">${esc(r.sub)}</small></span>${toggle('', r.on, `data-act="rowSw" data-bi="${i}" data-ri="${k}"`)}</div>`).join('')}</section>`;
      case 'steps': return `<section class="card block"><div class="sec-head in"><h3>${esc(b.title)}</h3></div><div class="timeline">${b.rows.map(r => `<div class="tl ${r.s === 'done' ? 'done' : r.s === 'now' ? 'now' : ''}"><i>${r.s === 'done' ? ic('check') : ''}</i><div><b>${esc(r.title)}</b><small class="muted">${esc(r.sub)}</small></div></div>`).join('')}</div></section>`;
      case 'cards': return `<section><div class="sec-head"><h2>${esc(b.title)}</h2></div><div class="qcards">${b.items.map(c => `<button class="qcard" ${String(c.sub).startsWith('#') ? `data-act="go" data-to="${c.sub}"` : 'data-act="toast" data-msg="' + esc(c.title) + '"'}><img src="${img(c.img)}" alt="" onerror="this.style.visibility='hidden'"><b>${esc(c.title)}</b>${String(c.sub).startsWith('#') ? '' : `<small>${esc(c.sub)}</small>`}</button>`).join('')}</div></section>`;
      case 'note': return `<div class="note ${b.tone}">${esc(b.text)}</div>`;
      case 'search': return `<label class="search-box">${ic('search')}<input data-act-input="filterRows" placeholder="${esc(b.ph)}"></label>`;
      case 'cta': return `<div class="sticky-cta withnav"><button class="btn cta" data-act="ctaAct" data-i="${i}">${esc(b.label)}</button></div>`;
      case 'profile': return `<section class="card prof"><span class="avatar xl">${esc(b.name[0])}</span><div class="grow"><b class="big">${esc(b.name)}</b><small class="muted">${esc(b.sub)}</small><div class="row gap-s">${b.tags.map(t => E.badge(t, 'warn')).join('')}</div></div><div class="col gap-s"><button class="icon-btn sm solid" data-act="toast" data-msg="ზარი...">${ic('phone')}</button><button class="icon-btn sm" data-act="toast" data-msg="შეტყობინება გაიგზავნა">${ic('mail')}</button></div></section>`;
      case 'chat': return `<section class="card block"><div class="chat" id="aichat"><div class="msg bot">${esc(b.hello)}</div></div><div class="chips scroll">${b.suggestions.map(s => `<button class="chip" data-act="aiAsk" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div><form data-form="ai" class="chat-in"><input name="m" placeholder="დასვით შეკითხვა..." autocomplete="off" required><button class="icon-btn solid" aria-label="გაგზავნა">${ic('send')}</button></form></section>`;
      case 'inbox': return `<section class="card block"><div class="rows">${b.rows.map((r, k) => `<div class="lrow tappable" data-act="openThread" data-k="${k}"><span class="av">${esc(r.name[0])}</span><div class="grow"><b>${esc(r.name)}</b><small class="muted">${esc(r.last)}</small></div><div class="rr"><small class="muted">${esc(r.time)}</small>${r.unread ? `<em class="cnt">${r.unread}</em>` : ''}</div></div>`).join('')}</div></section>`;
      case 'coupons': { const cps = await E.get('/coupons'); return `<section class="card block"><div class="sec-head in"><h3>კუპონები</h3></div><div class="rows">${cps.map(c => `<div class="lrow"><span class="nico y">${ic('tag')}</span><div class="grow"><b>${c.code}</b><small class="muted">${esc(c.title)} · ${c.used}/${c.limit}</small><div class="bar"><i style="width:${Math.min(100, (c.used / c.limit) * 100)}%"></i></div></div>${toggle('', c.active, `data-act="couponSw" data-id="${c.id}"`)}</div>`).join('')}</div><button class="btn soft sm add-row" data-act="newCoupon">${ic('plus')} ახალი კუპონი</button></section>`; }
      case 'wholesale': { const ps = (await E.cached('products', '/products')).slice(0, 8); return `<div class="stack">${ps.map(p => `<article class="card ws-row"><img src="${img(p.img)}" alt=""><div class="grow"><b>${esc(p.title)}</b><small class="muted">SKU ${p.sku} · MOQ 10</small><div class="row between"><span class="price"><b>${money(Math.round(p.price * 0.82 * 100) / 100)}</b><del>${money(p.price)}</del></span>${E.badge('-18%', 'ok')}</div></div><button class="icon-btn sm solid" data-act="toast" data-msg="დაემატა RFQ სიაში (10 ც.)">${ic('plus')}</button></article>`).join('')}</div>`; }
      default: return '';
    }
  }

  // ─────────────── interactions ───────────────
  function applyTabs(sid) {
    const st = tabState[sid] || {};
    E.$$('.block[data-for]').forEach(sec => { const v = st[sec.dataset.for]; E.$$('.lrow', sec).forEach(r => { r.hidden = !!(v && v !== 'ყველა' && r.dataset.tag && r.dataset.tag !== v); }); });
  }
  act('tab', el => { (tabState[SC.id] ||= {})[el.dataset.id] = el.dataset.v; E.$$(`[data-tabs="${el.dataset.id}"] .chip`).forEach(c => c.classList.toggle('on', c === el)); applyTabs(SC.id); });
  document.addEventListener('input', e => {
    if (e.target.matches('[data-act-input=filterRows]')) { const v = e.target.value.toLowerCase(); E.$$('.adm-page .lrow, .adm-page .ws-row').forEach(r => { r.hidden = v && !r.textContent.toLowerCase().includes(v); }); }
  });
  const rowUrl = (bi, ri) => `/screens/${SC.id}/blocks/${bi}/rows/${ri}`;
  act('rowSw', async el => { await E.patch(rowUrl(el.dataset.bi, el.dataset.ri), { on: el.classList.contains('on') }); toast(el.classList.contains('on') ? 'ჩართულია' : 'გამორთულია'); });
  act('couponSw', async el => { await E.patch('/coupons/' + el.dataset.id, { active: el.classList.contains('on') }); toast(el.classList.contains('on') ? 'კუპონი აქტიურია' : 'კუპონი გამორთულია'); });
  act('cycle', async el => {
    const b = SC.blocks[el.dataset.bi]; const row = b.rows.find(r => String(r.id ?? b.rows.indexOf(r)) === String(el.dataset.ri)); const states = row.states || b.states;
    const next = states[(states.indexOf(row.b[0]) + 1) % states.length]; row.b = [next, toneFor(next, states)]; if (row.tag) row.tag = next;
    await E.patch(rowUrl(el.dataset.bi, el.dataset.ri), { b: row.b, tag: row.tag }); toast(`სტატუსი: ${next}`, 'ok'); E.render();
  });
  const rowOf = el => { const b = SC.blocks[el.dataset.bi]; return [b, b.rows.find(r => String(r.id ?? b.rows.indexOf(r)) === String(el.dataset.ri))]; };
  act('rowMenu', el => { const [b, r] = rowOf(el); E.sheet(`<div class="stack"><div class="card"><b>${esc(r.title)}</b><p class="muted">${esc(r.sub || '')}</p>${r.r ? `<b class="big">${esc(r.r)}</b>` : ''}</div><button class="btn danger" data-act="delRow" data-bi="${el.dataset.bi}" data-ri="${el.dataset.ri}">${ic('trash')} წაშლა</button></div>`, { title: 'დეტალები' }); });
  act('delRow', async el => { await E.del(rowUrl(el.dataset.bi, el.dataset.ri)); E.closeSheet(); toast('წაიშალა'); E.render(); });
  act('addRow', el => { const b = SC.blocks[el.dataset.bi]; const f = b.addable.fields; E.sheet(`<form data-form="addrow" data-bi="${el.dataset.bi}" class="stack">${f.includes('title') ? field('title', 'დასახელება', { req: 1 }) : ''}${f.includes('sub') ? field('sub', 'აღწერა') : ''}${f.includes('r') ? field('r', 'თანხა', { ph: '₾0' }) : ''}<button class="btn primary" type="submit">დამატება</button></form>`, { title: b.addable.title }); });
  onForm('addrow', async (f, d) => { const b = SC.blocks[f.dataset.bi]; const st = b.rows[0] && (b.rows[0].states || b.states); const first = st ? st[0] : null; await E.post(`/screens/${SC.id}/blocks/${f.dataset.bi}/rows`, { ...d, ic: b.rows[0]?.ic, av: b.rows[0]?.av ? (d.title || '?')[0] : undefined, states: b.rows[0]?.states, tag: first || undefined, b: first ? [first, 'warn'] : ['ახალი', 'warn'] }); E.closeSheet(); toast('დაემატა ✓', 'ok'); E.render(); });
  act('ctaAct', el => { const b = SC.blocks[el.dataset.i]; if (b.go) return go(b.go); if (b.target === 'list') { const li = SC.blocks.findIndex(x => x.t === 'list' && x.addable); if (li >= 0) return E.acts.addRow({ dataset: { bi: li } }); } toast(b.msg || b.label + ' ✓', 'ok'); });
  act('newCoupon', () => E.sheet(`<form data-form="coupon" class="stack">${field('code', 'კოდი', { req: 1, ph: 'SALE10' })}${field('title', 'აღწერა', { req: 1, ph: '10% ფასდაკლება' })}<div class="two">${field('value', 'მნიშვნელობა', { type: 'number', req: 1, ph: '10' })}<label class="field"><span>ტიპი</span><div class="field-in"><select name="type"><option value="percent">%</option><option value="fixed">₾</option></select></div></label></div><button class="btn primary" type="submit">შექმნა</button></form>`, { title: 'ახალი კუპონი' }));
  onForm('coupon', async (f, d) => { await E.post('/coupons', { code: d.code.toUpperCase(), title: d.title, type: d.type, value: Number(d.value), min: 0, active: true, used: 0, limit: 500 }); E.closeSheet(); toast('კუპონი შეიქმნა ✓', 'ok'); E.render(); });

  // AI assistant (screen 57) — answers from live data
  const aiAnswer = async q => {
    const [s, ps, os] = await Promise.all([E.get('/stats'), E.get('/products'), E.get('/orders?scope=all')]); const t = q.toLowerCase();
    if (/გაიყიდ|ტოპ|საუკეთეს|პოპულარ/.test(t)) { const top3 = [...ps].sort((a, b) => b.sold - a.sold).slice(0, 3); return 'ყველაზე ბევრი გაიყიდა: ' + top3.map(p => `${p.title} (${p.sold} ც.)`).join(', ') + '.'; }
    if (/მარაგ|იწურ|ამოიწურ|დაბალ/.test(t)) { const low = ps.filter(p => p.stock < 10); return low.length ? 'დაბალი მარაგია: ' + low.map(p => `${p.title} — ${p.stock} ც.`).join('; ') + '.' : 'დაბალი მარაგის პროდუქტი არ არის.'; }
    if (/შემოსავალ|გაყიდვ|თანხ/.test(t)) return `სისტემაში ${s.orders} შეკვეთაა, ჯამური ღირებულებით ${money(Math.round(s.revenue))}.`;
    if (/შეკვეთ/.test(t)) return `სულ ${os.length} შეკვეთაა, მათგან ახალი/დამუშავებაში: ${os.filter(o => o.status === 'processing').length}.`;
    if (/მომხმარებ|კლიენტ/.test(t)) return `რეგისტრირებული მომხმარებელი: ${s.customers}.`;
    return 'შემიძლია გიპასუხოთ გაყიდვებზე, მარაგზე, შეკვეთებსა და მომხმარებლებზე. სცადეთ: „რა გაიყიდა ყველაზე კარგად?“';
  };
  const aiSay = (who, t) => { const c = E.$('#aichat'); c.insertAdjacentHTML('beforeend', `<div class="msg ${who}">${esc(t)}</div>`); c.scrollTop = c.scrollHeight; };
  act('aiAsk', async el => { aiSay('me', el.dataset.q); aiSay('bot', await aiAnswer(el.dataset.q)); });
  onForm('ai', async (f, d) => { aiSay('me', d.m); f.reset(); aiSay('bot', await aiAnswer(d.m)); });
  act('openThread', el => { const r = SC.blocks.find(b => b.t === 'inbox').rows[el.dataset.k]; const el2 = E.sheet(`<div class="chat" id="aichat"><div class="msg bot">${esc(r.last)}</div></div><div class="chips scroll">${['დიახ, დღეს მივიტანთ', 'ახალ ფერს ვუთხრათ?', 'გმადლობთ!'].map(s => `<button class="chip" data-act="replyThread" data-q="${s}">${s}</button>`).join('')}</div><small class="muted">${esc(r.ref)}</small>`, { title: r.name, cls: 'tall' }); return el2; });
  act('replyThread', el => aiSay('me', el.dataset.q));

  E.customer.renderBlock = renderBlock;
})();
