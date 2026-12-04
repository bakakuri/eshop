(()=>{
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe, endpoint='/api/v1/account/business-rewards', paths=['business-rewards','admin-business-rewards'];
 const errorLabels={rewards_invalid:'გადაამოწმე შევსებული ველები.',rewards_unauthorized:'გასაგრძელებლად შედი ანგარიშში.',rewards_forbidden:'ამ მოქმედებისთვის დამფუძნებლის წვდომაა საჭირო.',rewards_unavailable:'კოდი ვადაგასულია ან ამ პროდუქტზე მიუწვდომელია.',rewards_account_not_found:'მითითებული აქტიური ანგარიში ვერ მოიძებნა.',rewards_duplicate:'ასეთი ჩანაწერი უკვე არსებობს.'};
 const errorText=x=>Object.hasOwn(errorLabels,x)?errorLabels[x]:'მონაცემების მიღება ვერ მოხერხდა. სცადე ხელახლა.';
 const route=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
 const actor=()=>api.state.localUserId;
 const date=x=>{const d=new Date(x);return x&&Number.isFinite(d.getTime())?d.toLocaleString('ka-GE'):'';};
 const money=x=>api.pound(Number(x)/100,'GEL');
 const card=(title,body)=>'<section class="se-business-card"><h2>'+title+'</h2>'+body+'</section>';
 const button=(label,action,attrs='')=>'<button type="button" class="btn btn-white" data-rewards-action="'+action+'" '+attrs+'>'+label+'</button>';
 const submit=(label)=>'<button class="btn btn-purple" type="submit">'+label+'</button>';
 const field=(label,name,attrs)=>'<label>'+label+'<input name="'+name+'" '+attrs+'></label>';
 const notice=()=>'<p role="status" data-rewards-message></p>';
 const fixedNotice='ქულები და სარეკლამო კრედიტი აქ მხოლოდ აღირიცხება. მათი გამოყენება, თანხის გადარიცხვა ან გატანა ჯერ არ არის ჩართული.';
 const minor=(v)=>{
  const raw=String(v??'').trim().replace(',','.');
  if(!/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(raw))throw Error('rewards_invalid');
  return Math.round(Number(raw)*100);
 };
 const make=(title,body,admin)=>'<main class="screen has-nav se-business-page">'+api.referenceCompactHeading(title,admin?'admin-dashboard':'profile')+body+'</main>';
 const form=(name,body,button)=>'<form data-rewards-form="'+name+'">'+body+'<div class="se-business-actions">'+submit(button)+'</div>'+notice()+'</form>';
 const creditList=(credits,admin)=>credits?.length?'<ul>'+credits.map(c=>'<li><strong>'+s(money(c.amountMinor))+'</strong> · '+s(c.note)+
  '<small> · '+s(date(c.createdAt))+(admin?' · '+s(c.email):'')+'</small>'+
  (c.revokedAt?' · გაუქმებულია':admin?' '+button('გაუქმება','credit_revoke','data-id="'+s(c.id)+'"'):'')+'</li>').join('')+'</ul>':'<p>კრედიტის ჩანაწერი ჯერ არ არის.</p>';
 function member(d){
  const list=(api.state.items||[]).filter(p=>p?.currency==='GEL'&&p.id&&p.title&&Number(p.stock)>0).slice(0,100);
  return '<div class="se-business-grid">'+card('ლოიალობის ქულები','<p class="se-business-kpis"><strong>'+s(d.points)+'</strong> ქულა</p>'+
   '<p>ერთ ჩაბარებულ შეკვეთაზე ირიცხება ერთი ქულა. გაუქმებულ და დასაბრუნებელ შეკვეთებს არ ვითვლით. ქულა ნაღდი ფული არ არის და ამ ეტაპზე ფასს არ ცვლის.</p>')+
   card('კუპონის შემოწმება','<p>საბაზო ფასის წინასწარი დათვლა, ვარიანტისა და მიწოდების გარეშე. ფასდაკლება აისახება მხოლოდ მაშინ, თუ კუპონს გამყიდველი შეთავაზებაში დაამატებს და შენ პირობებს დაადასტურებ.</p>'+
    (list.length?form('coupon_preview',field('კუპონის კოდი','code','required minlength="3" maxlength="32" autocomplete="off" autocapitalize="characters"')+
     '<label>პროდუქტი<select name="productId" required><option value="">აირჩიე პროდუქტი</option>'+list.map(p=>'<option value="'+s(p.id)+'">'+s(p.title)+'</option>').join('')+'</select></label>'+
     field('რაოდენობა','quantity','required type="number" min="1" max="99" step="1" value="1"'),'შემოწმება'):'<p>ლარში ხელმისაწვდომი პროდუქტები ჯერ არ ჩანს.</p>'))+
   card('სასაჩუქრე კრედიტი','<p class="se-business-kpis"><strong>'+s(money(d.creditMinor))+'</strong></p><p>'+fixedNotice+'</p>'+creditList(d.credits,false))+'</div>';
 }
 function management(d){
  const list=d.coupons?.length?'<ul>'+d.coupons.map(c=>'<li><strong>'+s(c.code)+'</strong> · '+s(c.name)+' · '+s(c.percent)+'%'+
   '<small> · მინ. '+s(money(c.minimumMinor))+' · '+s(date(c.endsAt))+' · '+(c.active?'აქტიურია':'არააქტიურია')+'</small>'+
   (Date.parse(c.endsAt)>Date.now()?' '+button(c.enabled?'შეჩერება':'ჩართვა','coupon_set_enabled','data-code="'+s(c.code)+'" data-enabled="'+(!c.enabled)+'"'):'')+'</li>').join('')+'</ul>':'<p>კუპონი ჯერ არ არის შექმნილი.</p>';
  return '<div class="se-business-grid">'+card('კუპონის შექმნა','<p>კოდი შეკვეთის თანხას ავტომატურად არ ცვლის. თითო შეთავაზებაზე მის გამოყენებას და დაფინანსებას გამყიდველი ცალკე ადასტურებს.</p>'+
   form('coupon_create',field('სახელი','name','required maxlength="100"')+field('კოდი','code','required maxlength="32" minlength="3" autocomplete="off" autocapitalize="characters"')+
    field('ფასდაკლება (%)','percent','required type="number" min="1" max="75" step="1"')+field('მინიმალური ნივთების ფასი (₾)','minimum','required inputmode="decimal" value="0"')+
    field('მოქმედებს თარიღამდე (მოწყობილობის დრო)','endsAt','required type="datetime-local"'),'კუპონის შექმნა'))+
   card('კუპონები',list+notice())+
   card('სასაჩუქრე კრედიტის აღრიცხვა','<p>'+fixedNotice+'</p>'+
    form('credit_grant',field('მომხმარებლის ელფოსტა','email','required type="email" maxlength="254"')+
     field('თანხა (₾)','amount','required inputmode="decimal"')+field('მომხმარებლისთვის ხილული აღწერა','note','required maxlength="120"'),'აღრიცხვა'))+
   card('კრედიტის ჩანაწერები',creditList(d.credits,true)+notice())+'</div>';
 }
 let live=null;
 async function call(admin,body,signal){
  const r=await fetch(endpoint+(body?'':admin?'?view=admin':''),{
   method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal,
   ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  });
  const result=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(result.error||'rewards_connection');
  return result;
 }
 const current=c=>!!c&&c===live&&c.route===route()&&c.actor===actor();
 async function load(c){
  if(c.controller)return;
  const controller=new AbortController();c.controller=controller;
  try{const data=await call(c.admin,null,controller.signal);if(current(c)){c.data=data;c.error='';}}catch(e){if(current(c)&&e.name!=='AbortError')c.error=e.message;}
  finally{c.controller=null;if(current(c))api.render();}
 }
 function show(admin){
  const title=admin?'კუპონები და ჯილდოები':'ჩემი ჯილდოები';
  if(!actor()||admin&&api.state.publicFounder!==true)
   return make(title,card('წვდომა შეზღუდულია','<p>'+(!actor()?'გასაგრძელებლად შედი ანგარიშში.':'ეს გვერდი მხოლოდ დამფუძნებელს შეუძლია გახსნას.')+'</p>'+
    (!actor()?'<a href="#/login">შესვლა</a>':'')),admin);
  if(live?.actor!==actor()||live?.route!==route()){
   live?.controller?.abort();
   const c=live={actor:actor(),route:route(),admin,data:null,error:'',busy:false,request:null};
   queueMicrotask(()=>{if(current(c))void load(c);});
  }
  const c=live;
  return make(title,c.error?card('ვერ ჩაიტვირთა','<p role="alert">'+s(errorText(c.error))+'</p>'+button('ხელახლა ცდა','reload')):
   !c.data?'<p role="status">იტვირთება…</p>':(c.banner?'<p role="status">'+s(c.banner)+'</p>':'')+(admin?management(c.data):member(c.data)),admin);
 }
 const draftIds=new WeakMap();
 function bodyFor(f){
  const d=new FormData(f),read=k=>String(d.get(k)||'').trim(),code=read('code').toUpperCase();
  const action=f.dataset.rewardsForm;
  if(action==='coupon_preview')return {action,code,productId:read('productId'),quantity:Number(read('quantity'))};
  if(action==='coupon_create'){
   const end=new Date(read('endsAt'));
   if(!Number.isFinite(end.getTime()))throw Error('rewards_invalid');
   return {action,code,name:read('name'),percent:Number(read('percent')),minimumMinor:minor(read('minimum')),endsAt:end.toISOString()};
  }
  if(action==='credit_grant'){
   const fields={email:read('email').toLowerCase(),amountMinor:minor(read('amount')),note:read('note')};
   const stamp=JSON.stringify(fields),prev=draftIds.get(f),id=prev?.stamp===stamp?prev.id:crypto.randomUUID();
   draftIds.set(f,{stamp,id});
   return {action,id,...fields};
  }
  throw Error('rewards_invalid');
 }
 async function mutate(c,body,target){
  const display=target.closest('form,.se-business-card')?.querySelector('[data-rewards-message]');
  if(c.busy)return;
  const trigger=target.tagName==='FORM'?target.querySelector('[type=submit]'):target;
  const ctl=new AbortController();c.request=ctl;c.busy=true;trigger.disabled=true;
  if(display)display.textContent='იტვირთება…';
  try{
   const result=await call(c.admin,body,ctl.signal);if(!current(c))return;
   if(body.action==='coupon_preview'){
    if(display)display.textContent=result.eligible?
     ('საბაზო ჯამი '+money(result.subtotalMinor)+' · სავარაუდო ფასდაკლება '+money(result.discountMinor)+' · სავარაუდო ფასი '+money(result.projectedMinor)+'. შეკვეთაზე არ გავრცელებულა.') :
     ('მინიმალური ნივთების ფასი: '+money(result.minimumMinor)+'. შეკვეთაზე არ გავრცელებულა.');
   }else{
    c.banner='ცვლილება შენახულია.';
    await load(c);
   }
  }catch(e){if(display&&current(c)&&e.name!=='AbortError')display.textContent=errorText(e.message);}
  finally{if(c.request===ctl)c.request=null;c.busy=false;trigger.disabled=false;}
 }
 api.views['business-rewards']=()=>show(false);
 api.views['admin-business-rewards']=()=>show(true);
 document.addEventListener('submit',e=>{
  const f=e.target,c=live;
  if(!f.matches?.('[data-rewards-form]')||!current(c))return;
  e.preventDefault();
  try{void mutate(c,bodyFor(f),f);}catch(e){const n=f.querySelector('[data-rewards-message]');if(n)n.textContent=errorText(e.message);}
 });
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-rewards-action]'),c=live;
  if(!b||!current(c))return;
  const action=b.dataset.rewardsAction;
  if(action==='reload'){c.error='';void load(c);api.render();return;}
  if(action==='coupon_set_enabled')void mutate(c,{action,code:b.dataset.code,enabled:b.dataset.enabled==='true'},b);
  if(action==='credit_revoke'&&confirm('გაუქმდეს სარეკლამო კრედიტის ჩანაწერი?'))void mutate(c,{action,id:b.dataset.id},b);
 });
 const stop=()=>{live?.controller?.abort();live?.request?.abort();live=null;};
 window.addEventListener('hashchange',()=>{if(live&&live.route!==route()||!paths.includes(route()))stop();});
 window.addEventListener('eshop-account-changed',stop);
})();
