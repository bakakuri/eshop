(() => {
 'use strict';
 const api=window.ShopEasyStudio, root=document.getElementById('app');
 if(!root||!api||!window.ShopEasyPublicStore)return;
 const endpoint='/api/v1/account/purchase-worklists', uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const stages={requested:'მოთხოვნა გაგზავნილია',awaiting_payment:'გადახდის მოლოდინში',paid:'გადახდა დადასტურებულია',preparing:'მზადდება',shipped:'გაგზავნილია',delivered:'ჩაბარებულია'};
 const queues={needsReply:'პასუხი გასაცემია',acceptPayment:'გადახდა დასადასტურებელია',send:'გასაგზავნია'};
 const totals=n=>Number.isSafeInteger(n)&&n>=0?n:0;
 let actor=null,snapshot=null,active=null,last=0,timer=0,paintQueued=false,failed=false,refreshAgain=false;
 const route=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
 const slotKind=()=>route()==='orders'?'buyer':route()==='seller-dashboard'?'seller':'';
 const inbox='[data-act="route:purchase-chats"]',badgeSelector=inbox+' .se-purchase-unread-count';
 const needed=()=>!!slotKind()||!!root.querySelector(inbox)||['purchase-chat','purchase-chats'].includes(route());
 const reset=()=>{active?.abort();active=null;clearTimeout(timer);snapshot=null;last=0;failed=false;refreshAgain=false;actor=api.state.localUserId||null;};
 const fmt=new Intl.DateTimeFormat('ka-GE',{dateStyle:'short',timeStyle:'short'});
 const trim=n=>n>99?'99+':String(n);
 function row(item){
  if(typeof item?.id!=='string'||!uuid.test(item.id)||!Object.hasOwn(stages,item.stage))return '';
  const expiry=Date.parse(item.expiresAt), activeHold=item.holdState==='active'&&Number.isFinite(expiry)&&expiry>Date.now();
  return '<li><a href="#/purchase-chat?id='+encodeURIComponent(item.id)+'"><div><strong>'+api.safe(item.title||'პროდუქტი')+'</strong><small>'+stages[item.stage]+(activeHold?' · დაჯავშნილია '+api.safe(fmt.format(expiry))+'-მდე':item.holdState==='expired'?' · ჯავშანს ვადა გაუვიდა':'')+'</small></div><i aria-hidden="true">›</i><span class="se-wl-sr">მიმოწერის გახსნა</span></a></li>';
 }
 function list(data,total,title,subheading){
  const rows=(Array.isArray(data)?data:[]).map(row).filter(Boolean);
  return (subheading?'<h3>'+title+' <span>'+totals(total)+'</span></h3>':'')+(rows.length?'<ul>'+rows.join('')+'</ul>':'<p>'+(subheading?'ამ ჯგუფში არაფერია.':'აქტიური შენაძენი არ გაქვს.')+'</p>')+(totals(total)>rows.length?'<a class="se-wl-more" href="#/purchase-chats">ყველა მიმოწერა</a>':'');
 }
 function putWorklist(){
  const kind=slotKind(), logged=actor&&actor===api.state.localUserId;
  let slot=root.querySelector('[data-purchase-worklist]');
  const target=logged&&kind==='seller'?root.querySelector('.se-seller-dash > h2'):logged&&kind==='buyer'?root.querySelector('.se-chat-order-records, .orders-stack'):null;
  if(!target){slot?.remove();return;}
  if(!slot){slot=document.createElement('section');slot.dataset.purchaseWorklist=kind;slot.className='se-worklist';slot.setAttribute('aria-labelledby','se-wl-heading');target.before(slot);}
  const title=kind==='buyer'?'აქტიური შენაძენები':'შესასრულებელი საქმეები';
  let body='<p role="status">იტვირთება…</p>';
  if(!snapshot&&failed)body='<p role="status">სია ვერ ჩაიტვირთა. <button data-wl-retry type="button">ხელახლა ცდა</button></p>';
  else if(kind==='buyer'&&snapshot)body=list(snapshot.buyer.active,snapshot.buyer.total);
  else if(kind==='seller'&&snapshot)body=Object.entries(queues).map(([k,label])=>'<div class="se-wl-group">'+list(snapshot.seller[k],snapshot.seller.totals?.[k],label,true)+'</div>').join('');
  const markup='<h2 id="se-wl-heading">'+title+'</h2>'+body;
  if(slot._wlMarkup!==markup&&(!slot.contains(document.activeElement)||document.activeElement?.matches('[data-wl-retry]'))){slot.innerHTML=markup;slot._wlMarkup=markup;}
 }
 function putBadge(){
  const counts=actor===api.state.localUserId?snapshot?.unread:null;
  const stage=totals(counts?.stageUpdates),replies=totals(counts?.replies),sum=stage+replies;
  for(const badge of root.querySelectorAll(badgeSelector)){
   const current=badge.textContent.trim();
   if(!sum||current!==trim(sum)){delete badge.dataset.wlSplit;if(badge.dataset.wlOwnedLabel&&badge.getAttribute('aria-label')===badge.dataset.wlOwnedLabel)badge.setAttribute('aria-label',current+' წაუკითხავი მიმოწერა');delete badge.dataset.wlOwnedLabel;continue;}
   const full='სტატუსის განახლება: '+stage+'; ახალი პასუხი: '+replies;
   badge.dataset.wlSplit=[stage?'სტატუსი '+trim(stage):'',replies?'პასუხი '+trim(replies):''].filter(Boolean).join(' · ');
   badge.dataset.wlOwnedLabel=full;badge.setAttribute('aria-label',full);
  }
 }
 function repaint(){if(paintQueued)return;paintQueued=true;queueMicrotask(()=>{paintQueued=false;putWorklist();putBadge();});}
 function plan(){clearTimeout(timer);if(actor&&document.visibilityState==='visible'&&needed())timer=setTimeout(()=>void refresh(true),45_000);}
 async function refresh(force=false){
  if(actor!==(api.state.localUserId||null))reset();
  if(!actor||document.visibilityState!=='visible'||!needed()){repaint();return;}
  if(active){if(force)refreshAgain=true;return;}
  if(!force&&Date.now()-last<5_000){plan();repaint();return;}
  const ctl=new AbortController(),who=actor;active=ctl;last=Date.now();
  const timeout=setTimeout(()=>ctl.abort(),10_000);
  try{
   const response=await fetch(endpoint+'?userId='+encodeURIComponent(who),{credentials:'same-origin',cache:'no-store',signal:ctl.signal});
   if(!response.ok)throw Error('worklists_unavailable');
   const data=await response.json();
   if(!Array.isArray(data.buyer?.active)||!data.seller||!data.unread)throw Error('worklists_invalid');
   if(active===ctl&&actor===who&&api.state.localUserId===who){snapshot=data;failed=false;}
  }catch{if(active===ctl&&actor===who){failed=true;}}
  finally{clearTimeout(timeout);if(active===ctl){active=null;repaint();if(refreshAgain){refreshAgain=false;void refresh(true);}else plan();}}
 }
 let appeared=false;
 new MutationObserver(()=>{repaint();const now=needed();if(now&&!appeared)void refresh();appeared=now;}).observe(root,{childList:true,subtree:true});
 root.addEventListener('focusout',repaint);
 root.addEventListener('click',e=>{if(e.target.closest('[data-wl-retry]'))void refresh(true);});
 window.addEventListener('hashchange',()=>{repaint();void refresh();});
 window.addEventListener('eshop-account-changed',()=>{reset();repaint();void refresh();});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh();else clearTimeout(timer);});
 api.purchaseWorklistChanged=()=>{void refresh(true);};
 void refresh();
})();
