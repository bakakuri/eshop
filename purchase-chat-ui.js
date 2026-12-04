(() => {
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe,endpoint='/api/v1/account/purchase-chats',intentKey='se_purchase_intent_v1';
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const listCursor=/^[A-Za-z0-9_-]{1,180}$/;
 const routeNames=new Set(['purchase-chat','purchase-chats']);
 const roles=Object.freeze({buyer:'მყიდველი',seller:'გამყიდველი',founder:'დამფუძნებელი'});
 const failures={
  purchase_chat_mixed_sellers:'მონიშნე ერთი და იმავე მაღაზიის ნივთები.',
  purchase_chat_mixed_currencies:'ერთ საუბარში სხვადასხვა ვალუტის ნივთები ვერ გაერთიანდება.',
  purchase_chat_duplicate_line:'ერთი და იგივე ვარიანტი ორჯერ ვერ დაემატება. შეცვალე მისი რაოდენობა კალათაში.',
  purchase_chat_invalid_group:'მონიშნე 2–10 განსხვავებული პოზიცია და გადაამოწმე მათი რაოდენობა.',
  purchase_chat_invalid_tracking:'მიუთითე სწორი გზავნილის ნომერი ან გადამზიდავის HTTP/HTTPS ბმული.',
  purchase_chat_order_active:'მიმოწერა შესყიდვის მიმდინარეობისას ვერ დაიხურება.',
  unauthorized:'გასაგრძელებლად ხელახლა შედი ანგარიშში.',
  purchase_chat_seller_unavailable:'ამ პროდუქტზე დადასტურებული გამყიდველი ჯერ არ არის.',
  purchase_chat_founder_unavailable:'საუბრის გახსნა ამჟამად ვერ მოხერხდა.',
  seller_orders_paused:'მაღაზია დროებით არ იღებს ახალ შეკვეთებს. არსებული ჩატები ისევ ხელმისაწვდომია.',
  purchase_chat_product_unavailable:'პროდუქტი ამჟამად მიუწვდომელია.',
  purchase_chat_invalid_selection:'არჩეული ვარიანტი ან რაოდენობა აღარ არის ხელმისაწვდომი. გადაამოწმე პროდუქტის გვერდი.',
  purchase_chat_stock_limit:'ამ რაოდენობისთვის მარაგი საკმარისი აღარ არის. გადაამოწმე რაოდენობა პროდუქტზე.',
  purchase_chat_not_found:'ეს საუბარი არ მოიძებნა ან მასზე წვდომა არ გაქვს.',
  purchase_chat_closed:'საუბარი დახურულია. ახალი შეტყობინების გაგზავნა აღარ შეიძლება.',
  purchase_chat_invalid_message:'შეტყობინება არ უნდა იყოს ცარიელი ან დასაშვებზე გრძელი.',
  purchase_agreement_pending:'ჯერ მყიდველმა უნდა დაადასტუროს პირობები.',
  purchase_window_invalid:'აირჩიე მომავალი დრო, მაქსიმუმ 30 დღით. პასუხის ვადა შეთავაზების ვადას არ უნდა აღემატებოდეს.',
  purchase_store_credit_unavailable:'ამ მაღაზიის ხელმისაწვდომი კრედიტი საკმარისი არ არის ან შეკვეთა არ შეესაბამება პირობებს. სთხოვე გამყიდველს ახალი შეთავაზება.',
  purchase_coupon_unavailable:'კუპონი აღარ მოქმედებს ან შეკვეთას არ შეესაბამება. სთხოვე გამყიდველს ახალი შეთავაზება.',
  purchase_offer_expired:'ამ შეთავაზებას ვადა გაუვიდა. სთხოვე გამყიდველს ახალი შეთავაზება.',
  purchase_agreement_stale:'პირობები შეიცვალა. გადაამოწმე ახალი შეთავაზება.',
  purchase_partial_return_active:'ამ შეკვეთაზე ნაწილობრივი დაბრუნება უკვე მოთხოვნილია.',
  purchase_partial_quantity:'მითითებული რაოდენობა აღემატება დასაბრუნებელ რაოდენობას.',
  purchase_complaint_invalid_photo:'ფოტო ვერ დამუშავდა. სცადე სხვა ან მცირე ზომის ფოტო.',
  try_again_later:'ახლა ვერ გაიგზავნა. ცოტა ხანში სცადე ხელახლა.'
 };
 const terminal=new Set(['unauthorized','purchase_chat_not_found','purchase_chat_closed','forbidden']);
 const errorType=raw=>String(raw||'').split('|')[0];
 const explain=raw=>{const [code,trace]=String(raw||'').split('|');return (Object.hasOwn(failures,code)?failures[code]:'კავშირი ვერ დამყარდა. სცადე ხელახლა.')+(trace&&/^[A-F0-9]{12}$/.test(trace)?' · კოდი: '+trace:'');};
 const btn=(label,action,style='main')=>'<button type="button" class="se-chat-button '+style+'" data-act="'+s(action)+'">'+s(label)+'</button>';
 const dateFormat=new Intl.DateTimeFormat('ka',{dateStyle:'medium',timeStyle:'short'});
 const date=value=>{const d=new Date(value);return Number.isFinite(d.getTime())?dateFormat.format(d):'';};
 const money=(price,currency)=>{
  if(price===null||price===''||!Number.isFinite(Number(price)))return '';
  try{return new Intl.NumberFormat('ka',{style:'currency',currency:/^[A-Z]{3}$/.test(currency)?currency:'GBP'}).format(Number(price));}catch{return '';}
 };
 function image(path,alt='',className='',chatId=''){
  if(typeof path!=='string')return '';
  const src=path.replace(/^\/?assets\/img\//,'');
  if(!/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.png$/i.test(src))return '';
  const hash=src.match(/^media\/([a-f0-9]{64})\.png$/)?.[1];
  const imageUrl=hash&&uuid.test(chatId)?endpoint+'/media?id='+encodeURIComponent(chatId)+'&hash='+hash:'/assets/img/'+src;
  return '<img class="'+className+'" src="'+s(imageUrl)+'" alt="'+s(alt)+'" loading="lazy" decoding="async">';
 }
 let active=null,opening=false,remembered=null,openingAbort=null;
 let unread=0,badgeTimer=null,badgeReq=null,badgeFetched=-Infinity;
 function paintBadges(){
  const enabled=!!api.state.localUserId&&unread>0;
  for(const entry of document.querySelectorAll('[data-act="route:purchase-chats"]')){
   let badge=entry.querySelector('.se-purchase-unread-count');
   if(!enabled){badge?.remove();continue;}
   if(!badge){badge=document.createElement('span');badge.className='se-purchase-unread-count';entry.append(badge);}
   badge.textContent=unread>99?'99+':String(unread);badge.setAttribute('aria-label',unread+' წაუკითხავი მიმოწერა');
  }
 }
 function updateBadge(value){if(Number.isSafeInteger(value)&&value>=0){unread=value;paintBadges();}}
 function queueBadge(){
  clearTimeout(badgeTimer);
  if(document.visibilityState==='visible'&&api.state.localUserId)badgeTimer=setTimeout(refreshBadge,45_000);
 }
 async function refreshBadge(){
  const actor=api.state.localUserId;
  if(!actor||document.visibilityState!=='visible'||badgeReq)return;
  if(Date.now()-badgeFetched<4_000){queueBadge();return;}
  badgeFetched=Date.now();const ctl=new AbortController();badgeReq=ctl;
  const timeout=setTimeout(()=>ctl.abort(),10_000);
  try{const data=await request({summary:true,signal:ctl.signal});if(badgeReq===ctl&&api.state.localUserId===actor)updateBadge(data.unread);}
  catch{}finally{clearTimeout(timeout);if(badgeReq===ctl){badgeReq=null;queueBadge();}}
 }
 function chatRead(c){
  if(!alive(c)||c.route!=='purchase-chat'||c.reading||document.visibilityState!=='visible'||!c.data)return;
  const area=document.querySelector('[data-chat-id="'+s(c.id)+'"]');
  if(!area||area.scrollHeight-area.scrollTop-area.clientHeight>82)return;
  const newest=c.data.messages?.at(-1)?.id||'0';
  if(!/^\d{1,20}$/.test(String(newest))||c.lastSeen===String(newest))return;
  const control=new AbortController();c.reading=control;
  const timeout=setTimeout(()=>control.abort(),8000);
  request({body:{action:'read',id:c.id,through:String(newest)},signal:control.signal}).then(data=>{
   if(alive(c)){c.lastSeen=String(newest);updateBadge(data.unread);api.purchaseWorklistChanged?.();}
  }).catch(()=>{}).finally(()=>{clearTimeout(timeout);if(c.reading===control)c.reading=null;});
 }
 const founderCanClose=t=>t?.canReply===true&&t.canClose!==false&&t.participants?.some(x=>x.mine&&x.roles?.includes('founder'));
 function closeButton(c){return founderCanClose(c.data?.thread)?btn('მიმოწერის დახურვა','purchase-chat-close','soft'):'';}
 async function closeChat(c){
  if(!alive(c)||c.send||!founderCanClose(c.data?.thread)||!confirm('დაიხუროს ეს მიმოწერა? ისტორია შეინახება, პასუხების გაგზავნა ვეღარ მოხდება.'))return;
  const previous=c.request;c.request=null;previous?.abort();
  const control=new AbortController();c.send=control;const timeout=setTimeout(()=>control.abort(),10000);
  try{const data=await request({body:{action:'close',id:c.id},signal:control.signal});if(alive(c)&&data.thread?.id===c.id){c.data=data;c.error='';sync(c);void refreshBadge();}}
  catch(e){if(alive(c))api.toast(explain(e.message));}
  finally{clearTimeout(timeout);if(alive(c)&&c.send===control){c.send=null;later(c);}}
 }

 const page=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
 const current=()=>{
  const [route,query]=location.hash.replace(/^#\/?/,'').split('?');
  const actor=api.state.localUserId;
  if(!actor||!routeNames.has(route))return null;
  const params=new URLSearchParams(query||''),id=route==='purchase-chat'?params.get('id'):'';
  const complaintsOnly=route==='purchase-chats'&&api.state.publicFounder===true&&params.get('complaints')==='1';
  return {route,id,actor,complaintsOnly,key:[actor,route,id,complaintsOnly].join('|')};
 };
 const alive=c=>!!c&&c===active&&c.key===current()?.key;
 function stop(){
  if(!active)return;
  clearTimeout(active.timer);active.request?.abort();active.send?.abort();active.olderAbort?.abort();active.inboxAbort?.abort();active.reading?.abort();
  active=null;
 }
 function keepIntent(intent){
  remembered={...intent,at:Date.now()};
  try{sessionStorage.setItem(intentKey,JSON.stringify(remembered));}catch{}
 }
 function takeIntent(){
  let stored=remembered;remembered=null;
  try{stored=stored||JSON.parse(sessionStorage.getItem(intentKey)||'null');sessionStorage.removeItem(intentKey);}catch{}
  return stored&&Date.now()-stored.at>=0&&Date.now()-stored.at<=20*60_000?stored:null;
 }
 async function afterLogin(){
  const intent=takeIntent();
  if(intent?.type==='cart'){api.go('cart');api.toast('გადაამოწმე კალათა და ისევ მონიშნე ის ნივთები, რომლებიც ერთად გინდა განიხილო');return;}
  if(intent?.type==='inbox'){api.go('purchase-chats');return;}
  if(intent?.type==='product'){
   let target=api.restorePurchaseDetail(intent);
   if(!target){try{await api.reloadLocalCatalog();target=api.restorePurchaseDetail(intent);}catch{}}
   if(target){api.go(target+(uuid.test(intent.campaign||'')?'&campaign='+intent.campaign:''));api.toast('გადაამოწმე არჩევანი და გახსენი მიმოწერა');return;}
   api.go('categories');api.toast('პროდუქტი ამჟამად მიუწვდომელია');return;
  }
  api.go('profile');
 }
 async function request({id='',before='',cursor='',q='',body,signal,summary=false,complaintsOnly=false}={}){
  const params=new URLSearchParams();if(id)params.set('id',id);if(before)params.set('before',before);if(summary)params.set('summary','1');if(cursor)params.set('cursor',cursor);if(q)params.set('q',q);if(complaintsOnly)params.set('complaints','1');
  const r=await fetch(endpoint+(params.size?'?'+params:''),{
   method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal,
   ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  });
  const result=await r.json().catch(()=>({}));
  if(!r.ok)throw Error((result.error||(r.status===401?'unauthorized':'request_failed'))+(/^[A-F0-9]{12}$/.test(result.trace||'')?'|'+result.trace:''));
  if(!result||typeof result!=='object')throw Error('request_failed');
  return result;
 }
 const status=(tx,extra='')=>'<p class="se-chat-state '+extra+'" role="status">'+s(tx)+'</p>';
 function shell(title,body,room=false){
  return '<main class="screen has-nav se-purchase-chat'+(room?' se-chat-room':'')+'">'+
   api.referenceCompactHeading(title,room?'purchase-chats':'profile')+body+'</main>';
 }
 const intro='<p class="se-chat-intro">ეს არის კერძო მიმოწერა მყიდველთან, გამყიდველთან და დამფუძნებელთან. აქ გადახდა არ ხდება.</p>';
 function participantList(list){
  if(!Array.isArray(list))return '';
  const joined=new Map();
  for(const p of list)for(const role of Array.isArray(p?.roles)?p.roles:[])if(Object.hasOwn(roles,role))joined.set(role,p.mine===true||joined.get(role)===true);
  const items=Object.entries(roles).filter(([r])=>joined.has(r)).map(([r,label])=>'<li>'+s(label)+(joined.get(r)?' (შენ)':'')+'</li>').join('');
  return items?'<ul class="se-chat-roles" aria-label="საუბრის მონაწილეები">'+items+'</ul>':'';
 }
 function inboxSearch(c){
  const tabs=api.state.publicFounder===true?'<nav class="se-chat-order-actions" aria-label="მიმოწერის ტიპი"><a href="#/purchase-chats"'+(!c.complaintsOnly?' aria-current="page"':'')+'>ყველა მიმოწერა</a><a href="#/purchase-chats?complaints=1"'+(c.complaintsOnly?' aria-current="page"':'')+'>შეკვეთების საჩივრები</a></nav>':'';
  return tabs+'<form id="sePurchaseChatSearch" class="se-chat-inbox-search" role="search" aria-label="შეძენის მიმოწერების ძებნა">'+
   '<label for="sePurchaseChatQuery">მიმოწერის მოძებნა</label><div><input id="sePurchaseChatQuery" name="q" type="search" maxlength="120" autocomplete="off" '+
   'placeholder="პროდუქტის სახელი, კოდი ან საუბრის ID" value="'+s(c.searchDraft)+'"><button class="se-chat-button soft" type="submit">ძებნა</button></div>'+
   (c.search?btn('ძებნის გასუფთავება','purchase-chat-search-clear','soft'):'')+'</form>';
 }
 function inboxMarkup(c){
  const seen=new Set(),list=[...(c.data.threads||[]),...c.inboxOlder].filter(row=>row?.id&&!seen.has(row.id)&&seen.add(row.id));
  const next=c.inboxPaged?c.inboxCursor:c.data.nextCursor;
  if(c.complaintsOnly&&!list.length&&!c.search)return '<p class="se-chat-quiet">შეკვეთებზე საჩივრები ჯერ არ არის.</p>';
  return inboxRows(list,c.search)+(listCursor.test(next||'')?'<div class="se-chat-inbox-more">'+btn('ძველი მიმოწერების ნახვა','purchase-chat-inbox-more','soft')+'</div>':'');
 }
 function inboxRows(list,search){
  if(!list.length&&search)return '<section class="se-chat-empty"><h2>მსგავსი მიმოწერა არ მოიძებნა</h2><p>სცადე სხვა სახელი ან კოდი.</p></section>';
  if(!list.length)return '<section class="se-chat-empty"><h2>მიმოწერა ჯერ არ გაქვს</h2><p>შესაფერისი ნივთის გვერდზე აირჩიე „შეძენის განხილვა“.</p>'+btn('კატეგორიების ნახვა','route:categories')+'</section>';
  return '<ul class="se-chat-threads">'+list.filter(t=>uuid.test(t?.id||'')).map(t=>{
   const p=t.product||{},time=date(t.latestMessage?.createdAt||t.updatedAt||t.createdAt),price=money(p.price,p.currency);
   const last=t.latestMessage?.text||'ელოდება პირველ შეტყობინებას';
   return '<li><a href="#/purchase-chat?id='+s(t.id)+'">'+(image(p.image,'','se-chat-thumbnail',t.id)||'<span class="se-chat-thumbnail placeholder" aria-hidden="true"></span>')+
    '<span class="se-chat-thread-copy"><strong>'+s(p.title||'პროდუქტი')+'</strong>'+(t.unread?'<b class="se-purchase-unread-label">წაუკითხავი</b>':'')+
    '<small>'+s([p.itemCount?('პოზიციები: '+p.itemCount):p.quantity?('რაოდენობა: '+p.quantity):'',price,time].filter(Boolean).join(' · '))+'</small><span class="se-chat-thread-preview">'+s(last)+'</span></span><span class="se-chat-thread-arrow" aria-hidden="true">›</span></a>'+
    participantList(t.participants)+'</li>';
  }).join('')+'</ul>';
 }
 const scalar=value=>typeof value==='string'||typeof value==='number'?String(value).trim():'';
 function facts(details){
  const out=[];
  for(const [key,label] of [['size','ზომა'],['weight','წონა'],['color','ფერი']]){
   const val=details?.[key],display=(key==='weight'&&typeof details?.weightGrams==='number'&&Number.isFinite(details.weightGrams)?details.weightGrams+' გ':'')||scalar(val)||
    (val&&typeof val==='object'&&!Array.isArray(val)?[scalar(val.value),scalar(val.unit)].filter(Boolean).join(' '):'');
   if(display)out.push([label,display]);
  }
  return out;
 }
 function selectionRows(entries){
  return Array.isArray(entries)?entries.slice(0,20).flatMap(e=>{
   const label=scalar(e?.label)||scalar(e?.groupId), value=scalar(e?.valueId);
   return label&&value?[[label,value]]:[];
  }):[];
 }
 function keyValues(entries){
  return entries.length?'<dl>'+entries.map(([key,value])=>'<div><dt>'+s(key)+'</dt><dd>'+s(value)+'</dd></div>').join('')+'</dl>':'';
 }
 function snapshot(p={},chatId,index=0){
  const heading='se-chat-product-title'+(index?'-'+index:'');
  const photoPaths=[...new Set([p.image,...(Array.isArray(p.images)?p.images:[])])].slice(0,8);
  const photos=photoPaths.map((x,i)=>image(x,(p.title||'პროდუქტი')+' — ფოტო '+(i+1),'se-chat-thumbnail',chatId)).join('');
  const chosen=selectionRows(p.selected),attrs=facts({...p.details,weightGrams:p.details?.weightGrams??p.weightGrams}),price=money(p.price,p.currency);
  const codes=[['ვარიანტის ID',p.variantId],['SKU',p.sku],['ბრენდი',p.brand],['კატეგორია',p.categoryLabel]].flatMap(([label,value])=>scalar(value)?[[label,scalar(value)]]:[]);
  const specs=Array.isArray(p.details?.specs)?p.details.specs.slice(0,20).flatMap(x=>{
   if(Array.isArray(x)&&scalar(x[0])&&scalar(x[1]))return [[scalar(x[0]),scalar(x[1])]];
   if(scalar(x?.label)&&scalar(x?.value))return [[scalar(x.label),scalar(x.value)]];
   return [];
  }):Object.entries(p.details?.specs||{}).slice(0,20).flatMap(([k,v])=>scalar(v)?[[k,scalar(v)]]:[]);
  const variants=Array.isArray(p.variants)?p.variants.slice(0,40):[];
  const seen=new Set(),details=[...attrs,...codes,...specs].filter(([key])=>{
   const id=key.trim().toLowerCase().replace(/^(color|colour)$/,'ფერი').replace(/^weight$/,'წონა').replace(/^size$/,'ზომა');
   if(seen.has(id))return false;
   seen.add(id);return true;
  });
  const units=Number(p.quantity),unitPrice=Number(p.price);
  return '<section class="se-chat-product" aria-labelledby="'+heading+'"><div class="se-chat-product-main">'+
   (image(p.image,'','se-chat-thumbnail',chatId)||'<span class="se-chat-thumbnail placeholder" aria-hidden="true"></span>')+
   '<div><h2 id="'+heading+'">'+s(p.title||'პროდუქტი')+'</h2>'+
   '<div class="se-order-product-meta"><span><strong>'+s(price||'ფასი დასაზუსტებელია')+'</strong>'+(price?' / ერთეული':'')+'</span>'+
   (Number.isSafeInteger(units)&&units>0?'<span>რაოდენობა: <b>'+s(units)+'</b></span>':'')+'</div>'+
   (index&&price&&units>0?'<p>პოზიციის ჯამი: <b>'+s(money(unitPrice*units,p.currency))+'</b></p>':'')+'</div></div>'+
   (chosen.length?'<h3>არჩეული ვარიანტი</h3>'+keyValues(chosen):'')+
   '<details class="se-order-product-details"><summary>პროდუქტის მონაცემები და ფოტოები</summary>'+
    (p.description?'<p>'+s(p.description)+'</p>':'')+keyValues([...details,...(scalar(p.itemId||p.id)?[['პროდუქტის ID',scalar(p.itemId||p.id)]]:[])])+
    (photos?'<div class="se-chat-photos">'+photos+'</div>':'')+
    (variants.length?'<details><summary>პროდუქტის სხვა ვარიანტები</summary><ul>'+variants.map(v=>{
      const labels=Array.isArray(v.options)?v.options.flatMap(e=>Array.isArray(e)&&scalar(e[1])?[scalar(e[1])]:scalar(e?.valueId)?[scalar(e.valueId)]:[]):
        Object.values(v.options||{}).flatMap(x=>scalar(x)?[scalar(x)]:[]);
      return '<li>'+s([...labels,money(v.price,v.currency||p.currency)].filter(Boolean).join(' · ')||'ვარიანტი')+'</li>';
    }).join('')+'</ul></details>':'')+'</details></section>';
 }
 function inquirySnapshot(thread){
  if(!Array.isArray(thread.items)||thread.items.length<2)return snapshot(thread.product,thread.id);
  return '<section class="se-chat-group" aria-labelledby="se-chat-group-title"><header><h2 id="se-chat-group-title">ერთი მაღაზიის შეკვეთა</h2>'+
   '<p>'+s(thread.items.length)+' პოზიცია · ნივთების ჯამი: <strong>'+s(money(thread.subtotal,thread.product?.currency))+'</strong></p></header>'+
   thread.items.map((line,i)=>snapshot(line,thread.id,i+1)).join('')+'</section>';
 }
 const purchaseStages=[
  ['requested','მოთხოვნა გაგზავნილია'],['awaiting_payment','გადახდის მოლოდინში'],['paid','გადახდა დადასტურებულია'],
  ['preparing','მზადდება'],['shipped','გაგზავნილია'],['delivered','მიღება დადასტურებულია']
 ];
 const purchaseActions={awaiting_payment:'მოთხოვნის მიღება',paid:'გადახდის ხელით დადასტურება',preparing:'მომზადების დაწყება',shipped:'გაგზავნილად მონიშვნა',delivered:'მიღების დადასტურება'};
 const purchaseConfirm={
  awaiting_payment:'დაადასტურე, რომ შესყიდვის მოთხოვნას იღებ.',paid:'დაადასტურე მხოლოდ თუ თანხა უკვე მიიღე. ეს ღილაკი თანხას არ ჩამოჭრის და გადახდას არ ამუშავებს.',
  preparing:'მონიშნე, რომ ნივთის მომზადება დაიწყე.',shipped:'დაადასტურე მხოლოდ თუ ნივთი უკვე გაგზავნე.',
  delivered:'დაადასტურე მხოლოდ თუ ნივთი უკვე მიიღე. ჩანაწერი გამოჩნდება შენს შეკვეთებში.'
 };
 const actionNote={cancel:'მიუთითე შეკვეთის გაუქმების მიზეზი.',return:'მიუთითე ნივთის დაბრუნების მიზეზი.'};
 const requestNames={cancel:'გაუქმება',return:'დაბრუნება'};
 const requestStatuses={pending:'განხილვაშია',approved:'დამტკიცებულია',rejected:'უარყოფილია'};
 const dateOnly=new Intl.DateTimeFormat('ka',{dateStyle:'medium',timeZone:'UTC'});
 const safeDateOnly=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(Date.parse(value))?dateOnly.format(new Date(value)):'';
 const usesTerms=t=>t.orderTools&&(t.product?.termsVersion===2||t.proposal||t.canOfferTerms);
 function allowedOrderAction(t,kind){
  return kind==='terms'?t.canOfferTerms===true:
   kind==='line-return'?t.canCreatePartialReturn===true&&returnLines(t).some(row=>row.remaining>0):
   kind==='complaint'?t.canCreateComplaint===true:kind==='complaint-review'?t.canReviewComplaint===true:
   kind==='quote'?t.nextMilestone==='awaiting_payment'&&!usesTerms(t):kind==='shipment'?t.nextMilestone==='shipped':
   kind==='cancel'?t.canCancel===true:kind==='return'?t.canReturn===true:
   kind==='renew'?t.canRenewHold===true:kind==='resolve-cancel'?t.canResolveCancellation===true:
   kind==='resolve-return'?t.canResolveReturn===true:false;
 }
 function dataRow(label,value){
  return value!==''&&value!=null?'<div><dt>'+s(label)+'</dt><dd>'+s(value)+'</dd></div>':'';
 }
 function shipmentRows(sh){
  if(!sh)return '';
  const link=api.purchaseTrackingLink?.(sh.trackingUrl)||'';
  return dataRow('გადამზიდავი',sh.carrier)+dataRow('გზავნილის ნომერი',sh.tracking)+dataRow('სავარაუდო მიწოდება',safeDateOnly(sh.eta))+
   (link?'<div><dt>გზავნილის თვალყურის დევნება</dt><dd>'+link+'</dd></div>':'');
 }
 const deliveryNames={courier:'კურიერი',post:'ფოსტა',express:'ექსპრესი',pickup:'ადგილზე გატანა'};
 const storeCreditRow=q=>Number(q?.storeCreditDiscount)>0?dataRow('მაღაზიის კრედიტი','−'+money(q.storeCreditDiscount,q.currency)):'';
 const couponRow=q=>q?.couponCode&&Number(q.couponDiscount)>0?dataRow('ფასდაკლება ('+q.couponCode+')','−'+money(q.couponDiscount,q.currency)):'';
 function orderRecord(t){
  if(!t.quote||t.proposal?.buyerConfirmedAt){
   const sh=t.shipment;
   return sh?'<section class="se-chat-record"><h3>გზავნილის თვალყურის დევნება</h3><dl>'+shipmentRows(sh)+'</dl></section>':'';
  }
  const p=t.product||{},q=t.quote,sh=t.shipment,a=t.agreement||{};
  const variants=selectionRows(p.selected).map(([label,value])=>label+': '+value).join(' · ');
  const paid=['paid','preparing','shipped','delivered'].includes(t.milestone);
  return '<details open class="se-chat-record se-chat-agreement-pinned"><summary><strong>შეკვეთის შეთანხმება · '+s(money(q.total,q.currency))+'</strong></summary>'+
   '<p>ფასი და რაოდენობა ინახება შეთანხმების დროს და კატალოგის ცვლილებით არ იცვლება.</p><dl>'+
   (t.items?dataRow('პოზიციების რაოდენობა',t.items.length):dataRow('ნივთი',p.title)+dataRow('ვარიანტი',variants))+dataRow('რაოდენობა',p.quantity)+
   dataRow('ნივთების ფასი',money(q.subtotal,q.currency))+dataRow('მიწოდების ღირებულება',money(q.shippingFee,q.currency))+couponRow(q)+storeCreditRow(q)+dataRow('ჯამი',money(q.total,q.currency))+
   dataRow('მიწოდების ადგილი',[a.city,a.country].filter(Boolean).join(', '))+dataRow('მიწოდების მეთოდი',deliveryNames[a.method])+dataRow('პირობები',a.conditions)+
   dataRow('შეთანხმებული მიწოდება',[safeDateOnly(a.etaEarliest),a.etaLatest===a.etaEarliest?'':safeDateOnly(a.etaLatest)].filter(Boolean).join(' – '))+
   dataRow('გადახდა',paid?'ხელით დადასტურებულია':'დადასტურების მოლოდინში')+
   shipmentRows(sh)+'</dl></details>';
 }
 function termsCard(t){
  const p=t.proposal;
  if(!p||!uuid.test(p.revision||'')||!p.quote||!p.terms)return '';
  const q=p.quote,a=p.terms;
  const lines=Array.isArray(p.items)?p.items:[];
  return '<section class="se-chat-record se-chat-order-tools"><h3 id="se-order-terms-title" tabindex="-1">შეკვეთის საბოლოო პირობები</h3><ul>'+lines.map(row=>
   '<li>'+s(row.title||'პროდუქტი')+' · '+s(row.quantity)+' × '+s(money(row.price,row.currency))+
   (selectionRows(row.selected).length?' · '+s(selectionRows(row.selected).map(x=>x.join(': ')).join(', ')):'')+'</li>').join('')+'</ul><dl>'+
   dataRow('ნივთების ფასი',money(q.subtotal,q.currency))+dataRow('მიწოდება',money(q.shippingFee,q.currency))+couponRow(q)+storeCreditRow(q)+dataRow('სულ',money(q.total,q.currency))+
   dataRow('მიწოდების ადგილი',[a.city,a.country].filter(Boolean).join(', '))+dataRow('მეთოდი',deliveryNames[a.method])+dataRow('პირობები',a.conditions)+
   dataRow('მიწოდების ვადა',[safeDateOnly(a.etaEarliest),a.etaLatest===a.etaEarliest?'':safeDateOnly(a.etaLatest)].filter(Boolean).join(' – '))+
   dataRow('გაგზავნის ბოლო დღე',safeDateOnly(a.dispatchBy))+
   dataRow('გამყიდველის საგარანტიო პირობები',p.warranty||'გამყიდველს საგარანტიო პირობები არ მიუთითებია')+dataRow('გადახდის პირობები',a.paymentTerms)+dataRow('გამყიდველმა დაადასტურა',date(p.sellerConfirmedAt))+
   dataRow('მყიდველი',p.buyerConfirmedAt?'დაადასტურა: '+date(p.buyerConfirmedAt):'დადასტურების მოლოდინშია')+'</dl>'+
   (t.canConfirmTerms?btn('ვეთანხმები ამ პირობებს','purchase-chat-confirm-terms'):'')+'</section>';
 }
 function returnLines(t){
  return (Array.isArray(t.items)?t.items:[]).map((x,line)=>{
   const count=(t.partialReturns||[]).filter(r=>r.line===line&&r.status!=='rejected').reduce((n,r)=>n+Number(r.quantity||0),0);
   return {line,title:x.title,variant:selectionRows(x.selected).map(v=>v.join(': ')).join(' · '),remaining:Math.max(0,Number(x.quantity||0)-count)};
  });
 }
 function partialCards(t){
  const lines=returnLines(t);
  return (t.partialReturns||[]).map(r=>'<section class="se-chat-request"><h3>ნაწილობრივი დაბრუნება · '+s(requestStatuses[r.status])+'</h3>'+
   '<p>'+s([lines[r.line]?.title||'ნივთი',lines[r.line]?.variant].filter(Boolean).join(' · '))+' · '+s(r.quantity)+' ერთეული</p><p>'+s(r.reason)+'</p>'+
   (r.status==='pending'&&t.canReviewPartialReturn&&uuid.test(r.id||'')?'<div class="se-chat-order-actions">'+btn('დამტკიცება','purchase-chat-line-review:'+r.id+':approved')+
     btn('უარყოფა','purchase-chat-line-review:'+r.id+':rejected','soft')+'</div>':'')+'</section>').join('');
 }
 function complaintCard(t){
  const c=t.complaint;
  if(!c||!uuid.test(c.id||'')||!uuid.test(t.id||''))return '';
  return '<section class="se-chat-request se-chat-order-tools"><h3>შეკვეთის საჩივარი · '+(c.reviewedAt?'განხილულია':'განხილვის მოლოდინშია')+'</h3>'+
   '<p>ჩანს მხოლოდ მყიდველისა და დამფუძნებლისთვის.</p><p>'+s(c.reason)+'</p>'+
   (c.hasPhoto?'<img class="se-chat-complaint-photo" loading="lazy" decoding="async" src="'+s(endpoint+'/media?id='+t.id+'&complaint='+c.id)+'" alt="საჩივარზე თანდართული ფოტო">':'')+
   (c.resolution?'<p><strong>პასუხი: </strong>'+s(c.resolution)+'</p>':'')+
   (t.canReviewComplaint?btn('საჩივარზე პასუხი','purchase-chat-order-open:complaint-review'):'')+'</section>';
 }
 async function evidencePng(file){
  if(!file?.size||file.size>8000000||!/^image\/(?:png|jpeg|webp)$/.test(file.type))throw Error('purchase_complaint_invalid_photo');
  const bitmap=await createImageBitmap(file);
  try{
   for(const max of [720,540,400,300,220]){
    const canvas=document.createElement('canvas'),ratio=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    const png=canvas.toDataURL('image/png').split(',')[1];
    if(png&&png.length<175000)return png;
   }
   throw Error('purchase_complaint_invalid_photo');
  }finally{bitmap.close();}
 }
 function holdRecord(t){
  if(!t.holdExpiresAt)return '';
  const deadline=date(t.holdExpiresAt),expired=t.holdState==='expired'||(t.milestone==='awaiting_payment'&&Date.parse(t.holdExpiresAt)<=Date.now());
  if(expired)return '<p class="se-chat-hold is-expired" role="status">დაჯავშნის ვადა ამოიწურა. ნივთი აღარ არის დაცული.</p>';
  if(t.milestone!=='awaiting_payment')return '';
  return '<p class="se-chat-hold" role="status">ნივთი დაჯავშნილია'+(deadline?' · '+s(deadline)+'-მდე':'')+'.</p>';
 }
 function requestCard(kind,entry,resolve){
  if(!entry||!Object.hasOwn(requestStatuses,entry.status))return '';
  return '<section class="se-chat-request"><h3>'+s(requestNames[kind])+' · '+s(requestStatuses[entry.status])+'</h3>'+
   (entry.reason?'<p>'+s(entry.reason)+'</p>':'')+(entry.requestedAt?'<small>'+s(date(entry.requestedAt))+'</small>':'')+
   (resolve?'<div class="se-chat-order-actions">'+btn('დამტკიცება','purchase-chat-resolution:'+kind+':approved')+btn('უარყოფა','purchase-chat-resolution:'+kind+':rejected','soft')+'</div>':'')+'</section>';
 }
 function orderForm(c,kind){
  const d=c.orderDraft||{};
  const field=(key,label,type,attrs='')=>'<label>'+s(label)+'<input name="'+s(key)+'" type="'+type+'" value="'+s(d[key]??'')+'" '+attrs+'></label>';
  let fields='';
  if(['quote','terms'].includes(kind))fields=field('shippingFee','მიწოდების ღირებულება ('+(c.data?.thread?.product?.currency||'GBP')+')','number','min="0" max="1000000" step="0.01" required')+'<small>თუ მიწოდება უფასოა, მიუთითე 0. პირობები დადასტურების შემდეგ აღარ შეიცვლება.</small>';
  if(['quote','terms'].includes(kind))fields+=field('city','მიწოდების ქალაქი','text','maxlength="100"'+(kind==='terms'?' required':''))+field('country','ქვეყნის კოდი','text','pattern="[A-Za-z]{2}" maxlength="2" placeholder="GE"'+(kind==='terms'?' required':''))+
   '<label>მეთოდი<select name="method"'+(kind==='terms'?' required':'')+'><option value="">არ არის მითითებული</option>'+Object.entries(deliveryNames).map(([v,name])=>'<option value="'+s(v)+'"'+(d.method===v?' selected':'')+'>'+s(name)+'</option>').join('')+'</select></label>'+
   field('conditions','მიწოდების პირობები','text','maxlength="500"')+field('etaEarliest','სავარაუდო მიწოდება: პირველი დღე','date',kind==='terms'?'required':'')+field('etaLatest','სავარაუდო მიწოდება: ბოლო დღე','date',kind==='terms'?'required':'')+(kind==='terms'?field('dispatchBy','გაგზავნის ბოლო დღე (არასავალდებულო, თბილისის დრო)','date'):'');
  if(kind==='terms')fields+=field('paymentTerms','გადახდის პირობები','text','maxlength="500" required')+'<small>არ ჩაწერო ბარათის მონაცემები ან პაროლი. პირობების ცვლილების შემდეგ მყიდველი ახალ შეთავაზებას დაადასტურებს.</small>';
  if(kind==='terms')fields+=field('replyDueAt','პასუხის სასურველი ვადა (არჩევითი)','datetime-local')+field('offerExpiresAt','შეთავაზების მოქმედების ვადა (არჩევითი)','datetime-local')+'<small>პასუხის ვადა შეკვეთას არ აუქმებს. მხოლოდ მოქმედების ვადის გასვლა უშლის ხელს ახალი დადასტურების მიღებას.</small>';
  if(kind==='terms'&&c.data?.thread?.product?.currency==='GEL'){
   fields+=field('couponCode','კუპონის კოდი (სურვილისამებრ)','text','maxlength="32" autocomplete="off" autocapitalize="characters" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{2,31}"')+
    '<label class="se-coupon-opt-in"><input name="sellerCouponOptIn" type="checkbox" value="yes"'+(d.sellerCouponOptIn==='yes'?' checked':'')+'> ამ შეთავაზებაზე ფასდაკლებას მაღაზია ფარავს</label>'+
    field('storeCredit','მაღაზიის კრედიტი ₾ (არჩევითი)','number','min="0" max="1000000" step="0.01"')+
    '<small>აირჩიე ან კუპონი, ან ამ მაღაზიაში არსებული მყიდველის კრედიტი. კრედიტი ჩამოიჭრება მხოლოდ მყიდველის დადასტურების შემდეგ. საიტი რეალურ თანხას არ ამუშავებს.</small>';
  }
  if(kind==='terms')fields+=window.ShopEasyGrowth?.quoteHints?.(c.data.thread)||'';
  if(kind==='line-return'){
   const lines=returnLines(c.data.thread).filter(row=>row.remaining>0);
   const max=lines.find(row=>String(row.line)===(d.line??String(lines[0]?.line)))?.remaining||1;
   fields='<label>დასაბრუნებელი პოზიცია<select name="line" required>'+lines.map(row=>'<option value="'+s(row.line)+'"'+(String(row.line)===d.line?' selected':'')+'>'+s([row.title,row.variant,'დარჩენილია '+row.remaining].filter(Boolean).join(' · '))+'</option>').join('')+'</select></label>'+
    field('quantity','დასაბრუნებელი რაოდენობა','number','min="1" step="1" max="'+s(max)+'" required')+'<label>დაბრუნების მიზეზი<textarea name="reason" maxlength="500" rows="3" required>'+s(d.reason||'')+'</textarea></label>';
  }
  if(kind==='complaint')fields='<label>აღწერე პრობლემა<textarea name="reason" maxlength="1200" rows="4" required>'+s(d.reason||'')+'</textarea></label>'+
   '<label>თანდართული ფოტო (სურვილისამებრ)<input name="photo" type="file" accept="image/png,image/jpeg,image/webp"></label><small>ფოტოს მხოლოდ შენ და დამფუძნებელი ნახავთ.</small>';
  if(kind==='complaint-review')fields='<label>პასუხი მყიდველს<textarea name="resolution" maxlength="700" rows="4" required>'+s(d.resolution||'')+'</textarea></label>';
  if(kind==='shipment')fields=field('carrier','გადამზიდავი','text','maxlength="80" required')+
   field('tracking','გზავნილის ნომერი','text','maxlength="100"')+
   field('trackingUrl','გადამზიდავის ბმული','url','maxlength="1500" placeholder="https://"')+
   '<small>საკმარისია გზავნილის ნომერი ან გადამზიდავის ბმული. შეგიძლია ორივეს მითითებაც.</small>'+field('eta','სავარაუდო მიწოდება (არასავალდებულო)','date');
  if(kind==='cancel'||kind==='return')fields='<label>'+s(actionNote[kind])+'<textarea name="reason" rows="3" maxlength="500" required>'+s(d.reason||'')+'</textarea></label>';
  return '<form class="se-chat-order-form" id="seChatOrderForm" data-kind="'+s(kind)+'">'+fields+
   '<div class="se-chat-order-actions"><button type="submit" class="se-chat-button main"'+(c.send?' disabled':'')+'>დადასტურება</button>'+btn('ფორმის დახურვა','purchase-chat-order-form-close','soft')+'</div></form>';
 }
 function milestonePanel(c){
  const t=c.data?.thread||{},ix=purchaseStages.findIndex(([state])=>state===t.milestone);if(ix<0)return '';
  const next=Object.hasOwn(purchaseActions,t.nextMilestone)?t.nextMilestone:'';
  const isExpired=t.milestone==='awaiting_payment'&&(t.holdState==='expired'||(t.holdExpiresAt&&Date.parse(t.holdExpiresAt)<=Date.now()));
  const stage=(isExpired||t.cancellation?.status==='approved'||(usesTerms(t)&&next==='awaiting_payment'))?'':next;
  const formKind=allowedOrderAction(t,c.orderForm)?c.orderForm:'';
  const cancelled=t.cancellation?.status==='approved';
  return '<section class="se-chat-milestones" aria-labelledby="se-chat-milestone-title"><header><h2 id="se-chat-milestone-title" tabindex="-1">შეკვეთის ეტაპები</h2>'+
   '<small>'+(cancelled?'გაუქმებულია':'ეტაპი '+(ix+1)+' / '+purchaseStages.length)+'</small></header>'+
   '<ol class="se-order-timeline">'+purchaseStages.map(([id,label],i)=>'<li'+(!cancelled&&i===ix?' aria-current="step"':'')+
    ' data-step="'+(i<ix?'done':i===ix&&!cancelled?'active':'later')+'"><span aria-hidden="true">'+(i<ix?'✓':i+1)+'</span>'+s(label)+'</li>').join('')+'</ol>'+
   holdRecord(t)+termsCard(t)+orderRecord(t)+
   '<div class="se-chat-order-actions">'+
   (stage?'<button type="button" class="se-chat-button main" data-act="purchase-chat-milestone" data-milestone="'+s(stage)+'"'+(c.send?' disabled':'')+'>'+s(purchaseActions[stage])+'</button>':'')+
   (t.canOfferTerms===true?btn(t.proposal?'პირობების შეცვლა':'პირობების გაგზავნა','purchase-chat-order-open:terms'):'')+
   (allowedOrderAction(t,'line-return')?btn('ზოგი ნივთის დაბრუნება','purchase-chat-order-open:line-return','soft'):'')+
   (t.canCreateComplaint===true?btn('შეკვეთაზე საჩივარი','purchase-chat-order-open:complaint','soft'):'')+
   (t.canRenewHold===true?btn('ჯავშნის განახლება','purchase-chat-order-renew'):'')+(t.canCancel===true?btn('გაუქმება','purchase-chat-order-open:cancel','soft'):'')+
   (t.canReturn===true?btn('დაბრუნების მოთხოვნა','purchase-chat-order-open:return','soft'):'')+'</div>'+
   (formKind?orderForm(c,formKind):'')+(c.milestoneError?'<p role="alert">'+s(c.milestoneError)+'</p>':'')+
   requestCard('cancel',t.cancellation,t.canResolveCancellation===true)+requestCard('return',t.returnRequest,t.canResolveReturn===true)+partialCards(t)+complaintCard(t)+'</section>';
 }
 function openOrderForm(c,kind){
  if(!alive(c)||c.send||!allowedOrderAction(c.data?.thread||{},kind))return;
  c.orderForm=kind;c.orderDraft=kind==='terms'?{shippingFee:c.data.thread.proposal?.quote?.shippingFee??'0',couponCode:c.data.thread.proposal?.quote?.couponCode||'',storeCredit:c.data.thread.proposal?.quote?.storeCreditDiscount||'',...c.data.thread.proposal?.terms}:kind==='quote'?{shippingFee:'0'}:kind==='line-return'?{quantity:'1'}:{};
  c.orderNonce=typeof crypto.randomUUID==='function'?crypto.randomUUID():'';c.milestoneError='';sync(c);
  const field=document.querySelector('#seChatOrderForm :is(input,textarea,select)');
  field?.scrollIntoView({block:'nearest'});
  field?.focus({preventScroll:true});
 }
 async function mutateOrder(c,body,button,confirmation){
  if(!alive(c)||c.send||!confirm(confirmation))return;
  const previous=c.request;c.request=null;previous?.abort();
  const control=new AbortController();c.send=control;c.milestoneError='';if(button)button.disabled=true;
  const timeout=setTimeout(()=>control.abort(),10000);
  try{
   const data=await request({body:{...body,id:c.id},signal:control.signal});
   if(!alive(c))return;
   if(data.thread?.id!==c.id)throw Error('request_failed');
   c.data=data;c.error='';c.orderForm='';c.orderDraft={};
   window.dispatchEvent(new Event('eshop-purchase-milestone-changed'));api.purchaseWorklistChanged?.();
  }catch(e){if(alive(c)){c.milestoneError=e.name==='AbortError'?'დადასტურების პასუხი ვერ მივიღეთ. გადაამოწმე სტატუსი განახლების შემდეგ.':Object.hasOwn(failures,e.message)?explain(e.message):'ეტაპი ვერ განახლდა. გადაამოწმე სტატუსი და სცადე ხელახლა.';}}
  finally{
   clearTimeout(timeout);
   if(alive(c)&&c.send===control){c.send=null;sync(c,{forceBottom:!c.milestoneError});later(c);if(c.milestoneError)void load(c);else document.getElementById('se-chat-milestone-title')?.focus({preventScroll:true});}
  }
 }
 function advanceMilestone(c,button){
  const next=c.data?.thread?.nextMilestone;
  if(!alive(c)||c.send||!Object.hasOwn(purchaseActions,next)||button.dataset.milestone!==next)return;
  if(next==='awaiting_payment')return openOrderForm(c,'quote');
  if(next==='shipped')return openOrderForm(c,'shipment');
  void mutateOrder(c,{action:'milestone',status:next},button,purchaseConfirm[next]);
 }
 function messageRows(messages){
  if(!Array.isArray(messages)||!messages.length)return '<p class="se-chat-quiet">დაიწყე საუბარი პროდუქტზე კითხვით.</p>';
  return messages.map(m=>{
   const system=m.role==='system',label=system?'სტატუსის ცვლილება':Object.hasOwn(roles,m.role)?roles[m.role]:'მონაწილე';
   return '<article class="se-chat-message'+(system?' se-chat-system':m.mine?' mine':'')+'"><header><strong>'+s(label)+(m.mine?' (შენ)':'')+
    '</strong><small>'+s(date(m.createdAt))+'</small></header><p>'+s(m.text)+'</p></article>';
  }).join('');
 }
 function composer(c,closed){
  if(closed)return status('საუბარი დახურულია.');
  return '<form id="sePurchaseChatComposer" class="se-chat-compose"><label for="sePurchaseChatText">შეტყობინება</label>'+
   '<textarea id="sePurchaseChatText" name="message" rows="2" required maxlength="1500" placeholder="დაწერე შეკითხვა ან პასუხი…"'+(c.send?' readonly':'')+'>'+s(c.draft||'')+'</textarea>'+
   (c.data?.thread?.participants?.some(p=>p.mine&&p.roles?.includes('seller'))?'<div data-shop-seller-replies></div>':'')+
   '<div class="se-order-composer-actions"><small>ნუ გააზიარებ ბარათის ნომერს ან პაროლს.</small><button type="submit" class="se-chat-button main"'+(c.send?' disabled':'')+'>გაგზავნა</button></div>'+
   '<p class="se-chat-compose-status" role="status"></p></form>';
 }
 const stageHints={
  requested:'გამყიდველთან დააზუსტე შეკვეთის პირობები და მიწოდება.',
  awaiting_payment:'გადაამოწმე შეთანხმებული პირობები. გადახდა საიტზე არ ხდება.',
  paid:'გადახდა ხელით დადასტურდა. შემდეგი ეტაპი ნივთის მომზადებაა.',
  preparing:'გამყიდველი ამზადებს ნივთს გასაგზავნად ან გასატანად.',
  shipped:'გადაამოწმე გზავნილის ინფორმაცია და მიღების შემდეგ დაადასტურე.',
  delivered:'ნივთის მიღება დადასტურებულია.'
 };
 function orderOverview(t){
  const progress=t.cancellation?.status==='approved'?'გაუქმებულია':purchaseStages.find(([key])=>key===t.milestone)?.[1]||'სტატუსი მოწმდება';
  const hint=t.cancellation?.status==='approved'?'შეთანხმება და მიმოწერის ისტორია ამ გვერდზე რჩება.':
   t.canConfirmTerms?'გადაამოწმე გამყიდველის შეთავაზება და დაადასტურე, თუ პირობებს ეთანხმები.':
   t.canOfferTerms&&!t.proposal?'შეგიძლია მყიდველს გაუგზავნო ფასი და მიწოდების პირობები.':stageHints[t.milestone]||'შეკვეთის პირობები დააზუსტე მიმოწერაში.';
  const p=t.product||{},quote=t.quote;
  const knownQuantity=Number.isSafeInteger(Number(p.quantity))&&Number(p.quantity)>0;
  const base=t.items?.length>1?t.subtotal:knownQuantity&&money(p.price,p.currency)?Number(p.price)*Number(p.quantity):null;
  const subtotal=money(quote?.subtotal??base,quote?.currency||p.currency);
  const shipping=quote?money(quote.shippingFee,quote.currency):'';
  const total=quote?money(quote.total,quote.currency):'';
  return '<section class="se-order-hero" aria-label="შეკვეთის მიმოხილვა">'+
   '<div class="se-order-hero-top"><span class="se-order-privacy">კერძო მიმოწერა</span>'+
   '<strong role="status">'+s(progress)+'</strong><p>'+s(hint)+'</p></div>'+
   '<dl class="se-order-totals">'+dataRow('ნივთების ფასი',subtotal||'დასაზუსტებელია')+dataRow('მიწოდება',shipping||'დასაზუსტებელია')+
   (total?dataRow('შეთანხმებული ჯამი',total):'')+'</dl>'+
   (t.canConfirmTerms?btn('შეთავაზების ნახვა','purchase-chat-jump:terms','soft'):'')+
   '<small class="se-order-payment-note">გადახდა ამ გვერდზე არ ხდება.</small></section>';
 }
 function routeView(room){
  const title=room?'შეძენის განხილვა':'შეძენის მიმოწერა',ctx=current();
  if(window.ShopEasyAccountLoading)return shell(title,status('ანგარიში მოწმდება…'),room);
  if(!ctx)return shell(title,'<section class="se-chat-empty"><h2>შედი ანგარიშში</h2><p>საუბრები მხოლოდ მონაწილეებისთვის ჩანს.</p>'+btn('შესვლა','purchase-chat-login')+'</section>',room);
  if(room&&!uuid.test(ctx.id||''))return shell(title,status(explain('purchase_chat_not_found'))+btn('მიმოწერის სია','route:purchase-chats'),true);
  if(active?.key!==ctx.key){
   stop();active={...ctx,failures:0,timer:null,request:null,send:null,data:null,error:'',draft:'',stamp:'',older:[],before:null,olderBusy:false,olderPaged:false,inboxOlder:[],inboxCursor:null,inboxPaged:false,inboxAbort:null,search:'',searchDraft:''};
   const c=active;queueMicrotask(()=>{if(alive(c))load(c);});
  }
  const c=active;
  if(!c.data)return shell(title,intro+(room?'':inboxSearch(c))+(c.error?status(explain(c.error))+
   (errorType(c.error)==='unauthorized'?btn('შესვლა','purchase-chat-login'):terminal.has(errorType(c.error))?btn('მიმოწერის სია','route:purchase-chats'):btn('ხელახლა ცდა','purchase-chat-retry')):status('მიმოწერა იტვირთება…')),room);
  if(!room)return shell(title,intro+inboxSearch(c)+'<div class="se-chat-inbox" data-chat-inbox>'+inboxMarkup(c)+'</div><p class="se-chat-sync" role="status">'+s(c.error?explain(c.error):'')+'</p>');
  const thread=c.data.thread||{};
  return shell(title,'<div data-order-overview>'+orderOverview(thread)+'</div>'+
   '<nav class="se-order-jumps" aria-label="შეკვეთის განყოფილებები">'+
   btn('ნივთები','purchase-chat-jump:product','soft')+btn('ეტაპები','purchase-chat-jump:steps','soft')+btn('მიწოდება','purchase-chat-jump:delivery','soft')+btn('მიმოწერა','purchase-chat-jump:messages','soft')+'</nav>'+
   '<section class="se-order-products" aria-labelledby="se-order-products-title"><h2 id="se-order-products-title" tabindex="-1">შერჩეული ნივთები</h2>'+inquirySnapshot(thread)+'</section>'+
   '<div data-chat-milestone>'+milestonePanel(c)+'</div>'+
   '<section class="se-order-logistics" aria-labelledby="se-order-logistics-title"><h2 id="se-order-logistics-title" tabindex="-1">მიწოდება და ადგილზე გატანა</h2><div data-order-logistics></div>'+
   '<p class="se-order-logistics-empty">მიწოდების პირობები დააზუსტე გამყიდველთან.</p></section>'+
   '<section class="se-chat-conversation" aria-labelledby="se-chat-messages-heading"><header><h2 id="se-chat-messages-heading" tabindex="-1">მიმოწერა</h2>'+participantList(thread.participants)+'</header>'+
   '<div class="se-chat-history-actions">'+olderAction(c)+closeButton(c)+'</div><div class="se-chat-messages" data-chat-id="'+s(ctx.id)+'" tabindex="0" aria-label="საუბრის შეტყობინებები">'+messageRows(allMessages(c))+'</div>'+
   '<p class="se-chat-sync" role="status">'+s(c.error?explain(c.error):'')+'</p>'+
   '<div class="se-chat-composer-host">'+composer(c,thread.canReply===false||thread.status==='closed'||errorType(c.error)==='purchase_chat_closed')+'</div></section>',true);
 }
 const olderAction=c=>(c.olderPaged?c.before:c.data?.nextBefore)?btn('ძველი შეტყობინებები','purchase-chat-older','soft'):'';
 function allMessages(c){
  const seen=new Set();
  return [...c.older,...(c.data?.messages||[])].filter(m=>{if(seen.has(m.id))return false;seen.add(m.id);return true;});
 }
 function later(c){
  clearTimeout(c.timer);
  if(!alive(c)||document.visibilityState!=='visible'||terminal.has(errorType(c.error))||(c.route==='purchase-chats'&&(c.inboxPaged||c.inboxAbort)))return;
  c.timer=setTimeout(()=>load(c),Math.min(60_000,12_000*Math.max(1,c.failures)));
 }
 function sync(c,{forceBottom=false,prepend=false}={}){
  if(!alive(c))return;
  if(!c.data){api.render();return;}
  const inbox=c.route==='purchase-chats'?document.querySelector('[data-chat-inbox]'):null;
  const area=c.route==='purchase-chat'?document.querySelector('[data-chat-id="'+s(c.id)+'"]'):null;
  if(!inbox&&!area){
   api.render();
   if(c.route==='purchase-chat'&&c.data)requestAnimationFrame(()=>{
    if(!alive(c))return;
    const target=document.querySelector('[data-chat-id="'+s(c.id)+'"]');
    if(target)target.scrollTop=target.scrollHeight;
   });
   return;
  }
  const content=inbox?inboxMarkup(c):messageRows(allMessages(c));
  if(content!==c.stamp){
   const bottom=area&&(area.scrollHeight-area.scrollTop-area.clientHeight<60),scroll=area?.scrollTop||0,height=area?.scrollHeight||0;
   const focused=inbox?.contains(document.activeElement)?document.activeElement?.getAttribute('href'):null;
   (inbox||area).innerHTML=content;c.stamp=content;
   if(area)area.scrollTop=prepend?scroll+area.scrollHeight-height:forceBottom||bottom?area.scrollHeight:scroll;
   if(focused)[...inbox.querySelectorAll('a')].find(x=>x.getAttribute('href')===focused)?.focus({preventScroll:true});
  }
  const overview=document.querySelector('[data-order-overview]');
  if(overview){
   const html=orderOverview(c.data.thread||{});
   if(html!==c.overviewStamp){
    const focus=overview.contains(document.activeElement);
    overview.innerHTML=html;c.overviewStamp=html;
    if(focus)(overview.querySelector('button')||document.getElementById('se-chat-milestone-title'))?.focus({preventScroll:true});
   }
  }
  const progress=document.querySelector('[data-chat-milestone]');
  if(progress){
   const html=milestonePanel(c);
   if(progress.innerHTML!==html){
    const focus=document.activeElement,focused=progress.contains(focus),field=focused&&focus.form?.id==='seChatOrderForm'&&focus.name;
    const selection=field&&focus.selectionStart!=null?[focus.selectionStart,focus.selectionEnd]:null;
    progress.innerHTML=html;
    const restored=field&&progress.querySelector('form')?.elements.namedItem(field);
    if(focused)(restored||progress.querySelector('button:not(:disabled)')||progress.querySelector('h2'))?.focus({preventScroll:true});
    if(restored&&selection)restored.setSelectionRange?.(...selection);
   }
  }
  const history=document.querySelector('.se-chat-history-actions'),tail=olderAction(c)+closeButton(c);
  if(history&&history.innerHTML!==tail){const focused=history.contains(document.activeElement);history.innerHTML=tail;if(focused)(history.querySelector('button')||area)?.focus({preventScroll:true});}
  const host=document.querySelector('.se-chat-composer-host'),closed=c.data.thread?.canReply===false||errorType(c.error)==='purchase_chat_closed';
  if(host&&closed===Boolean(host.querySelector('form')))host.innerHTML=composer(c,closed);
  const warning=document.querySelector('.se-purchase-chat .se-chat-sync');
  if(warning&&warning.textContent!==(c.error?explain(c.error):''))warning.textContent=c.error?explain(c.error):'';
 }
 async function load(c){
  if(!alive(c)||c.request||c.send||document.visibilityState!=='visible'||(c.route==='purchase-chats'&&(c.inboxPaged||c.inboxAbort)))return;
  if(c.route==='purchase-chat'&&!uuid.test(c.id||''))return;
  const control=new AbortController();c.request=control;
  const timeout=setTimeout(()=>control.abort(),10_000);
  try{
   const data=await request({id:c.id,q:c.search,complaintsOnly:c.complaintsOnly,signal:control.signal});
   if(!alive(c)||c.request!==control)return;
   if(c.route==='purchase-chat'&&(!data.thread||data.thread.id!==c.id||!Array.isArray(data.messages))||
      c.route==='purchase-chats'&&!Array.isArray(data.threads))throw Error('request_failed');
   c.data=data;c.error='';c.failures=0;sync(c);
   if(c.route==='purchase-chat')requestAnimationFrame(()=>requestAnimationFrame(()=>chatRead(c)));
  }catch(e){
   if(!alive(c)||c.request!==control)return;
   c.error=e.name==='AbortError'?'request_failed':e.message;c.failures++;if(terminal.has(errorType(c.error)))c.data=null;sync(c);
  }finally{clearTimeout(timeout);if(alive(c)&&c.request===control){c.request=null;later(c);}}
 }
 async function loadOlder(c,button){
  const before=c?.olderPaged?c.before:c?.data?.nextBefore;
  if(!alive(c)||c.olderBusy||!/^\d{1,20}$/.test(String(before||'')))return;
  c.olderBusy=true;button.disabled=true;
  const control=new AbortController();c.olderAbort=control;
  const timeout=setTimeout(()=>control.abort(),10_000);
  try{
   const data=await request({id:c.id,before,signal:control.signal});
   if(!alive(c)||!Array.isArray(data.messages)||data.thread?.id!==c.id)return;
   c.olderPaged=true;c.before=data.nextBefore||null;
   const known=new Set(c.older.map(m=>m.id));
   c.older=[...data.messages.filter(m=>!known.has(m.id)),...c.older];
   sync(c,{prepend:true});
  }catch(e){if(alive(c))api.toast(explain(e.message));}
  finally{clearTimeout(timeout);if(alive(c))c.olderBusy=false;if(button.isConnected)button.disabled=false;}
 }
 function searchInbox(c,query){
  if(!alive(c)||c.route!=='purchase-chats'||typeof query!=='string')return;
  const q=query.trim().slice(0,120);
  if(q===c.search&&c.data&&!c.inboxPaged&&!c.inboxAbort)return;
  clearTimeout(c.timer);
  const old=c.request;c.request=null;old?.abort();
  const older=c.inboxAbort;c.inboxAbort=null;older?.abort();
  c.search=q;c.searchDraft=q;c.data=null;c.error='';c.stamp='';
  c.inboxOlder=[];c.inboxCursor=null;c.inboxPaged=false;
  api.render();document.getElementById('sePurchaseChatQuery')?.focus({preventScroll:true});void load(c);
 }
 async function loadInboxMore(c,button){
  const cursor=c?.inboxPaged?c.inboxCursor:c?.data?.nextCursor;
  if(!alive(c)||c.route!=='purchase-chats'||c.inboxAbort||!listCursor.test(cursor||''))return;
  clearTimeout(c.timer);
  const old=c.request;c.request=null;old?.abort();
  const control=new AbortController();c.inboxAbort=control;button.disabled=true;
  const timeout=setTimeout(()=>control.abort(),10_000);
  try{
   const data=await request({q:c.search,cursor,complaintsOnly:c.complaintsOnly,signal:control.signal});
   if(!alive(c)||c.inboxAbort!==control)return;
   if(!Array.isArray(data.threads))throw Error('request_failed');
   const known=new Set([...c.data.threads,...c.inboxOlder].map(t=>t.id));
   const added=data.threads.filter(t=>uuid.test(t?.id||'')&&!known.has(t.id)&&known.add(t.id));
   const focused=document.activeElement===button;
   c.inboxOlder=[...c.inboxOlder,...added];c.inboxCursor=data.nextCursor!==cursor&&listCursor.test(data.nextCursor||'')?data.nextCursor:null;
   c.inboxPaged=true;c.error='';sync(c);
   if(focused)document.querySelector(added.length?'[data-chat-inbox] a[href="#/purchase-chat?id='+added[0].id+'"]':'[data-act="purchase-chat-inbox-more"]')?.focus({preventScroll:true});
  }catch(e){if(alive(c)&&c.inboxAbort===control){c.error=e.name==='AbortError'?'request_failed':e.message;if(terminal.has(errorType(c.error)))c.data=null;sync(c);}}
  finally{
   clearTimeout(timeout);
   if(alive(c)&&c.inboxAbort===control){c.inboxAbort=null;later(c);}
   if(button.isConnected)button.disabled=false;
  }
 }
 async function start(intent,button){
  if(!intent||opening||button.disabled||window.ShopEasyAccountLoading)return;
  const campaign=!intent.items&&window.ShopEasyGrowth?.campaign?.(intent.productId);
  if(!api.state.localUserId){keepIntent(intent.items?{type:'cart'}:{...intent,type:'product',...(campaign?{campaign}:{})});api.go('login');return;}
  opening=true;button.disabled=true;
  const origin=location.hash,actor=api.state.localUserId,control=new AbortController();openingAbort=control;
  const timeout=setTimeout(()=>control.abort(),12_000);
  try{
   const out=await request({body:{...intent,...(campaign?{campaign}:{}),termsVersion:2,action:intent.items?'open_group':'open'},signal:control.signal});
   if(api.state.localUserId===actor&&location.hash===origin){
    if(!uuid.test(out.thread?.id||''))throw Error('request_failed');
    window.ShopEasyGrowth?.clearReminder();
    api.go('purchase-chat?id='+out.thread.id);
   }
  }catch(e){if(api.state.localUserId===actor&&location.hash===origin)api.toast(explain(e.message));}
  finally{clearTimeout(timeout);if(openingAbort===control){openingAbort=null;opening=false;}if(button.isConnected)button.disabled=false;}
 }
 async function send(c,form){
  if(!alive(c)||c.send||!c.data)return;
  const text=String(new FormData(form).get('message')||'').trim();
  if(!text||text.length>1500)return;
  clearTimeout(c.timer);
  const previous=c.request;c.request=null;previous?.abort();
  const control=new AbortController();c.send=control;
  const timeout=setTimeout(()=>control.abort(),12_000);
  const submit=form.querySelector('button[type="submit"]'),field=form.querySelector('textarea'),notice=form.querySelector('.se-chat-compose-status');
  submit.disabled=true;field.readOnly=true;notice.textContent='იგზავნება…';
  try{
   const data=await request({body:{action:'message',id:c.id,text},signal:control.signal});
   if(!alive(c)||c.send!==control)return;
   if(data.thread?.id!==c.id||!Array.isArray(data.messages))throw Error('request_failed');
   c.data=data;c.error='';c.draft='';
   const live=document.getElementById('sePurchaseChatComposer');
   if(live){live.querySelector('textarea').value='';live.querySelector('.se-chat-compose-status').textContent='გაიგზავნა.';}
   sync(c,{forceBottom:true});
  }catch(e){
   if(!alive(c)||c.send!==control)return;
   c.error=e.name==='AbortError'?'request_failed':e.message;
   notice.textContent=explain(c.error);
   if(errorType(c.error)==='purchase_chat_closed')sync(c);
   if(errorType(c.error)==='unauthorized'||errorType(c.error)==='purchase_chat_not_found'){c.data=null;api.render();}
  }finally{
   clearTimeout(timeout);
   if(alive(c)&&c.send===control){c.send=null;const live=document.getElementById('sePurchaseChatComposer');if(live){live.querySelector('textarea').readOnly=false;live.querySelector('button[type=submit]').disabled=terminal.has(errorType(c.error));}later(c);}
  }
 }
 Object.assign(api.views,{'purchase-chat':()=>routeView(true),'purchase-chats':()=>routeView(false)});
 window.ShopEasyPurchaseChat={afterLogin};
 document.addEventListener('click',e=>{
  const button=e.target.closest('[data-act^="purchase-chat-"]');if(!button)return;
  e.preventDefault();e.stopImmediatePropagation();
  const act=button.dataset.act;
  if(act.startsWith('purchase-chat-jump:')){
   const target={product:'se-order-products-title',steps:'se-chat-milestone-title',delivery:'se-order-logistics-title',messages:'se-chat-messages-heading',terms:'se-order-terms-title'}[act.split(':')[1]];
   const heading=target&&document.getElementById(target);
   heading?.scrollIntoView({block:'start'});
   heading?.focus({preventScroll:true});
   if(target==='se-chat-messages-heading')chatRead(active);
   return;
  }
  if(act.startsWith('purchase-chat-order-open:')){if(active)openOrderForm(active,act.split(':')[1]);return;}
  if(act.startsWith('purchase-chat-line-review:')){
   const [,requestId,decision]=act.split(':');
   if(active?.data.thread?.canReviewPartialReturn&&uuid.test(requestId||'')&&['approved','rejected'].includes(decision))
    void mutateOrder(active,{action:'review_line_return',requestId,decision},button,'დავადასტუროთ გადაწყვეტილება? თანხა ავტომატურად არ დაბრუნდება.');
   return;
  }
  if(act.startsWith('purchase-chat-resolution:')){
   const [,kind,decision]=act.split(':');
   if(active&&['cancel','return'].includes(kind)&&['approved','rejected'].includes(decision)&&allowedOrderAction(active.data?.thread||{},'resolve-'+kind))
    void mutateOrder(active,{action:'resolve',request:kind,decision},button,decision==='approved'?'დავადასტუროთ მოთხოვნა? თანხის დაბრუნება ავტომატურად არ მოხდება.':'უარვყოთ მოთხოვნა?');
   return;
  }
  switch(act){
   case 'purchase-chat-confirm-terms':{
    const t=active?.data?.thread;
    if(t?.canConfirmTerms&&uuid.test(t.proposal?.revision||''))void mutateOrder(active,{action:'confirm_terms',revision:t.proposal.revision},button,'ეთანხმები ამ შეკვეთის თანხას, ვადას და გადახდის პირობებს? საიტი თანხას არ ჩამოგაჭრის.');
    break;
   }
   case 'purchase-chat-open':start(api.purchaseDetailSelection(),button);break;
   case 'purchase-chat-cart':start(api.purchaseCartSelection(button.dataset.purchaseKey),button);break;
   case 'purchase-chat-cart-group':{
    const group=api.selectedPurchaseCart();
    if(group.items)void start({items:group.items},button);
    else api.toast(explain('purchase_chat_invalid_group'));
    break;
   }
   case 'purchase-chat-login':keepIntent({type:'inbox'});api.go('login');break;
   case 'purchase-chat-order-form-close':if(active&&!active.send){active.orderForm='';active.orderDraft={};sync(active);}break;
   case 'purchase-chat-order-renew':if(active&&allowedOrderAction(active.data?.thread||{},'renew'))void mutateOrder(active,{action:'renew_hold'},button,'განვაახლოთ ჯავშანი იმავე შეთანხმებული პირობებით?');break;
   case 'purchase-chat-milestone':if(active)void advanceMilestone(active,button);break;
   case 'purchase-chat-close':if(active)void closeChat(active);break;
   case 'purchase-chat-older':if(active)loadOlder(active,button);break;
   case 'purchase-chat-inbox-more':if(active)void loadInboxMore(active,button);break;
   case 'purchase-chat-search-clear':if(active)searchInbox(active,'');break;
   case 'purchase-chat-retry':if(active){active.error='';load(active);api.render();}break;
  }
 },true);
 document.addEventListener('input',e=>{
  if(!alive(active))return;
  if(e.target.id==='sePurchaseChatQuery'&&active.route==='purchase-chats')active.searchDraft=e.target.value;
  if(e.target.id==='sePurchaseChatText')active.draft=e.target.value;
  if(e.target.form?.id==='seChatOrderForm'&&e.target.name&&e.target.type!=='file')active.orderDraft={...active.orderDraft,[e.target.name]:e.target.type==='checkbox'?(e.target.checked?e.target.value:''):e.target.value};
 });
 document.addEventListener('change',e=>{
  if(alive(active)&&active.orderForm==='line-return'&&e.target.form?.id==='seChatOrderForm'&&e.target.name==='line'){
   active.orderDraft={...active.orderDraft,line:e.target.value,quantity:'1'};sync(active);
  }
 });
 document.addEventListener('submit',async e=>{
  if(e.target.id==='sePurchaseChatSearch'){
   e.preventDefault();e.stopImmediatePropagation();
   if(active)searchInbox(active,String(new FormData(e.target).get('q')||''));
   return;
  }
  if(e.target.id==='seChatOrderForm'){
   e.preventDefault();e.stopImmediatePropagation();
   const c=active,kind=e.target.dataset.kind;
   if(!alive(c)||c.send||kind!==c.orderForm||!allowedOrderAction(c.data?.thread||{},kind)||!e.target.reportValidity())return;
   const d=new FormData(e.target);let body,confirmText;
   if(kind==='quote'||kind==='terms'){
    const shippingFee=Number(d.get('shippingFee'));if(!Number.isFinite(shippingFee)||shippingFee<0)return;
    body={action:'milestone',status:'awaiting_payment',quote:{shippingFee}};confirmText='დავადასტუროთ მოთხოვნა და მიწოდების ღირებულება? შეთანხმებული თანხა აღარ შეიცვლება.';
    const terms={};
    for(const k of ['city','country','method','conditions','etaEarliest','etaLatest',...(kind==='terms'?['paymentTerms','dispatchBy']:[])]){let v=String(d.get(k)||'').trim();if(k==='country')v=v.toUpperCase();if(v)terms[k]=v;}
    if(Boolean(terms.city)!==Boolean(terms.country)||Boolean(terms.etaEarliest)!==Boolean(terms.etaLatest)||(terms.etaLatest&&terms.etaLatest<terms.etaEarliest)){
     c.milestoneError='მიუთითე ქალაქთან ერთად ქვეყანაც და მიწოდების სწორად დალაგებული ორივე თარიღი.';sync(c);return;
    }
    if(kind==='terms'){
     const couponCode=String(d.get('couponCode')||'').trim().toUpperCase();
     if(couponCode&&(d.get('sellerCouponOptIn')!=='yes'||!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(couponCode))){
      c.milestoneError='შეამოწმე კუპონის კოდი და დაადასტურე, რომ ფასდაკლებას მაღაზია ფარავს.';sync(c);return;
     }
     const storeCredit=String(d.get('storeCredit')||'').trim();
     const storeCreditMinor=Math.round(Number(storeCredit)*100);
     if(storeCredit&&(!/^\d+(?:\.\d{1,2})?$/.test(storeCredit)||storeCreditMinor>100000000||(storeCreditMinor>0&&couponCode))){
      c.milestoneError='მიუთითე სწორი კრედიტი ლარებში. კუპონსა და კრედიტს ერთად ვერ გამოიყენებ.';sync(c);return;
     }
     body={action:'offer_terms',shippingFee,terms,...(couponCode?{couponCode}:{}),...(storeCreditMinor>0?{storeCreditMinor}:{})};
     for(const key of ['replyDueAt','offerExpiresAt'])if(d.get(key))body[key]=new Date(d.get(key)).toISOString();confirmText='გავუგზავნოთ პირობები მყიდველს დასადასტურებლად?';
    }else if(Object.keys(terms).length)body.agreement=terms;
   }else if(kind==='line-return'){
    body={action:'return_line',requestId:c.orderNonce,line:Number(d.get('line')),quantity:Number(d.get('quantity')),reason:String(d.get('reason')||'').trim()};
    confirmText='გავაგზავნოთ მხოლოდ ამ პოზიციის დაბრუნების მოთხოვნა?';
   }else if(kind==='complaint'){
    const photo=d.get('photo'),button=e.submitter;
    let base64;
    if(photo?.size){
     if(c.photoPending)return;
     c.photoPending=true;if(button)button.disabled=true;
     try{base64=await evidencePng(photo);}
     catch(error){if(alive(c)){c.milestoneError=explain(error.message==='purchase_complaint_invalid_photo'?error.message:'purchase_complaint_invalid_photo');sync(c);}return;}
     finally{c.photoPending=false;if(button?.isConnected)button.disabled=false;}
     if(!alive(c)||c.orderForm!=='complaint')return;
    }
    body={action:'complaint',requestId:c.orderNonce,reason:String(d.get('reason')||'').trim(),...(base64?{photo:base64}:{})};
    confirmText='გავუგზავნოთ შეკვეთაზე საჩივარი დამფუძნებელს?';
   }else if(kind==='complaint-review'){
    body={action:'review_complaint',requestId:c.data.thread.complaint.id,resolution:String(d.get('resolution')||'').trim()};
    confirmText='გავუგზავნოთ საბოლოო პასუხი მყიდველს?';
   }else if(kind==='shipment'){
    const carrier=String(d.get('carrier')||'').trim(),tracking=String(d.get('tracking')||'').trim(),eta=String(d.get('eta')||'');
    const rawUrl=String(d.get('trackingUrl')||'').trim(),trackingUrl=rawUrl?api.purchaseTrackingHref?.(rawUrl):'';
    if(!carrier||(tracking&&!/^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,99}$/.test(tracking))||(rawUrl&&!trackingUrl)||(!tracking&&!trackingUrl)){
     c.milestoneError=failures.purchase_chat_invalid_tracking;sync(c);return;
    }
    body={action:'milestone',status:'shipped',shipment:{carrier,tracking,...(trackingUrl?{trackingUrl}:{}),...(eta?{eta}:{})}};confirmText='დაადასტურე მხოლოდ თუ ნივთი უკვე გაგზავნე.';
   }else if(kind==='cancel'||kind==='return'){
    const reason=String(d.get('reason')||'').trim();if(!reason){c.milestoneError=actionNote[kind];sync(c);return;}
    body={action:kind,reason};confirmText=kind==='cancel'?'გავაგზავნოთ გაუქმების მოთხოვნა?':'გავაგზავნოთ დაბრუნების მოთხოვნა?';
   }
   if(body)void mutateOrder(c,body,e.submitter,confirmText);
   return;
  }
  if(e.target.id!=='sePurchaseChatComposer')return;
  e.preventDefault();e.stopImmediatePropagation();if(active)send(active,e.target);
 },true);
 document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible')void refreshBadge();else {clearTimeout(badgeTimer);badgeReq?.abort();}
  if(!alive(active))return;
  if(document.visibilityState==='visible'){if(!active.error||!terminal.has(errorType(active.error)))load(active);}
  else clearTimeout(active.timer);
 });
 window.addEventListener('hashchange',()=>{if(!routeNames.has(page())||active?.key!==current()?.key)stop();});
 document.addEventListener('scroll',e=>{if(e.target instanceof Element&&e.target.matches('[data-chat-id]'))chatRead(active);},true);
 window.addEventListener('focus',refreshBadge);
 const host=document.getElementById('app');if(host)new MutationObserver(paintBadges).observe(host,{childList:true});
 window.addEventListener('eshop-account-changed',()=>{stop();openingAbort?.abort();openingAbort=null;opening=false;clearTimeout(badgeTimer);badgeReq?.abort();badgeReq=null;badgeFetched=-Infinity;updateBadge(0);void refreshBadge();});
 void refreshBadge();
})();
