(()=>{
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe,endpoint='/api/v1/account/business-finance';
 const scopes={
  'business-finance':{view:'buyer',title:'ჩემი გადახდის ჩანაწერები',back:'profile'},
  'seller-business-finance':{view:'seller',title:'მაღაზიის ფინანსური ჩანაწერები',back:'seller-dashboard'},
  'admin-business-finance':{view:'founder',title:'ფინანსური აღრიცხვა',back:'admin-dashboard'}
 };
 const stages={requested:'მოთხოვნა',awaiting_payment:'გადახდას ელოდება',paid:'ხელით დადასტურებულია',preparing:'მზადდება',shipped:'გაგზავნილია',delivered:'ჩაბარებულია'};
 const resolutions={approved:'დამტკიცებულია',pending:'განხილვაშია',rejected:'უარყოფილია'};
 const path=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
 let context=null;
 const makeKey=scope=>scope&&api.state.localUserId?[api.state.localUserId,scope.view].join(':'):'';
 const live=c=>context===c&&c.key===makeKey(scopes[path()]);
 const jsonMoney=(raw,currency)=>{
  if(!/^[0-9]{1,30}$/.test(raw??'')||!/^(GEL|EUR|GBP|USD)$/.test(currency))return '—';
  const n=BigInt(raw),dec=String(n%100n).padStart(2,'0');
  return new Intl.NumberFormat('ka',{style:'currency',currency,minimumFractionDigits:2})
   .formatToParts(n/100n).map(p=>p.type==='fraction'?dec:p.value).join('');
 };
 const day=new Intl.DateTimeFormat('ka',{dateStyle:'medium',timeStyle:'short'});
 const stamp=value=>value&&!Number.isNaN(Date.parse(value))?day.format(new Date(value)):'—';
 const btn=(title,mark,variant='btn-white')=>'<button type="button" class="btn '+variant+'" '+mark+'>'+s(title)+'</button>';
 const summary=data=>'<div class="se-business-kpis">'+(data.currencies||[]).map(x=>
  '<section class="se-business-card"><h2>'+s(x.currency)+'</h2><p>ხელით დადასტურებული მთლიანი ღირებულება</p><strong>'+
  s(jsonMoney(x.grossMinor,x.currency))+'</strong><p>'+s(x.confirmed)+' დადასტურებული · '+s(x.awaiting)+' გადახდის მოლოდინში</p></section>').join('')+'</div>';
 function record(row){
  const validId=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(row.id);
  if(!validId)return '';
  const rowRefunds=[
   row.cancellation&&resolutions[row.cancellation]?'გაუქმება: '+resolutions[row.cancellation]:'',
   row.wholeReturn&&resolutions[row.wholeReturn]?'სრული დაბრუნების მოთხოვნა: '+resolutions[row.wholeReturn]:'',
   ...Object.entries(row.partialReturns||{}).filter(([state])=>Object.hasOwn(resolutions,state))
    .map(([state,count])=>'ნაწილობრივი დაბრუნება: '+count+' · '+resolutions[state])
  ].filter(Boolean);
  return '<article class="se-business-card"><h2>'+s(row.title||'შეკვეთა')+'</h2><p aria-label="შეკვეთის ეტაპი">'+s(stages[row.stage]||'—')+'</p>'+
   '<dl><div><dt>ნივთები</dt><dd>'+s(jsonMoney(row.subtotalMinor,row.currency))+'</dd></div>'+
   '<div><dt>მიწოდება</dt><dd>'+s(jsonMoney(row.deliveryMinor,row.currency))+'</dd></div>'+
   '<div><dt>შეთანხმებული ჯამი</dt><dd>'+s(jsonMoney(row.totalMinor,row.currency))+'</dd></div>'+
   (row.paymentConfirmed?'<div><dt>ხელით დადასტურების დრო</dt><dd>'+s(stamp(row.confirmedAt))+'</dd></div>':'')+'</dl>'+
   (rowRefunds.length?'<ul>'+rowRefunds.map(x=>'<li>'+s(x)+'</li>').join('')+'</ul><p>მოთხოვნის დამტკიცება თანხის დაბრუნებას არ ადასტურებს.</p>':'')+
   '<div class="se-business-actions"><a class="btn btn-white" href="#/purchase-chat?id='+s(row.id)+'">შეკვეთის ნახვა</a>'+
   (row.paymentConfirmed?btn('აღრიცხვის ჩანაწერი (JSON)','data-se-finance-record="'+s(row.id)+'"'):'')+'</div></article>';
 }
 const shell=(scope,content)=>'<main class="screen has-nav ref-screen se-business-page">'+api.referenceCompactHeading(scope.title,scope.back)+content+'</main>';
 function paint(scope){
  if(window.ShopEasyAccountLoading)return shell(scope,'<p role="status">ანგარიში იტვირთება…</p>');
  const key=makeKey(scope);
  if(!key)return shell(scope,'<div class="se-business-card"><p>ფინანსური ჩანაწერების სანახავად შედი ანგარიშში.</p><button class="btn btn-purple" data-act="route:login">შესვლა</button></div>');
  if(scope.view==='founder'&&api.state.publicFounder!==true)return shell(scope,'<p role="status">ეს ჩანაწერები მხოლოდ დამფუძნებელს შეუძლია ნახოს.</p>');
  if(context?.key!==key){context?.abort?.abort();context={key,scope,days:'30',rows:[]};}
  const c=context;
  if(!c.data&&!c.busy&&!c.error)queueMicrotask(()=>{if(live(c))void load(c);});
  return shell(scope,'<section class="se-business-card"><p>აქ ჩანს შეკვეთაში ხელით დადასტურებული მონაცემები. საიტი არ ჩამოჭრის, არ დააბრუნებს და არ გასცემს თანხას. ჯამი გასატანი ბალანსი არ არის. JSON ჩანაწერი საგადასახადო ინვოისი არ არის.</p>'+
   '<label>ბოლო განახლების პერიოდი <select data-se-finance-days aria-label="ბოლო განახლების პერიოდი">'+['7','30','90'].map(x=>
    '<option value="'+x+'"'+(x===c.days?' selected':'')+'>'+x+' დღე</option>').join('')+'</select></label>'+
   ' '+btn('განახლება','data-se-finance-refresh')+'</section>'+
   (c.error?'<p role="alert">'+s(c.error)+'</p>':'')+(c.busy?'<p role="status">იტვირთება…</p>':'')+
   (c.data?summary(c.data)+'<div class="se-business-grid">'+(c.rows.length?c.rows.map(record).join(''):'<p>არჩეულ პერიოდში ფინანსური ჩანაწერი ვერ მოიძებნა.</p>')+'</div>'+
    (c.data.next&&!c.busy?btn('ძველი ჩანაწერები','data-se-finance-more'):''):''));
 }
 async function load(c,append=false){
  if(!live(c)||c.busy)return;
  c.busy=true;c.error='';const ctl=new AbortController();c.abort=ctl;
  const query=new URLSearchParams({view:c.scope.view,days:c.days,...(append?c.data?.next||{}:{})});
  const timer=setTimeout(()=>ctl.abort(),10000);
  try{
   const res=await fetch(endpoint+'?'+query,{credentials:'same-origin',cache:'no-store',signal:ctl.signal});const d=await res.json();
   if(!res.ok||!Array.isArray(d.rows)||!Array.isArray(d.currencies)||d.view!==c.scope.view||d.days!==Number(c.days)||d.mode!=='manual_ledger')
    throw new Error(res.status===401?'ხელახლა შედი ანგარიშში.':res.status===403?'ამ ჩანაწერებზე წვდომა არ გაქვს.':'ჩანაწერები ვერ ჩაიტვირთა. სცადე ხელახლა.');
   if(live(c)){const ids=new Set(c.rows.map(r=>r.id));c.rows=append?[...c.rows,...d.rows.filter(r=>!ids.has(r.id)&&ids.add(r.id))]:d.rows;c.data=d;}
  }catch(e){if(live(c))c.error=e.name==='AbortError'?'მოთხოვნას დრო ამოეწურა. სცადე ხელახლა.':e.message;}
  finally{clearTimeout(timer);c.busy=false;if(live(c))api.render();}
 }
 function download(row){
  const record={kind:'manual-order-accounting-record',taxInvoice:false,moneyMovedBySite:false,currency:row.currency,orderId:row.id,
   itemTitle:row.title,agreedSubtotalMinor:row.subtotalMinor,agreedDeliveryMinor:row.deliveryMinor,agreedTotalMinor:row.totalMinor,
   paymentManuallyConfirmed:true,confirmedAt:row.confirmedAt,returnRequests:{full:row.wholeReturn,partial:row.partialReturns},cancellationRequest:row.cancellation};
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
  link.href=url;link.download='easyshop-order-accounting-'+row.id+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 for(const [route,scope] of Object.entries(scopes))api.views[route]=()=>paint(scope);
 document.addEventListener('change',e=>{const c=context;if(!c||!live(c)||!e.target.matches('[data-se-finance-days]')||!['7','30','90'].includes(e.target.value))return;
  c.abort?.abort();context={key:c.key,scope:c.scope,days:e.target.value,rows:[]};api.render();
 });
 document.addEventListener('click',e=>{const b=e.target.closest('[data-se-finance-refresh],[data-se-finance-more],[data-se-finance-record]'),c=context;
  if(!b||!c||!live(c))return;
  if(b.hasAttribute('data-se-finance-refresh'))void load(c);
  if(b.hasAttribute('data-se-finance-more'))void load(c,true);
  if(b.dataset.seFinanceRecord){const r=c.rows.find(o=>o.id===b.dataset.seFinanceRecord&&o.paymentConfirmed);if(r)download(r);}
 });
 window.addEventListener('eshop-account-changed',()=>{context?.abort?.abort();context=null;});
 window.addEventListener('hashchange',()=>{if(context&&!scopes[path()]){context.abort?.abort();context=null;}});
})();
