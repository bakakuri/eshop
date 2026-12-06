(()=>{
 'use strict';
 const api=window.ShopEasyStudio,root=document.getElementById('app');
 if(!api||!root||!window.ShopEasyPublicStore)return;
 const endpoint='/api/v1/account/demo-order-notices',safe=api.safe;
 const cardOrders=window.ShopEasyStripeOrdersOnly===true||window.ShopEasyStripeSandbox===true;
 const archive=()=>cardOrders&&new URLSearchParams(location.hash.split('?')[1]||'').get('view')==='archive';
 const path=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
 const notice='order-notifications',queue='demo-order-queue';
 const labels={
  message:'ახალი პასუხი შეკვეთის ჩათში',payment_paid:'ახალი დადასტურებული შეკვეთა',
  pickup_proposed:'ახალი შეთავაზება გატანაზე',pickup_confirmed:'გატანის დრო და ადგილი შეთანხმდა',pickup_overdue:'გატანის 24-საათიანი ვადა გავიდა',
  fulfillment_shipped:'შეკვეთა გაიგზავნა',fulfillment_delivered:'შეკვეთა ჩაბარდა',
  return_requested:'დაბრუნების ახალი მოთხოვნა',return_approved:'დაბრუნება დადასტურდა',return_rejected:'დაბრუნება უარყოფილია',
  dispute_opened:'შეკვეთაზე დავა გაიხსნა',dispute_resolved:'დავაზე გადაწყვეტილება მიღებულია'
 };
 const groups=[
  ['dispute','ღია დავები','განსახილველი შეკვეთის დავები.'],
  ['return','დაბრუნებები','დაბრუნების მოთხოვნები, რომლებიც პასუხს ელოდება.'],
  ['payment','დადასტურება მოწმდება','შეკვეთის დადასტურება ჯერ არ დასრულებულა.'],
  ['shipping','დაგვიანებული გაგზავნა','დადასტურებული შეკვეთა დროულად არ გაგზავნილა.']
 ];
 const kinds={dispute:'დავის განხილვა',return:'დაბრუნების განხილვა',payment:'დადასტურების სტატუსის ნახვა',shipping:'გაგზავნის სტატუსის ნახვა'};
 const roles={buyer:'მყიდველი',seller:'მაღაზია',admin:'ადმინი'};
 const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
 const positive=x=>Number.isSafeInteger(x)&&x>0;
 const count=x=>Number.isSafeInteger(x)&&x>=0?x:0;
 const fmt=new Intl.DateTimeFormat('ka-GE',{dateStyle:'medium',timeStyle:'short'});
 const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?'<time datetime="'+safe(x)+'">'+safe(fmt.format(new Date(x)))+'</time>':'';
 const orderLink=(id,role)=>uuid(id)&&Object.hasOwn(roles,role)?'#/demo-order?id='+encodeURIComponent(id)+'&role='+role:'';
 const feedback=e=>e==='forbidden'?'ეს რიგი მხოლოდ დამფუძნებლისთვისაა.':e==='unauthorized'?'შედი საკუთარ ანგარიშში.':'ვერ ჩაიტვირთა. სცადე ხელახლა.';
 let ui=null,user=null,summary=null,newPayments=0,badgeRequest=null,poll=0,last=0;
 const matching=c=>ui===c&&c?.key===location.hash&&c?.actor===api.state.localUserId;
 const stop=()=>{ui?.ctrl.abort();ui=null;};
 const navNeeded=()=>!!root.querySelector('[data-demo-notice-link]');
 const showBadge=()=>{
  const unread=count(summary);
  for(const a of root.querySelectorAll('[data-demo-notice-link]')){
   let p=a.querySelector('.se-don-pay-count');
   if(!newPayments)p?.remove();
   else {
    if(!p){p=document.createElement('span');p.className='se-don-pay-count';a.append(p);}
    const tag=(newPayments>99?'99+':String(newPayments))+' შეკვეთა';
    if(p.textContent!==tag)p.textContent=tag;
    p.setAttribute('aria-label',newPayments+' ახალი შეკვეთის შეტყობინება');
   }
   let b=a.querySelector('.se-don-count');
   if(!unread){b?.remove();continue;}
   const value=unread>99?'99+':String(unread);
   if(!b){b=document.createElement('span');b.className='se-don-count';a.append(b);}
   if(b.textContent!==value)b.textContent=value;
   const aria=String(unread)+' წაუკითხავი პასუხი';
   if(b.getAttribute('aria-label')!==aria)b.setAttribute('aria-label',aria);
  }
 };
 function schedule(){
  clearTimeout(poll);
  if(user&&document.visibilityState==='visible'&&navNeeded())poll=setTimeout(()=>void badge(true),45_000);
 }
 function syncActor(){
  const next=api.state.localUserId||null;
  if(user!==next){
   user=next;summary=null;newPayments=0;last=0;
   badgeRequest?.abort();badgeRequest=null;showBadge();
  }
 }
 async function call(view,{body,signal}={}){
  const r=await fetch(endpoint+(body?(archive()?'?archive=1':''):'?view='+view+(archive()&&view!=='summary'?'&archive=1':'')),{cache:'no-store',credentials:'same-origin',signal,
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok||data.mode!=='demo')throw Error(r.status===403?'forbidden':r.status===401?'unauthorized':'error');
  return data;
 }
 async function badge(force=false){
  syncActor();
  if(!user||badgeRequest||!navNeeded()||document.visibilityState!=='visible'){schedule();return;}
  if(!force&&Date.now()-last<20_000){showBadge();schedule();return;}
  const ctrl=new AbortController(),actor=user;badgeRequest=ctrl;last=Date.now();
  try{
   const data=await call('summary',{signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(8000)])});
   if(actor===user&&actor===api.state.localUserId){summary=count(data.unreadReplies);newPayments=count(data.unreadPayments);showBadge();}
  }catch{}
  finally{if(badgeRequest===ctrl)badgeRequest=null;schedule();}
 }
 async function load(c,manual=false){
  if(!matching(c)||c.busy)return;
  c.busy=true;c.error='';if(manual)api.render();
  try{
   const data=await call(c.view,{signal:AbortSignal.any([c.ctrl.signal,AbortSignal.timeout(8000)])});
   if(!matching(c))return;
   if(c.view==='queue'&&!Array.isArray(data.queue)||c.view==='notices'&&!Array.isArray(data.notices))throw Error('error');
   c.data=data;
   if(c.view==='notices'&&!archive()){syncActor();summary=count(data.unreadReplies);newPayments=count(data.unreadPayments);showBadge();}
  }catch(e){if(matching(c))c.error=e.message;}
  finally{c.busy=false;if(matching(c))api.render();}
 }
 const button=(label,action,id='')=>'<button type="button" class="btn btn-white" data-don-action="'+action+'"'+(id?' data-don-id="'+id+'"':'')+'>'+label+'</button>';
 function inbox(data){
  const items=data.notices.filter(n=>positive(n.eventId)&&Object.hasOwn(labels,n.kind)&&orderLink(n.orderId,n.role));
  return (data.seenThrough&&items.some(n=>!n.read)?button('ყველას წაკითხულად მონიშვნა','all',Number(data.seenThrough)):'')+
   (items.length?'<ul class="se-don-list">'+items.map(n=>'<li class="se-don-row"'+(!n.read?' data-unread="true"':'')+'><a href="'+
    orderLink(n.orderId,n.role)+'" class="se-don-main"'+(!n.read?' data-don-open="'+n.eventId+'"':'')+'><strong>'+(!archive()&&cardOrders&&n.kind==='payment_paid'?(n.rehearsal?'საცდელი გადახდა დადასტურდა':'Stripe-მა გადახდა დაადასტურა'):labels[n.kind])+
    '</strong><span>'+roles[n.role]+' · <span class="se-don-order">#'+safe(n.orderId.slice(0,8))+'</span></span></a>'+
    '<div class="se-don-meta">'+date(n.at)+(!n.read?button('წაკითხულად მონიშვნა','read',n.eventId):'')+'</div></li>').join('')+'</ul>':
    '<p class="se-don-empty">ბოლო 90 დღეში შეკვეთის შეტყობინება არ გაქვს.</p>');
 }
 function queueBox(data){
  return '<div class="se-don-queue">'+groups.map(([k,label,desc])=>{
   const rows=data.queue.filter(n=>n.kind===k&&uuid(n.orderId));
   return '<section class="se-don-box"><h2>'+label+' <b>'+count(data.counts?.[k])+'</b></h2><p>'+desc+'</p>'+(rows.length?
    '<ul class="se-don-list">'+rows.map(n=>'<li class="se-don-row"><a href="'+orderLink(n.orderId,'admin')+
     '" class="se-don-main"><strong>'+kinds[k]+'</strong><span class="se-don-order">#'+safe(n.orderId.slice(0,8))+
     '</span></a>'+date(n.at)+'</li>').join('')+'</ul>':'<p class="se-don-empty">ამ ჯგუფში არაფერი გელოდება.</p>')+
    (count(data.counts?.[k])>rows.length?'<p>ნაჩვენებია '+rows.length+' უძველესი ჩანაწერი.</p>':'')+'</section>';
  }).join('')+'</div>';
 }
 function view(name){
  const title=name==='queue'?'შეკვეთების სამუშაო რიგი':'შეკვეთების შეტყობინებები';
  const base=(content)=>'<main class="screen has-nav se-demo-notices">'+api.referenceCompactHeading(title,name==='queue'?'demo-admin-orders':'notifications')+
   '<div class="se-don-wrap"><aside class="se-don-intro"><strong>'+(cardOrders?(archive()?'არქივი':'ონლაინ შეკვეთები'):'შეკვეთები')+'</strong><span>'+
   (cardOrders&&!archive()&&window.ShopEasyStripeSandbox!==true&&!window.ShopEasyIntegratedTrial?'ონლაინ გადახდა ჯერ არ არის ჩართული.':'შეკვეთების მიმდინარეობა და ახალი პასუხები.')+'</span></aside>'+
   (cardOrders?'<nav class="se-order-mode" aria-label="შეტყობინებების რეჟიმი"><a href="#/'+path()+'">მიმდინარე</a><a href="#/'+path()+'?view=archive">არქივი</a></nav>':'')+content+'</div></main>';
  if(window.ShopEasyAccountLoading)return base('<p role="status">ანგარიში მოწმდება…</p>');
  if(!api.state.localUserId)return base('<p>შეკვეთების შეტყობინებები პირადია.</p><a class="btn btn-purple" href="#/login">შესვლა</a>');
  if(ui?.key!==location.hash||ui?.actor!==api.state.localUserId){
   stop();
   const c=ui={key:location.hash,actor:api.state.localUserId,view:name,ctrl:new AbortController(),busy:false,data:null,error:''};
   queueMicrotask(()=>void load(c));
  }
  return base('<div class="se-don-toolbar">'+button('განახლება','refresh')+'</div>'+
   (ui.error?'<p role="alert">'+safe(feedback(ui.error))+'</p>':'')+
   (ui.data?(name==='queue'?queueBox(ui.data):inbox(ui.data)):ui.error?'':'<p role="status">იტვირთება…</p>'));
 }
 async function acknowledge(c,action,id,href){
  if(!matching(c)||c.busy)return;
  c.busy=true;
  try{
   await call('notices',{body:action==='all'?{action:'read_all',seenThrough:id}:{action:'read',eventId:id},
    signal:AbortSignal.any([c.ctrl.signal,AbortSignal.timeout(6000)])});
   if(matching(c)){
    last=0;
    if(href){api.go(href.slice(2));return;}
   }
  }catch(e){if(matching(c)){c.error=e.message;api.render();if(href)api.go(href.slice(2));}return;}
  finally{c.busy=false;}
  if(matching(c))await load(c);
 }
 root.addEventListener('click',e=>{
  const c=ui,a=e.target.closest?.('[data-don-action],[data-don-open]');
  if(!a||!matching(c))return;
  if(a.dataset.donAction==='refresh'){void load(c,true);return;}
  if(a.dataset.donOpen){
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0||c.busy)return;
   e.preventDefault();void acknowledge(c,'read',Number(a.dataset.donOpen),a.getAttribute('href'));return;
  }
  if(positive(Number(a.dataset.donId)))void acknowledge(c,a.dataset.donAction,Number(a.dataset.donId));
 });
 let queued=false;
 const repaint=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;syncActor();showBadge();if(navNeeded())void badge();else clearTimeout(poll);});};
 new MutationObserver(repaint).observe(root,{childList:true,subtree:true});
 window.addEventListener('hashchange',()=>{if(ui?.key!==location.hash)stop();repaint();});
 window.addEventListener('eshop-account-changed',()=>{stop();syncActor();repaint();});
 window.addEventListener('focus',()=>void badge());
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void badge();else clearTimeout(poll);});
 api.views[notice]=api.views['demo-order-notices']=()=>view('notices');
 api.views[queue]=()=>view('queue');
 repaint();
})();
