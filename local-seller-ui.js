(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const {safe:s,pound}=api;
 const states={pending:'განხილვაში',approved:'დამტკიცებული',rejected:'უარყოფილი',suspended:'შეჩერებული',processing:'მიმდინარე',prepared:'გამზადებული',shipped:'გაგზავნილი',delivered:'მიწოდებული',cancelled:'გაუქმებული'};
 let data=null,owner=null,error='',busy=false,edit=null,publicData=null,publicKey='';
 const btn=(t,a)=>'<button type="button" class="btn btn-white" data-act="'+s(a)+'">'+s(t)+'</button>';
 const row=(t,d,b='')=>'<div class="p4-setting-row"><div style="min-width:0;overflow-wrap:anywhere"><b>'+s(t)+'</b><small>'+s(d)+'</small></div>'+b+'</div>';
 const field=(n,t,v='',type='text',extra='')=>'<label class="phase-label">'+s(t)+'<input class="phase-input" name="'+n+'" type="'+type+'" value="'+s(v)+'" '+extra+'></label>';
 const select=(n,t,options,v)=>'<label class="phase-label">'+s(t)+'<select class="phase-input" name="'+n+'">'+options.map(([k,l])=>'<option value="'+s(k)+'" '+(String(k)===String(v)?'selected':'')+'>'+s(l)+'</option>').join('')+'</select></label>';
 const json=(n,t,v)=>'<label class="phase-label">'+s(t)+'<textarea class="phase-input" style="min-height:100px;width:100%" name="'+n+'">'+s(JSON.stringify(v,null,2))+'</textarea></label>';
 const form=(id,body)=>'<form id="'+id+'" class="p4-white-list" style="padding:12px;display:grid;gap:8px">'+body+'<button class="btn btn-purple btn-full" type="submit">შენახვა</button></form>';
 const section=(t,b)=>'<div class="p4-section"><h2>'+s(t)+'</h2></div><div class="p4-white-list">'+b+'</div>';
 const menu=[['seller-dashboard','პანელი'],['seller-store','მაღაზია'],['seller-products','პროდუქტები'],['seller-inventory','მარაგი'],['seller-orders','შეკვეთები'],['seller-shipments','ამანათები'],['seller-messages','მიმოწერა'],['seller-commissions','საკომისიო'],['seller-finances','ფინანსები'],['seller-analytics','სტატისტიკა']];
 const shell=(title,body,pub=false)=>api.p4Page(title,pub?'აღმოაჩინე ჩვენი პარტნიორი მაღაზიები':'მაღაზიის მართვა',pub?'SHOP EASY / მაღაზიები':'გამყიდველის სივრცე',(pub?btn('მთავარზე','route:home')+btn('მაღაზიები','route:marketplace'):menu.map(([r,t])=>btn(t,'route:'+r)).join(''))+body,{admin:false}).replace('ShopEasy — დიზაინის დემო. რეალური ანგარიშის ან გადახდის სერვისები არ არის დაკავშირებული.','ლოკალური აღრიცხვა · გადახდებისა და რეალური მიწოდების გარეშე.');
 async function request(body){
  const id=api.state.localUserId;
  const r=await fetch('/api/v1/seller'+(body?'':'?userId='+encodeURIComponent(id)),{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:body?JSON.stringify({...body,userId:id}):undefined});
  const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');if(id!==api.state.localUserId)throw Error('account_changed');return d;
 }
 async function refresh(body){
  if(busy||!api.state.localUserId)return;
  busy=true;const id=api.state.localUserId;
  try{const d=await request(body);if(id!==api.state.localUserId)return;data=d;owner=id;error='';if(body){edit=null;await api.reloadLocalCatalog?.();api.toast('ცვლილება შენახულია');}}
  catch(e){error=e.message;api.toast('მოთხოვნა ვერ შესრულდა: '+e.message);if(['forbidden','account_changed','unauthorized'].includes(e.message)){data=null;owner=null;}}
  finally{busy=false;api.render();}
 }
 function storeForm(){return form('sellerStoreForm',field('name','მაღაზიის სახელი',data.store?.name||'','text','required maxlength="100"')+field('description','აღწერა',data.store?.description||'','text','maxlength="1500"'));}
 function productForm(p={}){
  return form('sellerProductForm',field('id','ID',p.id||'','text','readonly')+field('title','დასახელება',p.title||'','text','required')+field('sku','SKU',p.sku||'','text','required')+field('price','ფასი GBP',p.price??0,'number','min="0" step="0.01" required')+field('oldPrice','ძველი ფასი GBP',p.oldPrice??p.price??0,'number','min="0" step="0.01" required')+field('stock','სრული მარაგი',p.stock??0,'number','min="0" step="1" required')+select('categoryId','კატეგორია',data.categories.map(c=>[c.id,c.title+' · '+c.id]),p.categoryId)+select('brandId','ბრენდი',data.brands.map(b=>[b.id,b.name]),p.brandId)+json('images','PNG გალერეა',p.images?.length?p.images:['brand-bags.png'])+json('optionGroups','ვარიანტების ჯგუფები',p.optionGroups||[])+json('variants','კომბინაციები: options, price, stock, images',p.variants||[])+field('description','აღწერა',p.description||'')+select('status','სტატუსი',[['active','აქტიური'],['draft','მონახაზი'],['archived','არქივი']],p.status||'draft')+btn('გაუქმება','local-seller-close'));
 }
 function view(page){
  if(window.ShopEasyAccountLoading)return shell('იტვირთება','<p>ანგარიში მოწმდება…</p>');
  if(!api.state.localUserId)return shell('გამყიდველის ანგარიში','<p>შედი ანგარიშში განაცხადის გასაგზავნად.</p>'+btn('შესვლა','route:login'));
  if(!data||owner!==api.state.localUserId){if(!busy&&!error)queueMicrotask(()=>refresh());return shell('გამყიდველის პანელი','<p>'+s(error||'იტვირთება…')+'</p>'+btn('განახლება','local-seller-refresh'));}
  const st=data.store;
  if(!st||st.status==='pending'||st.status==='rejected')return shell('მაღაზიის განაცხადი',row(st?.name||'ახალი მაღაზია',states[st?.status]||'შეავსე განაცხადი')+storeForm()+btn('განახლება','local-seller-refresh'));
  if(page==='seller-store')return shell('ჩემი მაღაზია',row(st.name,states[st.status]+' · საკომისიო '+st.commission_bps/100+'%')+(st.status==='approved'?storeForm()+btn('საჯარო მაღაზია','local-seller-public:'+st.id):'<p>მაღაზია შეჩერებულია.</p>'));
  if(page==='seller-products'||page==='seller-inventory'||page==='seller-editor'){
   if(st.status!=='approved')return shell('წვდომა შეზღუდულია','<p>მაღაზია შეჩერებულია.</p>');
   return shell('პროდუქტები და მარაგები',btn('ახალი პროდუქტი','local-seller-edit')+(edit?productForm(edit):'')+section('ჩემი პროდუქტები',(data.products||[]).map(p=>row(p.title,p.sku+' · '+pound(p.price)+' · სრული '+p.stock+' · დაჯავშნილი '+p.reserved+' · '+p.status,btn('რედაქტირება','local-seller-edit:'+p.id)+(p.status==='archived'?'':btn('არქივი','local-seller-archive:'+p.id)))).join('')));
  }
  if(page==='seller-orders'||page==='seller-order-detail')return shell('ჩემი შეკვეთები',section('მხოლოდ საკუთარი პროდუქტის ხაზები',(data.orders||[]).map(o=>row(o.title,o.id+' · '+states[o.status]+' · '+o.quantity+' ცალი · '+pound(Number(o.gross_pence)/100)+' · საკომისიო '+pound(Number(o.commission_pence)/100)+' · წმინდა '+pound((Number(o.gross_pence)-Number(o.discount_pence)-Number(o.commission_pence))/100))).join('')||'<p>შეკვეთები არ არის.</p>')+btn('განახლება','local-seller-refresh'));
  if(['seller-dashboard','seller-finances','seller-commissions','seller-analytics'].includes(page)){
   const a=data.stats||{},f=data.finance?.totals||{};
   return shell('გაყიდვების აღრიცხვა',row(st.name,states[st.status]) +section('რეალური მონაცემები',row('შეკვეთები',String(data.orderCount||0))+row('პროდუქტები',String(data.products?.length??'—'))+row('გაყიდვების მთლიანი ღირებულება',pound((a.gross||0)/100))+row('ფასდაკლებები',pound((a.discount||0)/100))+row('საკომისიო',pound((a.commission||0)/100))+row('წმინდა აღრიცხული თანხა',pound((a.net||0)/100))+row('მიწოდებულის წმინდა ღირებულება',pound((a.deliveredNet||0)/100)))+section('სატესტო გადახდების ბალანსი',row('მოლოდინში',pound(Number(f.pending_balance||0)/100))+row('მიწოდებული',pound(Number(f.delivered_balance||0)/100))+row('დაბრუნებული წილი',pound(Number(f.refunded||0)/100))+row('წმინდა საკომისიო',pound(Number(f.commission||0)/100)))+section('ფინანსური ჟურნალი',(data.finance?.journal||[]).map(e=>row(e.kind==='capture'?'სატესტო გადახდა':'სატესტო დაბრუნება',e.order_id+' · '+pound(Number(e.net_pence)/100))).join(''))+'<p>ეს არ არის რეალური გადახდილი თანხა ან ხელმისაწვდომი გასატანი ბალანსი.</p>'+btn('განახლება','local-seller-refresh'));
  }
  return shell('მოდული ჯერ არ არის დაკავშირებული','<p>დაბრუნება, მიმოწერა და რეალური გადარიცხვები ჯერ არ არის ჩართული.</p>');
 }
 async function loadPublic(key){
  if(publicKey===key&&publicData)return;publicKey=key;publicData={loading:true};
  try{const r=await fetch('/api/v1/marketplace/stores'+(key==='all'?'':'/'+encodeURIComponent(key)),{cache:'no-store'});const d=await r.json();if(publicKey===key)publicData=r.ok?d:{error:d.error};}
  catch{if(publicKey===key)publicData={error:'service_unavailable'};}api.render();
 }
 function publicView(single){
  const key=single?(new URLSearchParams(location.hash.split('?')[1]||'').get('id')||'missing'):'all';
  if(publicKey!==key||!publicData){queueMicrotask(()=>loadPublic(key));return shell('მაღაზიები','<p>იტვირთება…</p>',true);}
  if(publicData.loading)return shell('მაღაზიები','<p>იტვირთება…</p>',true);
  if(publicData.error)return shell('მაღაზია ვერ მოიძებნა','<p>მაღაზია არ არის ხელმისაწვდომი.</p>',true);
  if(!single)return shell('მაღაზიები',(window.ShopEasyPublicStore?btn('მაღაზიის რეგისტრაცია','route:store-application'):'')+section('დამტკიცებული მაღაზიები',(publicData.stores||[]).map(x=>row(x.name,x.description,btn('ნახვა','local-seller-public:'+x.id))).join('')||'<div class="se-panel-empty"><img src="/assets/img/brand-bags.png" alt=""><h3>პარტნიორი მაღაზიები ჯერ არ არის</h3><p>დამტკიცებული მაღაზიები აქ გამოჩნდება. მანამდე შეგიძლია ძირითადი კატალოგი დაათვალიერო.</p>'+btn('კატეგორიების ნახვა','route:categories')+'</div>'),true);
  return shell(s(publicData.store.name),'<p>'+s(publicData.store.description)+'</p>'+section('პროდუქტები',(publicData.products||[]).map(p=>row(p.title,pound(p.price)+' · '+p.stock+' ცალი',btn('ნახვა','local-seller-product:'+p.id))).join('')||'<p>პროდუქტები არ არის.</p>'),true);
 }
 const liveDeskPages=new Set(['seller-dashboard','seller-store','seller-products','seller-messages']);
 let deskKey=null,deskData=null,deskLoad=null,deskAt=0;
 const sellerCatalogEndpoint='/api/v1/seller/catalog', sellerPngLimit=2_900_000;
 let sellerReadVersion=0;
 const sellerFresh=()=>Date.now().toString(36)+'-'+(++sellerReadVersion);
 const sellerProductFields=['title','sku','price','oldPrice','stock','categoryId','brandId','weightGrams','description','specText'];
 const catalogStatus={draft:'მონახაზი',active:'გამოქვეყნებული',archived:'არქივში'};
 const catalogErrors={
  seller_not_approved:'კატალოგის მართვა მხოლოდ დამტკიცებულ მაღაზიას შეუძლია.',
  unauthorized:'ხელახლა შედი შენს ანგარიშში.',
  not_found:'პროდუქტი აღარ ჩანს შენი მაღაზიის კატალოგში.',
  product_not_found:'პროდუქტი აღარ ჩანს შენი მაღაზიის კატალოგში.',
  invalid_action:'ეს მოქმედება ახლა მიუწვდომელია.',
  invalid_title:'მიუთითე დასახელება.',
  invalid_sku:'მიუთითე პროდუქტის კოდი (SKU).',
  sku_exists:'ეს პროდუქტის კოდი უკვე გამოიყენება.',
  invalid_price:'შეამოწმე ფასები. ძველი ფასი მიმდინარე ფასზე ნაკლები არ უნდა იყოს.',
  invalid_stock:'მარაგი უნდა იყოს მთელი, არაუარყოფითი რიცხვი.',
  stock_reserved:'მარაგი დაჯავშნილ რაოდენობაზე ნაკლები ვერ იქნება.',
  options_reserved:'ვარიანტები ახლა ვერ შეიცვლება, რადგან რაოდენობა დაჯავშნილია.',
  invalid_category_or_brand:'აირჩიე აქტიური კატეგორია და, თუ მიუთითე, არსებული ბრენდი.',
  invalid_weight:'მიუთითე წონა გრამებში, მთელი დადებითი რიცხვით.',
  invalid_specifications:'შეამოწმე მახასიათებლების ფორმატი.',
  invalid_option_group:'შეამოწმე ვარიანტების ჯგუფები და მნიშვნელობები.',
  invalid_variant:'შეამოწმე ვარიანტების ფასი და მარაგი.',
  invalid_gallery:'აირჩიე 1–20 განსხვავებული PNG ფოტო.',
  image_missing:'არჩეული ფოტო აღარ არის ხელმისაწვდომი.',
  invalid_image:'აირჩიე მხოლოდ შენი ბიბლიოთეკის ფოტო.',
  media_not_owned:'აირჩიე მხოლოდ შენი ბიბლიოთეკის ფოტო.',
  seller_image_unavailable:'ერთ-ერთი ფოტო მიუწვდომელია. შეცვალე იგი შენი ბიბლიოთეკის ფოტოთი.',
  seller_catalog_quota:'მაღაზიამ პროდუქციის დასაშვებ რაოდენობას მიაღწია.',
  seller_media_quota:'ფოტოების ბიბლიოთეკის ლიმიტი ამოიწურა.',
  seller_product_media_conflict:'ერთი ან რამდენიმე ფოტო სხვა მაღაზიას ეკუთვნის. შეცვალე შენი ფოტოთი.',
  seller_listing_state:'ამ სტატუსის პროდუქტზე ეს მოქმედება შეუძლებელია.',
  seller_invalid_catalog_request:'მონაცემების ნაწილი არასწორია. შეამოწმე ველები.',
  variant_limit:'150-ზე მეტი კომბინაცია გამოვიდა. შეამცირე ვარიანტების რაოდენობა.',
  media_in_use:'ფოტო პროდუქტზე გამოიყენება. ჯერ პროდუქტიდან მოხსენი.',
  png_size:'PNG ფაილი უნდა იყოს მაქსიმუმ 2.9 მბ.',
  seller_png_transparency_required:'ფოტოს უნდა ჰქონდეს გამჭვირვალე ფონი. ატვირთე გამჭვირვალე PNG.',
  png_dimensions:'PNG-ის სიგანე და სიმაღლე 2048 პიქსელს არ უნდა აჭარბებდეს.',
  png_interlace_unsupported:'PNG-ის ეს ფორმატი არ იტვირთება. ხელახლა შეინახე სტანდარტულ PNG-ად.',
  invalid_png:'აირჩიე გამართული PNG ფაილი.',
  invalid_publish:'ამ პროდუქტის გამოქვეყნება ვერ მოხერხდა.',
  archived_product:'დაარქივებულ პროდუქტს მხოლოდ დამაარსებელი აღადგენს.',
  try_again_later:'ახლა ვერ შესრულდა. ცოტა ხანში სცადე ხელახლა.'
 };
 const catalogMessage=code=>Object.hasOwn(catalogErrors,code)?catalogErrors[code]:'ცვლილება ვერ შესრულდა. შეამოწმე მონაცემები და სცადე ხელახლა.';
 let catalog=null,catalogActor=null,catalogRequest=null,catalogError='',catalogEdit=null,catalogNotice='',catalogTime=0,catalogFile=null,catalogReading=false;
 let sellerFeedback={};
 const feedbackId=kind=>'seSellerFeedback_'+kind;
 function feedbackMarkup(kind){
  const item=sellerFeedback[kind];
  return '<p id="'+feedbackId(kind)+'" class="se-seller-feedback" data-state="'+s(item?.state||'')+'" aria-live="polite" aria-atomic="true">'+s(item?.message||'')+'</p>';
 }
 function setSellerFeedback(kind,message='',state=''){
  sellerFeedback[kind]={message,state};
  const region=document.getElementById(feedbackId(kind));
  if(region){region.dataset.state=state;region.textContent=message;}
 }
 function fileProblem(file){
  if(!file?.size)return 'ფოტო არ აგირჩევია. აირჩიე გამჭვირვალე PNG და შემდეგ დააჭირე „ატვირთვა“.';
  if(!/\.png$/i.test(file.name)||file.type&&file.type!=='image/png')return 'ეს PNG ფაილი არ არის. JPG/JPEG არ იტვირთება. აირჩიე გამჭვირვალე PNG.';
  return file.size>sellerPngLimit?catalogMessage('png_size'):'';
 }
 const catalogPage=()=>api.state.page==='seller-products';
 function resetCatalog(){
  catalogRequest?.abort();catalogRequest=null;catalog=null;catalogActor=null;catalogEdit=null;catalogError='';catalogNotice='';catalogTime=0;catalogFile=null;catalogReading=false;sellerFeedback={};
 }
 function sellerPhoto(path){
  if(typeof path!=='string'||!/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.png$/i.test(path))return '';
  const indexed=(catalog?.media||[]).find(m=>m.path===path&&!m.archived);
  const localHash=/^media\/([a-f0-9]{64})\.png$/.exec(path)?.[1];
  const preview=localHash&&indexed?.previewUrl;
  const src=preview==='/api/v1/seller/catalog/media?hash='+localHash?preview:'/assets/img/'+path;
  return '<img src="'+s(src)+'" alt="" width="58" height="58" loading="lazy" decoding="async">';
 }
 function catalogButton(label,action,index='',extra=''){
  return '<button type="button" class="se-seller-button '+extra+'" data-act="local-seller-catalog-'+action+(index!==''?':'+s(index):'')+'"'+(catalogRequest?' disabled':'')+'>'+s(label)+'</button>';
 }
 function sellerInput(name,label,value='',attrs=''){
  return '<label><span>'+s(label)+'</span><input id="seSeller_'+s(name)+'" name="'+s(name)+'" value="'+s(value??'')+'" '+attrs+'></label>';
 }
 function sellerSelect(name,label,options,value){
  return '<label><span>'+s(label)+'</span><select id="seSeller_'+s(name)+'" name="'+s(name)+'" required>'+
   '<option value="">აირჩიე</option>'+options.map(([id,text])=>'<option value="'+s(id)+'"'+(String(id)===String(value)?' selected':'')+'>'+s(text)+'</option>').join('')+'</select></label>';
 }
 const sellerMoney='type="number" inputmode="decimal" min="0" max="1000000" step="0.01"';
 const sellerCount='type="number" inputmode="numeric" min="0" max="1000000" step="1"';
 function sellerCategories(){
  const data=catalog?.categories||[],byId=new Map(data.map(c=>[c.id,c]));
  return data.map(c=>{
   let up=c,trail=[],visited=new Set();
   while(up&&!visited.has(up.id)&&trail.length<10){
    visited.add(up.id);trail.unshift(up.title);up=byId.get(up.parent_id||up.parentId);
   }
   return [c.id,trail.join(' › ')];
  });
 }
 function createCatalogEdit(product={}){
  const groups=(Array.isArray(product.optionGroups)?product.optionGroups:[]).map(g=>({...g,valuesText:(g.values||[]).join('\n')}));
  return {id:product.id||'',status:product.status||'draft',title:product.title||'',sku:product.sku||'',price:product.price??'',oldPrice:product.oldPrice??'',stock:product.stock??0,
   weightGrams:product.weightGrams??'',categoryId:product.categoryId||'',brandId:product.brandId||'none',description:product.description||'',
   specText:Object.entries(product.specifications||{}).map(([k,v])=>k+': '+String(v)).join('\n'),
   images:[...new Set((Array.isArray(product.images)&&product.images.length?product.images:[product.image]).filter(Boolean))],
   groups,variants:(Array.isArray(product.variants)?product.variants:[]).map(v=>({...v})),optionsOpen:groups.length>0,mediaOpen:!(product.images?.length||product.image),original:product};
 }
 function captureSellerEdit(){
  const form=document.getElementById('seSellerCatalogForm');
  if(!catalogEdit||!form)return;
  const fd=new FormData(form);
  for(const key of sellerProductFields){const value=fd.get(key);if(value!==null)catalogEdit[key]=String(value);}
  catalogEdit.optionsOpen=form.querySelector('details.se-seller-variants')?.open===true;
  catalogEdit.mediaOpen=form.querySelector('details.se-seller-media')?.open===true;
  for(const [i,g] of catalogEdit.groups.entries()){
   g.label=String(fd.get('groupLabel'+i)??g.label??'');
   g.valuesText=String(fd.get('groupValues'+i)??g.valuesText??'');
  }
  for(const [i,v] of catalogEdit.variants.entries()){
   for(const [f,n] of [['price','variantPrice'],['oldPrice','variantOldPrice'],['stock','variantStock']]){
    const value=fd.get(n+i);if(value!==null)v[f]=String(value);
   }
   const photo=fd.get('variantImage'+i);
   if(photo!==null){
    const value=String(photo);
    if(value)v.images=[value,...(Array.isArray(v.images)?v.images.filter(x=>x!==value):[])];
    else delete v.images;
   }
  }
 }
 function sellerGroupMarkup(g,i){
  return '<div class="se-seller-variant-row">'+sellerInput('groupLabel'+i,'ჯგუფი',g.label,'maxlength="100" placeholder="მაგ. ფერი" required')+
   '<label><span>მნიშვნელობები (თითო ახალ ხაზზე)</span><textarea name="groupValues'+i+'" rows="2" maxlength="8100" placeholder="მაგ. შავი" required>'+s(g.valuesText)+'</textarea></label>'+
   catalogButton('ჯგუფის მოხსნა','remove-group',i,'soft')+'</div>';
 }
 function sellerVariantMarkup(v,i,images){
  const desc=Object.values(v.options||{}).join(' / ');
  const path=v.images?.[0]||'';
  const available=[...new Set([...images,...(path?[path]:[])])];
  return '<div class="se-seller-variant-row"><b>'+s(desc)+'</b>'+
   sellerInput('variantPrice'+i,'ფასი (£)',v.price,sellerMoney+' required')+
   sellerInput('variantOldPrice'+i,'ძველი ფასი (£), სურვილისამებრ',v.oldPrice,sellerMoney)+
   sellerInput('variantStock'+i,'მარაგი',v.stock,sellerCount+' required')+
   (available.length?'<label><span>ვარიანტის მთავარი ფოტო (სურვილისამებრ)</span><select name="variantImage'+i+'"><option value="">პროდუქტის ფოტო</option>'+
    available.map((url,n)=>'<option value="'+s(url)+'"'+(url===path?' selected':'')+'>ფოტო '+(n+1)+'</option>').join('')+'</select></label>':'')+'</div>';
 }
 function sellerGallery(x){
  const list=x.images.map((path,i)=>'<li>'+sellerPhoto(path)+'<span>'+(i?'ფოტო '+(i+1):'მთავარი ფოტო')+'</span>'+
   (i?catalogButton('მთავარ ფოტოდ','primary-photo',i,'soft'):'')+catalogButton('მოხსნა','remove-photo',i,'soft')+'</li>').join('');
  return '<section class="se-seller-gallery"><h3>პროდუქტის ფოტოები</h3><p>აირჩიე მთავარი ფოტო და სურვილისამებრ დაამატე სხვა ხედები.</p>'+
   (list?'<ul>'+list+'</ul>':'<p>ფოტო ჯერ არ არის არჩეული.</p>')+'</section>';
 }
 function sellerMedia(x){
  const files=(catalog?.media||[]).filter(f=>!f.archived&&typeof f.path==='string');
  return '<details class="se-seller-media"'+(x?.mediaOpen||catalogFile?' open':'')+'><summary>ჩემი ფოტოები</summary>'+
   '<div class="se-seller-upload"><label><span>ატვირთე გამჭვირვალე PNG (მაქს. 2.9 მბ)</span><input id="seSellerUploadFile" type="file" accept=".png,image/png" aria-describedby="seSellerFeedback_upload"'+(catalogRequest?' disabled':'')+'></label>'+
   catalogButton('ატვირთვა','upload')+'</div>'+feedbackMarkup('upload')+
   (files.length?'<ul>'+files.map((f,i)=>'<li>'+sellerPhoto(f.path)+'<span>'+s(f.filename||'PNG ფოტო')+'</span>'+
    (x&&!x.images.includes(f.path)?catalogButton('ფოტოს დამატება','choose-photo',i,'soft'):'')+
    (!x&&/^[a-f0-9]{64}$/.test(f.hash||'')?catalogButton('არქივში გადატანა','archive-photo',i,'soft'):'')+'</li>').join('')+'</ul>':
    '<p>შენ მიერ ატვირთული ფოტოები აქ გამოჩნდება.</p>')+
   (!x&&(catalog.media||[]).some(f=>f.archived)?'<details><summary>ფოტოების არქივი</summary><ul>'+catalog.media.filter(f=>f.archived&&/^[a-f0-9]{64}$/.test(f.hash||'')).map(f=>'<li><span>'+s(f.filename||'PNG ფოტო')+'</span>'+catalogButton('აღდგენა','restore-photo',f.hash,'soft')+'</li>').join('')+'</ul></details>':'')+'</details>';
 }
 function sellerCatalogForm(x){
  return '<form id="seSellerCatalogForm" class="se-seller-editor"><header><div><h2>'+s(x.id?'პროდუქტის რედაქტირება':'ახალი პროდუქტი')+'</h2>'+
   '<p>'+s(x.id?(catalogStatus[x.status]||''):'ახალი პროდუქტი პირველად ინახება მონახაზად.')+'</p></div>'+
   catalogButton('გაუქმება','close','','soft')+'</header>'+
   (x.id?'<small>პროდუქტის ID: '+s(x.id)+'</small>':'')+
   sellerInput('title','დასახელება',x.title,'required maxlength="160"')+
   sellerInput('sku','პროდუქტის კოდი (SKU)',x.sku,'required maxlength="160"')+
   '<div class="se-seller-fieldpair">'+sellerInput('price','ფასი (£)',x.price,sellerMoney+' required')+
   sellerInput('oldPrice','ძველი ფასი (£), სურვილისამებრ',x.oldPrice,sellerMoney)+'</div>'+
   '<div class="se-seller-fieldpair">'+sellerInput('stock','სრული მარაგი (ცალი)',x.stock,sellerCount+' required')+
   sellerInput('weightGrams','წონა (გრამი), სურვილისამებრ',x.weightGrams,'type="number" inputmode="numeric" min="1" max="10000000" step="1"')+'</div>'+
   sellerSelect('categoryId','კატეგორია',sellerCategories(),x.categoryId)+
   sellerSelect('brandId','ბრენდი (სურვილისამებრ)',[['none','ბრენდის გარეშე'],...(catalog?.brands||[]).map(b=>[b.id,b.name||b.title])],x.brandId||'none')+
   '<label><span>აღწერა (სურვილისამებრ)</span><textarea name="description" rows="3" maxlength="2000">'+s(x.description)+'</textarea></label>'+
   '<label><span>მახასიათებლები (სურვილისამებრ)</span><textarea name="specText" aria-describedby="seSellerSpecHelp" rows="3" maxlength="9600" placeholder="მაგ. მასალა: ბამბა">'+s(x.specText)+'</textarea><small id="seSellerSpecHelp">შეგიძლია ცარიელი დატოვო, ან თითო ხაზზე ჩაწერო ფორმატით „მასალა: ბამბა“.</small></label>'+
   sellerGallery(x)+sellerMedia(x)+
   '<details class="se-seller-variants"'+(x.optionsOpen?' open':'')+'><summary>ვარიანტები და მათი მარაგი</summary>'+
   '<p>მაგალითად, ფერი და ზომა. ჯგუფების შეცვლის შემდეგ შექმენი კომბინაციები.</p>'+
   x.groups.map(sellerGroupMarkup).join('')+
   '<div class="se-seller-actions">'+catalogButton('ჯგუფის დამატება','add-group','','soft')+catalogButton('კომბინაციების შექმნა','build-variants','','soft')+'</div>'+
   x.variants.map((v,i)=>sellerVariantMarkup(v,i,x.images)).join('')+'</details>'+
   feedbackMarkup('save')+'<button type="submit" class="se-seller-button primary" aria-describedby="seSellerFeedback_save"'+(catalogRequest?' disabled':'')+'>'+
   (x.id?'ცვლილებების შენახვა':'მონახაზის შენახვა')+'</button></form>';
 }
 function sellerProductCards(list){
  if(!list.length)return '<p class="se-seller-panel">შენს მაღაზიაში პროდუქტები ჯერ არ არის. დასაწყებად შექმენი მონახაზი.</p>';
  return '<ul class="se-seller-products">'+list.map(p=>'<li><div class="se-seller-product-head">'+sellerPhoto(p.image||p.images?.[0])+
   '<div><h3>'+s(p.title)+'</h3><p>'+s(p.sku||'')+' · '+s(pound(p.price))+' · მარაგი: '+s(p.stock??0)+'</p>'+
   '<span class="se-seller-status" data-status="'+s(p.status)+'">'+s(catalogStatus[p.status]||'')+'</span></div></div>'+
   (p.status==='archived'?'<p>არქივშია. აღდგენა მხოლოდ დამაარსებელს შეუძლია.</p>':
    '<div class="se-seller-actions">'+catalogButton('რედაქტირება','edit',p.id,'soft')+
    (p.status==='draft'?catalogButton('გამოქვეყნება','publish',p.id,'primary'):catalogButton('საჯარო გვერდი','view',p.id,'soft'))+
    catalogButton('არქივში გადატანა','archive',p.id,'soft')+'</div>'+
    '<details class="se-seller-quick-stock"><summary>მარაგის სწრაფი შეცვლა</summary><form class="seSellerQuickStockForm" data-product-id="'+s(p.id)+'">'+
    '<label><span>სრული მარაგი</span><input name="stock" aria-label="'+s(p.title)+' — სრული მარაგი" type="number" inputmode="numeric" min="0" max="1000000" step="1" value="'+s(p.stock??0)+'" required></label>'+
    '<button type="submit" class="se-seller-button soft"'+(catalogRequest?' disabled':'')+'>მარაგის შენახვა</button></form></details>')+'</li>').join('')+'</ul>';
 }
 function sellerCatalogPanel(){
  const actor=api.state.localUserId;
  if((!catalog||catalogActor!==actor)&&!catalogRequest&&!catalogError)queueMicrotask(()=>readSellerCatalog());
  const toolbar='<div class="se-seller-actions">'+btn('ჩემი მაღაზია','route:seller-dashboard')+btn('ყიდვის ჩატები','route:purchase-chats')+(!catalogEdit&&catalog?catalogButton('განახლება','reload','','soft'):'')+'</div>';
  if(!catalog||catalogActor!==actor)return toolbar+(catalogError?'<p role="alert">'+s(catalogMessage(catalogError))+'</p>'+catalogButton('ხელახლა ცდა','reload'):'<p role="status">პროდუქტები იტვირთება…</p>');
  return '<div class="se-seller-catalog">'+toolbar+(catalogError?'<p class="se-seller-warning" role="alert">'+s(catalogMessage(catalogError))+'</p>':'')+
   (catalogNotice?'<p class="se-seller-success" role="status">'+s(catalogNotice)+'</p>':'')+
   (catalogEdit?sellerCatalogForm(catalogEdit):
    '<div class="se-seller-catalog-title"><h2>ჩემი პროდუქტები</h2>'+catalogButton('ახალი პროდუქტი','new','','primary')+'</div>'+
    (!catalog.categories.length?'<p>პროდუქტის დამატებამდე დამაარსებელმა უნდა დაამატოს აქტიური კატეგორია.</p>':'')+
    (catalog.hasMore?'<p>ნაჩვენებია ბოლო 250 პროდუქტი.</p>':'')+sellerProductCards(catalog.products)+sellerMedia(null))+'</div>';
 }
 async function catalogCall(body){
  if(catalogRequest||!api.state.localUserId||deskData?.store?.status!=='approved')return null;
  const actor=api.state.localUserId,control=new AbortController();
  catalogRequest=control;
  const timeout=setTimeout(()=>control.abort(),15_000);
  try{
   const r=await fetch(sellerCatalogEndpoint+(body?'':'?fresh='+sellerFresh()),{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:control.signal,
    ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
   const result=await r.json().catch(()=>({}));
   if(catalogRequest!==control||api.state.localUserId!==actor)return null;
   if(!r.ok)throw Error(result.error||(r.status===401?'unauthorized':'request_failed'));
   if(!['products','categories','brands','media'].every(k=>Array.isArray(result[k])))throw Error('request_failed');
   catalog=result;catalogActor=actor;catalogTime=Date.now();catalogError='';return result;
  }catch(e){
   if(catalogRequest===control&&api.state.localUserId===actor){
    catalogError=e.message;
    if(['seller_not_approved','unauthorized','forbidden'].includes(catalogError)){
     catalog=null;catalogActor=null;catalogEdit=null;loadDesk(true);
    }
   }
   return null;
  }finally{clearTimeout(timeout);if(catalogRequest===control)catalogRequest=null;}
 }
 async function readSellerCatalog(force=false){
  if(!force&&catalogActor===api.state.localUserId&&Date.now()-catalogTime<30_000)return;
  await catalogCall();if(catalogPage())api.render();
 }
 const sellerNumber=(value,max=1_000_000)=>String(value??'').trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=max?Number(value):null;
 function cleanSellerGroups(entries){
  return entries.map(g=>{
   const label=g.label.trim(),values=g.valuesText.split('\n').map(v=>v.trim()).filter(Boolean);
   if(!label||values.length<1||values.length>100||new Set(values).size!==values.length||values.some(v=>v.length>80||['__proto__','prototype','constructor'].includes(v)))throw Error('invalid_option_group');
   const out={id:g.id,label,values};
   for(const f of ['priceDeltaByValue','stockByValue','imagesByValue'])if(g[f])out[f]=Object.fromEntries(Object.entries(g[f]).filter(([v])=>values.includes(v)));
   if(g.unavailableValues)out.unavailableValues=g.unavailableValues.filter(v=>values.includes(v));
   return out;
  });
 }
 const variantIdentity=(groups,options)=>JSON.stringify(groups.map(g=>options?.[g.id]));
 function buildSellerVariants(x){
  const groups=cleanSellerGroups(x.groups);
  if(!groups.length){x.variants=[];return;}
  if(groups.reduce((a,g)=>a*g.values.length,1)>150)throw Error('variant_limit');
  let combinations=[{}];
  for(const g of groups)combinations=combinations.flatMap(row=>g.values.map(value=>({...row,[g.id]:value})));
  const old=new Map(x.variants.map(v=>[variantIdentity(groups,v.options),v]));
  x.variants=combinations.map(options=>{const previous=old.get(variantIdentity(groups,options));return previous?{...previous,options}:{options,price:x.price,oldPrice:x.oldPrice,stock:0};});
 }
 function sellerCanonical(value){
  if(Array.isArray(value))return value.map(sellerCanonical);
  if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,sellerCanonical(value[key])]));
  return value;
 }
 function sellerPayload(x){
  const price=sellerNumber(x.price),oldPrice=x.oldPrice===''?price:sellerNumber(x.oldPrice),stock=sellerNumber(x.stock);
  if(price===null||oldPrice===null||oldPrice<price)throw Error('invalid_price');
  if(stock===null||!Number.isInteger(stock))throw Error('invalid_stock');
  if(!x.images.length||x.images.length>20)throw Error('invalid_gallery');
  const weightGrams=x.weightGrams===''?null:sellerNumber(x.weightGrams,10_000_000);
  if(x.weightGrams!==''&&(!Number.isInteger(weightGrams)||weightGrams<1))throw Error('invalid_weight');
  const specifications=Object.create(null),used=new Set();
  for(const line of x.specText.split('\n').map(l=>l.trim()).filter(Boolean)){
   const index=line.indexOf(':'),key=line.slice(0,index).trim(),value=line.slice(index+1).trim(),norm=key.toLocaleLowerCase();
   if(index<1||!key||key.length>60||!value||value.length>250||used.has(norm)||used.size>=30||['__proto__','constructor','prototype'].includes(norm))throw Error('invalid_specifications');
   used.add(norm);specifications[key]=value;
  }
  const optionGroups=cleanSellerGroups(x.groups);
  const variants=x.variants.map(v=>{
   const amount=sellerNumber(v.price),previous=v.oldPrice===''||v.oldPrice==null?amount:sellerNumber(v.oldPrice),count=sellerNumber(v.stock);
   if(Object.keys(v.options||{}).length!==optionGroups.length||!optionGroups.length||optionGroups.some(g=>!g.values.includes(v.options?.[g.id]))||
    amount===null||previous===null||previous<amount||!Number.isInteger(count)||count===null)throw Error('invalid_variant');
   return {options:v.options,price:amount,oldPrice:previous,stock:count,...(v.images?.length?{images:v.images}:{})};
  });
  const cleanOriginal=(x.original.variants||[]).map(v=>({options:v.options,price:v.price,oldPrice:v.oldPrice??v.price,stock:v.stock,...(v.images?.length?{images:v.images}:{})}));
  const same=(a,b)=>JSON.stringify(sellerCanonical(a))===JSON.stringify(sellerCanonical(b));
  const optionsChanged=!same(optionGroups,x.original.optionGroups||[])||!same(variants,cleanOriginal);
  if(optionsChanged&&optionGroups.length&&!variants.length)throw Error('invalid_variant');
  if(!x.title.trim()||!x.sku.trim())throw Error(!x.title.trim()?'invalid_title':'invalid_sku');
  return {...(x.id?{id:x.id}:{}),title:x.title.trim(),sku:x.sku.trim(),price,oldPrice,stock,categoryId:x.categoryId,brandId:x.brandId==='none'?null:x.brandId,images:x.images,description:x.description,weightGrams,specifications,
   ...(optionsChanged?{optionGroups,variants}:{})};
 }
 async function sellerMutation(entity,action,data,success,feedback){
  catalogError='';catalogNotice='';
  const actor=api.state.localUserId;
  const promise=catalogCall({entity,action,data});
  if(catalogPage())api.render();
  const result=await promise;
  if(actor!==api.state.localUserId)return;
  if(result){if(typeof success==='function')success(result);else if(success)catalogNotice=success;}
  else if(feedback&&catalogPage())setSellerFeedback(feedback,catalogMessage(catalogError),'error');
  if(catalogPage())api.render();
  if(result&&entity==='product')api.reloadLocalCatalog?.().catch(()=>{});
 }
 function fileAsPng(file){
  return new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(String(reader.result||'').split(',')[1]||'');
   reader.onerror=()=>reject(Error('invalid_png'));reader.readAsDataURL(file);
  });
 }
 async function handleSellerCatalog(action,arg){
  if(catalogRequest||catalogReading||!catalogPage())return;
  captureSellerEdit();
  catalogError='';catalogNotice='';
  if(action==='reload'){await readSellerCatalog(true);return;}
  if(!catalog||catalogActor!==api.state.localUserId)return;
  const x=catalogEdit,product=catalog.products.find(p=>p.id===arg),files=catalog.media.filter(f=>!f.archived&&typeof f.path==='string');
  if(action==='new'){sellerFeedback={};catalogFile=null;catalogEdit=createCatalogEdit();api.render();document.getElementById('seSeller_title')?.focus();return;}
  if(action==='edit'&&product&&product.status!=='archived'){sellerFeedback={};catalogFile=null;catalogEdit=createCatalogEdit(product);api.render();document.getElementById('seSeller_title')?.focus();return;}
  if(action==='close'){sellerFeedback={};catalogFile=null;catalogEdit=null;api.render();return;}
  if(action==='view'&&product?.status==='active'){try{await api.reloadLocalCatalog?.();api.go('detail?id='+encodeURIComponent(product.id));}catch{api.toast('პროდუქტის ჩატვირთვა ვერ მოხერხდა');}return;}
  if(action==='publish'&&product?.status==='draft'){
   if(!confirm('გამოვაქვეყნოთ ეს პროდუქტი? ის საჯარო მაღაზიაში გამოჩნდება.'))return;
   await sellerMutation('product','publish',{id:product.id},'პროდუქტი გამოქვეყნდა.');return;
  }
  if(action==='archive'&&product&&product.status!=='archived'){
   if(!confirm('გადავიტანოთ პროდუქტი არქივში? საიტიდან მოიხსნება და მხოლოდ დამაარსებელი შეძლებს აღდგენას.'))return;
   await sellerMutation('product','archive',{id:product.id},'პროდუქტი არქივში გადავიდა.');return;
  }
  if(action==='upload'){
   const field=document.getElementById('seSellerUploadFile'),file=field?.files?.[0]||catalogFile,actor=api.state.localUserId;
   const invalid=fileProblem(file);
   if(invalid){catalogFile=null;if(field)field.value='';setSellerFeedback('upload',invalid,'error');return;}
   setSellerFeedback('upload','ფოტო იტვირთება…','working');
   try{
    catalogReading=true;
    const base64=await fileAsPng(file);
    if(actor!==api.state.localUserId||!catalogPage())return;
    if(!base64)throw Error('invalid_png');
    await sellerMutation('media','upload',{filename:file.name,base64},result=>{
     const fresh=result.uploadedMedia?.path||result.media.find(f=>f.hash===result.uploadedHash)?.path;
     catalogFile=null;
     if(catalogEdit===x&&x&&fresh&&result.media.some(f=>!f.archived&&f.path===fresh)&&!catalogEdit.images.includes(fresh)&&catalogEdit.images.length<20)catalogEdit.images.push(fresh);
     setSellerFeedback('upload',fresh&&catalogEdit?.images.includes(fresh)?'ფოტო აიტვირთა და პროდუქტს დაემატა.':'ფოტო აიტვირთა. მას „ჩემი ფოტოებიდან“ აირჩევ.','success');
     if(catalogEdit?.images.length)setSellerFeedback('save');
    },'upload');
   }catch{setSellerFeedback('upload',catalogMessage('invalid_png'),'error');}
   finally{catalogReading=false;}
   return;
  }
  if(action==='restore-photo'&&!x&&catalog.media.some(f=>f.archived&&f.hash===arg)){
   await sellerMutation('media','archive',{hash:arg,archived:false},'ფოტო აღდგენილია.');return;
  }
  if(action==='archive-photo'&&!x&&files[Number(arg)]?.hash){
   if(!confirm('ფოტო გადავიტანოთ არქივში?'))return;
   await sellerMutation('media','archive',{hash:files[Number(arg)].hash,archived:true},'ფოტო არქივში გადავიდა.');return;
  }
  if(!x)return;
  const i=Number(arg),validIndex=Number.isInteger(i)&&i>=0;
  if(action==='choose-photo'&&validIndex&&files[i]&&!x.images.includes(files[i].path)){
   if(x.images.length>=20)catalogError='invalid_gallery';else x.images.push(files[i].path);
  }else if(action==='remove-photo'&&validIndex&&x.images[i]){
   const [removed]=x.images.splice(i,1);
   for(const v of x.variants)if(v.images?.includes(removed)){v.images=v.images.filter(p=>p!==removed);if(!v.images.length)delete v.images;}
  }else if(action==='primary-photo'&&validIndex&&x.images[i])x.images.unshift(...x.images.splice(i,1));
  else if(action==='add-group'&&x.groups.length<20){
   x.groups.push({id:'group-'+(crypto.randomUUID?.()||Date.now().toString(36)),label:'',valuesText:''});x.optionsOpen=true;
  }else if(action==='remove-group'&&validIndex&&x.groups[i]){
   x.groups.splice(i,1);
   // All remaining combinations must explicitly be regenerated for the new group structure.
   x.variants=[];
  }else if(action==='build-variants'){
   try{buildSellerVariants(x);catalogNotice='კომბინაციები შეიქმნა. შეავსე ფასი და მარაგი.';}
   catch(e){catalogError=e.message;}
  }
  api.render();
 }
 function loadDesk(force=false){
  const key=api.state.localUserId;
  if(!key||deskLoad||(!force&&deskKey===key&&Date.now()-deskAt<5_000))return;
  deskKey=key;deskAt=Date.now();
  const controller=new AbortController();deskLoad=controller;
  const timeout=setTimeout(()=>controller.abort(),10000);
  (async()=>{
   try{
    const code=(await fetch('/api/v1/seller/status?userId='+encodeURIComponent(key)+'&fresh='+sellerFresh(),{cache:'no-store',credentials:'same-origin',signal:controller.signal}));
    if(!code.ok)throw Error('store_status');
    const result=await code.json();
    if(!Object.hasOwn(result,'store')||(result.store!==null&&!['pending','approved','rejected','suspended'].includes(result.store?.status)))throw Error('store_status');
    const {store}=result;
    if(deskLoad===controller&&api.state.localUserId===key){
     if(store?.status!=='approved')resetCatalog();
     deskData={store};
    }
   }catch{if(deskLoad===controller&&api.state.localUserId===key)deskData={error:true};}
   finally{clearTimeout(timeout);if(deskLoad===controller){deskLoad=null;if(liveDeskPages.has(api.state.page))api.render();}}
  })();
 }
 function liveSellerDesk(page){
  const wrap=(h,body)=>'<main class="screen p4-screen se-account-page has-nav"><div class="se-account-toolbar">'+btn('პროფილი','route:profile')+'<span>ShopEasy</span></div><header class="se-account-intro"><div><p>გამყიდველის სივრცე</p><h1>'+s(h)+'</h1></div></header>'+body+'</main>';
  if(window.ShopEasyAccountLoading)return wrap('ჩემი მაღაზია','<p role="status">ანგარიში მოწმდება…</p>');
  if(!api.state.localUserId)return wrap('ჩემი მაღაზია','<p>შედი შენს ანგარიშში.</p>'+btn('შესვლა','route:login'));
  if(!deskData||deskKey!==api.state.localUserId){queueMicrotask(()=>loadDesk());return wrap('ჩემი მაღაზია','<p role="status">მაღაზია იტვირთება…</p>');}
  if(deskData.error)return wrap('ჩემი მაღაზია','<p role="alert">მაღაზიის მონაცემები ვერ ჩაიტვირთა.</p>'+btn('ხელახლა ცდა','local-seller-live-refresh'));
  const {store}=deskData;
  if(page==='seller-messages')return wrap('ყიდვის ჩატები','<p>ნახე მიმოწერები, რომლებშიც მონაწილეობ.</p>'+btn('მიმოწერების გახსნა','route:purchase-chats'));
  if(store?.status!=='approved')return wrap('ჩემი მაღაზია','<p role="status">'+s(states[store?.status]||'ამ ანგარიშზე მაღაზიის განაცხადი ვერ მოიძებნა.')+'</p><div class="se-account-actions">'+btn('სტატუსის განახლება','local-seller-live-refresh')+btn('მაღაზიის განაცხადი','route:store-application')+'</div>');
  if(page==='seller-products')return wrap('პროდუქტების მართვა',sellerCatalogPanel());
  return wrap(store.name,'<div class="se-account-actions">'+btn('პროდუქტების მართვა','route:seller-products')+btn('ყიდვის ჩატები','route:purchase-chats')+btn('საჯარო მაღაზია','local-seller-public:'+store.id)+btn('განახლება','local-seller-live-refresh')+'</div>'+
   '<p>დაამატე და მართე შენი მაღაზიის პროდუქცია. ახალი ნივთი საჯარო გახდება მხოლოდ გამოქვეყნების შემდეგ.</p>');
 }
 for(const k of Object.keys(api.views).filter(k=>k.startsWith('seller-'))){const old=api.views[k];api.views[k]=()=>window.ShopEasyPublicStore&&liveDeskPages.has(k)?liveSellerDesk(k):window.ShopEasyLocalBackend?view(k):old();}
 api.views.marketplace=()=>publicView(false);api.views['marketplace-store']=()=>publicView(true);
 document.addEventListener('click',e=>{
  const act=e.target.closest('[data-act]')?.dataset.act||'';if(!window.ShopEasyLocalBackend||!act.startsWith('local-seller-'))return;
  e.preventDefault();e.stopImmediatePropagation();const [a,id]=act.split(':');
  if(a.startsWith('local-seller-catalog-')){void handleSellerCatalog(a.slice('local-seller-catalog-'.length),id);return;}
  if(a==='local-seller-product'){api.reloadLocalCatalog().then(()=>{api.go('detail?id='+encodeURIComponent(id));}).catch(()=>api.toast('პროდუქტის ჩატვირთვა ვერ მოხერხდა'));return;}
  if(a==='local-seller-public'){publicData=null;location.hash='/marketplace-store?id='+encodeURIComponent(id);return;}
  if(busy)return;
  if(a==='local-seller-live-refresh'){loadDesk(true);return;}
  if(a==='local-seller-refresh'){error='';refresh();}
  if(a==='local-seller-close'){edit=null;api.render();}
  if(a==='local-seller-edit'){edit=(data?.products||[]).find(p=>p.id===id)||{};api.render();}
  if(a==='local-seller-archive'&&confirm('პროდუქტი გადავიტანოთ არქივში?'))refresh({entity:'product',action:'archive',data:{id}});
 },true);
 function liveSellerField(target){
  if(!catalogEdit||target.form?.id!=='seSellerCatalogForm')return;
  const name=target.name;
  if(sellerProductFields.includes(name)){catalogEdit[name]=target.value;return;}
  const group=/^group(Label|Values)(\d+)$/.exec(name);
  if(group){
   const row=catalogEdit.groups[Number(group[2])];
   if(row)row[group[1]==='Label'?'label':'valuesText']=target.value;
   return;
  }
  const variant=/^variant(Price|OldPrice|Stock|Image)(\d+)$/.exec(name);
  if(!variant)return;
  const row=catalogEdit.variants[Number(variant[2])];
  if(!row)return;
  if(variant[1]!=='Image'){const key=variant[1].charAt(0).toLowerCase()+variant[1].slice(1);row[key]=target.value;}
  else if(target.value)row.images=[target.value,...(row.images||[]).filter(v=>v!==target.value)];
  else delete row.images;
 }
 document.addEventListener('input',e=>liveSellerField(e.target));
 document.addEventListener('change',e=>{
  if(e.target.id==='seSellerUploadFile'){
   const f=e.target.files?.[0];
   if(!f){catalogFile=null;setSellerFeedback('upload');return;}
   const problem=fileProblem(f);
   if(problem){catalogFile=null;e.target.value='';setSellerFeedback('upload',problem,'error');return;}
   catalogFile=f;setSellerFeedback('upload','არჩეულია: '+f.name+' · დააჭირე „ატვირთვა“.','working');
  }else liveSellerField(e.target);
 });
 document.addEventListener('toggle',e=>{
  if(!catalogEdit||!e.target.isConnected||!e.target.closest('#seSellerCatalogForm'))return;
  if(e.target.matches('details.se-seller-variants'))catalogEdit.optionsOpen=e.target.open;
  if(e.target.matches('details.se-seller-media'))catalogEdit.mediaOpen=e.target.open;
 },true);
 document.addEventListener('invalid',e=>{
  if(e.target.form?.id!=='seSellerCatalogForm')return;
  const name=e.target.closest('label')?.querySelector('span')?.textContent?.trim();
  setSellerFeedback('save',name?'შეამოწმე ველი: '+name+'.':'შეავსე სავალდებულო ველები.','error');
 },true);
 document.addEventListener('submit',e=>{
  if(e.target.matches('form.seSellerQuickStockForm')){
   e.preventDefault();e.stopImmediatePropagation();
   if(catalogRequest||catalogReading||!catalogPage()||!catalog||catalogActor!==api.state.localUserId)return;
   const product=catalog.products.find(x=>x.id===e.target.dataset.productId&&x.status!=='archived');
   if(!product)return;
   const stock=sellerNumber(new FormData(e.target).get('stock'));
   if(!Number.isInteger(stock)||stock===null){catalogError='invalid_stock';api.render();return;}
   void sellerMutation('product','stock',{id:product.id,stock},'მარაგი განახლდა.');return;
  }
  if(e.target.id==='seSellerCatalogForm'){
   e.preventDefault();e.stopImmediatePropagation();if(catalogRequest||catalogReading||!catalogEdit||!catalogPage())return;
   captureSellerEdit();
   try{
    const existing=Boolean(catalogEdit.id),payload=sellerPayload(catalogEdit);
    setSellerFeedback('save','მონაცემები ინახება…','working');
    void sellerMutation('product','save',payload,()=>{sellerFeedback={};catalogFile=null;catalogEdit=null;catalogNotice=existing?'ცვლილებები შენახულია.':'პროდუქტი მონახაზად შეინახა.';},'save');
   }catch(error){
    const message={invalid_gallery:'ჯერ ატვირთე გამჭვირვალე PNG და დაამატე პროდუქტის ფოტოებში.',invalid_specifications:'მახასიათებლები დატოვე ცარიელი ან ჩაწერე ფორმატით „მასალა: ბამბა“ (თითო ხაზზე).'};
    setSellerFeedback('save',message[error.message]||catalogMessage(error.message),'error');
   }
   return;
  }
  const id=e.target.getAttribute('id');if(!window.ShopEasyLocalBackend||!['sellerStoreForm','sellerProductForm'].includes(id))return;
  e.preventDefault();e.stopImmediatePropagation();if(busy)return;
  const d=Object.fromEntries(new FormData(e.target));
  if(id==='sellerStoreForm'){refresh({entity:'store',action:'apply',data:d});return;}
  try{for(const k of ['price','oldPrice','stock'])d[k]=Number(d[k]);for(const k of ['images','optionGroups','variants'])d[k]=JSON.parse(d[k]);d.image=d.images[0];if(edit?.id&&JSON.stringify(d.optionGroups)===JSON.stringify(edit.optionGroups||[])&&JSON.stringify(d.variants)===JSON.stringify(edit.variants||[])){delete d.optionGroups;delete d.variants;}refresh({entity:'product',action:'save',data:d});}catch{api.toast('შეამოწმე JSON ველები');}
 },true);
 window.addEventListener('eshop-account-changed',()=>{data=null;owner=null;edit=null;error='';deskLoad?.abort();deskLoad=null;deskKey=null;deskData=null;deskAt=0;resetCatalog();});
 window.addEventListener('focus',()=>{
  if(!window.ShopEasyPublicStore||!liveDeskPages.has(api.state.page))return;
  loadDesk();
  if(catalogPage()&&deskData?.store?.status==='approved'&&catalog&&!catalogEdit&&!catalogRequest)void readSellerCatalog();
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&window.ShopEasyPublicStore&&liveDeskPages.has(api.state.page))loadDesk();});
 window.addEventListener('hashchange',()=>{edit=null;if(window.ShopEasyPublicStore&&liveDeskPages.has(location.hash.replace(/^#\/?/,'').split('?')[0]))loadDesk();if(!window.ShopEasyPublicStore&&location.hash.includes('seller-')&&api.state.localUserId&&!busy){data=null;error='';refresh();}if(location.hash==='#/marketplace'){publicKey='';publicData=null;api.render();}});
})();