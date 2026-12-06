(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const {safe:s,pound}=api;
 const cardOrders=()=>window.ShopEasyStripeOrdersOnly===true;
 const cardOrderRoute='route:demo-seller-orders';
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
   return shell('პროდუქტები და მარაგები',btn('ახალი პროდუქტი','local-seller-edit')+(edit?productForm(edit):'')+section('ჩემი პროდუქტები',(data.products||[]).map(p=>row(p.title,p.sku+' · '+pound(p.price,p.currency)+' · სრული '+p.stock+' · დაჯავშნილი '+p.reserved+' · '+p.status,btn('რედაქტირება','local-seller-edit:'+p.id)+(p.status==='archived'?'':btn('არქივი','local-seller-archive:'+p.id)))).join('')));
  }
  if(page==='seller-orders'||page==='seller-order-detail')return shell('ჩემი შეკვეთები',section('მხოლოდ საკუთარი პროდუქტის ხაზები',(data.orders||[]).map(o=>row(o.title,o.id+' · '+states[o.status]+' · '+o.quantity+' ცალი · '+pound(Number(o.gross_pence)/100)+' · საკომისიო '+pound(Number(o.commission_pence)/100)+' · წმინდა '+pound((Number(o.gross_pence)-Number(o.discount_pence)-Number(o.commission_pence))/100))).join('')||'<p>შეკვეთები არ არის.</p>')+btn('განახლება','local-seller-refresh'));
  if(['seller-dashboard','seller-finances','seller-commissions','seller-analytics'].includes(page)){
   const a=data.stats||{},f=data.finance?.totals||{};
   return shell('გაყიდვების აღრიცხვა',row(st.name,states[st.status]) +section('რეალური მონაცემები',row('შეკვეთები',String(data.orderCount||0))+row('პროდუქტები',String(data.products?.length??'—'))+row('გაყიდვების მთლიანი ღირებულება',pound((a.gross||0)/100))+row('ფასდაკლებები',pound((a.discount||0)/100))+row('საკომისიო',pound((a.commission||0)/100))+row('წმინდა აღრიცხული თანხა',pound((a.net||0)/100))+row('მიწოდებულის წმინდა ღირებულება',pound((a.deliveredNet||0)/100)))+section('სატესტო გადახდების ბალანსი',row('მოლოდინში',pound(Number(f.pending_balance||0)/100))+row('მიწოდებული',pound(Number(f.delivered_balance||0)/100))+row('დაბრუნებული წილი',pound(Number(f.refunded||0)/100))+row('წმინდა საკომისიო',pound(Number(f.commission||0)/100)))+section('ფინანსური ჟურნალი',(data.finance?.journal||[]).map(e=>row(e.kind==='capture'?'სატესტო გადახდა':'სატესტო დაბრუნება',e.order_id+' · '+pound(Number(e.net_pence)/100))).join(''))+'<p>ეს არ არის რეალური გადახდილი თანხა ან ხელმისაწვდომი გასატანი ბალანსი.</p>'+btn('განახლება','local-seller-refresh'));
  }
  return shell('მოდული ჯერ არ არის დაკავშირებული','<p>დაბრუნება, მიმოწერა და რეალური გადარიცხვები ჯერ არ არის ჩართული.</p>');
 }
 const publicStoreLink=id=>'#/marketplace-store?id='+encodeURIComponent(id);
 const storeArt='<img class="se-command-hero-image" src="/assets/img/workspace-store-v1.png" width="384" height="384" alt="" decoding="async">';
 const storeButton=(name,route,primary=false)=>'<a class="se-command-button"'+(primary?' data-kind="primary"':'')+' href="'+s(route)+'">'+s(name)+'</a>';
 const publicStoreShell=body=>'<main class="screen has-nav se-command-center se-market-showroom"><div class="se-command-wrap">'+body+'</div></main>';
 const publicStoreHeader=(name,description='',back='home',approved=false)=>
  '<header class="se-command-hero se-illustrated-hero se-shop-hero se-market-hero"><div class="se-command-hero-copy">'+
   btn('← უკან','back:'+back)+'<span class="se-command-eyebrow">EasyShop · '+(approved?'საჯარო ვიტრინა':'მაღაზიები')+'</span>'+
   '<h1>'+s(name)+'</h1>'+(approved?'<span class="se-command-pill" data-tone="good">დამტკიცებული მაღაზია</span>':'')+'</div>'+storeArt+
   (description?'<p class="se-market-description">'+s(description)+'</p>':'')+'</header>';
 async function loadPublic(key){
  if(publicKey===key&&publicData)return;publicKey=key;publicData={loading:true};
  try{
   const r=await fetch('/api/v1/marketplace/stores'+(key==='all'?'':'/'+encodeURIComponent(key)),{cache:'no-store',signal:AbortSignal.timeout?.(12000)});
   const d=await r.json();if(publicKey===key)publicData=r.ok?d:{error:d.error||'service_unavailable',missing:r.status===404||r.status===400};
  }catch{if(publicKey===key)publicData={error:'service_unavailable'};}
  api.render();
 }
 function publicProductCard(p){
  const stock=Number.isInteger(p.stock)&&p.stock>=0;
  return '<a class="se-market-product" href="#/detail?id='+s(encodeURIComponent(p.id))+'">'+
   '<span class="se-market-product-photo">'+api.photo(p.image||'brand-bags.png','','loading="lazy" decoding="async" width="320" height="268"')+'</span>'+
   '<div class="se-market-product-copy"><h3>'+s(p.title)+'</h3><span class="se-market-product-line"><strong>'+s(pound(p.price,p.currency))+'</strong>'+
    (stock?'<span class="se-command-pill" data-tone="'+(p.stock>0?'good':'neutral')+'">'+(p.stock>0?'მარაგშია':'ამოწურულია')+'</span>':'')+
   '</span></div></a>';
 }
 function publicView(single){
  const key=single?(new URLSearchParams(location.hash.split('?')[1]||'').get('id')||'missing'):'all',back=single?'marketplace':'home';
  const fallback=(message,action='')=>publicStoreShell(publicStoreHeader(single?'მაღაზია':'მაღაზიები','',back)+
   '<section class="se-command-section"><p role="status">'+s(message)+'</p>'+action+'</section>');
  if(publicKey!==key||!publicData){queueMicrotask(()=>loadPublic(key));return fallback('იტვირთება…');}
  if(publicData.loading)return fallback('იტვირთება…');
  if(publicData.error)return publicData.missing?fallback('ეს მაღაზია აღარ არის ხელმისაწვდომი.',storeButton('ყველა მაღაზია','#/marketplace',true)):
   fallback('მაღაზია ვერ ჩაიტვირთა.',btn('ხელახლა ჩატვირთვა','local-seller-public-retry'));
  if(!single){
   const stores=Array.isArray(publicData.stores)?publicData.stores:[];
   return publicStoreShell(publicStoreHeader('მაღაზიები','აღმოაჩინე დამტკიცებული პარტნიორების ვიტრინები.')+
    '<section class="se-command-section"><header class="se-command-section-head"><h2>პარტნიორი მაღაზიები</h2>'+
    (window.ShopEasyPublicStore?storeButton('მაღაზიის რეგისტრაცია','#/store-application',true):'')+'</header>'+
    (stores.length?'<div class="se-command-links se-market-directory">'+stores.map(x=>'<a class="se-command-link" href="'+s(publicStoreLink(x.id))+'">'+
     '<span class="se-command-glyph"><img src="/assets/icons/package-purple.png" width="24" height="24" alt="" loading="lazy"></span>'+
     '<span><strong>'+s(x.name)+'</strong><small>'+s(x.description||'დამტკიცებული მაღაზია')+'</small></span><i aria-hidden="true">→</i></a>').join('')+'</div>':
    '<div class="se-command-empty"><p>პარტნიორი მაღაზიები ჯერ არ არის.</p>'+storeButton('კატეგორიების ნახვა','#/categories')+'</div>')+'</section>');
  }
  const store=publicData.store;
  if(!store?.id)return fallback('მაღაზიის ინფორმაცია არ არის ხელმისაწვდომი.',storeButton('ყველა მაღაზია','#/marketplace',true));
  const products=Array.isArray(publicData.products)?publicData.products:[],isPublic=window.ShopEasyPublicStore;
  const hiddenTest=api.isHiddenTestListing||api.isTestListing;
  const regular=isPublic?products.filter(p=>p?.id&&!hiddenTest(p)):products.filter(p=>p?.id);
  const info=isPublic?(window.ShopEasySellerPause?.storefrontNotice(store.id)||'')+
   (window.ShopEasyCommunity?.store(store.id)||'')+(window.ShopEasySellerOperations?.hours(store.id)||''):'';
  return publicStoreShell(publicStoreHeader(store.name,store.description,back,true)+
   '<section class="se-command-section se-market-catalog"><header class="se-command-section-head"><h2>პროდუქტები</h2>'+
    '<span class="se-command-pill">'+regular.length+' პროდუქტი</span></header>'+
    (regular.length?'<div class="se-market-products">'+regular.map(publicProductCard).join('')+'</div>':
    '<div class="se-command-empty"><p>ამ მაღაზიას პროდუქტები ჯერ არ გამოუქვეყნებია.</p></div>')+'</section>'+
   (info?'<div class="se-market-services">'+info+'</div>':''));
 }
 const liveDeskPages=new Set(['seller-dashboard','seller-store','seller-products','seller-messages']);
 let deskKey=null,deskData=null,deskLoad=null,deskAt=0;
 const sellerCatalogEndpoint='/api/v1/seller/catalog', sellerPngLimit=2_900_000, sellerSourceLimit=25_000_000, sellerGalleryLimit=5;
 let sellerReadVersion=0;
 const sellerFresh=()=>Date.now().toString(36)+'-'+(++sellerReadVersion);
 const sellerProductFields=['title','price','oldPrice','stock','brandId','weightGrams','description','specText','sellerReturnsPolicy','sellerWarrantyPolicy'];
 const catalogStatus={draft:'მონახაზი',active:'გამოქვეყნებული',archived:'არქივში'};
 const catalogErrors={
  category_leaf_required:'მიუთითე ქვეკატეგორიის ბოლო დონე.',
  seller_category_not_terminal:'აირჩიე ქვეკატეგორიის ბოლო აქტიური დონე.',
  brand_category_mismatch:'აირჩიე მხოლოდ ამ კატეგორიაზე მიბმული ბრენდი.',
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
  seller_variant_price:'ვარიანტს სწორი, დადებითი ფასი აკლია. გადახედე მის მონაცემებს.',
  seller_variant_stock:'ვარიანტის მარაგი ვერ მოწმდება. შეავსე სრული რაოდენობა.',
  seller_variant_photo:'ვარიანტს ფოტო აკლია. მიუბი შესაბამისი ვარიანტის ან მისი ფერის ფოტო.',
  seller_variant_photo_invalid:'ვარიანტის ფოტო მიუწვდომელია. შეცვალე და ისევ გადაამოწმე.',
  invalid_gallery:'პროდუქტს უნდა ჰქონდეს 1–5 განსხვავებული ფოტო.',
  gallery_full:'ერთ პროდუქტზე მაქსიმუმ 5 ფოტოა. ახლისთვის ჯერ არსებული მოხსენი.',
  source_size:'საწყისი ფაილი მაქსიმუმ 25 მბ უნდა იყოს.',
  source_format:'ეს სურათი ვერ გაიხსნა. სცადე JPG, PNG, WebP, GIF, BMP ან AVIF.',
  source_pixels:'ეს ფოტო ზედმეტად დიდი გაფართოებისაა. შეამცირე და ხელახლა სცადე.',
  image_missing:'არჩეული ფოტო აღარ არის ხელმისაწვდომი.',
  invalid_image:'აირჩიე მხოლოდ შენი ბიბლიოთეკის ფოტო.',
  media_not_owned:'აირჩიე მხოლოდ შენი ბიბლიოთეკის ფოტო.',
  seller_image_unavailable:'ერთ-ერთი ფოტო მიუწვდომელია. შეცვალე იგი შენი ბიბლიოთეკის ფოტოთი.',
  seller_catalog_quota:'მაღაზიამ პროდუქციის დასაშვებ რაოდენობას მიაღწია.',
  seller_media_quota:'მაღაზიის ფოტოების ბიბლიოთეკის ლიმიტი ამოიწურა. გამოყენებული ადგილი იხილე „ჩემს ფოტოებში“.',
  media_quota:'პლატფორმის ფოტოების საერთო საცავი შევსებულია. დაუკავშირდი ადმინისტრაციას.',
  seller_product_media_conflict:'ერთი ან რამდენიმე ფოტო სხვა მაღაზიას ეკუთვნის. შეცვალე შენი ფოტოთი.',
  seller_quality_failed:'გამოქვეყნების შემოწმება ვერ გაიარა. გახსენი პროდუქტის გადახედვა და ნახე პრობლემები.',
  seller_schedule_invalid:'აირჩიე დრო მინიმუმ 2 წუთის შემდეგ და მომდევნო 180 დღეში.',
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
  seller_editor_draft_conflict:'სხვა ფანჯარაში მონახაზი შეიცვალა. დახურე რედაქტორი და განაახლე სია, ან ტექსტი ჯერ გადაიტანე უსაფრთხო ადგილას.',
  seller_editor_draft_invalid:'მონახაზის მონაცემები ზედმეტად დიდია ან ველი არასწორია.',
  account_changed:'ანგარიში შეიცვალა. თავიდან შედი.',
  seller_bulk_changed:'ერთ-ერთი პროდუქტის ფასი ან მარაგი სხვაგან შეიცვალა. გადაამოწმე განახლებული მონაცემები; არცერთი ცვლილება არ შენახულა.',
  seller_bulk_invalid:'შეცვალე ფასი ან მარაგი ერთიდან 25-მდე პროდუქტზე. არცერთი ცვლილება არ შენახულა.',
  seller_bulk_not_supported:'მინიმუმ ერთი პროდუქტი აღარ არის ხელმისაწვდომი ამ რეჟიმში. არცერთი ცვლილება არ შენახულა.',
  invalid_seller_policy:'დაბრუნების ან გარანტიის ტექსტი არასწორია.',
  try_again_later:'ახლა ვერ შესრულდა. ცოტა ხანში სცადე ხელახლა.'
 };
 const catalogMessage=raw=>{const [code,trace]=String(raw||'').split('|');return (Object.hasOwn(catalogErrors,code)?catalogErrors[code]:'ცვლილება ვერ შესრულდა. შეამოწმე მონაცემები და სცადე ხელახლა.')+(trace&&/^[A-F0-9]{12}$/.test(trace)?' · კოდი: '+trace:'');};
 let sellerBulk=null;
 let catalog=null,catalogActor=null,catalogRequest=null,catalogError='',catalogEdit=null,catalogNotice='',catalogTime=0,catalogFile=null,catalogReading=false;
 let sellerFeedback={},partialTimer=null,partialRequest=null;
 const partialFields=['title','description','price','oldPrice','stock','weightGrams','categoryId','brandId','specText','sellerReturnsPolicy','sellerWarrantyPolicy'];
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
 const sellerSourceTypes=new Set(['image/png','image/jpeg','image/jpg','image/webp','image/gif','image/bmp','image/x-ms-bmp','image/avif','image/heic','image/heif']);
 function fileProblem(file){
  if(!file?.size)return 'ფოტო არ აგირჩევია.';
  if(file.type&&!sellerSourceTypes.has(file.type.toLowerCase())||!file.type&&!/\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name))return catalogMessage('source_format');
  return file.size>sellerSourceLimit?catalogMessage('source_size'):'';
 }
 const catalogPage=()=>api.state.page==='seller-products';
 function resetCatalog(){
  window.ShopEasySellerImport?.close();
  sellerBulk=null;
  clearTimeout(partialTimer);partialRequest?.abort();partialRequest=null;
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
 const sellerMoney='type="number" inputmode="decimal" min="0" max="1000000" step="0.01"';
 const sellerCount='type="number" inputmode="numeric" min="0" max="1000000" step="1"';
 const parentOf=c=>c?.parent_id||c?.parentId||null;
 function sellerPath(id){
  const byId=new Map((catalog?.categories||[]).map(c=>[c.id,c])),seen=new Set(),trail=[];
  let node=byId.get(id);
  while(node&&!seen.has(node.id)){seen.add(node.id);trail.unshift(node);node=byId.get(parentOf(node));}
  return trail;
 }
 function sellerLeaf(id){
  const rows=catalog?.categories||[],trail=sellerPath(id);
  return !!id&&trail.at(-1)?.id===id&&trail.at(-1)?.terminal!==false&&!parentOf(trail[0])&&!rows.some(c=>parentOf(c)===id);
 }
 function sellerBrandsFor(id){
  if(!sellerLeaf(id))return [];
  const own=catalog?.categoryBrands,ids=new Set();
  const add=entry=>{
   const value=typeof entry==='string'||typeof entry==='number'?entry:entry?.brandId??entry?.brand_id??entry?.id;
   if(value!=null)ids.add(String(value));
  };
  if(Array.isArray(own))for(const item of own){
   if(String(item?.categoryId??item?.category_id)!==String(id))continue;
   if(Array.isArray(item.brandIds))item.brandIds.forEach(add);
   else add(item);
  }
  else if(Array.isArray(own?.[id]))own[id].forEach(add);
  // A global brand list is metadata only; assignment to this exact leaf is required.
  return (catalog?.brands||[]).filter(b=>ids.has(String(b.id)));
 }
 function legacySellerBrand(x){
  const original=x.original?.brandId;
  return !!x.id&&original!=null&&original!=='none'&&x.original?.categoryId===x.categoryId&&!sellerBrandsFor(x.categoryId).some(b=>String(b.id)===String(original))?String(original):'';
 }
 function sellerBrandThumb(image){
  const valid=typeof image==='string'&&/^media\/[a-f0-9]{64}\.png$/i.test(image);
  return '<span class="se-seller-brand-thumb" aria-hidden="true"><img src="/assets/icons/package-purple.png" alt="" width="34" height="34">'+
   (valid?'<img data-seller-brand-photo src="/assets/img/'+s(image)+'" alt="" width="34" height="34" decoding="async">':'')+'</span>';
 }
 function sellerBrandField(x){
  const leaf=sellerLeaf(x.categoryId),assigned=sellerBrandsFor(x.categoryId),legacy=leaf?legacySellerBrand(x):'';
  const keepLegacy=legacy&&String(x.brandId)===legacy;
  const legacyMeta=keepLegacy?(catalog?.brands||[]).find(b=>String(b.id)===legacy):null;
  const entries=[{id:'none',name:'ბრენდის გარეშე'},...(keepLegacy?[{id:legacy,name:legacyMeta?.name?'შენარჩუნება: '+legacyMeta.name:'არსებული ბრენდის შენარჩუნება',image:legacyMeta?.image}]:[]),...assigned];
  const selected=entries.find(b=>String(b.id)===String(x.brandId))||entries[0];
  const row=b=>sellerBrandThumb(b.image)+'<span>'+s(b.name||b.title)+'</span>';
  const items=entries.map(b=>'<button type="button" class="se-seller-brand-option" data-seller-brand-choice="'+s(b.id)+'" aria-pressed="'+(String(b.id)===String(selected.id))+'">'+row(b)+'</button>').join('');
  return '<div class="se-seller-brand-field"><b id="seSellerBrandLabel">ბრენდი (სურვილისამებრ)</b>'+
   '<input type="hidden" id="seSeller_brandId" name="brandId" value="'+s(leaf?selected.id:'none')+'">'+
   (leaf?'<details class="se-seller-brand-picker" aria-describedby="seSellerBrandHelp"><summary id="seSellerBrandSummary" aria-labelledby="seSellerBrandLabel seSellerBrandValue">'+
     '<span class="se-seller-brand-selection" id="seSellerBrandValue">'+row(selected)+'</span></summary>'+
     '<div class="se-seller-brand-options" role="group" aria-labelledby="seSellerBrandLabel">'+items+'</div></details>':
     '<div class="se-seller-brand-selection se-seller-brand-disabled" aria-disabled="true">'+row(entries[0])+'</div>')+
   '<small id="seSellerBrandHelp">'+(!leaf?'ჯერ აირჩიე კატეგორიის ბოლო დონე.':assigned.length?'ნაჩვენებია მხოლოდ ამ ქვეკატეგორიაზე მიბმული ბრენდები.':'ამ კატეგორიას ბრენდი ჯერ არ აქვს მიბმული. შეგიძლია ახალი მოითხოვო.')+'</small></div>';
 }
 function sellerCategories(x){
  const rows=catalog?.categories||[],trail=sellerPath(x.categoryId),levels=[],leaf=sellerLeaf(x.categoryId);
  let parent=null;
  for(let i=0;i<=trail.length;i++){
   const choices=rows.filter(c=>parentOf(c)===parent);
   if(!choices.length)break;
   const current=choices.some(c=>c.id===trail[i]?.id)?trail[i].id:'';
   const label=i===0?'ძირითადი კატეგორია':'ქვეკატეგორია · დონე '+i+' · '+(trail[i-1]?.title||'');
   const select='<label><span>'+s(label)+'</span><select id="seSellerCategory_'+i+'" aria-label="'+s(label)+'" data-seller-category-level="'+i+'" required>'+
    '<option value="">'+(i===0?'აირჩიე ძირითადი კატეგორია':'აირჩიე ამ დონის ქვეკატეგორია')+'</option>'+
    choices.map(c=>'<option value="'+s(c.id)+'"'+(current===c.id?' selected':'')+'>'+s(c.title)+'</option>').join('')+'</select></label>';
   const alternatives=i>0?'<div class="se-seller-taxonomy-choices" role="group" aria-label="'+s(label)+' · არჩევანი">'+
    choices.map(c=>'<button type="button" class="se-seller-taxonomy-choice" data-seller-category-choice="'+s(c.id)+'" data-seller-choice-level="'+i+'" aria-pressed="'+(current===c.id)+'">'+s(c.title)+'</button>').join('')+'</div>':'';
   levels.push('<div class="se-seller-taxonomy-level">'+select+alternatives+'</div>');
   if(!current)break;
   parent=current;
  }
  return '<fieldset class="se-seller-taxonomy"><legend>პროდუქტის კატეგორია</legend><input type="hidden" name="categoryId" value="'+s(leaf?x.categoryId:'')+'">'+
   (levels.length?levels.join(''):'<p>აქტიური კატეგორია ჯერ არ არის.</p>')+
   (trail.length?'<p class="se-seller-taxonomy-path" role="status"><b>არჩეული გზა:</b> '+s(trail.map(c=>c.title).join(' → '))+'</p>':'')+
   '<small>'+s(!leaf&&trail.at(-1)?.terminal===false&&!rows.some(c=>parentOf(c)===trail.at(-1)?.id)?'ამ მიმართულებას აქტიური ბოლო დონე არ აქვს. აირჩიე სხვა განშტოება ან მოითხოვე ქვეკატეგორიის დამატება.':leaf?'ბოლო დონე არჩეულია. წინა დონის შეცვლით სხვა განშტოებაზე გადახვალ.':'გააგრძელე არჩევა ბოლო დონემდე. თითოეულ ეტაპზე ჩანს იმავე დონის ალტერნატივები.')+'</small></fieldset>';
 }
 function selectSellerCategory(level,value,focusChoice=false){
  if(!catalogEdit)return;
  captureSellerEdit();
  const path=sellerPath(catalogEdit.categoryId);
  catalogEdit.categoryId=value||(level>0?path[level-1]?.id||'':'');
  if(String(catalogEdit.brandId)!==legacySellerBrand(catalogEdit)&&!sellerBrandsFor(catalogEdit.categoryId).some(b=>String(b.id)===String(catalogEdit.brandId)))catalogEdit.brandId='none';
  planPartial();api.render();
  if(focusChoice){
   const replacement=[...document.querySelectorAll('[data-seller-category-choice]')].find(el=>el.dataset.sellerCategoryChoice===value&&Number(el.dataset.sellerChoiceLevel)===level);
   replacement?.focus({preventScroll:true});
  }else document.getElementById('seSellerCategory_'+level)?.focus({preventScroll:true});
 }
 function sellerSuggestedSpecs(id){
  if(!id)return [];
  const path=sellerPath(id).map(v=>v.id+' '+v.title).join(' ').toLocaleLowerCase();
  if(/fashion|clothing|shoes|boots|footwear|მოდა|ტანსაცმ|ფეხსაცმ|ჩექმა/.test(path))return [['ზომა','მაგ. M ან 42'],['ფერი','მაგ. შავი'],['მასალა','მაგ. ბამბა ან ტყავი']];
  if(/electronics|computer|phone|ტექნიკ|ელექტრონ|ტელეფონ|კომპიუტერ/.test(path))return [['მოდელი','მაგ. მოდელის სახელი'],['მეხსიერება','მაგ. 128 GB'],['გარანტია','მაგ. 12 თვე']];
  if(/beauty|grocery|food|სილამაზ|სურსათ|სასმელ/.test(path))return [['მოცულობა','მაგ. 250 მლ'],['შემადგენლობა','მაგ. ინგრედიენტები'],['შენახვის პირობები','მაგ. მშრალ ადგილას']];
  if(/home|tools|garden|furniture|სახლ|ბაღ|ავეჯ|ინსტრუმენტ/.test(path))return [['მასალა','მაგ. ფოლადი'],['ზომები','მაგ. 40 × 25 × 15 სმ'],['ფერი','მაგ. თეთრი']];
  return [['მოდელი','სურვილისამებრ'],['მასალა','სურვილისამებრ'],['ზომები','სურვილისამებრ']];
 }
 function specKey(key){
  const k=key.trim().toLocaleLowerCase();
  if(['condition','მდგომარეობა'].includes(k))return 'მდგომარეობა';
  if(['box contents','in the box','package contents','კომპლექტაცია','რა მოყვება','ყუთის შიგთავსი'].includes(k))return 'ყუთის შიგთავსი';
  return k;
 }
 function specRead(lines,key){
  const target=specKey(key);
  return lines.split('\n').map(l=>{const i=l.indexOf(':');return i<1?[]:[l.slice(0,i).trim(),l.slice(i+1).trim()];})
   .find(([k])=>k&&specKey(k)===target)?.[1]||'';
 }
 function specWrite(lines,key,value){
  const target=specKey(key),parts=lines.split('\n'),at=parts.findIndex(l=>specKey(l.split(':',1)[0])===target&&l.includes(':'));
  if(at>=0){if(value.trim())parts[at]=key+': '+value;else parts.splice(at,1);}
  else if(value.trim()){if(parts.length===1&&!parts[0])parts.pop();parts.push(key+': '+value);}
  return parts.join('\n');
 }
 function sellerSuggestedFields(x){
  const fields=sellerSuggestedSpecs(x.categoryId);
  return fields.length?'<div class="se-seller-recommended"><p>ველი სურვილისამებრ შეავსე.</p>'+
   '<div class="se-seller-fieldpair">'+fields.map(([k,example],i)=>'<label><span>'+s(k)+'</span><input id="seSellerSuggested_'+i+'" data-seller-spec="'+s(k)+'" maxlength="250" placeholder="'+s(example)+'" value="'+s(specRead(x.specText,k))+'"></label>').join('')+'</div></div>':'';
 }
 function createCatalogEdit(product={}){
  const groups=(Array.isArray(product.optionGroups)?product.optionGroups:[]).map(g=>({...g,valuesText:(g.values||[]).join('\n')}));
  return {id:product.id||'',currency:product.currency,status:product.status||'draft',title:product.title||'',sku:product.sku||'',price:product.price??'',oldPrice:product.oldPrice??'',stock:product.stock??0,
   weightGrams:product.weightGrams??'',categoryId:product.categoryId||'',brandId:product.brandId||'none',description:product.description||'',
   sellerReturnsPolicy:product.sellerReturnsPolicy||'',sellerWarrantyPolicy:product.sellerWarrantyPolicy||'',
   specText:Object.entries(product.specifications||{}).map(([k,v])=>k+': '+String(v)).join('\n'),
   images:[...new Set((Array.isArray(product.images)&&product.images.length?product.images:[product.image]).filter(Boolean))],
   groups,variants:(Array.isArray(product.variants)?product.variants:[]).map(v=>({...v})),optionsOpen:groups.length>0,specOpen:false,mediaOpen:false,original:product};
 }
 function editorForm(x){
  const text=y=>String(y??'');
  return {...Object.fromEntries(partialFields.map(k=>[k,text(x[k])])),images:[...x.images],
   groups:x.groups.map(({id,label,valuesText})=>({id,label:text(label),valuesText:text(valuesText)})),
   variants:x.variants.map(v=>({options:v.options||{},price:text(v.price),oldPrice:text(v.oldPrice),stock:text(v.stock),images:v.images||[]}))};
 }
 function restoreEditorDraft(draft){
  const x={...createCatalogEdit(),...draft.form};
  x.privateRevision=draft.revision;x.privateSignature=JSON.stringify(editorForm(x));x.optionsOpen=x.groups.length>0;
  return x;
 }
 const draftEndpoint=actor=>sellerCatalogEndpoint+'?userId='+encodeURIComponent(actor);
 function clearPartialTimer(){clearTimeout(partialTimer);partialTimer=null;}
 function planPartial(){
  const x=catalogEdit;if(!x||x.id||x.savingFinal||x.privateConflict)return;
  clearPartialTimer();partialTimer=setTimeout(()=>{if(catalogEdit===x)void savePartial(x);},3200);
 }
 async function editorDraftCall(action,data,{keepalive=false}={}){
  const who=api.state.localUserId,shop=deskData?.store?.id;
  if(!who||!shop||deskData.store.status!=='approved'||catalogActor!==who||catalog?.store?.id!==shop||partialRequest)return null;
  const control=new AbortController();partialRequest=control;
  const timeout=setTimeout(()=>control.abort(),12_000);
  try{
   const response=await fetch(draftEndpoint(who),{method:'POST',credentials:'same-origin',cache:'no-store',signal:control.signal,keepalive,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({entity:'draft',action,data})});
   const result=await response.json().catch(()=>({}));
   if(partialRequest!==control||api.state.localUserId!==who||deskData?.store?.id!==shop)return null;
   if(!response.ok)throw Error(result.error||'request_failed');
   if(!Object.hasOwn(result,'editorDraft')||(action==='save'&&(!result.editorDraft?.revision||!result.editorDraft.form)))throw Error('request_failed');
   if(catalog?.store?.id===shop)catalog.editorDraft=result.editorDraft;
   return result;
  }finally{clearTimeout(timeout);if(partialRequest===control)partialRequest=null;}
 }
 async function savePartial(x,{explicit=false,keepalive=false}={}){
  if(!x||x.id||x.savingFinal||x!==catalogEdit)return true;
  if(x.privateTask){if(explicit)await x.privateTask;else if(!keepalive)planPartial();return !x.privateTask&&x.privateSignature===JSON.stringify(editorForm(x));}
  if(x.privateConflict)return false;
  const form=editorForm(x),signature=JSON.stringify(form);
  if(signature===x.privateSignature)return true;
  if(!x.privateRevision&&signature===JSON.stringify(editorForm(createCatalogEdit())))return true;
  if(keepalive&&new TextEncoder().encode(signature).length>54000)return false;
  if(catalogRequest||(!explicit&&catalogReading)){if(!keepalive)planPartial();return false;}
  const task=(async()=>{
   if(!keepalive)setSellerFeedback('partial','პირადი მონახაზი ინახება…','working');
   try{
    const result=await editorDraftCall('save',{revision:x.privateRevision||null,form},{keepalive});if(!result)return false;
    x.privateRevision=result.editorDraft.revision;x.privateSignature=signature;
    if(catalogEdit===x&&!keepalive)setSellerFeedback('partial','პირადი მონახაზი შენახულია. მოგვიანებით გააგრძელებ.','success');
    return true;
   }catch(error){
    if(error.message==='seller_editor_draft_conflict')x.privateConflict=true;
    if(catalogEdit===x&&!keepalive)setSellerFeedback('partial',catalogMessage(error.message),'error');
    return false;
   }
  })();
  x.privateTask=task;
  try{return await task;}finally{if(x.privateTask===task)x.privateTask=null;}
 }
 function captureSellerEdit(){
  const form=document.getElementById('seSellerCatalogForm');
  if(!catalogEdit||!form)return;
  const fd=new FormData(form);
  for(const key of sellerProductFields){const value=fd.get(key);if(value!==null)catalogEdit[key]=String(value);}
  catalogEdit.optionsOpen=form.querySelector('details.se-seller-variants')?.open===true;
  catalogEdit.mediaOpen=form.querySelector('details.se-seller-media')?.open===true;
  if(form.querySelector('.se-seller-gallery-photo'))catalogEdit.galleryOpen=form.querySelector('.se-seller-gallery-photo[open]')?.dataset.galleryPhoto??null;
  catalogEdit.specOpen=form.querySelector('details.se-seller-spec-details')?.open===true;
  for(const [i,g] of catalogEdit.groups.entries()){
   g.label=String(fd.get('groupLabel'+i)??g.label??'');
   g.valuesText=String(fd.get('groupValues'+i)??g.valuesText??'');
  }
  for(const [i,v] of catalogEdit.variants.entries()){
   for(const [f,n] of [['price','variantPrice'],['oldPrice','variantOldPrice'],['stock','variantStock']]){
    const value=fd.get(n+i);if(value!==null)v[f]=String(value);
   }

  }
 }
 function sellerGroupMarkup(g,i){
  return '<div class="se-seller-variant-row">'+sellerInput('groupLabel'+i,'ჯგუფი',g.label,'maxlength="100" placeholder="მაგ. ფერი" required')+
   '<label><span>მნიშვნელობები (თითო ახალ ხაზზე)</span><textarea name="groupValues'+i+'" rows="2" maxlength="8100" placeholder="მაგ. შავი" required>'+s(g.valuesText)+'</textarea></label>'+
   catalogButton('ჯგუფის მოხსნა','remove-group',i,'soft')+'</div>';
 }
 function sellerVariantPhotoPreview(selected,images,variant){
  const paths=selected.length?selected:window.ShopVariants?.resolve({images,optionGroups:catalogEdit?.groups||[]},variant.options||{}).images||images;
  return '<p>'+(selected.length?'მყიდველი ამ ვარიანტზე მხოლოდ მონიშნულ ფოტოებს დაინახავს.':'ამ ვარიანტზე ცალკე ფოტო არ არის მონიშნული. ქვემოთ ჩანს ის ფოტოები, რომლებსაც მყიდველი დაინახავს.')+'</p>'+
   '<div class="se-seller-variant-preview-images">'+paths.slice(0,sellerGalleryLimit).map(path=>sellerPhoto(path)).join('')+'</div>';
 }
 function sellerVariantMarkup(v,i,images){
  const currency=catalogEdit?.currency||api.state.catalogCurrency||'GBP';
  const desc=Object.values(v.options||{}).join(' / '),selected=Array.isArray(v.images)?v.images:[];
  const available=[...new Set(images)].slice(0,sellerGalleryLimit);
  return '<div class="se-seller-variant-row"><b>'+s(desc)+'</b>'+
   sellerInput('variantPrice'+i,'ფასი ('+currency+')',v.price,sellerMoney+' required')+
   sellerInput('variantOldPrice'+i,'ძველი ფასი ('+currency+'), სურვილისამებრ',v.oldPrice,sellerMoney)+
   sellerInput('variantStock'+i,'მარაგი',v.stock,sellerCount+' required')+
   (available.length||selected.length?'<fieldset class="se-seller-variant-photos" data-seller-variant-photos="'+i+'"><legend>ამ ვარიანტის ფოტოები</legend>'+
    '<div class="se-seller-variant-photo-options">'+available.map((url,n)=>'<label>'+sellerPhoto(url)+'<span>ფოტო '+(n+1)+'</span><input type="checkbox" data-variant-photo-path="'+s(url)+'"'+(selected.includes(url)?' checked':'')+'></label>').join('')+'</div>'+
    (selected.some(path=>!available.includes(path))?'<p data-variant-extra-note>შენარჩუნებულია ადრე მიბმული ფოტო. მონიშვნის შეცვლისას დარჩება მხოლოდ ახალი არჩევანი.</p>':'')+
    '<div data-variant-photo-preview aria-live="polite">'+sellerVariantPhotoPreview(selected,available,v)+'</div>'+
    '<button type="button" class="se-seller-button soft" data-variant-photos-reset'+(selected.length?'':' hidden')+'>ძირითად ფოტოებზე დაბრუნება</button></fieldset>':'')+'</div>';
 }
 function updateSellerVariantPhotos(target,reset=false){
  if(!catalogEdit||target.closest('form')?.id!=='seSellerCatalogForm')return;
  const panel=target.closest('[data-seller-variant-photos]');
  if(!panel)return;
  const row=catalogEdit.variants[Number(panel.dataset.sellerVariantPhotos)];
  if(!row||catalogRequest||catalogReading)return;
  const opts=[...panel.querySelectorAll('[data-variant-photo-path]')];
  if(reset)opts.forEach(o=>{o.checked=false;});
  const paths=opts.filter(o=>o.checked&&catalogEdit.images.includes(o.dataset.variantPhotoPath)).map(o=>o.dataset.variantPhotoPath).slice(0,sellerGalleryLimit);
  if(paths.length)row.images=paths;else delete row.images;
  panel.querySelector('[data-variant-extra-note]')?.remove();
  panel.querySelector('[data-variant-photo-preview]').innerHTML=sellerVariantPhotoPreview(paths,catalogEdit.images,row);
  panel.querySelector('[data-variant-photos-reset]').hidden=!paths.length;
  if(reset)opts[0]?.focus({preventScroll:true});
  planPartial();
 }
 const sellerOpenPhoto=(x,i,path)=>x.galleryOpen===undefined?i===0:x.galleryOpen===path;
 function sellerGallery(x){
  const main=x.images.slice(0,sellerGalleryLimit);
  const items=main.map((path,i)=>{
   const label='ფოტო '+(i+1)+(i?'':' · მთავარი');
   return '<li><details class="se-seller-gallery-photo" name="se-seller-photo-accordion" data-gallery-photo="'+s(path)+'"'+(sellerOpenPhoto(x,i,path)?' open':'')+'>'+
    '<summary>'+sellerPhoto(path)+'<span>'+label+'</span></summary>'+
    '<div class="se-seller-gallery-panel">'+sellerPhoto(path)+'<div class="se-seller-actions">'+
    (i?catalogButton('მთავარ ფოტოდ დაყენება','primary-photo',i,'soft'):'')+catalogButton('ფოტოს მოხსნა','remove-photo',i,'soft')+'</div></div></details></li>';
  }).join('');
  const extras=x.images.slice(sellerGalleryLimit);
  return '<section class="se-seller-gallery"><div class="se-seller-action-heading"><h3>პროდუქტის ფოტოები</h3><span>'+Math.min(x.images.length,sellerGalleryLimit)+' / '+sellerGalleryLimit+'</span></div>'+
   '<p>ატვირთე მაქსიმუმ ხუთი ფოტო. პირველი ფოტო პროდუქტის ბარათზე გამოჩნდება.</p>'+
   sellerUpload(x)+
   (items?'<ul class="se-seller-photo-accordion" aria-label="ატვირთული ფოტოები">'+items+'</ul>':'<p class="se-seller-gallery-empty">ატვირთული ფოტოები აქ გამოჩნდება.</p>')+
   (extras.length?'<details><summary>ადრე დამატებული ფოტოები ('+extras.length+')</summary><p>უცვლელად შენახვისას ძველი ფოტოები დარჩება. თუ გალერეას ცვლი, დატოვე მაქსიმუმ ხუთი.</p><ul>'+
    extras.map((path,i)=>'<li>'+sellerPhoto(path)+'<span>დამატებითი ფოტო '+(i+1)+'</span>'+catalogButton('მოხსნა','remove-photo',i+sellerGalleryLimit,'soft')+'</li>').join('')+'</ul></details>':'')+'</section>';
 }
 function sellerUpload(x){
  const queued=(catalogFile||[]).length,free=Math.max(0,sellerGalleryLimit-(x?.images.length||0));
  const pending=(catalogFile||[]).map(file=>'<li>'+s(file.name)+'</li>').join('');
  return '<div class="se-seller-upload se-seller-batch"><label class="se-seller-batch-picker"><span>ფოტოების არჩევა</span><input id="seSellerUploadFile" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.avif,.heic,.heif,image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,image/heic,image/heif" aria-describedby="seSellerUploadHelp seSellerFeedback_upload"'+(catalogRequest||!free?' disabled':'')+'></label>'+
   '<button type="button" class="se-seller-button primary" data-act="local-seller-catalog-upload"'+(!queued||catalogRequest?' disabled':'')+'>ატვირთვა'+(queued?' ('+queued+')':'')+'</button></div>'+
   '<p id="seSellerUploadHelp">'+(free?'შეგიძლია აირჩიო '+free+' ფოტო ერთდროულად ან დაამატო სათითაოდ და ერთად ატვირთო. თითო ფაილი მაქსიმუმ 25 მბ.':'ხუთივე ადგილი შევსებულია. ახალი ფოტოსთვის ჯერ ერთი მოხსენი.')+'</p>'+
   (queued?'<div class="se-seller-pending"><ul aria-label="ასატვირთი ფოტოები">'+pending+'</ul>'+catalogButton('არჩევანის გასუფთავება','clear-upload','','soft')+'</div>':'')+feedbackMarkup('upload');
 }
 function sellerMedia(x){
  const files=(catalog?.media||[]).filter(f=>!f.archived&&typeof f.path==='string');
  const q=catalog?.mediaQuota;
  const count=n=>new Intl.NumberFormat('ka-GE',{maximumFractionDigits:1}).format(n);
  const usage=q&&[q.fileLimit,q.byteLimit,q.filesUsed,q.bytesUsed].every(Number.isSafeInteger)?
   '<p>'+count(q.filesUsed)+' / '+count(q.fileLimit)+' ფოტო · '+count(q.bytesUsed/1048576)+' / '+count(q.byteLimit/1048576)+' MiB. არქივში გადატანილი ფოტოებიც ითვლება.</p>':'';
  return '<details class="se-seller-media"'+(x?.mediaOpen||!x?' open':'')+'><summary>ჩემი ფოტოები</summary>'+usage+
   (!x?sellerUpload(null):'')+
   (files.length?'<ul>'+files.map((f,i)=>'<li>'+sellerPhoto(f.path)+'<span>'+s(f.filename||'PNG ფოტო')+'</span>'+
    (x&&x.images.length<sellerGalleryLimit&&!x.images.includes(f.path)?catalogButton('ფოტოს დამატება','choose-photo',i,'soft'):'')+
    (!x&&/^[a-f0-9]{64}$/.test(f.hash||'')?catalogButton('არქივში გადატანა','archive-photo',i,'soft'):'')+'</li>').join('')+'</ul>':
    '<p>შენ მიერ ატვირთული ფოტოები აქ გამოჩნდება.</p>')+
   (!x&&(catalog.media||[]).some(f=>f.archived)?'<details><summary>ფოტოების არქივი</summary><ul>'+catalog.media.filter(f=>f.archived&&/^[a-f0-9]{64}$/.test(f.hash||'')).map(f=>'<li><span>'+s(f.filename||'PNG ფოტო')+'</span>'+catalogButton('აღდგენა','restore-photo',f.hash,'soft')+'</li>').join('')+'</ul></details>':'')+'</details>';
 }
 function sellerStatusChip(status){return '<span class="se-seller-status" data-status="'+s(status)+'">'+s(catalogStatus[status]||'მონახაზი')+'</span>';}
 function sellerCatalogForm(x){
  const currency=catalogEdit?.currency||api.state.catalogCurrency||'GBP';
  return '<form id="seSellerCatalogForm" class="se-seller-editor"><header><div><p class="se-seller-kicker">პროდუქტის მართვა</p><h2>'+s(x.id?'პროდუქტის რედაქტირება':'ახალი პროდუქტი')+'</h2>'+
   sellerStatusChip(x.status)+'</div>'+catalogButton(x.id?'გაუქმება':'დახურვა','close','','soft')+'</header>'+
   (!x.id?'<div class="se-seller-actions">'+catalogButton('პირად მონახაზად შენახვა','save-partial','','soft')+'</div><small>დაუმთავრებელი ფორმა და ატვირთული ფოტოები მხოლოდ შენს ანგარიშში ინახება.</small>'+feedbackMarkup('partial'):'')+
   '<ol class="se-seller-steps" aria-label="პროდუქტის დამატების ეტაპები"><li>1. დეტალები</li><li>2. ფოტოები</li><li>3. გამოქვეყნება</li></ol>'+
   '<section class="se-seller-editor-block"><h3>ძირითადი ინფორმაცია</h3>'+
   sellerInput('title','დასახელება',x.title,'required maxlength="160"')+
   (x.sku?'<label><span>პროდუქტის კოდი</span><input id="seSeller_code" value="'+s(x.sku)+'" readonly></label>':'<p>პროდუქტის კოდი ავტომატურად შეიქმნება შენახვისას.</p>')+
   sellerCategories(x)+
   sellerBrandField(x)+
   (api.sellerTaxonomyWidget?.({categoryId:x.categoryId,categories:catalog.categories,brands:catalog.brands})||'')+
   '<label><span>აღწერა (სურვილისამებრ)</span><textarea name="description" rows="3" maxlength="2000">'+s(x.description)+'</textarea></label></section>'+
   '<section class="se-seller-editor-block"><h3>ფასი და მარაგი</h3><div class="se-seller-fieldpair">'+sellerInput('price','ფასი ('+currency+')',x.price,sellerMoney+' required')+
   sellerInput('oldPrice','ძველი ფასი ('+currency+'), სურვილისამებრ',x.oldPrice,sellerMoney)+'</div>'+
   '<div class="se-seller-fieldpair">'+sellerInput('stock','სრული მარაგი (ცალი)',x.stock,sellerCount+' required')+
   sellerInput('weightGrams','წონა (გრამი), სურვილისამებრ',x.weightGrams,'type="number" inputmode="numeric" min="1" max="10000000" step="1"')+'</div></section>'+
   '<section class="se-seller-editor-block"><h3>მახასიათებლები</h3>'+sellerSuggestedFields(x)+
   (window.ShopEasyPublicStore?'<div class="se-seller-fieldpair"><label><span>მდგომარეობა (სურვილისამებრ)</span><select data-seller-spec="მდგომარეობა">'+
    [['','არ არის მითითებული'],...['ახალი','გახსნილი შეფუთვა','განახლებული','მეორადი','ნაწილებისთვის'].map(x=>[x,x])]
     .map(([value,label])=>'<option value="'+s(value)+'"'+((window.ShopEasyCatalogUpgrades?.condition(specRead(x.specText,'მდგომარეობა'))||'')===value?' selected':'')+'>'+s(label)+'</option>').join('')+
    '</select></label><label><span>მოდელის ზუსტი ნომერი (სურვილისამებრ)</span><input maxlength="250" data-seller-spec="მოდელის ნომერი" value="'+s(specRead(x.specText,'მოდელის ნომერი'))+'"></label></div>'+
    '<label><span>რა მოყვება ყუთში (სურვილისამებრ)</span><input maxlength="250" data-seller-spec="ყუთის შიგთავსი" value="'+s(specRead(x.specText,'ყუთის შიგთავსი'))+'" placeholder="მაგ. ტელეფონი; USB-C კაბელი"></label><small>ნივთები გამოყავი წერტილ-მძიმით (;). მიუთითე მხოლოდ რეალური კომპლექტაცია.</small>':'')+
   '<details class="se-seller-spec-details"'+(x.specOpen?' open':'')+'><summary>სხვა მახასიათებლები</summary><label><span>მახასიათებლების სია (სურვილისამებრ)</span><textarea name="specText" aria-describedby="seSellerSpecHelp" rows="3" maxlength="9600" placeholder="მაგ. მასალა: ბამბა">'+s(x.specText)+'</textarea><small id="seSellerSpecHelp">თითო ხაზზე ჩაწერე „მახასიათებელი: მნიშვნელობა“.</small></label></details></section>'+
   '<section class="se-seller-editor-block"><h3>დაბრუნება და გარანტია</h3><p>ჩაწერე მხოლოდ ამ პროდუქტის რეალური პირობები. ცარიელი ველები საჯაროდ არ გამოჩნდება.</p>'+[['sellerReturnsPolicy','დაბრუნების პირობები'],['sellerWarrantyPolicy','გარანტიის პირობები']].map(([key,title])=>'<label><span>'+s(title)+' (სურვილისამებრ)</span><textarea rows="3" maxlength="1000" name="'+key+'">'+s(x[key]||'')+'</textarea></label>').join('')+'</section>'+
   sellerGallery(x)+sellerMedia(x)+
   '<details class="se-seller-variants"'+(x.optionsOpen?' open':'')+'><summary>ვარიანტები და მათი მარაგი</summary>'+
   '<p>მაგალითად, ფერი და ზომა. ჯგუფების შეცვლის შემდეგ შექმენი კომბინაციები.</p>'+
   x.groups.map(sellerGroupMarkup).join('')+
   '<div class="se-seller-actions">'+catalogButton('ჯგუფის დამატება','add-group','','soft')+catalogButton('კომბინაციების შექმნა','build-variants','','soft')+'</div>'+
   x.variants.map((v,i)=>sellerVariantMarkup(v,i,x.images)).join('')+'</details>'+
   '<div class="se-seller-actions">'+catalogButton('მყიდველის ხედის შემოწმება','preview-edit','','soft')+'</div>'+
   feedbackMarkup('save')+'<button type="submit" class="se-seller-button primary" aria-describedby="seSellerFeedback_save"'+(catalogRequest?' disabled':'')+'>'+
   (x.id?'ცვლილებების შენახვა':'მონახაზის შენახვა')+'</button></form>';
 }
 function sellerProductCards(list){
  if(!list.length)return '<p class="se-seller-panel">შენს მაღაზიაში პროდუქტები ჯერ არ არის. დასაწყებად შექმენი მონახაზი.</p>';
  return '<ul class="se-seller-products">'+list.map(p=>'<li><div class="se-seller-product-head">'+sellerPhoto(p.image||p.images?.[0])+
   '<div><h3>'+s(p.title)+'</h3><p>'+s(p.sku||'')+' · '+s(pound(p.price,p.currency))+' · მარაგი: '+s(p.stock??0)+'</p>'+
   sellerStatusChip(p.status)+(p.schedule&&p.status==='draft'?'<p class="se-seller-schedule-state" role="status">'+(p.schedule.state==='pending'?'დაგეგმილია: '+s(new Date(p.schedule.publishAt).toLocaleString('ka-GE')):('ავტომატურად ვერ გამოქვეყნდა. '+s(Object.hasOwn(qualityLabels,p.schedule.error)?qualityLabels[p.schedule.error]:'გადაამოწმე მონაცემები და ხელახლა დაგეგმე.')))+'</p>':'')+'</div></div>'+
   (p.status==='archived'?'<p>არქივშია. აღდგენა მხოლოდ დამაარსებელს შეუძლია.</p>':
    '<div class="se-seller-actions">'+catalogButton('რედაქტირება','edit',p.id,'soft')+
    (p.status==='draft'?catalogButton('გადახედვა და გამოქვეყნება','preview',p.id,'primary'):catalogButton('საჯარო გვერდი','view',p.id,'soft'))+
    (p.status==='active'&&!p.demo?catalogButton('ახალი ვერსიის მონახაზი','revision',p.id,'soft')+catalogButton('QR კოდის ჩამოტვირთვა','qr',p.id,'soft'):'')+
    (!p.demo?catalogButton('ასლის შექმნა','duplicate',p.id,'soft'):'')+
    (p.schedule?.state==='pending'?catalogButton('გეგმის გაუქმება','unschedule',p.id,'soft'):'')+
    catalogButton('არქივში გადატანა','archive',p.id,'soft')+'</div>'+
    '<details class="se-seller-quick-stock"><summary>მარაგის სწრაფი შეცვლა</summary><form class="seSellerQuickStockForm" data-product-id="'+s(p.id)+'">'+
    '<label><span>სრული მარაგი</span><input name="stock" aria-label="'+s(p.title)+' — სრული მარაგი" type="number" inputmode="numeric" min="0" max="1000000" step="1" value="'+s(p.stock??0)+'" required></label>'+
    '<button type="submit" class="se-seller-button soft"'+(catalogRequest?' disabled':'')+'>მარაგის შენახვა</button></form></details>')+'</li>').join('')+'</ul>';
 }
 const bulkEligible=p=>['active','draft'].includes(p.status)&&!p.demo&&!p.variants?.length&&!p.optionGroups?.length;
 const bulkLabels={price:'ფასი',stock:'მარაგი'};
 function sellerBulkPanel(){
  const rows=sellerBulk?.review;
  if(rows)return '<section class="se-seller-panel se-seller-bulk"><h2>ცვლილებების გადამოწმება</h2><p>შეამოწმე '+rows.length+' პროდუქტი. ყველა ცვლილება ერთად შეინახება.</p><ul>'+rows.map(r=>{
   const product=catalog.products.find(x=>x.id===r.id);
   const title=r.title||product?.title||r.id,currency=r.currency||product?.currency;
   const nextOld=r.price!==undefined?(r.expectedOldPrice>r.expectedPrice?Math.max(r.expectedOldPrice,r.price):r.price):r.expectedOldPrice;
   return '<li><strong>'+s(title)+'</strong><p>'+[r.price!==undefined?'ფასი: '+pound(r.expectedPrice,currency)+' → '+pound(r.price,currency):'',r.stock!==undefined?'მარაგი: '+r.expectedStock+' → '+r.stock:'',r.expectedOldPrice>r.expectedPrice&&r.expectedOldPrice!==nextOld?'ძველი ფასი: '+pound(r.expectedOldPrice,currency)+' → '+pound(nextOld,currency):''].filter(Boolean).join(' · ')+'</p></li>';
  }).join('')+'</ul><div class="se-seller-actions">'+catalogButton('უკან რედაქტირებაზე','bulk-back','','soft')+catalogButton('ყველას შენახვა','bulk-apply','','primary')+'</div></section>';
  const products=catalog.products.filter(bulkEligible);
  return '<section class="se-seller-panel se-seller-bulk"><h2>ფასებისა და მარაგის ერთიანად შეცვლა</h2><p>შეცვალე მხოლოდ სასურველი ველები, მაქსიმუმ 25 პროდუქტზე. ვარიანტებიანი პროდუქტები ცალ-ცალკე შეცვალე.</p>'+
   (products.length?'<form id="seSellerBulkForm"><ul>'+products.map(p=>'<li data-bulk-product="'+s(p.id)+'"><strong>'+s(p.title)+'</strong><small>ფასი: '+pound(p.price,p.currency)+' · სრული მარაგი: '+s(p.stock)+'</small><div class="se-seller-fieldpair">'+Object.entries(bulkLabels).map(([field,label])=>'<label><span>'+label+'</span><input name="'+field+':'+s(p.id)+'" '+(field==='price'?sellerMoney:sellerCount)+' placeholder="უცვლელი" value="'+s(sellerBulk.fields?.[p.id]?.[field]||'')+'"></label>').join('')+'</div></li>').join('')+'</ul><div class="se-seller-actions"><button type="submit" class="se-seller-button primary">ცვლილებების გადამოწმება</button>'+catalogButton('გაუქმება','bulk-close','','soft')+'</div></form>':'<p>ამ რეჟიმისთვის შესაფერისი პროდუქტები ჯერ არ არის.</p>'+catalogButton('დახურვა','bulk-close','','soft'))+'</section>';
 }
 let workspaceNewIntent=false;
 function sellerCatalogPanel(){
  const actor=api.state.localUserId;
  if((!catalog||catalogActor!==actor)&&!catalogRequest&&!catalogError)queueMicrotask(()=>readSellerCatalog());
  const toolbar='<div class="se-seller-actions">'+btn('ჩემი მაღაზია','route:seller-dashboard')+(cardOrders()?btn('შეკვეთები',cardOrderRoute):btn('ყიდვის ჩატები','route:purchase-chats'))+(window.ShopEasyGrowth?btn('შეთავაზებები და მოთხოვნები','route:growth-seller'):'')+(!catalogEdit&&catalog?catalogButton('განახლება','reload','','soft'):'')+'</div>';
  if(!catalog||catalogActor!==actor)return toolbar+(catalogError?'<p role="alert">'+s(catalogMessage(catalogError))+'</p>'+catalogButton('ხელახლა ცდა','reload'):'<p role="status">პროდუქტები იტვირთება…</p>');
  if(new URLSearchParams(location.hash.split('?')[1]||'').get('new')==='1'&&!workspaceNewIntent&&!catalogEdit&&!catalogRequest){
   workspaceNewIntent=true;
   queueMicrotask(()=>{if(catalogPage()&&api.state.localUserId===actor&&!catalogEdit)void handleSellerCatalog(catalog.editorDraft?'resume-partial':'new');});
  }
  return '<div class="se-seller-catalog">'+toolbar+(catalogError?'<p class="se-seller-warning" role="alert">'+s(catalogMessage(catalogError))+'</p>':'')+
   (catalogNotice?'<p class="se-seller-success" role="status">'+s(catalogNotice)+'</p>':'')+
   (sellerBulk?sellerBulkPanel():catalogEdit?sellerCatalogForm(catalogEdit):
    '<div class="se-seller-catalog-title"><h2>ჩემი პროდუქტები</h2>'+(!catalog.editorDraft?catalogButton('ახალი პროდუქტი','new','','primary'):'')+'</div>'+
    (catalog.editorDraft?'<section class="se-seller-panel"><h3>დაუმთავრებელი პროდუქტი</h3><p>'+s(catalog.editorDraft.form?.title||'უსათაურო პირადი მონახაზი')+'</p><div class="se-seller-actions">'+catalogButton('გაგრძელება','resume-partial','','primary')+catalogButton('მონახაზის წაშლა','discard-partial','','soft')+'</div></section>':'')+
    (window.ShopEasySellerImport&&catalog.categories.some(x=>x.terminal)?'<div class="se-seller-actions">'+catalogButton('Excel-იდან პროდუქტების დამატება','import-open','','soft')+'</div>':'')+
    (catalog.products.some(bulkEligible)?'<div class="se-seller-actions">'+catalogButton('ფასები / მარაგი ერთიანად','bulk-open','','soft')+'</div>':'')+
    (!catalog.categories.length?'<p>პროდუქტის დამატებამდე დამაარსებელმა უნდა დაამატოს აქტიური კატეგორია.</p>':'')+
    (catalog.hasMore?'<p>ნაჩვენებია ბოლო 250 პროდუქტი.</p>':'')+sellerProductCards(catalog.products)+sellerMedia(null))+'</div>';
 }
 async function catalogCall(body){
  if(catalogRequest||!api.state.localUserId||deskData?.store?.status!=='approved')return null;
  const actor=api.state.localUserId,control=new AbortController();
  catalogRequest=control;
  const timeout=setTimeout(()=>control.abort(),15_000);
  try{
   const r=await fetch(draftEndpoint(actor)+(body?'':'&fresh='+sellerFresh()),{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:control.signal,
    ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
   const result=await r.json().catch(()=>({}));
   if(catalogRequest!==control||api.state.localUserId!==actor)return null;
   if(!r.ok)throw Error((result.error||(r.status===401?'unauthorized':'request_failed'))+(/^[A-F0-9]{12}$/.test(result.trace||'')?'|'+result.trace:''));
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
  if(!sellerLeaf(x.categoryId))throw Error('category_leaf_required');
  if(x.brandId!=='none'&&String(x.brandId)!==legacySellerBrand(x)&&!sellerBrandsFor(x.categoryId).some(b=>String(b.id)===String(x.brandId)))throw Error('brand_category_mismatch');
  const price=sellerNumber(x.price),oldPrice=x.oldPrice===''?price:sellerNumber(x.oldPrice),stock=sellerNumber(x.stock);
  if(price===null||oldPrice===null||oldPrice<price)throw Error('invalid_price');
  if(stock===null||!Number.isInteger(stock))throw Error('invalid_stock');
  const unchangedImages=x.id&&JSON.stringify(x.images)===JSON.stringify((x.original.images?.length?x.original.images:[x.original.image]).filter(Boolean));
  if(!x.images.length||x.images.length>sellerGalleryLimit&&!unchangedImages)throw Error('invalid_gallery');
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
  if(!x.title.trim())throw Error('invalid_title');
  return {...(x.id?{id:x.id}:{}),title:x.title.trim(),price,oldPrice,stock,categoryId:x.categoryId,brandId:x.brandId==='none'?null:x.brandId,...(unchangedImages?{}:{images:x.images}),description:x.description,sellerReturnsPolicy:x.sellerReturnsPolicy||'',sellerWarrantyPolicy:x.sellerWarrantyPolicy||'',weightGrams,specifications,
   ...(optionsChanged?{optionGroups,variants}:{})};
 }
 async function sellerMutation(entity,action,data,success,feedback){
  catalogError='';catalogNotice='';
  const actor=api.state.localUserId;
  const promise=catalogCall({entity,action,data});
  if(catalogPage())api.render();
  const result=await promise;
  if(actor!==api.state.localUserId)return;
  if(result){if(typeof success==='function')success(result);else if(success)catalogNotice=entity==='product'&&action==='publish'&&result.products.some(x=>x.id===data.id&&x.status==='draft')?'განცხადება შემოწმებას ელოდება და საჯაროდ არ ჩანს.':success;}
  else if(feedback&&catalogPage())setSellerFeedback(feedback,catalogMessage(catalogError),'error');
  if(catalogPage())api.render();
  if(result&&['product','bulk'].includes(entity))api.reloadLocalCatalog?.().catch(()=>{});
 }
 async function readableImageType(file){
  const b=new Uint8Array(await file.slice(0,40).arrayBuffer()), magic=(...values)=>values.every((v,i)=>b[i]===v);
  const text=(from,to)=>String.fromCharCode(...b.slice(from,to));
  if(magic(0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a))return 'image/png';
  if(magic(0xff,0xd8,0xff))return 'image/jpeg';
  if(text(0,4)==='RIFF'&&text(8,12)==='WEBP')return 'image/webp';
  if(['GIF87a','GIF89a'].includes(text(0,6)))return 'image/gif';
  if(text(0,2)==='BM')return 'image/bmp';
  if(text(4,8)==='ftyp'){
   if(['avif','avis'].includes(text(8,12)))return 'image/avif';
   if(['heic','heix','hevc','hevx','mif1','msf1'].includes(text(8,12)))return 'image/heic';
  }
  throw Error('source_format');
 }
 async function decodeSellerImage(blob){
  if(typeof createImageBitmap==='function')try{
   const bitmap=await createImageBitmap(blob);return {image:bitmap,close:()=>bitmap.close()};
  }catch{}
  const url=URL.createObjectURL(blob);
  try{
   const image=new Image();
   await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url;});
   return {image,close:()=>URL.revokeObjectURL(url)};
  }catch{URL.revokeObjectURL(url);throw Error('source_format');}
 }
 async function fileAsPng(file){
  const type=await readableImageType(file),decoded=await decodeSellerImage(file.slice(0,file.size,type)),source=decoded.image;
  try{
   const width=source.naturalWidth||source.width,height=source.naturalHeight||source.height;
   if(!width||!height||width>12_000||height>12_000||width*height>48_000_000)throw Error('source_pixels');
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:true});
   if(!ctx)throw Error('invalid_png');
   let ratio=Math.min(1,2048/Math.max(width,height)),blob=null;
   // Leave margin for server-side PNG re-encoding.
   const goal=Math.min(sellerPngLimit,2_450_000);
   for(let i=0;i<8;i++){
    canvas.width=Math.max(1,Math.floor(width*ratio));canvas.height=Math.max(1,Math.floor(height*ratio));
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw Error('invalid_png');
    if(blob.size<=goal)break;
    ratio*=Math.min(.84,Math.sqrt(goal/blob.size)*.9);
   }
   canvas.width=1;canvas.height=1;
   if(!blob||blob.size>goal)throw Error('png_size');
   const base64=await new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||'').split(',')[1]||'');
    reader.onerror=()=>reject(Error('invalid_png'));reader.readAsDataURL(blob);
   });
   const stem=file.name.replace(/\.[^.]*$/,'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,170)||'photo';
   return {filename:stem+'.png',base64};
  }finally{decoded.close();}
 }
 function sellerReviewMissing(p,category){
  const issues=[];
  if(!String(p.title||'').trim())issues.push('დასახელება');
  if(sellerNumber(p.price)===null)issues.push('ფასი');
  if(sellerNumber(p.stock)===null||!Number.isInteger(Number(p.stock)))issues.push('მარაგი');
  if(!sellerLeaf(category||p.categoryId||p.taxonomyNodeId))issues.push('კატეგორიის ბოლო დონე');
  if(!(p.images?.length||p.image))issues.push('მინიმუმ ერთი ფოტო');
  for(const v of p.variants||[]){
   const label=Object.values(v.options||{}).join(' / ')||'ვარიანტი';
   if(!(sellerNumber(v.price)>0))issues.push(label+': მიუთითე დადებითი ფასი');
   if(sellerNumber(v.stock)===null||!Number.isInteger(Number(v.stock)))issues.push(label+': მიუთითე მარაგი');
   if(!v.images?.length&&!(p.optionGroups||[]).some(g=>g.imagesByValue?.[v.options?.[g.id]]?.length))issues.push(label+': მიუბი შესაბამისი ფოტო');
  }
  return issues;
 }
 const qualityLabels={state:'მხოლოდ მონახაზი ქვეყნდება',title:'შეავსე დასახელება',price:'გაასწორე ფასი',stock:'გადაამოწმე სრული და დაჯავშნილი მარაგი',
  category:'აირჩიე მოქმედი კატეგორიის ბოლო დონე',brand:'აირჩიე მოქმედი ბრენდი ან დატოვე ბრენდის გარეშე',photo_missing:'ატვირთე მინიმუმ ერთი ფოტო',
  specifications_invalid:'გაასწორე დამატებული მახასიათებლების სახელები და მნიშვნელობები',photo_invalid:'შეცვალე მიუწვდომელი ან არასწორი ფოტო',variant_invalid:'შეამოწმე ვარიანტების კომბინაციები, ფასი და მარაგი',
  variant_price:'მიუთითე ვარიანტის სწორი დადებითი ფასი',variant_stock:'შეავსე ვარიანტის სრული მარაგი',
  variant_photo:'მიუბი ვარიანტს შესაბამისი ფოტო',variant_photo_invalid:'შეცვალე ვარიანტის მიუწვდომელი ფოტო'};
 function showSellerReview(p,productId,category){
  const actor=api.state.localUserId,shop=catalog?.store?.id;
  document.getElementById('seSellerPreview')?.close();
  const dialog=document.createElement('dialog');dialog.id='seSellerPreview';dialog.className='se-seller-review';dialog.setAttribute('aria-labelledby','seSellerReviewTitle');
  const issues=sellerReviewMissing(p,category);
  dialog.innerHTML='<header><div><h2 id="seSellerReviewTitle">მყიდველის ხედის შემოწმება</h2><p>ეს მხოლოდ პირადი წინასწარი ხედია.</p></div><button type="button" class="se-seller-button soft" data-review-close autofocus>დახურვა</button></header>'+
   (productId?'<div data-quality-summary role="status">პროდუქტი მოწმდება…</div>':issues.length?'<section class="se-seller-warning" role="status"><h3>გამოქვეყნებამდე შეავსე</h3><ul>'+issues.map(k=>'<li>'+s(k)+'</li>').join('')+'</ul></section>':'<p class="se-seller-success">ძირითადი ველები შევსებულია.</p>')+
   '<div data-review-preview></div>'+(productId?'<footer data-quality-controls></footer>':'<p>გამოქვეყნებისთვის ჯერ შეინახე პროდუქტი, შემდეგ სიიდან გადახედე.</p>');
  const sample={...p,sellerId:shop,title:p.title||'უსათაურო პროდუქტი',price:p.price??0,image:p.image||'shopping-bags.png',images:p.images?.length?p.images:['shopping-bags.png']};
  try{
   const t=document.createElement('template');t.innerHTML=api.referenceSellerPreview(sample);
   const main=t.content.querySelector('main'), pane=dialog.querySelector('[data-review-preview]');
   for(const node of main.querySelectorAll('.ref-detail-toolbar,.shop-gallery-dialog,.shop-gallery-expand,.shop-gallery-toggle,.ref-gallery-prev,.ref-gallery-next,.ref-gallery-progress,.ref-detail-qty,.ref-related-head,.ref-related-products,.ref-reviews-link,[data-city-quote],form'))node.remove();
   for(const node of main.querySelectorAll('[data-act]')){node.removeAttribute('data-act');if(!node.closest('.ref-detail-thumbs'))node.disabled=true;}
   for(const img of main.querySelectorAll('img[src]')){
    const hash=img.getAttribute('src').match(/(?:^|\/)media\/([a-f0-9]{64})\.png$/)?.[1];
    const asset=hash&&catalog.media.find(x=>x.hash===hash&&!x.archived);
    if(asset?.previewUrl==='/api/v1/seller/catalog/media?hash='+hash)img.setAttribute('src',asset.previewUrl);
   }
   if(p.price==null){const price=main.querySelector('.ref-detail-cost strong');if(price)price.textContent='ფასი დასამატებელია';}
   const display=document.createElement('div');display.className=main.className;display.append(...main.childNodes);pane.append(display);
   pane.addEventListener('click',e=>{
    const thumb=e.target.closest('.ref-detail-thumbs button');if(!thumb)return;
    const next=thumb.querySelector('img'),big=pane.querySelector('.ref-detail-main');if(next&&big)big.src=next.src;
    for(const node of pane.querySelectorAll('.ref-detail-thumbs button')){node.classList.toggle('selected',node===thumb);node.setAttribute('aria-pressed',String(node===thumb));}
    const tabs=[...pane.querySelectorAll('.ref-detail-thumbs button')],meter=pane.querySelector('.ref-gallery-indicator');if(meter)meter.textContent=(tabs.indexOf(thumb)+1)+' / '+tabs.length;
   });
  }catch{dialog.querySelector('[data-review-preview]').textContent='წინასწარი ხედი ამჟამად ვერ ჩაიტვირთა.';dialog.querySelector('[data-review-publish]')?.remove();}
  dialog.addEventListener('click',async e=>{
   if(e.target.closest('[data-review-close]')){dialog.close();return;}
   if(!e.target.closest('[data-review-publish]')||catalogRequest||!catalogPage()||api.state.localUserId!==actor||catalog?.store?.id!==shop||catalog.products.find(x=>x.id===productId)?.status!=='draft')return;
   dialog.close();await sellerMutation('product','publish',{id:productId},'პროდუქტი გამოქვეყნდა.');
  });
  dialog.addEventListener('submit',async e=>{
   if(!e.target.matches('[data-schedule-form]'))return;
   e.preventDefault();
   if(catalogRequest||!catalogPage()||api.state.localUserId!==actor||catalog?.store?.id!==shop)return;
   const input=e.target.elements.namedItem('publishAt'),date=new Date(input.value);
   if(!Number.isFinite(date.getTime())||date.getTime()-Date.now()<120_000){input.setCustomValidity(catalogMessage('seller_schedule_invalid'));input.reportValidity();return;}
   dialog.close();await sellerMutation('product','schedule',{id:productId,publishAt:date.toISOString()},'გამოქვეყნება დაიგეგმა. პროდუქტის შეცვლის შემდეგ თარიღი ხელახლა დაადასტურე.');
  });
  dialog.addEventListener('input',e=>{if(e.target.name==='publishAt')e.target.setCustomValidity('');});
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);dialog.showModal();
  if(productId)void catalogCall({entity:'product',action:'quality',data:{id:productId}}).then(result=>{
   if(!dialog.isConnected||!dialog.open||!catalogPage()||actor!==api.state.localUserId||shop!==catalog?.store?.id)return;
   const section=dialog.querySelector('[data-quality-summary]'), quality=result?.quality;
   if(!quality){section.textContent=catalogMessage(catalogError);return;}
   section.innerHTML=(quality.issues.length?'<section class="se-seller-warning"><h3>გამოქვეყნებამდე გაასწორე</h3><ul>'+quality.issues.map(key=>'<li>'+s(qualityLabels[key]||'გადაამოწმე პროდუქტის მონაცემები')+'</li>').join('')+'</ul></section>':'<p class="se-seller-success">გამოქვეყნების შემოწმება გავლილია.</p>')+
    (quality.variantIssues?.length?'<h4>რომელი ვარიანტებია შესავსები</h4><ul>'+quality.variantIssues.map(row=>'<li><strong>'+s(Object.values(row.options||{}).join(' / '))+'</strong>: '+row.issues.map(k=>s(qualityLabels[k]||k)).join('; ')+'</li>').join('')+'</ul>':'')+
    (quality.suggestions?.length?'<p>სურვილისამებრ დაამატე: '+quality.suggestions.map(k=>k==='description'?'აღწერა':'მახასიათებლები').map(s).join(', ')+'.</p>':'');
   if(!quality.issues.length)dialog.querySelector('[data-quality-controls]').innerHTML=
    '<button type="button" class="se-seller-button primary" data-review-publish>პროდუქტის გამოქვეყნება</button><form data-schedule-form><label><span>გამოქვეყნების თარიღი და დრო (შენი მოწყობილობის დროით)</span><input type="datetime-local" name="publishAt" required></label><p>შეგიძლია დაგეგმო 2 წუთიდან 180 დღემდე. თუ მონახაზს შეცვლი, თარიღი ხელახლა დაადასტურე.</p><button class="se-seller-button soft" type="submit">გამოქვეყნების დაგეგმვა</button></form>';
  });
 }
 async function handleSellerCatalog(action,arg){
  if(catalogRequest||catalogReading||!catalogPage())return;
  captureSellerEdit();
  catalogError='';catalogNotice='';
  if(action==='reload'){sellerBulk=null;await readSellerCatalog(true);return;}
  if(!catalog||catalogActor!==api.state.localUserId)return;
  const x=catalogEdit,product=catalog.products.find(p=>p.id===arg),files=catalog.media.filter(f=>!f.archived&&typeof f.path==='string');
  if(['revision','qr'].includes(action)&&!x&&product?.status==='active'&&!product.demo&&window.ShopEasySellerRevision){
   const actor=api.state.localUserId,storeId=catalog.store.id;
   const config={actor,product,files,
    current:()=>catalogPage()&&api.state.localUserId===actor&&deskData?.store?.status==='approved'&&deskData.store.id===storeId&&catalog?.store?.id===storeId,
    refresh:()=>readSellerCatalog(true)};
   void window.ShopEasySellerRevision[action==='qr'?'qr':'open'](config);return;
  }
  if(action==='import-open'&&!x&&!sellerBulk&&window.ShopEasySellerImport){
   const actor=api.state.localUserId,storeId=catalog.store.id;
   window.ShopEasySellerImport.open({actor,storeId,catalog,
    current:()=>catalogPage()&&api.state.localUserId===actor&&deskData?.store?.status==='approved'&&deskData.store.id===storeId&&catalog?.store?.id===storeId,
    refresh:()=>readSellerCatalog(true)});
   return;
  }
  if(action==='bulk-open'&&!x){sellerBulk={fields:Object.create(null),review:null};api.render();return;}
  if(action==='bulk-close'&&sellerBulk){sellerBulk=null;api.render();return;}
  if(action==='bulk-back'&&sellerBulk){sellerBulk.review=null;api.render();return;}
  if(action==='bulk-apply'&&sellerBulk?.review){
   const rows=sellerBulk.review.map(({title,currency,...row})=>row),actor=api.state.localUserId;
   await sellerMutation('bulk','update',{rows},()=>{sellerBulk=null;catalogNotice='ცვლილებები შენახულია ყველა არჩეულ პროდუქტზე.';});
   if(actor===api.state.localUserId&&catalogError==='seller_bulk_changed'&&sellerBulk){sellerBulk=null;await readSellerCatalog(true);if(catalogPage()){catalogError='seller_bulk_changed';api.render();}}
   return;
  }

  if(action==='new'||action==='resume-partial'){
   if(action==='new'&&catalog.editorDraft||action==='resume-partial'&&!catalog.editorDraft)return;
   sellerFeedback={};catalogFile=null;catalogEdit=catalog.editorDraft?restoreEditorDraft(catalog.editorDraft):createCatalogEdit();
   api.render();document.getElementById('seSeller_title')?.focus();return;
  }
  if(action==='save-partial'&&x&&!x.id){clearPartialTimer();await savePartial(x,{explicit:true});return;}
  if(action==='discard-partial'&&!x&&catalog.editorDraft&&!partialRequest){
   if(!confirm('წავშალოთ დაუმთავრებელი პროდუქტის მონახაზი? ატვირთული ფოტოები შენს ბიბლიოთეკაში დარჩება.'))return;
   try {if(await editorDraftCall('discard',{revision:catalog.editorDraft.revision}))catalogNotice='პირადი მონახაზი წაიშალა.';}
   catch(error){catalogError=error.message;}if(catalogPage())api.render();return;
  }
  if(action==='edit'&&product&&product.status!=='archived'){sellerFeedback={};catalogFile=null;catalogEdit=createCatalogEdit(product);api.render();document.getElementById('seSeller_title')?.focus();return;}
  if(action==='close'){
   if(x&&!x.id){
    clearPartialTimer();if(x.privateTask)await x.privateTask;
    const saved=await savePartial(x,{explicit:true});
    if(catalogEdit!==x)return;
    if(!saved&&!confirm('ბოლო ცვლილებები ვერ შეინახა. გინდა რედაქტორის დახურვა?'))return;
   }
   sellerFeedback={};catalogFile=null;catalogEdit=null;api.render();return;
  }
  if(action==='duplicate'&&product&&!product.demo&&product.status!=='archived'){
   await sellerMutation('product','duplicate',{id:product.id},'ასლი შეიქმნა პირად მონახაზად. პროდუქტის კოდი შეიცვალა; მარაგი არ გადატანილა.');return;
  }
  if(action==='unschedule'&&product?.schedule?.state==='pending'){
   await sellerMutation('product','unschedule',{id:product.id},'დაგეგმილი გამოქვეყნება გაუქმდა.');return;
  }
  if(action==='view'&&product?.status==='active'){try{await api.reloadLocalCatalog?.();api.go('detail?id='+encodeURIComponent(product.id));}catch{api.toast('პროდუქტის ჩატვირთვა ვერ მოხერხდა');}return;}
  if(action==='preview'&&product?.status==='draft'){showSellerReview(product,product.id);return;}
  if(action==='preview-edit'&&x){
   let groups=[];try{groups=cleanSellerGroups(x.groups);}catch{}
   const path=sellerPath(x.categoryId),brand=catalog.brands.find(b=>String(b.id)===String(x.brandId));
   const p={...x,id:x.id||'seller-preview',sellerId:catalog.store.id,optionGroups:groups,category:path[0]?.id,categoryLabel:path.at(-1)?.title,
    image:x.images[0],brand:brand?.name||'',price:sellerNumber(x.price),oldPrice:sellerNumber(x.oldPrice),stock:sellerNumber(x.stock)};
   showSellerReview(p,null,x.categoryId);return;
  }
  if(action==='archive'&&product&&product.status!=='archived'){
   if(!confirm('გადავიტანოთ პროდუქტი არქივში? საიტიდან მოიხსნება და მხოლოდ დამაარსებელი შეძლებს აღდგენას.'))return;
   await sellerMutation('product','archive',{id:product.id},'პროდუქტი არქივში გადავიდა.');return;
  }
  if(action==='clear-upload'){catalogFile=null;setSellerFeedback('upload');api.render();document.getElementById('seSellerUploadFile')?.focus();return;}
  if(action==='upload'){
   const field=document.getElementById('seSellerUploadFile'),pending=catalogFile||[];
   const actor=api.state.localUserId,available=x?sellerGalleryLimit-x.images.length:sellerGalleryLimit;
   if(!pending.length){setSellerFeedback('upload','ფოტო არ აგირჩევია.','error');return;}
   if(pending.length>available){setSellerFeedback('upload',catalogMessage('gallery_full'),'error');return;}
   const issues=pending.map(fileProblem).filter(Boolean);
   if(issues.length){catalogFile=null;if(field)field.value='';setSellerFeedback('upload',issues[0],'error');return;}
   const rejected=[],work=Symbol();let sent=0,attached=0;
   catalogReading=work;catalogFile=null;if(field){field.value='';field.disabled=true;}
   document.querySelectorAll('[data-act="local-seller-catalog-upload"],[data-act="local-seller-catalog-clear-upload"]').forEach(button=>button.disabled=true);
   try{
    for(const [index,file] of pending.entries()){
     if(actor!==api.state.localUserId||!catalogPage()||x!==catalogEdit)return;
     setSellerFeedback('upload','ფოტო მუშავდება და იტვირთება ('+(index+1)+' / '+pending.length+')…','working');
     try{
      const payload=await fileAsPng(file);
      if(actor!==api.state.localUserId||!catalogPage()||x!==catalogEdit)return;
      if(!payload.base64)throw Error('invalid_png');
      const result=await catalogCall({entity:'media',action:'upload',data:payload});
      if(actor!==api.state.localUserId||!catalogPage()||x!==catalogEdit)return;
      if(!result)throw Error(catalogError||'request_failed');
      sent++;
      const fresh=result.uploadedMedia?.path||result.media.find(f=>f.hash===result.uploadedHash)?.path;
      if(x&&fresh&&result.media.some(f=>!f.archived&&f.path===fresh)&&!x.images.includes(fresh)&&x.images.length<sellerGalleryLimit){x.images.push(fresh);if(attached===0)x.galleryOpen=fresh;attached++;}
     }catch(e){rejected.push({file,error:catalogMessage(e.message)});}
    }
    if(attached&&x&&!x.id){clearPartialTimer();if(x.privateTask)await x.privateTask;await savePartial(x,{explicit:true});}
    if(actor!==api.state.localUserId||!catalogPage()||x!==catalogEdit)return;
    catalogFile=rejected.length?rejected.map(i=>i.file):null;
    const message=sent?(attached?'პროდუქტს დაემატა '+attached+' ფოტო.':'ატვირთულია '+sent+' ფოტო. აირჩიე „ჩემი ფოტოებიდან“.'):'';
    setSellerFeedback('upload',[message,rejected.length?rejected[0].error:''].filter(Boolean).join(' '),rejected.length?'error':'success');
    if(x?.images.length)setSellerFeedback('save');
    if(rejected.length>0&&sent>0)catalogError='';
   }finally{if(catalogReading===work){catalogReading=false;if(actor===api.state.localUserId&&catalogPage()){
    api.render();
    (catalogFile?.length?document.querySelector('[data-act="local-seller-catalog-upload"]'):document.querySelector('.se-seller-gallery-photo[open] summary')||document.getElementById('seSellerUploadFile'))?.focus({preventScroll:true});
   }}}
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
   if(x.images.length>=sellerGalleryLimit)catalogError='gallery_full';else x.images.push(files[i].path);
  }else if(action==='remove-photo'&&validIndex&&x.images[i]){
   const [removed]=x.images.splice(i,1);if(x.galleryOpen===removed)x.galleryOpen=x.images[Math.min(i,x.images.length-1)];
   for(const v of x.variants)if(v.images?.includes(removed)){v.images=v.images.filter(p=>p!==removed);if(!v.images.length)delete v.images;}
  }else if(action==='primary-photo'&&validIndex&&x.images[i]){x.galleryOpen=x.images[i];x.images.unshift(...x.images.splice(i,1));}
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
  planPartial();api.render();
 }
 function loadDesk(force=false){
  const key=api.state.localUserId;
  if(!key||deskLoad||(!force&&deskKey===key&&Date.now()-deskAt<5_000))return;
  const previousStore=deskKey===key?deskData?.store:null;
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
   finally{clearTimeout(timeout);if(deskLoad===controller){deskLoad=null;
    // Returning from the OS file chooser can refresh store status without changing it.
    const sameApproved=previousStore?.status==='approved'&&deskData?.store?.status==='approved'&&previousStore.id===deskData.store.id;
    if(liveDeskPages.has(api.state.page)&&!(catalogPage()&&sameApproved&&(catalogEdit||catalogFile?.length||catalogReading)))api.render();
   }}
  })();
 }
 function sellerWorkspace(store){
  const previous=document.querySelector('.se-workspace');
  const same=previous?.dataset.workspaceStore===String(store.id);
  const isOpen=key=>same&&!!previous.querySelector('details[data-seller-fold="'+key+'"]')?.open;
  const glyph=(name)=>'<img alt="" src="/assets/icons/'+name+'-purple.png" width="22" height="22">';
  const tile=(title,desc,action,icon)=>'<button type="button" class="se-seller-dash-tile" data-act="'+s(action)+'"><span class="se-workspace-icon">'+glyph(icon)+'</span><span><strong>'+s(title)+'</strong><small>'+s(desc)+'</small></span><i aria-hidden="true">›</i></button>';
  const fold=(key,title,icon,content)=>'<details class="se-workspace-fold" data-seller-fold="'+key+'"'+(isOpen(key)?' open':'')+'><summary><span class="se-workspace-icon">'+glyph(icon)+'</span><strong>'+title+'</strong><i aria-hidden="true">›</i></summary>'+content+'</details>';
  return '<section class="se-seller-dash se-workspace" data-workspace-store="'+s(store.id)+'">'+
   '<header class="se-seller-hero"><div><p>გამყიდველის სამუშაო სივრცე</p><h1>'+s(store.name)+'</h1>'+
   '<span class="se-seller-approval">✓ დამტკიცებული მაღაზია</span></div><img alt="" src="/assets/img/brand-bags.png" width="58" height="58"></header>'+
   '<button type="button" class="se-workspace-primary" data-act="route:seller-products?new=1"><span aria-hidden="true">+</span> პროდუქტის დამატება</button>'+
   '<section class="se-workspace-block" aria-labelledby="se-workspace-actions"><h2 id="se-workspace-actions">მაღაზიის მართვა</h2>'+
   '<nav aria-label="მაღაზიის მართვა">'+
   tile('ჩემი პროდუქტები','ფასები და მონახაზები','route:seller-products','package')+
   tile('შეკვეთები',cardOrders()?'გადახდის სტატუსი, მომზადება და გაგზავნა':'გადახდა, გაგზავნა და მიმოწერა',cardOrderRoute,'truck')+
   (cardOrders()?tile('ონლაინ ფინანსები','გადახდები, დაბრუნებები და გამოთვლილი წილი','route:seller-stripe-finance','credit-card')+
     tile('კუპონები და კრედიტი','შენი მაღაზიის აქციების მართვა','route:seller-stripe-store-rewards','gift'):'')+
   '<a class="se-seller-dash-tile" href="#/order-notifications" data-demo-notice-link><span class="se-workspace-icon">'+glyph('mail')+'</span><span><strong>შეკვეთების შეტყობინებები</strong><small>ახალი შეკვეთები და პასუხები</small></span><i aria-hidden="true">›</i></a>'+
   (cardOrders()?'':tile('შეკვეთები და მარაგი','შეფუთვა და ნაშთები','route:shop-operations','truck')+
   tile('ყიდვის ჩატები','მყიდველებთან მიმოწერა','route:purchase-chats','mail'))+
   tile('საჯარო მაღაზია','მყიდველის ხედით','local-seller-public:'+store.id,'eye')+'</nav>'+
   (cardOrders()?'<p>ახალი შეკვეთა მოამზადე მხოლოდ მას შემდეგ, რაც Stripe გადახდას დაადასტურებს. შეკვეთასთან დაკავშირებული მიმოწერა მის დეტალებშია.</p>':'')+'</section>'+
   (cardOrders()?'':'<div data-seller-worklist-slot></div>')+
   (window.ShopEasySellerPause?.panel()||'')+
   '<section class="se-workspace-block" aria-labelledby="se-workspace-settings"><h2 id="se-workspace-settings">მიწოდება და პარამეტრები</h2>'+
   fold('pickup','ადგილზე გატანის დროები','pin','<div data-seller-pickup-slot></div>')+
   (window.ShopEasyCityDelivery?.manage(false,same&&!!previous.querySelector('[data-city-rates]')?.open)||'')+
   (api.sellerTaxonomyHistory?.()||'')+
   fold('guide','როგორ გამოვაქვეყნო პროდუქტი?','info','<p>შეავსე დეტალები, დაამატე ფოტოები და შეინახე მონახაზი. შემდეგ გახსენი პროდუქტი და აირჩიე „გამოქვეყნება“.</p>')+
   (cardOrders()?fold('archive','წინა შეკვეთების არქივი','mail','<p>ძველი შეკვეთები და მიმოწერები შენახულია. ახალი შეკვეთები იხსნება „შეკვეთებიდან“.</p>'+
    tile('ძველი მიმოწერები','ადრინდელი შეკვეთებისა და მიმოწერის ნახვა','route:seller-messages','mail')):'')+
   '</section>'+
   '<section class="se-workspace-block" aria-labelledby="se-workspace-offers"><h2 id="se-workspace-offers">შეთავაზებები მაღაზიებისთვის</h2>'+
   (api.sellerOfferBanner?.()||'')+'</section></section>';
 }
 function liveSellerDesk(page){
  const workspace=page==='seller-dashboard'||page==='seller-store';
  const wrap=(h,body)=>'<main class="screen p4-screen se-account-page has-nav'+(workspace?' se-seller-workspace-page':'')+'"><div class="se-account-toolbar">'+btn('პროფილი','route:profile')+(workspace?btn('განახლება','local-seller-live-refresh'):'<span>ShopEasy</span>')+'</div>' +(h?'<header class="se-account-intro"><div><p>გამყიდველის სივრცე</p><h1>'+s(h)+'</h1></div></header>':'')+body+'</main>';
  if(window.ShopEasyAccountLoading)return wrap('ჩემი მაღაზია','<p role="status">ანგარიში მოწმდება…</p>');
  if(!api.state.localUserId)return wrap('ჩემი მაღაზია','<p>შედი შენს ანგარიშში.</p>'+btn('შესვლა','route:login'));
  if(!deskData||deskKey!==api.state.localUserId){queueMicrotask(()=>loadDesk());return wrap('ჩემი მაღაზია','<p role="status">მაღაზია იტვირთება…</p>');}
  if(deskData.error)return wrap('ჩემი მაღაზია','<p role="alert">მაღაზიის მონაცემები ვერ ჩაიტვირთა.</p>'+btn('ხელახლა ცდა','local-seller-live-refresh'));
  const {store}=deskData;
  if(page==='seller-messages')return cardOrders()?wrap('ძველი მიმოწერები','<p>აქ არის ადრინდელი მიმოწერები, რომლებშიც მონაწილეობ. ახალი მიმოწერა შესაბამის შეკვეთაში გახსენი.</p>'+btn('ძველი მიმოწერების გახსნა','route:purchase-chats')+btn('ახალი შეკვეთები',cardOrderRoute)):
   wrap('ყიდვის ჩატები','<p>ნახე მიმოწერები, რომლებშიც მონაწილეობ.</p>'+btn('მიმოწერების გახსნა','route:purchase-chats'));
  if(store?.status!=='approved')return wrap('ჩემი მაღაზია','<p role="status">'+s(states[store?.status]||'ამ ანგარიშზე მაღაზიის განაცხადი ვერ მოიძებნა.')+'</p><div class="se-account-actions">'+btn('სტატუსის განახლება','local-seller-live-refresh')+btn('მაღაზიის განაცხადი','route:store-application')+'</div>');
  if(page==='seller-products')return wrap('პროდუქტების მართვა',sellerCatalogPanel());
  if(cardOrders()){
   const commandCenter=window.ShopEasySellerCommandCenter?.render({store,api,page});
   if(commandCenter)return commandCenter;
  }
  return wrap(null,sellerWorkspace(store));
 }
 for(const k of Object.keys(api.views).filter(k=>k.startsWith('seller-'))){const old=api.views[k];api.views[k]=()=>window.ShopEasyPublicStore&&liveDeskPages.has(k)?liveSellerDesk(k):window.ShopEasyLocalBackend?view(k):old();}
 api.views.marketplace=()=>publicView(false);api.views['marketplace-store']=()=>publicView(true);
 document.addEventListener('click',e=>{
  const act=e.target.closest('[data-act]')?.dataset.act||'';if(!window.ShopEasyLocalBackend||!act.startsWith('local-seller-'))return;
  e.preventDefault();e.stopImmediatePropagation();const [a,id]=act.split(':');
  if(a.startsWith('local-seller-catalog-')){void handleSellerCatalog(a.slice('local-seller-catalog-'.length),id);return;}
  if(a==='local-seller-product'){api.reloadLocalCatalog().then(()=>{api.go('detail?id='+encodeURIComponent(id));}).catch(()=>api.toast('პროდუქტის ჩატვირთვა ვერ მოხერხდა'));return;}
  if(a==='local-seller-public-retry'){publicData=null;void loadPublic(publicKey);api.render();return;}
  if(a==='local-seller-public'){publicData=null;location.hash='/marketplace-store?id='+encodeURIComponent(id);return;}
  if(busy)return;
  if(a==='local-seller-live-refresh'){loadDesk(true);api.refreshSellerOffers?.();api.purchaseWorklistChanged?.();window.ShopEasySellerPause?.refresh?.();return;}
  if(a==='local-seller-refresh'){error='';refresh();}
  if(a==='local-seller-close'){edit=null;api.render();}
  if(a==='local-seller-edit'){edit=(data?.products||[]).find(p=>p.id===id)||{};api.render();}
  if(a==='local-seller-archive'&&confirm('პროდუქტი გადავიტანოთ არქივში?'))refresh({entity:'product',action:'archive',data:{id}});
 },true);
 function liveSellerField(target){
  if(!catalogEdit||target.form?.id!=='seSellerCatalogForm')return;
  const name=target.name;
  if(target.dataset.sellerSpec){
   const text=target.form.elements.specText;
   catalogEdit.specText=specWrite(text.value,target.dataset.sellerSpec,target.value);
   text.value=catalogEdit.specText;
   return;
  }
  if(sellerProductFields.includes(name)){
   catalogEdit[name]=target.value;
   if(name==='specText')for(const el of target.form.querySelectorAll('[data-seller-spec]')){
    const value=specRead(target.value,el.dataset.sellerSpec);
    el.value=el.dataset.sellerSpec==='მდგომარეობა'?window.ShopEasyCatalogUpgrades?.condition(value)||'':value;
   }
   return;
  }
  const group=/^group(Label|Values)(\d+)$/.exec(name);
  if(group){
   const row=catalogEdit.groups[Number(group[2])];
   if(row)row[group[1]==='Label'?'label':'valuesText']=target.value;
   return;
  }
  const variant=/^variant(Price|OldPrice|Stock)(\d+)$/.exec(name);
  if(!variant)return;
  const row=catalogEdit.variants[Number(variant[2])];
  if(!row)return;
  const key=variant[1].charAt(0).toLowerCase()+variant[1].slice(1);row[key]=target.value;
 }
 document.addEventListener('click',e=>{
  const choice=e.target.closest?.('[data-seller-category-choice]');if(!choice||!choice.closest('#seSellerCatalogForm'))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!catalogRequest&&!catalogReading)selectSellerCategory(Number(choice.dataset.sellerChoiceLevel),choice.dataset.sellerCategoryChoice,true);
 },true);
 document.addEventListener('click',e=>{
  const picker=document.querySelector('#seSellerCatalogForm .se-seller-brand-picker[open]');
  const choice=e.target.closest?.('[data-seller-brand-choice]');
  if(!choice||!picker?.contains(choice)){
   if(picker&&!picker.contains(e.target))picker.open=false;
   return;
  }
  e.preventDefault();e.stopImmediatePropagation();
  if(!catalogEdit||catalogRequest||catalogReading)return;
  const value=choice.dataset.sellerBrandChoice;
  if(value!=='none'&&value!==legacySellerBrand(catalogEdit)&&!sellerBrandsFor(catalogEdit.categoryId).some(b=>String(b.id)===value))return;
  captureSellerEdit();
  catalogEdit.brandId=value;
  picker.open=false;
  planPartial();api.render();
  document.getElementById('seSellerBrandSummary')?.focus({preventScroll:true});
 },true);
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  const picker=e.target.closest?.('.se-seller-brand-picker[open]');
  if(picker){e.preventDefault();e.stopImmediatePropagation();picker.open=false;picker.querySelector('summary')?.focus();}
 },true);
 document.addEventListener('error',e=>{
  if(e.target.matches?.('[data-seller-brand-photo]'))e.target.hidden=true;
 },true);
 document.addEventListener('input',e=>{liveSellerField(e.target);if(e.target.form?.id==='seSellerCatalogForm'&&e.target.type!=='file')planPartial();});
 document.addEventListener('click',e=>{
  const reset=e.target.closest?.('[data-variant-photos-reset]');if(!reset)return;
  e.preventDefault();e.stopImmediatePropagation();updateSellerVariantPhotos(reset,true);
 },true);
 document.addEventListener('change',e=>{
  if(e.target.matches?.('[data-variant-photo-path]')){updateSellerVariantPhotos(e.target);return;}
  if(e.target.id==='seSellerUploadFile'){
   const files=Array.from(e.target.files||[]),free=catalogEdit?sellerGalleryLimit-catalogEdit.images.length:sellerGalleryLimit;
   e.target.value='';
   if(!files.length||catalogRequest||catalogReading)return;
   const fileKey=f=>JSON.stringify([f.name,f.size,f.lastModified]);
   const queue=new Map((catalogFile||[]).map(f=>[fileKey(f),f]));
   for(const file of files)queue.set(fileKey(file),file);
   const problem=queue.size>free?catalogMessage('gallery_full'):files.map(fileProblem).find(Boolean);
   if(problem){setSellerFeedback('upload',problem,'error');return;}
   captureSellerEdit();
   catalogFile=[...queue.values()];
   setSellerFeedback('upload','არჩეულია '+catalogFile.length+' / '+free+' ფოტო.','working');
   api.render();
   (catalogFile.length===free?document.querySelector('[data-act="local-seller-catalog-upload"]'):document.getElementById('seSellerUploadFile'))?.focus({preventScroll:true});
  }else if(catalogEdit&&e.target.dataset.sellerCategoryLevel!==undefined){
   selectSellerCategory(Number(e.target.dataset.sellerCategoryLevel),e.target.value);
  }else {liveSellerField(e.target);if(e.target.form?.id==='seSellerCatalogForm')planPartial();}
 });
 document.addEventListener('toggle',e=>{
  if(!catalogEdit||!e.target.isConnected||!e.target.closest('#seSellerCatalogForm'))return;
  if(e.target.matches('details.se-seller-variants'))catalogEdit.optionsOpen=e.target.open;
  if(e.target.matches('details.se-seller-media'))catalogEdit.mediaOpen=e.target.open;
  if(e.target.matches('details.se-seller-spec-details'))catalogEdit.specOpen=e.target.open;
 },true);
 document.addEventListener('invalid',e=>{
  if(e.target.form?.id!=='seSellerCatalogForm')return;
  const name=e.target.closest('label')?.querySelector('span')?.textContent?.trim();
  setSellerFeedback('save',name?'შეამოწმე ველი: '+name+'.':'შეავსე სავალდებულო ველები.','error');
 },true);
 document.addEventListener('input',e=>{
  const field=e.target;if(field.form?.id!=='seSellerBulkForm'||!sellerBulk)return;
  const [key,id]=field.name.split(':');if(!Object.hasOwn(bulkLabels,key)||!id)return;
  (sellerBulk.fields[id]??={})[key]=field.value;
 });
 document.addEventListener('submit',e=>{
  if(e.target.id==='seSellerBulkForm'){
   e.preventDefault();e.stopImmediatePropagation();if(!sellerBulk||catalogRequest||!catalogPage())return;
   const form=new FormData(e.target),rows=[];catalogError='';
   for(const p of catalog.products.filter(bulkEligible)){
    const price=form.get('price:'+p.id), stock=form.get('stock:'+p.id);
    const amount=price===''||price===null?undefined:sellerNumber(price),quantity=stock===''||stock===null?undefined:sellerNumber(stock);
    if(amount===null||typeof amount==='number'&&Math.abs(Math.round(amount*100)-amount*100)>0.00001||quantity!==undefined&&!Number.isSafeInteger(quantity)){catalogError='seller_bulk_invalid';api.render();return;}
    if((amount===undefined||amount===Number(p.price))&&(quantity===undefined||quantity===p.stock))continue;
    rows.push({id:p.id,expectedPrice:Number(p.price),expectedOldPrice:Number(p.oldPrice??p.price),expectedStock:p.stock,...(amount!==undefined&&amount!==Number(p.price)?{price:amount}:{}),...(quantity!==undefined&&quantity!==p.stock?{stock:quantity}:{})});
   }
   if(!rows.length||rows.length>25){catalogError='seller_bulk_invalid';api.render();return;}
   const state=sellerBulk,actor=api.state.localUserId,promise=catalogCall({entity:'bulk',action:'preview',data:{rows}});
   api.render();
   void promise.then(result=>{
    if(actor!==api.state.localUserId||state!==sellerBulk||!catalogPage())return;
    if(result?.bulkPreview)state.review=result.bulkPreview;
    api.render();document.querySelector('[data-act="local-seller-catalog-bulk-apply"]')?.focus();
   });return;
  }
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
   if(catalogFile?.length){setSellerFeedback('save','ჯერ ატვირთე არჩეული ფოტოები ან გაასუფთავე არჩევანი.','error');return;}
   try{
    const x=catalogEdit,existing=Boolean(x.id),payload=sellerPayload(x),actor=api.state.localUserId;
    if(x.savingFinal)return;
    clearPartialTimer();x.savingFinal=true;
    setSellerFeedback('save','მონაცემები ინახება…','working');
    void (async()=>{
     try{
      if(x.privateTask)await x.privateTask;
      if(catalogEdit!==x||actor!==api.state.localUserId||!catalogPage())return;
      if(x.privateConflict){setSellerFeedback('save',catalogMessage('seller_editor_draft_conflict'),'error');return;}
      if(!existing&&x.privateRevision)payload.editorDraftRevision=x.privateRevision;
      await sellerMutation('product','save',payload,()=>{sellerFeedback={};catalogFile=null;catalogEdit=null;catalogNotice=existing?'ცვლილებები შენახულია.':'პროდუქტი მონახაზად შეინახა.';},'save');
     }finally{x.savingFinal=false;}
    })();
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
 window.addEventListener('eshop-account-changed',()=>{document.getElementById('seSellerPreview')?.close();data=null;owner=null;edit=null;error='';deskLoad?.abort();deskLoad=null;deskKey=null;deskData=null;deskAt=0;workspaceNewIntent=false;resetCatalog();});
 window.addEventListener('pagehide',()=>{const x=catalogEdit;if(x&&!x.id){clearPartialTimer();void savePartial(x,{keepalive:true});}});
 window.addEventListener('focus',()=>{
  if(!window.ShopEasyPublicStore||!liveDeskPages.has(api.state.page))return;
  loadDesk();
  if(catalogPage()&&deskData?.store?.status==='approved'&&catalog&&!catalogEdit&&!catalogRequest)void readSellerCatalog();
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&window.ShopEasyPublicStore&&liveDeskPages.has(api.state.page))loadDesk();});
 window.addEventListener('hashchange',()=>{if(!location.hash.startsWith('#/seller-products?new=1'))workspaceNewIntent=false;window.ShopEasySellerImport?.close();document.getElementById('seSellerPreview')?.close();edit=null;if(window.ShopEasyPublicStore&&liveDeskPages.has(location.hash.replace(/^#\/?/,'').split('?')[0]))loadDesk();if(!window.ShopEasyPublicStore&&location.hash.includes('seller-')&&api.state.localUserId&&!busy){data=null;error='';refresh();}if(location.hash==='#/marketplace'){publicKey='';publicData=null;api.render();}});
})();