(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api||!window.ShopEasyPublicStore)return;
 const e=api.safe, url='/api/v1/storefront/growth', session=()=>api.state.localUserId||'guest';
 const records=new Map(), quoteRecords=new Map(), campaignSeen=new Set(), slug=/^[a-z0-9][a-z0-9_-]{0,159}$/, uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 const labels={negotiate:'ფასის მოლაპარაკება',wholesale:'საბითუმო მოთხოვნა',pending:'განხილვის მოლოდინში',consider:'გამყიდველი განიხილავს',decline:'უარყოფილია'};
 const errors={growth_unauthorized:'ჯერ შედი ანგარიშში.',growth_forbidden:'ამ მოქმედების უფლება არ გაქვს.',growth_unavailable:'ეს ჩანაწერი აღარ არის ხელმისაწვდომი.',
  growth_invalid:'შეამოწმე შევსებული ველები.',growth_duplicate:'ამ პროდუქტის მოთხოვნა უკვე ელოდება პასუხს.',growth_rate_limit:'ლიმიტი ამოიწურა. სცადე მოგვიანებით.'};
 const msg=e=>errors[e?.message||e]||'ვერ შესრულდა. სცადე ხელახლა.';
 const btn=(label,data='',klass='btn btn-white')=>'<button class="'+klass+'" type="button" '+data+'>'+label+'</button>';
 const input=(name,label,opts)=>'<label>'+label+'<input name="'+name+'" '+opts+'></label>';
 const check=(name,label,on)=>'<label class="eg-check"><input type="checkbox" name="'+name+'"'+(on?' checked':'')+'> '+label+'</label>';
 const area=(h,html)=>'<section class="eg-panel"><h2>'+h+'</h2>'+html+'</section>';
 const route=(title,parent,body)=>'<main class="screen has-nav phase-screen">'+api.referenceCompactHeading(title,parent)+body+'</main>';
 const field=(f,k)=>String(f.get(k)||'').trim();
 const opt=(text,value,selected)=>'<option value="'+e(value)+'"'+(selected?' selected':'')+'>'+e(text)+'</option>';
 const local={get(k){try{return localStorage.getItem('easyshop-growth-'+k);}catch{return null;}},set(k,v){try{if(v===null)localStorage.removeItem('easyshop-growth-'+k);else localStorage.setItem('easyshop-growth-'+k,v);}catch{}}};
 const qty=(f,n)=>{const s=field(f,n);return /^[1-9][0-9]{0,6}$/.test(s)&&Number(s)<=1000000?Number(s):NaN;};
 function minor(f,name,minimum=1){
  const n=field(f,name).replace(',','.');
  if(!/^(?:0|[1-9][0-9]{0,6})(?:[.][0-9]{1,2})?$/.test(n))throw Error('growth_invalid');
  const [whole,decimal='']=n.split('.'),c=Number(whole)*100+Number(decimal.padEnd(2,'0'));
  if(c<minimum||c>100000000)throw Error('growth_invalid');
  return c;
 }
 async function request(view,product,body,extra={}){
  const q=new URLSearchParams(view?{view,...(product?{product}:{}),...extra}:{});
  const result=await fetch(url+(q.size?'?'+q:''),{cache:'no-store',signal:AbortSignal.timeout(9000),credentials:body?.action==='track_open'?'omit':'same-origin',
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(!result.ok)throw Error((await result.json()).error||'growth_unavailable');
  return view==='export'?result:result.json();
 }
 function record(view,product=''){
  const owner=session(),identity=owner+':'+view+':'+product;
  let r=records.get(identity);
  if(!r){
   r={view,product,owner,waiting:true};records.set(identity,r);
   if(records.size>50)records.delete(records.keys().next().value);
   queueMicrotask(()=>load(r));
  }
  return r;
 }
 const current=r=>r.owner===session()&&['detail','cart','home','growth-seller','growth-founder'].includes(api.state.page);
 async function load(r,draw=true){
  try{r.data=await request(r.view,r.product);r.failure='';}
  catch(err){r.failure=msg(err);}
  finally{r.waiting=false;if(draw&&current(r))api.render();}
 }
 function langToggle(){
  const en=local.get('lang')==='en';
  return btn(en?'კატალოგის სათაურები: English':'კატალოგის სათაურები: ქართული','data-eg-lang aria-pressed="'+en+'"');
 }
 function title(p){return local.get('lang')==='en'&&p.titleEn?p.titleEn:p.title;}
 const visitedOffline=new Set(),pendingOffline=new Set();
 function remember(type,id){
  const path=type==='categories'&&!id?'/categories':(['products','categories'].includes(type)&&slug.test(id||''))?'/'+type+'/'+id:'';
  if(!path||visitedOffline.has(path)||document.hidden)return;
  try{
   const sw=navigator.serviceWorker;
   if(!sw?.controller){
    if(sw&&!pendingOffline.has(path)&&pendingOffline.size<3){
     pendingOffline.add(path);
     sw.addEventListener('controllerchange',()=>{pendingOffline.delete(path);remember(type,id);},{once:true});
    }
    return;
   }
   visitedOffline.add(path);
   if(visitedOffline.size>50)visitedOffline.delete(visitedOffline.keys().next().value);
   sw.controller.postMessage({type:'easyshop-public-visit',path});
  }catch{}
 }
 function campaign(product){
  const q=new URLSearchParams(location.hash.split('?')[1]||''), c=q.get('campaign');
  return q.get('id')===product&&uuid.test(c||'')?c:null;
 }
 function track(id){
  const c=campaign(id),k=id+':'+c;
  if(!c||campaignSeen.has(k)||document.hidden)return;
  campaignSeen.add(k);
  if(campaignSeen.size>100)campaignSeen.delete(campaignSeen.keys().next().value);
  queueMicrotask(()=>request(null,null,{action:'track_open',product:id,campaign:c}).catch(()=>{}));
 }
 function product(p,resolved,quantity){
  if(!slug.test(p.id))return '';
  remember('products',p.id);
  if(!p.sellerId)return '';
  track(p.id);
  const x=record('product',p.id),d=x.data;
  if(!d)return '';
  const inquiryForms=[d.negotiate?'negotiate':null,d.wholesale?'wholesale':null].filter(Boolean).map(kind=>{
   const note=kind==='negotiate'?'შეთავაზება არ ცვლის არსებულ ფასს ან შეკვეთას.':'საბითუმო მოთხოვნა არ ცვლის საცალო ფასს და შეკვეთას არ ქმნის.';
   return '<details><summary>'+labels[kind]+'</summary><p>'+note+'</p>'+
    (d.canAsk?'<form data-eg-action="submit" data-eg-product="'+e(p.id)+'" data-eg-kind="'+kind+'">'+
     input('quantity','რაოდენობა','type="number" min="1" max="1000000" required value="1"')+
     (kind==='negotiate'?input('amount','შეთავაზებული ერთეულის ფასი ('+e(d.currency)+')','inputmode="decimal" maxlength="12" required'):'')+
     '<button class="btn btn-purple">გაგზავნა</button></form>':session()==='guest'?'<a href="#/login">შედი მოთხოვნის გასაგზავნად</a>':'')+'</details>';
  }).join('');
  const tier=d.tierQty&&d.tierMinor<Math.round(resolved?.price*100)?'<p><strong>'+e(d.tierQty)+'+ ერთეული: '+e(api.pound(d.tierMinor/100,d.currency))+' / ერთეული</strong><br><small>'+
   (quantity>=d.tierQty?'არჩეული რაოდენობა აკმაყოფილებს შეთავაზებას. ':'')+
   'ფასი საორიენტაციოა. საბოლოო ფასი ცალკე დაადასტურეთ ჩატში.</small></p>':'';
  const translation=d.titleEn?(local.get('lang')==='en'?'<p lang="ka"><b>'+e(p.title)+'</b></p>':'<p lang="en"><b>'+e(d.titleEn)+'</b></p>'):'';
  const rows=d.inquiries?.length?'<ul>'+d.inquiries.map(i=>'<li>'+labels[i.kind]+': '+labels[i.status]+' · '+e(i.quantity)+
    (i.offerMinor?' × '+e(api.pound(i.offerMinor/100,i.currency)):'')+'</li>').join('')+'</ul>':'';
  return inquiryForms||tier||translation||rows?area('დამატებითი ინფორმაცია',translation+tier+inquiryForms+rows):'';
 }
 function showcase(){
  const data=record('showcases').data?.showcases||[];
  const items=data.map(s=>'<article><p><strong>'+e(s.theme)+'</strong>'+(s.sponsored?' <span class="eg-sponsored">სპონსორირებული</span>':'')+'</p>'+
    '<a href="#/marketplace-store?id='+e(s.id)+'">'+e(s.name)+'</a>'+
    (s.product?'<a href="#/detail?id='+encodeURIComponent(s.product)+'&amp;campaign='+e(s.id)+'">პროდუქტის ნახვა →</a>':'')+'</article>').join('');
  return items?area('თემატური მაღაზიები','<div class="eg-showcases">'+items+'</div>'):'';
 }
 function catalogTools(){
  return '<details class="se-feed-tools"><summary>კატალოგის პარამეტრები</summary><div class="eg-actions">'+langToggle()+
   '<a href="/categories">საჯარო კატალოგი</a><a href="/offline-catalog.html">ბოლო საჯარო გვერდები</a>'+
   '<a href="#/popular">პოპულარული პროდუქტები</a></div></details>';
 }
 function reminder(type,nonempty){
  if(type==='cart'){
   if(!nonempty){local.set('reminder-at',null);return '';}
   const set=local.get('reminder-at');
   return '<div class="eg-actions">'+(set?
    btn('კალათის შეხსენების გაუქმება','data-eg-reminder="off"'):
    btn('კალათა ერთხელ შემახსენე','data-eg-reminder="on"'))+'</div>';
  }
  const time=Number(local.get('reminder-at'));
  if(time>0&&Date.now()-time>=20*60e3&&Date.now()-time<=7*864e5&&nonempty)
   return area('კალათაში ნივთები დაგრჩა','<p>ეს მხოლოდ ერთჯერადი, საიტზე ნაჩვენები შეხსენებაა.</p><div class="eg-actions"><a href="#/cart" data-eg-reminder="off">კალათის ნახვა</a>'+btn('დახურვა','data-eg-reminder="off"')+'</div>');
  return '';
 }
 function thresholds(groups){
  const rows=groups.slice(0,12).flatMap(g=>{const d=record('threshold',g.product).data;
   return (d?.thresholds||[]).filter(t=>t.currency===g.currency).map(t=>({...g,...t,name:d.storeName||g.name}));
  });
  return rows.length?area('უფასო მიწოდების ზღვრები','<small>მხოლოდ მონიშნული ნივთები, თითოეული მაღაზიისთვის ცალკე. მიწოდებას ჩატში ადასტურებ.</small><ul>'+
   rows.map(r=>'<li><b>'+e(r.name||'მაღაზია')+' · '+e(r.city)+'</b> · ზღვარი '+e(api.pound(r.minimumMinor/100,r.currency))+'<br>'+
    (r.amountMinor>=r.minimumMinor?'მინიმუმი მიღწეულია':'დარჩა '+e(api.pound((r.minimumMinor-r.amountMinor)/100,r.currency)))+'</li>').join('')+'</ul>'):'';
 }
 function quoteHints(t){
  if(!t?.canOfferTerms||!uuid.test(t.id||''))return '';
  const lines=Array.isArray(t.items)?t.items:[t.product];
  if(!lines.length||!lines.every(p=>slug.test(p?.id||'')&&Number.isFinite(p.price)&&Number.isSafeInteger(p.quantity)))return '';
  let x=quoteRecords.get(t.id);
  if(!x||!x.busy&&Date.now()-x.at>45e3){
   x={busy:true,at:Date.now(),html:''};quoteRecords.set(t.id,x);
   if(quoteRecords.size>10)quoteRecords.delete(quoteRecords.keys().next().value);
   queueMicrotask(async()=>{
    try{
     const [settings,rate]=await Promise.all([
      Promise.all(lines.map(p=>request('product',p.id).catch(()=>null))),
      request('threshold',lines[0].id).catch(()=>null)
     ]);
     const unit=lines.flatMap((p,i)=>{
      const d=settings[i];
      return d?.tierQty&&d.tierMinor<Math.round(p.price*100)&&p.quantity>=d.tierQty?['<li>'+e(p.title)+' · '+e(api.pound(d.tierMinor/100,d.currency))+' / ერთეული ('+e(d.tierQty)+'+)</li>']:[];
     });
     const total=lines.reduce((n,p)=>n+Math.round(p.price*100)*p.quantity,0), threshold=rate?.thresholds?.filter(t=>t.currency===lines[0].currency)||[];
     x.html=unit.length||threshold.length?'<div class="eg-panel"><strong>მაღაზიის გამოქვეყნებული შეთავაზებები</strong>'+
      (unit.length?'<ul>'+unit.join('')+'</ul><small>რაოდენობრივი ფასი საინფორმაციოა და ჩატის ფასს ავტომატურად არ ცვლის.</small>':'')+
      (threshold.length?'<ul>'+threshold.map(r=>'<li>'+e(r.city)+' · '+e(api.pound(r.minimumMinor/100,r.currency))+' · '+
       (total>=r.minimumMinor?'უფასო მიწოდების მინიმუმი მიღწეულია':'დარჩა '+e(api.pound((r.minimumMinor-total)/100,r.currency)))+'</li>').join('')+
       '</ul><small>შეამოწმე ქალაქი და მიუთითე 0 მხოლოდ მაშინ, თუ მიწოდება მართლა უფასოა.</small>':'')+'</div>':'';
     const element=document.querySelector('[data-eg-quote-id="'+t.id+'"]');
     if(element&&quoteRecords.get(t.id)===x)element.innerHTML=x.html;
    }finally{x.busy=false;}
   });
  }
  return '<div data-eg-quote-id="'+e(t.id)+'">'+x.html+'</div>';
 }
 function seller(){
  const x=record('seller'),d=x.data;
  if(!d)return route('გაყიდვების დამატებითი ხელსაწყოები','seller-products',x.waiting?'<p>იტვირთება…</p>':'<p role="alert">'+e(x.failure)+'</p>');
  const store=d.showcase||{};
  return route('გაყიდვების დამატებითი ხელსაწყოები','seller-products',
   area('მოთხოვნები',d.inquiries.length?d.inquiries.map(i=>'<article><b>'+labels[i.kind]+'</b> · <a href="#/detail?id='+encodeURIComponent(i.product)+'">'+e(i.product)+'</a>'+
    '<p>'+e(i.quantity)+' ერთეული'+(i.offerMinor?' · '+e(api.pound(i.offerMinor/100,i.currency))+' / ერთეული':'')+' · '+labels[i.status]+'</p>'+
    (i.status==='pending'?'<form data-eg-action="decide" data-eg-id="'+e(i.id)+'"><button class="btn btn-white" name="decision" value="consider">განხილვაში გადაყვანა</button>'+
      '<button class="btn btn-white" name="decision" value="decline">უარყოფა</button></form>':'')+'</article>').join(''):'<p>ჯერ მოთხოვნები არ მოსულა.</p>')+
   area('პროდუქტის შეთავაზებები',d.products.map(p=>'<details><summary>'+e(p.title||p.id)+'</summary><form data-eg-action="settings" data-eg-product="'+e(p.id)+'">'+
    check('negotiate','ფასის მოლაპარაკების მიღება',p.negotiate)+check('wholesale','საბითუმო მოთხოვნების მიღება',p.wholesale)+
    input('titleEn','ინგლისური სათაური, სურვილისამებრ','maxlength="160" value="'+e(p.titleEn??'')+'"')+
    input('tierQty','რაოდენობის ზღვარი','type="number" min="2" max="1000000" value="'+e(p.tierQty??'')+'"')+
    input('tierMinor','საორიენტაციო ფასი ერთეულზე ('+e(p.currency)+')','inputmode="decimal" maxlength="12" value="'+e(p.tierMinor==null?'':(p.tierMinor/100).toFixed(2))+'"')+
    '<small>რაოდენობრივი ფასი შეთანხმებულ შეკვეთას ავტომატურად არ ცვლის.</small><button class="btn btn-purple">შენახვა</button></form></details>').join('')||'<p>ჯერ პროდუქტები არ გაქვს.</p>')+
   area('უფასო მიწოდების ზღვარი ქალაქისთვის',(d.thresholds||[]).map(t=>'<p>'+e(t.city)+' · '+e(api.pound(t.minimumMinor/100,t.currency))+'</p>').join('')+
    '<form data-eg-action="threshold_set">'+input('city','ქალაქი','maxlength="100" required')+
    '<label>ვალუტა<select name="currency"><option>GEL</option><option>EUR</option><option>GBP</option><option>USD</option></select></label>'+
    input('minimum','მინიმალური თანხა (0 წაშლის ზღვარს)','inputmode="decimal" maxlength="12" required')+
    '<button class="btn btn-purple">შენახვა</button></form>')+
   area('თემატური ვიტრინა','<form data-eg-action="showcase">'+input('theme','ვიტრინის თემა','maxlength="100" required value="'+e(store.theme||'')+'"')+
    check('enabled','ვაჩვენოთ მთავარზე',store.enabled)+(store.sponsored?'<p>ნიშნულია, როგორც სპონსორირებული.</p>':'')+'<button class="btn btn-purple">შენახვა</button></form>')+
   area('კატალოგის CSV','<form data-eg-action="export"><label>სტატუსი<select name="status"><option value="all">ყველა</option><option value="active">აქტიური</option><option value="draft">მონახაზი</option><option value="archived">დაარქივებული</option><option value="inactive">არააქტიური</option></select></label>'+
    '<button class="btn btn-purple">ჩამოტვირთვა</button><button name="next" value="1" class="btn btn-white" hidden>შემდეგი 1 000</button></form>'));
 }
 function founder(){
  const x=record('founder');
  return route('ვიტრინები და კამპანიები','profile',!x.data?'<p>'+e(x.waiting?'იტვირთება…':x.failure)+'</p>':
   area('ბოლო 30 დღის მაჩვენებლები','<p>მთვლელები მოვლენების ჯამია, არა უნიკალური მომხმარებლების რაოდენობა.</p>'+
    (x.data.showcases.map(s=>'<article><b>'+e(s.name)+' · '+e(s.theme)+'</b><p>პროდუქტის გახსნა: '+e(s.opens)+' · ახალი ჩატი: '+e(s.chats)+'</p>'+
     '<form data-eg-action="sponsor" data-eg-id="'+e(s.id)+'">'+check('sponsored','სპონსორირებული',s.sponsored)+'<button class="btn btn-purple">შენახვა</button></form></article>').join('')||'<p>ჩართული ვიტრინები ჯერ არ არის.</p>')));
 }
 async function exportCsv(form,submitter){
  const status=field(new FormData(form),'status'),after=submitter?.name==='next'&&form.dataset.status===status?form.dataset.next:'';
  const r=await request('export',null,null,{status,...(after?{after}:{})});
  const u=URL.createObjectURL(await r.blob()),a=document.createElement('a');
  a.href=u;a.download='easyshop-catalog'+(after?'-'+after:'')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),4000);
  form.dataset.status=status;form.dataset.next=r.headers.get('x-easyshop-next-cursor')||'';
  form.querySelector('button[name="next"]').hidden=!form.dataset.next;
 }
 document.addEventListener('submit',async ev=>{
  const form=ev.target.closest('form[data-eg-action]');if(!form)return;
  ev.preventDefault();ev.stopImmediatePropagation();
  if(form.dataset.busy)return;form.dataset.busy='1';
  const button=ev.submitter;if(button)button.disabled=true;
  const action=form.dataset.egAction,actor=session();let body={action};
  const f=new FormData(form),value=k=>field(f,k);
  try{
   if(action==='export'){await exportCsv(form,button);return;}
   if(action==='submit')Object.assign(body,{product:form.dataset.egProduct,kind:form.dataset.egKind,quantity:qty(f,'quantity'),
    offerMinor:form.dataset.egKind==='negotiate'?minor(f,'amount'):null});
   if(action==='settings')Object.assign(body,{product:form.dataset.egProduct,negotiate:f.has('negotiate'),wholesale:f.has('wholesale'),
    titleEn:value('titleEn')||null,tierQty:value('tierQty')?qty(f,'tierQty'):null,tierMinor:value('tierMinor')?minor(f,'tierMinor'):null});
   if(action==='decide')Object.assign(body,{id:form.dataset.egId,decision:button?.value});
   if(action==='threshold_set')Object.assign(body,{city:value('city'),currency:value('currency'),minimumMinor:minor(f,'minimum',0)});
   if(action==='showcase')Object.assign(body,{theme:value('theme'),enabled:f.has('enabled')});
   if(action==='sponsor')Object.assign(body,{store:form.dataset.egId,sponsored:f.has('sponsored')});
   if(Object.values(body).some(v=>typeof v==='number'&&!Number.isSafeInteger(v)))throw Error('growth_invalid');
   await request(null,null,body);
   if(session()!==actor)return;
   if(action==='settings'){
    const p=api.state.items.find(p=>p.id===body.product);if(p)p.titleEn=body.titleEn;
    records.delete(actor+':product:'+body.product);
   }
   if(action==='showcase'||action==='sponsor')records.delete(actor+':showcases:');
   if(action==='threshold_set')for(const [k,r] of records)if(r.view==='threshold')records.delete(k);
   api.toast(action==='submit'?'მოთხოვნა გაიგზავნა':'შენახულია');
   await load(record(action==='submit'?'product':action==='sponsor'?'founder':'seller',action==='submit'?body.product:''));
  }catch(err){
   if(session()!==actor)return;
   const alert=form.querySelector('[role="alert"]')||document.createElement('p');alert.setAttribute('role','alert');alert.textContent=msg(err);form.append(alert);
  }finally{if(button)button.disabled=false;delete form.dataset.busy;}
 },true);
 document.addEventListener('click',ev=>{
  const lang=ev.target.closest('[data-eg-lang]'),rem=ev.target.closest('[data-eg-reminder]');
  if(lang){local.set('lang',local.get('lang')==='en'?'ka':'en');api.render();}
  if(rem){local.set('reminder-at',rem.dataset.egReminder==='on'?String(Date.now()):null);
   if(rem.tagName!=='A')api.render();
  }
 },true);
 api.views['growth-seller']=seller;api.views['growth-founder']=founder;
 window.ShopEasyGrowth={product,showcase,catalogTools,reminder,thresholds,quoteHints,title,campaign,remember,clearReminder:()=>local.set('reminder-at',null)};
})();
