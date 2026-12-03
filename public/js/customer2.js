/* E-Shop mobile — customer screens, part 2 (orders, account, content) */
(function () {
  'use strict';
  const { ic, esc, money, img, route: R, act, form: onForm, go, toast } = E;
  const { top, title, banner, sectionHead, empty, field, toggle, pcard, reviewCard, products, prod } = E.customer;
  const needLogin = next => { if (E.me.user) return false; go('#/login?next=' + encodeURIComponent(next)); return true; };
  const ST = { processing: ['მუშავდება', 'info'], packed: ['იფუთება', 'info'], shipped: ['გზაშია', 'warn'], delivered: ['მიწოდებულია', 'ok'], cancelled: ['გაუქმებული', 'bad'] };
  E.ORDER_ST = ST;
  const sbadge = s => E.badge(...ST[s] || [s, 'mute']);

  // ───────────── 11 orders ─────────────
  R('/orders', async ({ q }) => {
    if (needLogin('#/orders')) return '';
    const orders = await E.get('/orders'); const tab = q.tab || 'all';
    const f = orders.filter(o => tab === 'all' || (tab === 'active' && ['processing', 'packed', 'shipped'].includes(o.status)) || (tab === 'done' && o.status === 'delivered') || (tab === 'cancel' && o.status === 'cancelled'));
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('', 'ჩემი შეკვეთები')}
      <div class="chips scroll">${[['all', 'ყველა'], ['active', 'მიმდინარე'], ['done', 'დასრულებული'], ['cancel', 'გაუქმებული']].map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-act="go" data-to="#/orders?tab=${k}">${l}</button>`).join('')}</div>
      <div class="stack">${f.map(o => `<article class="card order" data-act="go" data-to="#/order/${o.id}"><div class="row between"><b>№ ${o.no}</b>${sbadge(o.status)}</div><small class="muted">${E.date(o.date)}</small>
        <div class="row between"><div class="thumbs-row">${o.items.slice(0, 3).map(i => `<img src="${img(i.img)}" alt="">`).join('')}</div><div class="right"><b class="big">${money(o.total)}</b><small class="muted">(${o.items.reduce((a, i) => a + i.qty, 0)} ერთეული)</small></div></div></article>`).join('') || empty('შეკვეთები არ მოიძებნა', 'ამ სტატუსით შეკვეთები ჯერ არ გაქვთ.', 'შოპინგი', '#/home')}</div></main>` };
  });

  // ───────────── 12 order details ─────────────
  const STEP_IC = ['box', 'box', 'truck', 'pin'];
  R('/order/:id', async ({ params }) => {
    if (needLogin('#/order/' + params.id)) return '';
    const o = await E.get('/orders/' + params.id); const done = o.events.filter(e => e.done).length;
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/orders' })}
      <div class="row between"><div>${title('შეკვეთის დეტალები', 'Nº ' + o.no)}</div>${sbadge(o.status)}</div><p class="muted pad">შეკვეთის თარიღი: ${E.date(o.date, true)}</p>
      ${o.status === 'cancelled' ? '<div class="note bad">ეს შეკვეთა გაუქმებულია.</div>' : `<div class="hsteps">${['დადასტურდა', 'მზადდება', 'გზაშია', 'მიწოდებულია'].map((l, i) => `<div class="${i < done ? 'done' : ''} ${i === done - 1 ? 'now' : ''}"><i>${ic(STEP_IC[i])}</i><small>${l}</small></div>`).join('')}</div>`}
      <div class="card"><h3 class="sec-title in">პროდუქტები</h3>${o.items.map(i => `<div class="oline"><img src="${img(i.img)}" alt=""><div class="grow"><b>${esc(i.title)}</b><small class="muted">${money(i.price)} × ${i.qty}${i.size ? " · ზომა " + i.size : ""}</small></div><b>×${i.qty}</b></div>`).join('')}
        <div class="sumrow"><span>ჯამი</span><b>${money(o.subtotal)}</b></div>${o.discount ? `<div class="sumrow ok-t"><span>ფასდაკლება${o.couponCode ? ' · ' + o.couponCode : ''}</span><b>−${money(o.discount)}</b></div>` : ''}<div class="sumrow"><span>მიწოდება</span><b>${o.shipping ? money(o.shipping) : 'უფასო'}</b></div><div class="sumrow total"><span>სულ</span><b>${money(o.total)}</b></div></div>
      <div class="card"><div class="row gap-s">${ic('pin')}<div><b>მისამართი</b><div class="muted">${esc(o.address || '—')}</div></div></div></div>
      <div class="stack"><button class="btn ghost" data-act="invoice" data-id="${o.id}">${ic('download')} ინვოისის ჩამოტვირთვა</button>
      ${o.status !== 'cancelled' ? `<button class="btn cta" data-act="go" data-to="#/tracking/${o.id}">დეტალები ${ic('arrow')}</button>` : ''}
      ${o.status === 'processing' ? `<button class="btn danger" data-act="cancelOrder" data-id="${o.id}">შეკვეთის გაუქმება</button>` : ''}
      ${o.status === 'delivered' ? `<button class="btn soft" data-act="go" data-to="#/return/new?order=${o.id}">${ic('return')} დაბრუნების მოთხოვნა</button>` : ''}</div></main>` };
  });
  act('cancelOrder', async el => { if (await E.confirm('შეკვეთის გაუქმება', 'ნამდვილად გსურთ შეკვეთის გაუქმება?', 'გაუქმება')) { await E.patch('/orders/' + el.dataset.id, { status: 'cancelled' }); toast('შეკვეთა გაუქმდა'); E.render(); } });
  act('invoice', async el => {
    const o = await E.get('/orders/' + el.dataset.id);
    const html = `<!doctype html><meta charset="utf-8"><title>ინვოისი ${o.no}</title><body style="font-family:sans-serif;max-width:640px;margin:30px auto"><h1>E-Shop · ინვოისი ${o.no}</h1><p>${E.date(o.date, true)}</p><table width="100%" cellpadding="8" border="1" style="border-collapse:collapse"><tr><th align="left">პროდუქტი</th><th>რაოდ.</th><th align="right">ფასი</th></tr>${o.items.map(i => `<tr><td>${esc(i.title)}</td><td align="center">${i.qty}</td><td align="right">${money(i.price * i.qty)}</td></tr>`).join('')}</table><h2 align="right">სულ: ${money(o.total)}</h2></body>`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = `invoice-${o.no}.html`; a.click(); toast('ინვოისი ჩამოიტვირთა', 'ok');
  });

  // ───────────── 13 tracking ─────────────
  R('/tracking/:id', async ({ params }) => {
    if (needLogin('#/tracking/' + params.id)) return '';
    const o = await E.get('/orders/' + params.id);
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/order/' + o.id })}${title('', 'მიწოდების თვალყური')}
      <div class="track-hero"><img src="${img('van.webp')}" alt=""><b>Nº ${o.no}</b><div class="row gap-s center">${ic('truck')}<span>${o.tracking.carrier}: <b>${o.tracking.number}</b></span><button class="icon-btn sm" data-act="copy" data-v="${o.tracking.number}" aria-label="კოპირება">${ic('copy')}</button></div></div>
      <div class="timeline">${(() => { const last = o.events.map(e => e.done).lastIndexOf(true); return [...o.events].map((e, i) => ({ ...e, now: i === last && last < o.events.length - 1 })).reverse(); })().map(e => `<div class="tl ${e.now ? 'now' : e.done ? 'done' : ''}"><i>${e.done ? ic('check') : ''}</i><div><b>${e.t}</b><small class="muted">${e.d ? E.date(e.d, true) : 'მოლოდინში'}</small></div></div>`).join('')}</div>
      <div class="sticky-cta"><button class="btn cta" data-act="toast" data-msg="რუკა მალე დაემატება">${ic('pin')} რუკაზე ნახვა</button></div></main>` };
  });

  // ───────────── 14 wishlist ─────────────
  R('/wishlist', async () => {
    const ps = await products(); const list = E.me.wishlist.map(id => ps.find(p => p.id === id)).filter(Boolean);
    return { nav: 'wishlist', html: `<main class="page">${top({ fb: '#/home' })}${title('', `ჩემი რჩეულები <span class="count-pill">${list.length}</span>`)}
      <div class="stack">${list.map(p => `<article class="wrow"><a href="#/product/${p.id}"><img src="${img(p.img)}" alt=""></a><div class="grow"><a href="#/product/${p.id}"><b>${esc(p.title)}</b></a>${E.stars(p.rating)}<div class="row between">${E.price(p)}${p.badge ? `<span class="tag-y">${p.badge}</span>` : ''}</div></div><div class="col gap-s"><button class="icon-btn sm heart on" data-act="wish" data-id="${p.id}" aria-label="წაშლა">${ic('heart')}</button><button class="icon-btn sm solid" data-act="add" data-id="${p.id}" aria-label="კალათაში">${ic('cart')}</button></div></article>`).join('') || empty('რჩეულები ცარიელია', 'დააჭირეთ გულს ნებისმიერ პროდუქტზე.', 'პროდუქტების ნახვა', '#/results')}</div>
      <h3 class="sec-title">ჩემი სიები</h3><div class="stack"><button class="opt" data-act="go" data-to="#/results?ids=${list.map(p => p.id).join(',')}&name=ჩემი+რჩეულები">${ic('heart')}<span><b>რჩეულების სია (${list.length})</b></span>${ic('chev')}</button><button class="opt" data-act="go" data-to="#/collections">${ic('gift')}<span><b>საჩუქრის იდეები</b></span>${ic('chev')}</button></div></main>` };
  });

  // ───────────── 15 compare ─────────────
  R('/compare', async () => {
    const ps = await products(); const list = E.me.compare.map(id => ps.find(p => p.id === id)).filter(Boolean);
    const keys = [...new Set(list.flatMap(p => p.specs.map(s => s[0])))];
    const spec = (p, k) => (p.specs.find(s => s[0] === k) || [])[1] || '—';
    return { nav: 'categories', html: `<main class="page">${top({ fb: '#/results' })}${title('', 'პროდუქტების შედარება')}
      ${list.length ? `<div class="cmp" style="--n:${list.length}"><div class="cmp-head">${list.map(p => `<div><button class="icon-btn sm x" data-act="toggleCompare2" data-id="${p.id}">${ic('x')}</button><img src="${img(p.img)}" alt=""><b>${esc(p.title)}</b>${E.price(p)}</div>`).join('')}</div>
      <div class="cmp-row"><span>რეიტინგი</span>${list.map(p => `<b>${E.stars(p.rating)} ${p.rating}</b>`).join('')}</div><div class="cmp-row"><span>ბრენდი</span>${list.map(p => `<b>${p.brand}</b>`).join('')}</div><div class="cmp-row"><span>მარაგი</span>${list.map(p => `<b>${p.stock > 0 ? '✓' : '—'}</b>`).join('')}</div>
      ${keys.map(k => `<div class="cmp-row"><span>${k}</span>${list.map(p => `<b>${spec(p, k)}</b>`).join('')}</div>`).join('')}
      <div class="cmp-row"><span></span>${list.map(p => `<button class="btn cta sm" data-act="add" data-id="${p.id}">${ic('cart')}</button>`).join('')}</div></div>` : empty('შედარება ცარიელია', 'პროდუქტის გვერდიდან დააჭირეთ შედარების ღილაკს.', 'პროდუქტები', '#/results', 'se-earbuds.webp')}
      <h3 class="sec-title">დაამატე შესადარებლად</h3><div class="hscroll gap">${ps.filter(p => !E.me.compare.includes(p.id)).slice(0, 8).map(p => `<button class="brand-pill" data-act="toggleCompare2" data-id="${p.id}"><img class="mini" src="${img(p.img)}" alt="">${esc(p.title.split(' ').slice(0, 2).join(' '))} +</button>`).join('')}</div></main>` };
  });
  act('toggleCompare2', async el => { await E.acts.toggleCompare(el); E.render(); });

  // ───────────── 16 reviews ─────────────
  R('/reviews/:pid', async ({ params, q }) => {
    const p = await prod(params.pid); const all = await E.get('/reviews?productId=' + p.id); const f = q.f || 'all';
    const list = all.filter(r => f === 'all' || (f === 'pos' && r.rating >= 4) || (f === 'neg' && r.rating < 4) || (f === 'photo' && r.photos));
    const dist = [5, 4, 3, 2, 1].map(n => [n, all.filter(r => r.rating === n).length]);
    return { nav: 'categories', html: `<main class="page">${top({ fb: '#/product/' + p.id })}${title('', 'შეფასებები')}
      <div class="card row gap"><img class="mini-l" src="${img(p.img)}" alt=""><div class="grow"><b>${esc(p.title)}</b><div class="row gap-s"><span class="big-n">${p.rating}</span>${E.stars(p.rating)}</div><small class="muted">(${p.reviews} შეფასება)</small></div></div>
      <div class="card dist">${dist.map(([n, c]) => `<div class="row gap-s"><small>${n}★</small><div class="bar"><i style="width:${all.length ? (c / all.length) * 100 : 0}%"></i></div><small>${c}</small></div>`).join('')}</div>
      <button class="btn cta" data-act="writeReview" data-id="${p.id}">${ic('edit')} შეფასების დაწერა</button>
      <div class="chips scroll">${[['all', `ყველა (${all.length})`], ['pos', 'დადებითი'], ['neg', 'უარყოფითი'], ['photo', 'ფოტოებით']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="go" data-to="#/reviews/${p.id}?f=${k}">${l}</button>`).join('')}</div>
      <div class="stack">${list.map(reviewCard).join('') || '<p class="muted center">შეფასებები არ მოიძებნა.</p>'}</div></main>` };
  });
  act('writeReview', el => {
    E.sheet(`<form data-form="review" data-id="${el.dataset.id}" class="stack"><div class="rate-pick" id="rp">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="rating" value="${n}" ${n === 5 ? 'checked' : ''} hidden><i>★</i></label>`).join('')}</div><label class="field"><span>თქვენი კომენტარი</span><textarea name="text" rows="4" required minlength="5" placeholder="გაუზიარეთ სხვებს თქვენი გამოცდილება..."></textarea></label><div><span class="lbl">ფოტოები (მაქს. 3)</span><div class="rv-photos" id="rvPh"><label class="photo-pick sm"><input type="file" accept="image/*" multiple hidden data-act-change="rvPick">${E.ic('image')}<span>დამატება</span></label></div></div><button class="btn primary" type="submit">გამოქვეყნება</button></form>`, { title: 'შეფასების დაწერა' });
    const rp = E.$('#rp'); const paint = () => { const v = Number(E.$('input[name=rating]:checked', rp).value); E.$$('label', rp).forEach((l, i) => l.classList.toggle('on', i < v)); }; rp.addEventListener('change', paint); paint();
  });
  E._rvPh = [];
  onForm('review', async (f, d) => { await E.post('/reviews', { productId: f.dataset.id, rating: d.rating, text: d.text, photos: E._rvPh || [] }); E._rvPh = []; E.bust('products'); E.closeSheet(); toast('გმადლობთ შეფასებისთვის! ⭐', 'ok'); E.render(); });

  // ───────────── 17 support ─────────────
  R('/support', () => ({ nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('', 'მხარდაჭერა')}
    <div class="hero-art"><img src="${img('34_support_robot_3d.webp')}" alt=""><h2>როგორ შეგვიძლია დაგეხმაროთ?</h2></div>
    <div class="stack"><button class="opt big" data-act="openChat">${ic('chat')}<span><b>ონლაინ ჩატი</b><small>საშუალოდ 2 წუთში პასუხობენ</small></span><em class="ok">ონლაინ</em></button>
    <button class="opt big" data-act="go" data-to="#/help">${ic('help')}<span><b>დახმარების ცენტრი (FAQ)</b><small>პასუხები პოპულარულ კითხვებზე</small></span>${ic('chev')}</button>
    <button class="opt big" data-act="ticket">${ic('mail')}<span><b>მოგვწერეთ (ბილეთი)</b><small>help@e-shop.ge</small></span>${ic('chev')}</button>
    <a class="opt big" href="tel:+995322000000">${ic('phone')}<span><b>დაგვირეკეთ</b><small>+995 32 2 000 000</small></span>${ic('chev')}</a></div></main>` }));
  act('ticket', () => E.sheet(`<form data-form="ticket" class="stack">${field('subject', 'თემა', { req: 1, ph: 'მაგ. შეკვეთის პრობლემა' })}<label class="field"><span>შეტყობინება</span><textarea name="text" rows="4" required placeholder="აღწერეთ პრობლემა..."></textarea></label><button class="btn primary" type="submit">გაგზავნა</button></form>`, { title: 'ახალი ბილეთი' }));
  onForm('ticket', async (f, d) => { await E.post('/tickets', { subject: d.subject, text: d.text, userId: E.me.user?.id, status: 'ახალი', date: new Date().toISOString() }); E.closeSheet(); toast('მოთხოვნა გაიგზავნა ✓', 'ok'); });
  act('openChat', async () => {
    const faq = await E.cached('faq', '/faq');
    const el = E.sheet(`<div class="chat" id="chat"><div class="msg bot">გამარჯობა! 👋 მე ვარ E-Shop-ის ასისტენტი. რით დაგეხმაროთ?</div></div><div class="chips scroll">${faq.slice(0, 3).map(f => `<button class="chip" data-act="chatQ" data-q="${esc(f.q)}">${esc(f.q)}</button>`).join('')}</div><form data-form="chat" class="chat-in"><input name="m" placeholder="დაწერეთ შეტყობინება..." autocomplete="off" required><button class="icon-btn solid" aria-label="გაგზავნა">${ic('send')}</button></form>`, { title: 'ონლაინ ჩატი', cls: 'tall' });
    E._faq = faq; return el;
  });
  const botReply = (q) => { const f = E._faq || []; const words = q.toLowerCase(); const hit = f.find(x => x.q.toLowerCase().split(' ').some(w => w.length > 4 && words.includes(w.slice(0, 5)))) || f.find(x => /შეკვეთ|დაბრუნ|მიწოდ|გადახდ|ქულ/.test(words) && x.q.toLowerCase().includes((words.match(/შეკვეთ|დაბრუნ|მიწოდ|გადახდ|ქულ/) || [''])[0].slice(0, 4))); return hit ? hit.a : 'გმადლობთ შეტყობინებისთვის! ოპერატორი მალე დაგიკავშირდებათ. გადაუდებელი საკითხისთვის დაგვირეკეთ: +995 32 2 000 000.'; };
  const say = (who, t) => { const c = E.$('#chat'); c.insertAdjacentHTML('beforeend', `<div class="msg ${who}">${esc(t)}</div>`); c.scrollTop = c.scrollHeight; };
  act('chatQ', el => { say('me', el.dataset.q); setTimeout(() => say('bot', botReply(el.dataset.q)), 600); });
  onForm('chat', (f, d) => { say('me', d.m); f.reset(); setTimeout(() => say('bot', botReply(d.m)), 700); });

  // ───────────── 18 notifications ─────────────
  const NI = { order: 'box', promo: 'tag', price: 'percent', loyalty: 'gift' };
  R('/notifications', async ({ q }) => {
    if (needLogin('#/notifications')) return '';
    const all = await E.get('/notifications'); const tab = q.tab || 'all'; const list = all.filter(n => tab === 'all' || n.type === tab);
    E.customer.setUnread(all.filter(n => n.unread).length);
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile', right: `<button class="link-btn" data-act="readAll">წაკითხულად მონიშვნა</button>` })}${title('', 'შეტყობინებები')}
      <div class="chips scroll">${[['all', 'ყველა'], ['order', 'შეკვეთები'], ['promo', 'აქციები'], ['price', 'ფასები']].map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-act="go" data-to="#/notifications?tab=${k}">${l}</button>`).join('')}</div>
      <div class="stack">${list.map(n => `<button class="nrow ${n.unread ? 'unread' : ''}" data-act="openNotif" data-id="${n.id}" data-ref="${n.ref || ''}"><span class="nico">${ic(NI[n.type] || 'bell')}</span><span class="grow"><b>${esc(n.title)}</b><small class="muted">${esc(n.sub)}</small></span><small class="muted">${E.ago(n.time)}</small>${n.unread ? '<i class="dot"></i>' : ''}</button>`).join('') || empty('შეტყობინებები არ არის', 'ახალი შეტყობინებები აქ გამოჩნდება.', null, '', 'se-promo-star.webp')}</div></main>` };
  });
  act('openNotif', async el => { await E.patch('/notifications/' + el.dataset.id, { unread: false }); go(el.dataset.ref ? '#/order/' + el.dataset.ref : '#/notifications'); });
  act('readAll', async () => { const all = await E.get('/notifications'); await Promise.all(all.filter(n => n.unread).map(n => E.patch('/notifications/' + n.id, { unread: false }))); toast('ყველა წაკითხულია ✓'); E.render(); });

  // ───────────── 19 loyalty ─────────────
  R('/loyalty', async () => {
    if (needLogin('#/loyalty')) return '';
    const u = E.me.user; const tiers = [['Silver', 0], ['Gold', 5000], ['Platinum', 20000]]; const idx = [...tiers].reverse().findIndex(t => u.points >= t[1]); const cur = tiers[tiers.length - 1 - idx] || tiers[0]; const next = tiers[tiers.indexOf(cur) + 1];
    const pct = next ? Math.min(100, ((u.points - cur[1]) / (next[1] - cur[1])) * 100) : 100;
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('', 'ლოიალობის პროგრამა')}
      <section class="gold-card"><div><small>${cur[0]} წევრი</small><h2>${u.points.toLocaleString('en-US')} <span>ქულა</span></h2></div><div class="bar y"><i style="width:${pct}%"></i></div><div class="row between"><small>${next ? `შემდეგი დონე: ${next[0]}` : 'მაქსიმალური დონე'}</small><small>${next ? `${(next[1] - u.points).toLocaleString('en-US')} ქულა დარჩა` : '🏆'}</small></div><img src="${img('75_loyalty_3d.webp')}" alt=""></section>
      <h3 class="sec-title">თქვენი უპირატესობები</h3><div class="perk3"><div>${ic('percent')}<b>სპეციალური ფასდაკლებები</b></div><div>${ic('truck')}<b>უფასო მიწოდება</b></div><div>${ic('crown')}<b>პრიორიტეტული მხარდაჭერა</b></div></div>
      <h3 class="sec-title">ქულების გაცვლა</h3><div class="stack">${[[500, 10], [1000, 25], [2500, 70]].map(([pts, val]) => `<button class="opt big" data-act="redeem" data-pts="${pts}" ${u.points < pts ? 'disabled' : ''}><span class="nico y">${ic('gift')}</span><span><b>${money(val)} კუპონი</b><small>${pts} ქულა</small></span><em>${u.points >= pts ? 'გაცვლა' : '🔒'}</em></button>`).join('')}</div></main>` };
  });
  act('redeem', async el => { const c = await E.post('/loyalty/redeem', { points: Number(el.dataset.pts) }); E.me = await E.get('/me'); E.bust(); toast(`კუპონი: ${c.code}`, 'ok'); E.store.set('promo', c); E.render(); });

  // ───────────── 20 profile ─────────────
  R('/profile', async () => {
    const u = E.me.user;
    if (u) { const n = await E.get('/notifications'); E.customer.setUnread(n.filter(x => x.unread).length); }
    const item = (i, t, to, extra = '') => `<button class="menu-row" data-act="go" data-to="${to}">${ic(i)}<span>${t}</span>${extra}${ic('chev')}</button>`;
    return { nav: 'profile', html: `<main class="page">${top({ back: false })}${title('', 'ჩემი პროფილი')}
      ${u ? `<section class="pcardx"><span class="avatar">${u.avatar ? `<img src="${u.avatar}" alt="">` : esc(u.name[0])}</span><div class="grow"><b>${esc(u.name)} ${esc(u.surname || '')}</b><small class="muted">${esc(u.email)}</small></div><button class="icon-btn sm" data-act="go" data-to="#/profile/edit" aria-label="რედაქტირება">${ic('edit')}</button></section>
      <button class="gold-mini" data-act="go" data-to="#/loyalty">${ic('crown')}<span><b>${u.tier} · ${u.points.toLocaleString('en-US')} ქულა</b><small>ლოიალობის პროგრამა</small></span>${ic('chev')}</button>` : `<section class="pcardx"><span class="avatar">${ic('user')}</span><div class="grow"><b>სტუმრის ანგარიში</b><small class="muted">შედით ყველა ფუნქციის გამოსაყენებლად</small></div></section><button class="btn primary" data-act="go" data-to="#/login">ანგარიშში შესვლა</button>`}
      <div class="menu">${item('user', 'პირადი მონაცემები', '#/profile/edit')}${item('box', 'ჩემი შეკვეთები', '#/orders')}${item('heart', 'რჩეულები', '#/wishlist')}${item('pin', 'მისამართები', '#/addresses')}${item('card', 'გადახდის მეთოდები', '#/payments')}${item('gift', 'სასაჩუქრე ბარათები', '#/giftcards')}${item('return', 'დაბრუნებები', '#/return/status')}${item('shield', 'უსაფრთხოება (2FA)', '#/security', u?.twoFA ? '<span class="vf big">✓</span>' : '')}${item('bell', 'შეტყობინებების პარამეტრები', '#/notification-settings')}${item('truck', 'მიწოდება და გატანა', '#/delivery')}${item('chat', 'მხარდაჭერა', '#/support')}${item('doc', 'იურიდიული ინფორმაცია', '#/legal')}</div>
      <h3 class="sec-title">გარეგნობა</h3><div class="theme-seg">${[['auto', 'ავტო'], ['light', 'ნათელი'], ['dark', 'მუქი']].map(([k, l]) => `<button class="${E.theme() === k ? 'on' : ''}" data-act="setTheme" data-k="${k}">${l}</button>`).join('')}</div>
      <h3 class="sec-title">სამუშაო სივრცეები</h3><div class="ws">${[['admin', 'ადმინ პანელი', 'store', '#/screen/37'], ['seller', 'სელერ ცენტრი', 'box', '#/screen/79'], ['b2b', 'B2B / კორპორატიული', 'building', '#/screen/91']].map(([m, l, i, to]) => `<button data-act="setWs" data-m="${m}" data-to="${to}"><span>${ic(i)}</span><b>${l}</b></button>`).join('')}</div>
      ${u ? `<button class="btn ghost danger" data-act="logout">${ic('logout')} გასვლა</button>` : ''}</main>` };
  });
  act('setTheme', el => { E.store.set('theme', el.dataset.k); E.applyTheme(); E.render(); });
  act('setWs', el => { E.setMode(el.dataset.m); go(el.dataset.to); });
  act('logout', async () => { await E.post('/auth/logout'); E.me = await E.get('/me'); toast('გამოხვედით ანგარიშიდან'); go('#/login'); });

  // ───────────── 22 brands / 23 brand store ─────────────
  R('/brands', async ({ q }) => {
    const bs = await E.cached('brands', '/brands'); const f = (q.q || '').toLowerCase(); const list = bs.filter(b => !f || b.title.toLowerCase().includes(f));
    return { nav: 'categories', html: `<main class="page">${top({ fb: '#/categories' })}${title('აღმოაჩინე', 'ბრენდები')}
      ${banner({ tone: 'yellow', title: 'გამორჩეული ბრენდები ✦', text: 'აღმოაჩინე ახალი კოლექციები საუკეთესო ბრენდებისგან', img: 'bag.webp' })}
      <label class="search-box">${ic('search')}<input id="bq" placeholder="ბრენდის ძებნა..." value="${esc(q.q || '')}"></label>
      ${sectionHead('პოპულარული ბრენდები')}<div class="bgrid">${list.slice(0, 6).map(b => `<button class="bcard" data-act="go" data-to="#/brand/${b.id}"><img src="${img(b.img)}" alt=""><div><b>${b.title}</b><small>${b.sub}</small></div></button>`).join('')}</div>
      ${sectionHead('ყველა ბრენდი', 'A–Z', '#/brands')}<div class="az">${[...list].sort((a, b) => a.title.localeCompare(b.title)).map(b => `<button class="chip" data-act="go" data-to="#/brand/${b.id}">${b.title}</button>`).join('')}</div></main>`,
      after() { const i = E.$('#bq'); i && i.addEventListener('keydown', e => { if (e.key === 'Enter') go('#/brands?q=' + encodeURIComponent(i.value)); }); } };
  });
  R('/brand/:id', async ({ params, q }) => {
    const bs = await E.cached('brands', '/brands'); const b = bs.find(x => x.id === params.id); if (!b) throw new Error('ბრენდი ვერ მოიძებნა');
    const ps = (await products()).filter(p => p.brand.toLowerCase() === b.title.toLowerCase()); const tab = q.tab || 'all';
    const list = ps.filter(p => tab === 'all' || (tab === 'new' && (p.tags || []).includes('new')) || (tab === 'sale' && p.oldPrice)); const fol = E.store.get('follow', []).includes(b.id);
    return { nav: 'categories', html: `<main class="page">${top({ fb: '#/brands' })}${banner({ tone: 'purple', eyebrow: b.title.toUpperCase(), title: `შენი სტილის<br>ახალი ისტორია`, text: 'ნაკრებები, ახალი კოლექცია და აქციები', img: b.img })}
      <div class="row between brand-head"><div><h2>${b.title.toUpperCase()} ATELIER</h2><small class="muted">★ ${b.rating} · ${b.products} პროდუქტი · ოფიციალური მაღაზია</small></div><button class="btn ${fol ? 'soft' : 'ghost'} sm" data-act="follow" data-id="${b.id}">${fol ? '✓ გამოწერილი' : '♡ გამოწერა'}</button></div>
      <div class="chips scroll">${[['all', 'ყველა'], ['new', 'ახალი'], ['sale', 'ფასდაკლება']].map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-act="go" data-to="#/brand/${b.id}?tab=${k}">${l}</button>`).join('')}</div>
      ${sectionHead('ბრენდის ბესტსელერები', 'ყველა', `#/results?brand=${b.title}`)}${list.length ? `<div class="pgrid">${list.map(p => pcard(p)).join('')}</div>` : empty('პროდუქტი ვერ მოიძებნა', 'ამ ბრენდის პროდუქტები მალე დაემატება.', null, '')}</main>` };
  });
  act('follow', el => { const f = E.store.get('follow', []); const i = f.indexOf(el.dataset.id); if (i >= 0) f.splice(i, 1); else f.push(el.dataset.id); E.store.set('follow', f); toast(i >= 0 ? 'გამოწერა გაუქმდა' : 'გამოწერილია ✓', 'ok'); E.render(); });

  // ───────────── 24 promotions ─────────────
  R('/promotions', async ({ q }) => {
    const [ps, cps] = await Promise.all([products(), E.get('/coupons')]); const f = q.f || 'all';
    let list = ps.filter(p => p.oldPrice); if (f === '30') list = list.filter(p => (1 - p.price / p.oldPrice) >= 0.3); if (f === '20') list = list.filter(p => (1 - p.price / p.oldPrice) >= 0.2); if (f === 'top') list = list.filter(p => (p.tags || []).includes('top'));
    return { nav: 'categories', html: `<main class="page">${top({ fb: '#/home' })}${title('სპეციალური შეთავაზებები', 'აქციები და ფასდაკლებები')}
      <section class="banner purple big"><div class="banner-copy"><span class="eyebrow y">FLASH SALE</span><h2>-60%-მდე</h2><p>დღის განმავლობაში ფასდაკლებული პროდუქტები</p><span class="pill-cta">შეთავაზებები ${ic('arrow')}</span></div><img src="${img('gift.webp')}" alt=""></section>
      <div class="timer"><span>დარჩენილი დრო</span><b id="promoClock">--:--:--</b></div>
      <div class="chips scroll">${[['all', 'ყველა'], ['top', 'ტოპ შეთავაზება'], ['20', '-20%+'], ['30', '-30%+']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="go" data-to="#/promotions?f=${k}">${l}</button>`).join('')}</div>
      ${sectionHead('დღის ტოპ შეთავაზებები')}<div class="pgrid">${list.map(p => pcard(p)).join('')}</div>
      ${sectionHead('პრომო-კოდები')}<div class="stack">${cps.filter(c => c.active).map(c => `<div class="coupon"><div><small>კოდი</small><b>${c.code}</b><span class="muted">${c.title}${c.min ? ` · მინ. ${money(c.min)}` : ''}</span></div><button class="btn y sm" data-act="applyCoupon" data-code="${c.code}">გამოყენება</button></div>`).join('')}</div></main>`,
      after() { const end = new Date(); end.setHours(23, 59, 59, 0); const tick = () => { const el = E.$('#promoClock'); if (!el) return; const s = Math.max(0, Math.floor((end - Date.now()) / 1000)); el.textContent = [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(n => String(n).padStart(2, '0')).join(' : '); setTimeout(tick, 1000); }; tick(); } };
  });
  act('applyCoupon', async el => { const [c] = await E.get('/coupons?code=' + el.dataset.code); E.store.set('promo', c); try { await navigator.clipboard.writeText(c.code); } catch { /* ignore */ } toast(`კოდი ${c.code} გააქტიურდა და დაკოპირდა`, 'ok'); });

  // ───────────── 25 collections ─────────────
  R('/collections', async () => {
    const cs = await E.cached('colls', '/collections');
    return { nav: 'categories', html: `<main class="page">${top({ fb: '#/categories' })}${title('მოგზაურობა სტილში', 'კოლექციები')}
      ${banner({ tone: 'yellow', eyebrow: 'ახალი სეზონი', title: 'SOFT & SUNNY', text: 'ფერადი, რბილი და მზიანი კოლექცია სახლისთვის', img: 'chair.webp', cta: 'კოლექციის ნახვა', to: '#/collection/cozy-home' })}
      ${sectionHead('შერჩეული კოლექციები')}<div class="colgrid">${cs.map(c => `<button class="colcard" data-act="go" data-to="#/collection/${c.id}"><img src="${img(c.img)}" alt=""><b>${c.title}</b><small>${c.sub} →</small></button>`).join('')}</div></main>` };
  });
  R('/collection/:id', async ({ params }) => { const cs = await E.cached('colls', '/collections'); const c = cs.find(x => x.id === params.id); if (!c) throw new Error('კოლექცია ვერ მოიძებნა'); go(`#/results?ids=${c.ids.join(',')}&name=${encodeURIComponent(c.title)}`); return { nav: 'categories', html: '' }; });

  // ───────────── 26 addresses ─────────────
  R('/addresses', async () => {
    if (needLogin('#/addresses')) return '';
    const list = await E.get('/addresses');
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('ჩემი ანგარიში', 'მისამართები', 'მართეთ მიწოდების მისამართები სწრაფი შეკვეთისთვის')}
      <div class="stack">${list.map(a => `<article class="card addr ${a.default ? 'def' : ''}"><div class="row between"><div class="row gap-s"><span class="nico">${ic(a.icon === 'office' ? 'office' : 'home')}</span><div><b>${esc(a.label)}</b><small class="muted">${esc(a.name)}</small></div></div>${a.default ? E.badge('✓ ძირითადი', 'ok') : ''}</div><p>${esc(a.line)}<br><small class="muted">საფოსტო ინდექსი ${esc(a.zip || '—')} · ${esc(a.phone || '')}</small></p>
        <div class="two"><button class="btn ghost sm" data-act="editAddr" data-id="${a.id}">${ic('edit')} რედაქტირება</button>${a.default ? `<button class="btn ghost sm danger" data-act="delAddr" data-id="${a.id}">წაშლა</button>` : `<button class="btn ghost sm" data-act="defAddr" data-id="${a.id}">♡ ძირითადად</button>`}</div></article>`).join('') || empty('მისამართი არ გაქვთ', 'დაამატეთ პირველი მისამართი.', null, '', 'van.webp')}</div>
      <div class="sticky-cta"><button class="btn cta" data-act="editAddr">${ic('plus')} ახალი მისამართის დამატება</button></div></main>` };
  });
  act('editAddr', async el => { const a = el.dataset.id ? (await E.get('/addresses')).find(x => x.id === el.dataset.id) : {}; E.sheet(`<form data-form="addr" data-id="${a.id || ''}" class="stack">${field('label', 'დასახელება', { req: 1, ph: 'სახლი / სამუშაო', value: a.label })}${field('name', 'მიმღები', { req: 1, value: a.name || (E.me.user ? E.me.user.name + ' ' + (E.me.user.surname || '') : '') })}${field('line', 'მისამართი', { req: 1, ph: 'ქალაქი, ქუჩა, სახლი, ბინა', value: a.line })}<div class="two">${field('zip', 'ინდექსი', { value: a.zip, ph: '0179' })}${field('phone', 'ტელეფონი', { value: a.phone || E.me.user?.phone, type: 'tel' })}</div><button class="btn primary" type="submit">შენახვა</button></form>`, { title: a.id ? 'მისამართის რედაქტირება' : 'ახალი მისამართი' }); });
  onForm('addr', async (f, d) => { const id = f.dataset.id; const body = { ...d, icon: /სამუშაო|ოფის/i.test(d.label) ? 'office' : 'home' }; if (id) await E.patch('/addresses/' + id, body); else await E.post('/addresses', { ...body, default: !(await E.get('/addresses')).length }); E.closeSheet(); toast('მისამართი შენახულია ✓', 'ok'); E.render(); });
  act('defAddr', async el => { await E.patch('/addresses/' + el.dataset.id, { default: true }); E.render(); });
  act('delAddr', async el => { if (await E.confirm('წაშლა', 'წავშალოთ მისამართი?', 'წაშლა')) { await E.del('/addresses/' + el.dataset.id); E.render(); } });

  // ───────────── 27 payment methods ─────────────
  R('/payments', async () => {
    if (needLogin('#/payments')) return '';
    const cards = await E.get('/cards'); const main = cards.find(c => c.default) || cards[0];
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('უსაფრთხო გადახდა', 'გადახდის მეთოდები', 'მართეთ ბარათები და გადახდის ვარიანტები')}
      <div class="opt big on static">${ic('lock')}<span><b>დაცული ინფორმაცია</b><small>ბარათის სრული ნომერი არ ინახება</small></span>${ic('check')}</div>
      ${main ? `<section class="vcard"><b>${main.brand}</b><span class="chip-ic"></span><div class="pan">•••• •••• <b>${main.last4}</b></div><div class="row between"><small>${main.kind}</small><small>${main.exp}</small></div></section>` : ''}
      ${sectionHead('შენახული ბარათები', `${cards.length} ბარათი`, '#/payments')}
      <div class="stack">${cards.map(c => `<div class="opt big static"><span class="nico y">${c.brand === 'VISA' ? 'V' : 'MC'}</span><span><b>${c.brand} •••• ${c.last4}</b><small>ვადა ${c.exp}${c.default ? ' · ძირითადი' : ''}</small></span><button class="icon-btn sm" data-act="cardMenu" data-id="${c.id}" aria-label="მეტი">${ic('dots')}</button></div>`).join('')}</div>
      ${sectionHead('სხვა გადახდის მეთოდები')}<div class="opt big static">${ic('bank')}<span><b>ნაღდი ანგარიშსწორება</b><small>გადახდა კურიერთან მიღებისას</small></span>${toggle('cash', E.store.get('cash', true), 'data-after="saveCash"')}</div>
      <div class="sticky-cta"><button class="btn cta" data-act="newCard">${ic('plus')} ახალი გადახდის მეთოდი</button></div></main>` };
  });
  act('saveCash', el => E.store.set('cash', el.classList.contains('on')));
  act('newCard', () => E.sheet(`<form data-form="card" class="stack">${field('holder', 'მფლობელი', { req: 1, ph: 'LIKA GIORGADZE' })}${field('number', 'ბარათის ნომერი', { req: 1, ph: '1234 5678 9012 3456' })}<div class="two">${field('exp', 'ვადა', { req: 1, ph: 'MM/YY' })}${field('cvv', 'CVV', { req: 1, type: 'password', ph: '•••' })}</div><p class="muted small">დემო: ინახება მხოლოდ ბოლო 4 ციფრი.</p><button class="btn primary" type="submit">ბარათის დამატება</button></form>`, { title: 'ახალი ბარათი' }));
  onForm('card', async (f, d) => { const n = d.number.replace(/\D/g, ''); if (n.length < 13) throw new Error('ბარათის ნომერი არასწორია'); if (!/^\d{2}\/\d{2}$/.test(d.exp)) throw new Error('ვადა: MM/YY'); await E.post('/cards', { brand: n[0] === '4' ? 'VISA' : 'Mastercard', last4: n.slice(-4), holder: d.holder.toUpperCase(), exp: d.exp, kind: 'DEBIT CARD', default: false }); E.closeSheet(); toast('ბარათი დაემატა ✓', 'ok'); E.render(); });
  act('cardMenu', el => E.sheet(`<div class="stack"><button class="opt" data-act="cardDef" data-id="${el.dataset.id}"><span><b>ძირითადად არჩევა</b></span></button><button class="opt danger" data-act="cardDel" data-id="${el.dataset.id}"><span><b>წაშლა</b></span></button></div>`, { title: 'ბარათი' }));
  act('cardDef', async el => { await E.patch('/cards/' + el.dataset.id, { default: true }); E.closeSheet(); E.render(); });
  act('cardDel', async el => { await E.del('/cards/' + el.dataset.id); E.closeSheet(); E.render(); });

  // file inputs (change events) — shared dispatcher
  document.addEventListener('change', async e => {
    const a = e.target.dataset && e.target.dataset.actChange; if (!a || a === 'rvPick') return; const file = e.target.files[0]; if (!file) return;
    try {
      const url = await E.readPhoto(file, a === 'avatarPhoto' ? 320 : 640); const lab = e.target.closest('label');
      if (a === 'avatarPhoto') { const r = await E.patch('/me', { user: { avatar: url } }); E.me.user = r.user; E.$('#avEdit').innerHTML = `<img src="${url}" alt="">`; toast('ფოტო განახლდა ✓', 'ok'); }
      else { const pv = E.$(a === 'prodPhoto' ? '#ppPrev' : '#rtPrev'); pv.src = url; pv.hidden = false; lab.querySelector('input[type=hidden]').value = url; if (a === 'prodPhoto') E.$$('.picker input').forEach(i => (i.checked = false)); }
    } catch (err) { toast(err.message, 'bad'); }
  });

  // ───────────── 28 edit profile ─────────────
  R('/profile/edit', () => {
    if (needLogin('#/profile/edit')) return ''; const u = E.me.user;
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('ანგარიში / პროფილი', 'პროფილის რედაქტირება', 'განაახლეთ თქვენი პირადი მონაცემები')}
      <div class="avatar-edit"><span class="avatar xl" id="avEdit">${u.avatar ? `<img src="${u.avatar}" alt="">` : esc(u.name[0])}</span><label class="btn soft sm" style="width:auto;cursor:pointer">${ic('camera')} ფოტოს შეცვლა<input type="file" accept="image/*" hidden data-act-change="avatarPhoto"></label></div>
      <form data-form="profile" class="stack">${field('name', 'სახელი', { req: 1, value: u.name })}${field('surname', 'გვარი', { value: u.surname })}${field('email', 'ელ. ფოსტა', { type: 'email', req: 1, value: u.email, ic: 'mail' })}${field('phone', 'ტელეფონი', { type: 'tel', value: u.phone, ic: 'phone' })}${field('birth', 'დაბადების თარიღი', { type: 'date', value: u.birth })}
      <button class="btn cta" type="submit">${ic('check')} ცვლილებების შენახვა</button></form></main>` };
  });
  onForm('profile', async (f, d) => { const r = await E.patch('/me', { user: d }); E.me.user = r.user; toast('პროფილი განახლდა ✓', 'ok'); go('#/profile'); });

  // ───────────── 29 return request / 30 return status ─────────────
  const REASONS = ['პროდუქტი არ შეესაბამება მოლოდინს', 'დეფექტური ან დაზიანებული', 'არასწორი ზომა / ფერი', 'სხვა პროდუქტი მივიღე', 'გადავიფიქრე'];
  R('/return/new', async ({ q }) => {
    if (needLogin('#/return/new')) return '';
    const orders = (await E.get('/orders')).filter(o => o.status === 'delivered'); const o = orders.find(x => x.id === q.order) || orders[0];
    if (!o) return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('', 'დაბრუნების მოთხოვნა')}${empty('დაბრუნებადი შეკვეთა არ გაქვთ', 'მხოლოდ მიწოდებული შეკვეთების დაბრუნებაა შესაძლებელი.', 'შეკვეთები', '#/orders', 'van.webp')}</main>` };
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('დაბრუნება და გაცვლა', 'დაბრუნების მოთხოვნა', 'აირჩიეთ პროდუქტი და მიზეზი')}
      <form data-form="return" class="stack"><div class="card"><small class="muted">შეკვეთა ${o.no} · ${E.date(o.date)}</small>${o.items.map((i, k) => `<label class="oline pick"><input type="radio" name="item" value="${i.id}" ${k === 0 ? 'checked' : ''} hidden><img src="${img(i.img)}" alt=""><div class="grow"><b>${esc(i.title)}</b><small class="muted">${i.qty} ცალი</small></div><b>${money(i.price)}</b><i class="radio-i"></i></label>`).join('')}</div>
      <input type="hidden" name="order" value="${o.no}"><label class="field"><span>დაბრუნების მიზეზი</span><div class="field-in"><select name="reason" required>${REASONS.map(r => `<option>${r}</option>`).join('')}</select></div></label>
      <label class="field"><span>დამატებითი განმარტება</span><textarea name="comment" rows="3" placeholder="მოკლედ აღწერეთ დაბრუნების მიზეზი..."></textarea></label>
      <label class="photo-pick"><img id="rtPrev" alt="" hidden><span>${ic('camera')} ფოტოს დამატება (არასავალდებულო)</span><input type="file" accept="image/*" hidden data-act-change="retPhoto"><input type="hidden" name="photo"></label>
      <div class="card row between"><div><b>დაბრუნების თანხა</b><small class="muted">დაბრუნდება ორიგინალ გადახდის მეთოდზე</small></div><b class="big">${money(o.items[0].price)}</b></div>
      <button class="btn cta" type="submit">დაბრუნების მოთხოვნის გაგზავნა ${ic('arrow')}</button></form></main>` };
  });
  onForm('return', async (f, d) => { const ps = await products(); const p = ps.find(x => x.id === d.item); await E.post('/returns', { no: 'RMA-2026-' + String(Math.floor(Math.random() * 9000) + 1000), orderNo: d.order, productId: d.item, reason: d.reason, comment: d.comment, photo: d.photo || null, date: new Date().toISOString(), stage: 0, amount: p ? p.price : 0 }); toast('მოთხოვნა გაიგზავნა ✓', 'ok'); go('#/return/status'); });
  R('/return/status', async () => {
    if (needLogin('#/return/status')) return '';
    const rs = await E.get('/returns'); const ps = await products(); const r = rs[0];
    if (!r) return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('', 'დაბრუნების სტატუსი')}${empty('დაბრუნების მოთხოვნა არ გაქვთ', 'შეგიძლიათ შექმნათ ახალი მოთხოვნა.', 'მოთხოვნის შექმნა', '#/return/new', 'van.webp')}</main>` };
    const p = ps.find(x => x.id === r.productId) || {}; const steps = [['მოთხოვნა გაგზავნილია', ''], ['მოთხოვნა დადასტურებულია', ''], ['პროდუქტის დაბრუნება', 'კურიერი გამოივლის'], ['თანხის დაბრუნება', '3–5 სამუშაო დღე']];
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('დაბრუნება და გაცვლა', 'დაბრუნების სტატუსი')}
      <div class="card status-big"><span class="nico y">${ic('return')}</span><h3>${['მოთხოვნა მიღებულია', 'მოთხოვნა დადასტურდა', 'პროდუქტი გზაშია', 'თანხა დაბრუნდა'][r.stage]}</h3><small class="muted">#${r.no} · ${E.date(r.date)}</small>${E.badge(`${r.stage + 1} / 4 ბიჯი`, 'info')}</div>
      <h3 class="sec-title">დაბრუნების პროცესი</h3><div class="timeline">${steps.map(([t, s], i) => `<div class="tl ${i <= r.stage ? 'done' : ''}"><i>${i <= r.stage ? ic('check') : ''}</i><div><b>${t}</b><small class="muted">${i <= r.stage ? E.date(r.date) : s}</small></div></div>`).join('')}</div>
      <h3 class="sec-title">დასაბრუნებელი პროდუქტი</h3><div class="card oline"><img src="${img(p.img || 'se-shopping-bags.webp')}" alt=""><div class="grow"><b>${esc(p.title || 'პროდუქტი')}</b><small class="muted">${esc(r.reason)}</small></div><b class="big">${money(r.amount)}</b></div>
      <div class="sticky-cta"><button class="btn cta" data-act="go" data-to="#/support">${ic('chat')} მხარდაჭერასთან დაკავშირება</button></div></main>` };
  });

  // ───────────── 31 notification settings ─────────────
  R('/notification-settings', () => {
    if (needLogin('#/notification-settings')) return ''; const s = E.me.user.settings || {};
    const row = (k, i, t, sub, def) => `<div class="setrow">${ic(i)}<span><b>${t}</b><small class="muted">${sub}</small></span>${toggle(k, s[k] ?? def, 'data-after="saveSet"')}</div>`;
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('ანგარიში / შეტყობინებები', 'შეტყობინებების მართვა', 'აირჩიეთ რა შეტყობინებებს მიიღებთ')}
      ${banner({ tone: 'yellow', title: 'ყველაფერი ერთ კონტროლზე', text: 'მიიღეთ მხოლოდ საჭირო შეტყობინებები', img: '31_notifications_3d.webp', small: true })}
      <h3 class="sec-title">შეკვეთების და მომსახურების შეტყობინებები</h3><div class="card list">${row('orders', 'box', 'შეკვეთის სტატუსი', 'დადასტურება, გაგზავნა, მიწოდება', true)}${row('returns', 'return', 'დაბრუნება და თანხა', 'სტატუსის ცვლილებები', true)}${row('security', 'shield', 'უსაფრთხოების შეტყობინება', 'ახალი მოწყობილობიდან შესვლა', true)}</div>
      <h3 class="sec-title">შეთავაზებები და რეკომენდაციები</h3><div class="card list">${row('promo', 'star', 'პერსონალური შეთავაზებები', 'ფასდაკლებები და ახალი კოლექციები', true)}${row('wishlist', 'heart', 'რჩეულების ფასი', 'როცა ფასი დაიკლებს', false)}${row('email', 'mail', 'ელფოსტის სიახლეები', 'კვირეული დაიჯესტი', false)}</div>
      <div class="sticky-cta"><button class="btn cta" data-act="saveSetBtn">პარამეტრების შენახვა ${ic('arrow')}</button></div></main>` };
  });
  act('saveSet', () => {}); act('saveSetBtn', async () => { const s = {}; E.$$('.switch[data-id]').forEach(b => (s[b.dataset.id] = b.classList.contains('on'))); const r = await E.patch('/me', { user: { settings: s } }); E.me.user = r.user; toast('პარამეტრები შენახულია ✓', 'ok'); });

  // ───────────── 32 security ─────────────
  R('/security', () => {
    if (needLogin('#/security')) return ''; const u = E.me.user;
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('ანგარიში / უსაფრთხოება', 'უსაფრთხოება და შესვლა')}
      ${banner({ title: 'დაიცავი შენი ანგარიში', text: 'ორფაქტორიანი ავტორიზაცია და მოწყობილობების კონტროლი', img: '32_security_3d.webp', small: true })}
      <h3 class="sec-title">ავტორიზაცია</h3><div class="card list"><button class="setrow" data-act="chPw">${ic('lock')}<span><b>პაროლის შეცვლა</b><small class="muted">ბოლოს განახლდა 3 თვის წინ</small></span>${ic('chev')}</button><div class="setrow">${ic('shield')}<span><b>ორფაქტორიანი ავტორიზაცია (2FA)</b><small class="muted">SMS კოდით დადასტურება</small></span>${toggle('2fa', u.twoFA, 'data-after="save2fa"')}</div><div class="setrow">${ic('key')}<span><b>Passkey</b><small class="muted">შესვლა თითის ანაბეჭდით</small></span><em class="soon">მალე</em></div></div>
      <h3 class="sec-title">აქტიური მოწყობილობები</h3><div class="card list"><div class="setrow">${ic('phone')}<span><b>Android · Chrome</b><small class="muted">თბილისი · ახლა</small></span>${E.badge('ეს მოწყობილობა', 'ok')}</div><div class="setrow">${ic('globe')}<span><b>Windows · Chrome</b><small class="muted">თბილისი · 2 დღის წინ</small></span><button class="link-btn danger" data-act="toast" data-msg="სესია დასრულდა">გასვლა</button></div></div>
      <button class="btn ghost" data-act="toast" data-msg="ყველა სხვა სესია დასრულდა">ყველა სხვა მოწყობილობიდან გასვლა</button></main>` };
  });
  act('save2fa', async el => { const r = await E.patch('/me', { user: { twoFA: el.classList.contains('on') } }); E.me.user = r.user; toast(r.user.twoFA ? '2FA ჩართულია' : '2FA გამორთულია', 'ok'); });
  act('chPw', () => E.sheet(`<form data-form="pw" class="stack">${field('current', 'მიმდინარე პაროლი', { type: 'password', req: 1 })}${field('next', 'ახალი პაროლი', { type: 'password', req: 1, min: 6 })}<button class="btn primary" type="submit">შეცვლა</button></form>`, { title: 'პაროლის შეცვლა' }));
  onForm('pw', async (f, d) => { await E.post('/auth/password', d); E.closeSheet(); toast('პაროლი შეიცვალა ✓', 'ok'); });

  // ───────────── 33 gift cards ─────────────
  R('/giftcards', async () => {
    const mine = E.me.user ? await E.get('/giftcards?userId=' + E.me.user.id) : [];
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('საჩუქრები', 'სასაჩუქრე ბარათები')}
      ${banner({ title: 'საჩუქარი, რომელიც ყველას გაახარებს', text: 'აირჩიეთ თანხა და გააგზავნეთ წუთებში', img: '33_giftcard_3d.webp', small: true })}
      <form data-form="gift" class="stack"><div><span class="lbl">აირჩიეთ თანხა</span><div class="amounts">${[30, 50, 100, 150, 200, 300].map(n => `<label><input type="radio" name="amount" value="${n}" ${n === 100 ? 'checked' : ''} hidden><i>₾${n}</i></label>`).join('')}</div></div>
      ${field('to', 'მიმღების ელ. ფოსტა', { type: 'email', req: 1, ph: 'example@email.com', ic: 'mail' })}<label class="field"><span>მოკლე მილოცვა</span><textarea name="msg" rows="3" placeholder="მილოცვა..."></textarea></label><button class="btn cta" type="submit">${ic('gift')} სასაჩუქრე ბარათის გაგზავნა</button></form>
      ${mine.length ? `${sectionHead('გაგზავნილი ბარათები')}<div class="stack">${mine.map(g => `<div class="coupon"><div><small>${g.code}</small><b>${money(g.amount)}</b><span class="muted">მიმღები: ${esc(g.to)}</span></div>${E.badge('აქტიური', 'ok')}</div>`).join('')}</div>` : ''}</main>` };
  });
  onForm('gift', async (f, d) => { if (!E.me.user) { go('#/login?next=%23%2Fgiftcards'); return; } const code = 'GIFT-' + Math.random().toString(36).slice(2, 6).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); await E.post('/giftcards', { code, amount: Number(d.amount), balance: Number(d.amount), to: d.to, from: E.me.user.name, msg: d.msg, date: new Date().toISOString(), userId: E.me.user.id }); toast(`ბარათი გაიგზავნა: ${code}`, 'ok'); E.render(); });

  // ───────────── 34 help center ─────────────
  R('/help', async ({ q }) => {
    const faq = await E.cached('faq', '/faq'); const f = (q.q || '').toLowerCase(); const list = faq.filter(x => !f || (x.q + x.a).toLowerCase().includes(f));
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/support' })}${title('დახმარება', 'დახმარების ცენტრი', 'პასუხები ყველაზე ხშირ კითხვებზე')}
      <div class="hero-art soft"><img src="${img('34_support_robot_3d.webp')}" alt=""><h2>როგორ შეგვიძლია დაგეხმაროთ?</h2></div>
      <label class="search-box">${ic('search')}<input id="hq" placeholder="მოძებნეთ კითხვა..." value="${esc(q.q || '')}"></label>
      <h3 class="sec-title">პოპულარული თემები</h3><div class="topics">${[['box', 'შეკვეთები'], ['truck', 'მიწოდება'], ['return', 'დაბრუნება'], ['card', 'გადახდა']].map(([i, t]) => `<button data-act="go" data-to="#/help?q=${encodeURIComponent(t.slice(0, 4))}"><span>${ic(i)}</span><b>${t}</b></button>`).join('')}</div>
      <h3 class="sec-title">ხშირად დასმული კითხვები</h3><div class="faq">${list.map(x => `<details><summary>${esc(x.q)}${ic('down')}</summary><p>${esc(x.a)}</p></details>`).join('') || '<p class="muted">ვერაფერი მოიძებნა.</p>'}</div>
      <button class="btn primary" data-act="go" data-to="#/support">მხარდაჭერასთან დაკავშირება ${ic('arrow')}</button></main>`,
      after() { const i = E.$('#hq'); i && i.addEventListener('keydown', e => { if (e.key === 'Enter') go('#/help?q=' + encodeURIComponent(i.value)); }); } };
  });

  // ───────────── 35 delivery / pickup ─────────────
  const POINTS = [['თბილისი — ვაკე', 'ჭავჭავაძის 24 · 10:00–21:00'], ['თბილისი — საბურთალო', 'ვაჟა-ფშაველას 15 · 10:00–21:00'], ['ბათუმი — მოლი', 'ჭავჭავაძის 1 · 11:00–22:00']];
  R('/delivery', async () => {
    const dms = await E.cached('dm', '/deliveryMethods'); const cur = E.store.get('delivery', 'courier'); const pt = E.store.get('point', 0);
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('მიწოდება', 'მიწოდების არჩევანი', 'აირჩიეთ თქვენთვის მოსახერხებელი მეთოდი')}
      ${banner({ tone: 'yellow', title: 'მიიღე შენთვის მოსახერხებელ ადგილას', text: 'კურიერი, პუნქტი ან ექსპრეს მიწოდება', img: '35_pickup_3d.webp', small: true })}
      <h3 class="sec-title">მიღების მეთოდი</h3><div class="stack">${dms.map(d => `<button class="opt big ${d.id === cur ? 'on' : ''}" data-act="setDelivery" data-id="${d.id}"><img src="${img(d.img)}" alt=""><span><b>${d.title}</b><small>${d.sub}</small></span><em class="${d.price ? '' : 'ok'}">${d.price ? money(d.price) : 'უფასო'}</em></button>`).join('')}</div>
      ${cur === 'pickup' ? `<h3 class="sec-title">გატანის პუნქტი</h3><div class="stack">${POINTS.map(([n, s], i) => `<button class="opt ${i === pt ? 'on' : ''}" data-act="setPoint" data-i="${i}">${ic('pin')}<span><b>${n}</b><small>${s}</small></span>${i === pt ? ic('check') : ''}</button>`).join('')}</div>` : ''}
      <h3 class="sec-title">მიწოდების პირობები</h3><div class="card list"><div class="setrow">${ic('truck')}<span><b>უფასო მიწოდება</b><small class="muted">შეკვეთაზე ₾150-დან</small></span></div><div class="setrow">${ic('clock')}<span><b>1–2 სამუშაო დღე</b><small class="muted">თბილისში</small></span></div></div>
      <div class="sticky-cta"><button class="btn cta" data-act="toast" data-msg="მიწოდების არჩევანი შენახულია ✓">არჩევანის შენახვა ${ic('arrow')}</button></div></main>` };
  });
  act('setDelivery', el => { E.store.set('delivery', el.dataset.id); E.render(); }); act('setPoint', el => { E.store.set('point', Number(el.dataset.i)); E.render(); });

  // ───────────── 36 legal center ─────────────
  R('/legal', async () => {
    const docs = await E.cached('legal', '/legal'); const ck = E.store.get('cookies', { an: true, mk: false });
    return { nav: 'profile', html: `<main class="page">${top({ fb: '#/profile' })}${title('იურიდიული ინფორმაცია', 'იურიდიული ცენტრი')}
      ${banner({ tone: 'yellow', title: 'გამჭვირვალობა და სანდოობა', text: 'წესები, პირობები და თქვენი უფლებები', img: '36_legal_3d.webp', small: true })}
      <h3 class="sec-title">დოკუმენტები და პირობები</h3><div class="card list">${docs.map(d => `<button class="setrow" data-act="openDoc" data-id="${d.id}">${ic(d.icon)}<span><b>${d.title}</b><small class="muted">${d.sub}</small></span>${ic('chev')}</button>`).join('')}</div>
      <h3 class="sec-title">პირადი მონაცემების კონტროლი</h3><div class="card list"><div class="setrow">${ic('eye')}<span><b>ანალიტიკური Cookie</b><small class="muted">საიტის გაუმჯობესება</small></span>${toggle('an', ck.an, 'data-after="saveCk"')}</div><div class="setrow">${ic('megaphone')}<span><b>მარკეტინგული Cookie</b><small class="muted">პერსონალური რეკლამა</small></span>${toggle('mk', ck.mk, 'data-after="saveCk"')}</div>
      <button class="setrow" data-act="toast" data-msg="მონაცემების ექსპორტი მოთხოვნილია. მიიღებთ ელფოსტით.">${ic('download')}<span><b>მონაცემების ექსპორტი</b></span>${ic('chev')}</button><button class="setrow" data-act="toast" data-msg="წაშლის მოთხოვნა გაიგზავნა (დემო)">${ic('trash')}<span><b>ანგარიშის წაშლა</b></span>${ic('chev')}</button></div></main>` };
  });
  act('saveCk', () => E.store.set('cookies', { an: E.$('[data-id=an]').classList.contains('on'), mk: E.$('[data-id=mk]').classList.contains('on') }));
  act('openDoc', async el => { const d = (await E.cached('legal', '/legal')).find(x => x.id === el.dataset.id); E.sheet(`<p class="doc">${esc(d.body)}</p><small class="muted">${d.sub}</small>`, { title: d.title, cls: 'tall' }); });
})();
