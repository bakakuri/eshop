(() => {
 'use strict';
 const api=window.ShopEasyStudio,root=document.getElementById('app');
 if(!api||!root||window.ShopEasyPublicStore!==true)return;
 const endpoint='/api/v1/storefront/seller-trust',page='store-trust',title='გამყიდველის პროფილი';
 const idCheck=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(id);
 const number=new Intl.NumberFormat('ka-GE');
 const cache=new Map();
 let requested=null,failed=null,queued=false;
 const getRoute=()=>{
  const [route,query]=location.hash.replace(/^#[/]?/,'').split('?',2);
  const params=new URLSearchParams(query||'');
  const id=route===page?params.get('productId'):route==='detail'?(params.get('id')||api.state.product):null;
  return {route,id:idCheck(id)?id:null};
 };
 const integer=n=>n===null||Number.isSafeInteger(n)&&n>=0;
 const valid=value=>value===null||value?.approved===true&&value.windowDays===90&&
  value.identityVerified===null&&value.completedOrders===null&&integer(value.buyerConfirmedDeliveries)&&integer(value.averageFirstReplyMinutes);
 function average(n){
  if(n===null)return 'ჯერ არ არის საკმარისი მონაცემი';
  if(n===0)return '5 წუთზე ნაკლები';
  if(n<60)return 'დაახლ. '+number.format(n)+' წუთი';
  if(n<1440)return 'დაახლ. '+number.format(Math.round(n/6)/10)+' საათი';
  return 'დაახლ. '+number.format(Math.round(n/144)/10)+' დღე';
 }
 function content(data){
  if(!data)return '<p role="status">ამ პროდუქტისთვის გამყიდველის საჯარო პროფილი მიუწვდომელია.</p>';
  const delivery=data.buyerConfirmedDeliveries===null?'ჯერ არ არის საკმარისი მონაცემი':number.format(data.buyerConfirmedDeliveries);
  return '<span class="se-trust-badge">დამტკიცებული მაღაზია</span><p>მაღაზიის განაცხადი პლატფორმაზე დამტკიცებულია. ეს არ ნიშნავს ვინაობის დამოუკიდებელ გადამოწმებას.</p>'+
   '<h2>ბოლო 90 დღე</h2><dl class="se-trust-stats">'+
   '<div><dt>მყიდველის მიერ დადასტურებული მიწოდებები</dt><dd>'+delivery+'</dd></div>'+
   '<div><dt>გამყიდველის პირველი პასუხი საშუალოდ</dt><dd>'+average(data.averageFirstReplyMinutes)+'</dd></div></dl>'+
   '<p class="se-trust-note">მიწოდების მაჩვენებელი არ ადასტურებს ონლაინ გადახდას. პასუხის დრო ითვლება მყიდველის პირველი შეტყობინებიდან გამყიდველის პირველ პასუხამდე. ორივე მაჩვენებელი ჩანს, როცა საკმარისი მონაცემია სხვადასხვა მყიდველისგან.</p>';
 }
 function cacheGet(id){
  const cell=cache.get(id);if(cell&&cell.until>Date.now())return cell;
  cache.delete(id);return null;
 }
 function profile(){
  const {id}=getRoute(),back=id?'detail?id='+encodeURIComponent(id):'categories';
  return '<main class="screen ref-screen has-nav se-trust-page">'+api.referenceCompactHeading(title,back)+
   '<section class="se-trust-card" aria-label="გამყიდველის სტატუსი" data-trust-profile></section></main>';
 }
 api.views[page]=profile;
 function update(){
  const {route,id}=getRoute();
  if(api.state.page!==route)return;
  const isProfile=route===page,isDetail=route==='detail';
  if(!isProfile&&!isDetail){requested?.ctl.abort();requested=null;return;}
  const entry=id?cacheGet(id):null;
  if(isProfile){
   const slot=root.querySelector('[data-trust-profile]');
   if(slot){
    const markup=!id?content(null):entry?content(entry.value):failed===id?
     '<p role="status">პროფილი ვერ ჩაიტვირთა.</p><button class="se-trust-retry" type="button" data-trust-retry>ხელახლა ცდა</button>':
     '<p role="status">პროფილი იტვირთება…</p>';
    if(slot._markup!==markup){slot._markup=markup;slot.innerHTML=markup;}
   }
  }else{
   const main=root.querySelector('main.ref-detail-upgraded');
   let anchor=main?.querySelector('[data-seller-trust-link]');
   if(anchor&&(!entry?.value||anchor.dataset.sellerTrustLink!==id)){anchor.remove();anchor=null;}
   if(main&&entry?.value&&!anchor){
    const above=main.querySelector('.ref-detail-expanded');
    anchor=document.createElement('a');anchor.className='se-trust-link';anchor.dataset.sellerTrustLink=id;
    anchor.href='#/'+page+'?productId='+encodeURIComponent(id);
    anchor.setAttribute('aria-label','გამყიდველის პროფილი · დამტკიცებული მაღაზია');
    anchor.innerHTML='<span class="se-trust-badge"><span aria-hidden="true">✓</span> დამტკიცებული მაღაზია <span aria-hidden="true">›</span></span>';
    if(above)above.before(anchor);else main.append(anchor);
   }
  }
  if(requested&&requested.id!==id){requested.ctl.abort();requested=null;}
  if(id&&!entry&&failed!==id&&!requested)void fetchTrust(id);
 }
 async function fetchTrust(id){
  const ctl=new AbortController(),task={id,ctl};requested=task;
  const timer=setTimeout(()=>ctl.abort(),9_000);
  try{
   const r=await fetch(endpoint+'?productId='+encodeURIComponent(id),{credentials:'omit',signal:ctl.signal});
   if(!r.ok)throw Error('trust_unavailable');
   const body=await r.json();if(!valid(body?.trust))throw Error('trust_invalid');
   if(requested!==task)return;
   while(cache.size>=30)cache.delete(cache.keys().next().value);
   cache.set(id,{value:body.trust,until:Date.now()+60_000});failed=null;
  }catch{if(requested===task)failed=id;}
  finally{clearTimeout(timer);if(requested===task){requested=null;schedule();}}
 }
 function schedule(){
  if(queued)return;queued=true;queueMicrotask(()=>{queued=false;update();});
 }
 new MutationObserver(schedule).observe(root,{childList:true,subtree:true});
 root.addEventListener('click',e=>{if(e.target.closest('[data-trust-retry]')){failed=null;schedule();}});
 window.addEventListener('hashchange',()=>{failed=null;schedule();});
 if(getRoute().route===page)api.render();
 schedule();
})();
