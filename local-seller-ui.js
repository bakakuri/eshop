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
 function loadDesk(force=false){
  const key=api.state.localUserId;
  if(!key||deskLoad||(!force&&deskKey===key&&Date.now()-deskAt<30_000))return;
  deskKey=key;deskAt=Date.now();
  const controller=new AbortController();deskLoad=controller;
  (async()=>{
   try{
    const code=(await fetch('/api/v1/account/store-application?userId='+encodeURIComponent(key),{cache:'no-store',credentials:'same-origin',signal:controller.signal}));
    if(!code.ok)throw Error('store_status');
    const {store}=await code.json();
    let products=[];
    if(store?.status==='approved'){
     const listings=await fetch('/api/v1/marketplace/stores/'+encodeURIComponent(store.id),{cache:'no-store',signal:controller.signal});
     if(!listings.ok)throw Error('store_catalog');
     const listed=await listings.json();products=Array.isArray(listed.products)?listed.products:[];
    }
    if(deskLoad===controller&&api.state.localUserId===key)deskData={store,products};
   }catch{if(deskLoad===controller&&api.state.localUserId===key)deskData={error:true};}
   finally{if(deskLoad===controller){deskLoad=null;if(liveDeskPages.has(api.state.page))api.render();}}
  })();
 }
 function liveSellerDesk(page){
  const wrap=(h,body)=>'<main class="screen p4-screen se-account-page has-nav"><div class="se-account-toolbar">'+btn('პროფილი','route:profile')+'<span>ShopEasy</span></div><header class="se-account-intro"><div><p>გამყიდველის სივრცე</p><h1>'+s(h)+'</h1></div></header>'+body+'</main>';
  if(window.ShopEasyAccountLoading)return wrap('ჩემი მაღაზია','<p role="status">ანგარიში მოწმდება…</p>');
  if(!api.state.localUserId)return wrap('ჩემი მაღაზია','<p>შედი შენს ანგარიშში.</p>'+btn('შესვლა','route:login'));
  if(!deskData||deskKey!==api.state.localUserId){queueMicrotask(()=>loadDesk());return wrap('ჩემი მაღაზია','<p role="status">მაღაზია იტვირთება…</p>');}
  if(deskData.error)return wrap('ჩემი მაღაზია','<p role="alert">მაღაზიის მონაცემები ვერ ჩაიტვირთა.</p>'+btn('ხელახლა ცდა','local-seller-live-refresh'));
  const {store,products}=deskData;
  if(page==='seller-messages')return wrap('ყიდვის ჩატები','<p>ნახე მიმოწერები, რომლებშიც მონაწილეობ.</p>'+btn('მიმოწერების გახსნა','route:purchase-chats'));
  if(store?.status!=='approved')return wrap('ჩემი მაღაზია','<p>'+s(states[store?.status]||'მაღაზია ჯერ არ გაქვს.')+'</p>'+btn('მაღაზიის განაცხადი','route:store-application'));
  const items=products.map(p=>row(p.title,pound(p.price)+' · '+p.stock+' ცალი',btn('გახსნა','product:'+p.id))).join('');
  return wrap(store.name,'<div class="se-account-actions">'+btn('ყიდვის ჩატები','route:purchase-chats')+btn('საჯარო მაღაზია','local-seller-public:'+store.id)+btn('განახლება','local-seller-live-refresh')+'</div>'+section('ჩემი აქტიური პროდუქტები',items||'<p>ამ მაღაზიას საჯარო პროდუქტი ჯერ არ აქვს. პროდუქტს დამაარსებელი ანიჭებს მაღაზიას.</p>'));
 }
 for(const k of Object.keys(api.views).filter(k=>k.startsWith('seller-'))){const old=api.views[k];api.views[k]=()=>window.ShopEasyPublicStore&&liveDeskPages.has(k)?liveSellerDesk(k):window.ShopEasyLocalBackend?view(k):old();}
 api.views.marketplace=()=>publicView(false);api.views['marketplace-store']=()=>publicView(true);
 document.addEventListener('click',e=>{
  const act=e.target.closest('[data-act]')?.dataset.act||'';if(!window.ShopEasyLocalBackend||!act.startsWith('local-seller-'))return;
  e.preventDefault();e.stopImmediatePropagation();const [a,id]=act.split(':');
  if(a==='local-seller-product'){api.reloadLocalCatalog().then(()=>{api.go('detail?id='+encodeURIComponent(id));}).catch(()=>api.toast('პროდუქტის ჩატვირთვა ვერ მოხერხდა'));return;}
  if(a==='local-seller-public'){publicData=null;location.hash='/marketplace-store?id='+encodeURIComponent(id);return;}
  if(busy)return;
  if(a==='local-seller-live-refresh'){loadDesk(true);return;}
  if(a==='local-seller-refresh'){error='';refresh();}
  if(a==='local-seller-close'){edit=null;api.render();}
  if(a==='local-seller-edit'){edit=(data?.products||[]).find(p=>p.id===id)||{};api.render();}
  if(a==='local-seller-archive'&&confirm('პროდუქტი გადავიტანოთ არქივში?'))refresh({entity:'product',action:'archive',data:{id}});
 },true);
 document.addEventListener('submit',e=>{
  const id=e.target.getAttribute('id');if(!window.ShopEasyLocalBackend||!['sellerStoreForm','sellerProductForm'].includes(id))return;
  e.preventDefault();e.stopImmediatePropagation();if(busy)return;
  const d=Object.fromEntries(new FormData(e.target));
  if(id==='sellerStoreForm'){refresh({entity:'store',action:'apply',data:d});return;}
  try{for(const k of ['price','oldPrice','stock'])d[k]=Number(d[k]);for(const k of ['images','optionGroups','variants'])d[k]=JSON.parse(d[k]);d.image=d.images[0];if(edit?.id&&JSON.stringify(d.optionGroups)===JSON.stringify(edit.optionGroups||[])&&JSON.stringify(d.variants)===JSON.stringify(edit.variants||[])){delete d.optionGroups;delete d.variants;}refresh({entity:'product',action:'save',data:d});}catch{api.toast('შეამოწმე JSON ველები');}
 },true);
 window.addEventListener('eshop-account-changed',()=>{data=null;owner=null;edit=null;error='';deskLoad?.abort();deskLoad=null;deskKey=null;deskData=null;deskAt=0;});
 window.addEventListener('focus',()=>{if(window.ShopEasyPublicStore&&liveDeskPages.has(api.state.page))loadDesk();});
 window.addEventListener('hashchange',()=>{edit=null;if(window.ShopEasyPublicStore&&liveDeskPages.has(location.hash.replace(/^#\/?/,'').split('?')[0]))loadDesk();if(!window.ShopEasyPublicStore&&location.hash.includes('seller-')&&api.state.localUserId&&!busy){data=null;error='';refresh();}if(location.hash==='#/marketplace'){publicKey='';publicData=null;api.render();}});
})();