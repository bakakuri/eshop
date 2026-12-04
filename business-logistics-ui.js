(() => {
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe,routeTitles={
  'admin-logistics':'ლოგისტიკა','admin-warehouses':'საწყობები','admin-couriers':'კურიერები','admin-delivery-rates':'მიწოდების ტარიფები'
 }, directory='/api/v1/admin/business-logistics', delivery='/api/v1/seller/delivery-rates';
 const alias=page=>page.replace(/^business-/,'admin-'), routeFor=page=>page.replace(/^admin-/,'business-');
 const currentPage=()=>alias(api.state.page);
 const errors={allocation_stock_exceeded:'რაოდენობა აჭარბებს ამ დროისთვის თავისუფალ მარაგს. განაახლე მონაცემები ან შეამცირე განაწილება.',allocation_stale:'განაწილება შეიცვალა. ძებნით განაახლე პროდუქტი და ხელახლა სცადე.',allocation_product_unavailable:'პროდუქტი ან ვარიანტი მიუწვდომელია.',allocation_warehouse_unavailable:'საწყობი აღარ არის აქტიური. მხოლოდ არსებული განაწილების განულებაა შესაძლებელი.',allocation_variant_required:'ამ პროდუქტისთვის აირჩიე ვარიანტი.',logistics_duplicate:'ამ მაღაზიას იგივე დასახელების ჩანაწერი უკვე აქვს.',logistics_stale:'ჩანაწერი შეიცვალა. განაახლე მონაცემები და ხელახლა სცადე.',logistics_limit:'ჩანაწერების ლიმიტი ამოიწურა.',logistics_invalid:'გადაამოწმე ველები.',delivery_invalid_rate:'გადაამოწმე ტარიფის ველები.',logistics_unavailable_store:'მაღაზია აღარ არის დამტკიცებული.',delivery_rate_limit:'ამ მაღაზიის ტარიფების ლიმიტი ამოიწურა.'};
 const methods={courier:'კურიერი',post:'ფოსტა',express:'ექსპრესი'},currencies=['GEL','EUR','GBP','USD'];
 const auth=()=>api.state.localUserId&&api.state.publicFounder===true&&api.state.localRole==='admin';
 const inModule=()=>Object.hasOwn(routeTitles,currentPage());
 let ctx=null;
 const session=()=>{const owner=api.state.localUserId;if(!ctx||ctx.owner!==owner)ctx={owner,data:null,rateData:null,storeId:'',pending:false,error:'',notice:'',edit:null,editRate:null};return ctx;};
 const alive=c=>ctx===c&&auth()&&api.state.localUserId===c.owner;
 const shell=(title,body)=>'<main class="screen has-nav p4-screen se-logistics-page">'+api.referenceCompactHeading(title,'admin-dashboard')+
  '<nav aria-label="ლოგისტიკის განყოფილებები">'+Object.entries(routeTitles).filter(([page])=>page!=='admin-logistics').map(([page,l])=>'<a class="btn btn-white" href="#/'+routeFor(page)+'"'+(currentPage()===page?' aria-current="page"':'')+'>'+s(l)+'</a>').join('')+'</nav>'+body+'</main>';
 const option=(value,title,on)=>'<option value="'+s(value)+'"'+(on?' selected':'')+'>'+s(title)+'</option>';
 const btn=(title,attr,value='')=>'<button class="btn btn-white" type="button" '+attr+'="'+s(value)+'">'+s(title)+'</button>';
 const input=(key,title,val='',options='')=>'<label>'+s(title)+'<input name="'+s(key)+'" value="'+s(val)+'" '+options+'></label>';
 const enabled=value=>'<label class="se-logistics-check"><input type="checkbox" name="enabled"'+(value!==false?' checked':'')+'> აქტიურია</label>';
 const status=c=>'<p role="status">'+s(c.notice||(!c.data&&!c.error?'იტვირთება…':''))+'</p>'+(c.error?'<p role="alert">'+s(c.error)+'</p>':'');
 const routeRates=id=>delivery+(id?'?storeId='+encodeURIComponent(id):'');
 async function call(c,{body=null,rates=false}={}){
  if(c.pending||!alive(c))return;
  c.pending=true;const id=c.storeId;
  try{
   const r=await fetch(rates?routeRates(id):directory,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000),
    ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
   const data=await r.json();if(!r.ok)throw Error(data.error||'request_failed');
   if(!alive(c))return;
   if(rates){if(!Array.isArray(data.rates)||data.storeId!==id)throw Error('request_failed');c.rateData=data;}
   else{
    if(!Array.isArray(data.stores)||!Array.isArray(data.records))throw Error('request_failed');
    c.data=data;
    if(!data.stores.some(st=>st.id===c.storeId))c.storeId=data.stores[0]?.id||'';
   }
   if(body){if(rates)c.editRate=null;else c.edit=null;}
   c.error='';c.notice=body?'შენახულია.':'';
  }catch(error){if(alive(c)){c.error=errors[error.message]||'ლოგისტიკის მონაცემები ვერ ჩაიტვირთა. სცადე ხელახლა.';c.notice='';}}
  finally{c.pending=false;if(alive(c)&&inModule())api.render();}
 }
 function rateView(c){
  const list=c.rateData?.storeId===c.storeId?c.rateData.rates:null;
  if(!list){if(!c.pending&&!c.error)queueMicrotask(()=>call(c,{rates:true}));return '<section><h2>ქალაქის ტარიფები</h2><p>ტარიფები იტვირთება…</p></section>';}
  const e=c.editRate||{},price=e.feeMinor==null?'':(e.feeMinor/100).toFixed(2);
  return '<section><h2>ქალაქის ტარიფები</h2><p>აქტიური ტარიფი გამოჩნდება პროდუქტის გვერდზე, თუ მისი ვალუტა ემთხვევა ტარიფს. შეთანხმებულ შეკვეთას აქ გაკეთებული ცვლილება არ ცვლის.</p>'+
   '<ul>'+list.map((r,i)=>'<li><div><strong>'+s(r.city)+' · '+s(methods[r.method]||r.method)+'</strong><span>'+s(api.pound(r.feeMinor/100,r.currency))+' · '+s(r.minDays)+'–'+s(r.maxDays)+' დღე · '+(r.enabled?'აქტიური':'გამორთული')+'</span></div>'+btn('რედაქტირება','data-bl-rate-edit',i)+'</li>').join('')+'</ul>'+
   (!list.length?'<p>ამ მაღაზიისთვის ტარიფი ჯერ არ დამატებულა.</p>':'')+'<form data-bl-form="rate"><h3>'+(c.editRate?'ტარიფის რედაქტირება':'ტარიფის დამატება')+'</h3>'+
   input('city','ქალაქი',e.city,'required maxlength="100"'+(c.editRate?' readonly':''))+
   input('country','ქვეყნის კოდი',e.country||'GE','required pattern="[A-Za-z]{2}" maxlength="2"'+(c.editRate?' readonly':''))+
   '<label>მეთოდი<select name="method"'+(c.editRate?' disabled':'')+'>'+Object.entries(methods).map(([v,n])=>option(v,n,v===e.method)).join('')+'</select></label>'+
   '<label>ვალუტა<select name="currency"'+(c.editRate?' disabled':'')+'>'+currencies.map(v=>option(v,v,v===e.currency)).join('')+'</select></label>'+
   input('fee','საფასური',price,'required type="number" step="0.01" min="0" max="1000000"')+
   input('minDays','მინიმალური დღეები',e.minDays??0,'required type="number" step="1" min="0" max="365"')+
   input('maxDays','მაქსიმალური დღეები',e.maxDays??0,'required type="number" step="1" min="0" max="365"')+
   enabled(e.enabled)+'<button class="btn btn-purple" type="submit">ტარიფის შენახვა</button>'+
   (c.editRate?btn('გაუქმება','data-bl-cancel','rate'):'')+'</form></section>';
 }
 async function stockCall(c,values){
  if(c.stockBusy||!alive(c))return;
  c.stockBusy=true;c.stockError='';c.stockInfo='';
  const st=c.storeId;
  try{
   const r=await fetch(directory,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000),body:JSON.stringify({storeId:st,...values})});
   const data=await r.json();if(!r.ok)throw Error(data.error||'request_failed');
   if(!alive(c)||c.storeId!==st)return;
   if(!Array.isArray(data.products)||data.storeId!==st)throw Error('request_failed');
   c.stockData=data.products;
   if(!c.stockData.some(p=>p.id===c.stockProduct)){c.stockProduct='';c.stockPlan=null;}
   if(values.action==='allocate'){c.stockPlan=null;c.stockInfo='განაწილება განახლდა.';}
  }catch(e){if(alive(c)&&c.storeId===st)c.stockError=errors[e.message]||'მარაგის მონაცემები ვერ ჩაიტვირთა. სცადე ხელახლა.';}
  finally{c.stockBusy=false;if(alive(c)&&c.storeId===st&&currentPage()==='admin-warehouses')api.render();}
 }
 const variantTitle=v=>'ვარიანტი '+v.id+(Object.values(v.options||{}).length?' · '+Object.values(v.options||{}).join(' / '):'');
 function allocationView(c,warehouses){
  if(!warehouses.length)return '<section><h2>მარაგის განაწილება</h2><p>განაწილებამდე დაამატე საწყობი.</p></section>';
  if(!c.stockData&&!c.stockBusy&&!c.stockError)queueMicrotask(()=>stockCall(c,{action:'inventory',search:c.stockQuery||''}));
  const stock=c.stockData||[],p=stock.find(x=>x.id===c.stockProduct);
  const a=p?.allocations||[],v=p?.variants||[];
  const byWarehouse=(id)=>warehouses.find(w=>w.id===id);
  const variants=v.filter(x=>x.enabled&&Number.isInteger(x.available));
  const over=p&&(p.planned>p.available||v.some(x=>x.planned>(x.available??0))||a.some(x=>x.variantId&&(!v.some(y=>y.id===x.variantId&&y.enabled))||!byWarehouse(x.warehouseId)?.enabled));
  const rows=a.map((r,i)=>{
   const variant=v.find(x=>x.id===r.variantId),name=byWarehouse(r.warehouseId)?.name||'მიუწვდომელი საწყობი';
   return '<li><div><strong>'+s(name)+'</strong><span>'+s(r.variantId?(variant?variantTitle(variant):'ვარიანტი '+r.variantId):'ძირითადი მარაგი')+' · '+s(r.quantity)+' ერთეული</span></div>'+btn('რედაქტირება','data-bl-plan',i)+'</li>';
  }).join('');
  const plan=c.stockPlan,active=warehouses.filter(x=>x.enabled),edit=plan&&p;
  const form=p&&(active.length||edit)?'<form data-bl-form="allocation"><h3>'+(edit?'განაწილების შეცვლა':'საწყობზე განაწილება')+'</h3>'+
   (edit?'<p>'+s(byWarehouse(plan.warehouseId)?.name||'საწყობი')+(plan.variantId?' · '+s(variantTitle(v.find(y=>y.id===plan.variantId)||{id:plan.variantId})):'')+'</p>':
    '<label>საწყობი<select name="warehouseId">'+active.map(w=>option(w.id,w.name,false)).join('')+'</select></label>'+
    '<label>მარაგის ტიპი<select name="variantId">'+(v.some(x=>x.enabled)?'':option('','ძირითადი მარაგი',false))+
     variants.map(x=>option(x.id,variantTitle(x)+' · თავისუფალია '+s(x.available),false)).join('')+'</select></label>')+
   input('quantity','რაოდენობა',edit?plan.quantity:'','type="number" min="0" max="100000000" step="1" required')+
   '<small>0 ნიშნავს ჩანაწერის მოხსნას.</small><button class="btn btn-purple" type="submit"'+(c.stockBusy?' disabled':'')+'>განაწილების შენახვა</button>'+
   (edit?btn('გაუქმება','data-bl-cancel','allocation'):'')+'</form>':'';
  return '<section><h2>მარაგის განაწილება</h2><p>ეს მხოლოდ საწყობის გეგმაა. რაოდენობა მოწმდება თავისუფალ მარაგთან, მაგრამ შეკვეთას არ ჯავშნის და გაყიდვად მარაგს არ ცვლის.</p>'+
   '<form data-bl-form="inventory">'+input('search','მოძებნე პროდუქტი სახელით ან SKU-თი',c.stockQuery||'','type="search" maxlength="100"')+
   '<button class="btn btn-white" type="submit"'+(c.stockBusy?' disabled':'')+'>მოძებნა / განახლება</button></form>'+
   '<p role="status">'+s(c.stockInfo||(!c.stockData&&!c.stockError?'იტვირთება…':''))+'</p>'+(c.stockError?'<p role="alert">'+s(c.stockError)+'</p>':'')+
   (stock.length?'<label>პროდუქტი<select data-bl-stock-product aria-label="პროდუქტი">'+option('','აირჩიე პროდუქტი',!p)+stock.map(x=>option(x.id,x.title+(x.sku?' · '+x.sku:''),x.id===p?.id)).join('')+'</select></label>':
    c.stockData?'<p>პროდუქტი ვერ მოიძებნა.</p>':'')+
   (p?'<div class="se-logistics-stats"><p><strong>'+s(p.available)+'</strong> თავისუფალია</p><p><strong>'+s(p.planned)+'</strong> განაწილებულია</p></div>'+
    (over?'<p role="status" class="se-logistics-drift">გეგმა გადასახედია: მარაგი, ვარიანტი ან საწყობი შეიცვალა. შეამცირე ან მოხსენი შესაბამისი ჩანაწერი.</p>':'')+
    (rows?'<ul>'+rows+'</ul>':'<p>განაწილების ჩანაწერი ჯერ არ არის.</p>')+form:'')+'</section>';
 }
 function recordsView(c,kind){
  const warehouse=kind==='warehouse',list=c.data.records.filter(r=>r.storeId===c.storeId&&r.kind===kind);
  const rec=c.edit?.kind===kind&&c.edit.storeId===c.storeId?c.edit:{};
  return '<section><h2>'+(warehouse?'საწყობების სია':'გადამზიდავების სია')+'</h2><p>'+
   (warehouse?'შეინახე საწყობის მდებარეობა და სტატუსი. ეს ჩანაწერი მარაგს ან შეკვეთას ავტომატურად არ ცვლის.':
   'შეინახე გადამზიდავის სერვისი და მომსახურების რეგიონი. გზავნილები ისევ შეკვეთის გვერდიდან იმართება; აქ გადამზიდავთან ავტომატური კავშირი არ იქმნება.')+'</p>'+
   '<ul>'+list.map(r=>'<li><div><strong>'+s(r.name)+'</strong><span>'+s(r.city)+' · '+s(r.country)+' · '+(r.enabled?'აქტიური':'გამორთული')+'</span>'+
   (r.detail?'<span>'+s(r.detail)+'</span>':'')+'</div>'+btn('რედაქტირება','data-bl-edit',r.id)+'</li>').join('')+'</ul>'+
   (!list.length?'<p>ამ მაღაზიისთვის ჩანაწერი ჯერ არ არის.</p>':'')+
   '<form data-bl-form="'+kind+'"><h3>'+(rec.id?'ჩანაწერის რედაქტირება':'ახალი ჩანაწერი')+'</h3>'+
   input('name','დასახელება',rec.name,'required maxlength="100"')+
   input('city','ქალაქი',rec.city,'required maxlength="100"')+
   input('country','ქვეყნის კოდი',rec.country||'GE','required pattern="[A-Za-z]{2}" maxlength="2"')+
   input('detail',warehouse?'მისამართი':'მომსახურების აღწერა',rec.detail,'maxlength="300"'+(warehouse?' required':''))+
   enabled(rec.enabled)+'<button class="btn btn-purple" type="submit">შენახვა</button>'+
   (rec.id?btn('გაუქმება','data-bl-cancel',kind):'')+'</form></section>';
 }
 function view(page){
  if(!auth())return shell(routeTitles[page],'<section><p>ეს გვერდი მხოლოდ დამფუძნებლისთვისაა.</p></section>');
  const c=session();
  if(!c.data){if(!c.pending&&!c.error)queueMicrotask(()=>call(c));return shell(routeTitles[page],'<section>'+status(c)+(c.error?btn('ხელახლა ცდა','data-bl-refresh'):'')+'</section>');}
  const choice=c.data.stores.length?'<label>მაღაზია<select data-bl-store aria-label="მაღაზია"'+(c.pending?' disabled':'')+'>'+c.data.stores.map(st=>option(st.id,st.name,st.id===c.storeId)).join('')+'</select></label>':'<p>დამტკიცებული მაღაზია ჯერ არ არის.</p>';
  const content=!c.storeId?'':page==='admin-warehouses'?recordsView(c,'warehouse')+allocationView(c,c.data.records.filter(r=>r.storeId===c.storeId&&r.kind==='warehouse')):page==='admin-couriers'?recordsView(c,'courier'):page==='admin-delivery-rates'?rateView(c):
   '<section><h2>მაღაზიის ლოგისტიკა</h2><p>ტარიფები გამოჩნდება პროდუქტის გვერდზე. გატანა, გზავნილის სტატუსი და მისამართის ცვლილება ისევ შეკვეთის მიმოწერაში იმართება.</p><div class="se-logistics-stats">'+['warehouse','courier'].map(kind=>{
    const rows=c.data.records.filter(r=>r.storeId===c.storeId&&r.kind===kind);
    return '<p><strong>'+rows.filter(r=>r.enabled).length+'</strong> '+(kind==='warehouse'?'აქტიური საწყობი':'აქტიური გადამზიდავი')+'</p>';
   }).join('')+'</div><a class="btn btn-white" href="#/purchase-chats">შეკვეთების მიმოწერა</a></section>';
  return shell(routeTitles[page],'<section class="se-logistics-header">'+choice+status(c)+(c.error?btn('განახლება','data-bl-refresh',page==='admin-delivery-rates'&&!c.rateData?'rate':''):'')+'</section>'+content);
 }
 for(const page of Object.keys(routeTitles)){api.views[page]=()=>view(page);api.views[routeFor(page)]=()=>view(page);}
 document.addEventListener('change',ev=>{
  if(!inModule()||!auth())return;
  if(ev.target.matches('[data-bl-stock-product]')){
   const c=session();c.stockProduct=ev.target.value;c.stockPlan=null;c.stockError='';api.render();return;
  }
  if(!ev.target.matches('[data-bl-store]'))return;
  const c=session();if(c.pending||c.stockBusy||!c.data.stores.some(x=>x.id===ev.target.value))return;
  Object.assign(c,{storeId:ev.target.value,rateData:null,error:'',notice:'',edit:null,editRate:null,stockData:null,stockQuery:'',stockProduct:'',stockPlan:null,stockInfo:'',stockError:''});api.render();
 });
 document.addEventListener('click',ev=>{
  const b=ev.target.closest?.('[data-bl-edit],[data-bl-rate-edit],[data-bl-plan],[data-bl-cancel],[data-bl-refresh]');
  if(!b||!inModule()||!auth())return;
  const c=session();if(c.pending)return;
  c.error='';c.notice='';
  if(b.hasAttribute('data-bl-refresh')){const rate=b.dataset.blRefresh==='rate';void call(c,{rates:rate});return;}
  if(b.hasAttribute('data-bl-cancel')){if(b.dataset.blCancel==='rate')c.editRate=null;else if(b.dataset.blCancel==='allocation')c.stockPlan=null;else c.edit=null;api.render();return;}
  if(b.hasAttribute('data-bl-plan')){
   c.stockPlan=c.stockData?.find(x=>x.id===c.stockProduct)?.allocations[Number(b.dataset.blPlan)]||null;api.render();return;
  }
  if(b.hasAttribute('data-bl-edit'))c.edit=c.data.records.find(x=>x.id===b.dataset.blEdit&&x.storeId===c.storeId)||null;
  else c.editRate=c.rateData?.rates[Number(b.dataset.blRateEdit)]||null;
  api.render();document.querySelector('[data-bl-form] input')?.focus();
 });
 document.addEventListener('submit',ev=>{
  const form=ev.target,kind=form.dataset?.blForm;
  if(!kind||!inModule()||!auth())return;
  ev.preventDefault();const c=session();if(c.pending||!c.storeId||!form.reportValidity())return;
  const d=new FormData(form),value=k=>String(d.get(k)||'').trim();
  const submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
  if(kind==='inventory'){c.stockQuery=value('search');void stockCall(c,{action:'inventory',search:c.stockQuery});return;}
  if(kind==='allocation'){
   const p=c.stockData?.find(x=>x.id===c.stockProduct),plan=c.stockPlan;
   const warehouseId=plan?.warehouseId||value('warehouseId'),variantId=plan?plan.variantId:value('variantId')||null;
   const quantity=Number(value('quantity')),old=p?.allocations.find(x=>x.warehouseId===warehouseId&&x.variantId===variantId);
   if(p&&warehouseId&&Number.isInteger(quantity)&&quantity>=0&&quantity<=100000000){
    void stockCall(c,{action:'allocate',warehouseId,productId:p.id,variantId,quantity,expectedQuantity:old?.quantity||0,search:c.stockQuery||''});
   }else if(submit)submit.disabled=false;
   return;
  }
  if(kind==='rate'){
   const fee=value('fee'),minDays=Number(value('minDays')),maxDays=Number(value('maxDays'));
   if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(fee)||minDays>maxDays){c.error='შეამოწმე საფასური და დღეების შუალედი.';api.render();return;}
   void call(c,{rates:true,body:{city:value('city'),country:value('country').toUpperCase(),method:c.editRate?.method||value('method'),
    currency:c.editRate?.currency||value('currency'),feeMinor:Math.round(Number(fee)*100),minDays,maxDays,enabled:d.has('enabled')}});return;
  }
  if(!['warehouse','courier'].includes(kind))return;
  const edit=c.edit?.kind===kind&&c.edit.storeId===c.storeId?c.edit:null;
  void call(c,{body:{action:'save',kind,storeId:c.storeId,name:value('name'),city:value('city'),country:value('country'),detail:value('detail'),enabled:d.has('enabled'),
   ...(edit?{id:edit.id,version:edit.version}:{})}});
 });
 window.addEventListener('eshop-account-changed',()=>{ctx=null;});
})();
