(()=>{
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const endpoint='/api/v1/account/demo-payment',safe=api.safe;
 const labels={pending:'ელოდება სატესტო გადახდას',paid:'სატესტო გადახდა შესრულდა',declined:'სატესტო გადახდა უარყოფილია',refunded:'თანხის დაბრუნება სიმულირებულია',created:'სატესტო ჩანაწერი შეიქმნა'};
 const errors={demo_payment_invalid:'შეიყვანე თანხა 0,01 ₾-დან 100 000 ₾-მდე.',demo_payment_unauthorized:'გასაგრძელებლად შედი ანგარიშში.',demo_payment_not_found:'სატესტო ჩანაწერი ვერ მოიძებნა.',demo_payment_conflict:'ამ ეტაპზე ეს მოქმედება შეუძლებელია.',demo_payment_limit:'ამ ანგარიშზე 100 სატესტო ჩანაწერის ლიმიტი ამოიწურა.'};
 const msg=e=>Object.hasOwn(errors,e)?errors[e]:'ვერ მოხერხდა. სცადე ხელახლა.';
 const label=key=>Object.hasOwn(labels,key)?labels[key]:'უცნობი სტატუსი';
 const path=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
 const money=n=>api.pound(Number(n)/100,'GEL');
 const date=x=>{const d=new Date(x);return x&&Number.isFinite(d.getTime())?d.toLocaleString('ka-GE'):'';};
 const card=(title,body)=>'<section class="se-business-card"><h2>'+safe(title)+'</h2>'+body+'</section>';
 const action=(title,action,id='')=>'<button type="button" class="btn btn-white" data-demo-action="'+action+'" data-demo-id="'+safe(id)+'">'+title+'</button>';
 const demoParams=()=>new URLSearchParams(location.hash.split('?')[1]||'');
 const prefill=()=>{const v=demoParams().get('amount');return /^[1-9]\d{0,7}$/.test(v||'')&&Number(v)<=10000000?(Number(v)/100).toFixed(2):'10.00';};
 const form=()=>'<form data-demo-payment-form><label>სატესტო თანხა (₾)<input type="text" name="amount" value="'+prefill()+'"  maxlength="9" inputmode="decimal" autocomplete="off" required></label>'+
  '<label>გადახდის შედეგი<select name="outcome"><option value="approve">წარმატებული</option><option value="decline">უარყოფილი</option></select></label>'+
  '<div class="se-business-actions"><button type="submit" class="btn btn-purple">ტესტის შექმნა</button></div><p data-demo-form-status role="status"></p></form>';
 const notice='ეს მხოლოდ სიმულაციაა. თანხა არ ჩამოგეჭრება და არ დაგიბრუნდება. ბარათი და საბანკო მონაცემები არ გჭირდება. რეალური შეკვეთები და ბალანსები არ იცვლება.';
 const fmtScenario=d=>card(money(d.amountMinor),'<p><strong>'+safe(label(d.state))+'</strong></p><p><small>'+safe('DEMO · '+d.id)+'</small></p>'+
  '<details><summary>ეტაპების ისტორია</summary><ul>'+d.events.map(e=>'<li>'+safe(label(e.kind))+' · '+safe(date(e.at))+'</li>').join('')+'</ul></details>'+
  '<div class="se-business-actions">'+(d.state==='pending'?action('სატესტო გადახდა','pay',d.id):d.state==='paid'?action('სატესტო დაბრუნება','refund',d.id):'')+'</div><p data-demo-form-status role="status"></p>');
 let live=null;
 const valid=c=>!!c&&c===live&&path()==='demo-payment'&&api.state.localUserId===c.actor;
 async function call(body,signal){
  const res=await fetch(endpoint,{credentials:'same-origin',cache:'no-store',signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await res.json().catch(()=>({}));
  if(!res.ok||data.mode!=='demo')throw Error(data.error||'demo_payment_unavailable');
  return data;
 }
 async function load(c){
  if(c.loading)return;
  c.loading=true;
  try{const data=await call(null,c.controller.signal);if(valid(c)){c.data=data;c.error='';}}catch(e){if(valid(c)&&e.name!=='AbortError')c.error=e.message;}
  finally{c.loading=false;if(valid(c))api.render();}
 }
 function show(){
  const title='გადახდის სიმულაცია';
  const page=body=>'<main class="screen has-nav se-business-page">'+api.referenceCompactHeading(title,demoParams().get('from')==='checkout'?'checkout':'profile')+body+'</main>';
  const actor=api.state.localUserId;
  if(!actor)return page(card('წვდომა შეზღუდულია','<p>გასაგრძელებლად შედი ანგარიშში.</p><a class="btn btn-purple" href="#/login">შესვლა</a>'));
  if(live?.actor!==actor){
   stop();
   const c=live={actor,controller:new AbortController(),data:null,busy:false,error:''};
   queueMicrotask(()=>{if(valid(c))void load(c);});
  }
  const c=live;
  return page('<div class="se-business-grid">'+card('DEMO · სატესტო გადახდები','<p>'+notice+'</p>')+
   (c.banner?'<p role="status">'+safe(c.banner)+'</p>':'')+
   (c.error?card('ვერ ჩაიტვირთა','<p role="alert">'+safe(msg(c.error))+'</p>'+action('ხელახლა ცდა','reload')):
    !c.data?'<p role="status">იტვირთება…</p>':card('ახალი სატესტო სცენარი',form())+
    (c.data.scenarios.length?c.data.scenarios.map(fmtScenario).join(''):card('ისტორია','<p>სატესტო ჩანაწერები ჯერ არ გაქვს.</p>')))+'</div>');
 }
 function parseAmount(value){
  const raw=String(value??'').trim().replace(',','.');
  if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(raw))throw Error('demo_payment_invalid');
  const [whole,fraction='']=raw.split('.'), n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  if(n<1||n>10000000)throw Error('demo_payment_invalid');
  return n;
 }
 async function mutate(c,body,target){
  const status=target.closest('.se-business-card')?.querySelector('[data-demo-form-status]');
  if(c.busy){if(status)status.textContent='დაელოდე მიმდინარე მოქმედების დასრულებას.';return;}
  c.busy=true;
  const button=target.matches('form')?target.querySelector('button'):target;
  button.disabled=true;
  if(status)status.textContent='მიმდინარეობს…';
  try{
   const r=await call(body,c.controller.signal);
   if(!valid(c))return;
   if(body.action==='create')c.draft=null;
   c.banner=label(body.action==='create'&&r.state==='pending'?'created':r.state);
   await load(c);
  }catch(e){if(status&&valid(c)&&e.name!=='AbortError')status.textContent=msg(e.message);}
  finally{c.busy=false;button.disabled=false;}
 }
 api.views['demo-payment']=show;
 document.addEventListener('submit',e=>{
  const f=e.target,c=live;
  if(!f.matches?.('[data-demo-payment-form]')||!valid(c))return;
  e.preventDefault();
  try{
   const data=new FormData(f),amountMinor=parseAmount(data.get('amount')),outcome=data.get('outcome');
   const key=amountMinor+':'+outcome,id=c.draft?.key===key?c.draft.id:crypto.randomUUID();
   c.draft={key,id};
   void mutate(c,{action:'create',id,amountMinor,outcome},f);
  }catch(error){f.querySelector('[data-demo-form-status]').textContent=msg(error.message);}
 });
 document.addEventListener('click',e=>{
  const button=e.target.closest?.('[data-demo-action]'),c=live;
  if(!button||!valid(c))return;
  const action=button.dataset.demoAction;
  if(action==='reload'){c.error='';void load(c);api.render();return;}
  void mutate(c,{action,id:button.dataset.demoId},button);
 });
 function stop(){live?.controller.abort();live=null;}
 window.addEventListener('hashchange',()=>{if(path()!=='demo-payment')stop();});
 window.addEventListener('eshop-account-changed',stop);
})();
