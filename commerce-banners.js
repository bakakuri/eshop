/* ShopEasy banner composer: local editable slides, PNG uploads and contextual destinations. */
(() => {
 'use strict';
 const api=window.ShopEasyStudio, media=window.ShopEasyMedia, taxonomy=window.ShopEasyCatalog;
 if(!api||!media||!taxonomy)return;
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
})();
