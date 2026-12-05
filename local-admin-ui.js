(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const {safe:s,pound}=api;
 const friendly=e=>({application_rejection_reason_required:'მიუთითე უარის მიზეზი.',application_already_rejected:'ეს განაცხადი უკვე უარყოფილია. განაახლე სია.',invalid_seller_review:'შეამოწმე განხილვის ველები.',category_readiness_required:'გამორთული ძირითადი კატეგორია გაააქტიურე მზაობის პანელიდან.',brand_name_exists:'ამ სახელით ბრენდი უკვე არსებობს. მისი კატეგორიები რედაქტირებიდან შეცვალე.',brand_category_mismatch:'აირჩიე ამ კატეგორიისთვის მიბმული ბრენდი ან დატოვე ბრენდის გარეშე.',category_root_move_forbidden:'ძირითადი კატეგორიის გადატანა შეუძლებელია.',category_move_cycle:'ქვეკატეგორიას საკუთარ თავში ან შთამომავალში ვერ გადაიტან.',category_parent_unavailable:'აირჩიე აქტიური მშობელი კატეგორია.',category_not_empty:'ჯერ გადაიტანე ან წაშალე ამ ქვეკატეგორიის ქვეჯგუფები.',category_not_found:'ქვეკატეგორია აღარ არსებობს. განაახლე სია.',category_move_required:'მშობლის შესაცვლელად გამოიყენე გადატანა.',brand_assignment_not_found:'ბრენდი ამ კატეგორიას აღარ აქვს მიბმული.',brand_category_not_terminal:'ბრენდი მხოლოდ ბოლო დონის ქვეკატეგორიას მიაბი.',brand_category_unavailable:'აირჩიე აქტიური ქვეკატეგორია.',brand_must_be_enabled:'ჯერ გაააქტიურე ბრენდი.',brand_category_not_terminal:'ბრენდის დასამატებლად აირჩიე ბოლო აქტიური ქვეკატეგორია.',brand_category_unavailable:'არჩეული კატეგორია აღარ არის აქტიური.',brand_must_be_enabled:'კატეგორიაზე მხოლოდ აქტიური ბრენდის მიბმა შეგიძლია.',invalid_parent:'მშობელი კატეგორია აღარ არის აქტიური. თავიდან აირჩიე.',media_in_use:'ფოტო გამოიყენება. არქივში გადატანამდე შეცვალე ის პროდუქტში, კატეგორიაში ან ბანერში.',category_in_use:'კატეგორია გამოიყენება. ჯერ გადაიტანე მასში არსებული პროდუქტები და ქვეკატეგორიები.',brand_in_use:'ბრენდი გამოიყენება. ჯერ პროდუქტებს სხვა ბრენდი მიუთითე.',invalid_price:'მიუთითე სწორი ფასი ორი ათწილადით. ძველი ფასი მიმდინარე ფასზე ნაკლები არ უნდა იყოს.',stock_reserved:'მარაგი დაჯავშნილ რაოდენობაზე ნაკლები ვერ იქნება.',invalid_stock:'მარაგი მიუთითე არაუარყოფითი მთელი რიცხვით.',invalid_category_or_brand:'აირჩიე აქტიური კატეგორია და ბრენდი.',disabled_category:'ეს კატეგორია ან მისი ზედა კატეგორია გამორთულია.',image_missing:'არჩეული ფოტო აღარ არსებობს. აირჩიე სხვა ფოტო.',invalid_image:'აირჩიე სწორი PNG ფოტო.',account_changed:'ანგარიში შეიცვალა. შედი ხელახლა და გაიმეორე მოქმედება.',owner_admin_not_configured:'მართვის პანელი დროებით მიუწვდომელია.',founder_required:'წვდომა მხოლოდ დამაარსებელს აქვს.',forbidden:'ამ მოქმედებაზე წვდომა არ გაქვს.',approved_store_required:'აირჩიე დამტკიცებული მაღაზია.',seller_image_unavailable:'ამ ფოტოს სხვა მაღაზია ფლობს. აირჩიე ამ მაღაზიის ან საერთო მედიათეკის ფოტო.',seller_product_media_conflict:'მაღაზიის შეცვლამდე ჩაანაცვლე წინანდელი მაღაზიის ფოტოები, მათ შორის ვარიანტებშიც.',invalid_specifications:'მახასიათებლები ჩაწერე ფორმატით „სახელი: მნიშვნელობა“.',invalid_weight:'წონა მიუთითე გრამებში, დადებითი მთელი რიცხვით.',png_size:'PNG ფაილი დასაშვებ ზომას აჭარბებს.'})[e]||'ამ მოქმედების შესრულება ვერ მოხერხდა.';
 const roles=['admin','catalog_manager','order_manager'];
 const uploadMax=()=>window.ShopEasyCloudBackend?2_900_000:8*1024*1024;
 const pngBase64=file=>new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('invalid_png'));reader.readAsDataURL(file);
 });
 const photoFeedback={invalid_png:'ატვირთე მოქმედი PNG სურათი.',png_dimensions:'სურათის მაქსიმალური ზომაა 2048 × 2048 პიქსელი.',png_interlace_unsupported:'შეინახე PNG არაინტერლეისირებულ ფორმატში და ისევ ატვირთე.',media_quota:'ფოტოების საცავი შევსებულია.'};
 const categoryPhotoSize=()=>window.ShopEasyCloudBackend?'2.9 მბ':'8 მბ';
 function categoryPhoto(record){
  const hasImage=/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.png$/.test(record.image||'');
  return '<label class="phase-label">ფოტოს ატვირთვა<input class="phase-input" name="categoryPhoto" type="file" accept=".png,image/png" '+((record.fromRequest||publicMode())&&!hasImage?'required':'')+'></label>'+
   '<small>ატვირთე ამ კატეგორიის საკუთარი PNG ფოტო. პროდუქტის ფოტო ავტომატურად არ გამოიყენება. მაქს. '+categoryPhotoSize()+' და 2048 × 2048.</small>'+
   '<img data-category-photo-preview'+(hasImage?' src="/assets/img/'+s(record.image)+'"':'')+' alt="კატეგორიის ფოტოს გადახედვა" style="width:104px;height:76px;object-fit:contain;border-radius:12px'+(hasImage?'':';display:none!important')+'"'+(hasImage?'':' hidden')+'>'+
   '<small data-category-photo-status role="status">'+(hasImage?'არსებული ფოტო დარჩება, თუ ახალს არ ატვირთავ.':'')+'</small>';
 }
 function validateCategoryPhoto(file){
  if(!file?.size||(!/\.png$/i.test(file.name)&&file.type!=='image/png'))return photoFeedback.invalid_png;
  return file.size>uploadMax()?'PNG ფაილი '+categoryPhotoSize()+'-ს არ უნდა აღემატებოდეს.':'';
 }
 function prepareCategoryPhoto(field){
  const f=field.form;if(f?.getAttribute('id')!=='localAdminForm'||f.dataset.entity!=='category')return;
  const preview=f.querySelector('[data-category-photo-preview]'),status=f.querySelector('[data-category-photo-status]'),file=field.files?.[0];
  const saved=edit?.record?.image||'';
  const show=visible=>{preview.hidden=!visible;if(visible)preview.style.removeProperty('display');else preview.style.setProperty('display','none','important');};
  if(!file){field.setCustomValidity('');show(!!saved);if(saved)preview.src='/assets/img/'+saved;else preview.removeAttribute('src');status.textContent=saved?'არსებული ფოტო დარჩება.':'';return;}
  const problem=validateCategoryPhoto(file);field.setCustomValidity(problem);status.textContent=problem||'ფოტო აიტვირთება შენახვისას.';
  if(problem){show(false);return;}
  const url=URL.createObjectURL(file);
  const release=()=>URL.revokeObjectURL(url);
  preview.onload=()=>{preview.onerror=null;release();};
  preview.onerror=()=>{preview.onload=null;release();if(preview.getAttribute('src')===url){show(false);field.setCustomValidity(photoFeedback.invalid_png);status.textContent=photoFeedback.invalid_png;}};
  preview.src=url;show(true);
 }
 const brandPhotoPath=value=>/^media\/[a-f0-9]{64}\.png$/i.test(value||'')?'/assets/img/'+value:'';
 const brandThumb=value=>'<span class="se-brand-thumb">'+(brandPhotoPath(value)?'<img alt="" src="'+s(brandPhotoPath(value))+'" width="28" height="28">':'<span aria-hidden="true">◇</span>')+'</span>';
 function brandPhotoField(record){
  const photo=brandPhotoPath(record.image);
  return '<fieldset class="se-brand-photo-field"><legend>ბრენდის ფოტო ან ლოგო</legend>'+
   '<div class="se-brand-photo-preview"><img data-brand-photo-preview alt="ბრენდის ფოტოს გადახედვა" width="72" height="72" '+(photo?'src="'+s(photo)+'"':'hidden')+'><span data-brand-photo-placeholder '+(photo?'hidden':'')+' aria-hidden="true">◇</span></div>'+
   '<label class="phase-label">ფოტოს ატვირთვა<input class="phase-input" type="file" name="brandPhoto" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"></label>'+
   '<small>PNG, JPG ან WebP · მაქს. 20 მბ.</small>'+
   (photo?'<label class="se-brand-photo-remove"><input type="checkbox" name="removePhoto"> არსებული ფოტოს მოცილება</label>':'')+
   '<small data-brand-photo-status role="status">'+(photo?'ახალი ფაილის არჩევის გარეშე ფოტო შენარჩუნდება.':'')+'</small></fieldset>';
 }
 const preparedBrandPhotos=new WeakMap();
 async function prepareBrandPhoto(field){
  const form=field.form;if(form?.dataset.entity!=='brand')return;
  const file=field.files?.[0],preview=form.querySelector('[data-brand-photo-preview]'),placeholder=form.querySelector('[data-brand-photo-placeholder]'),status=form.querySelector('[data-brand-photo-status]'),remove=form.elements.removePhoto;
  const existing=brandPhotoPath(edit?.record?.image);
  const old=preparedBrandPhotos.get(field);if(old?.url)URL.revokeObjectURL(old.url);
  const state={file,blob:null,url:null};preparedBrandPhotos.set(field,state);
  const setPreview=url=>{preview.hidden=!url;placeholder.hidden=!!url;if(url)preview.src=url;else preview.removeAttribute('src');};
  if(!file){field.setCustomValidity('');setPreview(remove?.checked?'':existing);status.textContent=remove?.checked?'ფოტო შენახვისას მოიხსნება.':existing?'არსებული ფოტო შენარჩუნდება.':'';return;}
  if(remove)remove.checked=false;
  setPreview(existing);
  const fail=msg=>{field.setCustomValidity(msg);status.textContent=msg;};
  if(file.size>20_000_000||file.size<1){fail('ფოტოს მაქსიმალური ზომაა 20 მბ.');return;}
  if(!(/\.(png|jpe?g|webp)$/i.test(file.name)||/^image\/(png|jpeg|webp)$/.test(file.type))){fail('აირჩიე PNG, JPG ან WebP ფოტო.');return;}
  field.setCustomValidity('ფოტო ჯერ მუშავდება.');
  status.textContent='ფოტო მუშავდება…';
  let source;
  try{
   source=URL.createObjectURL(file);
   const img=new Image();
   await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=source;});
   const w=img.naturalWidth,h=img.naturalHeight;
   if(!w||!h||w*h>80_000_000)throw Error('photo_dimensions');
   const scale=Math.min(1,768/Math.max(w,h)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
   const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(!png||png.size>uploadMax())throw Error('photo_encode');
   if(preparedBrandPhotos.get(field)!==state||!field.isConnected)return;
   state.blob=png;state.url=URL.createObjectURL(png);
   preview.onload=()=>{if(state.url){URL.revokeObjectURL(state.url);state.url=null;}};
   setPreview(state.url);field.setCustomValidity('');status.textContent='ფოტო აიტვირთება შენახვისას.';
  }catch(e){if(preparedBrandPhotos.get(field)===state&&field.isConnected)fail(e?.message==='photo_dimensions'?'აირჩიე უფრო პატარა გარჩევადობის ფოტო.':'ფოტო ვერ გაიხსნა. აირჩიე სხვა ფაილი.');}
  finally{if(source)URL.revokeObjectURL(source);}
 }
 const statusNames={processing:'მიმდინარე',prepared:'გამზადებულია',shipped:'გაგზავნილია',delivered:'მიწოდებულია',cancelled:'გაუქმებული'};
 let data=null,owner=null,error='',busy=false,edit=null,search='';
 let openNewProduct=false,pendingTaxonomyPrefill='',taxTool=null;
 let inboxCount=null,inboxChecked=false,inboxFailed=false,inboxTimer=null,inboxFetch=null,inboxEpoch=0,lastInboxPoll=-Infinity;
 const inboxPath='admin-requests?filter=pending',inboxPollMs=30_000,inboxThrottleMs=4_000;
 const founderInboxActive=()=>window.ShopEasyPublicStore&&window.ShopEasyLocalBackend&&api.state.publicFounder===true&&api.state.localRole==='admin'&&!!api.state.localUserId;
 const unifiedInboxNote=()=>{const catalog=api.founderTaxonomyPending?.()||0;return inboxChecked&&!inboxFailed?(inboxCount+catalog)+' განსახილველი · მაღაზიები და კატალოგი':inboxNote();};
 const inboxNote=()=>inboxFailed?(inboxChecked?'ბოლო გადამოწმება ვერ მოხერხდა':'რაოდენობა ვერ შემოწმდა · გახსენი სია'):!inboxChecked?'გახსენით განაცხადების სია':inboxCount?(inboxCount+' განსახილველი განაცხადი'):'განსახილველი განაცხადი არ არის';
 const inboxButton=()=>'<button class="se-owner-link se-owner-inbox" type="button" data-act="route:'+inboxPath+'"><span class="se-profile-tile-icon"><img alt="" src="/assets/icons/package-purple.png"></span><span><b>განაცხადების ერთიანი რიგი</b><small data-owner-store-note aria-live="polite">'+s(unifiedInboxNote())+'</small></span><i aria-hidden="true">→</i></button>';
 api.founderStoreInbox=()=>founderInboxActive()?'<section class="se-owner-store-inbox" aria-label="დამაარსებლის განაცხადები">'+inboxButton()+'</section>':'';
 function paintOwnerInbox(){
  const active=founderInboxActive(),taxonomy=active?Number(api.founderTaxonomyPending?.()||0):0;
  const total=(inboxCount||0)+(Number.isSafeInteger(taxonomy)&&taxonomy>0?taxonomy:0);
  const label=active&&total?'შეტყობინებები — '+total+' განსახილველი მოთხოვნა':'შეტყობინებები';
  for(const bell of document.querySelectorAll('.ref-header [data-act="route:notifications"]')){
   bell.setAttribute('aria-label',label);
   let count=bell.querySelector('.se-owner-inbox-badge');
   if(!active||!total){count?.remove();bell.classList.remove('has-owner-inbox');continue;}
   bell.classList.add('has-owner-inbox');
   if(!count){count=document.createElement('span');count.className='se-owner-inbox-badge';count.setAttribute('aria-hidden','true');bell.append(count);}
   const text=total>99?'99+':String(total);if(count.textContent!==text)count.textContent=text;
  }
  if(active){
   for(const note of document.querySelectorAll('[data-owner-store-note]'))if(note.textContent!==unifiedInboxNote())note.textContent=unifiedInboxNote();
   for(const chip of document.querySelectorAll('[data-owner-store-chip]')){
    const count=total>99?'99+':total?String(total):'';if(chip.textContent!==count)chip.textContent=count;
    chip.hidden=!count;
   }
  }
 }
 function inboxFromSellers(sellers){
  if(founderInboxActive()&&!inboxChecked&&Array.isArray(sellers)){inboxCount=sellers.filter(x=>x.status==='pending').length;paintOwnerInbox();}
 }
 function scheduleInbox(wait=inboxPollMs){
  clearTimeout(inboxTimer);
  if(!founderInboxActive()||document.hidden)return;
  inboxTimer=setTimeout(pollInbox,wait);
 }
 async function pollInbox(){
  if(!founderInboxActive()||document.hidden||inboxFetch)return;
  const elapsed=Date.now()-lastInboxPoll;
  if(elapsed<inboxThrottleMs){scheduleInbox(inboxThrottleMs-elapsed);return;}
  lastInboxPoll=Date.now();const epoch=inboxEpoch,actor=api.state.localUserId,controller=new AbortController();inboxFetch=controller;
  const deadline=setTimeout(()=>controller.abort(),10_000);
  try{
   const response=await fetch(uncachedApplicationUrl('/api/v1/admin/store-applications/count'),{cache:'no-store',credentials:'same-origin',signal:controller.signal});
   if(!response.ok)throw Error('count_unavailable');
   const {pending}=await response.json();
   if(epoch!==inboxEpoch||actor!==api.state.localUserId||!founderInboxActive()||!Number.isSafeInteger(pending)||pending<0)return;
   inboxCount=pending;inboxChecked=true;inboxFailed=false;paintOwnerInbox();
   if(appPage()&&applications&&applications.counts?.pending!==pending&&!appReview)void fetchApplications();
  }catch{if(epoch===inboxEpoch&&(!controller.signal.aborted||!document.hidden)){inboxFailed=true;paintOwnerInbox();}}finally{clearTimeout(deadline);if(inboxFetch===controller){inboxFetch=null;scheduleInbox();}}
 }
 function resetInbox(){
  ++inboxEpoch;inboxFetch?.abort();inboxFetch=null;clearTimeout(inboxTimer);lastInboxPoll=-Infinity;
  inboxCount=null;inboxChecked=false;inboxFailed=false;paintOwnerInbox();
  if(founderInboxActive())void pollInbox();
 }
 const oldInboxProfile=api.views.profile;
 if(oldInboxProfile)api.views.profile=()=>{
  const html=oldInboxProfile();if(!founderInboxActive())return html;
  const t=document.createElement('template');t.innerHTML=html;
  const rows=api.founderStoreInbox()+(api.founderTaxonomyShortcut?.()||'');
  const queues=t.content.querySelector('.se-profile-queues');
  if(queues)queues.innerHTML=rows;
  else t.content.querySelector('.se-owner-entry')?.insertAdjacentHTML('afterend',rows);
  return t.innerHTML;
 };
 const attachInboxPaint=()=>{
  const app=document.getElementById('app');if(app&&typeof MutationObserver==='function')new MutationObserver(paintOwnerInbox).observe(app,{childList:true});
  if(founderInboxActive())void pollInbox();
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',attachInboxPaint,{once:true});else attachInboxPaint();
 window.addEventListener('eshop-taxonomy-pending',paintOwnerInbox);
 window.addEventListener('focus',()=>void pollInbox());
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clearTimeout(inboxTimer);inboxFetch?.abort();}
  else void pollInbox();
 });
 const allowed=()=>roles.includes(api.state.localRole);
 const btn=(label,action)=>'<button type="button" class="btn btn-white" data-act="'+s(action)+'">'+s(label)+'</button>';
 const input=(name,label,value='',type='text',extra='')=>'<label class="phase-label">'+s(label)+'<input class="phase-input" name="'+name+'" type="'+type+'" value="'+s(value)+'" '+extra+'></label>';
 const select=(name,label,options,value)=>'<label class="phase-label">'+s(label)+'<select class="phase-input" name="'+name+'">'+options.map(([id,title])=>'<option value="'+s(id)+'" '+(String(id)===String(value)?'selected':'')+'>'+s(title)+'</option>').join('')+'</select></label>';
 const section=(title,body)=>'<div class="p4-section"><h2>'+s(title)+'</h2></div><div class="p4-white-list">'+body+'</div>';
 const row=(title,desc,buttons='')=>'<div class="p4-setting-row"><div style="min-width:0;overflow-wrap:anywhere"><b>'+s(title)+'</b><small>'+s(desc)+'</small></div><div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end">'+buttons+'</div></div>';
 const menu=[['admin-dashboard','პანელი'],['business-tools','ბიზნესის ინსტრუმენტები'],['admin-products','პროდუქტები'],['admin-categories','ძირითადი კატეგორიები'],['admin-subcategories','ქვეკატეგორიები'],['admin-brands','ბრენდები'],['admin-inventory','მარაგი'],['admin-banners','მთავარი გვერდის ბანერები'],['admin-seller-offers','მაღაზიების ბანერები'],['admin-promotions','კამპანიები და კოლექციები'],['admin-taxonomy-requests','კატეგორიის მოთხოვნები'],['admin-media','მედიათეკა'],['admin-catalog-ops','კატალოგის კონტროლი'],['admin-import-export','იმპორტი / ექსპორტი'],['admin-orders','შეკვეთები'],['admin-logistics','ლოგისტიკა'],['admin-helpdesk','მხარდაჭერა'],['admin-b2b','B2B'],['admin-analytics','ანალიტიკა'],['admin-marketing','მარკეტინგი'],['admin-coupons','კუპონები'],['admin-loyalty','ლოიალობა'],['admin-gift-cards','სასაჩუქრე კრედიტი'],['admin-customers','მომხმარებლები'],['admin-sellers','გამყიდველები'],['admin-requests','განაცხადების ერთიანი რიგი'],['admin-finance','ფინანსები'],['admin-refunds','Refund'],['admin-tax','ინვოისები'],['admin-payouts','ბალანსები'],['admin-audit','აუდიტი'],['admin-roles','როლები']];
 const catalogPages=['admin-products','admin-categories','admin-subcategories','admin-brands','admin-inventory','admin-taxonomy','admin-media','admin-import-export'];
 function permitted(page){return api.state.localRole==='admin'||page==='admin-dashboard'||page==='admin-menu'||(api.state.localRole==='catalog_manager'&&catalogPages.includes(page))||(api.state.localRole==='order_manager'&&['admin-orders','admin-logistics'].includes(page));}
 const groups=[
  ['კატალოგი','package',['admin-products','admin-categories','admin-subcategories','admin-brands','admin-inventory','admin-media','admin-catalog-ops','admin-import-export','admin-banners','admin-seller-offers','admin-promotions','admin-taxonomy-requests']],
  ['შეკვეთები და მაღაზიები','truck',['admin-orders','admin-requests','admin-sellers']],
  ['ბიზნესის ინსტრუმენტები','grid',['business-tools']],
  ['გუნდი და უსაფრთხოება','shield',['admin-customers','admin-roles','admin-audit','admin-helpdesk']]
 ];
 const disabledPages=new Set(menu.filter(([p])=>p!=='admin-dashboard'&&!groups.some(g=>g[2].includes(p))).map(([p])=>p));
 const publicMode=()=>window.ShopEasyPublicStore;
 const stripeOrdersOnly=()=>publicMode()&&window.ShopEasyStripeOrdersOnly===true;
 const visibleAdminLink=id=>['business-tools','admin-promotions','admin-catalog-ops','admin-banners','admin-helpdesk','admin-seller-offers','admin-taxonomy-requests','admin-requests'].includes(id)?publicMode()&&api.state.publicFounder===true:permitted(id);
 const canEditTaxonomy=()=>!publicMode()||api.state.publicFounder===true;
 const catalogCreateLinks={
  'admin-subcategories':{route:'admin-subcategories?new=1',title:'ქვეკატეგორიის დამატება'},
  'admin-brands':{route:'admin-brands?new=1',title:'ბრენდის დამატება'}
 };
 const nav=(title,glyph,ids)=>'<section class="se-admin-group"><h2><img alt="" src="/assets/icons/'+glyph+'-purple.png">'+s(title)+'</h2><div>'+ids.filter(visibleAdminLink).map(id=>{
  if(stripeOrdersOnly()&&id==='admin-orders'&&founderInboxActive())return '';
  const label=stripeOrdersOnly()&&id==='admin-orders'?'ძველი შეკვეთების არქივი':menu.find(x=>x[0]===id)?.[1]||'პანელი';
  const regular='<button type="button" class="se-admin-link" '+(api.state.page===id?'aria-current="page"':'')+' data-act="route:'+id+'">'+s(label)+' <span aria-hidden="true">›</span></button>';
  const create=catalogCreateLinks[id];
  return regular+(founderInboxActive()&&create?'<button type="button" class="se-admin-link" data-act="route:'+s(create.route)+'">'+s(create.title)+' <span aria-hidden="true">+</span></button>':'');
 }).join('')+'</div></section>';
 function categoryParents(rows){
  const indexed=new Map((rows||[]).map(c=>[c.id,c]));
  return (rows||[]).flatMap(c=>{
   const path=[],seen=new Set();let parent=c;
   while(parent){
    if(!parent.enabled||seen.has(parent.id))return [];
    seen.add(parent.id);path.unshift(parent.title);
    const next=parent.parent_id??parent.parentId;
    if(next==null||next==='')break;
    parent=indexed.get(next);if(!parent)return [];
   }
   return [[c.id,path.join(' → ')]];
  });
 }
 function brandCategoryPicker(record){
  const selected=new Set(record.categoryIds??(record.categoryId?[record.categoryId]:[]));
  const paths=(data.categories||[]).filter(c=>!parentOf(c)&&(c.enabled||selected.has(c.id)))
   .map(c=>[c.id,c.title+(c.enabled?'':' (გამორთული)')]).sort((a,b)=>a[1].localeCompare(b[1],'ka'));
  const options=paths.map(([id,path])=>'<label class="se-brand-category-option" data-brand-category-option><input type="checkbox" name="categoryIds" value="'+s(id)+'" '+(selected.has(id)?'checked':'')+'><span>'+s(path)+'</span></label>').join('');
  return '<fieldset class="se-brand-assignments"><legend>ბრენდის კატეგორიები</legend>'+
   '<p>მონიშნე ერთი ან რამდენიმე ძირითადი კატეგორია.</p>'+
   '<label class="phase-label">კატეგორიის ძიება<input type="search" class="phase-input" data-brand-category-search placeholder="მაგ. ტანსაცმელი ან სამკაულები" autocomplete="off"></label>'+
   '<p class="se-brand-category-count" role="status" data-brand-category-count>მონიშნულია: '+paths.filter(([id])=>selected.has(id)).length+'</p>'+
   '<div class="se-brand-category-list">'+options+'<p data-brand-category-empty '+(options?'hidden':'')+'>კატეგორია ვერ მოიძებნა.</p></div></fieldset>';
 }
 function syncBrandCategoryPicker(fieldset){
  if(!fieldset)return;
  const query=(fieldset.querySelector('[data-brand-category-search]')?.value||'').trim().normalize('NFC').toLocaleLowerCase();
  let visible=0,selected=0;
  for(const row of fieldset.querySelectorAll('[data-brand-category-option]')){
   const input=row.querySelector('input');if(input.checked)selected++;
   row.hidden=!!query&&!row.textContent.normalize('NFC').toLocaleLowerCase().includes(query);
   if(!row.hidden)visible++;
  }
  fieldset.querySelector('[data-brand-category-count]').textContent='მონიშნულია: '+selected;
  fieldset.querySelector('[data-brand-category-empty]').hidden=visible>0;
 }
 function adminProductBrandOptions(category,record={}){
  const byId=new Map((data.categories||[]).map(row=>[String(row.id),row]));
  const ancestors=new Set();
  for(let id=String(category||'');id&&!ancestors.has(id);id=String(parentOf(byId.get(id))||''))ancestors.add(id);
  const items=(data.brands||[]).filter(brand=>brand.enabled&&brand.categoryIds?.some(id=>ancestors.has(String(id)))).map(brand=>[brand.id,brand.name]);
  // Keep the stored association when editing an unchanged legacy product.
  const stored=(data.brands||[]).find(brand=>String(brand.id)===String(record.brandId));
  if(stored&&String(category)===String(record.categoryId)&&!items.some(([id])=>String(id)===String(stored.id)))items.push([stored.id,stored.name+' (არსებული მიბმა)']);
  return [['none','ბრენდის გარეშე'],...items];
 }
 function adminBrandPicturePicker(options,value){
  const pair=options.find(([id])=>String(id)===String(value))||options[0];
  const art=id=>brandThumb(data.brands.find(b=>String(b.id)===String(id))?.image);
  const title=(id,name)=>art(id)+'<span>'+s(name)+'</span>';
  return '<label class="phase-label se-admin-brand-native" hidden>ბრენდი<select name="brandId">'+options.map(([id,n])=>'<option value="'+s(id)+'" '+(String(id)===String(pair[0])?'selected':'')+'>'+s(n)+'</option>').join('')+'</select></label>'+
   '<details class="se-admin-brand-choice"><summary aria-label="ბრენდი: '+s(pair[1])+'">'+title(...pair)+'</summary>'+
   '<div class="se-admin-brand-options" role="group" aria-label="აირჩიე ბრენდი">'+options.map(([id,n])=>'<button type="button" aria-pressed="'+(String(id)===String(pair[0]))+'" data-admin-brand-choice="'+s(id)+'">'+title(id,n)+'</button>').join('')+'</div></details>';
 }
 function syncAdminProductBrands(form,value,focus=false){
  const picker=form?.elements.brandId,view=form?.querySelector('[data-admin-brand-picker]');
  if(!picker||!view||form.dataset.entity!=='product'||!publicMode())return;
  const previous=value??picker.value;
  const options=adminProductBrandOptions(form.elements.categoryId.value,edit?.record);
  view.innerHTML=adminBrandPicturePicker(options,previous);
  if(focus)view.querySelector('summary')?.focus({preventScroll:true});
 }
 function taxonomyLevels(selected,required){
  const valid=new Set(categoryParents(data?.categories).map(([id])=>id));
  const rows=(data?.categories||[]).filter(x=>valid.has(x.id));
  const index=new Map(rows.map(x=>[x.id,x]));
  const parents=x=>x?.parent_id??x?.parentId??'';
  const children=id=>rows.filter(x=>parents(x)===id);
  const trail=[];
  for(let n=index.get(selected);n;n=index.get(parents(n)))trail.unshift(n);
  const group=(list,value,level)=>{
   const label=level===0?'ძირითადი კატეგორია':'ქვეკატეგორია · დონე '+level;
   return '<label class="phase-label">'+(level?'<span aria-hidden="true">↳ </span>':'')+s(label)+
    '<select class="phase-input" data-taxonomy-level aria-label="'+s(label)+'" '+(level===0&&required?'required ':'')+'>'+
    '<option value="">'+(level===0?(required?'აირჩიე კატეგორია':'მშობლის გარეშე'):'აქვე დამატება')+'</option>'+
    list.map(x=>'<option value="'+s(x.id)+'" '+(x.id===value?'selected':'')+'>'+s(x.title)+'</option>').join('')+'</select></label>';
  };
  let path=group(children(''),trail[0]?.id,0);
  trail.forEach((node,i)=>{
   const siblings=children(node.id);
   if(siblings.length)path+=group(siblings,trail[i+1]?.id,i+1);
  });
  const last=trail.at(-1),leaf=last&&!(data?.categories||[]).some(row=>parents(row)===last.id);
  const route=leaf&&publicMode()?'route:admin-brands?new=1&leaf='+encodeURIComponent(last.id):'';
  let action=route?btn('ბრენდის დამატება აქ',route):'';
  if(route){
   const linked=(data?.brands||[]).filter(b=>b.enabled&&Array.isArray(b.categoryIds)&&b.categoryIds.includes(last.id));
   if(linked.length)action='<small>აქ მიბმული ბრენდები: '+linked.map(b=>s(b.name)).join(', ')+'</small>'+action;
  }
  return '<input type="hidden" name="parentId" value="'+s(last?.id||'')+'">'+path+
   (last?'<p role="status" style="margin:0"><b>არჩეული გზა:</b> '+trail.map(node=>s(node.title)).join(' → ')+'</p>'+
   '<small>შენახვისას ახალი ქვეკატეგორია პირდაპირ „'+s(last.title)+'“-ში დაემატება.</small>':'')+action;
 }
 function updateTaxonomyLevel(field){
  const form=field.form,wrap=field.closest('[data-taxonomy-parent]');
  if(!wrap||!form)return;
  const selects=[...wrap.querySelectorAll('[data-taxonomy-level]')],i=selects.indexOf(field);
  const parent=field.value||(i>0?selects[i-1].value:'');
  if(edit?.entity==='category')edit.record={...edit.record,parentId:parent};
  wrap.innerHTML=taxonomyLevels(parent,edit?.record?.childOnly);
  wrap.querySelectorAll('[data-taxonomy-level]')[i]?.focus();
 }
 const parentOf=row=>row?.parent_id??row?.parentId??'';
 const subPage='admin-subcategories';
 const subRoute=id=>subPage+(id?'?node='+encodeURIComponent(id):'');
 function subTrail(rows,id){
  const indexed=new Map(rows.map(row=>[row.id,row])),out=[],seen=new Set();
  for(let n=indexed.get(id);n&&!seen.has(n.id);n=indexed.get(parentOf(n))){seen.add(n.id);out.unshift(n);}
  return out.length&&!parentOf(out[0])?out:[];
 }
 function subAdminView(){
  const rows=data.categories||[],roots=rows.filter(x=>!parentOf(x));
  const q=new URLSearchParams(location.hash.split('?')[1]||'');
  const requestedTrail=subTrail(rows,q.get('node')||q.get('parent'));
  const trail=requestedTrail.length?requestedTrail:subTrail(rows,roots.find(x=>x.enabled)?.id||roots[0]?.id),node=trail.at(-1),children=rows.filter(x=>parentOf(x)===node?.id);
  const writable=canEditTaxonomy(),eligible=new Map(categoryParents(rows)),leaf=node&&!children.length&&parentOf(node);
  const links=(data.brands||[]).filter(x=>leaf&&x.categoryIds?.includes(node.id));
  const inherited=leaf&&eligible.has(node.id)?(data.brands||[]).filter(b=>b.enabled&&!links.includes(b)&&trail.slice(0,-1).some(n=>b.categoryIds?.includes(n.id))):[];
  const effective=[...links.filter(b=>b.enabled),...inherited];
  const isPrefill=q.get('new')==='1'&&pendingTaxonomyPrefill!==location.hash;
  if(writable&&isPrefill){
   pendingTaxonomyPrefill=location.hash;
   const requested=q.get('parent')||q.get('node')||'';
   edit={entity:'category',record:{childOnly:true,parentId:eligible.has(requested)?requested:'',title:(q.get('title')||'').trim().slice(0,100),fromRequest:q.has('title')||q.has('parent')}};
  }
  const action=(title,act)=>btn(title,act);
  const rail=(items,label,selected='')=>'<section class="se-tax-admin-level"><div class="se-tax-admin-levelbar"><b>'+s(label)+'</b><div><button type="button" class="se-tax-arrow" data-act="local-admin-tax-scroll:prev" aria-label="მარცხნივ გადაფურცვლა">‹</button><button type="button" class="se-tax-arrow" data-act="local-admin-tax-scroll:next" aria-label="მარჯვნივ გადაფურცვლა">›</button></div></div><div class="se-tax-admin-rail" role="group" aria-label="'+s(label)+'">'+items.map(n=>{
   const pic=typeof n.image==='string'&&/^(?:[\w-]+\/)*[\w-]+\.png$/i.test(n.image)?n.image:'shopping-bags.png';
   return '<button type="button" class="se-tax-admin-tile" data-act="route:'+s(subRoute(n.id))+'" aria-pressed="'+(selected===n.id)+'" title="'+s(n.title)+'"><img loading="lazy" decoding="async" alt="" src="/assets/img/'+s(pic)+'"><span>'+s(n.title)+'</span>'+(n.enabled?'':'<small>გამორთული</small>')+'</button>';
  }).join('')+'</div></section>';
  const branch=trail.length?'<nav class="se-tax-admin-crumb" aria-label="არჩეული გზა">'+trail.map((n,i)=>'<button type="button" class="btn btn-white" data-act="route:'+s(subRoute(n.id))+'" '+(i===trail.length-1?'aria-current="page"':'')+'>'+s(n.title)+'</button>').join('<span aria-hidden="true">→</span>')+'</nav>':'';
  const rails=(roots.length?rail(roots,'ძირითადი კატეგორიები',trail[0]?.id):'')+
   trail.map((parent,i)=>{const items=rows.filter(x=>parentOf(x)===parent.id);return items.length?rail(items,'დონე '+(i+1)+' · '+parent.title,trail[i+1]?.id):'';}).join('');
  const abbreviate=name=>{const chars=Array.from(String(name));return chars.length>12?chars.slice(0,11).join('')+'…':chars.join('');};
  const chips=leaf?'<div class="se-tax-admin-brands" aria-label="ამ ქვეკატეგორიის ბრენდები">'+(effective.length?effective.map(b=>'<span title="'+s(b.name)+'"><span aria-hidden="true">'+s(abbreviate(b.name))+'</span><span class="se-tax-admin-sr">'+s(b.name)+'</span></span>').join(''):'<small>ბრენდები ჯერ არ არის მიბმული.</small>')+'</div>':'';
  const lookup=(where,exclude='')=>[...eligible].filter(([id])=>id!==exclude&&where(id)).map(([id,path])=>[id,path]);
  const taskForm=(id,actionName,label,opts)=>'<form class="se-tax-admin-action" data-tax-action="'+actionName+'" data-id="'+s(id)+'" data-source="'+s(node?.id||'')+'">'+
   '<label>'+s(label)+'<select class="phase-input" name="target" required><option value="">აირჩიე</option>'+opts.map(([key,title])=>'<option value="'+s(key)+'">'+s(title)+'</option>').join('')+'</select></label><button class="btn btn-purple" type="submit">დადასტურება</button></form>';
  const moveTargets=node?lookup(id=>!subTrail(rows,id).some(n=>n.id===node.id),parentOf(node)):[];
  const brandTargets=node?lookup(id=>!rows.some(x=>parentOf(x)===id)&&!!parentOf(rows.find(x=>x.id===id)),node.id):[];
  let controls='';
  if(writable){
   controls='<section class="se-tax-admin-tools"><h2>ქვეკატეგორიის მართვა</h2><p>'+s(node?eligible.get(node.id)||node.title:'აირჩიე ძირითადი კატეგორია')+'</p>'+
    '<div class="se-tax-admin-actions">'+(node&&eligible.has(node.id)?action('ქვეკატეგორიის დამატება','local-admin-tax-new:'+node.id):'')+
    (node&&parentOf(node)?action('რედაქტირება','local-admin-edit:category:'+node.id)+action('გადატანა','local-admin-tax-tool:category-move:'+node.id)+action('წაშლა','local-admin-tax-delete:'+node.id):'')+'</div>'+
    (edit?.entity==='category'?form('category',edit.record):'')+
    (taxTool?.kind==='category-move'&&taxTool.id===node?.id?taskForm(node.id,'category-move','ახალი მშობელი კატეგორია',moveTargets):'')+'</section>';
   if(leaf&&eligible.has(node.id)){
    const available=(data.brands||[]).filter(x=>x.enabled&&![...links,...inherited].some(b=>String(b.id)===String(x.id))).map(b=>[b.id,b.name]);
    controls+='<section class="se-tax-admin-tools"><h2>ამ ქვეკატეგორიის ბრენდები</h2>'+chips+(inherited.length?'<p><b>ზედა კატეგორიებიდან:</b> '+inherited.map(b=>s(b.name)).join(', ')+'</p>':'')+'<div class="se-tax-admin-actions">'+
     action('ახალი ბრენდის დამატება','route:admin-brands?new=1&leaf='+encodeURIComponent(node.id))+
     (available.length?action('არსებული ბრენდის მიბმა','local-admin-tax-tool:brand-link:'+node.id):'')+'</div>'+
     (taxTool?.kind==='brand-link'&&taxTool.id===node.id?taskForm(node.id,'brand-link','არსებული ბრენდი',available):'')+
     links.map(b=>'<article class="se-tax-admin-brand-row"><b>'+s(b.name)+'</b><div class="se-tax-admin-actions">'+action('რედაქტირება','local-admin-edit:brand:'+b.id)+
      action('გადატანა','local-admin-tax-tool:brand-move:'+b.id)+action('მიბმის მოხსნა','local-admin-tax-unlink:'+b.id)+'</div>'+
      (taxTool?.kind==='brand-move'&&String(taxTool.id)===String(b.id)?taskForm(b.id,'brand-move','დანიშნულების ქვეკატეგორია',brandTargets.filter(([id])=>!b.categoryIds?.includes(id))):'')+'</article>').join('')+
     (edit?.entity==='brand'?form('brand',edit.record):'')+'</section>';
   }
  }
  return shell('ქვეკატეგორიები',btn('ძირითადი კატეგორიები','route:admin-categories')+branch+rails+(!roots.length?'<p role="status">ჯერ შექმენი ძირითადი კატეგორია.</p>':'')+(!writable?chips:'')+controls);
 }
 const shell=(title,body,tail='')=>{
  const hub=['admin-dashboard','admin-menu'].includes(api.state.page);
  const isPublicHub=hub&&publicMode();
  const menus=groups.filter(([, ,ids])=>ids.some(visibleAdminLink)).map(([t,g,ids])=>nav(t,g,ids)).join('');
  const pending='<details class="se-admin-pending"><summary>ჯერ მიუწვდომელი მოდულები</summary><p>'+menu.filter(([p])=>disabledPages.has(p)).map(([,t])=>s(t)).join(' · ')+'</p></details>';
  const requests=founderInboxActive()?'<button type="button" class="btn btn-white se-admin-inbox-link" data-act="route:'+inboxPath+'">განაცხადები <span data-owner-store-chip'+(!inboxCount?' hidden':'')+'>'+(inboxCount>99?'99+':inboxCount||'')+'</span></button>':hub?'<span></span>':btn('პროფილი','route:profile');
  const back=btn(hub?'პროფილი':'პანელი',hub?'route:profile':'route:admin-dashboard');
  const bar='<div class="se-admin-bar">'+back+(isPublicHub?'<span class="se-dash-brand"><span class="se-dash-brand-mark"><img alt="" src="/assets/icons/grid-white.png"></span><span><strong>ShopEasy</strong><small>ადმინისტრაცია</small></span></span>':'<span>ShopEasy <b>მართვა</b></span>')+requests+'</div>';
  const intro='<header class="se-admin-intro"><div><p>'+ (api.state.publicFounder?'დამაარსებლის სივრცე':'მართვის სივრცე')+'</p><h1>'+s(title)+'</h1>'+(isPublicHub?'<span>მაღაზიის მართვა ერთ სივრცეში</span>':'')+'</div><img alt="" src="/assets/img/37_analytics_3d.png"></header>';
  const orderActions=isPublicHub&&founderInboxActive()?'<section class="se-dash-order-workspace" aria-labelledby="se-dash-orders"><header><h2 id="se-dash-orders">'+
   (stripeOrdersOnly()?'ონლაინ შეკვეთები':'ადგილობრივი შეკვეთები')+'</h2><p>'+
   (stripeOrdersOnly()?(window.ShopEasyStripeSandbox===true?'Stripe Checkout-ის სატესტო რეჟიმი. რეალური თანხა არ ჩამოიჭრება.':'საბარათე გადახდა ჯერ არ არის ჩართული. ახალი შეკვეთები დროებით ვერ დადასტურდება.'):'შეკვეთები ადგილობრივად დასტურდება. საბარათე გადახდა გამორთულია.')+'</p></header>'+
   '<nav aria-label="შეკვეთების მალსახმობები"><a href="#/demo-order-queue">სამუშაო რიგი <span aria-hidden="true">›</span></a>'+
   '<a href="#/demo-admin-orders">'+(stripeOrdersOnly()?'ონლაინ შეკვეთების სია':'ყველა შეკვეთა')+' <span aria-hidden="true">›</span></a>'+
   '<a href="#/order-notifications" data-demo-notice-link>შეტყობინებები <span aria-hidden="true">›</span></a></nav>'+
   (stripeOrdersOnly()?'<details><summary>ძველი შეკვეთების არქივი</summary><nav aria-label="ძველი შეკვეთების ჩანაწერები"><a href="#/admin-orders">ძველი შეკვეთები <span aria-hidden="true">›</span></a><a href="#/purchase-chats">წინა მიმოწერა <span aria-hidden="true">›</span></a></nav></details>':'')+'</section>':'';
  const links=hub&&menus?(isPublicHub?'<section class="se-dash-directory" aria-labelledby="se-dash-modules"><header class="se-dash-section-head"><div><p>სამუშაო ხელსაწყოები</p><h2 id="se-dash-modules">მართვის მოდულები</h2></div></header><div class="se-admin-groups">'+menus+'</div></section>':'<div class="se-admin-groups">'+menus+'</div>'):'';
  return '<main class="screen p4-screen p4-admin-screen has-nav se-admin'+(isPublicHub?' se-dash':'')+'">'+bar+intro+orderActions+'<div class="se-admin-content">'+body+'</div>'+links+tail+(hub&&publicMode()&&api.state.publicFounder?pending:'')+(hub&&!publicMode()?nav('დამატებითი მოდულები','grid',[...disabledPages]):'')+'</main>';
 };
 const appStates={pending:'განსახილველი',approved:'დამტკიცებული',rejected:'უარყოფილი',suspended:'შეჩერებული'};
 let applications=null,appFilter='',appRequestedScope='',appOffset=0,appRequest=null,appError='',appReview=null,appNotice='',appChecked=null;
 const appKinds={all:'ყველა სახეობა',store:'მაღაზიები',category:'ქვეკატეგორიები',brand:'ბრენდები'};
 const unifiedApp=()=>location.hash.replace(/^#\/?/,'').split('?')[0]==='admin-requests';
 const selectedAppKind=()=>{const k=new URLSearchParams(location.hash.split('?')[1]||'').get('kind');return unifiedApp()&&Object.hasOwn(appKinds,k)?k:'all';};
 const appScope=()=>[unifiedApp()?'unified':'store',selectedAppKind(),selectedAppStatus()].join(':');
 const appPage=()=>api.state.page==='admin-sellers'||api.state.page==='admin-requests'&&['all','store'].includes(selectedAppKind());
 const queueRoute=(status,kind=selectedAppKind())=>'admin-requests?filter='+status+(kind==='all'?'':'&kind='+kind);
 function selectedAppStatus(){const key=new URLSearchParams(location.hash.split('?')[1]||'').get('filter');if(key==='suspended'&&!['all','store'].includes(selectedAppKind()))return 'pending';return key==='all'||Object.hasOwn(appStates,key)?key:'pending';}
 function resetApplications(){appRequest?.abort();appRequest=null;applications=null;appFilter='';appRequestedScope='';appOffset=0;appError='';appReview=null;appNotice='';appChecked=null;}
 const reviewHistory=new Map();
 let reviewRequestSeq=0;
 const uncachedApplicationUrl=path=>path+(path.includes('?')?'&':'?')+'fresh='+Date.now().toString(36)+'-'+(++reviewRequestSeq);
 const tabsWithCounts=counts=>['all',...Object.keys(appStates)].every(k=>Number.isSafeInteger(counts?.[k])&&counts[k]>=0);
 const reviewMessages={approved:'მაღაზია დამტკიცებულია.',rejected:'განაცხადი უარყოფილია.',suspended:'მაღაზია შეჩერებულია.'};
 const freshReadError='სიის ბოლო მდგომარეობა ვერ გადამოწმდა. დააჭირე „განახლება“.';
 function useApplicationCounts(counts){
  inboxCount=counts.pending;inboxChecked=true;inboxFailed=false;paintOwnerInbox();
 }
 async function fetchApplications(change=null){
  if(appRequest||!founderInboxActive())return;
  const filter=selectedAppStatus(),scope=appScope(),actor=api.state.localUserId,controller=new AbortController();appRequest=controller;appRequestedScope=scope;appError='';
  const timeout=setTimeout(()=>controller.abort(),10000);
  const path='/api/v1/admin/store-applications',options={credentials:'same-origin',cache:'no-store',signal:controller.signal};
  let saved=false;
  const sameView=()=>appRequest===controller&&actor===api.state.localUserId&&scope===appScope()&&appPage();
  try{
   if(change){
    const res=await fetch(path,{...options,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:actor,...change})});const result=await res.json();
    if(!res.ok)throw Error(result.error||'request_failed');
    if(!sameView())return;
    const updated=result.application;
    if(updated?.id!==change.id||updated.status!==change.status||!Number.isFinite(Date.parse(updated.updated_at))||!tabsWithCounts(result.counts)||(change.commissionBps!==undefined&&updated.commission_bps!==change.commissionBps)||(change.rejectionReason!==undefined&&updated.rejection_reason!==change.rejectionReason))throw Error('review_not_confirmed');
    // Render the saved record and counts returned by the write, never an old list first.
    reviewHistory.set(updated.id,{...updated,status:updated.status});
    ++inboxEpoch;inboxFetch?.abort();inboxFetch=null;scheduleInbox();
    useApplicationCounts(result.counts);
    const previous=appFilter===filter&&applications?applications.applications:[];
    const records=previous.flatMap(item=>item.id!==updated.id?[item]:filter==='all'||filter===updated.status?[updated]:[]);
    if(!records.some(x=>x.id===updated.id)&&(filter==='all'||filter===updated.status)&&appOffset===0)records.unshift(updated);
    appFilter=filter;applications={applications:records,counts:result.counts,total:result.counts[filter],limit:50,offset:appOffset};
    appChecked=new Date();appReview=null;appNotice=reviewMessages[updated.status];saved=true;api.render();
   }
   const response=await fetch(uncachedApplicationUrl(path+'?status='+filter+'&limit=50&offset='+appOffset),options),result=await response.json();
   if(!response.ok||!Array.isArray(result.applications)||!tabsWithCounts(result.counts))throw Error(result.error||'request_failed');
   if(!sameView())return;
   if(result.applications.some(item=>filter!=='all'&&item.status!==filter))throw Error('stale_applications');
   if(result.applications.some(item=>{
    const verified=reviewHistory.get(item.id);if(!verified)return false;
    const returned=Date.parse(item.updated_at),known=Date.parse(verified.updated_at);
    if(returned<known||(returned===known&&item.status!==verified.status))return true;
    if(returned>known)reviewHistory.delete(item.id);
    return false;
   }))throw Error('stale_applications');
   if(saved&&result.counts[filter]===0&&applications.total>0)throw Error('stale_applications');
   applications=result;appFilter=filter;appChecked=new Date();useApplicationCounts(result.counts);
  }catch(e){if(appRequest===controller&&actor===api.state.localUserId){
   appError=['founder_required','unauthorized','account_changed','forbidden'].includes(e.message)?friendly(e.message):saved||e.message==='stale_applications'?freshReadError:e.message==='review_not_confirmed'?'სერვერმა ახალი სტატუსი არ დაადასტურა. ჯერ განაახლე სია, შემდეგ გადაწყვიტე, საჭიროა თუ არა თავიდან ცდა.':e.name==='AbortError'?'კავშირს პასუხი არ აქვს. ჯერ განაახლე სია.':friendly(e.message);
   if(['founder_required','unauthorized','account_changed','forbidden'].includes(e.message)){applications=null;appReview=null;appNotice='';}
  }}
  finally{clearTimeout(timeout);if(appRequest===controller){appRequest=null;if(appPage())api.render();}}
 }
 const appDate=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('ka-GE'):'არ არის მითითებული';
 function applicationSection(embedded=false){
  const filter=selectedAppStatus(),current=appFilter===filter?applications:null;
  if(!current&&!appRequest&&!appError)queueMicrotask(()=>void fetchApplications());
  const tabs='<div class="se-store-tabs" role="group" aria-label="განაცხადის სტატუსი">'+[...Object.entries(appStates),['all','ყველა']].map(([key,title])=>'<button type="button" class="btn '+(key===filter?'btn-purple':'btn-white')+'" data-act="route:admin-sellers?filter='+key+'" aria-pressed="'+(key===filter)+'">'+s(title)+(current?' <b>'+s(current.counts?.[key]??0)+'</b>':'')+'</button>').join('')+'</div>';
  const cards=(current?.applications||[]).map(x=>{
   const commission=Number(x.commission_bps??0)/100;
   const actions={pending:[['approved','დამტკიცება'],['rejected','უარყოფა']],approved:[['approved','საკომისიოს შეცვლა'],['suspended','შეჩერება']],suspended:[['approved','ხელახლა გააქტიურება']]}[x.status]||[];
   const review=appReview?.id===x.id?'<form id="se-store-review-form" class="se-store-review" aria-label="განაცხადის განხილვა"><h3>'+s(actions.find(([id])=>id===appReview.status)?.[1]||'სტატუსის შეცვლა')+'</h3>'+
    (appReview.status==='approved'?'<label>საკომისიო (%) <input name="commission" class="phase-input" type="number" min="0" max="100" step="0.01" value="'+s(appReview.commission??commission)+'" required></label>':'')+
    (appReview.status==='rejected'?'<label>უარის მიზეზი (განმცხადებელი დაინახავს)<textarea id="se-store-rejection" name="rejectionReason" class="phase-input" rows="3" maxlength="500" required>'+s(appReview.rejectionReason||'')+'</textarea></label>':'')+
    '<div class="se-store-actions"><button type="submit" class="btn btn-purple" '+(appRequest?'disabled':'')+'>დადასტურება</button>'+btn('გაუქმება','local-admin-app-cancel')+'</div></form>':'<div class="se-store-actions">'+actions.map(([id,text])=>btn(text,'local-admin-app-review:'+x.id+':'+id)).join('')+'</div>';
   return '<article class="se-store-card"><header><h2>'+s(x.name)+'</h2><span class="se-store-pill" data-status="'+s(x.status)+'">'+s(appStates[x.status]||'უცნობი')+'</span></header>'+(x.description?'<p>'+s(x.description)+'</p>':'')+
    (x.rejection_reason?'<p><b>უარის მიზეზი:</b> '+s(x.rejection_reason)+'</p>':'')+'<dl><div><dt>განმცხადებელი</dt><dd>'+s(x.applicant_name||'არ არის მითითებული')+'</dd></div><div><dt>ელფოსტა (დადასტურება ჯერ არ არის ჩართული)</dt><dd>'+s(x.email||'არ არის მითითებული')+'</dd></div><div><dt>ანგარიშის შექმნა</dt><dd>'+s(appDate(x.applicant_created_at))+'</dd></div><div><dt>განაცხადის მიღება</dt><dd>'+s(appDate(x.created_at))+'</dd></div><div><dt>ბოლო ცვლილება</dt><dd>'+s(appDate(x.updated_at))+'</dd></div><div><dt>საკომისიო</dt><dd>'+s(commission)+'%</dd></div></dl>'+review+'</article>';
  }).join('');
  return '<div class="se-founder-inbox-head"><div>'+(embedded?'<h2 id="se-store-queue-title">მაღაზიის განაცხადები'+(current?' · '+s(current.total):'')+'</h2>':'')+'<p>დამტკიცება ააქტიურებს მაღაზიას; არ ადასტურებს პირადობას ან ელფოსტას.</p></div>'+btn('განახლება','local-admin-app-refresh')+'</div>'+(embedded?'':tabs)+
   (appChecked?'<p role="status">ბოლო შემოწმება: '+s(appDate(appChecked))+'</p>':'')+(appNotice?'<p role="status" class="se-store-success">'+s(appNotice)+'</p>':'')+
   (appError?'<p class="se-panel-warning" role="alert">'+s(appError)+'</p>':'')+(cards?'<div class="se-store-queue">'+cards+'</div>':current?'<p class="se-store-empty" role="status">ამ სტატუსით განაცხადები არ არის.</p>':!appError?'<p role="status">განაცხადები იტვირთება…</p>':'')+
   (current&&(appOffset>0||appOffset+50<current.total)?'<div class="se-store-actions">'+(appOffset>0?btn('წინა გვერდი','local-admin-app-page:prev'):'')+(appOffset+50<current.total?btn('შემდეგი გვერდი','local-admin-app-page:next'):'')+'</div>':'');
 }
 function applicationView(){
  return shell('მაღაზიების განაცხადები',btn('განაცხადების ერთიანი რიგი','route:'+inboxPath)+applicationSection());
 }
 function unifiedApplicationView(){
  const status=selectedAppStatus(),kind=selectedAppKind();
  const pill=(title,href,selected)=>'<button type="button" class="btn '+(selected?'btn-purple':'btn-white')+'" data-act="route:'+s(href)+'" aria-pressed="'+selected+'">'+s(title)+'</button>';
  const typeTabs='<div class="se-store-tabs" role="group" aria-label="განაცხადის სახეობა">'+Object.entries(appKinds).map(([key,title])=>pill(title,queueRoute(status==='suspended'&&!['all','store'].includes(key)?'pending':status,key),kind===key)).join('')+'</div>';
  const statusTabs='<div class="se-store-tabs" role="group" aria-label="განაცხადის სტატუსი">'+[...Object.entries(appStates),['all','ყველა სტატუსი']].filter(([key])=>key!=='suspended'||['all','store'].includes(kind)).map(([key,title])=>pill(title,queueRoute(key),status===key)).join('')+'</div>';
  const store=['all','store'].includes(kind)?'<section class="se-unified-queue-section" aria-labelledby="se-store-queue-title">'+applicationSection(true)+'</section>':'';
  const tax=kind!=='store'&&status!=='suspended'?(api.founderTaxonomyQueue?.({status,kind:kind==='all'?'all':kind})||'<p role="status">კატალოგის მოთხოვნები იტვირთება…</p>'):'';
  return shell('განაცხადების ერთიანი რიგი','<div class="se-unified-queue"><p>განიხილე მაღაზიების, ქვეკატეგორიებისა და ბრენდების მოთხოვნები. უარის მიზეზს მხოლოდ განმცხადებელი და დამაარსებელი ხედავენ.</p>'+typeTabs+statusTabs+store+tax+'</div>');
 }
 const shortcut=(glyph,title,note,act,primary=false,liveCount=false)=>'<button type="button" class="se-admin-shortcut'+(primary?' is-primary':'')+'" data-act="'+s(act)+'"><img alt="" src="/assets/icons/'+glyph+'-'+(primary?'white':'purple')+'.png"><span><b>'+s(title)+'</b><small'+(liveCount?' data-owner-store-note aria-live="polite"':'')+'>'+s(note)+'</small></span><i aria-hidden="true">→</i></button>';
 const shortcuts=()=>{
  const pending=(data.sellers||[]).filter(x=>x.status==='pending').length;
  const items=[
   permitted('admin-products')?shortcut('plus','პროდუქტის დამატება','ახალი პროდუქტის ფორმა','local-admin-new-product',true):'',
   permitted('admin-sellers')?shortcut('package','მაღაზიების განაცხადები',pending?pending+' განსახილველი':'ახალი განაცხადი არ არის','route:'+inboxPath):'',
   permitted('admin-orders')&&!stripeOrdersOnly()?shortcut('truck','შეკვეთები',(data.orders?.length||0)+' შეკვეთა','route:admin-orders'):''
  ].join('');
  return items?'<section class="se-admin-quick" aria-label="სწრაფი მოქმედებები">'+items+'</section>':'';
 };
 const orderNeedsAction=o=>['processing','prepared'].includes(o.status);
 const storeNeedsReview=x=>x.status==='pending';
 const available=p=>Number.isFinite(p.stock)&&Number.isFinite(p.reserved)?Math.max(0,p.stock-p.reserved):null;
 const productLow=p=>p.status==='active'&&p.demo!==true&&available(p)!==null&&available(p)<10;
 const queueFilter=(page,key)=>api.state.page===page&&new URLSearchParams(location.hash.split('?')[1]||'').get('filter')===key;
 const queueTabs=(page,key,label)=>{
  const filtered=queueFilter(page,key);
  return '<div class="se-account-actions" role="group" aria-label="სიის ფილტრი"><button type="button" class="btn '+(!filtered?'btn-purple':'btn-white')+'" aria-pressed="'+(!filtered)+'" data-act="route:'+page+'">ყველა</button><button type="button" class="btn '+(filtered?'btn-purple':'btn-white')+'" aria-pressed="'+filtered+'" data-act="route:'+page+'?filter='+key+'">'+s(label)+'</button></div>';
 };
 const queues=()=>{
  const cards=[
   permitted('admin-sellers')&&Array.isArray(data.sellers)?shortcut('package','განსახილველი განაცხადები',data.sellers.filter(storeNeedsReview).length+' განაცხადი','route:admin-sellers?filter=pending'):'',
   !stripeOrdersOnly()&&permitted('admin-orders')&&Array.isArray(data.orders)?shortcut('truck','მოსამზადებელი ან გასაგზავნი',data.orders.filter(orderNeedsAction).length+' შეკვეთა','route:admin-orders?filter=attention'):'',
   permitted('admin-inventory')&&Array.isArray(data.products)?shortcut('grid','დაბალი მარაგი',data.products.filter(productLow).length+' პროდუქტი · 0–9 ხელმისაწვდომი','route:admin-inventory?filter=low'):''
  ].join('');
  return cards?'<section aria-labelledby="admin-queues-heading"><div class="se-admin-section-head"><h2 id="admin-queues-heading">საჭირო მოქმედებები</h2></div><div class="se-admin-quick">'+cards+'</div></section>':'';
 };
 const metric=(t,v,glyph)=>'<article><img alt="" src="/assets/icons/'+glyph+'-purple.png"><b>'+s(v)+'</b><span>'+s(t)+'</span></article>';
 const metricLabels=new Intl.NumberFormat('ka-GE');
 const dashboardTile=(label,icon,route,value)=>{
  if(!Array.isArray(value)||!visibleAdminLink(route))return '';
  return '<button class="se-dash-metric" type="button" data-act="route:'+s(route)+'"><span class="se-dash-metric-icon"><img alt="" src="/assets/icons/'+icon+'-purple.png"></span><span class="se-dash-metric-value"><strong>'+metricLabels.format(value.length)+'</strong><span>'+s(label)+'</span></span><i aria-hidden="true">›</i></button>';
 };
 const dashboardSection=(key,kicker,title,body,extra='')=>'<section class="se-dash-section '+extra+'" aria-labelledby="se-dash-'+key+'"><header class="se-dash-section-head"><div><p>'+s(kicker)+'</p><h2 id="se-dash-'+key+'">'+s(title)+'</h2></div></header>'+body+'</section>';
 function dashboard(){
  const founder=founderInboxActive();
  const metrics=[['პროდუქტები','package','admin-products',data.products],['კატეგორიები','grid','admin-categories',data.categories],['შეკვეთები','truck','admin-orders',stripeOrdersOnly()?null:data.orders],['მომხმარებლები','user','admin-customers',data.users]].map(x=>dashboardTile(...x)).join('');
  const forms=founder?shortcut('package','განაცხადების ერთიანი რიგი',unifiedInboxNote(),'route:'+inboxPath,true,true)+
   (permitted('admin-products')?shortcut('plus','პროდუქტის დამატება','ახალი ჩანაწერი','local-admin-new-product'):'')+(api.founderTaxonomyShortcut?.()||'')+
   shortcut('bell','მხარდაჭერა','მიმართვები და პასუხები','route:admin-helpdesk')+
   (stripeOrdersOnly()?'':shortcut('mail','ყიდვის ჩატები','შეკვეთის მიმოწერა','route:purchase-chats')):'';
  const top=founder?dashboardSection('inbox','მართვის ცენტრი','განაცხადები და სწრაფი მოქმედებები','<div class="se-dash-shortcuts">'+forms+'</div>','se-dash-primary'):(shortcuts()+queues());
  const stats=metrics?dashboardSection('metrics','სურათი ახლა','მიმოხილვა','<div class="se-dash-metrics">'+metrics+'</div><button class="se-dash-refresh" type="button" data-act="local-admin-refresh"><img alt="" src="/assets/icons/refresh-purple.png"> განახლება</button>','se-dash-overview'):'';
  return top+stats+(founder?releaseReadinessCard():'')+(founder?'<div class="se-dash-today" data-founder-today role="region" aria-label="დღის დავალებები"></div>':'');
 }
 const releaseReadinessCard=()=>'<details class="se-dash-report se-release-readiness" data-release-readiness><summary><span class="se-dash-menu-icon"><img alt="" src="/assets/icons/eye-purple.png"></span><span><b>გაშვების მზაობა</b><small>მარაგი, გატანა, დაბრუნება და შემოწმებები</small></span><i aria-hidden="true">⌄</i></summary><div class="se-dash-report-body" data-release-summary aria-live="polite"></div></details>';
 const releaseLoading=new WeakSet();
 document.addEventListener('toggle',async event=>{
  const card=event.target;
  if(!card.matches?.('[data-release-readiness]')||!card.open||!founderInboxActive()||releaseLoading.has(card))return;
  const slot=card.querySelector('[data-release-summary]'),actor=api.state.localUserId;
  const current=()=>card.isConnected&&founderInboxActive()&&actor===api.state.localUserId;
  releaseLoading.add(card);
  slot.textContent='მზაობა მოწმდება…';
  try{
   const res=await fetch('/api/v1/admin/release-readiness?'+new URLSearchParams({userId:actor}),{credentials:'same-origin',cache:'no-store'});
   if(!res.ok)throw Error('release_readiness_unavailable');
   const data=await res.json();
   if(!current())return;
   const count=Number(data.catalog?.availableListings);
   if(!Number.isSafeInteger(count)||count<0)throw Error('release_readiness_unavailable');
   const row=(title,copy,link)=>'<li><div><strong>'+s(title)+'</strong><span>'+s(copy)+'</span></div>'+link+'</li>';
   const action=(path,label)=>'<a href="#/'+path+'">'+s(label)+'</a>';
   const date=new Date(data.checkedAt);
   slot.innerHTML='<ul class="se-release-checks">'+
    row('მარაგი',metricLabels.format(count)+' ხელმისაწვდომი განცხადება აქტიურ კატეგორიებში',action('admin-inventory','მარაგი'))+
    row('ნივთის გატანა',data.checkout?.hasPickupAgreementSchema?'შეთანხმების მოდული დაყენებულია. შეკვეთაზე უნდა შემოწმდეს.':'შეკვეთაზე გატანის შეთანხმება ამ ბაზაზე ჯერ არ არის ჩართული.',action('demo-admin-orders','შეკვეთები'))+
    row('დაბრუნება',data.checkout?.hasReturnEvidenceSchema?'დაბრუნების ახალი მოდული დაყენებულია. შეკვეთაზე უნდა შემოწმდეს.':'დაბრუნების განახლებული მოდული ამ ბაზაზე ჯერ არ არის ჩართული.',action('demo-admin-orders','შეკვეთები'))+
    row('სარეზერვო ასლი','მოქმედი ბაზის სრული ასლი არ არის დადასტურებული.','')+
    row('მყიდველი · მაღაზია · დამაარსებელი','ამ ვერსიაზე სამივე როლის სრული პროცესი ცალკე უნდა დადასტურდეს.','')+
    '</ul><footer>პანელი მხოლოდ ამოწმებს მდგომარეობას. გადახდას ვერ ჩართავს.'+
    (Number.isFinite(date.getTime())?' <time datetime="'+s(date.toISOString())+'">'+s(date.toLocaleString('ka-GE'))+'</time>':'')+'</footer>';
  }catch{if(current())slot.textContent='მზაობა ვერ შემოწმდა. დახურე და ხელახლა გახსენი.';}
  finally{releaseLoading.delete(card);}
 },true);
 let reportsOpen=false;
 const dashboardReports=()=>'<details class="se-dash-report" data-dash-report'+(reportsOpen?' open':'')+'><summary><span class="se-dash-menu-icon"><img alt="" src="/assets/icons/eye-purple.png"></span><span><b>ანალიტიკა და მიწოდება</b><small>გაყიდვები, ძიებები და მიწოდების პირობები</small></span><i aria-hidden="true">⌄</i></summary><div class="se-dash-report-body"><section data-founder-growth="funnel"></section><div data-admin-search-report></div>'+(window.ShopEasyCityDelivery?.manage(true)||'')+'</div></details>';
 document.addEventListener('toggle',event=>{if(event.target.matches?.('[data-dash-report]'))reportsOpen=event.target.open;},true);
 async function request(body){
  const id=api.state.localUserId;
  const r=await fetch('/api/v1/admin'+(body?'':'?userId='+encodeURIComponent(id)),{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:body?JSON.stringify({...body,userId:id}):undefined});
  const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');
  if(id!==api.state.localUserId)throw Error('account_changed');return d;
 }
 async function refresh(){
  if(!allowed()||busy)return;busy=true;const id=api.state.localUserId;
  try{const d=await request();if(id===api.state.localUserId){data=d;owner=id;error='';inboxFromSellers(d.sellers);}}
  catch(e){data=null;error=e.message;}
  finally{busy=false;api.render();}
 }
 window.addEventListener('shopeasy:category-published',()=>{
  if(!founderInboxActive())return;
  void refresh();
  Promise.resolve().then(()=>api.reloadLocalCatalog?.()).catch(()=>{});
 });
 function filter(items,fn){const q=search.toLocaleLowerCase();return items.filter(x=>fn(x).toLocaleLowerCase().includes(q)).slice(0,200);}
 const adminMediaSrc=m=>m.sellerStoreId&&typeof m.hash==='string'&&/^[a-f0-9]{64}$/.test(m.hash)?'/api/v1/admin/seller-media?hash='+m.hash:'/assets/img/'+m.path;
 const jsonField=(name,label,value)=>'<label class="phase-label">'+s(label)+'<textarea class="phase-input" style="width:100%;min-height:110px;font-family:monospace" name="'+name+'">'+s(JSON.stringify(value,null,2))+'</textarea></label>';
 function stagedProductPath(id){
  if(!publicMode()||!api.state.publicFounder)return null;
  const rows=data.categories||[],path=subTrail(rows,id);
  if(path.length<2||path[0].enabled||parentOf(path[0])||!path.slice(1).every(x=>x.enabled)||rows.some(x=>parentOf(x)===id))return null;
  return path;
 }
 function productCategoryChoices(){
  const rows=data.categories||[];
  if(!publicMode())return rows.filter(c=>c.enabled).map(c=>[c.id,c.title+' · '+c.id]);
  return [...categoryParents(rows),...rows.flatMap(c=>{const p=stagedProductPath(c.id);return p?[[c.id,p.map(x=>x.title).join(' → ')+' (დამალულია)']]:[];})];
 }
 function form(entity,record={}){
  const existing=record.id!=null;let fields='';
  if(entity==='product'){
   const currency=record.currency||api.state.catalogCurrency||'GBP';
   const sellers=(data.sellers||[]).filter(shop=>shop.status==='approved'||shop.id===record.sellerId);
   const specs=Object.entries(record.specifications||{}).map(([key,value])=>key+': '+value).join('\n');
   const sellerField=api.state.publicFounder?select('sellerId','პასუხისმგებელი მაღაზია',[['','მაღაზიის გარეშე'],...sellers.map(shop=>[shop.id,shop.name+(shop.status==='approved'?'':' (არ არის აქტიური)')])],record.sellerId||'')+
    '<p>'+(stripeOrdersOnly()?'ონლაინ შესაკვეთად პროდუქტს დამტკიცებული მაღაზია და ხელმისაწვდომი მარაგი სჭირდება.':'ყიდვის ჩატი ხელმისაწვდომია შესაბამისი დამტკიცებული მაღაზიის პროდუქტებისთვის.')+'</p>':'';

   fields='<h2 class="se-admin-form-title">'+(existing?'პროდუქტის რედაქტირება':'ახალი პროდუქტი')+'</h2>'+input('title','დასახელება',record.title||'','text','required')+input('sku','SKU',record.sku||'','text',publicMode()&&record.sellerId?'required readonly':'required')+input('price','ფასი '+currency,record.price??0,'number','min="0" step="0.01" required')+input('stock','სრული მარაგი',record.stock??0,'number','min="0" step="1" required')+input('weightGrams','წონა (გრამი, სურვილისამებრ)',record.weightGrams??'','number','min="1" max="10000000" step="1"')+select('categoryId','კატეგორია',productCategoryChoices(),record.categoryId)+(publicMode()&&api.state.publicFounder?'<small>„დამალულია“ მონიშნულ კატეგორიაში მომზადებული პროდუქტი გამოჩნდება კატეგორიის გამოქვეყნების შემდეგ.</small>':'')+(publicMode()?'<div data-admin-brand-picker><b>ბრენდი</b>'+adminBrandPicturePicker(adminProductBrandOptions(record.categoryId??data.categories.find(c=>c.enabled)?.id,record),record.brandId??'none')+'</div>':select('brandId','ბრენდი',data.brands.filter(b=>b.enabled).map(b=>[b.id,b.name]),record.brandId))+select('status','სტატუსი',[['draft','მონახაზი'],['active','აქტიური'],['archived','არქივი']],record.status||'draft')+sellerField+input('description','აღწერა',record.description||'')+'<details class="se-admin-form-details"><summary>ფოტოები და დამატებითი მონაცემები</summary><div>'+input('id','ID',record.id||'','text',existing?'readonly':'placeholder="ავტომატური ID"')+input('oldPrice','ძველი ფასი '+currency,record.oldPrice??record.price??'','number','min="0" step="0.01"')+'<label class="phase-label">მახასიათებლები<textarea class="phase-input" rows="4" name="specText" maxlength="9500" placeholder="მასალა: ბამბა">'+s(specs)+'</textarea><small>თითო ხაზზე სახელი: მნიშვნელობა. მაქსიმუმ 30.</small></label>'+jsonField('images','ფოტოგალერეა — PNG მისამართები, რიგითობით',record.images?.length?record.images:[record.image||'brand-bags.png'])+'<label class="phase-label">მედიათეკიდან დამატება<select class="phase-input" name="galleryPick"><option value="">აირჩიე PNG</option>'+data.media.filter(m=>!m.archived&&(!m.sellerStoreId||m.sellerStoreId===record.sellerId)).map(m=>'<option value="'+s(m.path)+'">'+s(m.filename)+'</option>').join('')+'</select></label>'+btn('გალერეაში დამატება','local-admin-gallery-add')+'</div></details><details class="se-admin-form-details"><summary>ვარიანტები: ზომა, ფერი და სხვა</summary><div>'+jsonField('optionGroups','ვარიანტების ჯგუფები (ID, label, values)',record.optionGroups||[])+jsonField('variants','კომბინაციები (options, price, oldPrice, stock, images)',record.variants||[])+btn('კომბინაციების გენერირება','local-admin-generate')+'<div style="padding:8px;border:1px solid #c8b0de;border-radius:12px"><b>ჯგუფების სწრაფი რედაქტორი</b>'+input('groupKey','ID (color, size, memory)')+input('groupLabel','დასახელება')+input('groupValues','მნიშვნელობები — მძიმით გამოყოფილი')+btn('ჯგუფის დამატება / განახლება','local-admin-group-save')+btn('ჯგუფის წაშლა ID-ით','local-admin-group-remove')+'</div><div style="padding:8px;border:1px solid #c8b0de;border-radius:12px"><b>კომბინაციის რედაქტორი</b><label>კომბინაცია<select class="phase-input" name="variantPick"></select></label>'+input('variantPrice','ფასი '+currency,0,'number','step="0.01" min="0"')+input('variantOld','ძველი ფასი '+currency,0,'number','step="0.01" min="0"')+input('variantStock','მარაგი',0,'number','step="1" min="0"')+input('variantImages','PNG მისამართები — მძიმით გამოყოფილი')+btn('ჩატვირთვა','local-admin-variant-load')+btn('კომბინაციის შენახვა','local-admin-variant-save')+btn('კომბინაციის წაშლა','local-admin-variant-remove')+'</div>'+'<p>გენერირებული ვარიანტები მიიღებს 0 მარაგს; მიუთითე რეალური რაოდენობა. დაუკონფიგურირებელი კომბინაციები საერთო მარაგს იყენებს.</p>'+'</div></details>';
  }else if(entity==='category'){
   fields=(!existing?'<h2 class="se-admin-form-title">'+(record.childOnly?'ქვეკატეგორიის დამატება':'კატეგორიის დამატება')+'</h2>':'')+input('id','ID',record.id||'','text',existing?'readonly required':publicMode()?'placeholder="ავტომატური ID"':'required')+
    input('title','დასახელება',record.title||'','text','required')+
    (existing||!record.childOnly?'':'<fieldset data-taxonomy-parent style="display:grid;gap:8px;min-width:0;margin:0;padding:10px;border:1px solid #e6d6ef;border-radius:12px"><legend>მშობელი კატეგორია</legend>'+taxonomyLevels(record.parentId,record.childOnly)+'</fieldset>')+
    categoryPhoto(record)+
    select('enabled','სტატუსი',publicMode()&&existing&&record.enabled===false&&!parentOf(record)?[['false','გამორთული · ჩართე მზაობის პანელიდან']]:[['true','აქტიური'],['false','გამორთული']],String(record.enabled??true));
  }else {
   fields='<h2 class="se-admin-form-title">'+(existing?'ბრენდის რედაქტირება':'ბრენდის დამატება')+'</h2>'+
    (existing?'<p class="se-brand-id"><b>ბრენდის ID:</b> <span>'+s(record.id)+'</span></p>':'<p class="se-brand-id">ID ავტომატურად შეიქმნება შენახვისას.</p>')+
    (existing?'<input type="hidden" name="id" value="'+s(record.id)+'">':'')+
    input('name','ბრენდის სახელი',record.name||'','text','required maxlength="100" placeholder="მაგ. Versace"')+
    brandPhotoField(record)+
    (publicMode()?brandCategoryPicker(record):'')+
    select('enabled','სტატუსი',[['true','აქტიური'],['false','გამორთული']],String(record.enabled??true));
  }
  return '<form id="localAdminForm" data-entity="'+entity+'" class="p4-white-list" style="padding:12px;display:grid;gap:10px">'+fields+'<button class="btn btn-purple btn-full" type="submit">შენახვა</button>'+btn('გაუქმება','local-admin-close')+'</form>';
 }
 function view(page){
  if(window.ShopEasyAccountLoading)return shell('იტვირთება','<p>ანგარიში მოწმდება…</p>');
  if(!allowed()||!permitted(page))return '<main class="screen p4-screen"><div class="p4-heading"><h1>წვდომა შეზღუდულია</h1><p>საჭიროა შესაბამისი ადმინისტრატორის უფლებები.</p></div>'+btn('პროფილი','route:profile')+'</main>';
  if(['admin-dashboard','admin-menu'].includes(page)&&api.state.publicFounder===true&&api.state.localRole==='admin'){
   const commandCenter=window.ShopEasyAdminCommandCenter?.render(page,api);
   if(commandCenter)return commandCenter;
  }
  if(page==='admin-catalog-ops')return shell('კატალოგის კონტროლი',founderInboxActive()?'<div class="se-founder-catalog-ops" data-founder-catalog-ops></div>':'<p role="alert">წვდომა აქვს მხოლოდ დამაარსებელს.</p>');
  if(page==='admin-requests')return founderInboxActive()?unifiedApplicationView():shell('განაცხადების ერთიანი რიგი','<p role="alert">წვდომა აქვს მხოლოდ დამაარსებელს.</p>');
  if(page==='admin-sellers'&&founderInboxActive())return applicationView();
  if(owner!==api.state.localUserId||!data){
   if(!busy&&!error)queueMicrotask(refresh);
   return shell('მართვის პანელი','<p>'+s(error?friendly(error):'მონაცემები იტვირთება…')+'</p>'+btn('განახლება','local-admin-refresh'));
  }
  if(page==='admin-dashboard'||page==='admin-menu'){
   if(publicMode()){
    if(page==='admin-menu')return shell('მართვის მენიუ','');
    return shell('მართვის პანელი',dashboard(),founderInboxActive()?dashboardReports():'');
   }
   return shell('მართვის პანელი',shortcuts()+queues()+'<section class="se-admin-overview"><div class="se-admin-section-head"><h2>მიმოხილვა</h2>'+btn('განახლება','local-admin-refresh')+'</div><div class="se-admin-metrics">'+(data.products?metric('პროდუქტები',data.products.length,'package'):'')+(data.categories?metric('კატეგორიები',data.categories.length,'grid'):'')+(data.users?metric('მომხმარებლები',data.users.length,'user'):'')+(data.orders?metric('შეკვეთები',data.orders.length,'truck'):'')+'</div></section>');
  }
  if(page==='admin-products'||page==='admin-inventory'){
   const inventory=page==='admin-inventory',low=queueFilter(page,'low');
   const products=data.products||[], rows=filter(low&&inventory?products.filter(productLow):products,p=>p.title+' '+p.id+' '+p.sku+' '+p.brand);
   const stockLabel=p=>(inventory&&available(p)!==null?' · ხელმისაწვდომი '+available(p):'');
   return shell(inventory?'მარაგები':'პროდუქტები',(inventory?queueTabs(page,'low','დაბალი მარაგი'):'')+btn('ახალი პროდუქტი','local-admin-edit:product')+searchBox()+((edit?.entity==='product')?form('product',edit.record):'')+section((inventory&&low?'დაბალი მარაგი':'პროდუქტები')+' · '+rows.length,rows.map(p=>row(p.title,p.sku+' · '+pound(p.price,p.currency)+' · სრული '+p.stock+' · დაჯავშნილი '+p.reserved+stockLabel(p)+' · '+p.status,btn('რედაქტირება','local-admin-edit:product:'+p.id)+(p.status==='archived'?'':btn('არქივი','local-admin-archive:'+p.id)))).join('')||'<p class="se-panel-warning" role="status">პროდუქტები ვერ მოიძებნა.</p>'));
  }
  if(page===subPage)return subAdminView();
  if(page==='admin-categories'||page==='admin-taxonomy'||page==='admin-brands'){
   const entity=page==='admin-brands'?'brand':'category',rows=filter(entity==='brand'?data.brands:data.categories.filter(x=>!parentOf(x)),x=>(x.name||x.title)+' '+x.id);
   const permittedWrite=canEditTaxonomy();
   const prefill=new URLSearchParams(location.hash.split('?')[1]||'');
   if(permittedWrite&&prefill.get('new')==='1'&&pendingTaxonomyPrefill!==location.hash){
    pendingTaxonomyPrefill=location.hash;
    const title=(prefill.get('title')||'').trim().slice(0,100),parent=prefill.get('parent')||'';
    const childOnly=prefill.get('mode')==='subcategory'||Boolean(parent);
    const leaf=prefill.get('leaf'),leafOk=leaf&&categoryParents(data.categories).some(([id])=>id===leaf)&&!data.categories.some(row=>(row.parent_id??row.parentId)===leaf);
    if(entity==='brand'&&leaf&&!leafOk)return shell('ბრენდები','<p role="alert">არჩეული კატეგორია აღარ არის აქტიური.</p>'+btn('კატეგორიებში დაბრუნება','route:admin-categories?new=1&mode=subcategory'));
    if(entity==='category'&&childOnly){queueMicrotask(()=>api.go(subPage+'?'+prefill));return shell('ქვეკატეგორიები','<p role="status">იხსნება ქვეკატეგორიების მართვა…</p>');}
    const root=leafOk?subTrail(data.categories,leaf)[0]?.id:null;
    const record=entity==='brand'?{name:title,...(root?{categoryId:root}:{})}:{title,fromRequest:prefill.has('title')};
    edit={entity,record};
   }
   return shell(entity==='brand'?'ბრენდები':'ძირითადი კატეგორიები',(entity==='category'?btn('ქვეკატეგორიების მართვა','route:'+subPage)+(founderInboxActive()?'<div data-founder-category-readiness></div>':''):'')+(permittedWrite?btn('დამატება','local-admin-edit:'+entity):'<p>ამ სიას მხოლოდ დამაარსებელი ცვლის.</p>')+searchBox()+(permittedWrite&&edit?.entity===entity?form(entity,edit.record):'')+section('ჩანაწერები · '+rows.length,rows.map(x=>{
    const needsReadiness=entity==='category'&&publicMode()&&!x.enabled;
    const showEnable=needsReadiness&&founderInboxActive();
    const enable=showEnable?'<button type="button" class="btn btn-white se-category-enable" data-readiness-entry="'+s(x.id)+'" aria-label="'+s('ჩართვა: '+x.title)+'" aria-expanded="false">ჩართვა</button>':'';
    const actions=permittedWrite?btn('რედაქტირება','local-admin-edit:'+entity+':'+x.id)+(needsReadiness?enable:btn(x.enabled?'გამორთვა':'გააქტიურება','local-admin-toggle:'+entity+':'+x.id)):'';
    const meta=String(x.id)+' · '+(x.enabled?'აქტიური':'გამორთული')+(entity==='brand'&&publicMode()?' · კატეგორიები: '+(x.categoryIds?.length||0):'');
    if(entity==='brand')return '<div class="se-admin-brand-list-row">'+brandThumb(x.image)+row(x.name,meta,actions)+'</div>';
    const categoryRow=row(x.title,meta,actions);
    return showEnable?'<div data-readiness-row>'+categoryRow+'<div class="se-readiness-inline" data-readiness-inline hidden></div></div>':categoryRow;
   }).join('')));
  }
  if(page==='admin-media')return shell('PNG მედიათეკა','<form id="localMediaForm" class="p4-white-list" style="padding:12px;display:grid;gap:8px"><label>PNG ფაილი ('+(window.ShopEasyCloudBackend?'2.9 მბ':'8 MiB')+' / 2048×2048)<input name="file" type="file" accept="image/png" required></label><button class="btn btn-purple btn-full" type="submit">ატვირთვა</button></form>'+section('ატვირთული ფოტოები',filter(data.media||[],m=>m.filename+' '+m.hash).map(m=>'<div class="p4-setting-row"><img src="'+s(adminMediaSrc(m))+'" alt="" style="width:56px;height:56px;object-fit:contain"><div style="min-width:0;overflow-wrap:anywhere"><b>'+s(m.filename)+'</b><small>'+m.width+' × '+m.height+' · '+Math.ceil(m.bytes/1024)+' KB</small><small>'+(m.sellerStoreId?'მაღაზიის ფოტო · ':'საერთო მედია · ')+s(m.path)+'</small></div>'+btn('კოპირება','local-admin-media-copy:'+m.hash)+btn(m.archived?'აღდგენა':'არქივი','local-admin-media-archive:'+m.hash+':'+(!m.archived))+'</div>').join('')));
  if(page==='admin-import-export')return shell('JSON იმპორტი / ექსპორტი','<p>მხოლოდ პროდუქტები: კატეგორიებისა და ბრენდების ID-ები და ფოტოები უნდა არსებობდეს. იმპორტი ერთ ტრანზაქციაში, მაქსიმუმ 100 პროდუქტი. ექსპორტი ყველა პროდუქტს მოიცავს.</p>'+btn('JSON ექსპორტი','local-admin-export')+'<form id="localImportForm" class="p4-white-list" style="padding:12px;display:grid;gap:8px"><label>JSON ფაილი<input name="file" type="file" accept=".json,application/json" required></label><button class="btn btn-purple btn-full" type="submit">იმპორტი</button></form>');
  if(page==='admin-sellers'){
   const stores=data.sellers||[], pending=queueFilter(page,'pending'), filtered=pending?stores.filter(storeNeedsReview):stores;
   return shell('გამყიდველების მართვა',queueTabs(page,'pending','განსახილველი')+section(pending?'განსახილველი განაცხადები':'მაღაზიები',filtered.map(x=>row(x.name,x.email+' · '+(({pending:'განსახილველი',approved:'დამტკიცებული',rejected:'უარყოფილი',suspended:'შეჩერებული'})[x.status]||x.status)+' · '+x.commission_bps/100+'%'+(x.description?' · '+x.description:''),({pending:['approved','rejected'],approved:['approved','suspended'],suspended:['approved']}[x.status]||[]).map(t=>btn(({approved:'დამტკიცება / საკომისიო',rejected:'უარყოფა',suspended:'შეჩერება'})[t],'local-admin-seller:'+x.id+':'+t)).join(''))).join('')||'<p class="se-panel-warning" role="status">განაცხადები არ არის.</p>'));
  }
  if(page==='admin-orders'){
   const focus=new URLSearchParams(location.hash.split('?')[1]||'').get('focus');
   const orders=(data.orders||[]).filter(o=>!focus||o.id===focus), attention=queueFilter(page,'attention');
   if(stripeOrdersOnly())return shell('ძველი შეკვეთების არქივი',
    '<p>აქ მხოლოდ წინა სისტემის ჩანაწერებია. ახალი შეკვეთები ცალკე პანელში იმართება.</p>'+
    (founderInboxActive()?btn('ონლაინ შეკვეთები','route:demo-admin-orders'):'')+
    (focus?btn('არქივის ყველა შეკვეთა','route:admin-orders'):'')+searchBox()+
    section('ძველი შეკვეთები',filter(orders,o=>o.id+' '+o.email+' '+o.status).map(o=>row(o.id,(o.email?o.email+' · ':'')+pound(Number(o.total_pence)/100,o.currency||'GBP')+' · '+(statusNames[o.status]||o.status))).join('')||
    '<p class="se-panel-warning" role="status">არქივში შეკვეთა ვერ მოიძებნა.</p>'));
   return shell('შეკვეთები',(focus?btn('ყველა შეკვეთა','route:admin-orders'):'')+queueTabs(page,'attention','მოსამზადებელი ან გასაგზავნი')+searchBox()+section(attention?'მოსამზადებელი ან გასაგზავნი':'შეკვეთების ისტორია',filter(attention?orders.filter(orderNeedsAction):orders,o=>o.id+' '+o.email+' '+o.status).map(o=>row(o.id,(o.email?o.email+' · ':'')+pound(Number(o.total_pence)/100,o.currency||'GBP')+' · '+statusNames[o.status],({processing:['prepared','cancelled'],prepared:['shipped','cancelled'],shipped:['delivered']}[o.status]||[]).filter(t=>t!=='cancelled'||!publicMode()||api.state.localRole==='admin').map(t=>btn(statusNames[t],'local-admin-order:'+o.id+':'+t)).join(''))).join('')||'<p class="se-panel-warning" role="status">შეკვეთები ვერ მოიძებნა.</p>'));
  }
  if(page==='admin-customers'||page==='admin-customer')return shell('მომხმარებლები',searchBox()+section('ანგარიშები',filter(data.users||[],u=>u.email+' '+u.display_name).map(u=>row(u.display_name,u.email+' · '+u.role+' · '+(u.blocked?'დაბლოკილია':'აქტიური'),u.role==='customer'?btn(u.blocked?'განბლოკვა':'დაბლოკვა','local-admin-block:'+u.id+':'+(!u.blocked)):'' )).join('')));
  if(page==='admin-roles')return shell('როლები',section('უფლებები',row('admin','ყველა მიმდინარე ადმინისტრაციული მოდული')+row('catalog_manager','პროდუქტები, ფასები, მარაგები, კატეგორიები და ბრენდები')+row('order_manager','შეკვეთების სტატუსების მართვა')+row('customer','მხოლოდ საკუთარი ანგარიში'))+(api.state.publicFounder?section('მიანიჭე მართვის უფლება',searchBox()+(data.users||[]).filter(x=>x.role!=='admin').map(x=>row(x.display_name,x.email+' · '+x.role,btn('მომხმარებელი','local-admin-role:'+x.id+':customer')+btn('კატალოგი','local-admin-role:'+x.id+':catalog_manager')+btn('შეკვეთები','local-admin-role:'+x.id+':order_manager'))).join('')):'<p>როლები იცვლება მხოლოდ Termux-ის CLI ბრძანებით.</p>'));
  if(page==='admin-audit')return shell('აუდიტი',(founderInboxActive()?'<section data-founder-growth="journal"></section><div data-founder-history></div>':'')+section('ბოლო 100 მოქმედება',(data.audit||[]).map(a=>row(a.action,a.target+' · '+new Date(a.created_at).toLocaleString('ka-GE'))).join('')));
  return shell('მოდული ჯერ არ არის დაკავშირებული','<p>არსებული დიზაინის ფაილები შენარჩუნებულია. რეალურ მონაცემებთან ინტეგრაცია შემდეგ ეტაპზე განხორციელდება.</p>');
 }
 function searchBox(){return '<form id="localAdminSearch" style="display:flex;gap:6px;margin:10px 0"><input class="phase-input" name="q" placeholder="ძიება" value="'+s(search)+'"><button class="btn btn-white" type="submit">ძებნა</button></form><p>ერთ ძიებაზე მაქსიმუმ 200 შედეგი.</p>';}
 const pages=new Set([...Object.keys(api.views).filter(k=>k.startsWith('admin-')),...menu.map(x=>x[0]),'admin-taxonomy']);
 pages.delete('admin-promotions');pages.delete('admin-banners');pages.delete('admin-helpdesk');pages.delete('admin-seller-offers');pages.delete('admin-taxonomy-requests');
 for(const page of pages){const original=api.views[page];api.views[page]=()=>window.ShopEasyLocalBackend?view(page):(original?original():view(page));}
 async function change(body){
  if(busy)return;busy=true;const actor=api.state.localUserId;let redraw=false;
  try{
   const next=await request(body);if(actor!==api.state.localUserId)return;
   data=next;inboxFromSellers(data.sellers);owner=actor;edit=null;taxTool=null;error='';redraw=true;
   if(['product','category','brand','import','seller'].includes(body.entity)){
    try{await api.reloadLocalCatalog?.();}catch{}
   }
   if(actor===api.state.localUserId)api.toast('ცვლილება შენახულია');
  }catch(e){
   if(actor!==api.state.localUserId)return;
   api.toast(photoFeedback[e.message]||friendly(e.message));
   if(['forbidden','account_changed','unauthorized','founder_required'].includes(e.message)){data=null;owner=null;edit=null;error=e.message;redraw=true;}
  }finally{busy=false;if(redraw&&actor===api.state.localUserId)api.render();}
 }
 function syncVariants(f){if(!f?.elements.variantPick)return;try{const vs=JSON.parse(f.elements.variants.value);f.elements.variantPick.innerHTML=vs.map((v,i)=>'<option value="'+i+'">'+s(Object.values(v.options||{}).join(' / '))+'</option>').join('');}catch{f.elements.variantPick.innerHTML='';}}
 document.addEventListener('input',e=>{if(e.target.id==='se-store-rejection'&&appReview?.status==='rejected'){appReview.rejectionReason=e.target.value;e.target.setCustomValidity('');}if(e.target.matches('[data-brand-category-search]'))syncBrandCategoryPicker(e.target.closest('.se-brand-assignments'));});
 document.addEventListener('change',e=>{if(e.target.name==='brandPhoto')void prepareBrandPhoto(e.target);if(e.target.name==='removePhoto'&&e.target.form?.elements.brandPhoto){if(e.target.checked)e.target.form.elements.brandPhoto.value='';void prepareBrandPhoto(e.target.form.elements.brandPhoto);}if(e.target.name==='categoryIds')syncBrandCategoryPicker(e.target.closest('.se-brand-assignments'));if(e.target.name==='categoryId')syncAdminProductBrands(e.target.form);if(e.target.name==='variants')syncVariants(e.target.form);if(e.target.name==='categoryPhoto')prepareCategoryPhoto(e.target);if(e.target.matches('[data-taxonomy-level]'))updateTaxonomyLevel(e.target);});
 document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const details=e.target.closest?.('.se-admin-brand-choice[open]');if(details){e.preventDefault();details.open=false;details.querySelector('summary')?.focus();}},true);
 document.addEventListener('click',e=>{
  if(!window.ShopEasyLocalBackend)return;
  const choice=e.target.closest?.('[data-admin-brand-choice]');
  if(choice){e.preventDefault();e.stopImmediatePropagation();syncAdminProductBrands(choice.closest('form'),choice.dataset.adminBrandChoice,true);return;}
  const act=e.target.closest('[data-act]')?.dataset.act||'';
  if(!act.startsWith('local-admin-'))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!allowed())return;
  const [action,a,b]=act.split(':');
  if(action.startsWith('local-admin-app-')){
   if(!founderInboxActive()||appRequest)return;
   if(action==='local-admin-app-refresh'){appError='';void fetchApplications();api.render();}
   if(action==='local-admin-app-page'){appOffset=Math.max(0,appOffset+(a==='next'?50:-50));applications=null;appReview=null;appError='';void fetchApplications();api.render();}
   if(action==='local-admin-app-cancel'){appReview=null;appError='';api.render();}
   if(action==='local-admin-app-review'){appReview={id:a,status:b};appError='';appNotice='';api.render();queueMicrotask(()=>document.querySelector('#se-store-review-form input,#se-store-review-form textarea,#se-store-review-form button')?.focus());}
   return;
  }
  if(busy)return;
  if(action.startsWith('local-admin-group-')||action.startsWith('local-admin-variant-')){
   try{const f=document.querySelector('#localAdminForm'),el=f.elements,gs=JSON.parse(el.optionGroups.value),vs=JSON.parse(el.variants.value);
    if(action==='local-admin-group-save'){const key=el.groupKey.value.trim(),label=el.groupLabel.value.trim(),values=el.groupValues.value.split(',').map(x=>x.trim()).filter(Boolean);if(!key||!label||!values.length)throw Error();const i=gs.findIndex(g=>g.id===key),g={id:key,label,values};if(i<0)gs.push(g);else gs[i]=g;el.optionGroups.value=JSON.stringify(gs,null,2);api.toast('ჯგუფი განახლდა — შეამოწმე კომბინაციები');}
    else if(action==='local-admin-group-remove'){el.optionGroups.value=JSON.stringify(gs.filter(g=>g.id!==el.groupKey.value.trim()),null,2);api.toast('ჯგუფი წაიშალა — შეამოწმე კომბინაციები');}
    else {
     const i=Number(el.variantPick.value),v=vs[i];if(!v)throw Error();
     if(action==='local-admin-variant-load'){el.variantPrice.value=v.price;el.variantOld.value=v.oldPrice??v.price;el.variantStock.value=v.stock;el.variantImages.value=(v.images||[]).join(', ');}
     if(action==='local-admin-variant-save'){vs[i]={...v,price:Number(el.variantPrice.value),oldPrice:Number(el.variantOld.value),stock:Number(el.variantStock.value),images:el.variantImages.value.split(',').map(x=>x.trim()).filter(Boolean)};el.variants.value=JSON.stringify(vs,null,2);}
     if(action==='local-admin-variant-remove'){vs.splice(i,1);el.variants.value=JSON.stringify(vs,null,2);syncVariants(f);}
    }
   }catch{api.toast('შეამოწმე ვარიანტების მონაცემები');}return;
  }
  if(action==='local-admin-gallery-add'){try{const f=document.querySelector('#localAdminForm'),a=JSON.parse(f.elements.images.value),v=f.elements.galleryPick.value;if(v&&!a.includes(v))a.push(v);f.elements.images.value=JSON.stringify(a,null,2);}catch{api.toast('გალერეის JSON არასწორია');}return;}
  if(action==='local-admin-generate'){try{const f=document.querySelector('#localAdminForm'),gs=JSON.parse(f.elements.optionGroups.value),old=JSON.parse(f.elements.variants.value);let combos=[{}];for(const g of gs){if(!Array.isArray(g.values)||!g.values.length||combos.length*g.values.length>500)throw Error('limit');combos=combos.flatMap(o=>g.values.map(v=>({...o,[g.id]:v})));}f.elements.variants.value=JSON.stringify(gs.length?combos.map(o=>old.find(v=>Object.keys(v.options||{}).length===gs.length&&gs.every(g=>v.options[g.id]===o[g.id]))||{options:o,price:Number(f.elements.price.value),stock:0}):[],null,2);syncVariants(f);}catch{api.toast('შეამოწმე ჯგუფები; მაქსიმუმ 500 კომბინაცია');}return;}
  if(action==='local-admin-media-copy'){navigator.clipboard.writeText('media/'+a+'.png').then(()=>api.toast('მისამართი დაკოპირდა')).catch(()=>api.toast('კოპირება ვერ მოხერხდა'));return;}
  if(action==='local-admin-media-archive'){if(!confirm(b==='true'?'ფოტო გადავიტანოთ არქივში?':'აღვადგინოთ ფოტო?'))return;change({entity:'media',action:'archive',data:{hash:a,archived:b==='true'}});return;}
  if(action==='local-admin-export'){const blob=new Blob([JSON.stringify({format:'eshop-local-products-v1',products:data.products},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='eshop-products.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;}
  if(action==='local-admin-refresh'){error='';refresh();}
  if(action==='local-admin-new-product'){
   if(!permitted('admin-products'))return;
   if(api.state.page==='admin-products'){edit={entity:'product',record:{}};api.render();}
   else{openNewProduct=true;api.go('admin-products');}
   return;
  }
  if(action==='local-admin-tax-scroll'){const rail=e.target.closest('.se-tax-admin-level')?.querySelector('.se-tax-admin-rail');rail?.scrollBy({left:(a==='prev'?-1:1)*Math.max(100,rail.clientWidth*.7),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return;}
  if(action.startsWith('local-admin-tax-')){
   if(!canEditTaxonomy()||api.state.page!==subPage)return;
   if(action==='local-admin-tax-new'){edit={entity:'category',record:{childOnly:true,parentId:a}};taxTool=null;api.render();return;}
   if(action==='local-admin-tax-tool'){taxTool={kind:a,id:b};edit=null;api.render();return;}
   if(action==='local-admin-tax-delete'){
    const node=(data.categories||[]).find(x=>x.id===a&&parentOf(x));if(!node)return;
    if(confirm('წაიშალოს ქვეკატეგორია „'+node.title+'“? დაკავშირებული ჩანაწერების არსებობისას წაშლა არ შესრულდება.'))void change({entity:'category',action:'delete',data:{id:a}});
    return;
   }
   if(action==='local-admin-tax-unlink'){
    const query=new URLSearchParams(location.hash.split('?')[1]||''),node=query.get('node')||query.get('parent'),brand=(data.brands||[]).find(x=>String(x.id)===a&&x.categoryIds?.includes(node));
    if(brand&&confirm('მოიხსნას ბრენდის „'+brand.name+'“ მიბმა? თვითონ ბრენდი არ წაიშლება.'))void change({entity:'brand',action:'unlink',data:{id:a,categoryId:node}});
    return;
   }
  }
  if(action==='local-admin-close'){edit=null;api.render();}
  if(action==='local-admin-edit'){if(['category','brand'].includes(a)&&!canEditTaxonomy())return;const list={product:data?.products,category:data?.categories,brand:data?.brands}[a];edit={entity:a,record:list?.find(x=>String(x.id)===b)||{}};api.render();syncVariants(document.querySelector('#localAdminForm'));}
  if(action==='local-admin-toggle'){
   if(!canEditTaxonomy())return;
   const entity=a,item=(a==='category'?data?.categories:a==='brand'?data?.brands:[])?.find(x=>String(x.id)===b);
   if(!item||!confirm(item.enabled?'გავაქროთ საჯარო კატალოგიდან? ჩანაწერი დარჩება და შეგიძლია ისევ გაააქტიურო.':'გავაააქტიუროთ ჩანაწერი?'))return;
   const update=entity==='category'?{id:item.id,title:item.title,image:item.image||'',enabled:!item.enabled}:{id:String(item.id),name:item.name,enabled:!item.enabled};
   change({entity,action:'save',data:update});return;
  }
  if(action==='local-admin-archive'&&confirm('პროდუქტი გადავიტანოთ არქივში?'))change({entity:'product',action:'archive',data:{id:a}});
  if(action==='local-admin-role'&&api.state.publicFounder&&confirm('შევცვალოთ ამ მომხმარებლის მართვის უფლება?'))change({entity:'user',action:'assign-role',data:{id:a,role:b}});
  if(action==='local-admin-block'&&confirm('დავადასტუროთ ანგარიშის სტატუსის ცვლილება?'))change({entity:'user',action:'block',data:{id:a,blocked:b==='true'}});
  if(action==='local-admin-seller'){
   const store=data?.sellers?.find(x=>x.id===a);if(!store||!['approved','rejected','suspended'].includes(b))return;
   let commissionBps=store.commission_bps;
   if(b==='approved'){
    const raw=prompt('საკომისიო (%)',String(commissionBps/100));if(raw===null)return;const amount=Number(raw);
    if(!raw.trim()||!Number.isFinite(amount)||amount<0||amount>100){api.toast('არასწორი საკომისიო');return;}
    commissionBps=Math.round(amount*100);
   }else if(!confirm(b==='rejected'?'უარყოფ ამ განაცხადს?':'შეაჩერებ ამ მაღაზიას?'))return;
   change({entity:'seller',action:'review',data:{id:a,status:b,commissionBps}});return;
  }
  if(action==='local-admin-order'&&!stripeOrdersOnly()&&confirm('დავადასტუროთ შეკვეთის სტატუსის ცვლილება?'))change({entity:'order',action:'status',data:{id:a,status:b}});
 },true);
 document.addEventListener('submit',async e=>{
  if(e.target.id==='se-store-review-form'){
   e.preventDefault();e.stopImmediatePropagation();
   if(!founderInboxActive()||appRequest||!appReview||!e.target.reportValidity())return;
   const {id,status}=appReview,item=applications?.applications.find(x=>x.id===id);if(!item)return;
   const form=new FormData(e.target),value=status==='approved'?Number(form.get('commission')):null;
   const rejectionReason=status==='rejected'?String(form.get('rejectionReason')||'').trim().normalize('NFC'):'';
   if(status==='rejected'&&!rejectionReason){e.target.elements.rejectionReason.setCustomValidity('მიუთითე უარის მიზეზი.');e.target.reportValidity();return;}
   if(value!==null&&(!Number.isFinite(value)||value<0||value>100))return;
   appReview.commission=value;appReview.rejectionReason=rejectionReason;const submit=e.submitter;if(submit)submit.disabled=true;
   void fetchApplications({id,status,...(value!==null?{commissionBps:Math.round(value*100)}:{}),...(rejectionReason?{rejectionReason}:{})});return;
  }
  if(e.target.matches?.('[data-tax-action]')){
   e.preventDefault();e.stopImmediatePropagation();
   if(!window.ShopEasyLocalBackend||!canEditTaxonomy()||busy||!e.target.reportValidity())return;
   const {taxAction,id,source}=e.target.dataset,target=new FormData(e.target).get('target');
   if(taxAction==='category-move'&&confirm('გადავიტანოთ ქვეკატეგორია და მისი ქვეჯგუფები?'))void change({entity:'category',action:'move',data:{id,parentId:target}});
   if(taxAction==='brand-move'&&confirm('გადავიტანოთ ბრენდის მიბმა ამ ქვეკატეგორიიდან?'))void change({entity:'brand',action:'move',data:{id,categoryId:source,targetCategoryId:target}});
   if(taxAction==='brand-link'){const brand=(data.brands||[]).find(x=>String(x.id)===target&&x.enabled);if(brand)void change({entity:'brand',action:'save',data:{id:target,name:brand.name,enabled:true,categoryId:source}});}
   return;
  }
  if(!window.ShopEasyLocalBackend||!['localAdminForm','localAdminSearch','localMediaForm','localImportForm'].includes(e.target.getAttribute('id')))return;
  e.preventDefault();e.stopImmediatePropagation();if(busy||!allowed())return;
  const d=Object.fromEntries(new FormData(e.target));
  if(['localMediaForm','localImportForm'].includes(e.target.getAttribute('id'))){
   const file=d.file;if(!(file instanceof File)||!file.size||file.size>uploadMax()){api.toast('ფაილი არასწორია ან ძალიან დიდია');return;}
   const uid=api.state.localUserId;busy=true;let body;
   try{if(e.target.getAttribute('id')==='localMediaForm'){const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);});body={entity:'media',action:'upload',data:{filename:file.name,base64}};}else{const j=JSON.parse(await file.text());if(!Array.isArray(j.products)||!j.products.length||j.products.length>100)throw Error('invalid_import');if(!confirm('შეინახოს '+j.products.length+' პროდუქტი?'))return;body={entity:'import',action:'save',data:{products:j.products}};}}
   catch{api.toast('ფაილის დამუშავება ვერ მოხერხდა');return;}finally{busy=false;}
   if(uid===api.state.localUserId)await change(body);return;
  }
  if(e.target.getAttribute('id')==='localAdminSearch'){search=d.q||'';api.render();return;}
  const entity=e.target.dataset.entity;
  if(entity==='product'){
   if(stagedProductPath(d.categoryId))d.stageHiddenRoot=true;
   if(publicMode()&&d.brandId==='none')d.brandId=null;
   if(Object.hasOwn(d,'sellerId')){
    const next=d.sellerId||null,old=edit?.record?.sellerId||null;
    if(next===old)delete d.sellerId;
    else if(!!edit?.record?.id&&!confirm('შევცვალოთ პროდუქტის პასუხისმგებელი მაღაზია?'))return;
    else d.sellerId=next;
   }
   if(Object.hasOwn(d,'weightGrams'))d.weightGrams=d.weightGrams===''?null:Number(d.weightGrams);
   if(Object.hasOwn(d,'specText')){
    const list=String(d.specText).split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(x=>[x.slice(0,x.indexOf(':')).trim(),x.slice(x.indexOf(':')+1).trim(),x.indexOf(':')]);
    if(list.length>30||list.some(([k,v,n])=>n<1||!k||!v||k.length>60||v.length>250)||new Set(list.map(([k])=>k.toLocaleLowerCase())).size!==list.length){api.toast(friendly('invalid_specifications'));return;}
    d.specifications=Object.fromEntries(list.map(([k,v])=>[k,v]));delete d.specText;
   }

   for(const k of ['price','stock'])d[k]=Number(d[k]);if(d.oldPrice==='')delete d.oldPrice;else d.oldPrice=Number(d.oldPrice);try{for(const k of ['images','optionGroups','variants'])d[k]=JSON.parse(d[k]);if(!Array.isArray(d.images))throw Error();d.image=d.images[0];const old=edit?.record;if(old&&JSON.stringify(d.optionGroups)===JSON.stringify(old.optionGroups||[])&&JSON.stringify(d.variants)===JSON.stringify(old.variants||[])){delete d.optionGroups;delete d.variants;}}catch{api.toast('შეამოწმე JSON ველები');return;}for(const k of ['galleryPick','groupKey','groupLabel','groupValues','variantPick','variantPrice','variantOld','variantStock','variantImages'])delete d[k];}
  else {
   if(!canEditTaxonomy())return;
   if(entity==='brand'){
    const f=e.target,field=f.elements.brandPhoto,status=f.querySelector('[data-brand-photo-status]');
    if(publicMode()){
     const roots=new Set(data.categories.filter(c=>!parentOf(c)).map(c=>c.id));
     // This form edits root selections only; don't rewrite pre-existing child links.
     const previous=edit?.record?.categoryIds??[];
     const checked=new FormData(f).getAll('categoryIds').filter(id=>roots.has(id));
     d.categoryIds=[...new Set([...checked,...previous.filter(id=>!roots.has(id))])];
    }
    delete d.brandPhoto;
    if(d.removePhoto==='on')d.removePhoto=true;else delete d.removePhoto;
    d.enabled=d.enabled==='true';
    const file=field?.files?.[0];
    if(file){
     const prepared=preparedBrandPhotos.get(field);
     if(!prepared?.blob||prepared.file!==file){field.reportValidity();return;}
     const submit=f.querySelector('button[type=submit]'),actor=api.state.localUserId,current=edit,route=location.hash;busy=true;submit.disabled=true;
     try{d.photoUpload={filename:'brand-photo.png',base64:await pngBase64(prepared.blob)};}
     catch{status.textContent='ფოტოს მომზადება ვერ მოხერხდა.';return;}
     finally{busy=false;submit.disabled=false;}
     if(actor!==api.state.localUserId||current!==edit||route!==location.hash||!f.isConnected)return;
     status.textContent='ფოტო იტვირთება…';
    }
    const submit=f.querySelector('button[type=submit]');submit.disabled=true;
    try{await change({entity,action:'save',data:d});}
    finally{if(f.isConnected){submit.disabled=false;if(file)status.textContent='თუ შენახვა ვერ მოხერხდა, შეგიძლია ხელახლა სცადო.';}}
    return;
   }
   if(entity==='category'&&edit?.record?.childOnly&&!categoryParents(data?.categories).some(([id])=>id===d.parentId)){
    api.toast('ქვეკატეგორიის შესანახად აირჩიე აქტიური მშობელი კატეგორია.');return;
   }
   if(entity==='category'){
    const f=e.target,field=f.elements.categoryPhoto,file=field.files?.[0];
    const status=f.querySelector('[data-category-photo-status]'), submit=f.querySelector('[type=submit]');
    const actor=api.state.localUserId, current=edit, route=location.hash;
    delete d.categoryPhoto;
    if(!edit?.record?.id&&!edit?.record?.childOnly)d.parentId='';
    d.enabled=d.enabled==='true';
    if(file){
     const problem=validateCategoryPhoto(file);
     if(problem){field.setCustomValidity(problem);field.reportValidity();return;}
     busy=true;submit.disabled=true;
     status.textContent='ფოტო მზადდება ასატვირთად…';
     try{d.photoUpload={filename:file.name,base64:await pngBase64(file)};}
     catch{status.textContent=photoFeedback.invalid_png;return;}
     finally{busy=false;submit.disabled=false;}
     if(actor!==api.state.localUserId||current!==edit||route!==location.hash||!f.isConnected)return;
     status.textContent='ფოტო იტვირთება…';
    }
    submit.disabled=true;
    try{await change({entity,action:'save',data:d});}
    finally{if(f.isConnected){submit.disabled=false;status.textContent=file?'თუ შენახვა ვერ მოხერხდა, შეგიძლია ხელახლა სცადო.':status.textContent;}}
    return;
   }
   d.enabled=d.enabled==='true';
  }
  change({entity,action:'save',data:d});
 },true);
 window.addEventListener('eshop-account-changed',()=>{data=null;owner=null;error='';edit=null;search='';openNewProduct=false;pendingTaxonomyPrefill='';taxTool=null;resetApplications();reviewHistory.clear();resetInbox();});
 window.addEventListener('hashchange',()=>{
  taxTool=null;if(location.hash!==pendingTaxonomyPrefill)pendingTaxonomyPrefill='';
  const route=location.hash.replace(/^#\/?/,'').split('?')[0];
  const queueRoute=route==='admin-sellers'||(route==='admin-requests'&&['all','store'].includes(selectedAppKind()));
  if(!queueRoute||(appRequestedScope&&appRequestedScope!==appScope()))resetApplications();
  if(['admin-sellers','admin-requests'].includes(route)&&founderInboxActive()){
   if(queueRoute&&(!applications||appFilter!==selectedAppStatus()))void fetchApplications();return;
  }
  if(location.hash!==pendingTaxonomyPrefill)edit=openNewProduct&&location.hash==='#/admin-products'?{entity:'product',record:{}}:null;
  openNewProduct=false;search='';
  if((stripeOrdersOnly()||window.ShopEasyStripeSandbox===true)&&founderInboxActive()&&
     ['admin-dashboard','admin-menu'].includes(route)&&window.ShopEasyAdminCommandCenter)return;
  if(location.hash.includes('admin-')&&!location.hash.includes('admin-analytics')&&allowed()){data=null;error='';if(!busy)refresh();}
 });
})();
