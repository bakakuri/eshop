(()=>{
'use strict';
const app=window.ShopEasyStudio,host=document.getElementById('app');
if(!app||!host||window.ShopEasyPublicStore!==true)return;
const endpoint='/api/v1/storefront/search-tools',actor=()=>app.state.localUserId||'';
const founder=()=>app.state.publicFounder===true&&app.state.localRole==='admin';
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const s=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const topics=Object.freeze({
 smartphone:'სმარტფონი',tablet:'ტაბლეტი',laptop:'ლეპტოპი',headphones:'ყურსასმენი',speaker:'დინამიკი',camera:'კამერა',monitor:'მონიტორი',
 shoes:'ფეხსაცმელი',dress:'კაბა',bag:'ჩანთა',perfume:'სუნამო',watch:'საათი',sofa:'დივანი',printer:'პრინტერი',console:'კონსოლი',washing_machine:'სარეცხი მანქანა'
});
const categoryText={all:'ყველა კატეგორია',electronics:'ელექტრონიკა',fashion:'ტანსაცმელი'};
const dictionary=new Map(Object.entries(topics).map(([id,label])=>[label,id]));
const human={search_tools_unauthorized:'ანგარიშში ხელახლა შედი.',search_tools_invalid:'ამ ძიების შენახვა შეუძლებელია. შეამოწმე ტექსტი და ფილტრები.',
 search_tools_limit:'მაქსიმუმ 20 ძიების შენახვა შეგიძლია.',search_tools_already_saved:'ეს ძიება უკვე შენახულია.',
 search_tools_unavailable:'შენახული ძიება ვერ მოიძებნა.',try_again_later:'გთხოვ, ცოტა ხანში სცადე.'};
const explain=e=>human[e?.message]||'ოპერაცია ვერ შესრულდა. სცადე ხელახლა.';
const pretty=v=>v&&!Number.isNaN(Date.parse(v))?new Intl.DateTimeFormat('ka-GE',{dateStyle:'medium'}).format(new Date(v)):'';
const label=x=>x.query||x.categoryLabel||'ყველა კატეგორია';
const button=(verb,text,primary=false)=>'<button type="button" class="se-search-tools-btn'+(primary?' is-primary':'')+'" data-search-act="'+s(verb)+'">'+s(text)+'</button>';
const productLink=n=>slug(n.productId)?'<a href="#/detail?id='+encodeURIComponent(n.productId)+'">'+s(n.title)+'</a>':s(n.title);
let account='',page='',rev=0,requestSlot=null,mutationSlot=null,summarySlot=null,info=null,analytics=null,warning='',unread=0,lastSummary=0;
let reportDays=30;
let badgeTimer=0,zeroTimer=0,zeroOnce=new Set(),panel=null,painted='',optedIn=false,resultKey='';

function showPage(){
 const p=app.state.page;
 if(p==='admin-dashboard'&&founder())return 'report';
 return p==='search'||p==='results'?p:(p==='notifications'||p==='notification-settings'?'inbox':'');
}
function criteria(){
 const cat=slug(app.state.category)?app.state.category:'all';
 const raw=cat==='all'?String(app.state.query??''):'';
 const query=raw.normalize('NFC').trim().replace(/\s+/gu,' ');
 const discounted=Boolean(app.state.discounted);
 if((!query&&cat==='all'&&!discounted)||[...query].length>80||
    (query&&!/[\p{L}\p{N}]/u.test(query))||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(query))return null;
 return {query,category:cat,discounted};
}
function searchKey(c){return c?JSON.stringify([c.query.toLocaleLowerCase('ka'),c.category,c.discounted]):'';}
async function request(view='',body=null,days=null){
 const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),10000);
 try{
  const path=endpoint+(view?'?'+new URLSearchParams(days?{view,days}:{view}):'');
  const r=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:ctl.signal,
   headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(data.error||'request_failed');
  return data;
 }finally{clearTimeout(timeout);}
}
function paintBadges(){
 for(const target of document.querySelectorAll('[data-act="route:notifications"]')){
  const old=target.querySelector('.se-search-tools-badge');
  if(!account||!unread){old?.remove();continue;}
  const dot=old||document.createElement('span');
  dot.className='se-search-tools-badge';dot.textContent=unread>99?'99+':String(unread);dot.setAttribute('aria-label',unread+' ახალი შედეგი შენახული ძიებებიდან');
  if(!old)target.append(dot);
 }
}
function savedList(){
 return (info?.saved||[]).map(x=>'<article class="se-search-tools-item"><h3>'+s(label(x))+'</h3>'+
  '<p>'+(x.query?s(x.categoryLabel)+(x.discounted?' · მხოლოდ ფასდაკლებული':''):(x.discounted?'მხოლოდ ფასდაკლებული':''))+'</p>'+
  (!x.valid?'<p>ეს კატეგორია ამჟამად მიუწვდომელია.</p>':'')+
  '<p>ახალი პროდუქტების შეტყობინება: '+(x.alerts?'ჩართულია':'გამორთულია')+'</p>'+
  '<div class="se-search-tools-actions">'+(x.valid?button('open:'+x.id,'ძიების გახსნა',true):'')+
  ((x.valid||x.alerts)?button('alerts:'+x.id,x.alerts?'შეტყობინების გამორთვა':'შეტყობინების ჩართვა'):'')+button('remove:'+x.id,'ძიების წაშლა')+'</div></article>').join('');
}
function createLine(){
 if(page!=='results'||app.state.catalogStatus!=='ready')return '';
 const c=criteria();if(!c)return '';
 if(info?.saved?.some(x=>searchKey(x)===searchKey(c)))return '<p role="status">ეს ძიება შენახულია.</p>';
 return '<form id="se-search-save" class="se-search-tools-save"><p>შეინახე ძიება და სურვილის შემთხვევაში მიიღე შეტყობინება მხოლოდ ახალი შესაბამისი განცხადებების გამოქვეყნებისას.</p>'+
  '<label><input id="se-search-opt" type="checkbox"'+(optedIn?' checked':'')+'> ახალი შედეგების შეტყობინება</label>'+
  '<button class="se-search-tools-btn is-primary" type="submit">ძიების შენახვა</button></form>';
}
function noticeList(){
 const rows=(info?.notices||[]).map(n=>'<article class="se-search-tools-item"><h3>'+productLink(n)+(!n.read?' <span class="se-search-tools-new">ახალი</span>':'')+'</h3>'+
  '<p>ემთხვევა შენახულ ძიებას'+(n.query?': '+s(n.query):'')+' · '+s(pretty(n.createdAt))+'</p>'+
  (!n.read?button('seen:'+n.searchId+':'+n.productId,'წაკითხულად მონიშვნა'):'')+'</article>').join('');
 return '<h2>შენახული ძიებების ახალი შედეგები</h2>'+(rows||(info?'<p>ახალი შესაბამისი პროდუქტი ჯერ არ არის.</p>':'<p role="status">იტვირთება…</p>'))+
 '<p><a href="#/search">შენახული ძიებების მართვა</a></p>';
}
function analyticsSection(){
 if(!founder())return '';
 const rows=analytics?.topics?.filter(t=>Object.hasOwn(topics,t.topic)).map(t=>'<li><span>'+s(topics[t.topic])+
  ' · '+s(categoryText[t.category]||'')+(t.discounted?' · ფასდაკლებული':'')+'</span><b>'+s(Number(t.total)||0)+'</b></li>').join('');
 const controls='<div class="se-search-tools-actions" aria-label="ანგარიშის პერიოდი">'+[7,14,30].map(d=>'<button type="button" class="se-search-tools-btn" data-search-act="days:'+d+'" aria-pressed="'+(d===reportDays)+'">'+d+' დღე</button>').join('')+'</div>';
 const range=analytics?.from&&analytics?.to?'<p>'+s(analytics.from)+' — '+s(analytics.to)+' (UTC)</p>':'';
 return '<div class="se-search-tools-insights"><h2>უშედეგო ძიებები</h2>'+controls+range+
 '<p>ჩანს პროდუქტის თემები, რომლებსაც სულ მცირე 5 უშედეგო ძიება ჰქონდათ მინიმუმ ორ დღეს. ზუსტი საძიებო ფრაზები და მომხმარებელთა ვინაობა არ ინახება ამ ანალიტიკაში.</p>'+
 (rows?'<ul>'+rows+'</ul>':analytics?'<p>საკმარისი მონაცემები ჯერ არ არის.</p>':warning?'':'<p role="status">იტვირთება…</p>')+'</div>';
}
function render(){
 paintBadges();
 if(!page)return;
 const main=host.querySelector(page==='results'?'main.ref-results':'main');
 if(!main)return;
 let area=main.querySelector('[data-search-tools]');
 if(!account||page==='report'&&!founder()){area?.remove();return;}
 if(!area){
  area=document.createElement('section');area.className='se-search-tools';area.dataset.searchTools='';
  area.setAttribute('aria-label',page==='report'?'უშედეგო ძიებების ანგარიში':page==='inbox'?'ძიების შეტყობინებები':'შენახული ძიებები');
  const reportSlot=page==='report'?main.querySelector('[data-admin-search-report]'):null;
  if(page==='report'&&main.matches('.se-dash,.se-command-center')&&!reportSlot)return;
  const anchor=page==='results'?main.querySelector('.ref-results-actions'):page==='inbox'?main.querySelector('[data-signal-panel],[data-eng-panel],.se-account-actions'):page==='report'?main.querySelector('.se-admin-intro'):main.querySelector('.ref-search-page form');
  const noticeSlot=page==='inbox'?main.querySelector('[data-se-notice-search]'):null;
  if(reportSlot)reportSlot.append(area);else if(noticeSlot)noticeSlot.append(area);else if(anchor)anchor.after(area);else main.append(area);
 }
 const content=page==='report'?analyticsSection():page==='inbox'?noticeList()+analyticsSection():'<h2>შენახული ძიებები</h2>'+createLine()+
  (savedList()||(info?'<p>შენახული ძიება ჯერ არ არის.</p>':'<p role="status">იტვირთება…</p>'));
 const html=content+(warning?'<p role="alert">'+s(warning)+'</p>'+button('reload','ხელახლა ცდა'):'');
 if(area!==panel||html!==painted){panel=area;painted=html;area.innerHTML=html;}
}
async function load(){
 if(!account||!page||document.hidden)return;
 const t={account,rev,page};
 if(requestSlot&&requestSlot.account===account&&requestSlot.rev===rev)return requestSlot.done;
 requestSlot=t;warning='';
 const alive=()=>requestSlot===t&&account===t.account&&rev===t.rev;
 t.done=(async()=>{
  try{
   if(t.page==='report'){const out=await request('analytics',null,reportDays);if(alive())analytics=out;return;}
   const data=await request('saved');if(!alive())return;
   info=data;unread=Number(info.unread)||0;lastSummary=Date.now();render();
   if(t.page==='inbox'&&founder()){
    const out=await request('analytics',null,reportDays);if(alive())analytics=out;
   }
  }catch(e){if(alive())warning=explain(e);}
  finally{if(alive()){requestSlot=null;render();}}
 })();
 return t.done;
}
async function poll(){
 if(!account||document.hidden||summarySlot||Date.now()-lastSummary<45_000)return;
 if(page==='inbox'){await load();return;}
 const t={account,rev};summarySlot=t;
 try{const d=await request('summary');if(summarySlot===t&&account===t.account&&rev===t.rev){unread=Number(d.unread)||0;lastSummary=Date.now();paintBadges();}}
 catch{}finally{if(summarySlot===t)summarySlot=null;}
}
function schedule(){
 clearTimeout(badgeTimer);
 if(!account||document.hidden)return;
 void poll();badgeTimer=setTimeout(schedule,60000);
}
function zeroSignal(){
 clearTimeout(zeroTimer);
 if(page!=='results'||!account||app.state.catalogStatus!=='ready'||document.hidden)return;
 const c=criteria(),topic=c?.category==='all'?(window.ShopEasyCatalogUpgrades?.searchTopic(c.query)||dictionary.get(c.query.toLocaleLowerCase('ka'))):null;
 if(!topic||!host.querySelector('main.ref-results .ref-empty')||host.querySelector('main.ref-results article.ref-product'))return;
 const key=topic+'|'+c.discounted,e=rev,principal=account;
 if(zeroOnce.has(key))return;
 zeroTimer=setTimeout(()=>{
  const live=criteria();
  if(rev!==e||account!==principal||!live||searchKey(live)!==searchKey(c)||!host.querySelector('main.ref-results .ref-empty')||host.querySelector('main.ref-results article.ref-product'))return;
  zeroOnce.add(key);
  // Only a constant, closed-list ID goes to telemetry. No query value or account identifiers in this body.
  void request('',{action:'zero',topic,category:'all',discounted:c.discounted}).catch(()=>{});
 },900);
}
function route(){
 const a=actor(),p=showPage();
 if(a!==account||p!==page){
  if(page==='report'&&p!=='report')host.querySelector('[data-search-tools]')?.remove();
  if(a!==account){info=null;analytics=null;unread=0;lastSummary=0;zeroOnce=new Set();reportDays=30;}
  page=p;account=a;rev++;requestSlot=null;summarySlot=null;mutationSlot=null;warning='';panel=null;painted='';optedIn=false;resultKey='';
  if(page)void load();else schedule();
 }
 const key=page==='results'?searchKey(criteria()):'';
 if(key!==resultKey){resultKey=key;optedIn=false;}
 render();zeroSignal();
}
async function mutate(payload,control){
 if(!account||mutationSlot)return;
 const t={account,rev};mutationSlot=t;if(control)control.disabled=true;
 const alive=()=>mutationSlot===t&&account===t.account&&rev===t.rev;
 try{
  await request('',payload);if(!alive())return;
  if(payload.action==='save'){optedIn=false;app.toast('ძიება შენახულია');}
  if(payload.action==='remove')app.toast('ძიება წაიშალა');
  requestSlot=null;await load();
 }catch(e){if(alive())app.toast(explain(e));}
 finally{if(alive()){mutationSlot=null;if(control)control.disabled=false;}}
}
document.addEventListener('change',e=>{if(e.target.id==='se-search-opt')optedIn=e.target.checked;});
document.addEventListener('submit',e=>{
 if(e.target.id!=='se-search-save')return;
 e.preventDefault();e.stopImmediatePropagation();
 const c=page==='results'&&criteria();
 if(c)void mutate({action:'save',...c,alerts:optedIn},e.target.querySelector('button[type="submit"]'));
},true);
document.addEventListener('click',e=>{
 const control=e.target.closest?.('[data-search-act]');if(!control)return;
 e.preventDefault();e.stopImmediatePropagation();
 const [action,id,productId]=control.dataset.searchAct.split(':',3);
 if(action==='reload'){void load();return;}
 if(action==='days'){
  const days=Number(id);if(!founder()||![7,14,30].includes(days)||reportDays===days)return;
  reportDays=days;analytics=null;requestSlot=null;render();void load();return;
 }
 if(!uuid(id))return;
 const saved=info?.saved?.find(row=>row.id===id);
 if(action==='open'&&saved?.valid){
  app.state.query=saved.query;app.state.category=saved.category;app.state.discounted=saved.discounted;app.go('results',{fresh:true});return;
 }
 if(action==='alerts'&&saved)void mutate({action,id,enabled:!saved.alerts},control);
 if(action==='remove'&&saved)void mutate({action,id},control);
 if(action==='seen'&&slug(productId))void mutate({action,id,productId},control);
},true);
window.addEventListener('eshop-account-changed',()=>{route();schedule();});
window.addEventListener('hashchange',()=>queueMicrotask(route));
window.addEventListener('focus',schedule);
document.addEventListener('visibilitychange',()=>{schedule();zeroSignal();});
new MutationObserver(route).observe(host,{childList:true});
route();schedule();
})();
