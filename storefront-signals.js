(()=>{
'use strict';
const app=window.ShopEasyStudio,host=document.getElementById('app');
if(!app||!host||window.ShopEasyPublicStore!==true)return;
const endpoint='/api/v1/storefront/signals', actor=()=>app.state.localUserId||'';
const founder=()=>app.state.publicFounder===true&&app.state.localRole==='admin';
const idOk=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const reasons={misleading:'არასწორი ან შეცდომაში შემყვანი ინფორმაცია',counterfeit:'საეჭვო ავთენტურობა',prohibited:'აკრძალული პროდუქტი',inappropriate:'შეუსაბამო შინაარსი',other:'სხვა მიზეზი'};
const states={pending:'განხილვის მოლოდინშია',resolved:'განხილულია',dismissed:'დახურულია დარღვევის დადასტურების გარეშე'};
const errors={signals_unauthorized:'ანგარიშში ხელახლა შედი.',signals_unavailable:'პროდუქტი ამჟამად მიუწვდომელია.',
 signals_favorite_required:'ჯერ დაამატე პროდუქტი რჩეულებში.',signals_watch_limit:'ფასის შეტყობინება მაქსიმუმ 100 პროდუქტზე შეგიძლია ჩართო.',
 signals_report_exists:'ამ განცხადებაზე მოთხოვნა უკვე გაგზავნილია.',signals_report_limit:'დღევანდელი შეტყობინებების ლიმიტი ამოიწურა.',
 signals_report_forbidden:'ამ განცხადებაზე შეტყობინების გაგზავნა მიუწვდომელია.',signals_founder_required:'წვდომა შეზღუდულია.',
 signals_invalid:'შეამოწმე ველები და სცადე ხელახლა.',try_again_later:'დაელოდე და სცადე ხელახლა.'};
const explain=e=>errors[e?.message]||'ოპერაცია ვერ შესრულდა. სცადე კიდევ ერთხელ.';
const now=()=>Date.now(),money=(n,c)=>['GBP','EUR','GEL','USD'].includes(c)&&Number.isFinite(Number(n))?
 new Intl.NumberFormat('ka-GE',{style:'currency',currency:c}).format(Number(n)):'';
const date=v=>v&&!Number.isNaN(Date.parse(v))?new Intl.DateTimeFormat('ka-GE',{dateStyle:'medium',timeStyle:'short'}).format(new Date(v)):'';
const act=(id,label,primary=false)=>'<button type="button" class="se-signal-button'+(primary?' is-primary':'')+'" data-signal-action="'+esc(id)+'">'+esc(label)+'</button>';
const link=(pid,title,active=true)=>active&&idOk(pid)?'<a href="#/detail?id='+encodeURIComponent(pid)+'">'+esc(title)+'</a>':esc(title);
const label=x=>x?.title||'მიუწვდომელი პროდუქტი';

let reportFocusStamp='';
let session='', mode='', revision=0, product=null, prices=null, reports=null, watches=new Set(), unread=0, panel=null, panelHTML='';
let pending=null, actionSlot=null, warning='', liveTimer=0, summaryReq=null, summaryAt=0, wishState=null, draft={open:false,reason:'',details:''}, noteDraft=new Map();

function currentMode(){
 const v=app.state.page;
 if(v==='detail'){
  const pid=new URLSearchParams(location.hash.split('?')[1]||'').get('id');
  return idOk(pid)?'detail:'+pid:'';
 }
 if(v==='favorites')return 'favorites';
 if(v==='notifications'||v==='notification-settings')return 'inbox';
 return '';
}
async function request(q={},data=null){
 const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),10000);
 try{
  const path=endpoint+(Object.keys(q).length?'?'+new URLSearchParams(q):'');
  const r=await fetch(path,{method:data?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:ctl.signal,
   headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});
  const result=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(result.error||'not_available');
  return result;
 }finally{clearTimeout(timeout);}
}
function syncBadges(){
 for(const b of document.querySelectorAll('[data-act="route:notifications"]')){
  const old=b.querySelector('.se-signal-notice-dot');
  if(!unread||!session){old?.remove();continue;}
  const badge=old||document.createElement('span');
  badge.className='se-signal-notice-dot';badge.textContent=unread>99?'99+':String(unread);
  badge.setAttribute('aria-label',unread+' წაუკითხავი შეტყობინება ფასზე');
  if(!old)b.append(badge);
 }
}
function watchControl(pid,on){
 return act((on?'unwatch:':'watch:')+pid,on?'ფასის შეტყობინების გამორთვა':'ფასის კლებაზე შემატყობინე',!on);
}
function reportForm(){
 return '<form id="se-signals-report"><h3>განცხადების შესახებ შეტყობინება</h3>'+
 '<label for="se-signals-reason">მიზეზი</label><select required name="reason" id="se-signals-reason"><option value="">აირჩიე მიზეზი</option>'+
 Object.entries(reasons).map(([v,n])=>'<option value="'+esc(v)+'"'+(draft.reason===v?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select>'+
 '<label for="se-signals-details">დეტალები'+(draft.reason==='other'?' (სავალდებულო)':' (არასავალდებულო)')+'</label>'+
 '<textarea id="se-signals-details" name="details" maxlength="1000" rows="3"'+(draft.reason==='other'?' required minlength="5"':'')+'>'+esc(draft.details)+'</textarea>'+
 '<p>შეტყობინებას მხოლოდ დამაარსებელი განიხილავს. ნუ ჩაწერ პირად მონაცემებს.</p>'+
 '<div class="se-signal-actions"><button type="submit" class="se-signal-button is-primary">შეტყობინების გაგზავნა</button>'+act('report-cancel','გაუქმება')+'</div></form>';
}
function priceContent(pid){
 if(!session)return window.ShopEasyAccountLoading?'':'<div class="se-signal-group"><h3>ფასის კლება</h3><p>შედი ანგარიშში ფასის შეტყობინების ჩასართავად.</p>'+act('login','შესვლა')+'</div>';
 if(!product)return pending?'<p role="status">ფასის პარამეტრები იტვირთება…</p>':'';
 return product.watchEligible?'<div class="se-signal-group"><h3>ფასის კლება</h3>'+
   (product.favorite?watchControl(pid,product.watching):'<p>ჯერ დაამატე პროდუქტი რჩეულებში.</p>')+'</div>':'';
}
function productContent(){
 if(!session)return window.ShopEasyAccountLoading?'':'<div class="se-signal-group"><p>განცხადების გასაჩივრებლად შედი ანგარიშში. '+act('login','შესვლა')+'</p></div>';
 if(!product?.canReport)return '';
 return '<div class="se-signal-group"><h2>განცხადების შემოწმება</h2>'+
  (product.reportStatus?'<p role="status">შენი შეტყობინება: '+esc(states[product.reportStatus]||'გაგზავნილია')+'.</p>':'')+
  (product.reportCooldown||product.reportStatus==='pending'?'':draft.open?reportForm():act('report-open','განცხადების შესახებ შეტყობინება'))+'</div>';
}
function noticeItems(){
 return (prices?.notices||[]).map(n=>'<article class="se-signal-item"><h3>'+link(n.productId,label(n),n.listed!==false)+
  (!n.read?' <span class="se-signal-new">ახალი</span>':'')+'</h3>'+
  '<p><del>'+esc(money(n.previousPrice,n.currency))+'</del> → <b>'+esc(money(n.newPrice,n.currency))+'</b></p>'+
  '<p>'+esc(date(n.createdAt))+'</p>'+(!n.read?act('price-read:'+n.id,'წაკითხულად მონიშვნა'):'')+'</article>').join('');
}
function reportCard(r,open){
 const reason=esc(reasons[r.reason]||r.reason),title=link(r.productId,r.snapshot?.title||r.productId,r.listed);
 const bits=[r.snapshot?.sku,r.snapshot?.store,money(r.snapshot?.price,r.snapshot?.currency),date(r.createdAt)].filter(Boolean);
 const inputs=!open?'<p>'+esc(states[r.status]||r.status)+(r.resolutionNote?' · '+esc(r.resolutionNote):'')+'</p>':
  '<label for="se-signal-note-'+esc(r.id)+'">შიდა ჩანაწერი (არასავალდებულო)</label><textarea rows="2" maxlength="500" id="se-signal-note-'+esc(r.id)+
  '" data-signal-note="'+esc(r.id)+'">'+esc(noteDraft.get(r.id)||'')+'</textarea><div class="se-signal-actions">'+
  act('resolve:'+r.id+':resolved','განხილულად მონიშვნა',true)+act('resolve:'+r.id+':dismissed','დახურვა დარღვევის გარეშე')+'</div>';
 return '<details class="se-signal-item" data-signal-report="'+esc(r.id)+'"><summary>'+esc(r.snapshot?.title||r.productId)+' · '+reason+'</summary>'+
 '<h3>'+title+'</h3><p>'+esc(bits.join(' · '))+'</p>'+(r.details?'<p>'+esc(r.details)+'</p>':'')+inputs+'</details>';
}
function inboxContent(){
 const watching=(prices?.watches||[]).map(w=>'<article class="se-signal-item"><h3>'+link(w.productId,label(w),w.listed!==false)+'</h3>'+
 watchControl(w.productId,true)+'</article>').join('');
 const pendingList=(reports?.pending||[]).map(r=>reportCard(r,true)).join(''),closed=(reports?.closed||[]).map(r=>reportCard(r,false)).join('');
 return '<h2>ფასის შეტყობინებები</h2>'+
 (prices?noticeItems()||'<p>ფასის კლების შეტყობინება ჯერ არ არის.</p>':'<p role="status">იტვირთება…</p>')+
 (watching?'<details class="se-signal-watches"><summary>ჩართული შეტყობინებების მართვა</summary>'+watching+'</details>':'')+
 (founder()?'<div class="se-signal-group" id="se-listing-reports" tabindex="-1"><h2>განცხადებებზე შეტყობინებები</h2><p>სტატუსის შეცვლა პროდუქტს ავტომატურად არ მალავს.</p>'+
  (reports?pendingList||'<p>განსახილველი შეტყობინება არ არის.</p>':'<p role="status">იტვირთება…</p>')+
  (closed?'<details class="se-signal-watches"><summary>ბოლო განხილული შეტყობინებები</summary>'+closed+'</details>':'')+'</div>':'');
}
function decorateCards(main){
 for(const card of main.querySelectorAll('article.ref-product')){
  const productId=card.querySelector('[data-act^="wish:"]')?.dataset.act?.slice(5);
  const old=card.querySelector('[data-signal-favorite]');
  const row=app.state.items?.find(x=>x.id===productId);
  if(!idOk(productId)||!session||!row?.sellerId||row?.testBatch||String(row?.title||'').startsWith('[სატესტო]')){old?.remove();continue;}
  const html=watchControl(productId,watches.has(productId));
  if(old){if(old.dataset.signalActive!==String(watches.has(productId))){old.dataset.signalActive=String(watches.has(productId));old.innerHTML=html;}}
  else {const x=document.createElement('div');x.dataset.signalFavorite='';x.dataset.signalActive=String(watches.has(productId));x.innerHTML=html;card.append(x);}
 }
}
function draw(){
 syncBadges();
 if(!mode)return;
 const main=host.querySelector(mode.startsWith('detail:')?'main.ref-detail':'main');
 if(!main)return;
 if(mode==='favorites')decorateCards(main);
 const priceSlot=main.querySelector('[data-se-product-price-alerts]');
 if(priceSlot){
  const priceMarkup=priceContent(mode.slice(7))+(warning?'<p role="alert">'+esc(warning)+'</p>'+act('retry','ხელახლა ცდა'):'');
  if(priceSlot._markup!==priceMarkup){priceSlot._markup=priceMarkup;priceSlot.innerHTML=priceMarkup;}
 }
 const body=mode.startsWith('detail:')?productContent():mode==='inbox'?inboxContent():
  session?'<p>რჩეულ პროდუქტებზე შეგიძლია ფასის კლების შეტყობინება ჩართო. ის მხოლოდ შენს ანგარიშში გამოჩნდება.</p>':'';
 const extra=warning&&!priceSlot?'<p role="alert">'+esc(warning)+'</p>'+act('retry','ხელახლა ცდა'):'';
 let area=main.querySelector('[data-signal-panel]');
 if(!body&&!extra){area?.remove();return;}
 if(!area){
  area=document.createElement('section');area.className='se-signal-panel';area.dataset.signalPanel='';
  area.setAttribute('aria-label',mode==='inbox'?'ფასის და განცხადებების შეტყობინებები':'ფასის და განცხადების მართვა');
  if(mode==='favorites'){const grid=main.querySelector('.ref-product-grid');if(grid)grid.before(area);else main.append(area);}
  else if(mode==='inbox'){const slot=main.querySelector('[data-se-notice-signals]');const spot=main.querySelector('[data-eng-panel],.se-account-actions');if(slot)slot.append(area);else if(spot)spot.after(area);else main.append(area);}
  else {const spot=main.querySelector('.ref-related-head');if(spot)spot.before(area);else main.append(area);}
 }
 const html=body+extra;
 if(area!==panel||html!==panelHTML){
  const wasFocused=document.activeElement,focusId=area.contains(wasFocused)?wasFocused.id:null;
  const openIds=[...area.querySelectorAll('details[open][data-signal-report]')].map(e=>e.dataset.signalReport);
  const openGroups=[...area.querySelectorAll('details.se-signal-watches')].map(e=>e.open);
  panel=area;panelHTML=html;area.innerHTML=html;
  if(mode==='inbox'&&reports&&new URLSearchParams(location.hash.split('?')[1]||'').get('panel')==='listing-reports'&&reportFocusStamp!==location.hash){
   reportFocusStamp=location.hash;const spot=area.querySelector('#se-listing-reports');
   requestAnimationFrame(()=>{if(spot?.isConnected){spot.focus({preventScroll:true});spot.scrollIntoView({block:'start'});}});
  }
  [...area.querySelectorAll('details.se-signal-watches')].forEach((e,i)=>{if(openGroups[i])e.open=true;});
  for(const d of area.querySelectorAll('details[data-signal-report]'))if(openIds.includes(d.dataset.signalReport))d.open=true;
  if(focusId){const next=document.getElementById(focusId);if(next&&area.contains(next)&&next!==wasFocused)next.focus({preventScroll:true});}
 }
}
async function refresh(){
 if(!session||!mode||document.hidden)return;
 const ticket={actor:session,revision,mode};
 if(pending&&pending.actor===ticket.actor&&pending.revision===ticket.revision&&pending.mode===ticket.mode)return pending.done;
 pending=ticket;warning='';draw();
 const alive=()=>pending===ticket&&session===ticket.actor&&mode===ticket.mode&&revision===ticket.revision;
 ticket.done=(async()=>{
  try{
   if(ticket.mode.startsWith('detail:')){
    const r=await request({productId:ticket.mode.slice(7)});
    if(alive())product=r;
   }else if(ticket.mode==='favorites'){
    const r=await request({view:'favorites'});
    if(alive())watches=new Set(r.watched||[]);
   }else{
    const r=await request({view:'inbox'});
    if(!alive())return;
    prices=r;unread=Number(r.unread)||0;summaryAt=now();
    if(founder()){
     const q=await request({view:'moderation'});
     if(alive())reports=q;
    }
   }
  }catch(e){if(alive())warning=explain(e);}
  finally{if(alive()){pending=null;draw();}}
 })();
 return ticket.done;
}
async function summary(force=false){
 if(!session||document.hidden||summaryReq||(!force&&now()-summaryAt<45_000))return;
 if(mode==='inbox')return;
 const t={actor:session};summaryReq=t;
 try{const x=await request({view:'summary'});if(summaryReq===t&&session===t.actor){unread=Number(x.unread)||0;summaryAt=now();syncBadges();}}
 catch{}finally{if(summaryReq===t)summaryReq=null;}
}
function schedule(){
 clearTimeout(liveTimer);
 if(!session||document.hidden)return;
 if(mode==='inbox')void refresh();else void summary();
 liveTimer=setTimeout(schedule,60_000);
}
function route(){
 const nextActor=actor(),nextMode=currentMode(),actorChanged=nextActor!==session;
 if(actorChanged||nextMode!==mode){
  session=nextActor;mode=nextMode;revision++;panel=null;panelHTML='';product=null;pending=null;actionSlot=null;warning='';wishState=null;
  draft={open:false,reason:'',details:''};noteDraft.clear();
  if(actorChanged){prices=null;reports=null;watches=new Set();unread=0;summaryAt=0;summaryReq=null;}
  if(mode.startsWith('detail:'))wishState=!!app.state.wishes?.has(mode.slice(7));
  if(mode==='inbox')summaryReq=null;
  schedule();if(mode&&mode!=='inbox')void refresh();
 }else if(mode.startsWith('detail:')){
  const wish=!!app.state.wishes?.has(mode.slice(7));
  if(wish!==wishState){wishState=wish;pending=null;void refresh();}
 }
 draw();
}
document.addEventListener('change',e=>{
 if(e.target.id!=='se-signals-reason')return;
 draft.reason=e.target.value;
 const txt=document.getElementById('se-signals-details');
 if(txt){txt.required=draft.reason==='other';txt.minLength=draft.reason==='other'?5:0;
  txt.labels[0].textContent='დეტალები '+(draft.reason==='other'?'(სავალდებულო)':'(არასავალდებულო)');}
});
document.addEventListener('input',e=>{
 if(e.target.id==='se-signals-details')draft.details=e.target.value;
 const id=e.target.dataset?.signalNote;if(uuid(id))noteDraft.set(id,e.target.value);
});
async function mutate(payload,button){
 if(actionSlot||!session)return;
 const t={actor:session,revision};actionSlot=t;if(button)button.disabled=true;
 const alive=()=>actionSlot===t&&t.actor===session&&t.revision===revision;
 try{
  await request({},payload);if(!alive())return;
  if(payload.action==='watch')app.toast('ფასის შეტყობინება ჩართულია');
  if(payload.action==='unwatch')app.toast('ფასის შეტყობინება გამორთულია');
  if(payload.action==='report'){draft={open:false,reason:'',details:''};app.toast('შეტყობინება გაიგზავნა');}
  if(payload.action==='resolve'){noteDraft.delete(payload.reportId);app.toast('სტატუსი განახლდა');}
  pending=null;await refresh();await summary(true);
 }catch(e){if(alive())app.toast(explain(e));}
 finally{if(alive()){actionSlot=null;if(button)button.disabled=false;}}
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-signal-action]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 const [action,value,result]=b.dataset.signalAction.split(':',3);
 if(action==='login'){app.go('login');return;}
 if(action==='retry'){void refresh();return;}
 if(action==='report-open'){draft.open=true;draw();document.getElementById('se-signals-reason')?.focus();return;}
 if(action==='report-cancel'){draft={open:false,reason:'',details:''};draw();panel?.querySelector('[data-signal-action="report-open"]')?.focus();return;}
 if(['watch','unwatch'].includes(action)&&idOk(value))void mutate({action,productId:value},b);
 if(action==='price-read'&&uuid(value))void mutate({action,noticeId:value},b);
 if(action==='resolve'&&uuid(value)&&['resolved','dismissed'].includes(result))void mutate({action,reportId:value,outcome:result,note:noteDraft.get(value)||''},b);
},true);
document.addEventListener('submit',e=>{
 if(e.target.id!=='se-signals-report')return;
 e.preventDefault();e.stopImmediatePropagation();
 if(!e.target.reportValidity()||!mode.startsWith('detail:'))return;
 const f=new FormData(e.target);
 void mutate({action:'report',productId:mode.slice(7),reason:f.get('reason'),details:f.get('details')},e.target.querySelector('button[type="submit"]'));
},true);
window.addEventListener('eshop-account-changed',route);
window.addEventListener('hashchange',()=>{reportFocusStamp='';});
window.addEventListener('hashchange',()=>queueMicrotask(route));
window.addEventListener('focus',schedule);
document.addEventListener('visibilitychange',schedule);
new MutationObserver(route).observe(host,{childList:true});
route();
})();
