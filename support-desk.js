(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api||!window.ShopEasyPublicStore)return;
 const {views,state,safe,go,render}=api;
 const pages=['support','help-center','admin-helpdesk'];
 const text={
  unauthorized:'ხელახლა შედი ანგარიშში.',support_ticket_closed:'მიმართვა დახურულია.',support_ticket_missing:'მიმართვა ვერ მოიძებნა.',
  invalid_support_text:'შეავსე ველები და გადაამოწმე ტექსტის სიგრძე.',support_rate_limit:'მოთხოვნების ზღვარი ამოიწურა. სცადე მოგვიანებით.',
  support_thread_limit:'ეს მიმოწერა შევსებულია. საჭიროების შემთხვევაში შექმენი ახალი მიმართვა.',
  invalid_support_order:'შეკვეთის ნომერი არასწორია.',support_order_missing:'ეს შეკვეთა შენს ანგარიშზე ვერ მოიძებნა.',
  support_order_context_unavailable:'შეკვეთაზე მიბმული დახმარება დროებით მიუწვდომელია. მოგვიანებით სცადე.',
  support_archive_requires_closed:'არქივში გადატანამდე დახურე მიმართვა.'
 };
 const btn=(label,action,primary=false)=>'<button type="button" class="btn '+(primary?'btn-purple':'btn-white')+'" data-act="'+safe(action)+'">'+safe(label)+'</button>';
 const isFounder=()=>state.publicFounder===true&&state.localRole==='admin'&&!!state.localUserId;
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
 const orderNo=id=>'ES-'+id.toUpperCase();
 const orderStages={unfulfilled:'მიღებულია',pending:'მიღებულია',preparing:'მზადდება',ready_for_pickup:'მზადაა გასატანად',
  shipped:'გაგზავნილია',in_transit:'გზაშია',delivered:'ჩაბარებულია',cancelled:'გაუქმებულია',refunded:'თანხა დაბრუნებულია'};
 const payStages={pending:'ელოდება გადახდას',processing:'გადახდა მოწმდება',paid:'გადახდა დადასტურებულია',
  declined:'გადახდა ვერ შესრულდა',expired:'გადახდის ვადა ამოიწურა',cancelled:'გადახდა გაუქმებულია',refunded:'თანხა დაბრუნებულია'};
 const orderLink=(id,admin=false)=>'<a href="#/demo-order?id='+encodeURIComponent(id)+'&role='+(admin?'admin':'buyer')+'">შეკვეთა '+safe(orderNo(id))+'</a>';
 const current=()=>{
  const [page,search]=location.hash.replace(/^#\/?/,'').split('?');const query=new URLSearchParams(search||'');
  const id=query.get('id')||null,archive=query.get('archive')==='1',order=query.get('order');
  return {page,id,archive,orderId:page==='support'&&!id&&!archive&&uuid(order)?order:null};
 };
 const route=(r,id=null,archive=r.archive)=>r.page+(id?'?id='+encodeURIComponent(id)+(archive?'&archive=1':''):archive?'?archive=1':'');
 const key=r=>route(r,r.id)+(!r.id&&!r.archive&&r.orderId?'?order='+encodeURIComponent(r.orderId):'');
 const scope=r=>r.page==='admin-helpdesk'?'founder':'customer';
 const label=r=>scope(r)==='founder'?'მხარდაჭერის მიმართვები':'დახმარება';
 const date=value=>new Date(value).toLocaleString('ka-GE',{dateStyle:'short',timeStyle:'short'});
 let cache=new Map(),loads=new Map(),seen=new Map(),epoch=0,saving=false,error=null,timer;
 const pendingDrafts=new Map();
 function shell(r,body){
  const admin=scope(r)==='founder';
  return '<main class="screen p4-screen se-account-page has-nav se-support '+(admin?'se-admin p4-admin-screen':'')+'"><div class="se-account-toolbar">'+btn(admin?'პანელი':'პროფილი',admin?'route:admin-dashboard':'route:profile')+'<span>ShopEasy</span></div><header class="se-account-intro"><div><p>'+(admin?'დამაარსებლის სივრცე':'ჩემი ანგარიში')+'</p><h1>'+safe(label(r))+'</h1></div></header>'+body+'</main>';
 }
 async function request(r,body=null){
  const url='/api/v1/'+(scope(r)==='founder'?'admin':'account')+'/support'+(body?'':r.id?'?id='+encodeURIComponent(r.id):r.archive?'?archive=1':'');
  const response=await fetch(url,{cache:'no-store',credentials:'same-origin',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,userId:state.localUserId})}:{})});
  const data=await response.json();if(!response.ok)throw Error(data.error||'request_failed');return data;
 }
 async function orderContext(r,id){
  if(!uuid(id))return null;
  try{
   const role=scope(r)==='founder'?'admin':'buyer';
   const response=await fetch('/api/v1/account/local-commerce?'+new URLSearchParams({id,role}),{
    cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(6000)});
   if(!response.ok)return null;
   const o=(await response.json()).order;
   if(o?.id!==id||o.role!==role||o.rehearsal||!o.stripeAftercare)return null;
   const fulfilled=['paid','partially_refunded'].includes(o.paymentStatus);
   const stages=fulfilled?orderStages:payStages,key=fulfilled?o.fulfillmentStatus:o.paymentStatus;
   const stage=o.delivery==='pickup'&&key==='shipped'?'მზადაა გასატანად':Object.hasOwn(stages,key)?stages[key]:null;
   return {id,stage};
  }catch{return null;}
 }
 function orderStatus(meta){return meta?.stage?'<small class="se-support-order-stage">შეკვეთის ეტაპი: '+safe(meta.stage)+'</small>':'';}
 function eligible(r){return pages.includes(r.page)&&!!state.localUserId&&(scope(r)!=='founder'||isFounder());}
 function schedule(){clearTimeout(timer);if(!document.hidden&&eligible(current()))timer=setTimeout(()=>void load(current()),20_000);}
 function receipt(r,data){
  if(document.hidden||saving||!r.id||scope(r)==='founder'&&!isFounder())return;
  const peer=scope(r)==='founder'?'customer':'founder',through=[...data.messages].reverse().find(m=>m.author===peer)?.id;
  if(!through||seen.get(key(r))===through)return;
  const turn=epoch;seen.set(key(r),through);
  window.requestAnimationFrame(()=>{
   if(turn!==epoch||key(current())!==key(r)||document.hidden){if(turn===epoch&&seen.get(key(r))===through)seen.delete(key(r));return;}
   request(r,{action:'read',id:r.id,through}).catch(()=>{if(turn===epoch&&seen.get(key(r))===through)seen.delete(key(r));});
  });
 }
 async function load(r){
  if(!eligible(r)||document.hidden||loads.has(key(r)))return;
  const k=key(r),turn=epoch;
  loads.set(k,turn);
  try{
   const data=await request(r);
   if(turn!==epoch||!eligible(r))return;
   const orderId=r.orderId||data.ticket?.orderId;
   if(uuid(orderId))data.orderContext=await orderContext(r,orderId);
   if(turn!==epoch||!eligible(r))return;
   const before=cache.get(k),wasError=error?.key===k;
   cache.set(k,data);
   if(wasError)error=null;
   if(key(current())===k&&!saving){
    if(wasError||JSON.stringify(before)!==JSON.stringify(data))render();
    if(r.id)receipt(r,data);
   }
  }catch(e){if(turn===epoch&&key(current())===k&&!saving){error={key:k,message:e.message};render();}}
  finally{if(turn===epoch){loads.delete(k);schedule();}}
 }
 async function change(r,b){
  if(!eligible(r)||saving)return;
  const k=key(r),turn=epoch;saving=true;
  const submit=document.querySelector('#support-form button[type=submit]');if(submit)submit.disabled=true;
  try{
   const data=await request(r,b);
   if(turn!==epoch||!eligible(r))return;
   if(key(current())!==k)return;
   const oldContext=cache.get(k)?.orderContext;
   if(oldContext?.id===data.ticket?.orderId)data.orderContext=oldContext;
   else if(uuid(data.ticket?.orderId))data.orderContext=await orderContext(r,data.ticket.orderId);
   if(turn!==epoch||!eligible(r)||key(current())!==k)return;
   error=null;
   const keep=pendingDrafts.get(k)||{};
   if(b.action==='create'||b.action==='reply')pendingDrafts.delete(k);
   else if(typeof keep.message==='string')pendingDrafts.set(k,keep);
   cache.delete(route(r,null,false));cache.delete(route(r,null,true));
   const next={...r,id:data.ticket.id};
   cache.set(key(next),data);
   if(b.action==='archive'){go(route(r,null,r.archive));return;}
   if(b.action==='create'){go(key(next));return;}
   render();receipt(next,data);
  }catch(e){if(turn===epoch&&key(current())===k){error={key:k,message:e.message};render();}}
  finally{if(turn===epoch){saving=false;if(submit?.isConnected)submit.disabled=false;schedule();}}
 }
 function warning(r){return error?.key===key(r)?'<p class="se-panel-warning" role="alert">'+safe(text[error.message]||'მონაცემების მიღება ვერ მოხერხდა. სცადე ხელახლა.')+'</p>':'';}
 function compose(r,open,meta=null){
  if(!open&&r.archive)return '';
  if(!open&&r.orderId&&!meta)return '<section class="se-support-thread"><h2>შეკვეთაზე დახმარება</h2><p>დადასტურებული შეკვეთის მონაცემები ვერ მოიძებნა. საცდელი შეკვეთები მხარდაჭერის რიგში არ იგზავნება.</p><a href="#/support">ზოგადი დახმარება</a></section>';
  const c=pendingDrafts.get(key(r))||{};
  return '<form id="support-form" class="se-address-form p4-white-list"><h2>'+(open?'უპასუხე':'ახალი მიმართვა')+'</h2>'+
   (!open?'<label>თემა<input id="se-support-subject" name="subject" required maxlength="120" value="'+safe(c.subject??(r.orderId?'დახმარება შეკვეთაზე':''))+'"></label>'+(r.orderId?'<p>'+orderLink(r.orderId)+' · ნომერი ავტომატურად დაერთვება.</p>'+orderStatus(meta):'')+'<p>მიმართვას ნახავ შენ და დამაარსებელი. არ მიუთითო პაროლი ან გადახდის მონაცემები.</p>':'')+
   '<label>შეტყობინება<textarea id="se-support-message" name="message" rows="4" maxlength="2000" required>'+safe(c.message||'')+'</textarea></label><button class="btn btn-purple" type="submit">'+(open?'პასუხის გაგზავნა':'მიმართვის გაგზავნა')+'</button></form>';
 }
 function screen(r){
  if(window.ShopEasyAccountLoading)return shell(r,'<p role="status">ანგარიში მოწმდება…</p>');
  if(!state.localUserId)return shell(r,'<p>მხარდაჭერისთვის შედი ანგარიშში.</p>'+btn('შესვლა','route:login',true));
  if(!eligible(r))return shell(r,'<p>ამ გვერდზე წვდომა მხოლოდ დამაარსებელს აქვს.</p>');
  const data=cache.get(key(r));
  if(!data&&!loads.has(key(r))&&error?.key!==key(r))queueMicrotask(()=>void load(r));
  const refresh=btn('განახლება','support-refresh');
  if(!data)return shell(r,warning(r)+(error?.key===key(r)?refresh:'<p role="status">იტვირთება…</p>'));
  if(r.id){
   const t=data.ticket,closed=t.status==='closed',archived=t.archived===true;
   const messages=data.messages.map(m=>'<li class="se-support-message '+(m.author===scope(r)?'is-own':'')+'"><strong>'+safe(m.author===scope(r)?'შენ':m.author==='founder'?'მხარდაჭერა':'მომხმარებელი')+'</strong><time>'+safe(date(m.createdAt))+'</time><p>'+safe(m.body)+'</p></li>').join('');
   return shell(r,'<div class="se-account-actions">'+btn('სია','route:'+route(r,null,archived))+refresh+'</div>'+warning(r)+'<section class="se-support-thread"><h2>'+safe(t.subject)+'</h2>'+(uuid(t.orderId)?'<p>'+orderLink(t.orderId,scope(r)==='founder')+'</p>'+orderStatus(data.orderContext):'')+'<p>'+(closed?'მიმართვა დახურულია.':'მიმართვა ღიაა.')+'</p><ol aria-label="მიმოწერა">'+messages+'</ol></section>'+
    (closed?btn(archived?'არქივიდან აღდგენა':'არქივში გადატანა','support-archive'):compose(r,true)+btn('მიმართვის დახურვა','support-close')));
  }
  return shell(r,warning(r)+'<div class="se-account-actions">'+btn(r.archive?'შემოსულები':'არქივი','route:'+route(r,null,!r.archive))+refresh+'</div>'+
   '<h2>'+(r.archive?'არქივი':'შემოსულები')+'</h2>'+(!r.archive&&data.unread?'<p role="status">'+safe(data.unread)+' წაუკითხავი მიმართვა</p>':'')+
   '<div class="p4-white-list se-support-list">'+(data.tickets.length?data.tickets.map(t=>'<article class="p4-setting-row"><div><b>'+safe(t.subject)+'</b><p>'+safe(date(t.updatedAt))+' · '+(t.status==='closed'?'დახურულია':'ღიაა')+(t.unread?' · წაუკითხავი':'')+'</p></div>'+btn('გახსნა','route:'+route(r,t.id))+'</article>').join(''):'<p>მიმართვები არ არის.</p>')+'</div>'+
   (scope(r)==='customer'?compose(r,false,data.orderContext):''));
 }
 for(const page of pages)views[page]=()=>screen({...current(),page});
 document.addEventListener('input',event=>{
  if(event.target.form?.id!=='support-form')return;
  const k=key(current());pendingDrafts.set(k,{...pendingDrafts.get(k),[event.target.name]:event.target.value});
 });
 document.addEventListener('submit',event=>{
  if(event.target.id!=='support-form')return;
  event.preventDefault();event.stopImmediatePropagation();
  if(!event.target.reportValidity())return;
  const r=current(),values=new FormData(event.target);
  void change(r,r.id?{action:'reply',id:r.id,message:values.get('message')}:{action:'create',subject:values.get('subject'),message:values.get('message'),...(r.orderId?{orderId:r.orderId}:{})});
 },true);
 document.addEventListener('click',event=>{
  const action=event.target.closest('[data-act]')?.dataset.act;
  if(!['support-refresh','support-close','support-archive'].includes(action))return;
  event.preventDefault();event.stopImmediatePropagation();
  const r=current();
  if(action==='support-refresh'){void load(r);return;}
  if(action==='support-close'){if(!confirm('მიმართვის დახურვის შემდეგ პასუხის გაგზავნა შეუძლებელი იქნება. დავხუროთ?'))return;void change(r,{action:'close',id:r.id});}
  else {const ticket=cache.get(key(r))?.ticket;if(ticket)void change({...r},{action:'archive',id:r.id,archived:ticket.archived!==true});}
 },true);
 window.addEventListener('eshop-account-changed',()=>{++epoch;cache.clear();loads.clear();seen.clear();pendingDrafts.clear();saving=false;error=null;clearTimeout(timer);if(eligible(current()))void load(current());});
 window.addEventListener('focus',()=>void load(current()));
 window.addEventListener('hashchange',()=>{clearTimeout(timer);if(eligible(current()))void load(current());});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else void load(current());});
 if(eligible(current()))void load(current());
})();
