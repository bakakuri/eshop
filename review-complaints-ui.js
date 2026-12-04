(()=>{
'use strict';
const api=window.ShopEasyStudio,host=document.getElementById('app');
if(!api||!host||!window.ShopEasyPublicStore)return;
const endpoint='/api/v1/account/review-complaints', e=api.safe,
 id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x),
 product=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
const labels={rating:'ვარსკვლავები',comment:'კომენტარი',both:'ვარსკვლავები და კომენტარი'},
 statuses={pending:'განხილვის მოლოდინში',upheld:'დაკმაყოფილებულია',dismissed:'უარყოფილია'};
const date=new Intl.DateTimeFormat('ka',{dateStyle:'short',timeStyle:'short'});
const stamp=v=>{let d=new Date(v);return Number.isFinite(d.getTime())?date.format(d):'';};
const cache=new Map(),painted=new WeakMap();
let revision=0, scheduled=false;
const actor=()=>api.state.localUserId||'';
const founder=()=>actor()&&api.state.publicFounder===true&&api.state.localRole==='admin';
const statusLabel=x=>statuses[x]||'მიუწვდომელია';
function errorText(error){
 return ({
  complaint_exists:'ამ შეფასებაზე საჩივარი უკვე არსებობს.',
  review_unavailable:'შეფასება აღარ არის ხელმისაწვდომი.',
  complaint_unavailable:'საჩივარი უკვე განხილულია ან მიუწვდომელია.',
  founder_required:'საჩივარს მხოლოდ დამაარსებელი განიხილავს.',
  seller_required:'საჩივარს მხოლოდ ამ მაღაზიის მფლობელი აგზავნის.',
  unauthorized:'ხელახლა შედი ანგარიშში.',
  invalid:'მიზეზი უნდა იყოს 8–600 სიმბოლო.',
  try_again_later:'ცოტა ხანში სცადე ხელახლა.'
 })[String(error?.message||'').replace(/^review_complaints?_/,'')]||'ვერ შესრულდა. სცადე ხელახლა.';
}
async function request(query,body=null){
 const options={credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)};
 if(body){options.method='POST';options.headers={'Content-Type':'application/json'};options.body=JSON.stringify(body);}
 const result=await fetch(endpoint+(query?'?'+new URLSearchParams(query):''),options);
 const data=await result.json();
 if(!result.ok||data.error)throw Error(data.error||'unavailable');
 return data;
}
function cached(key){
 let row=cache.get(key);
 if(row)return row;
 row={serial:0,waiting:true,error:false,data:null};cache.set(key,row);
 if(cache.size>12)cache.delete(cache.keys().next().value);
 refresh(key,row);
 return row;
}
function refresh(key,row){
 const who=actor(),token=++row.serial;
 row.waiting=true;row.error=false;row.rev=++revision;
 void request(key==='queue'?{queue:'1'}:{productId:key}).then(data=>{
  if(actor()===who&&cache.get(key)===row&&token===row.serial)row.data=data;
 }).catch(()=>{
  if(actor()===who&&cache.get(key)===row&&token===row.serial)row.error=true;
 }).finally(()=>{
  if(actor()!==who||cache.get(key)!==row||token!==row.serial)return;
  row.waiting=false;row.rev=++revision;queuePaint();
 });
}
function itemStatus(c){
 return '<span class="se-review-complaint-status" data-status="'+e(c.status||'')+'">'+e(statusLabel(c.status))+'</span>';
}
function paintSlot(node,row,review,key){
 if(painted.get(node)===row.rev)return;
 if(node.contains(document.activeElement)&&node.querySelector('form')&&!node.querySelector('button[disabled]'))return;
 painted.set(node,row.rev);
 if(!row.data?.canReport){node.replaceChildren();return;}
 const filed=(row.data.complaints||[]).find(c=>c.reviewId===review);
 if(filed){node.innerHTML='<small class="se-review-complaint-filed">საჩივარი: '+itemStatus(filed)+'</small>';return;}
 if(!row.data.reviewIds?.includes(review)){node.replaceChildren();return;}
 node.innerHTML='<details class="se-review-complaint-form"><summary>საჩივრის გაგზავნა</summary>'+
  '<form data-review-report="'+e(review)+'" data-review-report-product="'+e(key)+'">'+
  '<label>რას ეხება საჩივარი?<select name="scope"><option value="both">ვარსკვლავები და კომენტარი</option><option value="rating">ვარსკვლავები</option><option value="comment">კომენტარი</option></select></label>'+
  '<label>მიზეზი<textarea name="reason" minlength="8" maxlength="600" rows="3" required placeholder="აღწერე, რა არის პრობლემა"></textarea></label>'+
  '<p>საჩივარს დამაარსებელი განიხილავს. შეფასება ავტომატურად არ დაიმალება.</p>'+
  '<button class="btn btn-white" type="submit">გაგზავნა</button><small role="status" data-review-report-feedback></small></form></details>';
}
function paintHistory(node,row){
 if(painted.get(node)===row.rev)return;
 painted.set(node,row.rev);
 const data=row.data;
 if(!data?.canReport||!data.complaints?.length){node.replaceChildren();return;}
 const open=node.querySelector('details')?.open;
 node.innerHTML='<details class="se-review-complaint-history"'+(open?' open':'')+'><summary>ჩემი მაღაზიის საჩივრები · '+data.complaints.length+'</summary>'+
  '<ul>'+data.complaints.map(c=>'<li><span>'+e(labels[c.scope]||'შეფასება')+' · '+e(stamp(c.createdAt))+'</span>'+itemStatus(c)+(c.resolution?'<p>'+e(c.resolution)+'</p>':'')+'</li>').join('')+'</ul></details>';
}
function paintQueue(node,row){
 if(painted.get(node)===row.rev)return;
 if(node.contains(document.activeElement)&&node.querySelector('form')&&!node.querySelector('button[disabled]'))return;
 painted.set(node,row.rev);
 const rows=row.data?.complaints?.filter(c=>id(c.id))||[],open=node.querySelector('details')?.open,pending=rows.filter(c=>c.status==='pending').length;
 node.innerHTML='<details class="se-review-complaint-queue"'+(open||pending?' open':'')+'><summary>მაღაზიების საჩივრები შეფასებებზე'+(pending?' <b>'+pending+'</b>':'')+'</summary>'+
  (row.waiting&&!row.data?'<p role="status">იტვირთება…</p>':row.error?'<p>საჩივრები ვერ ჩაიტვირთა. <button class="btn btn-white" type="button" data-review-complaint-retry>ხელახლა ცდა</button></p>':'')+
  (rows.length?rows.map(c=>'<article><header><div><h3>'+e(c.title||'პროდუქტი')+'</h3><span>'+e(c.storeName||'მაღაზია')+' · '+e(labels[c.scope]||'შეფასება')+'</span></div>'+itemStatus(c)+'</header>'+
  '<p><b>შეფასება: '+e(c.rating)+' / 5</b> · '+e(c.text||'')+'</p>'+
  '<p><b>საჩივრის მიზეზი:</b> '+e(c.reason||'')+'</p>'+
  (c.canResolve?'<form data-review-resolve="'+e(c.id)+'"><label>გადაწყვეტილების მიზეზი<textarea name="reason" minlength="8" maxlength="600" rows="2" required></textarea></label>'+
   '<p>დაკმაყოფილებისას მთლიანად დაიმალება შეფასება, კომენტარი და თანდართული ფოტო.</p>'+
   '<div><button class="btn btn-white" type="submit" value="dismiss">უარყოფა</button><button class="btn btn-purple" type="submit" value="uphold">დაკმაყოფილება და დამალვა</button></div><small role="status" data-review-report-feedback></small></form>':
   c.resolution?'<p><b>გადაწყვეტილება:</b> '+e(c.resolution)+'</p>':'')+'</article>').join(''):row.data?'<p>მაღაზიების საჩივრები ჯერ არ არის.</p>':'')+'</details>';
}
function paint(){
 if(!actor())return;
 for(const node of host.querySelectorAll('[data-review-complaint][data-review-product]')){
  const {reviewComplaint:review,reviewProduct:key}=node.dataset;
  if(id(review)&&product(key))paintSlot(node,cached(key),review,key);
 }
 for(const node of host.querySelectorAll('[data-review-complaint-history]')){
  const key=node.dataset.reviewComplaintHistory;if(product(key))paintHistory(node,cached(key));
 }
 if(founder())for(const node of host.querySelectorAll('[data-review-complaint-queue]'))paintQueue(node,cached('queue'));
}
function queuePaint(){if(!scheduled){scheduled=true;queueMicrotask(()=>{scheduled=false;paint();});}}
new MutationObserver(queuePaint).observe(host,{subtree:true,childList:true});
window.addEventListener('eshop-account-changed',()=>{
 cache.clear();revision++;
 for(const node of host.querySelectorAll('[data-review-complaint],[data-review-complaint-history],[data-review-complaint-queue]')){painted.delete(node);node.replaceChildren();}
 queuePaint();
});
window.addEventListener('hashchange',()=>{cache.clear();revision++;queuePaint();});
host.addEventListener('click',event=>{if(event.target.closest('[data-review-complaint-retry]')&&founder())refresh('queue',cached('queue'));});
host.addEventListener('submit',async event=>{
 const form=event.target;
 if(!form.matches('[data-review-report],[data-review-resolve]'))return;
 event.preventDefault();event.stopPropagation();
 if(form.dataset.sending)return;
 const fd=new FormData(form),reason=String(fd.get('reason')||'').trim();
 const report=form.hasAttribute('data-review-report'),key=report?form.dataset.reviewReportProduct:'queue';
 const status=form.querySelector('[data-review-report-feedback]');
 if(reason.length<8||reason.length>600){status.textContent=errorText(Error('invalid'));return;}
 const action=report?'submit':event.submitter?.value;
 if(!report&&(!founder()||!['uphold','dismiss'].includes(action)))return;
 if(action==='uphold'&&!window.confirm('დაკმაყოფილების შემთხვევაში დაიმალება სრული შეფასება. გავაგრძელოთ?'))return;
 const body=report?{action,productId:key,reviewId:form.dataset.reviewReport,scope:fd.get('scope'),reason}:{action,complaintId:form.dataset.reviewResolve,reason};
 const who=actor(),buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
 form.dataset.sending='true';status.textContent='იგზავნება…';
 try{
  const result=await request(null,body);
  if(who!==actor())return;
  const row=cache.get(key);
  status.textContent=report?'საჩივარი გაგზავნილია.':'გადაწყვეტილება შენახულია.';
  if(row?.data){
   if(report)row.data.complaints=[{reviewId:body.reviewId,scope:body.scope,status:result.status||'pending',createdAt:new Date().toISOString()},...row.data.complaints];
   else row.data.complaints=row.data.complaints.map(c=>c.id!==body.complaintId?c:{...c,status:result.status,resolution:reason,canResolve:false});
   row.rev=++revision;paint();
  }
  if(row)refresh(key,row);
 }catch(error){if(who===actor())status.textContent=errorText(error);}
 finally{delete form.dataset.sending;buttons.forEach(b=>b.disabled=false);}
});
queuePaint();
})();
