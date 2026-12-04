(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe,admin='/api/v1/admin/promotions',pub='/api/v1/collections';
 const i=(label,name,params='')=>'<label>'+label+'<input name="'+name+'" '+params+'></label>';
 const btn=(name,data,params='')=>'<button type="button" class="btn btn-white" '+data+' '+params+'>'+name+'</button>';
 const tz=new Intl.DateTimeFormat('ka-GE',{timeZone:'Asia/Tbilisi',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const local=value=>{if(!value)return '';const d=new Date(value);if(!Number.isFinite(+d))return '';const p=Object.fromEntries(tz.formatToParts(d).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;};
 const iso=value=>{const d=new Date(value+'+04:00');return Number.isFinite(+d)?d.toISOString():'';};
 const option=(value,label,selected=false)=>'<option value="'+s(value)+'"'+(selected?' selected':'')+'>'+s(label)+'</option>';
 const shell=(title,body)=>'<main class="screen has-nav p4-screen se-promo-page">'+(api.referenceCompactHeading?.(title)||'<h1>'+s(title)+'</h1>')+body+'</main>';
 const stages={scheduled:'დაგეგმილია',running:'მიმდინარეობს',ended:'დასრულებულია'};
 const errors={
  promotion_invalid_dates:'მიუთითე სწორი დაწყება და დასრულება (მაქსიმუმ 180 დღე).',
  promotion_product_unavailable:'პროდუქტი აღარ ჩანს საჯაროდ ან ვალუტა შეიცვალა.',
  promotion_offer_already_linked:'ეს შეთავაზება უკვე სხვა კამპანიაზეა მიბმული.',
  promotion_invalid_collection:'შეამოწმე მისამართი და მონიშნული პროდუქტები (მაქსიმუმ 32).',
  promotion_collection_products_unavailable:'არჩეული პროდუქტი აღარ ჩანს საჯაროდ ან ფასის ფილტრს არ შეესაბამება.',
  promotion_invalid_price_filter:'შეამოწმე მაქსიმალური ფასი და ვალუტა.'
 };
 let service={key:'',data:null,flight:false,error:'',notice:''},editing=null,selectedCampaign=null,selectedProducts=[],collection=null;
 async function call(url,body){
  const r=await fetch(url,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000),
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await r.json();if(!r.ok)throw Error(data.error||'request_failed');return data;
 }
 async function load(ctx,url,body){
  if(ctx.flight)return;ctx.flight=true;
  const route=api.state.page;
  try{
   const data=await call(url,body);
   if(ctx!==service&&ctx!==collection||ctx===service&&ctx.key!==api.state.localUserId)return;
   ctx.data=data;ctx.error='';ctx.notice=body?'შენახულია.':'';
   if(body?.action==='campaign-save')selectedCampaign=body.banner;
   if(body?.action==='campaign-pause')selectedCampaign=null;
   if(body?.action==='collection-save')editing=body.slug;
  }catch(e){if(ctx===service&&ctx.key!==api.state.localUserId)return;ctx.error=errors[e.message]||'მონაცემების ჩატვირთვა ან შენახვა ვერ მოხერხდა.';}
  finally{ctx.flight=false;if((ctx===service||ctx===collection)&&route===api.state.page)api.render();}
 }
 function adminPage(){
  const key=api.state.localUserId;
  if(window.ShopEasyAccountLoading)return shell('კამპანიები და კოლექციები','<p role="status">იტვირთება…</p>');
  if(!key||!api.state.publicFounder||api.state.localRole!=='admin')return shell('წვდომა შეზღუდულია','<p>ეს გვერდი მხოლოდ დამაარსებლისთვის არის.</p>');
  if(service.key!==key){service={key,data:null,flight:false,error:'',notice:''};editing=null;selectedCampaign=null;selectedProducts=[];}
  const {data,error,notice}=service;
  if(!data){
   if(!error&&!service.flight)queueMicrotask(()=>load(service,admin));
   return shell('კამპანიები და კოლექციები','<p role="status">'+s(error||'იტვირთება…')+'</p>'+
    (error?btn('ხელახლა ცდა','data-promo-retry'):''));
  }
  const {campaigns=[],collections=[],products=[],banners=[],offers=[]}=data;
  const c=campaigns.find(x=>x.banner===selectedCampaign),co=collections.find(x=>x.slug===editing);
  const campaignList=campaigns.map(x=>'<li><strong>'+s(x.title)+'</strong><span>'+s(stages[x.status])+' · '+s(tz.format(new Date(x.startsAt)))+' → '+s(tz.format(new Date(x.endsAt)))+'</span>'+
   '<div>'+btn('რედაქტირება','data-promo-campaign="'+s(x.banner)+'"')+btn('გამორთვა','data-promo-pause="'+s(x.banner)+'"')+'</div></li>').join('');
  const list=collections.map(x=>'<li><strong>'+s(x.title)+'</strong><span>'+s(x.slug)+' · '+(x.enabled?'საჯარო':'მონახაზი')+'</span><div>'+
   btn('რედაქტირება','data-promo-edit="'+s(x.slug)+'"')+(x.enabled?'<a class="btn btn-white" href="#/collection?slug='+encodeURIComponent(x.slug)+'">გახსნა</a>'+
   btn('ბმულის კოპირება','data-promo-copy="'+s(x.slug)+'"'):'')+'</div></li>').join('');
  const value=co?.maxMinor==null?'':String(co.maxMinor/100);
  const remaining=selectedProducts.filter(key=>!products.some(p=>p.id===key));
  return shell('კამპანიები და კოლექციები','<p class="se-promo-feedback" data-promo-feedback role="status">'+s(error||notice)+'</p>'+
   '<section><h2>აქციების კალენდარი</h2><p>აირჩიე უკვე შექმნილი ბანერი. პროდუქტის კამპანია ფასს თავისით არ ცვლის. მაღაზიის შეთავაზება და ბანერი ერთდროულად ჩაირთვება და დასრულდება.</p>'+
   '<ul>'+campaignList+'</ul>'+btn('ახალი კამპანია','data-promo-new-campaign')+
   '<form data-promo-calendar>'+i('შიდა დასახელება','title','maxlength="100" required value="'+s(c?.title||'')+'"')+
   '<label>ბანერი<select name="banner" aria-label="ბანერი" required><option value="">აირჩიე ბანერი</option>'+banners.map(b=>option(b.id,b.title+(campaigns.some(x=>x.banner===b.id)?' · დაგეგმილია':''),b.id===c?.banner)).join('')+'</select></label>'+
   '<label>დაკავშირებული პროდუქტი ან მაღაზიის შეთავაზება<select name="target" aria-label="დაკავშირებული პროდუქტი ან მაღაზიის შეთავაზება" required><option value="">აირჩიე</option>'+
   '<optgroup label="პროდუქტები">'+products.map(p=>option('p|'+p.currency+'|'+p.id,p.title+' · '+p.currency,p.id===c?.product)).join('')+'</optgroup>'+
   '<optgroup label="მაღაზიის შეთავაზებები">'+offers.map(o=>option('s||'+o.id,o.title,o.id===c?.offer)).join('')+'</optgroup></select></label>'+
   '<small>დრო თბილისის სარტყელშია (UTC+4).</small>'+i('ჩართვის დრო','starts','type="datetime-local" required value="'+s(local(c?.startsAt))+'"')+
   i('დასრულების დრო','ends','type="datetime-local" required value="'+s(local(c?.endsAt))+'"')+
   '<button class="btn btn-purple" type="submit">კამპანიის დაგეგმვა</button></form></section>'+
   '<section><h2>გასაზიარებელი კოლექციები</h2><p>დააჯგუფე პროდუქტები ილუსტრირებული ბმულისთვის. მხოლოდ საჯარო, დამტკიცებული მაღაზიის პროდუქტები გამოჩნდება.</p><ul>'+list+'</ul>'+
   btn('ახალი კოლექცია','data-promo-new')+'<form data-promo-collection>'+i('მისამართი (მაგ. sachuqrebi-100)','slug','pattern="[a-z0-9][a-z0-9-]{2,63}" maxlength="64" required value="'+s(co?.slug||'')+'"'+(co?' readonly':''))+
   i('სათაური','title','maxlength="100" required value="'+s(co?.title||'')+'"')+
   '<label>აღწერა<textarea name="description" rows="3" maxlength="500">'+s(co?.description||'')+'</textarea></label>'+
   '<label>ვალუტა ფასის ფილტრისთვის<select name="currency" aria-label="ვალუტა ფასის ფილტრისთვის"><option value="">ფასის ფილტრის გარეშე</option>'+
   ['GEL','EUR','GBP','USD'].map(x=>option(x,x,co?.currency===x)).join('')+'</select></label>'+
   i('მაქსიმალური ფასი','max','type="number" step=".01" min="0" max="1000000" value="'+s(value)+'"')+
   '<fieldset><legend>პროდუქტები (მაქსიმუმ 32)</legend><div class="se-promo-product-picks">'+
   products.map(p=>'<label><input type="checkbox" name="product" value="'+s(p.id)+'"'+(selectedProducts.includes(p.id)?' checked':'')+'><span>'+s(p.title)+' · '+s(p.price)+' '+s(p.currency)+'</span></label>').join('')+
   remaining.map(p=>'<label><input type="checkbox" name="product" value="'+s(p)+'" checked><span>აღარ არის საჯარო · '+s(p)+'</span></label>').join('')+
   '</div></fieldset><label class="se-promo-inline"><input type="checkbox" name="enabled"'+(co?.enabled?' checked':'')+'> საჯაროდ გამოქვეყნება</label>'+
   '<button class="btn btn-purple" type="submit">კოლექციის შენახვა</button></form></section>');
 }
 function collectionPage(){
  const key=new URLSearchParams(location.hash.split('?')[1]||'').get('slug');
  if(!key||!/^[a-z0-9][a-z0-9-]{2,63}$/.test(key))return shell('კოლექცია ვერ მოიძებნა','<a class="btn btn-white" href="#/categories">კატეგორიები</a>');
  if(collection?.key!==key)collection={key,data:null,error:'',flight:false};
  const ctx=collection;
  if(!ctx.data&&!ctx.error&&!ctx.flight)queueMicrotask(()=>load(ctx,pub+'?slug='+encodeURIComponent(key)));
  if(!ctx.data)return shell('კოლექცია',ctx.error?'<p role="alert">კოლექცია ვერ ჩაიტვირთა ან აღარ არის საჯარო.</p>'+
    btn('განახლება','data-promo-public-retry'):'<p role="status">იტვირთება…</p>');
  const x=ctx.data.collection;
  return shell(x.title,'<section><p>'+s(x.description)+'</p>'+
   (x.currency?'<p>მაქსიმალური ფასი: '+s(api.pound(x.maxMinor/100,x.currency))+'</p>':'')+
   '<div class="se-promo-collection-grid">'+(x.products||[]).map(p=>'<a class="se-promo-collection-card" href="#/detail?id='+encodeURIComponent(p.id)+'">'+
    (p.image?api.photo(p.image,'','loading="lazy" decoding="async"',p.title):'')+
    '<strong>'+s(p.title)+'</strong><span>'+s(api.pound(p.price,p.currency))+'</span></a>').join('')+'</div>'+
    (!x.products?.length?'<p>ამ კოლექციაში ამჟამად საჯარო პროდუქტი არ არის.</p>':'')+'</section>');
 }
 api.views['admin-promotions']=adminPage;
 api.views.collection=collectionPage;
 document.addEventListener('change',e=>{
  if(e.target.matches('[data-promo-collection] input[name="product"]')){
   const id=e.target.value;
   selectedProducts=e.target.checked?[...new Set([...selectedProducts,id])]:selectedProducts.filter(x=>x!==id);
  }
 });
 document.addEventListener('submit',e=>{
  const f=e.target;if(!f.matches('[data-promo-calendar],[data-promo-collection]'))return;
  e.preventDefault();if(service.flight)return;
  const fd=new FormData(f),read=k=>String(fd.get(k)||'');
  let body;
  if(f.matches('[data-promo-calendar]')){
   const [key,currency,target]=read('target').split('|');
   body={action:'campaign-save',banner:read('banner'),title:read('title'),kind:key==='p'?'product':'seller',target,currency,
    startsAt:iso(read('starts')),endsAt:iso(read('ends'))};
  }else{
   const checked=fd.getAll('product');
   body={action:'collection-save',slug:read('slug'),title:read('title'),description:read('description'),enabled:fd.has('enabled'),
    products:[...new Set([...selectedProducts.filter(x=>checked.includes(x)),...checked])],currency:read('currency')||null,maxMinor:read('max')===''?null:Math.round(Number(read('max'))*100)};
  }
  const feedback=document.querySelector('[data-promo-feedback]');
  if(feedback)feedback.textContent='ინახება…';
  // Reject a failed save without remounting and losing the unsaved fields.
  const ctx=service;ctx.flight=true;
  call(admin,body).then(data=>{
   if(ctx!==service||ctx.key!==api.state.localUserId||api.state.page!=='admin-promotions')return;
   ctx.data=data;ctx.error='';ctx.notice='შენახულია.';
   if(body.action==='campaign-save')selectedCampaign=body.banner;else {editing=body.slug;selectedProducts=body.products;}
   api.render();
  }).catch(err=>{if(feedback?.isConnected)feedback.textContent=errors[err.message]||'ვერ შეინახა. სცადე ხელახლა.';}).finally(()=>{ctx.flight=false;});
 });
 document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if('promoRetry' in b.dataset)return void load(service,admin);
  if('promoPublicRetry' in b.dataset&&collection)return void load(collection,pub+'?slug='+encodeURIComponent(collection.key));
  if('promoNew' in b.dataset){editing=null;selectedProducts=[];return api.render();}
  if(b.dataset.promoEdit){editing=b.dataset.promoEdit;selectedProducts=service.data.collections.find(x=>x.slug===editing)?.products.slice()||[];return api.render();}
  if('promoNewCampaign' in b.dataset){selectedCampaign=null;return api.render();}
  if(b.dataset.promoCampaign){selectedCampaign=b.dataset.promoCampaign;return api.render();}
  if(b.dataset.promoPause&&confirm('კამპანიის გამორთვა ბანერსა და მიბმულ შეთავაზებას გათიშავს. გავაგრძელოთ?'))
   return void load(service,admin,{action:'campaign-pause',banner:b.dataset.promoPause});
  if(b.dataset.promoCopy){
   const url=new URL('/#/collection?slug='+encodeURIComponent(b.dataset.promoCopy),location.origin).href;
   try{await navigator.clipboard.writeText(url);api.toast('ბმული დაკოპირდა.');}
   catch{const f=document.querySelector('[data-promo-feedback]');if(f)f.textContent=url;}
  }
 });
})();
