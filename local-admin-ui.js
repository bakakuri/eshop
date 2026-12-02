(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const {safe:s,pound}=api;
 const roles=['admin','catalog_manager','order_manager'];
 const statusNames={processing:'მიმდინარე',prepared:'გამზადებულია',shipped:'გაგზავნილია',delivered:'მიწოდებულია',cancelled:'გაუქმებული'};
 let data=null,owner=null,error='',busy=false,edit=null,search='';
 const allowed=()=>roles.includes(api.state.localRole);
 const btn=(label,action)=>'<button type="button" class="btn btn-white" data-act="'+s(action)+'">'+s(label)+'</button>';
 const input=(name,label,value='',type='text',extra='')=>'<label class="phase-label">'+s(label)+'<input class="phase-input" name="'+name+'" type="'+type+'" value="'+s(value)+'" '+extra+'></label>';
 const select=(name,label,options,value)=>'<label class="phase-label">'+s(label)+'<select class="phase-input" name="'+name+'">'+options.map(([id,title])=>'<option value="'+s(id)+'" '+(String(id)===String(value)?'selected':'')+'>'+s(title)+'</option>').join('')+'</select></label>';
 const section=(title,body)=>'<div class="p4-section"><h2>'+s(title)+'</h2></div><div class="p4-white-list">'+body+'</div>';
 const row=(title,desc,buttons='')=>'<div class="p4-setting-row"><div style="min-width:0;overflow-wrap:anywhere"><b>'+s(title)+'</b><small>'+s(desc)+'</small></div><div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end">'+buttons+'</div></div>';
 const menu=[['admin-dashboard','პანელი'],['admin-products','პროდუქტები'],['admin-categories','კატეგორიები'],['admin-brands','ბრენდები'],['admin-inventory','მარაგი'],['admin-orders','შეკვეთები'],['admin-customers','მომხმარებლები'],['admin-audit','აუდიტი'],['admin-roles','როლები']];
 const catalogPages=['admin-products','admin-categories','admin-brands','admin-inventory','admin-taxonomy'];
 function permitted(page){return api.state.localRole==='admin'||page==='admin-dashboard'||page==='admin-menu'||(api.state.localRole==='catalog_manager'&&catalogPages.includes(page))||(api.state.localRole==='order_manager'&&page==='admin-orders');}
 const shell=(title,body)=>api.p4Page(title,'ლოკალური PostgreSQL მართვა','ADMIN / LOCAL', '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">'+menu.filter(([p])=>permitted(p)).map(([p,t])=>btn(t,'route:'+p)).join('')+'</div>'+body,{admin:true}).replace('დემო პანელი: ყველა ციფრი და მონაცემი საჩვენებელია. ოპერაციები მხოლოდ ამ ბრაუზერში სრულდება.','ლოკალური მონაცემთა ბაზა · გადახდისა და რეალური მიწოდების გარეშე.');
 async function request(body){
  const id=api.state.localUserId;
  const r=await fetch('/api/v1/admin'+(body?'':'?userId='+encodeURIComponent(id)),{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:body?JSON.stringify({...body,userId:id}):undefined});
  const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');
  if(id!==api.state.localUserId)throw Error('account_changed');return d;
 }
 async function refresh(){
  if(!allowed()||busy)return;busy=true;const id=api.state.localUserId;
  try{const d=await request();if(id===api.state.localUserId){data=d;owner=id;error='';}}
  catch(e){data=null;error=e.message;}
  finally{busy=false;api.render();}
 }
 function filter(items,fn){const q=search.toLocaleLowerCase();return items.filter(x=>fn(x).toLocaleLowerCase().includes(q)).slice(0,200);}
 function form(entity,record={}){
  const existing=record.id!=null;let fields='';
  if(entity==='product'){
   fields=input('id','ID',record.id||'','text',existing?'readonly':'placeholder="ავტომატური ID"')+input('title','დასახელება',record.title||'','text','required')+input('sku','SKU',record.sku||'','text','required')+input('price','ფასი GBP',record.price??0,'number','min="0" step="0.01" required')+input('oldPrice','ძველი ფასი GBP',record.oldPrice??record.price??0,'number','min="0" step="0.01" required')+input('stock','სრული მარაგი',record.stock??0,'number','min="0" step="1" required')+select('categoryId','კატეგორია',data.categories.filter(c=>c.enabled).map(c=>[c.id,c.title+' · '+c.id]),record.categoryId)+select('brandId','ბრენდი',data.brands.filter(b=>b.enabled).map(b=>[b.id,b.name]),record.brandId)+input('image','არსებული PNG მისამართი',record.image||'brand-bags.png','text','required')+input('description','აღწერა',record.description||'')+select('status','სტატუსი',[['active','აქტიური'],['draft','მონახაზი'],['archived','არქივი']],record.status||'active');
  }else if(entity==='category'){
   fields=input('id','ID',record.id||'','text',existing?'readonly required':'required')+input('title','დასახელება',record.title||'','text','required')+(existing?'':select('parentId','მშობელი',[['','ძირითადი კატეგორია'],...data.categories.filter(c=>c.enabled).map(c=>[c.id,c.title+' · '+c.id])],''))+input('image','PNG მისამართი',record.image||'')+select('enabled','სტატუსი',[['true','აქტიური'],['false','გამორთული']],String(record.enabled??true));
  }else fields=input('id','ID',record.id||'','text','readonly')+input('name','ბრენდი',record.name||'','text','required')+select('enabled','სტატუსი',[['true','აქტიური'],['false','გამორთული']],String(record.enabled??true));
  return '<form id="localAdminForm" data-entity="'+entity+'" class="p4-white-list" style="padding:12px;display:grid;gap:10px">'+fields+'<button class="btn btn-purple btn-full" type="submit">შენახვა</button>'+btn('გაუქმება','local-admin-close')+'</form>';
 }
 function view(page){
  if(window.ShopEasyAccountLoading)return shell('იტვირთება','<p>ანგარიში მოწმდება…</p>');
  if(!allowed()||!permitted(page))return '<main class="screen p4-screen"><div class="p4-heading"><h1>წვდომა შეზღუდულია</h1><p>საჭიროა შესაბამისი ადმინისტრატორის უფლებები.</p></div>'+btn('პროფილი','route:profile')+'</main>';
  if(owner!==api.state.localUserId||!data){
   if(!busy&&!error)queueMicrotask(refresh);
   return shell('მართვის პანელი','<p>'+s(error||'მონაცემები იტვირთება…')+'</p>'+btn('განახლება','local-admin-refresh'));
  }
  if(page==='admin-dashboard'||page==='admin-menu'){
   return shell('მართვის პანელი',section('რეალური მონაცემები',row('პროდუქტები',String(data.products?.length??'—'))+row('კატეგორიები',String(data.categories?.length??'—'))+row('მომხმარებლები',String(data.users?.length??'—'))+row('შეკვეთები',String(data.orders?.length??'—'))+row('შეკვეთების ჯამი (არა მიღებული გადახდები)',pound((data.orders||[]).filter(o=>o.status!=='cancelled').reduce((n,o)=>n+Number(o.total_pence)/100,0))))+btn('განახლება','local-admin-refresh'));
  }
  if(page==='admin-products'||page==='admin-inventory'){
   const rows=filter(data.products||[],p=>p.title+' '+p.id+' '+p.sku+' '+p.brand);
   return shell(page==='admin-products'?'პროდუქტები':'მარაგები',btn('ახალი პროდუქტი','local-admin-edit:product')+searchBox()+((edit?.entity==='product')?form('product',edit.record):'')+section('პროდუქტები · '+rows.length,rows.map(p=>row(p.title,p.sku+' · '+pound(p.price)+' · სრული '+p.stock+' · დაჯავშნილი '+p.reserved+' · '+p.status,btn('რედაქტირება','local-admin-edit:product:'+p.id)+(p.status==='archived'?'':btn('არქივი','local-admin-archive:'+p.id)))).join('')));
  }
  if(page==='admin-categories'||page==='admin-taxonomy'||page==='admin-brands'){
   const entity=page==='admin-brands'?'brand':'category',rows=filter(entity==='brand'?data.brands:data.categories,x=>(x.name||x.title)+' '+x.id);
   return shell(entity==='brand'?'ბრენდები':'კატეგორიები',btn('დამატება','local-admin-edit:'+entity)+searchBox()+(edit?.entity===entity?form(entity,edit.record):'')+section('ჩანაწერები · '+rows.length,rows.map(x=>row(x.name||x.title,String(x.id)+' · '+(x.enabled?'აქტიური':'გამორთული'),btn('რედაქტირება','local-admin-edit:'+entity+':'+x.id))).join('')));
  }
  if(page==='admin-orders')return shell('შეკვეთები',searchBox()+section('შეკვეთების ისტორია',filter(data.orders||[],o=>o.id+' '+o.email+' '+o.status).map(o=>row(o.id,o.email+' · '+pound(Number(o.total_pence)/100)+' · '+statusNames[o.status],({processing:['prepared','cancelled'],prepared:['shipped','cancelled'],shipped:['delivered']}[o.status]||[]).map(t=>btn(statusNames[t],'local-admin-order:'+o.id+':'+t)).join(''))).join('')));
  if(page==='admin-customers'||page==='admin-customer')return shell('მომხმარებლები',searchBox()+section('ანგარიშები',filter(data.users||[],u=>u.email+' '+u.display_name).map(u=>row(u.display_name,u.email+' · '+u.role+' · '+(u.blocked?'დაბლოკილია':'აქტიური'),u.role==='customer'?btn(u.blocked?'განბლოკვა':'დაბლოკვა','local-admin-block:'+u.id+':'+(!u.blocked)):'' )).join('')));
  if(page==='admin-roles')return shell('როლები',section('უფლებები',row('admin','ყველა მიმდინარე ადმინისტრაციული მოდული')+row('catalog_manager','პროდუქტები, ფასები, მარაგები, კატეგორიები და ბრენდები')+row('order_manager','შეკვეთების სტატუსების მართვა')+row('customer','მხოლოდ საკუთარი ანგარიში'))+'<p>როლები იცვლება მხოლოდ Termux-ის CLI ბრძანებით.</p>');
  if(page==='admin-audit')return shell('აუდიტი',section('ბოლო 100 მოქმედება',(data.audit||[]).map(a=>row(a.action,a.target+' · '+new Date(a.created_at).toLocaleString('ka-GE'))).join('')));
  return shell('მოდული ჯერ არ არის დაკავშირებული','<p>არსებული დიზაინის ფაილები შენარჩუნებულია. რეალურ მონაცემებთან ინტეგრაცია შემდეგ ეტაპზე განხორციელდება.</p>');
 }
 function searchBox(){return '<form id="localAdminSearch" style="display:flex;gap:6px;margin:10px 0"><input class="phase-input" name="q" placeholder="ძიება" value="'+s(search)+'"><button class="btn btn-white" type="submit">ძებნა</button></form><p>ერთ ძიებაზე მაქსიმუმ 200 შედეგი.</p>';}
 const pages=new Set([...Object.keys(api.views).filter(k=>k.startsWith('admin-')),...menu.map(x=>x[0]),'admin-taxonomy']);
 for(const page of pages){const original=api.views[page];api.views[page]=()=>window.ShopEasyLocalBackend?view(page):(original?original():view(page));}
 async function change(body){
  if(busy)return;busy=true;
  try{data=await request(body);owner=api.state.localUserId;edit=null;error='';if(['product','category','brand'].includes(body.entity))await api.reloadLocalCatalog?.();api.toast('ცვლილება შენახულია PostgreSQL-ში');}
  catch(e){api.toast('ცვლილება ვერ შესრულდა: '+e.message);if(['forbidden','account_changed','unauthorized'].includes(e.message)){data=null;owner=null;error=e.message;}}
  finally{busy=false;api.render();}
 }
 document.addEventListener('click',e=>{
  if(!window.ShopEasyLocalBackend)return;
  const act=e.target.closest('[data-act]')?.dataset.act||'';
  if(!act.startsWith('local-admin-'))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!allowed()||busy)return;
  const [action,a,b]=act.split(':');
  if(action==='local-admin-refresh'){error='';refresh();}
  if(action==='local-admin-close'){edit=null;api.render();}
  if(action==='local-admin-edit'){const list={product:data?.products,category:data?.categories,brand:data?.brands}[a];edit={entity:a,record:list?.find(x=>String(x.id)===b)||{}};api.render();}
  if(action==='local-admin-archive'&&confirm('პროდუქტი გადავიტანოთ არქივში?'))change({entity:'product',action:'archive',data:{id:a}});
  if(action==='local-admin-block'&&confirm('დავადასტუროთ ანგარიშის სტატუსის ცვლილება?'))change({entity:'user',action:'block',data:{id:a,blocked:b==='true'}});
  if(action==='local-admin-order'&&confirm('დავადასტუროთ შეკვეთის სტატუსის ცვლილება?'))change({entity:'order',action:'status',data:{id:a,status:b}});
 },true);
 document.addEventListener('submit',e=>{
  if(!window.ShopEasyLocalBackend||!['localAdminForm','localAdminSearch'].includes(e.target.id))return;
  e.preventDefault();e.stopImmediatePropagation();if(busy||!allowed())return;
  const d=Object.fromEntries(new FormData(e.target));
  if(e.target.id==='localAdminSearch'){search=d.q||'';api.render();return;}
  const entity=e.target.dataset.entity;
  if(entity==='product'){for(const k of ['price','oldPrice','stock'])d[k]=Number(d[k]);}
  else d.enabled=d.enabled==='true';
  change({entity,action:'save',data:d});
 },true);
 window.addEventListener('eshop-account-changed',()=>{data=null;owner=null;error='';edit=null;search='';});
 window.addEventListener('hashchange',()=>{edit=null;search='';if(location.hash.includes('admin-')&&allowed()){data=null;error='';if(!busy)refresh();}});
})();
