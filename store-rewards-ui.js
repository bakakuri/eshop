(()=>{
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe, url='/api/v1/account/store-rewards';
 const routes=['store-rewards','seller-store-rewards'];
 const currentRoute=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
 const actor=()=>api.state.localUserId;
 const money=x=>api.pound(Number(x||0)/100,'GEL');
 const points=x=>new Intl.NumberFormat('ka-GE',{maximumFractionDigits:0}).format(Number(x||0));
 const msg=(e)=>{
  const k=String(e?.message||'');
  if(/unauthorized/.test(k))return 'გასაგრძელებლად შედი ანგარიშში.';
  if(/forbidden|permission/.test(k))return 'ამ მაღაზიის აქციების მართვის უფლება არ გაქვს.';
  if(/buyer|account_not_found/.test(k))return 'მითითებული მომხმარებელი ვერ მოიძებნა. გადაამოწმე ელფოსტა.';
  if(/duplicate|conflict/.test(k))return 'ასეთი ჩანაწერი უკვე არსებობს. გადაამოწმე ისტორია.';
  if(/invalid|amount|limit/.test(k))return 'გადაამოწმე შევსებული ველები და თანხა.';
  if(/not_found|unavailable/.test(k))return 'ჩანაწერი აღარ არის ხელმისაწვდომი.';
  return 'მოთხოვნა ვერ შესრულდა. სცადე თავიდან.';
 };
 const card=(title,body)=>'<section class="se-business-card se-store-rewards-card"><h2>'+s(title)+'</h2>'+body+'</section>';
 const button=(label,action,attrs='')=>'<button type="button" class="btn btn-white" data-store-rewards-action="'+action+'" '+attrs+'>'+s(label)+'</button>';
 const input=(label,name,attrs)=>'<label>'+s(label)+'<input name="'+name+'" '+attrs+'></label>';
 const status='<p class="se-store-rewards-message" role="status" aria-live="polite" data-store-rewards-message></p>';
 const fixedNote='100 ₾-ის შესაბამის ნივთებზე გროვდება 100 ქულა (1 ₾-ის ეკვივალენტი). ქულების დახარჯვა ჯერ არ არის ჩართული და მათი განაღდება შეუძლებელია.';
 const creditNote='სასაჩუქრე კრედიტი მხოლოდ მისი გამცემი მაღაზიის შეკვეთას ეხება და არ ნაღდდება.';
 const balance=(label,value)=>'<div><dt>'+s(label)+'</dt><dd>'+s(value)+'</dd></div>';
 const formatDate=x=>{
  const d=new Date(x);return x&&!Number.isNaN(d.getTime())?d.toLocaleString('ka-GE'):'';
 };
 const wrap=(seller,body)=>'<main class="screen has-nav se-business-page se-store-rewards-page">'+
  api.referenceCompactHeading(seller?'მაღაზიის ჯილდოები':'ჩემი მაღაზიების ჯილდოები',seller?'seller-dashboard':'profile')+
  '<header class="se-business-hero"><span>'+ (seller?'მაღაზიის ადმინისტრაცია':'ლოიალობა') +'</span><h2>'+ (seller?'აქციები და კრედიტი':'შენაძენის 1% ქულებში') +
  '</h2><p>'+ (seller?'შექმენი აქციები და აღრიცხე შენი მაღაზიის მიერ დაფინანსებული კრედიტი.':'ქულები ჩაბარებული შესყიდვებიდან გროვდება და თითოეული მაღაზიისთვის ცალკე ჩანს.') +'</p></header>'+body+'</main>';
 const form=(name,body,label)=>'<form data-store-rewards-form="'+name+'">'+body+
  '<button class="btn btn-purple" type="submit">'+s(label)+'</button>'+status+'</form>';
 const campaigns=(data,manage)=>{
  const items=Array.isArray(data)?data.filter(c=>manage||c.enabled):[];
  return items.length?'<ul class="se-store-rewards-list">'+items.map(c=>'<li><strong>'+s(c.title)+'</strong>'+
   (c.description?'<p>'+s(c.description)+'</p>':'')+(manage?'<div class="se-store-rewards-controls"><span class="se-store-rewards-tag">'+
   (c.enabled?'ჩართულია':'გამორთულია')+'</span>'+
   button(c.enabled?'გამორთვა':'ჩართვა','campaign-toggle','data-id="'+s(c.id)+'" data-enabled="'+(!c.enabled)+'" aria-label="'+
   s((c.enabled?'გამორთე აქცია: ':'ჩართე აქცია: ')+c.title)+'"')+'</div>'+status:'')+'</li>').join('')+'</ul>':'<p class="se-business-note">აქცია ჯერ არ არის.</p>';
 };
 function buyer(d){
  const stores=Array.isArray(d.stores)?d.stores:[];
  return '<p class="se-business-note se-store-rewards-notice">'+fixedNote+' '+creditNote+'</p>'+
   (stores.length?'<div class="se-business-grid">'+stores.map(t=>card(t.storeName,
    '<dl class="se-business-kpis">'+balance('ქულები',points(t.pointsMinor))+balance('სასაჩუქრე კრედიტი',money(t.creditMinor))+'</dl>'+
    '<h3>აქტიური აქციები</h3>'+campaigns(t.campaigns,false))).join('')+'</div>':
    card('ჯილდოები ჯერ არ გაქვს','<p>აქ გამოჩნდება დაგროვებული ქულები, მაღაზიის კრედიტი და ხელმისაწვდომი აქციები.</p>'));
 }
 function sellerView(d){
  const stores=Array.isArray(d.stores)?d.stores:[];
  if(!stores.length)return card('მაღაზია ვერ მოიძებნა','<p>აქციების მართვა დამტკიცებული მაღაზიის ადმინისტრაციას შეუძლია.</p>');
  const picker='<label class="se-store-rewards-picker">მაღაზია<select data-store-rewards-picker>'+
   stores.map(t=>'<option value="'+s(t.storeId)+'"'+(t.storeId===d.storeId?' selected':'')+'>'+s(t.storeName)+'</option>').join('')+'</select></label>';
  const list=Array.isArray(d.activity)?d.activity:[];
  const activity=list.length?'<ul class="se-store-rewards-list">'+list.map(a=>'<li><strong>'+
   s(String(a.kind).includes('point')?points(a.amountMinor)+' ქულა':money(a.amountMinor))+'</strong>'+
   (a.reason?'<p>'+s(a.reason)+'</p>':'')+'<small>'+s(formatDate(a.createdAt))+'</small></li>').join('')+'</ul>':'<p>ჩანაწერები ჯერ არ არის.</p>';
  return picker+'<div class="se-business-grid">'+
   card('ახალი აქცია','<p class="se-business-note">აქციის აღწერა მომხმარებლის ჯილდოების გვერდზე ჩანს. ჩართვა ფასს ავტომატურად არ ცვლის.</p>'+
    form('campaign_create',input('აქციის სათაური','title','required maxlength="100"')+
     '<label>აღწერა<textarea name="description" rows="3" required maxlength="400"></textarea></label>','აქციის შექმნა'))+
   card('მაღაზიის აქციები',campaigns(d.campaigns,true))+
   card('სასაჩუქრე კრედიტი','<p class="se-business-note">კრედიტს აფინანსებს შერჩეული მაღაზია და თანხა მხოლოდ ამ მაღაზიასთან არის მიბმული. '+creditNote+'</p>'+
    '<p class="se-business-note" id="store-credit-limit">ერთი დარიცხვის მაქსიმუმი: 10 000 ₾.</p>'+
    form('credit_grant',input('მომხმარებლის ელფოსტა','email','required type="email" maxlength="254"')+
     input('თანხა (₾)','amount','required inputmode="decimal" maxlength="12" placeholder="10.00" aria-describedby="store-credit-limit"')+
     input('გაცემის მიზეზი','reason','required maxlength="120"'),'კრედიტის დარიცხვა'))+
   card('ჯილდოების ისტორია',activity)+'</div>';
 }
 let live;
 const active=c=>c===live&&c.route===currentRoute()&&c.actor===actor();
 async function call(c,{body,signal}={}){
  const q=new URLSearchParams({view:c.seller?'manage':'summary'});
  if(c.seller&&c.storeId)q.set('storeId',c.storeId);
  const r=await fetch(url+(body?'':'?'+q),{credentials:'same-origin',cache:'no-store',signal,
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok||!body&&!Array.isArray(data.stores))throw Error(data.error||'store_rewards_connection');
  return data;
 }
 async function load(c){
  c.controller?.abort();
  const controller=c.controller=new AbortController();
  try{
   const d=await call(c,{signal:controller.signal});
   if(!active(c)||c.controller!==controller)return;
   c.data=d;c.storeId=d.storeId||null;c.error=null;
  }catch(e){if(active(c)&&c.controller===controller&&e.name!=='AbortError')c.error=e;}
  finally{if(c.controller===controller){c.controller=null;if(active(c))api.render();}}
 }
 function show(seller){
  if(window.ShopEasyAccountLoading)return wrap(seller,'<p role="status">იტვირთება…</p>');
  if(!actor())return wrap(seller,card('შედი ანგარიშში','<a class="btn btn-purple" href="#/login">შესვლა</a>'));
  if(!live||!active(live)){
   live?.controller?.abort();
   const c=live={actor:actor(),route:currentRoute(),seller,data:null,storeId:null,error:null,busy:false};
   queueMicrotask(()=>{if(active(c))void load(c);});
  }
  const c=live;
  return wrap(seller,(c.saved?'<p role="status" class="se-store-rewards-notice">'+s(c.saved)+'</p>':'')+
   (c.error?card('ვერ ჩაიტვირთა','<p role="alert">'+s(msg(c.error))+'</p>'+button('ხელახლა ცდა','reload')):
    !c.data?'<p role="status">იტვირთება…</p>':seller?sellerView(c.data):buyer(c.data)));
 }
 function bodyFor(c,f){
  const fields=new FormData(f), read=k=>String(fields.get(k)||'').trim();
  const action=f.dataset.storeRewardsForm, storeId=c.data?.storeId;
  if(!storeId)throw Error('store_rewards_invalid');
  if(action==='campaign_create')return {action,storeId,title:read('title'),description:read('description').replace(/\s+/g,' ')};
  if(action!=='credit_grant')throw Error('store_rewards_invalid');
  const raw=read('amount').replace(',','.');
  if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw))throw Error('store_rewards_invalid');
  const [whole,fraction='']=raw.split('.'), amountMinor=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  if(amountMinor<=0||amountMinor>1000000)throw Error('store_rewards_invalid');
  const payload={action,storeId,buyerEmail:read('email').toLowerCase(),amountMinor,reason:read('reason')};
  const stamp=JSON.stringify(payload), previous=c.creditDraft;
  const requestId=previous?.stamp===stamp?previous.requestId:crypto.randomUUID();
  c.creditDraft={stamp,requestId};
  return {...payload,requestId};
 }
 async function mutate(c,body,target){
  if(!c.seller||!c.data?.storeId||c.busy)return;
  const trigger=target.matches('form')?target.querySelector('[type=submit]'):target;
  const display=target.closest('form,li')?.querySelector('[data-store-rewards-message]');
  c.busy=true;trigger.disabled=true;
  const picker=document.querySelector('[data-store-rewards-picker]');
  if(picker)picker.disabled=true;
  if(display)display.textContent='ინახება…';
  try{
   await call(c,{body});if(!active(c))return;
   if(body.action==='credit_grant')c.creditDraft=null;
   c.saved=body.action==='credit_grant'?'კრედიტი დარიცხულია.':'აქცია შენახულია.';
   await load(c);
  }catch(e){if(active(c)&&display)display.textContent=msg(e);}
  finally{c.busy=false;trigger.disabled=false;if(picker)picker.disabled=false;}
 }
 api.views[routes[0]]=()=>show(false);
 api.views[routes[1]]=()=>show(true);
 document.addEventListener('submit',e=>{
  const f=e.target,c=live;
  if(!f.matches?.('[data-store-rewards-form]')||!c||!active(c))return;
  e.preventDefault();
  try{void mutate(c,bodyFor(c,f),f);}catch(error){f.querySelector('[data-store-rewards-message]').textContent=msg(error);}
 });
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-store-rewards-action]'),c=live;
  if(!b||!c||!active(c))return;
  e.preventDefault();
  if(b.dataset.storeRewardsAction==='reload'){c.error=null;void load(c);api.render();return;}
  if(b.dataset.storeRewardsAction==='campaign-toggle')void mutate(c,{action:'campaign_set_enabled',storeId:c.data.storeId,campaignId:b.dataset.id,enabled:b.dataset.enabled==='true'},b);
 });
 document.addEventListener('change',e=>{
  const c=live;
  if(!e.target.matches?.('[data-store-rewards-picker]')||!c||!active(c)||c.busy)return;
  c.storeId=e.target.value;c.saved='';c.data=null;void load(c);api.render();
 });
 window.addEventListener('hashchange',()=>{
  if(live&&!active(live)){live.controller?.abort();live=null;}
 });
})();
