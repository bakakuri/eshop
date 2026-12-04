(()=>{
'use strict';
const app=window.ShopEasyStudio,host=document.getElementById('app');
if(!app||!host||window.ShopEasyPublicStore!==true)return;
const endpoint='/api/v1/storefront/engagement';
const uuid=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v||'');
const slug=v=>/^[a-z0-9][a-z0-9_-]{0,159}$/.test(v||'');
const owner=()=>app.state.localUserId||'';
const identity=()=>[location.hash,owner()].join('|');
const hand='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="17" height="17" aria-hidden="true"><path d="M7 10v10m0-10 5-7a2 2 0 0 1 1.9 2.7L13 9h5.5a2 2 0 0 1 2 2.4l-1.3 7a2 2 0 0 1-2 1.6H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z"/></svg>';
let scope='',counts=new Map(),inflight=new Map(),fetching=false,initialized=false,epoch=0,controller=null,queued=false;
const notices=new Map();
const snapshots=new WeakMap();
function product(){
 const [route,q]=location.hash.replace(/^#\/?/,'').split('?',2);
 const id=new URLSearchParams(q||'').get('id')||(route==='reviews'?app.state.product:null);
 return (route==='reviews'||route==='detail')&&slug(id)?id:'';
}
function normalize(v){
 if(!uuid(v?.reviewId)||!Number.isSafeInteger(v.up)||v.up<0||!Number.isSafeInteger(v.down)||v.down<0)return null;
 return {reviewId:v.reviewId,up:v.up,down:v.down,mine:['up','down'].includes(v.mine)?v.mine:null};
}
function option(item,dir){
 const label=dir==='up'?'კარგია':'ცუდია',on=item.mine===dir,n=item[dir];
 const inn=hand+'<span>'+n.toLocaleString('ka-GE')+'</span>';
 return owner()?'<button type="button" class="se-review-vote" data-vote-choice="'+dir+'" aria-label="'+label+': '+n+'" aria-pressed="'+on+'" title="'+label+'">'+inn+'</button>':
  '<span class="se-review-vote se-review-vote-static" data-vote-choice="'+dir+'" aria-label="'+label+': '+n+'" title="'+label+'" role="img">'+inn+'</span>';
}
function paint(){
 for(const el of host.querySelectorAll('[data-se-review-votes]')){
  const id=el.dataset.seReviewVotes,item=counts.get(id);
  const notice=notices.get(id)||'';
  const sig=item?[scope,item.up,item.down,item.mine,notice].join('|'):'';
  const has=snapshots.has(el);
  if(sig===snapshots.get(el)){if(item)el.setAttribute('aria-busy',String(inflight.has(id)));continue;}
  if(!sig&&!has)continue;
  const focus=el.contains(document.activeElement)?document.activeElement?.dataset.voteChoice:null;
  snapshots.set(el,sig);
  el.innerHTML=item?'<div class="se-review-vote-actions" role="group" aria-label="კომენტარის შეფასება">'+option(item,'up')+option(item,'down')+'</div><p class="se-review-vote-status" role="status">'+notice+'</p>':'';
  if(item)el.setAttribute('aria-busy',String(inflight.has(id)));
  if(focus)el.querySelector('button[data-vote-choice="'+focus+'"]')?.focus({preventScroll:true});
 }
}
async function request(q,body,signal){
 const r=await fetch(endpoint+(q?'?'+new URLSearchParams(q):''),{
  method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal,
  headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined
 });
 if(!r.ok)throw Error(String(r.status));
 return await r.json();
}
function reset(next){
 epoch++; controller?.abort();controller=null;
 counts=new Map();inflight=new Map();notices.clear();fetching=false;initialized=false;scope=next;
}
async function refresh(pid){
 fetching=true;
 const token=epoch,ctl=new AbortController();controller=ctl;
 const timeout=setTimeout(()=>ctl.abort(),8000);
 try{
  const result=await request({view:'review-votes',productId:pid},null,ctl.signal);
  if(token!==epoch)return;
  for(const raw of Array.isArray(result.votes)?result.votes:[]){const result=normalize(raw);if(result)counts.set(result.reviewId,result);}
 }catch{}finally{
  clearTimeout(timeout);
  if(token===epoch){fetching=false;initialized=true;controller=null;paint();}
 }
}
function schedule(){
 if(queued)return;
 queued=true;queueMicrotask(()=>{
  queued=false;
  const pid=product(),next=pid?identity():'';
  if(next!==scope)reset(next);
  paint();
  if(pid&&!fetching&&!initialized&&host.querySelector('[data-se-review-votes]'))void refresh(pid);
 });
}
async function vote(button,el){
 const id=el.dataset.seReviewVotes,item=counts.get(id),dir=button.dataset.voteChoice;
 if(!owner()||!item||!['up','down'].includes(dir)||inflight.has(id))return;
 const token=epoch,scopeAtStart=scope;
 notices.delete(id);inflight.set(id,true);paint();
 try{
  const r=await request(null,{action:'review-vote',reviewId:id,direction:item.mine===dir?'clear':dir},AbortSignal.timeout(8000));
  if(token!==epoch||identity()!==scopeAtStart)return;
  const updated=normalize(r.vote);if(!updated||updated.reviewId!==id)throw Error('invalid');
  counts.set(id,updated);
 }catch(e){if(token===epoch&&identity()===scopeAtStart)notices.set(id,e.message==='401'?'ანგარიშში ხელახლა შედი.':'ხმა ვერ ჩაითვალა. სცადე ხელახლა.');}
 finally{if(token===epoch){inflight.delete(id);paint();}}
}
host.addEventListener('click',e=>{
 const button=e.target.closest?.('button[data-vote-choice]'),el=button?.closest('[data-se-review-votes]');
 if(!el)return;
 e.preventDefault();e.stopPropagation();void vote(button,el);
});
new MutationObserver(schedule).observe(host,{childList:true,subtree:true});
window.addEventListener('hashchange',schedule);
window.addEventListener('eshop-account-changed',()=>{reset('');schedule();});
schedule();
})();
