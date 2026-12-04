(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const e=api.safe, url='/api/v1/storefront/community';
 const entries=new Map();let sequence=0;
 const account=()=>api.state.localUserId||'guest';
 const current=view=>view==='questions'?api.state.page==='detail':view==='store'?api.state.page==='marketplace-store':view==='feed'?api.state.page==='following-stores':api.state.page==='product-question-moderation';
 const errorText={
  community_unavailable:'ეს გვერდი აღარ არის ხელმისაწვდომი.',
  community_public_text_only:'არ ჩაწერო ტელეფონი, ელფოსტა, ბმული ან შეკვეთის პირადი მონაცემები.',
  community_question_duplicate:'ეს კითხვა უკვე გაგზავნილია.',
  community_question_limit:'დღიური ლიმიტი ამოიწურა.',
  try_again_later:'რამდენიმე კითხვა სწრაფად გაიგზავნა. რამდენიმე წუთში სცადე.',
  community_follow_limit:'ერთდროულად მაქსიმუმ 150 მაღაზიის გამოწერა შეგიძლია.',
  community_unauthorized:'ჯერ შედი ანგარიშში.',
  community_forbidden:'ამ მოქმედების უფლება არ გაქვს.'
 };
 let identity=account();
 function cacheKey(view,key){const id=account();if(identity!==id){entries.clear();identity=id;}return id+':'+view+':'+key;}
 async function call(view,key,body,signal){
  const q=new URLSearchParams({view});
  if(view==='questions')q.set('product',key);
  if(view==='store')q.set('store',key);
  const r=await fetch(url+'?'+q,{cache:'no-store',credentials:'same-origin',signal,
   ...(body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await r.json();if(!r.ok)throw Error(data.error||'request_failed');return data;
 }
 function state(view,key=''){
  const id=cacheKey(view,key);
  const existing=entries.get(id);
  if(existing){
   if(!existing.busy&&existing.data&&Date.now()-existing.loadedAt>45_000){existing.busy=true;queueMicrotask(()=>load(existing));}
   return existing;
  }
  const x={id,view,key,busy:true,token:++sequence};entries.set(id,x);
  if(entries.size>70)entries.delete(entries.keys().next().value);
  queueMicrotask(()=>load(x));
  return x;
 }
 function repaint(x){if(cacheKey(x.view,x.key)===x.id&&current(x.view))api.render();}
 async function load(x){
  const serial=++x.token;
  try{
   const data=await call(x.view,x.key,null,AbortSignal.timeout(8000));
   if(serial===x.token){x.data=data;x.error='';x.loadedAt=Date.now();}
  }catch(err){if(serial===x.token){x.error=err.message;x.loadedAt=Date.now();}}
  finally{if(serial===x.token){x.busy=false;repaint(x);}}
 }
 const button=(label,action,id='')=>'<button type="button" class="btn btn-white" data-community-act="'+action+'"'+(id?' data-community-id="'+e(id)+'"':'')+'>'+label+'</button>';
 const shell=(view,key,content)=>'<section class="se-community" data-community-view="'+view+'" data-community-key="'+e(key)+'">'+content+'</section>';
 const feedback=x=>x.error?'<p role="alert">'+e(errorText[x.error]||'ვერ შესრულდა. სცადე ხელახლა.')+'</p>':x.note?'<p role="status">'+e(x.note)+'</p>':'';
 function busyOrError(x){return !x.data?(x.busy?'<p role="status">იტვირთება…</p>':feedback(x)+button('ხელახლა ცდა','reload')):'';}
 function questions(key){
  if(!window.ShopEasyPublicStore||!key)return '';
  const x=state('questions',key),title='<h2>კითხვები პროდუქტზე</h2>';
  if(x.error==='community_unavailable')return '';
  const data=x.data;
  if(!data)return shell('questions',key,title+busyOrError(x));
  let rows=data.questions.map(q=>'<article><p>'+e(q.question)+'</p>'+
    (q.status==='pending'?'<small>კითხვა ელოდება მოდერაციას.</small>':'')+
    (q.answer?'<p><b>გამყიდველის პასუხი:</b> '+e(q.answer)+'</p>':'')+
    (q.answerStatus==='pending'?'<small>პასუხი ელოდება მოდერაციას.</small>':'')+
    (data.canReply&&q.status==='public'?'<form data-community-form="reply" data-community-id="'+e(q.id)+'"><label>პასუხი<textarea name="text" required maxlength="800"></textarea></label><button class="btn btn-purple">პასუხის გაგზავნა</button></form>':'')+
    (account()!=='guest'&&!data.canReply&&q.status==='public'?button('შეტყობინება მოდერატორს','report',q.id):'')+'</article>').join('');
  return shell('questions',key,title+'<p>იკითხე პროდუქტის შესახებ. პირადი შეკვეთა ან საკონტაქტო მონაცემები აქ არ დაწერო.</p>'+
    (rows||'<p>გამოქვეყნებული კითხვები ჯერ არ არის.</p>')+
    (data.canAsk?'<form data-community-form="ask"><label>კითხვის ტექსტი<textarea name="text" required minlength="5" maxlength="500"></textarea></label><button class="btn btn-purple">კითხვა მოდერაციაზე გაგზავნე</button></form>':
    account()==='guest'?'<a href="#/login">შედი კითხვების დასასმელად</a>':'')+feedback(x)+button('კითხვების განახლება','reload'));
 }
 function store(key){
  if(!window.ShopEasyPublicStore||!key)return '';
  const x=state('store',key),d=x.data;
  if(!d)return shell('store',key,busyOrError(x));
  const stats=d.stats||{},has=Number.isFinite(stats.averageFirstReplyMinutes)||Number.isFinite(stats.onTimeDispatchPct);
  const first=stats.averageFirstReplyMinutes<5?'5 წუთზე ნაკლები':stats.averageFirstReplyMinutes+' წთ';
  const display=has?'<dl>'+ (Number.isFinite(stats.averageFirstReplyMinutes)?'<div><dt>გამყიდველის პირველი პასუხი საშუალოდ</dt><dd>'+first+'</dd></div>':'')+
   (Number.isFinite(stats.onTimeDispatchPct)?'<div><dt>დათქმულ ვადაში გაგზავნილი</dt><dd>'+stats.onTimeDispatchPct+'% · '+stats.dispatchCount+' გაგზავნილი შეკვეთიდან</dd></div>':'')+'</dl>':
   '<p>სანდოობის მაჩვენებლებისთვის ჯერ საკმარისი მონაცემები არ არის.</p>';
  return shell('store',key,'<h2>მაღაზიის გამოწერა და სანდოობა</h2>'+
   (d.canFollow?button(d.following?'გამოწერის გაუქმება':'მაღაზიის გამოწერა',d.following?'unfollow':'follow'):'')+
   ' <a href="#/following-stores">გამოწერილი მაღაზიები</a>'+display+(has?'<small>ბოლო 90 დღე. გაგზავნის მაჩვენებელი იყენებს დადასტურებულ ვადას და საიტზე მონიშნულ გაგზავნას.</small>':'')+feedback(x));
 }
 const main=(title,body)=>'<main class="screen has-nav phase-screen"><h1>'+title+'</h1><a href="#/profile">პროფილი</a>'+body+'</main>';
 function feed(){
  const title='გამოწერილი მაღაზიები';
  if(!window.ShopEasyPublicStore||account()==='guest')return main(title,'<p>სია მხოლოდ შენთვის ჩანს.</p><a href="#/login">შესვლა</a>');
  const x=state('feed'),d=x.data;
  if(!d)return main(title,shell('feed','',busyOrError(x)));
  return main(title,shell('feed','',feedback(x)+button('განახლება','reload')+
   (d.stores.length?'<ul>'+d.stores.map(s=>'<li><a href="#/marketplace-store?id='+encodeURIComponent(s.id)+'">'+e(s.name)+'</a> '+button('გამოწერის გაუქმება','unfollow',s.id)+'</li>').join('')+'</ul>':'<p>ჯერ არცერთი მაღაზია არ გამოგიწერია.</p>')+
   '<h2>უახლესი პროდუქტები</h2>'+
   (d.products.length?'<ul>'+d.products.map(p=>'<li><a href="#/detail?id='+encodeURIComponent(p.id)+'">'+e(p.title||'პროდუქტი')+'</a> · '+e(p.storeName)+
    (Number.isFinite(p.price)?' · '+e(api.pound(p.price,p.currency)):'')+'</li>').join('')+'</ul>':'<p>ჯერ ახალი პროდუქტი არ ჩანს.</p>')));
 }
 function moderation(){
  const title='პროდუქტის კითხვების მოდერაცია';
  if(!window.ShopEasyPublicStore||!api.state.publicFounder)return main('წვდომა შეზღუდულია','');
  const x=state('moderation');
  return main(title,shell('moderation','',!x.data?busyOrError(x):feedback(x)+button('განახლება','reload')+(x.data.queue.map(q=>'<article>'+
   '<a href="#/detail?id='+encodeURIComponent(q.productId)+'">პროდუქტის ნახვა</a><p>'+e(q.question)+'</p>'+
   (q.answer?'<p>'+e(q.answer)+'</p>':'')+(q.reports?'<small>შეტყობინებები: '+e(q.reports)+'</small>':'')+
   '<div class="se-community-actions">'+(q.status==='pending'?button('კითხვის გამოქვეყნება','publish_question',q.id):'')+
   button('კითხვის დამალვა','hide_question',q.id)+(q.answerStatus==='pending'?button('პასუხის გამოქვეყნება','publish_answer',q.id):'')+
   (['pending','public'].includes(q.answerStatus)?button('პასუხის დამალვა','hide_answer',q.id):'')+
   (q.reports?button('შეტყობინებების დახურვა','dismiss_reports',q.id):'')+'</div></article>').join('')||'<p>მოდერაციის რიგი ცარიელია.</p>')));
 }
 const get=target=>{const el=target.closest('[data-community-view]');return el?entries.get(cacheKey(el.dataset.communityView,el.dataset.communityKey)):null;};
 async function mutate(x,body,element){
  if(!x||x.busy)return;x.busy=true;element.disabled=true;
  try{
   await call(x.view,x.key,body,AbortSignal.timeout(8000));
   if(['follow','unfollow'].includes(body.action)){
    for(const [id,entry] of entries)if(entry!==x&&(entry.view==='store'&&entry.key===body.store||entry.view==='feed'))entries.delete(id);
   }
   x.note=body.action==='ask'?'კითხვა მოდერაციაზე გაიგზავნა.':body.action==='reply'?'პასუხი მოდერაციაზე გაიგზავნა.':'ცვლილება შენახულია.';
   await load(x);
  }catch(err){x.error=err.message;x.note='';const status=document.createElement('p');status.setAttribute('role','alert');status.textContent=errorText[x.error]||'ვერ შესრულდა. სცადე ხელახლა.';element.parentElement?.querySelector('[role=alert]')?.remove();element.after(status);}
  finally{x.busy=false;element.disabled=false;}
 }
 document.addEventListener('submit',ev=>{
  const form=ev.target.closest?.('[data-community-form]');if(!form)return;ev.preventDefault();
  const x=get(form),action=form.dataset.communityForm;if(!x)return;
  void mutate(x,{action,product:x.key,text:new FormData(form).get('text'),...(action==='reply'?{id:form.dataset.communityId}:{})},form.querySelector('button'));
 });
 document.addEventListener('click',ev=>{
  const b=ev.target.closest?.('[data-community-act]');if(!b)return;ev.preventDefault();const x=get(b),action=b.dataset.communityAct,id=b.dataset.communityId;if(!x)return;
  if(action==='reload'){x.busy=true;void load(x);return;}
  void mutate(x,{action,...(['follow','unfollow'].includes(action)?{store:id||x.key}:action==='report'?{product:x.key,id}:{id})},b);
 });
 api.views['following-stores']=feed;api.views['product-question-moderation']=moderation;
 window.ShopEasyCommunity=Object.freeze({questions,store});
})();
