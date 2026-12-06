(()=>{'use strict';
 const api=window.ShopEasyStudio;if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe, uid=()=>String(api.state.localUserId||''), founder=()=>api.state.publicFounder===true&&!!uid();
 const userApi='/api/v1/admin/product-guides', publicApi='/api/v1/storefront/product-guides';
 const names={size:'ზომა',chest:'გულმკერდი',waist:'წელი',hips:'თეძო',length:'სიგრძე',foot:'ტერფი'};
 const terms=Object.keys(names);
 const fetchJson=async(path,query={},body)=>{
  const response=await fetch(path+'?'+new URLSearchParams(query),{credentials:body||path===userApi?'same-origin':'omit',cache:'no-store',signal:AbortSignal.timeout(9000),
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(!response.ok)throw Error('guide_'+response.status);return response.json();
 };
 const rowCells=(row,columns,tag='td')=>columns.map(name=>'<'+tag+(tag==='th'?' scope="col"':'')+'>'+s((tag==='th'?names[name]:row[name])??'—')+'</'+tag+'>').join('');
 const showGuide=(guide)=>{
  if(!Array.isArray(guide?.rows)||!guide.rows.length)return '';
  const shown=terms.filter(key=>key==='size'||guide.rows.some(row=>row[key]!==undefined));
  return '<details class="se-guides-card"><summary>ზომების გზამკვლევი (სმ)</summary><p>'+s(guide.brand)+' · '+s(guide.category)+'</p><div class="se-guides-table" tabindex="0" role="region" aria-label="ზომების ცხრილი"><table><caption>ბრენდის ზომები სანტიმეტრებში</caption><thead><tr>'+rowCells(null,shown,'th')+'</tr></thead><tbody>'+
    guide.rows.map(row=>'<tr>'+rowCells(row,shown)+'</tr>').join('')+'</tbody></table></div></details>';
 };
 const date=(v)=>new Intl.DateTimeFormat('ka',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tbilisi'}).format(new Date(v));
 const money=(price,currency)=>api.pound(price,currency);
 function history(data){
  const events=Array.isArray(data.history)?data.history.filter(x=>x&&Number.isFinite(x.price)&&/^[A-Z]{3}$/.test(x.currency)&&!Number.isNaN(Date.parse(x.observedAt))):[];
  const known=data.firstObservationAt&&!Number.isNaN(Date.parse(data.firstObservationAt));
  const since=known?'<p>პირველი ჩანაწერი: '+s(date(data.firstObservationAt))+'.</p>':'<p>ამ პროდუქტზე პირველი დაკვირვება ჯერ არ დაფიქსირებულა.</p>';
  const content=events.length?'<ol>'+events.map(x=>'<li><time datetime="'+s(new Date(x.observedAt).toISOString())+'">'+s(date(x.observedAt))+'</time><strong>'+s(money(x.price,x.currency))+'</strong>'+(x.kind==='baseline'?' <small>პირველი ჩანაწერი</small>':'')+'</li>').join('')+'</ol>':known?'<p>ბოლო 30 დღეში ფასის ახალი ჩანაწერი არ არის.</p>':'';
  return '<details class="se-guides-card"><summary>ფასის ისტორია · ბოლო 30 დღე</summary><p>ნაჩვენებია მხოლოდ რეალურად დაფიქსირებული საბაზო ფასი, ვარიანტებისა და მიწოდების გარეშე.</p>'+since+content+(data.moreHistory?'<p>ნაჩვენებია ბოლო 120 ჩანაწერი.</p>':'')+'</details>';
 }
 function bundles(data){
  const selected=Array.isArray(data.components)?data.components.slice(0,6):[];
  if(!selected.length)return '';
  return '<details class="se-guides-card"><summary>თავსებადი კომპლექტი</summary><p>ერთ მაღაზიაში შერჩეული თავსებადი ნივთები. თუ ნივთს აქვს ვარიანტები, ჯერ არჩევანი გააკეთე მის გვერდზე.</p>'+
    '<ul class="se-guide-components">'+selected.map(c=>{
    const route='#/detail?id='+encodeURIComponent(c.id);
    return '<li><label><input type="checkbox" value="'+s(c.id)+'" data-se-guide-component '+(!c.inStock||c.hasOptions?'disabled':'')+'><span>'+s(c.title)+'</span></label>'+
      '<span>'+s(money(c.price,c.currency))+'</span><a href="'+s(route)+'">'+(!c.inStock?'არ არის მარაგში':c.hasOptions?'ვარიანტის არჩევა':'ნახვა')+'</a></li>';
   }).join('')+'</ul><button type="button" class="se-chat-button main" data-se-add-bundle>პროდუქტი და არჩეული დამატებები კალათაში</button> <p role="status" data-se-bundle-note></p></details>';
 }
 const seeing=new WeakSet(), lookup=new Map();
 const load=async(panel,force=false)=>{
  const product=panel.dataset.seProductGuides;
  if(!product)return;
  let cached=lookup.get(product);
  if(!force&&cached&&cached.until>=Date.now()){
   const j=await cached.promise;if(j&&panel.isConnected)panel.innerHTML=showGuide(j.sizeGuide)+bundles(j)+history(j);return;
  }
  while(lookup.size>40)lookup.delete(lookup.keys().next().value);
  let pending;
  pending=fetchJson(publicApi,{productId:product}).catch(e=>{if(lookup.get(product)?.promise===pending)lookup.delete(product);if(panel.isConnected&&e.message!=='guide_404')panel.innerHTML='<button data-se-guide-retry type="button" class="se-chat-button soft">პროდუქტის დამატებითი ინფორმაციის ხელახლა ცდა</button>';return null;});
  lookup.set(product,{promise:pending,until:Date.now()+45_000});
  const j=await pending;if(j&&panel.isConnected)panel.innerHTML=showGuide(j.sizeGuide)+bundles(j)+history(j);
 };
 const warrantyCard=p=>{
  if(!p?.sellerId||p.demo===true||p.testBatch||p.catalogStarter===true)return '';
  const terms=typeof p.sellerWarrantyPolicy==='string'?p.sellerWarrantyPolicy.trim():'';
  return '<details class="se-guides-card se-guide-warranty" data-se-warranty><summary>გარანტიის პირობები</summary>'+
   (terms?'<p class="se-guide-warranty-source">მაღაზიის მიერ მითითებული პირობები</p><p class="se-guide-warranty-terms">'+s(terms)+'</p>':
    '<p role="status">ამ ნივთის საგარანტიო პირობები ჯერ არ არის მითითებული.</p>')+
   '<p><a href="#/marketplace-store?id='+encodeURIComponent(p.sellerId)+'">მაღაზიის გვერდი</a> · <a href="#/help-center">დახმარება</a></p></details>';
 };
 const view=product=>'<div class="se-guide-stack" data-se-product-guides="'+s(product)+'"></div>';
 const management=new WeakMap();
 let editorOpenFor='';
 const request=(type,q={},body)=>fetchJson(userApi,{type,userId:uid(),...q},body?{type,userId:uid(),...body}:undefined);
 const choice=(v,caption)=>'<option value="'+s(v)+'">'+s(caption)+'</option>';
 const chooser=(name,caption,items,selectAttr='')=>'<label>'+caption+'<select '+selectAttr+' name="'+name+'" aria-label="'+s(caption)+'" required>'+choice('','აირჩიე')+items.map(x=>choice(x.id,x.title)).join('')+'</select></label>';
 const productChoices=()=>api.state.items.filter(p=>p.sellerId&&p.status==='active'&&!p.demo&&!p.testBatch);
 const template=(options)=>'<p data-se-edit-information role="status"></p><form data-se-guide-size>'+
     '<h3>ზომების გზამკვლევი (სმ)</h3><div class="se-guides-selects">'+chooser('categoryId','კატეგორია',options.categories)+
     chooser('brandId','ბრენდი',options.brands)+'</div><p>თითო ზომასთან მიუთითე სულ მცირე ერთი გაზომვა. მიუთითე მხოლოდ ბრენდის დადასტურებული ზომები.</p>'+
     '<div data-se-guide-rows></div><div class="se-guides-actions"><button type="button" class="se-chat-button soft" data-se-size-add>ზომის დამატება</button><button type="submit" class="se-chat-button main">ცხრილის შენახვა</button><button type="button" class="se-chat-button soft" data-se-size-clear>ცხრილის წაშლა</button></div></form>'+
     '<form data-se-guide-bundles><h3>თავსებადი კომპლექტები</h3>'+chooser('productId','მთავარი პროდუქტი',productChoices(), 'data-se-bundle-primary')+
     '<div data-se-guide-choices></div><button type="submit" class="se-chat-button main">კომპლექტის შენახვა</button></form>';
 const formRow=(row={})=>'<fieldset data-se-guide-row><legend>ზომა</legend>'+terms.map(k=>'<label>'+names[k]+'<input '+(k==='size'?'required maxlength="36"':'type="number" step="0.1" min="0.1" max="400"')+' name="'+k+'" value="'+s(row[k]??'')+'"></label>').join('')+
   '<button type="button" class="se-chat-button soft" data-se-size-row-remove>ამ ზომის ამოღება</button></fieldset>';
 const editMarkup=()=>'<details class="se-guides-card se-guides-admin" data-se-guide-editor'+(uid()===editorOpenFor?' open':'')+'><summary>ზომების გზამკვლევი და თავსებადი კომპლექტები</summary><div data-se-guide-editor-content></div></details>';
 function formValues(f){return Object.fromEntries(new FormData(f));}
 const setStatus=(el,message)=>{const status=el.querySelector('[data-se-edit-information]');if(status)status.textContent=message;};
 async function editor(el){
  if(!founder()||management.has(el))return;
  const stamp=uid();management.set(el,stamp);
  const scope=el.querySelector('[data-se-guide-editor-content]');
  scope.innerHTML='<p role="status">მონაცემები იტვირთება…</p>';
  try{
   const data=await request('options');
   if(el.isConnected&&founder()&&stamp===uid())scope.innerHTML=template(data);
  }catch{management.delete(el);scope.innerHTML='<button data-se-editor-retry type="button" class="se-chat-button soft">ხელახლა ცდა</button>';}
 }
 function sizeKey(f){const d=formValues(f);return d.categoryId&&d.brandId?{categoryId:d.categoryId,brandId:d.brandId}:null;}
 function renderRows(f,rows){f.querySelector('[data-se-guide-rows]').innerHTML=(rows.length?rows:[{}]).map(formRow).join('');}
 const edits=new WeakMap();
 async function loadSize(f){
  const attrs=sizeKey(f),el=f.closest('[data-se-guide-editor]'),stamp=Symbol();edits.set(f,stamp);
  f.querySelector('[data-se-guide-rows]').replaceChildren();if(!attrs)return;
  try{const j=await request('size',attrs);if(f.isConnected&&edits.get(f)===stamp){renderRows(f,j.rows);setStatus(el,'');}}catch{if(edits.get(f)===stamp)setStatus(el,'ზომების ჩატვირთვა ვერ მოხერხდა.');}
 }
 async function loadBundle(f){
  const id=f.elements.productId.value,el=f.closest('[data-se-guide-editor]'),scope=f.querySelector('[data-se-guide-choices]'),stamp=Symbol();edits.set(f,stamp);
  scope.replaceChildren();if(!id)return;
  const entries=productChoices(),base=entries.find(x=>x.id===id);if(!base)return;
  try{
   const j=await request('bundle',{productId:id});if(!f.isConnected||edits.get(f)!==stamp)return;
   const eligible=entries.filter(x=>x.id!==id&&x.sellerId===base.sellerId&&x.currency===base.currency);
   const options=eligible.map(x=>'<label><input type="checkbox" name="componentIds" value="'+s(x.id)+'" '+(j.componentIds.includes(x.id)?'checked':'')+'>'+s(x.title)+'</label>');
   scope.innerHTML='<p>მონიშნე მაქსიმუმ ექვსი პროდუქტი იმავე მაღაზიიდან და იმავე ვალუტით. მონიშნე მხოლოდ ნამდვილად თავსებადი ნივთები.</p>'+
    (options.join('')||'<p>სხვა თავსებადი განცხადება ამ მაღაზიას ჯერ არ აქვს.</p>');
   setStatus(el,'');
  }catch{if(edits.get(f)===stamp)setStatus(el,'კომპლექტების ჩატვირთვა ვერ მოხერხდა.');}
 }
 function scan(){
  const product=document.querySelector('[data-se-product-guides]');
  if(product&&!seeing.has(product)){
   seeing.add(product);
   const detail=product.closest('.shop-detail-description');
   const listing=api.state.items.find(p=>p.id===product.dataset.seProductGuides);
   const warranty=warrantyCard(listing);
   if(warranty&&detail&&!detail.parentElement.querySelector('[data-se-warranty]'))detail.insertAdjacentHTML('afterend',warranty);
   void load(product);
  }
  const main=document.querySelector('main.screen');
  if(main&&!main.querySelector('[data-se-guide-editor]')&&api.state.page==='admin-products'&&founder()){
   main.insertAdjacentHTML('beforeend',editMarkup());
   const panel=main.querySelector('[data-se-guide-editor]');if(panel.open)void editor(panel);
  }else if(api.state.page!=='admin-products'||!founder())editorOpenFor='';
 }
 const app=document.getElementById('app');if(app)new MutationObserver(scan).observe(app,{subtree:true,childList:true});
 document.addEventListener('toggle',e=>{const el=e.target;if(el.isConnected&&el.matches('[data-se-guide-editor]')){editorOpenFor=el.open?uid():'';if(el.open)void editor(el);}},true);
 document.addEventListener('change',e=>{
  const f=e.target.form;
  if(f?.matches('[data-se-guide-size]')&&['categoryId','brandId'].includes(e.target.name))void loadSize(f);
  if(e.target.matches('[data-se-bundle-primary]'))void loadBundle(f);
 });
 document.addEventListener('click',async e=>{
  const target=e.target.closest('button');
  if(target?.matches('[data-se-guide-retry]'))void load(target.closest('[data-se-product-guides]'),true);
  if(target?.matches('[data-se-editor-retry]'))void editor(target.closest('[data-se-guide-editor]'));
  if(target?.matches('[data-se-add-bundle]')){
   const panel=target.closest('[data-se-product-guides]');
   const selected=[...panel.querySelectorAll('[data-se-guide-component]:checked:not(:disabled)')].map(x=>x.value);
   api.addProductBundle?.(panel.dataset.seProductGuides,selected);
  }
  if(!founder())return;
  const f=target?.closest('[data-se-guide-size]');if(!f)return;
  const rows=f.querySelector('[data-se-guide-rows]');
  if(target.matches('[data-se-size-add]')&&sizeKey(f)&&rows.children.length<25){rows.insertAdjacentHTML('beforeend',formRow());rows.lastElementChild.querySelector('input').focus();}
  if(target.matches('[data-se-size-row-remove]'))target.closest('[data-se-guide-row]').remove();
  if(target.matches('[data-se-size-clear]')&&sizeKey(f)&&confirm('წაიშალოს ამ ბრენდის და კატეგორიის ზომების ცხრილი?')){
   const el=f.closest('[data-se-guide-editor]');target.disabled=true;
   try{await request('size',{}, {...sizeKey(f),remove:true});lookup.clear();setStatus(el,'ზომების ცხრილი წაიშალა.');renderRows(f,[]);}
   catch{setStatus(el,'წაშლა ვერ მოხერხდა.');}finally{target.disabled=false;}
  }
 });
 document.addEventListener('submit',async e=>{
  const f=e.target;if(!f.matches('[data-se-guide-size],[data-se-guide-bundles]'))return;
  e.preventDefault();if(!founder()||!f.reportValidity())return;
  const el=f.closest('[data-se-guide-editor]'),save=f.querySelector('[type=submit]');save.disabled=true;
  try{
   if(f.matches('[data-se-guide-size]')){
    const rows=[...f.querySelectorAll('[data-se-guide-row]')].map(row=>Object.fromEntries([...row.querySelectorAll('input')].filter(x=>x.value.trim()).map(x=>[x.name,x.name==='size'?x.value:Number(x.value)])));
    await request('size',{},{...sizeKey(f),rows});
   }else{
    const d=new FormData(f),componentIds=d.getAll('componentIds');
    if(componentIds.length>6){setStatus(el,'აირჩიე მაქსიმუმ ექვსი პროდუქტი.');return;}
    await request('bundle',{},{productId:d.get('productId'),componentIds});
   }
   lookup.clear();setStatus(el,'შენახულია.');
  }catch{setStatus(el,'შენახვა ვერ მოხერხდა. გადაამოწმე მონაცემები და თავსებადობა.');}
  finally{save.disabled=false;}
 });
 window.ShopEasyProductGuides={view};
 scan();
})();
