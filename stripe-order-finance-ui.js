(() => {
 'use strict';
 const api=window.ShopEasyStudio,root=document.getElementById('app');
 if(!api||!root||!window.ShopEasyPublicStore)return;
 const endpoint='/api/v1/account/stripe-order-finance';
 const scopes={'stripe-finance':'buyer','seller-stripe-finance':'seller','admin-stripe-finance':'admin'};
 const titles={buyer:'ჩემი ონლაინ გადახდები',seller:'მაღაზიის ონლაინ ფინანსები',admin:'Stripe-ის ფინანსური ანგარიში'};
 const orderRoutes={buyer:'#/orders',seller:'#/demo-seller-orders',admin:'#/demo-admin-orders'};
 const legacyRoutes={buyer:'#/business-finance',seller:'#/seller-business-finance',admin:'#/admin-business-finance'};
 const labels={orderCount:'გადახდილი შეკვეთები',capturedMinor:'Stripe-ის მიერ დადასტურებული გადახდები',
  refundedMinor:'Stripe-ის მიერ დადასტურებული დაბრუნებები',pendingRefundMinor:'დაბრუნება ჯერ მუშავდება',
  refundCount:'დასრულებული დაბრუნებები',netMinor:'გადახდები დაბრუნებების გამოკლებით',sellerDueMinor:'გამყიდველისთვის ჩასარიცხად გამოთვლილი თანხა',unknownCommissionCount:'შეკვეთები დაუფიქსირებელი საკომისიოთი'};
 const integer=new Intl.NumberFormat('ka-GE',{maximumFractionDigits:0});
 const money=new Intl.NumberFormat('ka-GE',{style:'currency',currency:'GEL',minimumFractionDigits:2});
 const decimal=v=>typeof v==='string'&&/^(?:0|[1-9][0-9]{0,29})$/.test(v);
 const small=v=>v<100n?Number(v)/100:0;
 const display=(v,amount)=>{
  if(!decimal(v))return '—';
  const big=BigInt(v);
  if(!amount)return integer.format(big);
  return money.formatToParts(big/100n).map(p=>p.type==='fraction'?
   new Intl.NumberFormat('ka-GE',{minimumFractionDigits:2}).formatToParts(small(big%100n)).find(x=>x.type==='fraction').value:p.value).join('');
 };
 let current=null;
 const active=c=>c===current&&c.actor===api.state.localUserId&&scopes[api.state.page]===c.scope;
 function stop(){current?.controller.abort();current=null;}
 async function load(c){
  if(!active(c)||c.busy)return;
  c.busy=true;c.error='';
  try{
   const r=await fetch(endpoint+'?view='+c.scope,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([c.controller.signal,AbortSignal.timeout(8500)])});
   const data=await r.json().catch(()=>({}));
   if(!r.ok||data.provider!=='stripe'||data.view!==c.scope||!['off','sandbox','live'].includes(data.mode))throw Error(r.status===403?'forbidden':'unavailable');
   if(data.mode!=='off'&&data.report?.currency!=='GEL')throw Error('unavailable');
   if(active(c))c.data=data;
  }catch(e){if(active(c)&&e.name!=='AbortError')c.error=e.message;}
  finally{c.busy=false;if(active(c))api.render();}
 }
 function render(scope){
  const heading=api.referenceCompactHeading(titles[scope],'business-tools');
  const shell=body=>'<main class="screen has-nav se-business-page">'+heading+body+'</main>';
  if(window.ShopEasyAccountLoading)return shell('<p role="status">ანგარიში მოწმდება…</p>');
  const actor=api.state.localUserId;
  if(!actor)return shell('<p>ფინანსების სანახავად შედი საკუთარ ანგარიშში.</p><a class="btn btn-purple" href="#/login">შესვლა</a>');
  if(scope==='admin'&&api.state.publicFounder!==true)return shell('<p role="alert">წვდომა მხოლოდ დამფუძნებელს აქვს.</p>');
  if(!current||current.actor!==actor||current.scope!==scope){
   stop();
   const c=current={actor,scope,busy:false,error:'',data:null,controller:new AbortController()};
   queueMicrotask(()=>void load(c));
  }
  const c=current,d=c.data,report=d?.report;
  const keys=['orderCount','capturedMinor','refundedMinor','pendingRefundMinor','refundCount','netMinor',...(scope==='buyer'?[]:['sellerDueMinor','unknownCommissionCount'])];
  const tiles=report?'<section class="se-business-section" aria-label="დადასტურებული ჩანაწერები"><h2>ყველა პერიოდი</h2><dl class="se-business-kpis se-stripe-finance-kpis">'+
   keys.map(k=>'<div><dt>'+labels[k]+'</dt><dd><strong>'+api.safe(display(report[k],k.endsWith('Minor')))+'</strong></dd></div>').join('')+
   '</dl><p class="se-business-note">ეს არის შეკვეთების ანგარიში, არა საბანკო ნაშთი. ჯამში არ შედის საბანკო ხარჯები და ბარათის დავის ჩამოჭრები.</p>'+
   (scope==='buyer'?'':'<p class="se-business-note">ჩასარიცხად გამოთვლილი თანხა მხოლოდ ჩაბარებულ და მყიდველის მიერ მიღებულ შეკვეთებს მოიცავს. სადავო ან მიმდინარე დაბრუნების მქონე შეკვეთები შეჩერებულია. გამოთვლაში არ შედის დაუფიქსირებელი საკომისიოს მქონე შეკვეთები. თანხა ავტომატურად არ ირიცხება.</p>')+'</section>':'';
  return shell('<header class="se-business-hero"><span>'+(!d||d.mode==='off'?'ონლაინ ანგარიშსწორება':d.mode==='sandbox'?'Stripe Sandbox':'Stripe')+
   '</span><h2>'+titles[scope]+'</h2><p>'+(!d?'':d.mode==='off'?'Stripe ჯერ არ არის ჩართული. ძველი ჩანაწერები ცალკე ინახება.':
   d.mode==='sandbox'?'ტესტის თანხებია. რეალური თანხა არ ჩამოჭრილა და არ ჩარიცხულა.':'ანგარიშში მხოლოდ Stripe-ის დადასტურებული გადახდები და დაბრუნებები ჩანს.')+'</p></header>'+
   (c.error?'<p role="alert">'+(c.error==='forbidden'?'ფინანსებზე წვდომა შეზღუდულია.':'ანგარიში ვერ ჩაიტვირთა. სცადე ხელახლა.')+'</p>':
    !d?'<p role="status">ანგარიში იტვირთება…</p>':tiles)+
   '<div class="se-business-actions"><a class="btn btn-purple" href="'+orderRoutes[scope]+'">ონლაინ შეკვეთები</a>'+
   '<a class="btn btn-white" href="'+legacyRoutes[scope]+'">ძველი ჩანაწერების არქივი</a>'+
   '<button class="btn btn-white" type="button" data-stripe-finance-refresh>განახლება</button></div>');
 }
 for(const [route,scope] of Object.entries(scopes))api.views[route]=()=>render(scope);
 root.addEventListener('click',e=>{
  if(e.target.closest?.('[data-stripe-finance-refresh]')&&current&&!current.busy)void load(current);
 });
 window.addEventListener('hashchange',()=>{if(!Object.hasOwn(scopes,location.hash.replace(/^#\/?/,'').split('?')[0]))stop();});
 window.addEventListener('eshop-account-changed',()=>{stop();if(Object.hasOwn(scopes,api.state.page))api.render();});
})();
