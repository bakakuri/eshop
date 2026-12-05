/* ShopEasy v2: one product collection, category > subcategory > brand, local-only demo. */
(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const {state,views,safe,render,go,pound,referenceProductCard,referenceCompactHeading,photo}=api;
 const taxonomyKey='se_catalog_taxonomy_v2';
 const defaults={
   electronics:[['phones','სმარტფონები'],['audio','ყურსასმენები და აუდიო'],['watches','ჭკვიანი საათები'],['computers','კომპიუტერები და აქსესუარები'],['cameras','კამერები'],['gaming','გეიმინგი'],['other','სხვა ტექნიკა']],
   fashion:[['clothing','ტანსაცმელი'],['shoes','ფეხსაცმელი'],['bags','ჩანთები'],['accessories','აქსესუარები'],['other','სხვა']],
   home:[['furniture','ავეჯი'],['lighting','განათება'],['decor','დეკორი'],['plants','მცენარეები'],['other','სხვა']],
   beauty:[['makeup','მაკიაჟი'],['skincare','კანის მოვლა'],['perfume','პარფიუმერია'],['beauty-tools','სილამაზის აქსესუარები'],['other','სხვა']],
   fitness:[['weights','სიმძიმეები'],['yoga','იოგა და ფიტნესი'],['accessories','სპორტული აქსესუარები'],['other','სხვა']],
   toys:[['plush','რბილი სათამაშოები'],['vehicles','მანქანები და ტრანსპორტი'],['learning','შემეცნებითი სათამაშოები'],['other','სხვა']],
   grocery:[['fruit','ხილი'],['vegetables','ბოსტნეული'],['dairy','რძის პროდუქტები'],['bundles','სასურსათო ნაკრებები'],['other','სხვა']],
   tools:[['hand','ხელის ინსტრუმენტები'],['measurement','საზომები'],['sets','ხელსაწყოების ნაკრებები'],['other','სხვა']]
 };
 const slug=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,35)||'item';
 const safeId=s=>/^[a-z0-9][a-z0-9-]{0,80}$/i.test(s);
 const initial=(()=>{try{const d=JSON.parse(localStorage.getItem(taxonomyKey));return d&&Array.isArray(d.subs)&&Array.isArray(d.brands)?d:null;}catch{return null;}})();
 let taxonomy=initial||{version:2,subs:[],brands:[]};
 let activeCategory='',activeSub='',activeBrand='',editing=null;
 function categories(){return api.getCategories();}
 function saveTaxonomy(){localStorage.setItem(taxonomyKey,JSON.stringify(taxonomy));}
 function allSubs(cat){return taxonomy.subs.filter(s=>s.categoryId===cat);}
 function allBrands(sub){return taxonomy.brands.filter(b=>b.subcategoryId===sub);}
 function bySub(id){return taxonomy.subs.find(s=>s.id===id);}
 function byBrand(id){return taxonomy.brands.find(b=>b.id===id);}
 function ensureSub(cat,short,title){
   const id=cat+'-'+short;
   let sub=taxonomy.subs.find(s=>s.id===id);
   if(!sub){sub={id,categoryId:cat,title};taxonomy.subs.push(sub);}return sub;
 }
 function matchesSub(p){
   const text=(p.id+' '+p.title).toLowerCase(),cat=p.category;
   const rules={
     electronics:[['phones',/phone|smartphone|სმარტფონ|ტელეფონ/i],['audio',/headphone|earbud|sound|speaker|audio|ყურსასმენ|დინამიკ/i],['watches',/watch|საათ/i],['computers',/keyboard|mouse|monitor|tablet|power-bank|კლავიატურ|მაუს|მონიტორ|პლანშეტ|power bank/i],['cameras',/camera|კამერ/i],['gaming',/console|გეიმ/i]],
     fashion:[['shoes',/shoe|sneaker|ფეხსაცმელ/i],['bags',/handbag|ჩანთ/i],['accessories',/cap|glasses|belt|ქამარ|კეპ|სათვალ/i],['clothing',/shirt|jacket|hoodie|dress|ტანსაცმ|კაბ|ქურთუკ|მაისურ/i]],
     home:[['lighting',/lamp|სანათ/i],['plants',/plant|მცენარ/i],['decor',/cushion|decor|ბალიშ|დეკორ/i],['furniture',/sofa|armchair|shelf|table|დივან|სავარძელ|მაგიდ|თაროს/i]],
     beauty:[['perfume',/perfume|პარფიუმ/i],['skincare',/cream|serum|კრემ|შრატ/i],['beauty-tools',/mirror|brush|სარკ|ფუნჯ/i],['makeup',/lipstick|makeup|palette|ტუჩ|მაკიაჟ|ჩრდილ/i]],
     fitness:[['weights',/dumbbell|kettlebell|ჰანტელ|გირა/i],['yoga',/yoga|ball|იოგ|ბურთ/i],['accessories',/shaker|tape|შეიკერ|ლენტ/i]],
     toys:[['plush',/teddy|bear|დათუნ/i],['vehicles',/car|horse|rocket|მანქან|ცხენ|რაკეტ/i],['learning',/blocks|cube|კუბ/i]],
     grocery:[['fruit',/fruit|ხილ/i],['vegetables',/vegetable|ბოსტნ/i],['dairy',/milk|რძ/i],['bundles',/basket|set|ნაკრებ|კალათ/i]],
     tools:[['measurement',/measure|tape|რულეტ|საზომ/i],['sets',/kit|set|toolbox|კომპლექტ|ნაკრებ|ყუთ/i],['hand',/wrench|screw|ქანჩ|სახრახნის/i]]
   };
   return (rules[cat]||[]).find(([_,regex])=>regex.test(text))?.[0]||'other';
 }
 function linkProduct(p){
   if(!p||!categories().some(c=>c[0]===p.category))return;
   let sub=bySub(p.subcategoryId);
   if(!sub||sub.categoryId!==p.category)sub=ensureSub(p.category,matchesSub(p),defaults[p.category]?.find(x=>x[0]===matchesSub(p))?.[1]||'სხვა');
   p.subcategoryId=sub.id;
   const brandName=String(p.brand||'სხვა').trim().slice(0,80)||'სხვა';
   let brand=byBrand(p.brandId);
   if(!brand||brand.subcategoryId!==sub.id){
     brand=taxonomy.brands.find(b=>b.subcategoryId===sub.id&&b.title.toLocaleLowerCase()===brandName.toLocaleLowerCase());
     if(!brand){
       const id=sub.id+'-'+slug(brandName);
       brand={id:taxonomy.brands.some(b=>b.id===id)?id+'-'+Date.now().toString(36):id,subcategoryId:sub.id,categoryId:p.category,title:brandName};
       taxonomy.brands.push(brand);
     }
   }
   p.brandId=brand.id;
   p.brand=brand.title;
   p.name=p.title||p.name||'პროდუქტი';p.title=p.name;
   p.sku=p.sku||p.id;
   if(!Array.isArray(p.images)||!p.images.length)p.images=[p.image].filter(Boolean);
   if(!p.status)p.status='active';
 }
 function syncProducts(){
   try{
     if(state.p8)state.p8.sellerProducts=state.items;
     localStorage.setItem('se_admin_catalog_products',JSON.stringify(state.items));
     saveTaxonomy();
   }catch(error){console.warn('Catalog save failed',error);api.toast('საცავის შეცდომა — კატალოგი ვერ შეინახა');}
 }
 function hydrate(){
   for(const cat of categories()){
     // Bootstrap only an empty category; never recreate a user-deleted subcategory.
     if(!allSubs(cat[0]).length){
       for(const [short,title] of (defaults[cat[0]]||[['other','სხვა']]))ensureSub(cat[0],short,title);
     }
     ensureSub(cat[0],'other','სხვა');
   }
   // Historical seller drafts: migrate only user-created entries, never duplicate four stock demo records.
   const old=state.p8?.sellerProducts;
   if(Array.isArray(old)&&old!==state.items)for(const p of old){
     if(!/^SP-DEMO-|^seller-/i.test(p.id||''))continue;
     if(state.items.some(x=>x.id===p.id||x.id==='seller-'+p.id))continue;
     state.items.push({id:p.id,title:p.title||p.name||'პროდუქტი',name:p.name,sku:p.sku,brand:p.brand||'ShopEasy',
       category:categories().some(c=>c[0]===p.category)?p.category:'electronics',
       price:Number(p.price||1),oldPrice:Number(p.oldPrice||p.price||1),stock:Number(p.stock||0),
       status:p.status||'draft',image:p.image||'shopping-bags.png',images:p.images||[p.image||'shopping-bags.png'],
       description:p.description||'',rating:0,reviews:0});
   }
   for(const product of state.items)linkProduct(product);
   syncProducts();
   if(state.p8){
     const {sellerProducts,...settings}=state.p8;
     try{localStorage.setItem('se_p8',JSON.stringify(settings));}catch(_){}
   }
 }
 function visible(p){return p&&(window.ShopEasyPublicStore?p.status==='active'&&p.demo!==true&&!(api.isHiddenTestListing||api.isTestListing)(p):p.status!=='draft')&&categories().some(c=>c[0]===p.category&&c[3]!==false);}
 function productCard(p,i){return referenceProductCard(p,i);}
 function balancedPopular(){
   const groups=new Map();
   state.items.filter(visible).forEach(p=>{
     if(!groups.has(p.category))groups.set(p.category,[]);
     groups.get(p.category).push(p);
   });
   for(const rows of groups.values())rows.sort((a,b)=>(Number(b.rating)||0)-(Number(a.rating)||0)||(Number(b.reviews)||0)-(Number(a.reviews)||0));
   const result=[];
   while([...groups.values()].some(xs=>xs.length)){
     for(const rows of groups.values()){if(rows.length)result.push(rows.shift());}
   }
   return result;
 }
 function offersView(){
   const list=state.items.filter(p=>visible(p)&&Number(p.oldPrice)>Number(p.price));
   list.sort((a,b)=>(1-b.price/b.oldPrice)-(1-a.price/a.oldPrice));
   return '<main class="screen has-nav ref-screen ref-results commerce-offers">'+
     referenceCompactHeading('შემოთავაზებული პროდუქცია','home')+
     (list.length?'<div class="ref-product-grid">'+list.map(productCard).join('')+'</div>':
     '<div class="ref-empty"><h2>ფასდაკლებები ამჟამად არ არის</h2><p>ახალი შეთავაზებები აქ გამოჩნდება.</p></div>')+'</main>';
 }
 function popularView(){
   const rows=balancedPopular();
   return '<main class="screen has-nav ref-screen commerce-popular">'+
     '<h1 class="commerce-popular-title">პოპულარული პროდუქტები</h1>'+
     '<div class="ref-product-grid">'+rows.map(productCard).join('')+'</div></main>';
 }
 function unifiedListView(mode){
   const pricing=mode==='pricing',list=state.items.slice().sort((a,b)=>pricing?Number(a.price)-Number(b.price):Number(a.stock||0)-Number(b.stock||0));
   return api.p4Page(pricing?'ფასების მართვა':'მარაგის მართვა',
     pricing?'ერთი კატალოგის ფასები — ცვლილება პროდუქტის რედაქტორიდან':'ყველა პროდუქტის ნაშთი ერთი კატალოგიდან',
     'UNIFIED PRODUCT STORE',
     '<div class="studio-metrics">'+
       '<div class="studio-metric"><small>პროდუქტები</small><strong>'+list.length+'</strong><span>ერთიანი კატალოგი</span></div>'+
       '<div class="studio-metric"><small>დაბალი მარაგი</small><strong>'+list.filter(p=>Number(p.stock||0)<10).length+'</strong><span>10 ცალზე ნაკლები</span></div></div>'+
     '<div class="commerce-unified-list">'+list.map(p=>'<article class="commerce-unified-row">'+
       photo(p.image,'commerce-unified-photo')+'<div><b>'+safe(p.title)+'</b><small>'+safe(p.sku||p.id)+'</small>'+
       '<strong>'+(pricing?pound(p.price):(Number(p.stock||0)+' ცალი'))+'</strong></div>'+
       '<button type="button" data-act="studio-product-edit:'+safe(p.id)+'">რედაქტირება</button></article>').join('')+'</div>'+
     '<p class="studio-note">მარაგისა და ფასის ცვლილება ინახება ერთსა და იმავე პროდუქტის ჩანაწერში, არა ცალკე სიაში.</p>',{admin:true});
 }
 function setBrowse(cat,sub='',brand=''){
   activeCategory=cat;activeSub=sub;activeBrand=brand;
   state.category=cat;
   try{localStorage.setItem('se_catalog_browse_v2',JSON.stringify({cat,sub,brand}));}catch(_){}
   if(location.hash!=='#/browse-category')go('browse-category');else render();
 }
 function browseView(){
   const valid=categories().filter(c=>c[3]!==false);
   const defaultCat=valid.find(c=>c[0]===state.category)||valid[0];
   if(!defaultCat)return '<main class="screen has-nav ref-screen"><p>კატეგორია არ მოიძებნა</p></main>';
   if(!activeCategory||activeCategory!==defaultCat[0]){
     activeCategory=defaultCat[0];activeSub='';activeBrand='';
   }
   const cat=defaultCat[0],subs=allSubs(cat),selected=bySub(activeSub);
   const brands=selected?allBrands(selected.id):[];
   const items=state.items.filter(p=>visible(p)&&p.category===cat&&(!selected||p.subcategoryId===selected.id)&&(!activeBrand||p.brandId===activeBrand));
   return '<main class="screen has-nav ref-screen commerce-browse">'+
     referenceCompactHeading(defaultCat[1],'categories')+
     '<div class="commerce-browse-cover">'+photo(defaultCat[2],'commerce-browse-picture')+'<div><small>აირჩიე სასურველი</small><h2>'+safe(defaultCat[1])+'</h2><p>ჯერ ქვეკატეგორია, შემდეგ ბრენდი და პროდუქტი</p></div></div>'+
     '<h2 class="commerce-tax-section-title">ქვეკატეგორიები</h2>'+
     '<div class="commerce-tax-scroll"><button class="commerce-pill '+(!selected?'active':'')+'" data-act="catalog-sub:all">ყველა</button>'+
       subs.map(s=>'<button class="commerce-pill '+(selected?.id===s.id?'active':'')+'" data-act="catalog-sub:'+safe(s.id)+'">'+safe(s.title)+'</button>').join('')+'</div>'+
     (selected?'<h2 class="commerce-tax-section-title">ბრენდები</h2><div class="commerce-tax-scroll">'+
       '<button class="commerce-pill '+(!activeBrand?'active':'')+'" data-act="catalog-brand:all">ყველა ბრენდი</button>'+
       brands.map(b=>'<button class="commerce-pill '+(activeBrand===b.id?'active':'')+'" data-act="catalog-brand:'+safe(b.id)+'">'+safe(b.title)+'</button>').join('')+'</div>':'')+
     '<h2 class="commerce-tax-section-title">პროდუქტები <small>'+items.length+'</small></h2>'+
     (items.length?'<div class="ref-product-grid">'+items.map(productCard).join('')+'</div>':
       '<div class="ref-empty"><h2>პროდუქტები ჯერ არ არის</h2><p>შეარჩიე სხვა ბრენდი ან ქვეკატეგორია.</p></div>')+'</main>';
 }
 function adminView(){
   const cat=categories().find(c=>c[0]===activeCategory)||categories()[0];
   if(!cat)return api.p4Page('ქვეკატეგორიები და ბრენდები','','კატალოგი','<p>ჯერ შექმენი კატეგორია</p>',{admin:true});
   const subs=allSubs(cat[0]);
   const rows=subs.map(sub=>{
     const bs=allBrands(sub.id),count=state.items.filter(p=>p.subcategoryId===sub.id).length;
     return '<section class="commerce-admin-sub"><header><div><h3>'+safe(sub.title)+'</h3><small>'+count+' პროდუქტი · '+bs.length+' ბრენდი</small></div>'+
       '<div class="commerce-small-actions"><button data-act="catalog-sub-edit:'+safe(sub.id)+'">შეცვლა</button>'+
       '<button data-act="catalog-sub-delete:'+safe(sub.id)+'" class="danger">წაშლა</button></div></header>'+
       '<div class="commerce-brand-chips">'+bs.map(b=>'<span>'+safe(b.title)+
         '<button data-act="catalog-brand-edit:'+safe(b.id)+'" aria-label="'+safe(b.title)+' რედაქტირება">✎</button>'+
         '<button data-act="catalog-brand-delete:'+safe(b.id)+'" aria-label="'+safe(b.title)+' წაშლა">×</button></span>').join('')+
         '<button class="commerce-add-chip" data-act="catalog-brand-new:'+safe(sub.id)+'">＋ ბრენდი</button></div></section>';
   }).join('');
   return api.p4Page('ქვეკატეგორიები და ბრენდები','დაალაგე პროდუქტები: კატეგორია → ქვეკატეგორია → ბრენდი',
      'CATALOG / ONE PRODUCT STORE',
      '<div class="commerce-admin-filter"><label>კატეგორია<select id="commerceAdminCat">'+categories().map(c=>
        '<option value="'+safe(c[0])+'" '+(c[0]===cat[0]?'selected':'')+'>'+safe(c[1])+'</option>').join('')+'</select></label>'+
        '<button class="studio-save" type="button" data-act="catalog-sub-new">＋ ქვეკატეგორია</button></div>'+
      '<div class="commerce-admin-sub-list">'+rows+'</div>'+
      '<p class="studio-note">შესწორებები ინახება ერთ პროდუქტის კატალოგში ამ ბრაუზერში. წაშლისას პროდუქტები უსაფრთხოდ გადადის კატეგორიის „სხვა“ ქვეკატეგორიაში.</p>',{admin:true});
 }
 function formModal(){
   if(!editing)return '';
   const isBrand=editing.type==='brand',prev=isBrand?byBrand(editing.id):bySub(editing.id);
   const selectedCategory=prev?.categoryId||editing.cat||activeCategory||categories()[0]?.[0]||'electronics';
   const currentSub=prev?.subcategoryId||editing.sub||allSubs(selectedCategory)[0]?.id||'';
   return '<div class="modal-backdrop commerce-modal-mask" role="presentation"><div class="modal-sheet commerce-modal" data-stop="true" role="dialog" aria-modal="true" aria-label="'+(isBrand?'ბრენდი':'ქვეკატეგორია')+'">'+
     '<h2>'+(prev?'რედაქტირება':'დამატება')+' — '+(isBrand?'ბრენდი':'ქვეკატეგორია')+'</h2>'+
     '<form id="commerceTaxForm"><label>დასახელება<input name="title" maxlength="70" required value="'+safe(prev?.title||'')+'" placeholder="მაგ. ლეპტოპები"></label>'+
     '<label>კატეგორია<select name="category" '+(prev?'disabled':'')+'>'+categories().map(c=>'<option value="'+safe(c[0])+'" '+(c[0]===selectedCategory?'selected':'')+'>'+safe(c[1])+'</option>').join('')+'</select></label>'+
     (isBrand?'<label>ქვეკატეგორია<select name="subcategory" '+(prev?'disabled':'')+'>'+allSubs(selectedCategory).map(s=>
       '<option value="'+safe(s.id)+'" '+(s.id===currentSub?'selected':'')+'>'+safe(s.title)+'</option>').join('')+'</select></label>':'')+
     '<button type="submit" class="studio-save">შენახვა</button>'+
     '<button type="button" class="studio-cancel" data-act="catalog-modal-close">დახურვა</button></form></div></div>';
 }
 function syncCategoryChanges(){
   const ids=new Set(categories().map(c=>c[0]));
   taxonomy.subs=taxonomy.subs.filter(s=>ids.has(s.categoryId));
   taxonomy.brands=taxonomy.brands.filter(b=>ids.has(b.categoryId)&&taxonomy.subs.some(s=>s.id===b.subcategoryId));
   hydrate();
 }
 function categoryOptions(category){return allSubs(category);}
 function brandOptions(subcategory){return allBrands(subcategory);}
 api.getTaxonomy=()=>taxonomy;
 api.getSubcategories=categoryOptions;
 api.getBrands=brandOptions;
 api.linkProduct=linkProduct;
 api.syncProducts=syncProducts;
 api.taxonomyChange=syncCategoryChanges;
 api.persistProductChanges=()=>{state.items.forEach(linkProduct);syncProducts();};
 api.hydrate=hydrate;
 api.modalTaxonomy=formModal;
 views['offers']=offersView;
 views['popular']=popularView;
 views['subcategories']=popularView;
 views['promotions']=offersView;
 views['collections']=popularView;
 views['browse-category']=browseView;
 views['admin-taxonomy']=adminView;
 views['admin-inventory']=()=>unifiedListView('stock');
 views['admin-pricing']=()=>unifiedListView('pricing');
 document.addEventListener('change',e=>{
   if(e.target.id==='commerceAdminCat'){activeCategory=e.target.value;render();}
   if(e.target.matches('#commerceTaxForm select[name="category"]')&&!editing?.id){
     const form=e.target.closest('form'),sel=form.querySelector('select[name="subcategory"]');
     if(sel)sel.innerHTML=allSubs(e.target.value).map(s=>'<option value="'+safe(s.id)+'">'+safe(s.title)+'</option>').join('');
   }
 });
 document.addEventListener('click',e=>{
   const el=e.target.closest('[data-act^="catalog-"]');if(!el)return;
   const [action,id]=el.dataset.act.split(':');
   if(action==='catalog-sub'){activeSub=id==='all'?'':id;activeBrand='';render();return;}
   if(action==='catalog-brand'){activeBrand=id==='all'?'':id;render();return;}
   if(action==='catalog-modal-close'){editing=null;render();return;}
   if(action==='catalog-sub-new'){editing={type:'sub',cat:activeCategory};render();return;}
   if(action==='catalog-sub-edit'){const sub=bySub(id);if(sub){editing={type:'sub',id,cat:sub.categoryId};render();}return;}
   if(action==='catalog-brand-new'){editing={type:'brand',sub:id,cat:bySub(id)?.categoryId};render();return;}
   if(action==='catalog-brand-edit'){const b=byBrand(id);if(b){editing={type:'brand',id,sub:b.subcategoryId,cat:b.categoryId};render();}return;}
   if(action==='catalog-sub-delete'){
     const sub=bySub(id);if(!sub||id.endsWith('-other')){api.toast('„სხვა“ ქვეკატეგორია საჭიროა');return;}
     if(!confirm('წაიშალოს ქვეკატეგორია „'+sub.title+'“? პროდუქტები გადავა „სხვა“-ში.'))return;
     const other=ensureSub(sub.categoryId,'other','სხვა');
     const children=allBrands(id);
     for(const brand of children){brand.subcategoryId=other.id;brand.categoryId=sub.categoryId;}
     for(const p of state.items)if(p.subcategoryId===id){p.subcategoryId=other.id;p.brandId=null;linkProduct(p);}
     taxonomy.subs=taxonomy.subs.filter(x=>x.id!==id);
     syncProducts();render();return;
   }
   if(action==='catalog-brand-delete'){
     const brand=byBrand(id);if(!brand||!confirm('წაიშალოს ბრენდი „'+brand.title+'“? პროდუქტები გადავა სხვა ბრენდში.'))return;
     taxonomy.brands=taxonomy.brands.filter(x=>x.id!==id);
     for(const p of state.items)if(p.brandId===id){p.brand='სხვა';p.brandId=null;linkProduct(p);}
     syncProducts();render();return;
   }
 });
 document.addEventListener('submit',e=>{
   if(e.target.id!=='commerceTaxForm')return;e.preventDefault();if(!e.target.reportValidity())return;
   const fd=new FormData(e.target),title=String(fd.get('title')||'').trim().slice(0,70);
   const cat=editing.id?(editing.type==='brand'?byBrand(editing.id)?.categoryId:bySub(editing.id)?.categoryId):String(fd.get('category')||'');
   const sub=editing.id?byBrand(editing.id)?.subcategoryId:String(fd.get('subcategory')||'');
   if(!title||!categories().some(c=>c[0]===cat))return;
   if(editing.type==='sub'){
     if(editing.id){const row=bySub(editing.id);if(!row)return;row.title=title;}
     else{const id=cat+'-'+slug(title)+'-'+Date.now().toString(36).slice(-4);taxonomy.subs.push({id,title,categoryId:cat});}
   }else{
     if(!bySub(sub)||bySub(sub).categoryId!==cat)return;
     if(editing.id){
       const row=byBrand(editing.id);if(!row)return;row.title=title;
       for(const p of state.items)if(p.brandId===row.id)p.brand=title;
     }else{
       const id=sub+'-'+slug(title)+'-'+Date.now().toString(36).slice(-4);
       taxonomy.brands.push({id,subcategoryId:sub,categoryId:cat,title});
     }
   }
   editing=null;syncProducts();render();api.toast('სტრუქტურა შენახულია');
 });
 window.ShopEasyCatalog={hydrate,syncProducts,linkProduct,getSubcategories:categoryOptions,getBrands:brandOptions,categoryOptions,brandOptions,setBrowse,modal:formModal,taxonomyChange:syncCategoryChanges,persistProductChanges:api.persistProductChanges};
 if(state.items.length)hydrate();
})();
