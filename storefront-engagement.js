(()=>{
'use strict';
const app=window.ShopEasyStudio, host=document.getElementById('app');
if(!app||!host||window.ShopEasyPublicStore!==true)return;
const endpoint='/api/v1/storefront/engagement';
const safe=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const idOk=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(v);
const variantOk=v=>typeof v==='string'&&/^[1-9][0-9]{0,18}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const user=()=>app.state.localUserId||'';
const founder=()=>app.state.publicFounder===true&&app.state.localRole==='admin';
const messages={engagement_delivery_required:'შეფასება მხოლოდ მიღების დადასტურების შემდეგ შეგიძლია.',engagement_review_exists:'ეს პროდუქტი უკვე შეაფასე.',
 engagement_already_available:'არჩეული პროდუქტი ან ვარიანტი უკვე ხელმისაწვდომია.',engagement_subscription_limit:'შეტყობინებების ლიმიტი შევსებულია (100).',
 try_again_later:'გთხოვ, ცოტა ხანში სცადე.',engagement_unauthorized:'ანგარიშში ხელახლა შედი.',invalid_review_photo:'ფოტო ვერ დამუშავდა. სხვა სურათი სცადე.'};
const explain=e=>messages[e?.message]||'ოპერაცია ვერ შესრულდა. სცადე ხელახლა.';
const button=(id,label,primary=false)=>'<button type="button" class="se-eng-button'+(primary?' is-primary':'')+'" data-eng="'+safe(id)+'">'+safe(label)+'</button>';
const picture=(r,alt)=>!r.hasPhoto||!uuid(r.id)?'':'<a class="se-eng-photo" href="'+endpoint+'?view=photo&id='+encodeURIComponent(r.id)+'" target="_blank" rel="noopener noreferrer"><img loading="lazy" decoding="async" alt="'+safe(alt)+'" src="'+endpoint+'?view=photo&id='+encodeURIComponent(r.id)+'"></a>';
const date=v=>v&&!Number.isNaN(Date.parse(v))?new Intl.DateTimeFormat('ka-GE',{dateStyle:'medium'}).format(new Date(v)):'';
const score=n=>Number.isFinite(Number(n))?safe(Number(n).toLocaleString('ka-GE')):'';
const link=(pid,title)=>idOk(pid)?'<a href="#/detail?id='+encodeURIComponent(pid)+'">'+safe(title)+'</a>':safe(title);
let epoch=0,stamp='',scope='',data=null,loading=false,error='',focusTimer=0,busy=false,workspace=null,reviewFocused='';
let selectedRestock='', photoFilter=false, photoResults=null, photoLoading=false, photoError=false;
let reviewDraft={text:'',rating:'',file:null};
let inbox={unread:0,waiting:[],notices:[]},moderation=[],inboxFetched=0,inboxRev=0,inboxRequest=null,inboxError='';
function productId(){const [route,q]=location.hash.replace(/^#\/?/,'').split('?',2);const id=new URLSearchParams(q||'').get('id')||(route==='reviews'?app.state.product:null);return idOk(id)?id:'';}
function target(){const page=app.state.page; if(page==='detail'||page==='reviews')return productId()?'product:'+productId():'';if((page==='notifications'||page==='notification-settings')&&user())return 'inbox';return '';}
async function request(q={},body=null){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),10000);
 try {
  const url=endpoint+(Object.keys(q).length?'?'+new URLSearchParams(q):'');
  const r=await fetch(url,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:ctl.signal,
   headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
  const result=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(result.error||'request_failed');
  return result;
 } finally {clearTimeout(timer);}
}
function availability(d){
 if(d.subscription==='waiting')return '<div class="se-eng-stock"><p>შეტყობინება ჩართულია. სიახლე გამოჩნდება ანგარიშის შეტყობინებებში.</p>'+button('unsubscribe','გაუქმება')+'</div>';
 if(d.subscription==='notified')return '<div class="se-eng-stock"><p>მარაგის შესახებ შეტყობინება უკვე მოგივიდა.</p><a href="#/notifications">შეტყობინებების ნახვა</a> '+button('unsubscribe','გაუქმება')+'</div>';
 if(d.canSubscribe)return '<div class="se-eng-stock"><p>როდესაც პროდუქტი დაბრუნდება, შეტყობინებას აქ, ShopEasy-ში მიიღებ.</p>'+button(user()?'subscribe':'login',user()?'შემატყობინე მარაგის დაბრუნებაზე':'შედი და ჩართე შეტყობინება',true)+'</div>';
 return '';
}
function variantRestockAction(option){
 if(!option)return '<p>აირჩიე ზომა, ფერი ან სხვა ვარიანტი.</p>';
 if(option.subscription==='waiting')return '<p>შეტყობინება ჩართულია მხოლოდ ამ ვარიანტზე.</p>'+button('unsubscribe::'+option.variantId,'გაუქმება');
 if(option.subscription==='notified')return '<p>ამ ვარიანტზე შეტყობინება უკვე მოგივიდა.</p><a href="#/notifications">შეტყობინებების ნახვა</a> '+button('unsubscribe::'+option.variantId,'გამორთვა');
 if(!option.available)return '<p>ეს ვარიანტი ახლა ხელმისაწვდომი არაა. დაბრუნებისას შეტყობინებას აქ მიიღებ.</p>'+button(user()?'subscribe::'+option.variantId:'login',user()?'შემატყობინე ამ ვარიანტზე':'შედი და ჩართე შეტყობინება',true);
 return '';
}
function variantAvailability(d){
 const choices=(Array.isArray(d.variantRestock)?d.variantRestock:[]).filter(v=>variantOk(v.variantId));
 if(!choices.length)return '';
 const active=choices.find(v=>v.variantId===selectedRestock);
 if(!active)selectedRestock='';
 return '<div class="se-eng-stock se-eng-variant"><h3>ვარიანტის მარაგი</h3><label for="se-eng-variant">ზომა, ფერი ან სხვა ვარიანტი</label>'+
  '<select id="se-eng-variant"><option value="">აირჩიე ვარიანტი</option>'+
  choices.map(v=>'<option value="'+safe(v.variantId)+'"'+(selectedRestock===v.variantId?' selected':'')+'>'+safe(v.label)+'</option>').join('')+
  '</select><div class="se-eng-variant-state" aria-live="polite">'+variantRestockAction(active)+'</div></div>';
}
const noticeKey=n=>idOk(n.productId)?n.productId+(variantOk(n.variantId)?':'+n.variantId:''):'';
const noticeName=n=>link(n.productId,n.title)+(n.variantLabel?' <span class="se-eng-variant-label">'+safe(n.variantLabel)+'</span>':'');
const displayStars=value=>{
 const n=Number(value)||0;
 return '<span class="se-review-stars" aria-hidden="true">'+Array.from({length:5},(_,i)=>
  '<i style="--review-fill:'+Math.round(Math.max(0,Math.min(1,n-i))*100)+'%">★</i>').join('')+'</span>';
};
function reviewHeader(d){
 const n=Number(d?.total),r=Number(d?.rating),rated=n>0&&r>=1&&r<=5;
 return '<header class="se-review-header"><div class="se-review-heading"><span aria-hidden="true">★</span>'+
  '<div><h2>შეფასებები და კომენტარები</h2><p>დადასტურებული მყიდველებისგან</p></div></div>'+
  (d?'<div class="se-review-score" role="img" aria-label="'+
   (rated?r.toFixed(1)+' 5-დან, '+score(n)+' შეფასება':'შეფასება ჯერ არ არის')+'">'+
   (rated?'<strong>'+r.toFixed(1)+'<span> / 5</span></strong>':'')+displayStars(rated?r:0)+
   (rated?'<small>'+score(n)+' შეფასება</small>':'')+'</div>':'')+'</header>';
}
function reviewSection(d){
 const pid=productId();
 const waiting={pending:'შეფასება შემოწმების მოლოდინშია.',approved:'შენი შეფასება გამოქვეყნებულია.',rejected:'შეფასება არ გამოქვეყნდა.'};
 const source=photoFilter?(photoResults||[]):(d.reviews||[]);
 const items=source.map(r=>'<article class="se-eng-entry se-review-comment"><header class="se-review-comment-head"><div class="se-review-byline"><b>დადასტურებული მყიდველი</b><time datetime="'+safe(r.createdAt)+'">'+safe(date(r.createdAt))+'</time></div>'+
  '<span role="img" class="se-review-comment-score" aria-label="'+score(r.rating)+' 5-დან">'+displayStars(r.rating)+'</span></header>'+
  '<p class="se-review-text">'+safe(r.text)+'</p>'+picture(r,'მყიდველის მიერ დამატებული პროდუქტის ფოტო')+
  (uuid(r.id)?'<footer class="se-review-comment-footer"><div data-se-review-votes="'+safe(r.id)+'"></div><div data-review-complaint="'+safe(r.id)+'" data-review-product="'+safe(pid)+'"></div></footer>':'')+'</article>').join('');
 const form=d.myReview?'<p class="se-review-own-status" role="status">'+safe(waiting[d.myReview]||'')+'</p>':
  d.canReview?'<form id="se-eng-review" class="se-review-compose"><h3>შეაფასე და დაწერე კომენტარი</h3>'+
  '<fieldset><legend>ვარსკვლავები</legend><div class="se-review-picker">'+[1,2,3,4,5].map(n=>
   '<label><input type="radio" name="rating" value="'+n+'" required'+(String(n)===reviewDraft.rating?' checked':'')+'><span><b aria-hidden="true">★</b><small>'+n+'</small><span class="se-review-sr"> ვარსკვლავი 5-დან</span></span></label>').join('')+'</div></fieldset>'+
  '<label for="se-eng-text">კომენტარი</label><textarea name="text" id="se-eng-text" maxlength="1000" required rows="3" placeholder="როგორი იყო პროდუქტი?">'+safe(reviewDraft.text)+'</textarea>'+
  '<label for="se-eng-file">პროდუქტის ფოტო <small>(არასავალდებულო)</small></label><input id="se-eng-file" type="file" accept="image/png,image/jpeg,image/webp">'+
  '<small id="se-eng-filename">'+safe(reviewDraft.file?reviewDraft.file.name:'PNG, JPG ან WebP · მაქს. 12 მბ')+'</small>'+
  '<p>არ დაწერო პირადი მონაცემები. შეფასება გამოქვეყნდება შემოწმების შემდეგ.</p>'+
  '<button class="se-eng-button is-primary" type="submit">შეფასებისა და კომენტარის გაგზავნა</button></form>':'';
 let content=items;
 if(photoFilter&&!items)content=photoLoading?'<p class="se-review-empty-note" role="status">ფოტოიანი შეფასებები იტვირთება…</p>':photoError?'<p class="se-review-empty-note" role="alert">ფოტოიანი შეფასებები ვერ ჩაიტვირთა. გამორთე და ხელახლა ჩართე ფილტრი.</p>':'<p class="se-review-empty-note">ფოტოიანი შეფასება ჯერ არ არის.</p>';
 if(!photoFilter&&!items)content='<div class="se-review-empty"><b aria-hidden="true">☆</b><div><h3>შეფასებები ჯერ არ არის.</h3><p>მყიდველების შეფასებები და კომენტარები აქ გამოჩნდება გამოქვეყნების შემდეგ.</p></div></div>';
 return '<div class="se-review-surface">'+reviewHeader(d)+form+
  (Number(d.total)>0?'<div class="se-review-filter"><h3>მყიდველების კომენტარები</h3><label for="se-eng-photo-only"><input id="se-eng-photo-only" type="checkbox"'+(photoFilter?' checked':'')+'> მხოლოდ ფოტოიანი</label></div>':'')+
  '<div class="se-review-comment-list">'+content+'</div>'+
  (user()&&pid?'<div data-review-complaint-history="'+safe(pid)+'"></div>':'')+'</div>';
}
function inboxContent(){
 const notices=inbox.notices.filter(noticeKey).map(n=>'<article class="se-eng-entry"><h3>'+noticeName(n)+(n.read?'':' <span class="se-eng-new">ახალი</span>')+'</h3><p>'+
  (n.variantLabel?(n.availableNow?'არჩეული ვარიანტი ისევ ხელმისაწვდომია.':'ვარიანტი მარაგში დაბრუნდა, მაგრამ ახლა აღარ არის ხელმისაწვდომი.'):(n.availableNow?'პროდუქტი ისევ ხელმისაწვდომია.':'პროდუქტი მარაგში დაბრუნდა, მაგრამ ამჟამად აღარ არის ხელმისაწვდომი.'))+'</p>'+
  '<time datetime="'+safe(n.createdAt)+'">'+safe(date(n.createdAt))+'</time><div class="se-eng-actions">'+
  (!n.read?button('read:'+noticeKey(n),'წაკითხულად მონიშვნა'):'')+button('unsubscribe:'+noticeKey(n),'შეტყობინების წაშლა')+'</div></article>').join('');
 const waiting=inbox.waiting.filter(noticeKey).map(n=>'<article class="se-eng-entry"><h3>'+noticeName(n)+'</h3><div class="se-eng-actions">'+button('unsubscribe:'+noticeKey(n),'გამორთვა')+'</div></article>').join('');
 const queue=moderation.map(r=>'<article class="se-eng-entry"><h3>'+link(r.productId,r.title)+' · ★ '+score(r.rating)+'</h3><p>'+safe(r.text)+'</p>'+picture(r,'შესამოწმებელი ფოტო')+
   '<div class="se-eng-actions">'+button('approve:'+r.id,'გამოქვეყნება',true)+button('reject:'+r.id,'უარყოფა')+'</div></article>').join('');
 return '<h2>მარაგის შეტყობინებები</h2>'+(notices||'<p>ახალი შეტყობინება ჯერ არ არის.</p>')+
  (waiting?'<h3>მარაგის დაბრუნებას ელოდები</h3>'+waiting:'')+
  (founder()?'<div class="se-eng-foundership"><h2>შეფასებების მოდერაცია</h2>'+(queue||'<p>შესამოწმებელი შეფასება ჯერ არ არის.</p>')+'<div data-review-complaint-queue></div></div>':'');
}
function updateButtons(){
 const count=Math.max(0,Number(inbox.unread)||0);
 for(const b of document.querySelectorAll('[data-act="route:notifications"]')){
  const existing=b.querySelector('.se-eng-notice-dot');
  if(!user()||!count){existing?.remove();continue;}
  if(existing){existing.textContent=count>99?'99+':String(count);continue;}
  const t=document.createElement('span');t.className='se-eng-notice-dot';t.textContent=count>99?'99+':String(count);
  t.setAttribute('aria-label',count+' წაუკითხავი შეტყობინება მარაგზე');b.append(t);
 }
}
function draw(){
 if(!scope){updateButtons();return;}
 const main=scope.startsWith('product:')&&app.state.page==='detail'?host.querySelector('main.ref-detail'):host.querySelector('main');
 if(!main){updateButtons();return;}
 let panel=main.querySelector('[data-eng-panel]');
 if(!panel){panel=document.createElement('section');panel.dataset.engPanel='';panel.className='se-eng-panel';
  panel.setAttribute('aria-label',scope==='inbox'?'მარაგის შეტყობინებები':'დადასტურებული შეფასებები და მარაგი');
  const anchor=main.querySelector(scope==='inbox'?'.se-account-actions':'.ref-related-head');
  const noticeSlot=scope==='inbox'?main.querySelector('[data-se-notice-engagement]'):null;
  const productSlot=scope.startsWith('product:')?main.querySelector('[data-se-detail-engagement]'):null;
  if(productSlot)productSlot.append(panel);else if(noticeSlot)noticeSlot.append(panel);else if(anchor&&scope==='inbox')anchor.after(panel);else if(anchor)anchor.before(panel);else main.append(panel);
 }
 const kb=scope+'|'+epoch+'|'+(scope==='inbox'?[inboxRev,!!inboxRequest].join(':'):'product')+'|'+(data?.myReview||'')+'|'+(data?.subscription||'')+'|'+loading+'|'+error+'|'+inboxError+'|'+photoFilter+'|'+photoLoading+'|'+photoError;
 if(panel===workspace&&stamp===kb){updateButtons();return;}
 stamp=kb;workspace=panel;
 const err=scope==='inbox'?inboxError:error;
 const content=scope==='inbox'?inboxContent():data?reviewSection(data):'<div class="se-review-surface">'+reviewHeader(null)+'</div>';
 const stock=main.querySelector('[data-se-product-stock-alerts]');
 if(stock){
  const options=data?availability(data)+variantAvailability(data):'';
  if(stock._markup!==options){stock._markup=options;stock.innerHTML=options;}
 }
 panel.innerHTML=content+(err?'<p role="alert">'+safe(err)+'</p>'+button('retry','ხელახლა ცდა'):
  loading||(scope==='inbox'&&inboxRequest&&!inboxFetched)?'<p role="status">იტვირთება…</p>':'');
 if(data&&scope.startsWith('product:')&&new URLSearchParams(location.hash.split('?')[1]||'').get('review')==='1'&&reviewFocused!==location.hash){
  reviewFocused=location.hash;
  const section=panel.querySelector('#se-eng-review h3,.se-review-heading h2');
  if(section){section.tabIndex=-1;section.focus({preventScroll:true});section.scrollIntoView({block:'start'});}
 }
 updateButtons();
}
async function loadProduct(){
 if(!scope.startsWith('product:')||loading)return;
 const e=epoch, pid=scope.slice(8);loading=true;error='';draw();
 try{const x=await request({productId:pid});if(epoch===e)data=x;}
 catch(err){if(epoch===e){data=null;error=explain(err);}}
 finally{if(epoch===e){loading=false;draw();}}
}
async function loadInbox(show=scope==='inbox'){
 const a=user();if(!a||document.hidden)return;
 if(inboxRequest?.actor===a){if(show)inboxRequest.show=true;return inboxRequest.done;}
 const ticket={actor:a,show};inboxRequest=ticket;
 const current=()=>inboxRequest===ticket&&user()===a;
 if(show){inboxError='';draw();}
 ticket.done=(async()=>{
  try{
   const x=await request({view:'inbox'});if(!current())return;
   inbox=x;inboxFetched=Date.now();inboxRev++;
   if(ticket.show&&founder()){
    const x=await request({view:'moderation'});
    if(current()){moderation=x.reviews||[];inboxRev++;}
   }
  }catch(err){if(ticket.show&&current())inboxError=explain(err);}
  finally{if(current()){inboxRequest=null;draw();}}
 })();
 return ticket.done;
}
function route(){
 const next=target();
 if(next!==scope){
  scope=next;workspace=null;stamp='';epoch++;data=null;loading=false;error='';busy=false;selectedRestock='';reviewFocused='';
  reviewDraft={text:'',rating:'',file:null};photoFilter=false;photoResults=null;photoLoading=false;photoError=false;
  if(scope.startsWith('product:'))void loadProduct();
  else if(scope==='inbox')void loadInbox(true);
 }
 draw();
}
function badgePoll(){
 clearTimeout(focusTimer);
 if(user()&&!document.hidden){
  if(Date.now()-inboxFetched>30_000)void loadInbox();
  focusTimer=setTimeout(badgePoll,45_000);
 }
}
function fileText(){const x=document.getElementById('se-eng-filename');if(x)x.textContent=reviewDraft.file?.name||'PNG, JPG ან WebP · მაქს. 12 მბ';}
function reader(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(Error('invalid_review_photo'));r.onload=()=>resolve(String(r.result).split(',')[1]);r.readAsDataURL(blob);});}
async function imageData(file){
 if(!file)return undefined;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('invalid_review_photo');
 let img;
 try{
  img=await createImageBitmap(file,{imageOrientation:'from-image'});
  if(!img.width||!img.height||img.width*img.height>45_000_000)throw Error('invalid_review_photo');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:true});if(!ctx)throw Error('invalid_review_photo');
  for(const size of [512,440,360,280,220]){
   const ratio=Math.min(1,size/Math.max(img.width,img.height));
   canvas.width=Math.max(1,Math.round(ratio*img.width));canvas.height=Math.max(1,Math.round(ratio*img.height));
   if(Math.min(canvas.width,canvas.height)<16)throw Error('invalid_review_photo');
   ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
   if(blob&&blob.size<=245_000)return reader(blob);
  }
  throw Error('invalid_review_photo');
 }catch{throw Error('invalid_review_photo');}finally{img?.close();}
}
document.addEventListener('input',e=>{if(e.target.id==='se-eng-text')reviewDraft.text=e.target.value;});
async function filterPhotoReviews(on){
 photoFilter=on;
 if(!on||photoLoading||photoResults){draw();return;}
 const e=epoch;photoLoading=true;photoError=false;draw();
 try{const x=await request({view:'photo-reviews',productId:scope.slice(8)});if(epoch===e)photoResults=x.reviews||[];}
 catch{if(epoch===e)photoError=true;}
 finally{if(epoch===e){photoLoading=false;draw();}}
}
document.addEventListener('change',e=>{
 if(e.target.id==='se-eng-photo-only'){void filterPhotoReviews(e.target.checked);document.getElementById('se-eng-photo-only')?.focus();return;}

 if(e.target.id==='se-eng-variant'){
  selectedRestock=variantOk(e.target.value)?e.target.value:'';
  const state=e.target.closest('.se-eng-variant')?.querySelector('.se-eng-variant-state');
  if(state)state.innerHTML=variantRestockAction(data?.variantRestock?.find(v=>v.variantId===selectedRestock));
 }
 if(e.target.matches?.('#se-eng-review input[name=rating]'))reviewDraft.rating=e.target.value;
 if(e.target.id==='se-eng-file'){reviewDraft.file=e.target.files?.[0]||null;fileText();}
});
async function change(action,b,details={}){
 if(busy)return;
 const a=user(),e=epoch;
 if(!a){app.go('login');return;}
 busy=true;b.disabled=true;
 try{
  const body=action==='review'?{action,productId:scope.slice(8),rating:Number(reviewDraft.rating),text:reviewDraft.text,photo:await imageData(reviewDraft.file)}:{action,...details};
  if(a!==user()||e!==epoch)return;
  await request({},body);if(a!==user()||e!==epoch)return;
  if(action==='review'){reviewDraft={text:'',rating:'',file:null};app.toast('შეფასება გაიგზავნა');}
  else if(action==='subscribe')app.toast('მარაგის შეტყობინება ჩართულია');
  else if(action==='unsubscribe')app.toast('მარაგის შეტყობინება გამორთულია');
  if(scope.startsWith('product:'))await loadProduct();
  await loadInbox(scope==='inbox');
 }catch(err){if(a===user()&&e===epoch)app.toast(explain(err));}
 finally{if(e===epoch){busy=false;b.disabled=false;}}
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-eng]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 const [action,value,exact]=b.dataset.eng.split(':',3);
 if(action==='login'){app.go('login');return;}
 if(action==='retry'){if(scope==='inbox')void loadInbox(true);else void loadProduct();return;}
 if(['approve','reject'].includes(action)&&uuid(value)){void change('moderate',b,{reviewId:value,decision:action});return;}
 const productId=value||scope.slice(8);
 if(['subscribe','unsubscribe','read'].includes(action)&&idOk(productId)&&(!exact||variantOk(exact)))void change(action,b,{productId,...(exact?{variantId:exact}:{})});
},true);
document.addEventListener('submit',e=>{
 if(e.target.id!=='se-eng-review')return;
 e.preventDefault();e.stopImmediatePropagation();
 if(e.target.reportValidity())void change('review',e.target.querySelector('button[type="submit"]'));
},true);
window.addEventListener('eshop-account-changed',()=>{epoch++;scope='';data=null;busy=false;inbox={waiting:[],notices:[],unread:0};inboxFetched=0;inboxRev++;inboxRequest=null;inboxError='';moderation=[];badgePoll();route();});
window.addEventListener('hashchange',()=>queueMicrotask(route));
window.addEventListener('focus',badgePoll);
document.addEventListener('visibilitychange',badgePoll);
new MutationObserver(route).observe(host,{childList:true});
app.views.reviews=()=>{
 const id=productId();
 return '<main class="screen ref-screen has-nav"><header class="se-eng-heading"><button class="se-eng-button" type="button" data-act="'+(id?'back:detail':'route:categories')+'">უკან</button><h1>შეფასებები</h1></header>'+
  (id?'':'<p>შეფასებების ნახვა პროდუქტის გვერდიდან შეგიძლია.</p>')+'</main>';
};
route();badgePoll();
})();
