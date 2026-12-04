(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const s=api.safe, url='/api/v1/account/purchase-aftercare', stage={
  failed:'ჩაბარება ვერ მოხერხდა',retry_scheduled:'ხელახალი მცდელობა დაგეგმილია',sending:'ველოდებით დაბრუნებას',received:'ნივთი მიღებულია',completed:'საქმე დასრულდა',
  pending:'დამტკიცების მოლოდინში',approved:'დამტკიცებულია',rejected:'უარყოფილია',open:'გახსნილი',reviewing:'განხილვაში',resolved:'პასუხი გაცემულია'
 };
 const date=x=>s(x||'');
 let current=null,queued=false;
 const route=()=>{
  const [path,q]=location.hash.slice(2).split('?'),params=new URLSearchParams(q);
  const who=api.state.localUserId;if(!who||!window.ShopEasyPublicStore)return null;
  if(path==='purchase-chat'&&params.get('id'))return {who,id:params.get('id'),mode:'thread'};
  if(path==='purchase-chats'&&params.get('complaints')==='1'&&api.state.publicFounder===true)return {who,mode:'complaints'};
  return null;
 };
 const signature=x=>x?[x.who,x.mode,x.id].join('|'):'';
 const live=c=>current===c&&signature(route())===c.key;
 async function call(c,mode=c.mode,body=null){
  const q=new URLSearchParams({userId:c.who,mode,filter:c.filter,page:c.page});
  if(c.id)q.set('thread',c.id);
  const response=await fetch(url+'?'+q,{credentials:'same-origin',cache:'no-store',signal:c.abort.signal,
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(!response.ok)throw Object.assign(Error('aftercare_failed'),{status:response.status,code:(await response.json().catch(()=>({}))).error});
  return response.json();
 }
 const form=(kind,slot,step,label,note='',withDate=false)=>'<form data-kind="'+kind+'" data-slot="'+s(slot)+'" data-step="'+step+'">'+
  (withDate?'<label>მიწოდების დაგეგმილი დღე<input name="date" type="date" required></label>':'')+
  (note?'<label>'+s(note)+'<textarea name="note" maxlength="500" required></textarea></label>':'')+
  '<button class="se-chat-button soft" type="submit">'+s(label)+'</button></form>';
 const record=x=>x?'<p><strong>'+s(stage[x.state]||x.state)+'</strong> '+date(x.date)+(x.note?' · '+s(x.note):'')+'</p>':'';
 function thread(c,d){
  const row=(kind,slot)=>d.progress.find(x=>x.kind===kind&&(!slot||x.slot===slot));
  const warranty=row('warranty_terms'),claim=row('warranty_claim'),reorder=c.preview;
  const returnRows=d.returns.map(x=>{
   const r=row('return',x.slot);let actions='';
   if(d.staff&&x.decision==='approved'){
    if(!r)actions=form('return',x.slot,'sending','ინსტრუქციის გაგზავნა','დაბრუნების მისამართი და ინსტრუქცია');
    else if(r.state==='sending')actions=form('return',x.slot,'received','ნივთი მივიღე');
    else if(r.state==='received')actions=form('return',x.slot,'completed','დაბრუნების საქმის დასრულება','შემოწმების შედეგი ან შეთანხმება');
   }
   return '<div class="ea-row"><strong>'+s(x.label)+'</strong> · '+s(stage[x.decision]||x.decision)+record(r)+actions+'</div>';
  }).join('');
  const pay=['paid','preparing','shipped','delivered'].includes(d.stage);
  let warrantyHTML=warranty?'<p>'+s(warranty.note)+'</p><p>'+ (d.agreed?'ეს პირობები შეკვეთის დადასტურებისას დაფიქსირდა.':'ეს პირობები ჯერ არ დაუდასტურებია მყიდველს.')+'</p>':'<p>გამყიდველს საგარანტიო პირობები არ მიუთითებია.</p>';
  if(d.seller&&d.proposal&&!d.agreed&&d.stage==='requested')warrantyHTML+=form('warranty_terms',d.proposal,'offered','პირობების შენახვა','გამყიდველის რეალური პირობა: რა ფარავს, ვადა და დაკავშირების წესი');
  if(warranty&&d.agreed&&d.buyer&&d.stage==='delivered'&&!claim)warrantyHTML+=form('warranty_claim','order','submitted','საგარანტიო მოთხოვნის გაგზავნა','აღწერე პრობლემა და შესაბამისი ნივთი');
  if(claim)warrantyHTML+='<p><strong>საგარანტიო მოთხოვნა მიღებულია.</strong> '+s(claim.note)+'</p>';
  const deliveryRows=[...d.parcels,...(!d.parcels.length||row('delivery','order')?[{id:'order',label:'მთლიანი შეკვეთა',state:d.parcels.length?'historic':'dispatched'}]:[])].map(p=>{
   const delivery=row('delivery',p.id),editable=d.staff&&d.stage==='shipped'&&['dispatched','in_transit'].includes(p.state);
   if(!delivery&&!editable)return '';
   return '<div class="ea-row"><strong>'+s(p.label)+'</strong>'+record(delivery)+(editable?(delivery?.state==='failed'?
    form('delivery',p.id,'retry_scheduled','ხელახალი მცდელობის ჩანიშნვა','კოორდინაციის დეტალები',true):
    form('delivery',p.id,'failed','წარუმატებელი მცდელობის დაფიქსირება','მიზეზი')):'')+'</div>';
  }).join('');
  return (deliveryRows?'<div class="ea-row"><h3>ჩაბარების მცდელობა</h3>'+deliveryRows+'</div>':'')+
   (returnRows?'<div class="ea-row"><h3>დაბრუნების პროგრესი</h3>'+returnRows+'<small>ეს ჩანაწერები ავტომატურად თანხას არ აბრუნებს.</small></div>':'')+
   (d.proposal||pay?'<div class="ea-row"><h3>გარანტია</h3>'+warrantyHTML+'</div>':'')+
   (pay&&d.buyer?'<div class="ea-row"><h3>ხელახალი შეკვეთის გადახედვა</h3><button data-ea-preview class="se-chat-button soft" type="button">ფასისა და მარაგის შედარება</button>'+
    (reorder?'<ul>'+reorder.lines.map(r=>'<li><strong>'+s(r.title)+'</strong> × '+s(r.quantity)+' · '+s((r.options||[]).map(o=>[o.label,o.valueId].filter(Boolean).join(': ')).join(', '))+
     '<br>ძველი ერთეულის ფასი: '+s(r.priorUnitPrice)+' '+s(r.priorCurrency)+' · ახლა: '+(r.currentUnitPrice===null?'მიუწვდომელია':s(r.currentUnitPrice)+' '+s(r.currentCurrency)+' · მარაგი: '+s(r.available))+
     (r.status==='stock_short'?' · არასაკმარისი მარაგია':'')+(r.status==='available'?' · <a href="#/detail?id='+encodeURIComponent(r.productId)+'&options='+encodeURIComponent(JSON.stringify((r.options||[]).map(o=>[o.groupId,o.valueId])))+'">პროდუქტის ნახვა</a>':'')+'</li>').join('')+
      '</ul><small>ფასი და მარაგი შეიძლება შეიცვალოს. ეს მოქმედება შეკვეთას არ ქმნის.</small>':'')+'</div>':'');
 }
 function complaints(c,d){
  return '<p>შიდა რეაგირების თარიღი. ეს არ არის სამართლებრივი ვადა.</p><label>საჩივრების ფილტრი<select data-ea-filter>'+
   Object.entries({all:'ყველა',overdue:'დაგვიანებული',open:stage.open,reviewing:stage.reviewing,resolved:stage.resolved}).map(([value,label])=>'<option value="'+value+'"'+(value===c.filter?' selected':'')+'>'+label+'</option>').join('')+
   '</select></label>'+(d.items.length?d.items.map(r=>'<div class="ea-row"><a href="#/purchase-chat?id='+encodeURIComponent(r.threadId)+'">'+s(r.title||'შეკვეთა')+'</a> · '+s(stage[r.status])+
   (r.overdue?' · <strong>შიდა ვადა გასულია</strong>':'')+(r.status==='resolved'?'':'<form data-complaint="'+s(r.threadId)+'"><label>სტატუსი<select name="status"><option value="open">გახსნილი</option><option value="reviewing"'+(r.status==='reviewing'?' selected':'')+'>განხილვაში</option></select></label>'+
    '<label>შიდა რეაგირება<input name="date" type="date" value="'+date(r.followUpOn)+'"></label><button type="submit" class="se-chat-button soft">შენახვა</button></form>')+'</div>').join(''):'<p>ამ ფილტრში საჩივრები არ არის.</p>')+
    (c.page?'<button data-ea-page="-1" type="button">წინა</button>':'')+(d.hasMore?'<button data-ea-page="1" type="button">შემდეგი</button>':'');
 }
 function render(c){
  if(!live(c)||!c.panel?.isConnected)return;
  c.panel.innerHTML=(c.mode==='complaints'?'<h2>საჩივრების მართვა</h2>':'<h2>შეკვეთის შემდგომი მომსახურება</h2>')+
   '<p role="status">'+s(c.error||(!c.data?'იტვირთება…':''))+'</p>'+
   (c.data?(c.mode==='complaints'?complaints(c,c.data):thread(c,c.data)):'');
 }
 async function refresh(c,body){
  if(c.busy)return;c.busy=true;
  const controls=c.panel?.querySelectorAll('button,textarea,select,input')||[];
  if(body)for(const e of controls)e.disabled=true;
  try{const data=await call(c,c.mode,body);if(live(c)){c.data=data;c.error='';render(c);}}
  catch(error){if(live(c)){
   c.error='ვერ შესრულდა. განაახლე მონაცემები და სცადე ხელახლა.';
   if([401,403,404].includes(error.status)||error.code==='account_changed'){c.data=null;c.preview=null;render(c);}
   else if(body&&c.panel?.isConnected)c.panel.querySelector('[role=status]').textContent=c.error;else render(c);
  }}
  finally{c.busy=false;for(const e of controls)e.disabled=false;}
 }
 function mount(){
  const req=route(),key=signature(req);
  if(current?.key!==key){current?.abort.abort();current?.panel?.remove();current=key?{...req,key,filter:'all',page:0,abort:new AbortController()}:null;}
  if(!current)return;
  const c=current,host=c.mode==='thread'?document.querySelector('[data-chat-id]'):document.querySelector('.se-chat-inbox');
  if(!host||c.panel?.isConnected)return;
  const panel=document.createElement('section');panel.className='esh-aftercare se-chat-record';c.panel=panel;
  if(c.mode==='thread')host.closest('.se-chat-conversation').before(panel);else host.before(panel);
  render(c);void refresh(c);
 }
 const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;mount();});}};
 const root=document.querySelector('#app');if(root)new MutationObserver(schedule).observe(root,{childList:true,subtree:true});
 window.addEventListener('hashchange',schedule);schedule();
 document.addEventListener('submit',e=>{
  const c=current,f=e.target;if(!c||!c.panel?.contains(f)||(!f.dataset.kind&&!f.dataset.complaint))return;
  e.preventDefault();const d=new FormData(f);
  void refresh(c,f.dataset.complaint?{thread:f.dataset.complaint,status:d.get('status'),followUpOn:d.get('date')}:
   {kind:f.dataset.kind,slot:f.dataset.slot,step:f.dataset.step,note:d.get('note')||'',date:d.get('date')});
 });
 document.addEventListener('change',e=>{const c=current;if(c?.panel?.contains(e.target)&&e.target.hasAttribute('data-ea-filter')){c.filter=e.target.value;c.page=0;void refresh(c);}});
 document.addEventListener('click',async e=>{
  const c=current,t=e.target.closest('button');if(!t||!c?.panel?.contains(t))return;
  if(t.dataset.eaPage){c.page=Math.max(0,c.page+Number(t.dataset.eaPage));void refresh(c);}
  if(t.hasAttribute('data-ea-preview')){
   t.disabled=true;
   try{c.preview=await call(c,'reorder');c.error='';}catch{c.error='ფასისა და მარაგის გადამოწმება ვერ მოხერხდა.';}
   if(live(c))render(c);
  }
 });
 window.setInterval(()=>{if(current&&document.visibilityState==='visible'&&!current.panel?.contains(document.activeElement))void refresh(current);},20000);
})();
