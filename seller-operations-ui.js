(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api||!window.ShopEasyPublicStore)return;
 const page='shop-operations', root='/api/v1/seller/operations';
 const escape=x=>String(x??'').replace(/[<>&"']/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[k]));
 const a=escape, dayNames=['ორშაბათი','სამშაბათი','ოთხშაბათი','ხუთშაბათი','პარასკევი','შაბათი','კვირა'];
 const stripeWorkspace=()=>window.ShopEasyStripeOrdersOnly===true||window.ShopEasyStripeSandbox===true;
 const tabNames={orders:'შეკვეთები',stock:'მარაგი',restock:'შესავსები მარაგი',moves:'ისტორია',replies:'პასუხები',hours:'სამუშაო საათები',staff:'გუნდი'};
 const statuses={paid:'გადახდილი',preparing:'მზადდება',shipped:'გაგზავნილია',delivered:'ჩაბარებულია',active:'გამოქვეყნებული',draft:'მონახაზი',archived:'არქივი'};
 const errors={seller_barcode_taken:'ეს შტრიხკოდი უკვე გამოიყენება ამ მაღაზიაში.',stock_reserved:'რაოდენობა დაჯავშნილ მარაგზე ნაკლებია.',seller_matrix_changed:'მარაგი შეიცვალა. განაახლე მონაცემები და თავიდან სცადე.',seller_quality_failed:'აღდგენა ვერ მოხერხდა: პროდუქტი აღარ აკმაყოფილებს გამოქვეყნების მოთხოვნებს.',invalid_seller_hours:'შეამოწმე დროის სარტყელი და თითო დღის საათები.',seller_staff_unavailable:'ანგარიში ვერ დაემატა. შეამოწმე მისი ID და წვდომა.',seller_staff_limit:'გუნდის ლიმიტი ამოიწურა.',seller_reply_limit:'შაბლონების ლიმიტი ამოიწურა.',seller_listing_state:'ამ სტატუსით მოქმედება არ შეიძლება.'};
 const msg=e=>errors[e.message]||'ოპერაცია ვერ შესრულდა. სცადე ხელახლა.';
 const btn=(label,action,id='')=>'<button type="button" class="se-sops-button" data-sops="'+action+'"'+(id?' data-sops-id="'+a(id)+'"':'')+'>'+a(label)+'</button>';
 const route=(label,target)=>'<button type="button" class="se-sops-button" data-act="route:'+target+'">'+a(label)+'</button>';
 const block=(title,body)=>'<section class="se-sops-card"><h2>'+a(title)+'</h2>'+body+'</section>';
 const number=(name,label,value,min=0)=>'<label>'+a(label)+'<input name="'+a(name)+'" type="number" min="'+min+'" max="1000000" step="1" value="'+a(value)+'" required></label>';
 const input=(name,label,v,max,opts='required')=>'<label>'+a(label)+'<input name="'+a(name)+'" maxlength="'+max+'" value="'+a(v)+'" '+opts+'></label>';
 const form=(kind,body,label='შენახვა')=>'<form data-sops-form="'+kind+'">'+body+'<button type="submit" class="se-sops-button se-sops-primary">'+a(label)+'</button></form>';
 const displayOptions=opts=>opts.map(v=>[v.label,v.value].filter(Boolean).join(': ')).join(' · ');
 const time=x=>{try{return new Intl.DateTimeFormat('ka',{dateStyle:'short',timeStyle:'short'}).format(new Date(x));}catch{return '—';}};
 let context, camera=null;
 const publicHours=new Map(), replyLists=new Map();
 function stopCamera(){
  const old=camera;camera=null;if(!old)return;
  clearTimeout(old.timer);old.stream?.getTracks().forEach(x=>x.stop());
  if(old.video){old.video.srcObject=null;old.video.hidden=true;}
 }
 async function request(url,user,body){
  const res=await fetch(url+(body?'':url.includes('?')?'&userId='+encodeURIComponent(user):'?userId='+encodeURIComponent(user)),{
   credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,userId:user})}:{})
  });
  const result=await res.json();if(!res.ok)throw Error(result?.error||'failed');
  if(url.startsWith('/api/v1/seller/')&&user!==api.state.localUserId)throw Error('account_changed');
  return result;
 }
 function current(){
  const actor=api.state.localUserId;
  if(context?.actor!==actor){stopCamera();context={actor,data:null,pending:false,error:'',note:'',tab:'orders',query:'',product:'',reply:'',order:''};}
  if(api.state.page===page&&context.route!==location.hash){
   context.route=location.hash;
   const tab=new URLSearchParams(location.hash.split('?')[1]||'').get('tab');
   context.tab=Object.hasOwn(tabNames,tab)?tab:(stripeWorkspace()?'stock':'orders');
  }
  return context;
 }
 function redraw(c){if(c===context&&api.state.page===page&&c.actor===api.state.localUserId)api.render();}
 async function load(c,body){
  if(c.pending||!c.actor||c.actor!==api.state.localUserId)return false;
  c.pending=true;c.error='';c.note='';
  setNotice('იტვირთება…');
  try{
   c.data=await request(root,c.actor,body);if(body)c.note='შენახულია.';
   if(body?.action?.includes('reply'))replyLists.delete(c.actor);
   c.pending=false;return true;
  }catch(e){c.error=msg(e);c.pending=false;return false;}
 }
 const setNotice=x=>{const el=document.querySelector('[data-sops-status]');if(el)el.textContent=x;};
 function orders(c){
  const {stores,orders}=c.data.manifest;
  if(!stores.length)return block('შეკვეთები','<p>ამ ანგარიშისთვის შეკვეთების მართვის წვდომა არ მოიძებნა.</p>');
  return block('შეფუთვის ფურცელი','<p>ნაჩვენებია ბოლო 100 შეკვეთა, რომლებიც გადახდილია ან შემდგომ ეტაპზეა. ფურცელი არ შეიცავს მყიდველის საკონტაქტო მონაცემებს.</p>'+
   (orders.map(o=>'<article class="se-sops-row"><div><strong>'+a(o.storeName)+'</strong><br><span>'+a(statuses[o.status])+' · '+a(time(o.updatedAt))+'</span><br><small>'+a(o.id)+'</small></div>'+'<div>'+btn('შეფუთვის ფურცელი','print',o.id)+
    (['paid','preparing'].includes(o.status)?btn(o.packed?'შეფუთვის ნიშნულის მოხსნა':'შეფუთულად მონიშვნა',o.packed?'unmark-packed':'mark-packed',o.id):'')+'</div></article>').join('')||'<p>შეკვეთები ჯერ არ არის.</p>'));
 }
 function stockSection(c){
  const {products}=c.data.workspace, query=c.query.trim().toLocaleLowerCase();
  const matches=products.filter(p=>!query||[p.title,p.id,p.sku,p.barcode].some(v=>String(v||'').toLocaleLowerCase().includes(query)));
  const selected=products.find(p=>p.id===c.product);
  return block('პროდუქტის მოძებნა',form('search',input('code','შტრიხკოდი, SKU ან დასახელება',c.query,160,''),'ძებნა')+
   btn('კამერით სკანირება','scan')+btn('კამერის გამორთვა','stop-camera')+'<video class="se-sops-video" data-sops-camera playsinline muted hidden></video>'+
   '<p>თუ ტელეფონის ბრაუზერი სკანირებას არ უჭერს მხარს, ჩაწერე კოდი ხელით.</p>'+
   (matches.map(p=>'<article class="se-sops-row"><div><strong>'+a(p.title||p.id)+'</strong><br><small>'+a(p.sku)+' · '+a(statuses[p.status])+'</small><br><span>ხელმისაწვდომია '+(p.on_hand-p.reserved)+' · დაჯავშნილია '+p.reserved+'</span>'+((p.status==='active'&&p.on_hand-p.reserved<=p.threshold)?'<br><strong class="se-sops-low">მცირე მარაგი</strong>':'')+'</div>'+btn('მართვა','product',p.id)+'</article>').join('')||'<p>პროდუქტი ვერ მოიძებნა.</p>'))+
   (selected?productEditor(selected):'');
 }
 function productEditor(p){
  let body='<p><strong>'+a(p.title||p.id)+'</strong> · '+a(p.sku)+' · '+a(statuses[p.status])+'</p>';
  if(p.status==='archived')return block('არქივიდან აღდგენა',body+'<p>იგივე ID და კოდი შენარჩუნდება. საიტი გამოქვეყნებამდე გადაამოწმებს კატეგორიას, ბრენდს, სურათებსა და ვარიანტებს.</p>'+btn('აღდგენა და გამოქვეყნება','restore',p.id));
  const stockDate=x=>{
   const at=typeof x.lastVerifiedAt==='string'?Date.parse(x.lastVerifiedAt):NaN;
   if(!Number.isFinite(at)||at>Date.now())return x.verified?'დადასტურებულია · თარიღი არ არის აღრიცხული':'დასტური არ არის აღრიცხული';
   const days=Math.floor((Date.now()-at)/86400000);
   const age=days===0?'დღეს':new Intl.NumberFormat('ka-GE').format(days)+' დღის წინ';
   return 'ბოლო გადამოწმება: '+time(x.lastVerifiedAt)+' ('+age+')'+
    (!x.verified?' · მარაგი ხელახლა გადასამოწმებელია':days>=30?' · გასაახლებელია (30 დღე ან მეტი)':'');
  };
  body+='<p>სულ: <strong>'+a(p.on_hand)+'</strong> · დაჯავშნილია: '+a(p.reserved)+' · თავისუფალია: '+a(p.available??(p.on_hand-p.reserved))+'</p>'+
   '<p>'+a(stockDate(p))+'</p>';
  body+=form('stock_settings',number('threshold','დაბალი მარაგის ზღვარი',p.threshold)+input('barcode','შტრიხკოდი',p.barcode,80,'pattern="[A-Za-z0-9._\\-]{3,80}"'))+form('queue',number('target','შევსების შემდეგ სასურველი რაოდენობა',p.target||Math.min(1000000,Math.max(p.threshold+1,p.on_hand-p.reserved+1)),1),'შესავსებ რიგში დამატება');
  if(p.variants.length){
   const axis=k=>/size|ზომა/i.test(k)?0:/colou?r|ფერი/i.test(k)?1:2;
   const cols=[...new Set(p.variants.flatMap(v=>Object.keys(v.options||{})))].sort((a,b)=>axis(a)-axis(b)||a.localeCompare(b));
   body+='<h3>ზომისა და ფერის მატრიცა</h3><p>შეცვალე არსებული კომბინაციის რაოდენობა. ვარიანტის ID, ფასი და დაჯავშნილი რაოდენობა უცვლელი რჩება. საერთო მარაგი ცალკე იმართება პროდუქტის რედაქტორიდან.</p>'+
   form('matrix','<div class="se-sops-matrix"><table><thead><tr>'+cols.map(k=>'<th scope="col">'+a(axis(k)===0?'ზომა':axis(k)===1?'ფერი':k)+'</th>').join('')+
    '<th scope="col">დაჯავშნილია</th><th scope="col">თავისუფალია</th><th scope="col">სრული მარაგი</th><th scope="col">დადასტურება</th></tr></thead><tbody>'+p.variants.map(v=>'<tr>'+cols.map(k=>'<td>'+a(v.options?.[k]||'—')+'</td>').join('')+'<td>'+v.reserved+'</td><td>'+a(v.available??(v.stock-v.reserved))+'</td><td><input data-sops-variant value="'+v.stock+'" type="number" min="'+v.reserved+'" max="1000000" step="1" required name="v'+a(v.id)+'" aria-label="'+a('მარაგი: '+cols.map(k=>v.options?.[k]).filter(Boolean).join(', '))+'"></td><td>'+a(stockDate(v))+'</td></tr>').join('')+'</tbody></table></div>','შეცვლილი რაოდენობების შენახვა');
  }
  return block('არჩეული პროდუქტი',body);
 }
 function restock(c){
  return block('შესავსები მარაგი','<p>რიგში ხელით დამატებული პროდუქტები და მიმდინარე ხელმისაწვდომი რაოდენობა.</p>'+
   (c.data.workspace.products.filter(p=>p.target).map(p=>'<article class="se-sops-row"><div><strong>'+a(p.title||p.id)+'</strong><br><span>'+a(statuses[p.status])+' · ხელმისაწვდომია '+(p.on_hand-p.reserved)+' / მიზანი '+p.target+'</span></div>'+btn('რიგიდან ამოღება','unqueue',p.id)+'</article>').join('')||'<p>რიგი ცარიელია. პროდუქტი მარაგის გვერდიდან დაამატე.</p>'));
 }
 function movements(c){const names=new Map(c.data.workspace.products.map(p=>[p.id,p.title]));
  return block('მარაგის მოძრაობის ისტორია','<p>ბოლო 100 ცვლილება ფუნქციის ჩართვის შემდეგ. ჩაწერილია როგორც საერთო მარაგის, ისე ვარიანტის ცვლილებები.</p>'+
   (c.data.workspace.movements.map(m=>'<article class="se-sops-row"><div><strong>'+a(names.get(m.product_id)||m.product_id)+'</strong><br><small>'+a(time(m.created_at))+(m.variant_id?' · ვარიანტი №'+a(m.variant_id):'')+'</small><br><span>რაოდენობა: '+a(m.from_stock??'—')+' → '+a(m.to_stock??'—')+' · დაჯავშნილი: '+a(m.from_reserved??'—')+' → '+a(m.to_reserved??'—')+'</span></div></article>').join('')||'<p>ცვლილებები ჯერ არ არის.</p>'));
 }
 function replies(c){
  const all=c.data.workspace.templates, edit=all.find(x=>x.id===c.reply);
  return block('პირადი პასუხების შაბლონები',form('reply',input('label','შაბლონის სახელი',edit?.label,80)+
   '<label>შეტყობინება<textarea name="text" rows="3" maxlength="1500" required>'+a(edit?.body)+'</textarea></label>',edit?'ცვლილებების შენახვა':'შაბლონის დამატება')+
   (edit?btn('ახალი შაბლონი','clear-reply'):'')+'<p>შაბლონი ჩატში მხოლოდ ტექსტს ჩასვამს. გაგზავნა ცალკე უნდა დაადასტურო.</p>'+
   all.map(t=>'<article class="se-sops-row"><div><strong>'+a(t.label)+'</strong></div><div>'+btn('რედაქტირება','edit-reply',t.id)+btn('წაშლა','remove-reply',t.id)+'</div></article>').join(''));
 }
 function hoursEditor(c){
  const h=c.data.workspace.hours;
  return block('საჯარო სამუშაო საათები',form('hours',input('zone','დროის სარტყელი (მაგალითად Asia/Tbilisi)',h?.zone||'Asia/Tbilisi',100)+
   '<p>დახურულ დღეზე ორივე ველი დატოვე ცარიელი. საათები ერთ დღეს უნდა ეკუთვნოდეს.</p>'+
   dayNames.map((x,i)=>'<fieldset><legend>'+a(x)+'</legend><label>გახსნა<input name="o'+i+'" type="time" value="'+a(h?.days?.[i]?.[0])+'"></label><label>დახურვა<input name="c'+i+'" type="time" value="'+a(h?.days?.[i]?.[1])+'"></label></fieldset>').join(''))+(h?btn('საათების მოხსნა','remove-hours'):''));
 }
 function staff(c){
  return block('შეკვეთების გუნდი','<p>თანამშრომელს შეუძლია ამ მაღაზიის შეფუთვის ფურცლების ნახვა, ბეჭდვა და მომზადებულის შეფუთულად მონიშვნა. ფასი, ჩატი, შეკვეთის სტატუსი და უფლებები მისთვის მიუწვდომელია.</p>'+
   form('staff',input('id','თანამშრომლის ანგარიშის ID','',36),'წვდომის დამატება')+
   c.data.workspace.staff.map(t=>'<article class="se-sops-row"><small>'+a(t.id)+'</small>'+btn('წვდომის მოხსნა','remove-staff',t.id)+'</article>').join(''));
 }
 api.views[page]=()=>{
  const c=current();
  if(!window.ShopEasyAccountLoading&&c.actor&&!c.data&&!c.pending&&!c.error)queueMicrotask(async()=>{if(api.state.page!==page||c!==context||c.pending||c.data)return;await load(c);redraw(c);});
  const signed=!!c.actor, workspace=c.data?.workspace;
  const currentTab=workspace?c.tab:'orders';
  const tabs=workspace?Object.entries(tabNames):[['orders',tabNames.orders]];
  if(stripeWorkspace())tabs[0]=['orders','ძველი შეფუთვის ფურცლები'];
  const sections={orders,stock:stockSection,restock,moves:movements,replies,hours:hoursEditor,staff};
  return '<main class="screen se-account-page has-nav se-sops"><header class="se-account-toolbar">'+route('პროფილი','profile')+(workspace?route('გამყიდველის პანელი','seller-dashboard'):'')+'</header><h1>მაღაზიის ოპერაციები</h1>'+
   (signed?'<details><summary>ჩემი ანგარიშის ID</summary><p class="se-sops-account-id">'+a(c.actor)+'</p><p>წვდომისთვის ეს ID მხოლოდ იმ მაღაზიის მფლობელს გაუზიარე, ვისთანაც მუშაობ.</p></details>':'')+
   '<p role="status" data-sops-status>'+a(c.error||c.note||(!c.data&&signed?'იტვირთება…':''))+'</p>'+
   (window.ShopEasyAccountLoading?'<p>ანგარიში მოწმდება…</p>':!signed?route('შესვლა','login'):
    btn('განახლება','reload')+(c.data?'<nav class="se-sops-tabs" aria-label="ოპერაციები">'+tabs.map(([k,label])=>btn(label,'tab',k)).join('')+'</nav>'+
     (stripeWorkspace()&&currentTab==='orders'?'<p>აქ მხოლოდ ძველი პროცესის შეფუთვის ფურცლებია. ახალი Stripe შეკვეთები მართე მაღაზიის სამუშაო სივრცეში.</p>'+route('ახალი შეკვეთები','seller-dashboard?section=orders'):'')+
     sections[currentTab](c):''))+'</main>';
 };
 async function scan(c){
  stopCamera();
  const D=window.BarcodeDetector, media=navigator.mediaDevices;
  if(!D||!media?.getUserMedia){setNotice('კამერით სკანირება აქ არ მუშაობს. გამოიყენე ძებნის ველი.');return;}
  const rec={video:document.querySelector('[data-sops-camera]')};if(!rec.video)return;camera=rec;
  try{
   const supported=typeof D.getSupportedFormats==='function'?await D.getSupportedFormats():['ean_13','ean_8','upc_a','upc_e','code_128','code_39','qr_code'];
   const formats=['ean_13','ean_8','upc_a','upc_e','code_128','code_39','qr_code'].filter(f=>supported.includes(f));if(!formats.length)throw Error();
   const detector=new D({formats}), stream=await media.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
   if(camera!==rec){stream.getTracks().forEach(x=>x.stop());return;}
   rec.stream=stream;rec.video.srcObject=stream;rec.video.hidden=false;await rec.video.play();
   const until=Date.now()+45_000;
   const tick=async()=>{
    if(camera!==rec)return;
    if(document.hidden||api.state.localUserId!==c.actor||api.state.page!==page||!rec.video.isConnected||Date.now()>until){stopCamera();return;}
    try{
     const found=(await detector.detect(rec.video)).find(x=>/^[A-Za-z0-9._-]{3,80}$/.test(x.rawValue));
     if(camera!==rec)return;
     if(found){stopCamera();c.query=found.rawValue;const exact=c.data.workspace.products.find(p=>p.barcode===c.query||p.sku===c.query);if(exact)c.product=exact.id;redraw(c);return;}
    }catch{stopCamera();setNotice('სკანირება შეწყდა. ჩაწერე კოდი ხელით.');return;}
    rec.timer=setTimeout(tick,200);
   };void tick();
  }catch{if(camera===rec){stopCamera();setNotice('კამერა ვერ ჩაირთო. ჩაწერე კოდი ხელით.');}}
 }
 function showSlip(o){
  document.querySelector('#seSellerSlip')?.remove();
  const dialog=document.createElement('dialog');dialog.id='seSellerSlip';dialog.className='se-sops-slip';
  dialog.innerHTML='<header><h2>შეფუთვის ფურცელი</h2><p>'+a(o.storeName)+' · '+a(statuses[o.status])+'</p><p class="se-sops-account-id">№ '+a(o.id)+'</p></header>'+
   '<table><thead><tr><th>პროდუქტი / ვარიანტი</th><th>კოდი</th><th>რაოდენობა</th></tr></thead><tbody>'+
   (o.items||[]).map(i=>'<tr><td>'+a(i.title)+'<br><small>'+a(displayOptions(i.options||[]))+'</small></td><td>'+a(i.sku)+'</td><td>'+a(i.quantity)+'</td></tr>').join('')+
   '</tbody></table><footer>'+btn('დაბეჭდვა','print-now')+btn('დახურვა','close-print')+'</footer>';
  document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 }
 function closeSlip(){document.querySelector('#seSellerSlip')?.close();}
 document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-sops]');if(!button)return;
  const {sops:action,sopsId:id}=button.dataset,c=current();
  if(api.state.page!==page||!c.actor||c.pending)return;
  if(action==='close-print')return closeSlip();
  if(action==='print-now')return window.print();
  if(action==='scan')return await scan(c);
  if(action==='stop-camera')return stopCamera();
  stopCamera();
  if(action==='tab'&&Object.hasOwn(tabNames,id)){c.tab=id;return redraw(c);}
  if(action==='product'){c.product=id;redraw(c);setTimeout(()=>document.querySelector('[data-sops-form="stock_settings"],[data-sops="restore"]')?.scrollIntoView({block:'center'}),80);return;}
  if(action==='edit-reply'){c.reply=id;return redraw(c);}
  if(action==='clear-reply'){c.reply='';return redraw(c);}
  if(action==='reload'){await load(c);return redraw(c);}
  if(action==='mark-packed'||action==='unmark-packed'){await load(c,{action:'mark_packed',id,packed:action==='mark-packed'});return redraw(c);}
  if(action==='print'){
   if(!await load(c)||api.state.page!==page||c.actor!==api.state.localUserId){redraw(c);return;}
   const order=c.data?.manifest?.orders.find(x=>x.id===id);redraw(c);
   if(order)showSlip(order);else setNotice('შეკვეთაზე წვდომა აღარ არის.');
   return;
  }
  const actionName={'unqueue':'unqueue','restore':'restore','remove-reply':'remove_reply','remove-hours':'remove_hours','remove-staff':'remove_staff'}[action];
  if(actionName&&window.confirm(action==='restore'?'აღვადგინოთ და გამოვაქვეყნოთ ეს პროდუქტი?':'დავადასტუროთ ცვლილება?')){
   if(await load(c,{action:actionName,id})){if(action==='remove-reply'&&c.reply===id)c.reply='';if(action==='remove-hours')publicHours.clear();}
   redraw(c);
  }
 });
 document.addEventListener('submit',async e=>{
  const el=e.target,kind=el.dataset?.sopsForm;if(!kind)return;
  e.preventDefault();const c=current();
  if(api.state.page!==page||!c.actor||c.pending||!c.data?.workspace)return;
  const f=new FormData(el),value=key=>String(f.get(key)||'').trim();
  stopCamera();
  if(kind==='search'){c.query=value('code');const hit=c.data.workspace.products.find(p=>p.barcode===c.query||p.sku===c.query);if(hit)c.product=hit.id;return redraw(c);}
  let body;
  if(kind==='stock_settings')body={action:'set_stock_settings',id:c.product,threshold:Number(value('threshold')),barcode:value('barcode')||null};
  if(kind==='queue')body={action:'queue',id:c.product,target:Number(value('target'))};
  if(kind==='matrix'){
   const p=c.data.workspace.products.find(p=>p.id===c.product);if(!p)return;
   const rows=p.variants.map(v=>({id:v.id,stock:Number(value('v'+v.id)),beforeStock:v.stock,beforeReserved:v.reserved})).filter(v=>v.stock!==v.beforeStock);
   if(!rows.length)return setNotice('შეცვლილი რაოდენობა არ არის.');
   body={action:'variant_matrix',id:p.id,rows};
  }
  if(kind==='reply')body={action:'save_reply',id:c.reply||undefined,label:value('label'),text:value('text')};
  if(kind==='hours')body={action:'set_hours',zone:value('zone'),days:dayNames.map((_,i)=>value('o'+i)||value('c'+i)?[value('o'+i),value('c'+i)]:null)};
  if(kind==='staff')body={action:'add_staff',id:value('id')};
  if(!body)return;
  const ok=await load(c,body);
  if(ok){if(kind==='reply')c.reply='';if(kind==='hours')publicHours.clear();redraw(c);}
  else setNotice(c.error);
 });
 let observed=false, lastUser;
 async function hydrateAux(){
  observed=false;
  const user=api.state.localUserId;if(lastUser!==user){replyLists.clear();lastUser=user;closeSlip();stopCamera();}
  const profile=!window.ShopEasyStripeOrdersOnly&&!window.ShopEasyRouteFeatures&&api.state.page==='profile'&&user?document.querySelector('.phone > .screen'):null;
  if(profile&&!profile.querySelector('[data-sops-profile]')){
   const el=document.createElement('div');el.dataset.sopsProfile='';el.className='se-sops-entry';el.innerHTML=route('მაღაზიის ოპერაციები','shop-operations');profile.append(el);
  }
  for(const node of document.querySelectorAll('[data-sops-hours]:not([data-sops-loaded])')){
   node.dataset.sopsLoaded='';const store=node.dataset.sopsHours, at=Date.now();
   if(publicHours.size>50)publicHours.clear();
   const cached=publicHours.get(store);
   const requestHours=cached&&at-cached.at<30_000?cached.result:fetch('/api/v1/storefront/seller-hours?storeId='+encodeURIComponent(store),{cache:'no-store'}).then(async r=>r.ok?(await r.json()).hours:null).catch(()=>null);
   publicHours.set(store,{at,result:requestHours});
   const h=await requestHours;if(!h||!node.isConnected)continue;
   node.innerHTML=block('სამუშაო საათები','<p>'+a(h.zone)+'</p><dl>'+dayNames.map((d,i)=>'<dt>'+a(d)+'</dt><dd>'+a(h.days[i]?.join(' – ')||'დაკეტილია')+'</dd>').join('')+'</dl>');
  }
  for(const node of document.querySelectorAll('[data-shop-seller-replies]:not([data-sops-loaded])')){
   node.dataset.sopsLoaded='';if(!user)continue;
   const cached=replyLists.get(user),now=Date.now(),result=cached&&now-cached.at<30_000?cached.result:request('/api/v1/seller/reply-templates',user).then(r=>r.templates).catch(()=>[]);
   replyLists.set(user,{at:now,result});const replies=await result;
   if(!replies.length||!node.isConnected||user!==api.state.localUserId)continue;
   node.innerHTML='<label>შენახული პასუხი<select data-sops-chat-reply><option value="">აირჩიე შაბლონი</option>'+replies.map(x=>'<option value="'+a(x.id)+'">'+a(x.label)+'</option>').join('')+'</select></label>';
   node.querySelector('select').addEventListener('change',ev=>{
    if(user!==api.state.localUserId)return;
    const template=replies.find(r=>r.id===ev.target.value), field=document.getElementById('sePurchaseChatText');
    if(!template||!field||field.readOnly)return;
    const revised=field.value?(field.value+'\n'+template.body):template.body;
    if(revised.length>1500){ev.target.value='';const notice=node.closest('form')?.querySelector('.se-chat-compose-status');if(notice)notice.textContent='ჩასასმელი ტექსტი 1500 სიმბოლოზე მეტია.';return;}
    field.value=revised;ev.target.value='';field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();
   });
  }
 }
 window.ShopEasySellerOperations={hours:id=>'<div class="se-sops-public-hours" data-sops-hours="'+a(id)+'"></div>'};
 const observer=new MutationObserver(()=>{if(!observed){observed=true;queueMicrotask(()=>void hydrateAux());}});
 const target=document.getElementById('app');if(target)observer.observe(target,{childList:true,subtree:true});
 // A production chat may already be visible when this optional script arrives.
 if(window.ShopEasyRouteFeatures)queueMicrotask(()=>void hydrateAux());
 window.addEventListener('hashchange',()=>{
  stopCamera();closeSlip();const atOps=location.hash.replace(/^#\/?/,'').split('?')[0]===page;
  context=undefined;if(atOps)queueMicrotask(()=>{if(api.state.page===page)api.render();});
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();});
})();
