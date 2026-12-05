(()=>{
'use strict';
const app=window.ShopEasyStudio;
if(!app||window.ShopEasyPublicStore!==true)return;
const endpoint='/api/v1/account/stripe-store-rewards';
const buyerRoute='stripe-store-rewards',sellerRoute='seller-stripe-store-rewards';
const safe=app.safe,uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const fmt=x=>app.pound((Number.isSafeInteger(x)&&x>=0?x:0)/100,'GEL');
const errors={stripe_rewards_invalid:'გადაამოწმე მონაცემები.',stripe_rewards_forbidden:'ამ მაღაზიის აქციებზე წვდომა არ გაქვს.',
 stripe_rewards_conflict:'პირობები შეიცვალა ან ასეთი კოდი უკვე არსებობს. განაახლე მონაცემები.',stripe_rewards_unavailable:'პარამეტრები ვერ ჩაიტვირთა. სცადე ხელახლა.'};
const report=e=>errors[e?.message]||'ოპერაცია ვერ შესრულდა. სცადე ხელახლა.';
let current=null;
const active=c=>!!c&&c===current&&c.actor===app.state.localUserId&&c.url===location.hash;
const priceMinor=value=>{
 const m=String(value).trim().replace(',','.').match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);
 return m?Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')):null;
};
const lines=x=>Array.isArray(x)?x:[];
const number=x=>Number.isSafeInteger(x)&&x>=0?x:0;
const note='<p>ეს Stripe Sandbox-ის ქულები და კრედიტია. რეალურ თანხაში არ გადაირიცხება.</p>';
const nav=(p,label)=>'<a class="btn btn-white" href="#/'+p+'">'+label+'</a>';
const section=(title,body)=>'<section class="se-dco-box"><h2>'+title+'</h2>'+body+'</section>';
const shell=(title,body,seller)=>'<main class="screen has-nav se-demo-commerce">'+app.referenceCompactHeading(title,seller?'seller-dashboard':'profile')+
 '<div class="se-dco-wrap">'+body+'</div></main>';
async function json(url,body,signal){
 const r=await fetch(url,{cache:'no-store',credentials:'same-origin',signal,
  ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 const data=await r.json().catch(()=>({}));
 if(!r.ok||data.mode!=='sandbox')throw Error(data.error||'stripe_rewards_unavailable');
 return data;
}
async function load(c){
 if(!active(c)||c.loading)return;
 c.loading=true;c.error='';
 const controller=c.abort,keep=()=>active(c)&&c.abort===controller;
 try{
  const args=new URLSearchParams({view:c.seller?'manage':'summary'});
  if(c.seller&&uuid(c.storeId))args.set('storeId',c.storeId);
  const x=await json(endpoint+'?'+args,null,AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]));
  if(keep())c.data=x;
 }catch(e){if(keep())c.error=report(e);}
 finally{if(keep()){c.loading=false;app.render();}}
}
function buyerSummary(x){
 const rows=lines(x.balances);
 return section('მაღაზიების მიხედვით',rows.length?'<ul class="se-dco-returns">'+rows.map(b=>'<li><strong>'+safe(b.storeName||'მაღაზია')+'</strong><p>'+
  number(b.points)+' ქულა · '+safe(fmt(b.creditMinor))+' მაღაზიის კრედიტი</p></li>').join('')+'</ul>':'<p>ქულა და კრედიტი ჯერ არ გაქვს.</p>')+
  '<p>ქულები გერიცხება ჩაბარებულ ნივთებზე, შენახული ღირებულების 1%-ით. დაბრუნებისას ქულები დაკორექტირდება. კრედიტი გამოიყენება მხოლოდ იმავე მაღაზიაში.</p>';
}
function couponForm(){
 return section('ახალი კუპონი','<form data-stripe-rewards-form="coupon_create" class="se-pay-fields"><label>კოდი <input name="code" maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{2,31}" required autocomplete="off"></label>'+
  '<label>ფასდაკლება (%) <input name="percent" type="number" min="1" max="90" step="1" required></label>'+
  '<label>ნივთების მინიმალური ჯამი (₾) <input name="minimum" inputmode="decimal" value="0" required maxlength="10"></label>'+
  '<label>მოქმედების ბოლო დრო (შენი მოწყობილობის დრო) <input name="ends" type="datetime-local" required></label>'+
  '<button class="btn btn-purple" type="submit">კუპონის შექმნა</button></form>');
}
function creditForm(buyers){
 const eligible=lines(buyers).filter(x=>uuid(x.id));
 if(!eligible.length)return section('მაღაზიის კრედიტი','<p>ჯერ არ არსებობს მყიდველი, ვისაც ამ მაღაზიის შეკვეთიდან კრედიტს მიანიჭებ.</p>');
 return section('მაღაზიის კრედიტი','<form data-stripe-rewards-form="credit_grant" class="se-pay-fields">'+
  '<div><label for="stripe-rewards-buyer">მყიდველი</label> <select id="stripe-rewards-buyer" name="buyer" required><option value="">აირჩიე მყიდველი</option>'+
  eligible.map(x=>'<option value="'+safe(x.id)+'">'+safe(x.name||'მყიდველი')+'</option>').join('')+'</select></div>'+
  '<label>კრედიტი (₾) <input name="amount" inputmode="decimal" maxlength="10" required></label>'+
  '<button class="btn btn-purple" type="submit">კრედიტის მინიჭება</button></form>');
}
function manager(x){
 const stores=lines(x.stores).filter(store=>uuid(store.id));
 if(!stores.length)return '<p>დამტკიცებული მაღაზია არ გაქვს.</p>';
 const storeSelect='<label>მაღაზია <select data-stripe-rewards-store>'+stores.map(store=>'<option value="'+safe(store.id)+'"'+(store.id===x.storeId?' selected':'')+'>'+safe(store.name)+'</option>').join('')+'</select></label>';
 const coupons=lines(x.coupons).filter(c=>/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(c.code));
 const formatDate=x=>Number.isFinite(Date.parse(x))?new Intl.DateTimeFormat('ka',{dateStyle:'medium',timeStyle:'short'}).format(new Date(x)):'';
 return storeSelect+(uuid(x.storeId)?section('კუპონები',coupons.length?'<ul class="se-dco-returns">'+coupons.map(c=>'<li><strong>'+safe(c.code)+'</strong><p>'+
  number(c.percent)+'% · მინ. '+safe(fmt(c.minMinor))+' · '+safe(formatDate(c.endsAt))+'</p>'+
  '<button type="button" class="btn btn-white" data-stripe-rewards-toggle="'+safe(c.code)+'" data-next="'+(!c.enabled)+'">'+(c.enabled?'გამორთვა':'ჩართვა')+'</button></li>').join('')+
  '</ul>':'<p>კუპონი ჯერ არ არის.</p>')+couponForm()+creditForm(x.buyers):'');
}
function view(seller){
 const title=seller?'მაღაზიის კუპონები და კრედიტი':'ქულები და მაღაზიის კრედიტი';
 if(window.ShopEasyAccountLoading)return shell(title,'<p role="status">ანგარიში მოწმდება…</p>',seller);
 if(!app.state.localUserId)return shell(title,'<p>ანგარიშში შედი.</p>'+nav('login','შესვლა'),seller);
 if(window.ShopEasyStripeSandbox!==true)return shell(title,'<p>ახალი შეკვეთების ქულები და კრედიტი აქ გამოჩნდება Stripe-ის ჩართვის შემდეგ.</p>',seller);
 if(!active(current||{})){
  current?.abort.abort();
  const c=current={url:location.hash,seller,actor:app.state.localUserId,data:null,abort:new AbortController(),busy:false,storeId:null,error:'',notice:''};
  queueMicrotask(()=>void load(c));
 }
 const c=current;
 return shell(title,note+(c.error?'<p role="alert">'+safe(c.error)+'</p><button class="btn btn-white" type="button" data-stripe-rewards-retry>განახლება</button>':'')+
  (c.notice?'<p role="status">'+safe(c.notice)+'</p>':'')+
  (!c.data&&!c.error?'<p role="status">იტვირთება…</p>':c.data?(seller?manager(c.data):buyerSummary(c.data)):'')+
  (!seller?nav('orders','ჩემი შეკვეთები'):''),seller);
}
function creditAttempt(c,b){
 const scope='eshop_stripe_credit_'+c.actor;
 try{
  const rows=JSON.parse(sessionStorage.getItem(scope)||'[]'),stamp=[b.storeId,b.buyerId,b.amountMinor].join('_');
  const currentRows=lines(rows).filter(x=>Date.now()-x.at<86_400_000&&uuid(x.id));
  const entry=currentRows.find(x=>x.key===stamp)||{key:stamp,id:crypto.randomUUID(),at:Date.now()};
  const saved=currentRows.filter(x=>x.key!==stamp);
  sessionStorage.setItem(scope,JSON.stringify([entry,...saved].slice(0,12)));
  return {id:entry.id,clear:()=>sessionStorage.setItem(scope,JSON.stringify(saved))};
 }catch{return {id:crypto.randomUUID(),clear:()=>{}};}
}
async function send(c,payload,btn,after){
 if(!active(c)||c.busy||!c.seller||!uuid(c.data?.storeId))return;
 c.busy=true;c.error='';c.notice='';btn.disabled=true;
 try{
  await json(endpoint,{...payload,storeId:c.data.storeId},AbortSignal.any([c.abort.signal,AbortSignal.timeout(12000)]));
  after?.();if(active(c)){c.notice='შენახულია.';await load(c);}
 }catch(e){if(active(c)){c.error=report(e);app.render();}}
 finally{c.busy=false;if(btn.isConnected)btn.disabled=false;}
}
document.addEventListener('change',e=>{
 const c=current;if(!e.target.matches?.('[data-stripe-rewards-store]')||!active(c)||c.busy||!uuid(e.target.value))return;
 c.abort.abort();c.abort=new AbortController();c.loading=false;c.data=null;c.notice='';c.storeId=e.target.value;void load(c);app.render();
});
document.addEventListener('click',e=>{
 const c=current;if(!active(c))return;
 const reload=e.target.closest?.('[data-stripe-rewards-retry]');
 if(reload){void load(c);return;}
 const toggle=e.target.closest?.('[data-stripe-rewards-toggle]');if(!toggle)return;
 void send(c,{action:'coupon_set_enabled',code:toggle.dataset.stripeRewardsToggle,enabled:toggle.dataset.next==='true'},toggle);
});
document.addEventListener('submit',e=>{
 const form=e.target,c=current,action=form.dataset?.stripeRewardsForm;
 if(!['coupon_create','credit_grant'].includes(action))return;
 e.preventDefault();if(!active(c)||c.busy||!form.reportValidity())return;
 const f=new FormData(form),btn=form.querySelector('button[type="submit"]');
 const invalid=()=>{c.error=errors.stripe_rewards_invalid;app.render();};
 if(action==='coupon_create'){
  const code=String(f.get('code')).trim().toUpperCase(),percent=Number(f.get('percent')),minMinor=priceMinor(f.get('minimum')),until=new Date(f.get('ends'));
  if(!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code)||!Number.isInteger(percent)||percent<1||percent>90||minMinor===null||!(until>Date.now()))return invalid();
  void send(c,{action,code,percent,minMinor,endsAt:until.toISOString()},btn);
 }else{
  const buyerId=String(f.get('buyer')),amountMinor=priceMinor(f.get('amount'));
  if(!uuid(buyerId)||!amountMinor)return invalid();
  const ticket=creditAttempt(c,{storeId:c.data.storeId,buyerId,amountMinor});
  void send(c,{action,buyerId,id:ticket.id,amountMinor},btn,ticket.clear);
 }
},true);
window.addEventListener('hashchange',()=>{if(current&&!active(current)){current.abort.abort();current=null;}});
app.views[buyerRoute]=()=>view(false);
app.views[sellerRoute]=()=>view(true);
})();
