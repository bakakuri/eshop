(() => {
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api)return;
 const s=api.safe,adminPage='admin-seller-offers';
 // Both routes render the same approved workspace in local-seller-ui.js.
 const sellerPages=new Set(['seller-dashboard','seller-store']);
 const offersApi='/api/v1/seller/offers',adminApi='/api/v1/admin/seller-offers';
 const themes={violet:'იასამნისფერი',sunrise:'ყვითელი',linen:'ღია'};
 const errors={campaign_schedule_managed:'ამ ბანერის დრო და ჩართვა აქციების კალენდრიდან იმართება.',founder_required:'ამ გვერდს მხოლოდ დამაარსებელი მართავს',seller_offer_invalid:'გადაამოწმე მონაცემები',seller_offer_invalid_text:'გადაამოწმე ტექსტი და მისი სიგრძე',seller_offer_invalid_schedule:'დასრულება დაწყებაზე გვიან უნდა იყოს',seller_offer_invalid_image:'სურათი ვერ მოიძებნა ან უკვე დაარქივებულია',seller_offer_limit:'მაქსიმუმ 30 ბანერის შენახვა შეიძლება',seller_offer_not_found:'ბანერი აღარ არსებობს'};
 const play=new Set(['violet','sunrise','linen']);
 const stockImage='/assets/img/brand-bags.png';
 const fresh={title:'',body:'',cta:'',theme:'violet',imageHash:null,enabled:true,startsAt:null,endsAt:null};
 const blankSeller=(actor=null)=>({actor,route:null,busy:false,loaded:false,error:false,offers:[],index:0,paused:false});
 let seller=blankSeller(),admin={data:null,editing:null,draft:null,busy:false,error:''};
 let generation=0,refreshAt=0,pollTimer,slideTimer,holdUntil=0;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');

 const founder=()=>window.ShopEasyPublicStore&&api.state.publicFounder===true&&api.state.localRole==='admin'&&!!api.state.localUserId;
 const page=()=>api.state.page;
 const sellerEnabled=()=>window.ShopEasyPublicStore&&sellerPages.has(page())&&!!api.state.localUserId&&!window.ShopEasyAccountLoading;
 const rail=()=>document.querySelector('[data-se-offer-track]');
 const arrow=(direction,label,symbol)=>'<button type="button" class="se-seller-offer-arrow is-'+direction+'" data-act="se-seller-offer-'+direction+'" aria-label="'+label+'">'+symbol+'</button>';
 const dateLabel=x=>x?new Date(x).toLocaleString('ka-GE'):'';
 const image=x=>typeof x==='string'&&/^media\/[a-f0-9]{64}\.png$/.test(x)?'/assets/img/'+x:'/assets/img/promo-gift.png';
 const btn=(title,act,more='')=>'<button type="button" class="se-offer-button'+more+'" data-act="'+act+'">'+s(title)+'</button>';
 const localDate=x=>{
  if(!x)return '';
  const d=new Date(x);if(!Number.isFinite(d.getTime()))return '';
  return new Date(d.getTime()-d.getTimezoneOffset()*60_000).toISOString().slice(0,16);
 };
 const utc=x=>{
  if(!x)return null;
  const d=new Date(x);
  if(!Number.isFinite(d.getTime()))throw new Error('seller_offer_invalid_schedule');
  return d.toISOString();
 };
 async function call(url,body,signal){
  const r=await fetch(url,{credentials:'same-origin',cache:'no-store',...(signal?{signal}:{}),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(data.error||'seller_offer_load');
  return data;
 }
 function offerState(offer){
  const now=Date.now()+(admin.clockOffset||0);
  if(offer.endsAt&&new Date(offer.endsAt).getTime()<=now)return 'ended';
  if(!offer.enabled)return 'paused';
  if(offer.startsAt&&new Date(offer.startsAt).getTime()>now)return 'scheduled';
  return 'active';
 }
 const labels={active:'აქტიური',scheduled:'დაგეგმილი',paused:'შეჩერებული',ended:'დასრულებული'};
 function unpackAdmin(data){
  if(!Array.isArray(data?.offers)||!Array.isArray(data?.media))throw new Error('seller_offer_load');
  const at=new Date(data.serverNow).getTime();
  return {data,clockOffset:Number.isFinite(at)?at-Date.now():0};
 }
 function card(offer,preview=false){
  const text=offer.cta||'პროდუქტების მართვა';
  return '<article class="se-seller-offer-card se-seller-offer-'+(play.has(offer.theme)?offer.theme:'violet')+'">'+
   '<span class="se-seller-offer-halo" aria-hidden="true"></span><div class="se-seller-offer-copy"><p class="se-seller-offer-kicker"><span aria-hidden="true">✦</span> მაღაზიებისთვის</p><h2>'+s(offer.title)+'</h2>'+
   (offer.body?'<p class="se-seller-offer-body">'+s(offer.body)+'</p>':'')+
   (preview?'<span class="se-seller-offer-cta">'+s(text)+'</span>':'<button class="se-seller-offer-cta" type="button" data-act="route:seller-products">'+s(text)+' <span aria-hidden="true">→</span></button>')+
   '</div><img class="se-seller-offer-img" src="'+image(offer.image)+'" alt="" decoding="async"></article>';
 }
 function selectSlide(index,behavior='smooth'){
  const row=rail();if(!row?.children.length)return;
  const count=row.children.length, next=((index%count)+count)%count;
  row.scrollTo({left:next*row.clientWidth,behavior:motion.matches?'instant':behavior});
 }
 function syncDots(row){
  const next=Math.max(0,Math.min(row.children.length-1,Math.round(row.scrollLeft/(row.clientWidth||1))));
  seller.index=next;
  row.closest('.se-seller-offers')?.querySelectorAll('[data-se-offer-dot]').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===next)));
 }
 function scheduleSlides(){
  if(slideTimer)return;
  slideTimer=setInterval(()=>{
   if(!sellerEnabled()||seller.offers.length<2){clearInterval(slideTimer);slideTimer=null;return;}
   if(document.hidden||motion.matches||seller.paused||Date.now()<holdUntil||document.activeElement?.closest('.se-seller-offers')||window.matchMedia('(hover: hover)').matches&&rail()?.closest('.se-seller-offers')?.matches(':hover'))return;
   selectSlide(seller.index+1);
  },6500);
 }
 function renderSellerOffers(){
  if(!sellerEnabled())return '';
  const actor=api.state.localUserId;
  if(seller.actor!==actor){seller=blankSeller(actor);refreshAt=0;holdUntil=0;}
  if(seller.route!==page()){seller.route=page();refreshAt=0;}
  if(!seller.busy&&(!seller.loaded||Date.now()-refreshAt>30_000))queueMicrotask(loadSeller);
  if(!pollTimer)pollTimer=setInterval(()=>{
   if(sellerEnabled()&&!document.hidden)loadSeller();else {clearInterval(pollTimer);pollTimer=null;}
  },30_000);
  if(seller.error)return '<section class="se-seller-offer-notice" aria-label="შეთავაზებები მაღაზიებისთვის"><p role="status">შეთავაზებები ვერ ჩაიტვირთა.</p>'+btn('შეთავაზებების ხელახლა ცდა','se-seller-offer-retry')+'</section>';
  if(!seller.loaded)return '<p class="se-seller-offer-notice" role="status">შეთავაზებები იტვირთება…</p>';
  if(!seller.offers.length)return '';
  const multiple=seller.offers.length>1;
  if(multiple){scheduleSlides();requestAnimationFrame(()=>selectSlide(seller.index,'instant'));}
  const nav=multiple?'<div class="se-seller-offer-dots" role="group" aria-label="სლაიდების არჩევა">'+
   seller.offers.map((_,i)=>'<button type="button" data-se-offer-dot data-act="se-seller-offer-slide:'+i+'" aria-pressed="'+(i===seller.index)+'" aria-label="სლაიდი '+(i+1)+'"><span aria-hidden="true"></span></button>').join('')+
   '<button type="button" class="se-seller-offer-pause" data-act="se-seller-offer-pause" aria-pressed="'+seller.paused+'" aria-label="ავტომატური გადართვის შეჩერება">'+(seller.paused?'▶':'Ⅱ')+'</button></div>':'';
  return '<section class="se-seller-offers" aria-label="შეთავაზებები მაღაზიებისთვის" aria-roledescription="სლაიდშოუ">'+
   '<div class="se-seller-offer-stage'+(multiple?' has-slides':'')+'"><div class="se-seller-offer-track" data-se-offer-track tabindex="'+(multiple?'0':'-1')+'" aria-label="შეთავაზებების სლაიდები">'+
   seller.offers.map(offer=>card(offer)).join('')+'</div>'+
   (multiple?arrow('prev','წინა შეთავაზება','‹')+arrow('next','შემდეგი შეთავაზება','›'):'')+'</div>'+nav+'</section>';
 }
 api.sellerOfferBanner=renderSellerOffers;
 async function loadSeller(){
  if(!sellerEnabled()||seller.busy||seller.actor!==api.state.localUserId)return;
  const tracked=seller,epoch=generation,controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),10_000);
  let rerender=false;
  tracked.busy=true;refreshAt=Date.now();
  try{
   const data=await call(offersApi,null,controller.signal);
   if(epoch!==generation||tracked!==seller)return;
   if(!Array.isArray(data?.offers))throw new Error('seller_offer_load');
   const posted=data.offers;
   rerender=!tracked.loaded||tracked.error||JSON.stringify(posted)!==JSON.stringify(tracked.offers);
   tracked.loaded=true;tracked.error=false;
   tracked.offers=posted;tracked.index=Math.min(tracked.index,Math.max(0,posted.length-1));
  }catch{
   if(epoch===generation&&tracked===seller){
    rerender=!tracked.loaded||!tracked.error||tracked.offers.length>0;
    tracked.loaded=true;tracked.error=true;tracked.offers=[];tracked.index=0;
   }
  }finally{
   clearTimeout(timeout);tracked.busy=false;
   if(rerender&&epoch===generation&&tracked===seller&&sellerEnabled())api.render();
  }
 }
 api.refreshSellerOffers=()=>{refreshAt=0;return loadSeller();};
 function shell(body){
  return '<main class="screen p4-screen se-admin se-offer-admin has-nav"><div class="se-admin-bar">'+
   btn('პანელი','route:admin-dashboard')+'<span>ShopEasy <b>მართვა</b></span><span></span></div>'+
   '<header class="se-admin-intro"><div><p>გამყიდველის სივრცე</p><h1>მაღაზიების ბანერები</h1></div><img src="'+stockImage+'" alt=""></header>'+body+'</main>';
 }
 const errorMarkup=()=>admin.error?'<p class="se-offer-error" role="alert">'+s(errors[admin.error]||'შეთავაზება ვერ ჩაიტვირთა. სცადე თავიდან.')+'</p>':'';
 function form(){
  if(!admin.draft)return '';
  const n=admin.draft,media=admin.data.media||[];
  const stored=n.imageHash&&!media.some(m=>m.hash===n.imageHash)?'<option value="'+s(n.imageHash)+'" selected>არსებული სურათი მიუწვდომელია</option>':'';
  return '<form id="seSellerOfferForm" class="se-offer-form"><h2>'+(n.id?'ბანერის რედაქტირება':'ახალი შეთავაზება')+'</h2>'+
   '<p>გამოჩნდება მხოლოდ დამტკიცებული გამყიდველის პანელში. არ ცვლის ფასებს, საკომისიოს ან შეკვეთებს.</p>'+
   '<label>სათაური<input name="title" maxlength="110" value="'+s(n.title)+'" required></label>'+
   '<label>აღწერა<textarea name="body" maxlength="280" rows="3">'+s(n.body)+'</textarea></label>'+
   '<label>ღილაკის ტექსტი<input name="cta" maxlength="35" placeholder="პროდუქტების მართვა" value="'+s(n.cta)+'"></label>'+
   '<div class="se-offer-fields"><label>ფერი<select name="theme">'+Object.entries(themes).map(([v,t])=>'<option value="'+v+'"'+(n.theme===v?' selected':'')+'>'+s(t)+'</option>').join('')+'</select></label>'+
   '<label>PNG მედიათეკიდან<select name="imageHash"><option value="">სტანდარტული ილუსტრაცია</option>'+stored+media.map(m=>'<option value="'+s(m.hash)+'"'+(n.imageHash===m.hash?' selected':'')+'>'+s(m.filename)+'</option>').join('')+'</select></label></div>'+
   '<div class="se-offer-fields"><label>დაწყება (ადგილობრივი დრო)<input name="startsAt" type="datetime-local" value="'+s(localDate(n.startsAt))+'"></label>'+
   '<label>დასრულება (ადგილობრივი დრო)<input name="endsAt" type="datetime-local" value="'+s(localDate(n.endsAt))+'"></label></div>'+
   '<label class="se-offer-check"><input name="enabled" type="checkbox"'+(n.enabled?' checked':'')+'> ჩართვა დაგეგმილი დროით</label>'+
   '<div class="se-offer-controls"><button type="submit" class="se-offer-button is-main"'+(admin.busy?' disabled':'')+'>შენახვა</button>'+btn('გაუქმება','se-seller-offer-cancel')+'</div></form>';
 }
 function adminRow(offer,i,total,history=false){
  const state=offerState(offer);
  return '<div class="se-offer-admin-row">'+card(offer,true)+'<p class="se-offer-schedule"><strong class="se-offer-status is-'+state+'">'+s(labels[state])+'</strong>'+
   (offer.startsAt||offer.endsAt?' <span>'+s(dateLabel(offer.startsAt)||'დაუყოვნებლივ')+' → '+s(dateLabel(offer.endsAt)||'ვადის გარეშე')+'</span>':'')+'</p>'+
   '<div class="se-offer-controls">'+(history?btn('თავიდან გაშვება','se-seller-offer-restart:'+s(offer.id),' is-main'):
    btn('რედაქტირება','se-seller-offer-edit:'+s(offer.id))+btn(offer.enabled?'შეჩერება':'ჩართვა','se-seller-offer-toggle:'+s(offer.id))+
    (i?btn('↑ ზემოთ','se-seller-offer-up:'+s(offer.id)):'')+(i<total-1?btn('↓ ქვემოთ','se-seller-offer-down:'+s(offer.id)):''))+
    btn('წაშლა','se-seller-offer-delete:'+s(offer.id),' danger')+'</div></div>';
 }
 function adminView(){
  if(window.ShopEasyAccountLoading)return shell('<p role="status">ანგარიში მოწმდება…</p>');
  if(!founder())return shell('<p class="se-offer-error" role="status">ამ გვერდს მხოლოდ დამაარსებელი მართავს.</p>');
  if(!admin.data&&!admin.busy&&!admin.error)queueMicrotask(loadAdmin);
  const links='<nav class="se-offer-controls" aria-label="ბანერების განყოფილებები">'+
    '<span class="se-offer-button is-main" aria-current="page">მაღაზიების ბანერები</span>'+btn('მთავარი გვერდის ბანერები','route:admin-banners')+'</nav>';
  if(!admin.data)return shell(links+errorMarkup()+(admin.error?btn('ხელახლა ცდა','se-seller-offer-refresh'):'<p role="status">იტვირთება…</p>'));
  const all=admin.data.offers, live=all.filter(x=>offerState(x)!=='ended');
  const history=all.filter(x=>offerState(x)==='ended').sort((x,y)=>new Date(y.endsAt)-new Date(x.endsAt));
  return shell(links+'<div class="se-offer-controls">'+btn('ახალი შეთავაზება','se-seller-offer-new',' is-main')+btn('PNG მედიათეკა','route:admin-media')+btn('განახლება','se-seller-offer-refresh')+'</div>'+errorMarkup()+form()+
   '<section class="se-offer-admin-list" aria-labelledby="se-offer-current-head"><h2 id="se-offer-current-head">მიმდინარე და დაგეგმილი <span>'+live.length+'</span></h2>'+
   (live.length?live.map((offer,i)=>adminRow(offer,i,live.length)).join(''):'<p class="se-offer-empty">მიმდინარე ბანერები არ არის.</p>')+'</section>'+
   '<section class="se-offer-admin-list se-offer-history" aria-labelledby="se-offer-history-head"><h2 id="se-offer-history-head">ისტორია <span>'+history.length+'</span></h2>'+
   (history.length?history.map(offer=>adminRow(offer,0,0,true)).join(''):'<p class="se-offer-empty">დასრულებული ბანერები აქ გამოჩნდება.</p>')+'</section>');
 }
 api.views[adminPage]=adminView;
 async function loadAdmin(){
  if(!founder()||page()!==adminPage||admin.busy)return;
  const current=admin;current.busy=true;current.error='';
  try{Object.assign(current,unpackAdmin(await call(adminApi)));}
  catch(e){current.error=e.message;}
  finally{current.busy=false;if(current===admin&&founder()&&page()===adminPage)api.render();}
 }
 async function mutate(body){
  if(!founder()||admin.busy)return;
  const current=admin;current.busy=true;current.error='';
  try{
   Object.assign(current,unpackAdmin(await call(adminApi,body)));
   if(body.action==='save'){current.draft=null;current.editing=null;}
   if(body.action==='delete'&&current.editing===body.id){current.draft=null;current.editing=null;}
   if(current===admin)api.toast('ცვლილება შენახულია');
  }catch(e){current.error=e.message;}
  finally{current.busy=false;if(current===admin&&founder()&&page()===adminPage)api.render();}
 }
 function readForm(f){
  const v=Object.fromEntries(new FormData(f));
  return {id:admin.editing||null,title:v.title,body:v.body,cta:v.cta,theme:v.theme,imageHash:v.imageHash||null,enabled:v.enabled==='on',
   startsAt:utc(v.startsAt),endsAt:utc(v.endsAt)};
 }
 document.addEventListener('submit',e=>{
  if(e.target.id!=='seSellerOfferForm')return;
  e.preventDefault();e.stopImmediatePropagation();
  if(admin.busy||!founder())return;
  try{admin.draft=readForm(e.target);mutate({action:'save',offer:admin.draft});}
  catch(error){admin.error=error.message;const status=e.target.querySelector('[role="alert"]');
   if(status)status.textContent=errors[error.message];else e.target.insertAdjacentHTML('beforeend','<p role="alert" class="se-offer-error">'+s(errors[error.message]||'გადაამოწმე მონაცემები')+'</p>');}
 },true);
 document.addEventListener('click',e=>{
  const cmd=e.target.closest('[data-act]')?.dataset.act||'';
  if(!cmd.startsWith('se-seller-offer-'))return;
  e.preventDefault();e.stopImmediatePropagation();
  const [action,id]=cmd.slice('se-seller-offer-'.length).split(':');
  if(action==='retry'){void api.refreshSellerOffers();return;}
  if(['prev','next','slide','pause'].includes(action)){
   if(!sellerEnabled())return;
   holdUntil=Date.now()+9500;
   if(action==='pause'){
    seller.paused=!seller.paused;
    const toggle=e.target.closest('button');
    toggle.setAttribute('aria-pressed',String(seller.paused));
    toggle.textContent=seller.paused?'▶':'Ⅱ';
   }else if(action==='slide'){selectSlide(Number(id)||0);}
   else selectSlide(seller.index+(action==='next'?1:-1));
   return;
  }
  if(!founder()||admin.busy)return;
  if(action==='refresh'){loadAdmin();return;}
  if(['new','edit','cancel','restart'].includes(action)){
   const chosen=admin.data?.offers.find(row=>row.id===id);
   if(['edit','restart'].includes(action)&&!chosen)return;
   admin.error='';admin.editing=chosen?.id||null;
   admin.draft=action==='cancel'?null:chosen?{...chosen}: {...fresh};
   if(action==='restart'){
    admin.editing=null;admin.draft.id=null;admin.draft.enabled=true;admin.draft.startsAt=null;admin.draft.endsAt=null;
    if(admin.draft.imageHash&&!admin.data.media.some(m=>m.hash===admin.draft.imageHash))admin.draft.imageHash=null;
   }
   api.render();
   if(admin.draft)requestAnimationFrame(()=>document.querySelector('#seSellerOfferForm input[name="title"]')?.focus());
   return;
  }
  if(action==='toggle'){
   const offer=admin.data.offers.find(x=>x.id===id);if(offer)mutate({action:'toggle',id,enabled:!offer.enabled});return;
  }
  if(action==='delete'&&confirm('წაიშალოს ეს შეთავაზება?'))mutate({action:'delete',id});
  if(action==='up'||action==='down')mutate({action:'move-'+action,id});
 },true);
 document.addEventListener('scroll',e=>{if(e.target.matches?.('[data-se-offer-track]'))syncDots(e.target);},true);
 document.addEventListener('pointerdown',e=>{if(e.target.closest?.('[data-se-offer-track]'))holdUntil=Date.now()+9500;},true);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&sellerEnabled()&&Date.now()-refreshAt>10_000)loadSeller();});
 window.addEventListener('eshop-account-changed',()=>{generation++;refreshAt=0;seller=blankSeller();admin={data:null,editing:null,draft:null,busy:false,error:''};});
 window.addEventListener('hashchange',()=>{
  const next=location.hash.replace(/^#\/?/,'').split('?')[0];
  if(next===adminPage&&founder()&&!admin.draft&&!admin.busy)loadAdmin();
  if(!sellerPages.has(next)){seller.route=null;return;}
  if(sellerEnabled()&&Date.now()-refreshAt>1000)void api.refreshSellerOffers();
 });
})();
