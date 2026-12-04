(()=>{
'use strict';
const app=window.ShopEasyStudio,host=document.getElementById('app');
if(!app||!host||window.ShopEasyPublicStore!==true)return;
const endpoint='/api/v1/account/demo-product-reviews',safe=app.safe;
const slug=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(v);
const validRating=n=>Number.isInteger(n)&&n>=1&&n<=5;
const ack='სატესტო შეფასება შენახულია.';
const errorText=e=>{
 const m=String(e||'').replace(/^demo_(?:product_)?review(?:s)?_/,'');
 if(['not_eligible','ineligible','purchase_required','forbidden'].includes(m))return 'შეფასებისთვის საჭიროა ამ ნივთის დადასტურებული სატესტო შეძენა.';
 if(['401','unauthorized'].includes(m))return 'ანგარიშში ხელახლა შედი.';
 if(['400','invalid','invalid_request'].includes(m))return 'აირჩიე 1–5 ვარსკვლავი. კომენტარი სურვილისამებრ დაამატე.';
 if(m==='try_again_later'||m==='429')return 'დაელოდე ცოტა ხანს და სცადე ხელახლა.';
 return 'სატესტო შეფასება ვერ ჩაიტვირთა ან ვერ შეინახა. სცადე ხელახლა.';
};
let current=null,queued=false,scrolledHash=null;
function scope(){
 const [route,raw]=location.hash.replace(/^#\/?/,'').split('?',2);
 if(route!=='detail'&&route!=='reviews')return null;
 const q=new URLSearchParams(raw||''),productId=q.get('id')||(app.state.page===route?app.state.product:null);
 if(!slug(productId)||!app.state.localUserId)return null;
 return {productId,actor:app.state.localUserId,hash:location.hash,jump:q.get('demoReview')==='1'};
}
function active(c){
 const now=scope();return current===c&&now?.actor===c.actor&&now.productId===c.productId&&now.hash===c.hash;
}
function reset(){
 current?.controller.abort();current?.node?.remove();current=null;
}
const stars=c=>'<fieldset><legend>სატესტო რეიტინგი</legend><div class="se-dpr-stars">'+[1,2,3,4,5].map(n=>
 '<label><input type="radio" name="demoRating" value="'+n+'" required'+(c.rating===n?' checked':'')+'><span><b aria-hidden="true">★</b><small>'+n+'</small><span class="se-dpr-sr"> ვარსკვლავი</span></span></label>').join('')+'</div></fieldset>';
function render(c){
 if(c.loading)return '<p role="status">სატესტო შეძენა მოწმდება…</p>';
 if(!c.data)return '<p role="alert">'+safe(errorText(c.error))+'</p><button class="btn btn-white" type="button" data-dpr-retry>ხელახლა ცდა</button>';
 if(!c.data.eligible)return '<p>'+safe(errorText('purchase_required'))+'</p>'+
  (c.data.review?'<p>წინა სატესტო შეფასება: '+c.data.review.rating+' / 5</p><p class="se-dpr-comment">'+safe(c.data.review.comment)+'</p>':'');
 return '<form class="se-dpr-form">'+stars(c)+'<label class="se-dpr-comment-label">სატესტო კომენტარი (სურვილისამებრ)'+
  '<textarea name="demoComment" rows="3" maxlength="1000" placeholder="რას ფიქრობ ნივთზე?">'+safe(c.comment)+'</textarea></label>'+
  '<div class="se-dpr-actions"><button type="submit" class="btn btn-purple">'+(c.data.review?'ცვლილებების შენახვა':'შეფასების შენახვა')+'</button>'+
  '<span data-dpr-status role="status">'+safe(c.notice)+'</span></div></form>';
}
function draw(c){
 if(!active(c))return;
 const slot=host.querySelector('main [data-se-detail-engagement]')||
  (app.state.page==='reviews'?host.querySelector('main'):null);
 if(!slot)return;
 if(!c.loading&&c.data?.eligible===false&&!c.data.review&&!c.jump){c.node?.remove();return;}
 if((c.loading||c.error)&&!c.jump&&!c.data){return;}
 let fresh=false;
 if(!c.node||c.node.parentNode!==slot){
  c.node=document.createElement('section');c.node.id='se-demo-product-review';c.node.className='se-dpr';
  c.node.setAttribute('aria-labelledby','se-demo-product-review-title');
  slot.append(c.node);fresh=true;
 }
 if(fresh||c.dirty){
  const payload='<header><span>DEMO · პირადი</span><h2 id="se-demo-product-review-title" tabindex="-1">სატესტო შეფასება და კომენტარი</h2>'+
   '<p>მხოლოდ შენს ანგარიშში ჩანს და საჯარო რეიტინგს არ ცვლის.</p></header>'+render(c);
  c.node.innerHTML=payload;c.dirty=false;
  const btn=c.node.querySelector('[type=submit]');if(btn)btn.disabled=c.busy;
 }
 if(c.jump&&!c.loading&&scrolledHash!==c.hash){
  scrolledHash=c.hash;
  requestAnimationFrame(()=>{if(!active(c)||!c.node?.isConnected)return;const title=c.node.querySelector('h2');title?.focus({preventScroll:true});c.node.scrollIntoView({block:'start',behavior:'auto'});});
 }
}
async function request(c,body){
 const r=await fetch(endpoint+(body?'':'?'+new URLSearchParams({productId:c.productId})),{
  credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([c.controller.signal,AbortSignal.timeout(10000)]),
  ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
 });
 const out=await r.json().catch(()=>({}));
 if(!r.ok||out.mode!=='demo'||typeof out.eligible!=='boolean')throw Error(out.error||String(r.status));
 const review=out.review;
 if(review!=null&&(!validRating(review.rating)||typeof review.comment!=='string'))throw Error('invalid_response');
 return {eligible:out.eligible,review:review||null};
}
async function load(c){
 c.loading=true;c.dirty=true;c.error='';draw(c);
 try{const data=await request(c,null);if(active(c)){c.data=data;c.rating=data.review?.rating||0;c.comment=data.review?.comment||'';}}
 catch(e){if(active(c))c.error=e.message;}
 finally{if(active(c)){c.loading=false;c.dirty=true;draw(c);}}
}
function sync(){
 const now=scope();
 if(!now){reset();return;}
 if(!current||current.hash!==now.hash||current.actor!==now.actor||current.productId!==now.productId){
  reset();const c=current={...now,controller:new AbortController(),node:null,dirty:true,loading:false,busy:false,error:'',data:null,rating:0,comment:'',notice:''};
  void load(c);return;
 }
 draw(current);
}
function schedule(){
 if(queued)return;
 queued=true;queueMicrotask(()=>{queued=false;sync();});
}
host.addEventListener('click',e=>{
 if(e.target.closest?.('[data-dpr-retry]')&&current&&!current.loading&&active(current)){e.preventDefault();void load(current);}
});
host.addEventListener('input',e=>{
 const c=current,t=e.target;
 if(!c?.node?.contains(t)||!active(c))return;
 if(t.name==='demoComment')c.comment=t.value;
 if(t.name==='demoRating')c.rating=Number(t.value);
 c.notice='';const status=c.node.querySelector('[data-dpr-status]');if(status)status.textContent='';
});
host.addEventListener('submit',async e=>{
 const c=current,f=e.target;
 if(!f.matches?.('.se-dpr-form')||!c?.node?.contains(f)||!active(c))return;
 e.preventDefault();
 if(c.busy||!c.data?.eligible)return;
 const values=new FormData(f),rating=Number(values.get('demoRating')),comment=String(values.get('demoComment')||'').trim();
 const status=info=>{c.notice=info;const n=c.node?.querySelector('[data-dpr-status]');if(n)n.textContent=info;};
 if(!validRating(rating)||[...comment].length>1000){status(errorText('invalid'));return;}
 c.rating=rating;c.busy=true;
 const setBusy=b=>{const el=c.node?.querySelector('[type=submit]');if(el)el.disabled=b;};
 setBusy(true);status('ინახება…');
 try{
  const data=await request(c,{action:'save',productId:c.productId,rating,comment});
  if(!active(c))return;
  c.data=data;status(ack);
  const el=c.node?.querySelector('[type=submit]');if(el)el.textContent='ცვლილებების შენახვა';
 }catch(e){if(active(c))status(errorText(e.message));}
 finally{if(active(c)){c.busy=false;setBusy(false);}}
});
new MutationObserver(schedule).observe(host,{childList:true,subtree:true});
window.addEventListener('hashchange',()=>{scrolledHash=null;schedule();});
window.addEventListener('eshop-account-changed',()=>{scrolledHash=null;reset();schedule();});
schedule();
})();
