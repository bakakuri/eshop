/* ShopEasy banner composer: local editable slides, PNG uploads and contextual destinations. */
(() => {
 'use strict';
 const api=window.ShopEasyStudio, media=window.ShopEasyMedia, taxonomy=window.ShopEasyCatalog;
 if(!api)return;
 if(window.ShopEasyPublicStore){startPublicBanners(api);return;}
 if(!media||!taxonomy)return;
 const {views,state,safe,render}=api;
 let editing=null;
 const banners=()=>api.getBanners();
 const photo=(src,cls='')=>media.tag(src,cls);
 const types=[['offers','ფასდაკლებები'],['popular','პოპულარული პროდუქტები'],['categories','კატეგორიები'],['category','კატეგორიის პროდუქცია'],['subcategory','ქვეკატეგორია'],['brand','ბრენდი'],['product','კონკრეტული პროდუქტი']];
 const themes=[['hero-sale','იასამნისფერი აქცია'],['hero-tech','ტექნოლოგია'],['hero-sport','ყვითელი აქცენტები'],['hero-bags','ბრენდის ბანერი']];
 const opts=(rows,value)=>rows.map(([key,title])=>'<option value="'+safe(key)+'" '+(key===value?'selected':'')+'>'+safe(title)+'</option>').join('');
 const parseAction=a=>{
   a=String(a||'');
   if(a==='sale'||a==='route:offers')return {type:'offers',value:''};
   if(a==='route:popular'||a==='route:subcategories')return {type:'popular',value:''};
   if(a.startsWith('banner-category:'))return {type:'category',value:a.split(':')[1]};
   if(a.startsWith('banner-subcategory:'))return {type:'subcategory',value:a.split(':')[1]};
   if(a.startsWith('banner-brand:'))return {type:'brand',value:a.split(':')[1]};
   if(a.startsWith('product:'))return {type:'product',value:a.split(':')[1]};
   return {type:'categories',value:''};
 };
 const actionFrom=(t,value)=>t==='offers'?'route:offers':t==='popular'?'route:popular':t==='categories'?'route:categories':
    t==='category'?'banner-category:'+value:t==='subcategory'?'banner-subcategory:'+value:
    t==='brand'?'banner-brand:'+value:'product:'+value;
 function adminBanners(){
   const list=banners();
   const body='<section class="studio-hero small"><span class="studio-kicker">BANNER STUDIO</span>'+
     '<h2>ბანერების მართვა</h2><p>შექმენი სლაიდი, ატვირთე გამჭვირვალე PNG და მიუთითე მიზნობრივი გვერდი.</p>'+
     '<button type="button" class="studio-hero-button" data-act="banner-create">＋ ახალი ბანერი</button></section>'+
     '<div class="commerce-banner-list">'+list.map((b,i)=>'<article class="commerce-banner-row">'+
       '<div class="commerce-banner-image">'+photo(b.image||'shopping-bags.png')+'</div>'+
       '<div class="commerce-banner-copy"><small>სლაიდი '+(i+1)+' · '+(b.enabled===false?'დამალულია':'აქტიური')+'</small>'+
       '<b>'+safe(b.discount||'უსათაურო ბანერი')+'</b>'+
       '<p>'+safe(b.subline||'')+'</p>'+
       '<small>მიმართულება: '+safe(types.find(x=>x[0]===parseAction(b.action).type)?.[1]||'კატეგორიები')+'</small></div>'+
       '<div class="commerce-banner-actions">'+
       '<button data-act="banner-edit:'+safe(b.id)+'">შეცვლა</button>'+
       '<button data-act="banner-up:'+safe(b.id)+'" aria-label="ზემოთ">↑</button>'+
       '<button data-act="banner-down:'+safe(b.id)+'" aria-label="ქვემოთ">↓</button>'+
       '<button data-act="banner-delete:'+safe(b.id)+'" class="danger">წაშლა</button></div></article>').join('')+'</div>'+
       '<p class="studio-note">ბანერების ტექსტი და ფოტოები ინახება მხოლოდ მიმდინარე ბრაუზერში. სხვა მოწყობილობებზე საერთო გამოქვეყნებისთვის საჭიროა უსაფრთხო სერვერული Storage და ავტორიზაცია.</p>';
   return api.p4Page('ბანერების რედაქტორი','სურათი, ტექსტები, ღილაკი და სამიზნე კატალოგი',
       'MARKETING / SLIDES',body,{admin:true});
 }
 function targetFields(slide){
   const parsed=parseAction(slide.action);
   const cats=api.getCategories(),tree=api.getTaxonomy?.()||{subs:[],brands:[]};
   const targetSub=tree.subs.find(s=>s.id===parsed.value);
   const targetBrand=tree.brands.find(b=>b.id===parsed.value);
   const targetProduct=state.items.find(p=>p.id===parsed.value);
   const category=parsed.type==='category'?parsed.value:
     targetSub?.categoryId||targetBrand?.categoryId||targetProduct?.category||cats[0]?.[0]||'';
   const related=taxonomy.getSubcategories(category);
   const sub=targetSub?.id||targetBrand?.subcategoryId||targetProduct?.subcategoryId||related[0]?.id||'';
   const brandList=taxonomy.getBrands(sub);
   const displayed={category:['category'],subcategory:['category','subcategory'],brand:['category','subcategory','brand'],product:['product']}[parsed.type]||[];
   const visible=name=>displayed.includes(name)?'':' hidden';
   return '<label>ღილაკის დანიშნულება<select name="targetType" id="bannerTargetType">'+opts(types,parsed.type)+'</select></label>'+
     '<div class="commerce-banner-targets"><label'+visible('category')+'>კატეგორია<select name="category" id="bannerTargetCategory">'+opts(cats.map(c=>[c[0],c[1]]),category)+'</select></label>'+
     '<label'+visible('subcategory')+'>ქვეკატეგორია<select name="subcategory" id="bannerTargetSub">'+opts(related.map(s=>[s.id,s.title]),sub)+'</select></label>'+
     '<label'+visible('brand')+'>ბრენდი<select name="brand" id="bannerTargetBrand">'+opts(brandList.map(b=>[b.id,b.title]),targetBrand?.id||targetProduct?.brandId)+'</select></label>'+
     '<label'+visible('product')+'>პროდუქტი<select name="product" id="bannerTargetProduct">'+opts(state.items.map(p=>[p.id,p.title]),targetProduct?.id)+'</select></label></div>';
 }
 function editor(){
   if(!editing)return '';
   const b=banners().find(row=>row.id===editing.id),n=b||{eyebrow:'ახალი შეთავაზება',discount:'შეარჩიე შენი ფავორიტი',subline:'გამორჩეული პროდუქცია',cta:'დაათვალიერე →',badge:'NEW',theme:'hero-sale',action:'route:popular',enabled:true};
   return '<div class="modal-backdrop commerce-modal-mask" role="presentation"><div class="modal-sheet commerce-modal commerce-banner-modal" data-stop="true" role="dialog" aria-modal="true" aria-label="ბანერის რედაქტორი">'+
     '<h2>'+(b?'ბანერის რედაქტირება':'ახალი ბანერი')+'</h2>'+
     '<p>შეცვალე ბანერის ტექსტები, დიზაინი, PNG და გადასვლის გვერდი.</p>'+
     '<form id="commerceBannerForm">'+
     '<label>მოკლე ზედა ტექსტი<input required maxlength="45" name="eyebrow" value="'+safe(n.eyebrow)+'"></label>'+
     '<label>მთავარი სათაური<textarea required maxlength="110" rows="2" name="title">'+safe(n.discount)+'</textarea></label>'+
     '<label>აღწერა<textarea maxlength="180" rows="2" name="subline">'+safe(n.subline||'')+'</textarea></label>'+
     '<div class="studio-form-cols"><label>ღილაკის ტექსტი<input required maxlength="32" name="cta" value="'+safe(n.cta)+'"></label>'+
     '<label>ნიშანი / ფასდაკლება<input maxlength="10" name="badge" value="'+safe(n.badge||'')+'"></label></div>'+
     media.fileField('ბანერის გამჭვირვალე PNG','image',b?.image||'',!b)+
     '<label>ფერთა ვარიანტი<select name="theme">'+opts(themes,n.theme)+'</select></label>'+
     targetFields(n)+
     '<label>გამოჩენა<select name="enabled">'+opts([['true','აქტიური'],['false','დამალული']],String(n.enabled!==false))+'</select></label>'+
     '<button type="submit" class="studio-save">ბანერის შენახვა</button>'+
     '<button type="button" class="studio-cancel" data-act="banner-close">დახურვა</button></form></div></div>';
 }
 function setModal(id=''){editing={id};render();const f=document.querySelector('#commerceBannerForm');if(f)showTargetFields(f);}
 function closeModal(){editing=null;render();}
 function syncTargetSelectors(form){
   const cats=api.getCategories(),cat=form.querySelector('#bannerTargetCategory')?.value||cats[0]?.[0];
   const related=taxonomy.getSubcategories(cat);
   const subSelect=form.querySelector('#bannerTargetSub');
   if(subSelect)subSelect.innerHTML=opts(related.map(x=>[x.id,x.title]),related[0]?.id);
   const sub=subSelect?.value||'';
   const brandSelect=form.querySelector('#bannerTargetBrand');
   if(brandSelect)brandSelect.innerHTML=opts(taxonomy.getBrands(sub).map(x=>[x.id,x.title]),taxonomy.getBrands(sub)[0]?.id);
   showTargetFields(form);
 }
 function showTargetFields(form){
   const selected=form.querySelector('[name="targetType"]')?.value||'offers';
   const fields={category:['category'],subcategory:['category','subcategory'],brand:['category','subcategory','brand'],product:['product']};
   for(const input of form.querySelectorAll('.commerce-banner-targets > label')){
     const name=input.querySelector('select')?.name;
     input.hidden=!(fields[selected]||[]).includes(name);
   }
 }
 function updateBanners(rows){
   if(!rows.length){api.toast('მინიმუმ ერთი ბანერი შეინარჩუნე');return;}
   if(!rows.some(x=>x.enabled!==false)){api.toast('მინიმუმ ერთი ბანერი უნდა ჩანდეს');return;}
   api.setBanners(rows);render();
 }
 document.addEventListener('change',e=>{
   const f=e.target.closest('#commerceBannerForm');if(!f)return;
   if(e.target.name==='targetType'){showTargetFields(f);}
   if(e.target.name==='category')syncTargetSelectors(f);
   if(e.target.name==='subcategory'){
     const items=taxonomy.getBrands(e.target.value);const sel=f.querySelector('#bannerTargetBrand');
     if(sel)sel.innerHTML=opts(items.map(b=>[b.id,b.title]),items[0]?.id);
   }
 });
 document.addEventListener('click',e=>{
   const button=e.target.closest('[data-act^="banner-"]');if(!button)return;
   const [action,id]=button.dataset.act.split(':');
   if(action==='banner-create'){setModal();return;}
   if(action==='banner-edit'){setModal(id);return;}
   if(action==='banner-close'){closeModal();return;}
   if(action==='banner-category'){taxonomy.setBrowse(id);return;}
   if(action==='banner-subcategory'){
     const sub=api.getTaxonomy?.()?.subs.find(s=>s.id===id)||null;
     if(sub)taxonomy.setBrowse(sub.categoryId,id);return;
   }
   if(action==='banner-brand'){
     const brand=api.getTaxonomy?.()?.brands.find(b=>b.id===id)||null;
     if(brand)taxonomy.setBrowse(brand.categoryId,brand.subcategoryId,brand.id);return;
   }
   if(!['banner-delete','banner-up','banner-down'].includes(action))return;
   const list=banners().slice(),index=list.findIndex(row=>row.id===id);if(index<0)return;
   if(action==='banner-delete'){
     if(!confirm('წაიშალოს ბანერი?'))return;
     list.splice(index,1);
   }else{
     const to=index+(action==='banner-up'?-1:1);
     if(to<0||to>=list.length)return;
     [list[index],list[to]]=[list[to],list[index]];
   }
   updateBanners(list);
 });
 document.addEventListener('submit',async e=>{
   if(e.target.id!=='commerceBannerForm')return;e.preventDefault();
   const form=e.target;if(!form.reportValidity())return;
   const fd=new FormData(form),value=(k,n=120)=>String(fd.get(k)||'').trim().slice(0,n);
   const old=banners().find(b=>b.id===editing?.id);
   const submit=form.querySelector('[type=submit]');if(submit)submit.disabled=true;
   try{
     const file=fd.get('image'),img=file instanceof File&&file.size>0?await media.store(file):old?.image;
     if(!img){api.toast('ატვირთე PNG სურათი');return;}
     const type=value('targetType',25),targetValue=type==='category'?value('category',120):
       type==='subcategory'?value('subcategory',120):type==='brand'?value('brand',120):
       type==='product'?value('product',120):'';
     if(['category','subcategory','brand','product'].includes(type)&&!targetValue){api.toast('აირჩიე სამიზნე');return;}
     const row={...old,id:old?.id||'banner-'+Date.now().toString(36),
       eyebrow:value('eyebrow',45),discount:value('title',110),subline:value('subline',180),
       cta:value('cta',32),badge:value('badge',10),theme:value('theme',40),
       action:actionFrom(type,targetValue),image:img,enabled:value('enabled',6)!=='false'};
     const rows=banners().slice();
     if(old){const i=rows.findIndex(b=>b.id===old.id);rows[i]=row;}else rows.push(row);
     if(!rows.some(x=>x.enabled!==false)){api.toast('მინიმუმ ერთი ბანერი უნდა ჩანდეს');return;}
     api.setBanners(rows);editing=null;render();api.toast('ბანერი შენახულია ამ ბრაუზერში');
   }catch(error){console.warn(error);api.toast(error?.message||'სურათის შენახვა ვერ მოხერხდა');}
   finally{if(submit?.isConnected)submit.disabled=false;}
 });
 views['admin-banners']=adminBanners;
 api.bannerModal=editor;
 window.ShopEasyBanners={adminBanners,modal:editor,parseAction,actionFrom};
 function startPublicBanners(api){
  const {views,state,safe,go,render}=api;
  const types=[['categories','ყველა კატეგორია'],['category','კონკრეტული კატეგორია'],['product','კონკრეტული პროდუქტი'],['offers','ფასდაკლებები'],['new','ახალი პროდუქტები'],['low-stock','მცირე მარაგი'],['store-application','მაღაზიის რეგისტრაცია'],['external','გარე HTTPS ბმული']];
  const builtinImages=[['shopping-bags.png','ShopEasy • სავაჭრო ჩანთები'],['brand-bags.png','ShopEasy • ბრენდის ჩანთები']];
  const builtin=x=>builtinImages.some(([asset])=>asset===x);
  const themes=[['hero-sale','იასამნისფერი აქცია'],['hero-tech','ტექნოლოგია'],['hero-sport','ყვითელი აქცენტები'],['hero-bags','ბრენდის ბანერი']];
  const collectionTitles={offers:'ფასდაკლებები',new:'ახალი პროდუქტები','low-stock':'მცირე მარაგი'};
  const errors={campaign_schedule_managed:'ამ ბანერის დრო და ჩართვა აქციების კალენდრიდან იმართება.',invalid_banner_image:'აირჩიე მედიათეკაში არსებული PNG.',banner_png_transparency_required:'ბანერის PNG ფონს გამჭვირვალობა უნდა ჰქონდეს.',invalid_banner_destination:'აირჩიე გამოქვეყნებული პროდუქტი ან კატეგორია.',invalid_banner_schedule:'დასრულების დრო დაწყების შემდეგ უნდა იყოს.',invalid_banner_link:'მიუთითე მოქმედი საჯარო HTTPS ბმული.',banner_limit:'შეგიძლია მაქსიმუმ 30 ბანერის შენახვა.',founder_required:'საჭიროა დამაარსებლის წვდომა.'};
  const isFounder=()=>state.publicFounder===true&&state.localRole==='admin'&&!!state.localUserId;
  const attr=safe, btn=(label,action,primary=false)=>'<button type="button" class="btn '+(primary?'btn-purple':'btn-white')+'" data-act="'+attr(action)+'">'+safe(label)+'</button>';
  const shell=(title,body)=>'<main class="screen p4-screen p4-admin-screen has-nav se-admin"><div class="se-admin-bar">'+btn('პანელი','route:admin-dashboard')+'<span>ShopEasy <b>მართვა</b></span></div><div class="se-admin-content"><h1>'+safe(title)+'</h1>'+body+'</div></main>';
  const imgHash=b=>/^media\/([a-f0-9]{64})\.png$/.exec(b.image||'')?.[1]||'';
  const date=v=>v?new Date(v).toLocaleString('ka-GE'):'';
  const localDate=v=>{if(!v)return '';const d=new Date(v);return Number.isNaN(d.getTime())?'':new Date(d.getTime()-d.getTimezoneOffset()*60_000).toISOString().slice(0,16);};
  const dateToISO=v=>v?new Date(v).toISOString():null;
  const options=(pairs,v)=>pairs.map(([value,label])=>'<option value="'+attr(value)+'"'+(value===v?' selected':'')+'>'+safe(label)+'</option>').join('');
  const input=(key,label,value,max,required=false)=>'<label>'+safe(label)+'<input class="phase-input" name="'+key+'" value="'+attr(value||'')+'" maxlength="'+max+'"'+(required?' required':'')+'></label>';
  let records=null,owner=null,error='',editing=null,busy=false,dirty=false,requestEpoch=0;
  let publicRows=[],publicBusy=false,publicTimer,lastPublicLoad=-Infinity,publicState='loading',retryCount=0;
  const publicBannerPage=()=>['home','hom','categories'].includes(location.hash.replace(/^#\/?/,'').split('?')[0]||'home');
  const setPublicState=next=>{
   if(next===publicState)return;publicState=next;if(publicBannerPage()&&!publicRows.length)api.renderPublicCarousel();
  };
  api.homeBannerNotice=()=>publicState==='loading'?'<p class="se-seller-offer-notice" role="status">შეთავაზებები იტვირთება…</p>':publicState==='error'?'<section class="se-seller-offer-notice" aria-label="მყიდველების შეთავაზებები"><p role="status">შეთავაზებები ვერ ჩაიტვირთა.</p>'+btn('ხელახლა ცდა','pub-home-banner-retry')+'</section>':'';
  function schedulePublic(delay=60_000,force=false){clearTimeout(publicTimer);if(!document.hidden&&(force||publicBannerPage()))publicTimer=setTimeout(()=>{publicTimer=null;void loadPublic(force);},delay);}
  async function loadPublic(force=false){
   if(document.hidden||publicBusy)return;
   if(!force&&Date.now()-lastPublicLoad<8000){if(!publicTimer)schedulePublic();return;}
   publicBusy=true;lastPublicLoad=Date.now();const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9000);
   try{
    const r=await fetch('/api/v1/banners',{cache:'no-store',credentials:'omit',signal:controller.signal});
    if(!r.ok)throw Error('banners_unavailable');
    const data=await r.json();if(!Array.isArray(data?.banners))throw Error('banners_unavailable');
    publicRows=data.banners.filter(x=>x&&(imgHash(x)||builtin(x.image))&&themes.some(([t])=>t===x.theme)&&types.some(([t])=>t===x.actionType)).slice(0,12);
    retryCount=0;setPublicState('ready');
    api.setPublicBanners(publicRows.map(x=>({...x,cta:x.actionType==='external'?x.cta+' ↗':x.cta})));
   }catch{
    // Do not hide sliders already loaded when a temporary network error occurs.
    retryCount=Math.min(3,retryCount+1);
    if(!publicRows.length&&retryCount>=3)setPublicState('error');
   }finally{
    clearTimeout(timeout);publicBusy=false;
    if(retryCount===1||retryCount===2)schedulePublic(retryCount===1?1500:3500,true);else schedulePublic();
   }
  }
  document.addEventListener('click',e=>{
   if(!e.target.closest('[data-act="pub-home-banner-retry"]')||!publicBannerPage())return;
   retryCount=0;setPublicState('loading');void loadPublic(true);
  },true);
  async function admin(body){
   if(!isFounder()||busy)return;
   busy=true;const actor=state.localUserId,epoch=requestEpoch;
   try{
    const r=await fetch('/api/v1/admin/banners',{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,userId:actor})}:{})});
    const result=await r.json();if(!r.ok||!Array.isArray(result?.banners)||!Array.isArray(result?.media))throw Error(result?.error||'banner_unavailable');
    if(epoch!==requestEpoch||state.localUserId!==actor||!isFounder())return;
    owner=actor;dirty=false;error='';records=result;
    if(body){editing=null;api.toast('ცვლილება შენახულია');void loadPublic(true);}
   }catch(e){if(epoch===requestEpoch)error=errors[e.message]||'ბანერები ამჟამად ვერ ჩაიტვირთა. სცადე ხელახლა.';}
   finally{if(epoch===requestEpoch){busy=false;if(state.page==='admin-banners')render();}}
  }
  function editor(){
   const b=editing;
   const targets=(name,label,content)=>'<label'+(b.actionType===name?'':' hidden')+' data-banner-target="'+name+'">'+safe(label)+content+'</label>';
   const categories=api.getCategories().filter(c=>c[3]!==false).map(c=>[c[0],c[1]]);
   const products=state.items.map(p=>[p.id,p.title]);
   const scheduleField=(key,label)=>'<label>'+safe(label)+'<input class="phase-input" type="datetime-local" name="'+key+'" value="'+attr(localDate(b[key]))+'"></label>';
   return '<form id="se-public-banner-form" class="se-address-form p4-white-list"><h2>'+(b.id?'ბანერის რედაქტირება':'ახალი ბანერი')+'</h2>'+
    input('eyebrow','ზედა ტექსტი',b.eyebrow,45)+input('discount','სათაური',b.discount,110,true)+input('subline','აღწერა',b.subline,180)+input('cta','ღილაკის ტექსტი',b.cta,32,true)+input('badge','ნიშანი',b.badge,18)+
    '<label>ფერი<select class="phase-input" name="theme">'+options(themes,b.theme||'hero-bags')+'</select></label>'+
    '<label>გამჭვირვალე PNG<select class="phase-input" required name="imageHash"><option value="">აირჩიე მედიათეკიდან</option>'+options([...builtinImages.map(([asset,label])=>['builtin:'+asset,label]),...(records.media||[]).map(x=>[x.hash,x.filename+' · '+x.width+'×'+x.height])],b.imageAsset?'builtin:'+b.imageAsset:b.imageHash||imgHash(b))+'</select></label>'+
    '<p>აირჩიე ShopEasy-ს მზა ილუსტრაცია ან მედიათეკაში ატვირთული გამჭვირვალე PNG (2.9 მბ-მდე; 2048×2048-მდე).</p>'+btn('მედიათეკა','route:admin-media')+
    '<label>დანიშნულება<select class="phase-input" name="actionType">'+options(types,b.actionType||'categories')+'</select></label>'+
    targets('category','კატეგორია','<select class="phase-input" name="category"><option value="">აირჩიე კატეგორია</option>'+options(categories,b.category||b.actionTarget)+'</select>')+
    targets('product','პროდუქტი','<select class="phase-input" name="product"><option value="">აირჩიე პროდუქტი</option>'+options(products,b.product||b.actionTarget)+'</select>')+
    targets('external','გარე HTTPS ბმული','<input class="phase-input" type="text" inputmode="url" name="external" maxlength="600" value="'+attr(b.external||((b.actionType==='external'&&b.actionTarget)||''))+'" placeholder="https://example.com">')+
    '<p>დროები ნაჩვენებია ამ მოწყობილობის დროის სარტყელში. ცარიელი დრო შეზღუდვას არ ნიშნავს.</p>'+scheduleField('startsAt','დაწყების დრო')+scheduleField('endsAt','დასრულების დრო')+
    '<label><input type="checkbox" name="enabled"'+(b.enabled?' checked':'')+'> გამოქვეყნებული</label><button class="btn btn-purple" type="submit"'+(busy?' disabled':'')+'>შენახვა</button>'+btn('გაუქმება','pub-banner-close')+'</form>';
  }
  const homeBannerState=(b,now=Date.now())=>b.endsAt&&Date.parse(b.endsAt)<=now?'ended':!b.enabled?'paused':b.startsAt&&Date.parse(b.startsAt)>now?'scheduled':'active';
  const homeBannerStateLabel={active:'აქტიური',scheduled:'დაგეგმილი',paused:'შეჩერებული',ended:'დასრულებული'};
  const homeBannerNav=()=>'<nav class="se-banner-targets" aria-label="ბანერის განთავსების ადგილი"><span aria-current="page">მთავარი გვერდი</span>'+btn('მაღაზიების ბანერები','route:admin-seller-offers')+'</nav>';
  views['admin-banners']=()=>{
   if(!isFounder())return shell('მთავარი გვერდის ბანერები','<p role="status">ამ გვერდზე წვდომა მხოლოდ დამაარსებელს აქვს.</p>');
   if(owner!==state.localUserId||!records){if(!busy&&!error)queueMicrotask(()=>admin());return shell('მთავარი გვერდის ბანერები',homeBannerNav()+(error?'<p role="alert">'+safe(error)+'</p>'+btn('ხელახლა ცდა','pub-banner-retry'):'<p role="status">იტვირთება…</p>'));}
   const recordsByState={active:[],scheduled:[],paused:[],ended:[]};
   const now=Date.now();
   records.banners.forEach((b,i)=>recordsByState[homeBannerState(b,now)].push([b,i]));
   const card=(b,i,state)=>{
    const history=state==='ended';
    const action=history?btn('ხელახლა გაშვება','pub-banner-restart:'+b.id,true):btn('რედაქტირება','pub-banner-edit:'+b.id)+(i?btn('ზემოთ ↑','pub-banner-up:'+b.id):'')+(i<records.banners.length-1?btn('ქვემოთ ↓','pub-banner-down:'+b.id):'');
    const range=[b.startsAt?'დაწყება: '+date(b.startsAt):'',b.endsAt?'დასრულება: '+date(b.endsAt):''].filter(Boolean).join(' · ');
    return '<article class="se-home-banner-admin-card"><header><img src="/assets/img/'+attr(b.image)+'" alt="" width="58" height="58"><div><h3>'+safe(b.discount)+'</h3><span data-banner-status="'+state+'">'+safe(homeBannerStateLabel[state])+'</span></div></header>'+(range?'<p>'+safe(range)+'</p>':'')+'<div class="se-home-banner-actions">'+action+btn('წაშლა','pub-banner-delete:'+b.id)+'</div></article>';
   };
   const section=(state,title,empty)=>'<section class="se-home-banner-group"><h2>'+safe(title)+' <b>'+recordsByState[state].length+'</b></h2>'+(recordsByState[state].length?recordsByState[state].map(([b,i])=>card(b,i,state)).join(''):'<p>'+safe(empty)+'</p>')+'</section>';
   return shell('მთავარი გვერდის ბანერები',homeBannerNav()+
    '<p>ეს ბანერები მთავარ და კატეგორიების გვერდებზე ერთნაირად გამოჩნდება. მაღაზიებისთვის გამოიყენე ცალკე განყოფილება.</p>'+
    '<div class="se-home-banner-actions">'+btn('ახალი ბანერი','pub-banner-new',true)+btn('განახლება','pub-banner-retry')+'</div>'+
    (error?'<p class="se-panel-warning" role="alert">'+safe(error)+'</p>':'')+(editing?editor():'')+
    section('active','აქტიური','აქტიური ბანერი არ არის.')+section('scheduled','დაგეგმილი','დაგეგმილი ბანერი არ არის.')+
    section('paused','შეჩერებული','შეჩერებული ბანერი არ არის.')+section('ended','ისტორია','დასრულებული ბანერი ჯერ არ არის.'));
  };
  views['banner-products']=()=>{
   const type=new URLSearchParams(location.hash.split('?')[1]||'').get('type');
   const title=collectionTitles[type]||'პროდუქტები';
   const now=Date.now(),month=30*24*60*60*1000;
   let list=(window.ShopEasyPublicStore?api.enabledCatalogProducts():state.items).filter(p=>{
    if(type==='offers')return Number.isFinite(p.price)&&Number.isFinite(p.oldPrice)&&p.oldPrice>p.price;
    if(type==='low-stock')return Number.isFinite(p.stock)&&p.stock>0&&p.stock<10;
    if(type==='new'){const created=typeof p.createdAt==='string'?Date.parse(p.createdAt):NaN;return created<=now&&created>=now-month;}
    return false;
   });
   if(type==='new')list.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
   if(type==='low-stock')list.sort((a,b)=>a.stock-b.stock);
   return '<main class="screen has-nav ref-screen ref-results">'+api.referenceCompactHeading(title,'home')+(list.length?'<div class="ref-product-grid">'+list.slice(0,60).map((p,i)=>api.referenceProductCard(p,i)).join('')+'</div>':'<section class="se-panel-empty"><p role="status">'+(state.catalogStatus==='loading'?'იტვირთება…':'ამ სექციაში პროდუქტი ჯერ არ არის.')+'</p>'+btn('კატეგორიები','route:categories')+'</section>')+'</main>';
  };
  document.addEventListener('change',e=>{
   if(e.target.form?.id!=='se-public-banner-form'||e.target.name!=='actionType')return;
   for(const node of e.target.form.querySelectorAll('[data-banner-target]'))node.hidden=node.dataset.bannerTarget!==e.target.value;
  });
  document.addEventListener('submit',e=>{
   if(e.target.id!=='se-public-banner-form')return;
   e.preventDefault();e.stopImmediatePropagation();
   if(!isFounder()||busy||!editing||!e.target.reportValidity())return;
   const f=new FormData(e.target),v=Object.fromEntries(f);
   const target=['category','product','external'].includes(v.actionType)?v[v.actionType]:'';
   try{
    const banner={id:editing.id,eyebrow:v.eyebrow,discount:v.discount,subline:v.subline,cta:v.cta,badge:v.badge,theme:v.theme,imageHash:v.imageHash.startsWith('builtin:')?null:v.imageHash,imageAsset:v.imageHash.startsWith('builtin:')?v.imageHash.slice(8):null,actionType:v.actionType,actionTarget:target,enabled:f.has('enabled'),startsAt:dateToISO(v.startsAt),endsAt:dateToISO(v.endsAt)};
    editing={...editing,...banner,category:v.category,product:v.product,external:v.external};void admin({action:'save',banner});
   }catch{api.toast('შეამოწმე დაწყებისა და დასრულების დრო.');}
  },true);
  document.addEventListener('click',e=>{
   const [action,id]=String(e.target.closest('[data-act]')?.dataset.act||'').split(':');
   if(action==='public-banner'){
    e.preventDefault();e.stopImmediatePropagation();
    const slide=publicRows.find(b=>b.id===id);if(!slide)return;
    const type=slide.actionType,t=slide.actionTarget;
    if(type==='category'){if(window.ShopEasyTree?.setBrowse)window.ShopEasyTree.setBrowse(t);else go('categories');}
    else if(type==='product'){if(state.items.some(p=>p.id===t))go('detail?id='+encodeURIComponent(t));else api.toast('პროდუქტი აღარ არის ხელმისაწვდომი.');}
    else if(type==='external'){
     try{const u=new URL(t);if(u.protocol==='https:'&&!u.username&&!u.password&&window.confirm('გარე საიტზე გადასვლა?\n'+u.hostname))window.open(u.href,'_blank','noopener,noreferrer');}catch{}
    }else if(type==='store-application')go('store-application');
    else if(Object.hasOwn(collectionTitles,type))go('banner-products?type='+type);
    else go('categories');
    return;
   }
   if(!action.startsWith('pub-banner-'))return;
   e.preventDefault();e.stopImmediatePropagation();
   if(!isFounder()||busy)return;
   if(action==='pub-banner-new'){editing={actionType:'categories',theme:'hero-bags',enabled:false};error='';render();}
   else if(action==='pub-banner-close'){editing=null;error='';render();}
   else if(action==='pub-banner-retry'){error='';void admin();}
   else if(action==='pub-banner-edit'||action==='pub-banner-restart'){
    const selected=records?.banners?.find(b=>b.id===id);
    editing=selected?(action==='pub-banner-restart'?{...selected,id:null,startsAt:null,endsAt:null,enabled:false}:selected):null;
    error='';render();
    if(editing)requestAnimationFrame(()=>document.querySelector('#se-public-banner-form input[name="discount"]')?.focus());
   }
   else if(action==='pub-banner-up'||action==='pub-banner-down')void admin({action:action==='pub-banner-up'?'move-up':'move-down',id});
   else if(action==='pub-banner-delete'&&confirm('წავშალოთ ბანერი?'))void admin({action:'delete',id});
  },true);
  window.addEventListener('eshop-account-changed',()=>{++requestEpoch;records=null;owner=null;error='';editing=null;busy=false;});
  window.addEventListener('hashchange',()=>{clearTimeout(publicTimer);publicTimer=null;if(publicBannerPage())void loadPublic();else if(state.page==='admin-banners'&&isFounder()&&!busy&&!editing)void admin();});
  window.addEventListener('focus',()=>{if(publicBannerPage())void loadPublic();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(publicTimer);publicTimer=null;}else if(publicBannerPage())void loadPublic();});
  if(publicBannerPage())void loadPublic();
 }
})();
