(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const s=api.safe, endpoint='/api/v1/account/purchase-pickup';
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
 const path=()=>location.hash.slice(2).split('?')[0];
 const actor=()=>api.state.localUserId;
 const mountHost='#app';
 const format=new Intl.DateTimeFormat('ka-GE',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'});
 const time=x=>{const d=new Date(x);return x&&Number.isFinite(d.getTime())?format.format(d):'';};
 const roomId=()=>new URLSearchParams(location.hash.split('?')[1]||'').get('id');
 const errText={
  invalid_pickup_slot:'შეამოწმე ადგილი და დრო. დაწყება უნდა იყოს მომავალში, დასრულება კი დაწყებიდან მაქსიმუმ 8 საათში.',
  pickup_limit:'შეგიძლია გქონდეს მაქსიმუმ 60 ღია დრო.',
  pickup_overlap:'ამ მისამართზე ეს დრო სხვა გამოქვეყნებულ დროს ფარავს.',
  pickup_slot_in_use:'ამ დროზე უკვე არის მოთხოვნა ან დადასტურებული გატანა.',
  pickup_unavailable:'ეს დრო აღარ არის ხელმისაწვდომი. აირჩიე სხვა დრო.',
  pickup_already_requested:'ამ შეკვეთაზე გატანის მოთხოვნა უკვე არსებობს.',
  pickup_not_pending:'მოთხოვნის მდგომარეობა შეიცვალა. განაახლე მონაცემები.'
 };
 let panel=null;
 const signature=()=>!window.ShopEasyPublicStore||!actor()?'':['seller-store','seller-dashboard'].includes(path())?'seller:'+actor():
  path()==='purchase-chat'&&uuid(roomId())?'chat:'+actor()+':'+roomId():'';
 async function call(ctx,body){
  const q=new URLSearchParams({userId:ctx.actor});if(ctx.id)q.set('thread',ctx.id);
  const r=await fetch(endpoint+'?'+q,{credentials:'same-origin',cache:'no-store',signal:ctx.abort.signal,
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');return d;
 }
 const statusLabel={pending:'ელოდება დადასტურებას',confirmed:'დადასტურებულია',rejected:'უარყოფილია',withdrawn:'გაუქმებულია'};
 const button=(label,action,id='')=>'<button type="button" class="se-pickup-button" data-pickup-action="'+action+'"'+(id?' data-slot="'+s(id)+'"':'')+'>'+label+'</button>';
 const slotText=x=>s(x.location)+' · '+s(x.address)+' · '+s(time(x.startsAt))+' – '+s(time(x.endsAt));
 function view(ctx){
  const title=ctx.owner?'ადგილზე გატანის მართვა':'ადგილზე გატანა';
  if(!ctx.data)return '<h2>'+title+'</h2><p role="status">'+(ctx.error?s(ctx.error):'იტვირთება…')+'</p>'+
   (ctx.error?button('ხელახლა ცდა','refresh'):'');
  const {slots=[],booking,canRequest,canDecide}=ctx.data;
  const value=name=>s(ctx.formValues?.[name]||'');
  if(ctx.owner)return '<p>დრო შეიყვანე შენი მოწყობილობის დროის სარტყელში. თითო დრო ერთ შეკვეთას ეკუთვნის.</p>'+
   '<form data-pickup-form><label>ადგილის სახელი<input name="location" value="'+value('location')+'" maxlength="160" required></label>'+
   '<label>მისამართი<input name="address" value="'+value('address')+'" maxlength="220" required></label>'+
   '<label>დაწყება<input name="startsAt" value="'+value('startsAt')+'" type="datetime-local" required></label><label>დასრულება<input name="endsAt" value="'+value('endsAt')+'" type="datetime-local" required></label>'+
   '<button class="se-pickup-button" type="submit">დროის გამოქვეყნება</button></form>'+
   '<ul>'+slots.map(x=>'<li>'+slotText(x)+(x.inUse?' · დაჯავშნილია':button('დროის მოხსნა','remove',x.id))+'</li>').join('')+'</ul>'+
   '<p role="status" data-pickup-feedback>'+s(ctx.error||ctx.note||'')+'</p>';
  const bookingHtml=booking?'<p><strong>'+s(statusLabel[booking.status]||'')+'</strong> · '+slotText(booking)+'</p>':'';
  const actions=booking?.status==='pending'?
   (canDecide?button('გატანის დადასტურება','confirm',booking.id)+button('უარყოფა','reject',booking.id):'')+
   (canRequest?button('მოთხოვნის გაუქმება','withdraw',booking.id):''):'';
  const options=canRequest&&slots.length?'<form data-pickup-form><label>გატანის დრო<select name="slot" required><option value="">აირჩიე</option>'+
   slots.map(x=>'<option value="'+s(x.id)+'">'+slotText(x)+'</option>').join('')+
   '</select></label><button class="se-pickup-button" type="submit">დროის მოთხოვნა</button></form>':'';
  return '<h2>'+title+'</h2>'+bookingHtml+actions+options+
   (!booking&&!options?'<p>ამ შეკვეთისთვის ხელმისაწვდომი დრო ჯერ არ არის.</p>':'')+
   '<p>გატანის დროის დადასტურება შეკვეთის ფასს და გადახდის პირობებს თავისით არ ცვლის.</p>'+
   '<p role="status" data-pickup-feedback>'+s(ctx.error||ctx.note||'')+'</p>'+button('დროების განახლება','refresh');
 }
 function place(){
  const key=signature();
  if(panel&&panel.key!==key){panel.abort.abort();panel=null;}
  if(!key)return;
  const owner=key.startsWith('seller:'),host=owner?document.querySelector('.se-seller-dash'):document.querySelector('[data-chat-id]');
  if(!host||(!owner&&host.dataset.chatId!==roomId()))return;
  const pickup=owner?host.querySelector('[data-seller-fold="pickup"]'):null;
  if(pickup&&!pickup.open)return;
  const mount=pickup?.querySelector('[data-seller-pickup-slot]')||host;
  if(!panel){panel={key,owner,id:owner?null:roomId(),actor:actor(),abort:new AbortController(),version:0};
   void refresh(panel);}
  if(owner&&panel.forbidden)return;
  let section=document.querySelector('[data-pickup-panel]');
  if(!section){section=document.createElement('section');section.className='se-pickup-panel';section.dataset.pickupPanel='';section.dataset.version='-1';
   if(owner)mount.append(section);else if(document.querySelector('[data-order-logistics]'))document.querySelector('[data-order-logistics]').append(section);else host.before(section);}
  if(section.dataset.version!==String(panel.version)){section.innerHTML=view(panel);section.dataset.version=String(panel.version);}
 }
 async function refresh(ctx,body){
  if(ctx.busy)return;ctx.busy=true;
  const section=document.querySelector('[data-pickup-panel]');
  if(body)for(const el of section?.querySelectorAll('button,input,select')||[])el.disabled=true;
  try{const d=await call(ctx,body);if(ctx!==panel||ctx.key!==signature())return;
   ctx.data=d;ctx.error='';ctx.note=body?'შენახულია.':'';
   if(body?.action==='publish')ctx.formValues={};
   if(body&&ctx.id)window.dispatchEvent(new Event('eshop-purchase-milestone-changed'));
  }catch(e){if(ctx!==panel||ctx.key!==signature())return;
   if(e.message==='forbidden'&&ctx.owner){ctx.forbidden=true;section?.remove();return;}
   ctx.error=errText[e.message]||'ოპერაცია ვერ შესრულდა. სცადე ხელახლა.';
   const feedback=section?.querySelector('[data-pickup-feedback]');
   if(body&&feedback){feedback.textContent=ctx.error;for(const el of section.querySelectorAll('button,input,select'))el.disabled=false;return;}
  }finally{ctx.busy=false;}
  ctx.version++;place();
 }
 let queued=false;
 function queue(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;place();});}
 document.addEventListener('toggle',event=>{if(event.target.matches?.('[data-seller-fold="pickup"]')&&event.target.open)queue();},true);
 document.addEventListener('input',event=>{
  const field=event.target;
  if(panel?.owner&&panel.key===signature()&&field.form?.matches('[data-pickup-form]')&&['location','address','startsAt','endsAt'].includes(field.name)){
   (panel.formValues??={})[field.name]=field.value;
  }
 });
 const root=document.querySelector(mountHost);
 if(root)new MutationObserver(queue).observe(root,{childList:true,subtree:true});
 window.addEventListener('hashchange',queue);window.addEventListener('eshop-account-changed',queue);
 window.setInterval(()=>{if(panel?.id&&document.visibilityState==='visible'&&!document.querySelector('[data-pickup-panel] :focus'))void refresh(panel);},25000);
 queue();
 document.addEventListener('click',event=>{
  const pick=event.target.closest?.('[data-pickup-action]');
  if(pick&&panel&&panel.key===signature()){
   event.preventDefault();
   const action=pick.dataset.pickupAction;
   if(action==='refresh')void refresh(panel);else void refresh(panel,{action,slot:pick.dataset.slot});
   return;
  }
  const pdf=event.target.closest?.('[data-purchase-pdf],[data-local-order-pdf]');
  if(pdf&&actor()&&path()==='orders')void download(pdf);
 });
 document.addEventListener('submit',event=>{
  if(!event.target.matches?.('[data-pickup-form]')||!panel||panel.key!==signature())return;
  event.preventDefault();const values=Object.fromEntries(new FormData(event.target));
  if(!panel.owner){void refresh(panel,{action:'request',slot:values.slot});return;}
  const start=new Date(values.startsAt),end=new Date(values.endsAt);
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||start<=new Date()){
   const status=event.target.closest('[data-pickup-panel]')?.querySelector('[data-pickup-feedback]');
   if(status)status.textContent=errText.invalid_pickup_slot;
   return;
  }
  void refresh(panel,{action:'publish',location:values.location,address:values.address,startsAt:start.toISOString(),endsAt:end.toISOString()});
 });
 const encode=x=>new TextEncoder().encode(x);
 // A small local image-backed PDF encoder keeps Georgian glyphs intact without a remote renderer or font download.
 function asPdf(images){
  const chunks=[encode('%PDF-1.4\n')], offsets=[0];let cursor=chunks[0].length;
  function put(b){const bytes=typeof b==='string'?encode(b):b;chunks.push(bytes);cursor+=bytes.length;}
  function object(id,...content){offsets[id]=cursor;put(id+' 0 obj\n');for(const part of content)put(part);put('\nendobj\n');}
  const children=images.map((_,n)=>(3+n*3)+' 0 R').join(' ');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Count '+images.length+' /Kids [ '+children+' ] >>');
  images.forEach((image,i)=>{
   const page=3+i*3,stream=page+2,img=page+1;
   object(page,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 '+img+
    ' 0 R >> >> /Contents '+stream+' 0 R >>');
   object(img,'<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+
     image.length+' >>\nstream\n',image,'\nendstream');
   const commands='q\n595 0 0 842 0 0 cm\n/Im0 Do\nQ\n';
   object(stream,'<< /Length '+commands.length+' >>\nstream\n'+commands+'endstream');
  });
  const xref=cursor;
  put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(const position of offsets.slice(1))put(String(position).padStart(10,'0')+' 00000 n \n');
  put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'});
 }
 const money=(v,c)=>Number.isFinite(Number(v))&&v!=null?Number(v).toFixed(2)+' '+(['GEL','GBP','USD','EUR'].includes(c)?c:''):'';
 const field=(title,value)=>typeof value==='string'&&value.trim()?title+': '+value.trim().slice(0,800):'';
 function lineText(x,c){
  const selections=Array.isArray(x.selected)?x.selected.map(y=>y.label+': '+y.valueId).join(' · '):'';
  return [x.title||x.name||x.productId||x.id||'ნივთი','× '+(x.quantity??x.n??1),money(x.unitPrice??x.price,x.currency||c),selections].filter(Boolean).join(' · ');
 }
 function pdfLines(t,pickup,regular=false){
  const product=t.product||{}, proposal=t.proposal;
  const agreed=proposal?.sellerConfirmedAt&&proposal?.buyerConfirmedAt?proposal:null;
  const terms=agreed?.terms||t.agreement;
  const quote=agreed?.quote||t.quote, c=quote?.currency||product.currency||t.currency;
  const items=Array.isArray(agreed?.items)?agreed.items:Array.isArray(t.items)?t.items:Array.isArray(t.lines)?t.lines:[product];
  return [
   field('შეკვეთის ნომერი',t.id),field('შექმნის თარიღი',regular?t.date:time(t.createdAt)),
   field('სტატუსი',({shipped:'გაგზავნილია',delivered:'ჩაბარებულია',paid:'გადახდილია',preparing:'მზადდება',processing:'მუშავდება',prepared:'მზადაა',cancelled:'გაუქმებულია'}[t.milestone||t.status])),
   '', 'ნივთები', ...items.slice(0,100).map(x=>lineText(x,c)), '',
   field('ნივთების ფასი',money(quote?.subtotal,c)),field('მიწოდება',money(quote?.shippingFee,c)),
   quote?.couponCode&&Number(quote.couponDiscount)>0?field('ფასდაკლება ('+quote.couponCode+')','−'+money(quote.couponDiscount,c)):'',
   Number(quote?.storeCreditDiscount)>0?field('მაღაზიის კრედიტი','−'+money(quote.storeCreditDiscount,c)):'',
   field('ჯამი',money(quote?.total??(regular?t.price:null),c)),quote||regular?'':'საბოლოო თანხა არ არის მითითებული.',
   field('მიწოდების ქალაქი',terms?.city),field('მიწოდების მეთოდი',terms?.method),field('პირობები',terms?.conditions),
   field('გადახდის პირობა',terms?.paymentTerms),field('სავარაუდო ვადა',[terms?.etaEarliest,terms?.etaLatest].filter(x=>x!=null).join(' – ')),
   field('გადამზიდავი',t.shipment?.carrier),field('გზავნილის ნომერი',t.shipment?.tracking),
   pickup?.status==='confirmed'?field('ადგილზე გატანა',[pickup.location,pickup.address,time(pickup.startsAt),time(pickup.endsAt)].filter(Boolean).join(' · ')):'',
   '', 'ეს არის შეკვეთის შეჯამება და არა ინვოისი.'
  ];
 }
 async function toPages(lines){
  await document.fonts?.ready;
  const canvas=document.createElement('canvas');canvas.width=1190;canvas.height=1684;
  const ctx=canvas.getContext('2d',{alpha:false}), images=[];
  let y=0;
  function start(){
   ctx.fillStyle='#fff';ctx.fillRect(0,0,1190,1684);
   ctx.fillStyle='#24144e';ctx.font='bold 54px system-ui, sans-serif';ctx.fillText('EasyShop',82,110);
   ctx.font='bold 39px system-ui, sans-serif';ctx.fillText('შეკვეთის შეჯამება',82,172);y=250;
   ctx.fillStyle='#201837';ctx.font='34px system-ui, sans-serif';
  }
  async function save(){
   ctx.font='24px system-ui, sans-serif';ctx.fillText('EasyShop · '+(images.length+1),82,1620);
   const img=await new Promise(r=>canvas.toBlob(r,'image/jpeg',0.9));if(!img)throw Error('pdf_failed');
   images.push(new Uint8Array(await img.arrayBuffer()));
  }
  start();
  for(const raw of lines){
   if(!raw){y+=12;continue;}
   let row='';
   for(const letter of String(raw)){
    if(ctx.measureText(row+letter).width>1015){
     if(y>1540){await save();start();}
     ctx.fillText(row.trimEnd(),82,y);y+=50;row='';
    }
    row+=letter;
   }
   if(y>1540){await save();start();}
   if(row.trim()){ctx.fillText(row.trim(),82,y);y+=50;}
  }
  await save();return images;
 }
 async function download(button){
  if(button.disabled)return;
  const who=actor(),id=button.dataset.purchasePdf||button.dataset.localOrderPdf;
  const original=button.textContent;button.disabled=true;button.textContent='PDF მზადდება…';
  let ok=false;
  try{
   let lines;
   if(button.dataset.purchasePdf&&uuid(id)){
    const r=await fetch('/api/v1/account/purchase-chats?id='+encodeURIComponent(id),{credentials:'same-origin',cache:'no-store'});
    const {thread}=await r.json();
    if(!r.ok||thread?.id!==id||!thread.participants?.some(x=>x.mine&&x.roles?.includes('buyer'))||
     !['shipped','delivered'].includes(thread.milestone))throw Error('pdf_failed');
    const pickup=await call({actor:who,id,abort:new AbortController()}).catch(()=>null);
    lines=pdfLines(thread,pickup?.booking);
   }else{
    const order=api.state.orders.find(x=>x.id===id);if(!order)throw Error('pdf_failed');
    lines=pdfLines(order,null,true);
   }
   const blob=asPdf(await toPages(lines));
   if(actor()!==who||path()!=='orders')return;
   const link=document.createElement('a'),url=URL.createObjectURL(blob);
   link.href=url;link.download='EasyShop-order-'+String(id).replace(/[^a-z0-9_-]/gi,'').slice(0,70)+'.pdf';
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
   ok=true;
  }catch{/* show retry beside initial control */}
  finally{button.disabled=false;button.textContent=ok?original:'PDF: სცადე ხელახლა';}
 }
})();
