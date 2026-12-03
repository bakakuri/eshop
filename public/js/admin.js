/* E-Shop mobile — data-backed admin/seller screens: 38 orders, 39 products, 40 inventory, 80 seller products, 81 product editor */
(function () {
  'use strict';
  const { ic, esc, money, img, act, form: onForm, go, toast } = E;
  const { field } = E.customer;
  const OS = E.ORDER_ST;
  const STATUSES = ['processing', 'packed', 'shipped', 'delivered', 'cancelled'];
  const SELLER = 's_techplus';
  const fresh = () => { E.bust('products'); return E.get('/products'); };
  const tabs = (id, cur, items) => `<div class="chips scroll">${items.map(([k, l]) => `<button class="chip ${cur === k ? 'on' : ''}" data-act="admTab" data-id="${id}" data-v="${k}">${l}</button>`).join('')}</div>`;
  const st = {}; // {screenId: {tab, q}}
  act('admTab', el => { (st[el.dataset.id] ||= {}).tab = el.dataset.v; E.render(); });
  const search = (id, ph) => `<label class="search-box">${ic('search')}<input id="admQ" value="${esc((st[id] || {}).q || '')}" placeholder="${ph}"></label>`;
  document.addEventListener('keydown', e => { if (e.target.id === 'admQ' && e.key === 'Enter') { const id = E.parse().path.split('/').pop(); (st[id] ||= {}).q = e.target.value; E.render(); } });

  // ─────── shared admin tools: select mode + bulk actions, CSV export, date range ───────
  const selMode = id => !!(st[id] || {}).sel; const picked = id => ((st[id] ||= {}).picked ||= new Set());
  const rowAct = (id, a, itemId) => selMode(id) ? `data-act="admPick" data-sid="${id}" data-id="${itemId}"` : `data-act="${a}" data-id="${itemId}"`;
  const mark = (id, itemId) => selMode(id) ? `<span class="pickbox ${picked(id).has(itemId) ? 'on' : ''}">${ic('check')}</span>` : '';
  const RANGES = [['all', 'ყველა დრო'], ['7', '7 დღე'], ['30', '30 დღე'], ['90', '90 დღე']];
  const toolbar = (id, { range } = {}) => `<div class="adm-tools">${range ? `<div class="chips scroll">${RANGES.map(([k, l]) => `<button class="chip ${((st[id] || {}).range || 'all') === k ? 'on' : ''}" data-act="admRange" data-id="${id}" data-v="${k}">${l}</button>`).join('')}</div>` : '<span></span>'}<div class="row gap-s"><button class="chip ${selMode(id) ? 'on' : ''}" data-act="admSel" data-id="${id}">${ic('check')} არჩევა</button><button class="chip" data-act="admCsv" data-id="${id}">${ic('db')} CSV</button></div></div>`;
  const bulkBar = (id, kind) => selMode(id) ? `<div class="bulk-bar"><b id="bulkN">არჩეულია: ${picked(id).size}</b><button class="btn primary sm" data-act="admBulk" data-sid="${id}" data-kind="${kind}">სტატუსი</button>${kind === 'prod' ? `<button class="btn ghost danger sm" data-act="admBulkDel" data-sid="${id}">წაშლა</button>` : ''}<button class="icon-btn sm" data-act="admSel" data-id="${id}" aria-label="დახურვა">${ic('x')}</button></div>` : '';
  const inRange = (id, d) => { const r = (st[id] || {}).range; if (!r || r === 'all') return true; return Date.now() - new Date(d).getTime() <= Number(r) * 864e5; };
  const csvCell = v => { v = String(v ?? ''); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const download = (name, rows) => { const blob = new Blob(['\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
  act('admSel', el => { const s = st[el.dataset.id] ||= {}; s.sel = !s.sel; s.picked = new Set(); E.render(); });
  act('admRange', el => { (st[el.dataset.id] ||= {}).range = el.dataset.v; E.render(); });
  act('admPick', el => { const set = picked(el.dataset.sid); const id = el.dataset.id; if (set.has(id)) set.delete(id); else set.add(id); const pb = el.querySelector('.pickbox'); if (pb) pb.classList.toggle('on', set.has(id)); const n = E.$('#bulkN'); if (n) n.textContent = 'არჩეულია: ' + set.size; E.vib && E.vib(5); });
  act('admCsv', async el => {
    const id = el.dataset.id;
    if (id === '38') { const s = st['38'] || {}; const all = await E.get('/orders?scope=all'); const list = all.filter(o => inRange('38', o.date) && (!s.tab || s.tab === 'all' || o.status === s.tab)); download('orders.csv', [['No', 'Date', 'Status', 'Items', 'Total'], ...list.map(o => [o.no, o.date, o.status, o.items.map(i => i.title + ' x' + i.qty).join('; '), o.total])]); toast(`CSV: ${list.length} შეკვეთა ✓`, 'ok'); }
    else { let ps = await fresh(); if (id === '80') ps = ps.filter(p => p.sellerId === SELLER); download('products.csv', [['ID', 'SKU', 'Title', 'Brand', 'Price', 'Stock', 'Status'], ...ps.map(p => [p.id, p.sku, p.title, p.brand, p.price, p.stock, p.status])]); toast(`CSV: ${ps.length} პროდუქტი ✓`, 'ok'); }
  });
  act('admBulk', el => { const n = picked(el.dataset.sid).size; if (!n) return toast('ჯერ აირჩიეთ ჩანაწერები', 'bad'); const prod = el.dataset.kind === 'prod'; const opts = prod ? Object.entries(PST).map(([k, v]) => [k, v[0]]) : STATUSES.map(k => [k, OS[k][0]]);
    E.sheet(`<p class="muted">არჩეულია ${n} ჩანაწერი</p><div class="chips">${opts.map(([k, l]) => `<button class="chip" data-act="admBulkDo" data-sid="${el.dataset.sid}" data-kind="${el.dataset.kind}" data-v="${k}">${l}</button>`).join('')}</div>`, { title: 'სტატუსის შეცვლა' }); });
  act('admBulkDo', async el => { const ids = [...picked(el.dataset.sid)]; const prod = el.dataset.kind === 'prod'; await Promise.all(ids.map(i => E.patch((prod ? '/products/' : '/orders/') + i, { status: el.dataset.v }))); E.closeSheet(); if (prod) E.bust('products'); (st[el.dataset.sid] ||= {}).sel = false; toast(`განახლდა ${ids.length} ჩანაწერი ✓`, 'ok'); E.render(); });
  act('admBulkDel', async el => { const ids = [...picked(el.dataset.sid)]; if (!ids.length) return toast('ჯერ აირჩიეთ ჩანაწერები', 'bad'); if (!(await E.confirm('წაშლა', `წავშალოთ ${ids.length} პროდუქტი?`, 'წაშლა'))) return; await Promise.all(ids.map(i => E.del('/products/' + i))); E.bust('products'); (st[el.dataset.sid] ||= {}).sel = false; toast('წაიშალა ✓', 'ok'); E.render(); });

  // ─────── live analytics: screens 37 (dashboard), 44 (CRM), 48 (reports) computed from real orders ───────
  E.live = {};
  const DAY = 864e5, KR = [['7', '7 დღე'], ['30', '30 დღე'], ['90', '90 დღე']];
  const kfmt = v => (v >= 1e4 ? '₾' + (v / 1e3).toFixed(1) + 'K' : money(Math.round(v)));
  const liveBar = id => `<div class="adm-tools"><div class="chips scroll">${KR.map(([k, l]) => `<button class="chip ${((st[id] || {}).range || '30') === k ? 'on' : ''}" data-act="admRange" data-id="${id}" data-v="${k}">${l}</button>`).join('')}</div></div>`;
  const delta = (cur, prev) => (prev ? `${cur >= prev ? '↗ +' : '↘ '}${(((cur - prev) / prev) * 100).toFixed(1)}%` : '—');
  const period = (orders, days, back = 0) => { const to = Date.now() - back * days * DAY, from = to - days * DAY; return orders.filter(o => { const t = new Date(o.date).getTime(); return t > from && t <= to; }); };
  const rev = os => os.filter(o => o.status !== 'cancelled').reduce((a, o) => a + o.total, 0);
  const buckets = (os, days) => { const n = days === 7 ? 7 : days === 30 ? 6 : 9, size = days / n, now = Date.now(); const out = Array.from({ length: n }, (_, i) => { const end = now - (n - 1 - i) * size * DAY; return { end, v: 0, l: (d => `${d.getDate()}.${d.getMonth() + 1}`)(new Date(end - size * DAY / 2)) }; });
    os.filter(o => o.status !== 'cancelled').forEach(o => { const age = (now - new Date(o.date).getTime()) / DAY; const i = n - 1 - Math.floor(age / size); if (i >= 0 && i < n) out[i].v += o.total; }); return out; };
  const WD = ['კვი', 'ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ'];

  E.live['37'] = async blocks => {
    const days = Number((st['37'] || {}).range || 30); const [all, ps] = await Promise.all([E.get('/orders?scope=all'), fresh()]);
    const cur = period(all, days), prev = period(all, days, 1); const top = {}; cur.filter(o => o.status !== 'cancelled').forEach(o => o.items.forEach(i => { (top[i.id] ||= { ...i, q: 0, sum: 0 }); top[i.id].q += i.qty; top[i.id].sum += i.qty * i.price; }));
    const bk = buckets(cur, days).map(b => [days === 7 ? WD[new Date(b.end - DAY / 2).getDay()] : b.l, Math.round(b.v)]);
    const out = blocks.map(b => {
      if (b.t === 'kpis') return { ...b, items: [['გაყიდვები', kfmt(rev(cur)), delta(rev(cur), rev(prev))], ['შეკვეთები', String(cur.length), delta(cur.length, prev.length)], ['მომხმარებლები', String(new Set(cur.map(o => o.userId)).size), delta(new Set(cur.map(o => o.userId)).size, new Set(prev.map(o => o.userId)).size)], ['დაბალი მარაგი', String(ps.filter(p => p.stock < 10).length), '• საჭიროებს ყურადღებას']] };
      if (b.t === 'bars') return { ...b, data: bk, sub: money(Math.round(rev(cur))), badge: delta(rev(cur), rev(prev)), title: `გაყიდვების დინამიკა — ${days} დღე` };
      if (b.t === 'list') return { ...b, title: 'საუკეთესო პროდუქტები', rows: Object.values(top).sort((a, c) => c.q - a.q).slice(0, 5).map((r, i) => ({ title: r.title, sub: `${r.q} გაყიდვა`, r: money(Math.round(r.sum)), b: i === 0 ? ['ტოპ', 'ok'] : null, img: r.img })) };
      return b;
    });
    return { blocks: out, bar: liveBar('37') };
  };

  E.live['48'] = async blocks => {
    const days = Number((st['48'] || {}).range || 30); const all = await E.get('/orders?scope=all'); const cur = period(all, days), prev = period(all, days, 1);
    const ok = cur.filter(o => o.status !== 'cancelled'), canc = cur.filter(o => o.status === 'cancelled'); const avg = ok.length ? rev(ok) / ok.length : 0; const pavg = period(all, days, 1).filter(o => o.status !== 'cancelled'); const pa = pavg.length ? rev(pavg) / pavg.length : 0;
    const pts = days === 7 ? 7 : days === 30 ? 15 : 30; const line = (() => { const size = days / pts, now = Date.now(); const a = Array(pts).fill(0); ok.forEach(o => { const i = pts - 1 - Math.floor((now - new Date(o.date).getTime()) / DAY / size); if (i >= 0 && i < pts) a[i] += o.total; }); return a.map(Math.round); })();
    const cnt = k => cur.filter(o => o.status === k).length; const pct = n => (cur.length ? Math.round((n / cur.length) * 100) : 0); const sent = cur.filter(o => ['shipped', 'delivered'].includes(o.status)).length;
    const out = blocks.map(b => {
      if (b.t === 'kpis') return { ...b, items: [['შემოსავალი', kfmt(rev(cur)), delta(rev(cur), rev(prev))], ['შეკვეთა', String(cur.length), delta(cur.length, prev.length)], ['გაუქმება', pct(canc.length) + '%', `${canc.length} შეკვეთა`], ['საშ. ჩეკი', money(Math.round(avg)), delta(avg, pa)]] };
      if (b.t === 'line') return { ...b, title: `შემოსავალი — ${days} დღე`, data: line.length > 1 && Math.max(...line) !== Math.min(...line) ? line : [0, ...line, 0], sub: money(Math.round(rev(cur))), badge: delta(rev(cur), rev(prev)) };
      if (b.t === 'donut') return { ...b, title: 'შეკვეთების სტატუსი', pct: pct(cnt('delivered')), label: 'მიწოდებული', legend: [['მიწოდებული', pct(cnt('delivered')) + '%'], ['გზაში/მზადდება', pct(cur.length - cnt('delivered') - canc.length) + '%'], ['გაუქმებული', pct(canc.length) + '%']] };
      if (b.t === 'prog') return { ...b, title: 'შეკვეთის გზა', rows: [['შეკვეთები', 100, String(cur.length)], ['გაგზავნილი', pct(sent), String(sent)], ['მიწოდებული', pct(cnt('delivered')), String(cnt('delivered'))], ['გაუქმებული', pct(canc.length), String(canc.length)]] };
      return b;
    });
    return { blocks: out, bar: liveBar('48') };
  };

  E.live['44'] = async blocks => {
    const [all, cs] = await Promise.all([E.get('/orders?scope=all'), E.get('/customers')]); const now = Date.now();
    const rows = cs.map(c => { const os = all.filter(o => o.userId === c.id && o.status !== 'cancelled').sort((a, b) => b.date.localeCompare(a.date)); const spent = os.reduce((a, o) => a + o.total, 0); const last = os[0] && (now - new Date(os[0].date).getTime()) / DAY; const first = os.length ? (now - new Date(os[os.length - 1].date).getTime()) / DAY : 999;
      const seg = spent >= 3000 || c.tier === 'Gold' ? 'VIP' : !os.length || last > 60 ? 'რისკის ქვეშ' : first <= 30 ? 'ახალი' : 'აქტიური'; return { c, os, spent, last, seg }; }).sort((a, b) => b.spent - a.spent);
    const ago = d => (d == null ? 'შეკვეთა არ აქვს' : d < 1 ? 'ბოლო: დღეს' : d < 2 ? 'ბოლო: გუშინ' : `ბოლო: ${Math.round(d)} დღის წინ`);
    const tone = { VIP: 'warn', 'ახალი': 'info', 'აქტიური': 'ok', 'რისკის ქვეშ': 'bad' }; const n = rows.length || 1; const share = k => Math.round((rows.filter(r => r.seg === k).length / n) * 100);
    const out = blocks.map(b => {
      if (b.t === 'kpis') return { ...b, items: [['სულ', String(rows.length)], ['აქტიური (30დ)', String(rows.filter(r => r.last != null && r.last <= 30).length)], ['LTV საშ.', money(Math.round(rows.reduce((a, r) => a + r.spent, 0) / n))]] };
      if (b.t === 'list') return { ...b, rows: rows.map(r => ({ id: r.c.id, title: `${r.c.name} ${r.c.surname || ''}`.trim(), sub: `${r.os.length} შეკვეთა · ${ago(r.last)}`, r: money(Math.round(r.spent)), b: [r.seg, tone[r.seg]], tag: r.seg === 'აქტიური' ? 'ყველა' : r.seg, av: r.c.name[0] })), addable: undefined };
      if (b.t === 'donut') return { ...b, pct: share('VIP') + share('აქტიური') + share('ახალი'), label: 'აქტიური', legend: [['VIP', share('VIP') + '%'], ['აქტიური/ახალი', share('აქტიური') + share('ახალი') + '%'], ['რისკის ქვეშ', share('რისკის ქვეშ') + '%']] };
      return b;
    });
    return { blocks: out, bar: '' };
  };

  // ─────── 38 orders ───────
  E.customScreens['38'] = async () => {
    const all = await E.get('/orders?scope=all'); const s = st['38'] ||= {}; const tab = s.tab || 'all'; const q = (s.q || '').toLowerCase();
    const list = all.filter(o => inRange('38', o.date) && (tab === 'all' || o.status === tab) && (!q || (o.no + JSON.stringify(o.items)).toLowerCase().includes(q)));
    const n = k => all.filter(o => o.status === k).length;
    return `<div class="kpis n4"><div class="kpi"><small>სულ</small><b>${all.length}</b></div><div class="kpi"><small>ახალი</small><b>${n('processing')}</b></div><div class="kpi"><small>გზაში</small><b>${n('shipped')}</b></div><div class="kpi"><small>დასრულდა</small><b>${n('delivered')}</b></div></div>
      ${toolbar('38', { range: true })}${search('38', 'შეკვეთის ნომერი ან პროდუქტი (Enter)')}${tabs('38', tab, [['all', 'ყველა'], ['processing', 'ახალი'], ['packed', 'იფუთება'], ['shipped', 'გზაშია'], ['delivered', 'მიწოდებული'], ['cancelled', 'გაუქმებული']])}
      <section class="card block"><div class="rows">${list.map(o => `<div class="lrow tappable" ${rowAct('38', 'orderAdm', o.id)}>${mark('38', o.id)}<span class="rimg"><img src="${img(o.items[0].img)}" alt=""></span><div class="grow"><b>#${o.no}</b><small class="muted">${o.items.length} პროდუქტი · ${E.date(o.date)}</small></div><div class="rr"><b>${money(o.total)}</b>${E.badge(...OS[o.status])}</div></div>`).join('') || '<p class="muted pad">შეკვეთა არ მოიძებნა</p>'}</div></section>${bulkBar('38', 'order')}`;
  };
  act('orderAdm', async el => {
    const o = await E.get('/orders/' + el.dataset.id);
    E.sheet(`<div class="stack"><div class="row between"><b>#${o.no}</b>${E.badge(...OS[o.status])}</div>${o.items.map(i => `<div class="oline"><img src="${img(i.img)}" alt=""><div class="grow"><b>${esc(i.title)}</b><small class="muted">×${i.qty}</small></div><b>${money(i.price * i.qty)}</b></div>`).join('')}<div class="row between total"><span>სულ</span><b>${money(o.total)}</b></div><small class="muted">${esc(o.address || '')}</small>
      <span class="lbl">სტატუსის შეცვლა</span><div class="chips">${STATUSES.map(k => `<button class="chip ${o.status === k ? 'on' : ''}" data-act="setOrderSt" data-id="${o.id}" data-s="${k}">${OS[k][0]}</button>`).join('')}</div></div>`, { title: 'შეკვეთა' });
  });
  act('setOrderSt', async el => { await E.patch('/orders/' + el.dataset.id, { status: el.dataset.s }); E.closeSheet(); toast('სტატუსი განახლდა ✓ (მომხმარებელი მიიღებს შეტყობინებას)', 'ok'); E.render(); });

  // ─────── products list (39 admin / 80 seller) ───────
  const PST = { active: ['აქტიური', 'ok'], draft: ['დრაფტი', 'warn'], hidden: ['დამალული', 'mute'] };
  async function productsScreen(id, sellerOnly) {
    let ps = await fresh(); if (sellerOnly) ps = ps.filter(p => p.sellerId === SELLER);
    const s = st[id] ||= {}; const tab = s.tab || 'all'; const q = (s.q || '').toLowerCase();
    const list = ps.filter(p => (tab === 'all' || (tab === 'low' ? p.stock < 10 : p.status === tab)) && (!q || (p.title + p.sku).toLowerCase().includes(q)));
    return `<div class="kpis n4"><div class="kpi"><small>სულ</small><b>${ps.length}</b></div><div class="kpi"><small>აქტიური</small><b>${ps.filter(p => p.status === 'active').length}</b></div><div class="kpi"><small>დრაფტი</small><b>${ps.filter(p => p.status === 'draft').length}</b></div><div class="kpi"><small>დაბალი მარაგი</small><b>${ps.filter(p => p.stock < 10).length}</b></div></div>
      ${toolbar(id)}${search(id, 'ძებნა სახელით ან SKU-ით (Enter)')}${tabs(id, tab, [['all', 'ყველა'], ['active', 'აქტიური'], ['draft', 'დრაფტი'], ['hidden', 'დამალული'], ['low', 'დაბალი მარაგი']])}
      <section class="card block"><div class="rows">${list.map(p => `<div class="lrow tappable" ${rowAct(id, 'editProd', p.id)}>${mark(id, p.id)}<span class="rimg"><img src="${img(p.img)}" alt=""></span><div class="grow"><b>${esc(p.title)}</b><small class="muted">${p.sku} · მარაგი ${p.stock}</small></div><div class="rr"><b>${money(p.price)}</b>${E.badge(...(p.stock < 10 && p.status === 'active' ? ['დაბალი', 'bad'] : PST[p.status] || PST.active))}</div></div>`).join('') || '<p class="muted pad">პროდუქტი არ მოიძებნა</p>'}</div></section>
      ${selMode(id) ? bulkBar(id, 'prod') : `<div class="sticky-cta withnav"><button class="btn cta" data-act="${sellerOnly ? 'go' : 'newProd'}" data-to="#/screen/81">${ic('plus')} ახალი პროდუქტი</button></div>`}`;
  }
  E.customScreens['39'] = () => productsScreen('39', false);
  E.customScreens['80'] = () => productsScreen('80', true);
  act('editProd', async el => {
    const p = (await E.get('/products')).find(x => x.id === el.dataset.id);
    E.sheet(`<form data-form="prodEdit" data-id="${p.id}" class="stack"><div class="oline"><img src="${img(p.img)}" alt=""><div class="grow"><b>${esc(p.title)}</b><small class="muted">${p.sku}</small></div></div><div class="two">${field('price', 'ფასი (₾)', { type: 'number', value: p.price, req: 1 })}${field('stock', 'მარაგი', { type: 'number', value: p.stock, req: 1 })}</div>
      <label class="field"><span>სტატუსი</span><div class="field-in"><select name="status">${Object.entries(PST).map(([k, v]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div></label><div class="row gap"><button type="button" class="btn ghost danger grow" data-act="delProd" data-id="${p.id}">წაშლა</button><button class="btn primary grow" type="submit">შენახვა</button></div></form>`, { title: 'პროდუქტის რედაქტირება' });
  });
  onForm('prodEdit', async (f, d) => { await E.patch('/products/' + f.dataset.id, { price: Number(d.price), stock: Number(d.stock), status: d.status }); E.bust('products'); E.closeSheet(); toast('პროდუქტი განახლდა ✓ — მაღაზიაში ცვლილება უკვე ჩანს', 'ok'); E.render(); });
  act('delProd', async el => { if (await E.confirm('წაშლა', 'პროდუქტი სამუდამოდ წაიშლება.', 'წაშლა')) { await E.del('/products/' + el.dataset.id); E.bust('products'); E.closeSheet(); E.render(); } });
  act('newProd', () => go('#/screen/81'));

  // ─────── 40 inventory ───────
  E.customScreens['40'] = async () => {
    const ps = await fresh(); const units = ps.reduce((a, p) => a + p.stock, 0); const low = ps.filter(p => p.stock < 10).sort((a, b) => a.stock - b.stock);
    const cats = await E.cached('categories', '/categories'); const by = cats.map(c => [c.title, ps.filter(p => p.cat === c.id).reduce((a, p) => a + p.stock, 0)]).filter(x => x[1]); const mx = Math.max(...by.map(x => x[1]));
    return `<section class="banner purple small"><div class="banner-copy"><h2>მარაგის კონტროლი</h2><p>ნაშთები, შევსება და გაფრთხილებები</p></div><img src="${img('40_inventory_3d.webp')}" alt=""></section>
      <div class="kpis n3"><div class="kpi"><small>SKU</small><b>${ps.length}</b></div><div class="kpi"><small>ერთეული</small><b>${units.toLocaleString('en-US')}</b></div><div class="kpi"><small>დაბალი</small><b>${low.length}</b><em class="down">საჭიროებს შევსებას</em></div></div>
      <section class="card block"><div class="sec-head in"><h3>მარაგი კატეგორიების მიხედვით</h3></div>${by.map(([l, v], k) => `<div class="prog"><div class="row between"><span>${esc(l)}</span><b>${v}</b></div><div class="bar ${k % 2 ? 'y' : ''}"><i style="width:${(v / mx) * 100}%"></i></div></div>`).join('')}</section>
      <section class="card block"><div class="sec-head in"><h3>დაბალი მარაგი</h3></div><div class="rows">${low.map(p => `<div class="lrow"><span class="rimg"><img src="${img(p.img)}" alt=""></span><div class="grow"><b>${esc(p.title)}</b><small class="muted">${p.sku}</small></div><div class="rr">${E.badge(p.stock + ' ცალი', p.stock < 5 ? 'bad' : 'warn')}<button class="btn y sm" data-act="restock" data-id="${p.id}">შევსება</button></div></div>`).join('') || '<p class="muted pad">ყველაფერი რიგზეა ✓</p>'}</div></section>
      <div class="sticky-cta withnav"><button class="btn cta" data-act="go" data-to="#/screen/53">მარაგის გადანაწილება →</button></div>`;
  };
  act('restock', el => E.sheet(`<form data-form="restock" data-id="${el.dataset.id}" class="stack">${field('qty', 'რამდენი ცალი დაემატოს?', { type: 'number', value: 50, req: 1 })}<button class="btn primary" type="submit">შევსება</button></form>`, { title: 'მარაგის შევსება' }));
  onForm('restock', async (f, d) => { const p = (await E.get('/products')).find(x => x.id === f.dataset.id); await E.patch('/products/' + p.id, { stock: p.stock + Number(d.qty) }); E.bust('products'); E.closeSheet(); toast('მარაგი შეივსო ✓', 'ok'); E.render(); });

  // ─────── 81 seller product editor ───────
  const PICS = ['se-headphones-purple.webp', 'phone.webp', 'watch.webp', 'bag.webp', 'perfume.webp', 'sneakers.webp', 'chair.webp', 'gift.webp', 'se-earbuds.webp', 'se-tshirt.webp'];
  E.customScreens['81'] = async () => {
    const cats = await E.cached('categories', '/categories');
    return `<section class="banner yellow small"><div class="banner-copy"><h2>მარტივი შექმნა</h2><p>შეავსე ველები და პროდუქტი მაღაზიაში გამოჩნდება</p></div><img src="${img('81_product_editor_3d.webp')}" alt=""></section>
      <form data-form="newprod" class="stack"><span class="lbl">სურათი</span><label class="photo-pick"><img id="ppPrev" alt="" hidden><span>${ic('camera')} ატვირთე ფოტო (კამერა ან გალერეა)</span><input type="file" accept="image/*" hidden data-act-change="prodPhoto"><input type="hidden" name="imgCustom"></label><div class="picker">${PICS.map((p, k) => `<label><input type="radio" name="img" value="${p}" ${k === 0 ? 'checked' : ''} hidden><img src="${img(p)}" alt=""></label>`).join('')}</div>
      ${field('title', 'პროდუქტის სახელი', { req: 1, ph: 'მაგ. Wireless ყურსასმენები' })}<label class="field"><span>კატეგორია</span><div class="field-in"><select name="cat">${cats.map(c => `<option value="${c.id}">${c.title}</option>`).join('')}</select></div></label>
      <div class="two">${field('price', 'ფასი (₾)', { type: 'number', req: 1, ph: '0' })}${field('oldPrice', 'ძველი ფასი', { type: 'number', ph: 'არასავალდებულო' })}</div><div class="two">${field('stock', 'მარაგი', { type: 'number', req: 1, value: 10 })}${field('brand', 'ბრენდი', { value: 'TechPlus' })}</div>
      <label class="field"><span>აღწერა</span><textarea name="desc" rows="3" placeholder="პროდუქტის აღწერა..."></textarea></label>
      <label class="field"><span>სტატუსი</span><div class="field-in"><select name="status"><option value="active">გამოქვეყნება ახლავე</option><option value="draft">დრაფტად შენახვა</option></select></div></label>
      <button class="btn cta" type="submit">პროდუქტის შენახვა →</button></form>`;
  };
  onForm('newprod', async (f, d) => {
    const price = Number(d.price), old = Number(d.oldPrice) || null;
    await E.post('/products', { title: d.title, brand: d.brand || 'TechPlus', cat: d.cat, sub: null, price, oldPrice: old && old > price ? old : null, badge: old && old > price ? `-${Math.round((1 - price / old) * 100)}%` : null, img: d.imgCustom || d.img, gallery: [d.imgCustom || d.img], colors: [{ id: 'main', hex: '#7a3fd9', img: d.imgCustom || d.img }], rating: 5, reviews: 0, stock: Number(d.stock), sold: 0, sku: 'ES-NEW-' + Math.floor(Math.random() * 900 + 100), tags: ['new'], desc: d.desc || 'ახალი პროდუქტი.', specs: [['ბრენდი', d.brand || 'TechPlus'], ['მდგომარეობა', 'ახალი']], status: d.status, sellerId: SELLER });
    E.bust('products'); toast(d.status === 'active' ? 'პროდუქტი გამოქვეყნდა ✓' : 'დრაფტი შენახულია', 'ok'); go('#/screen/80');
  });
})();
