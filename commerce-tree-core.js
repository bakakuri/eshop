/* ShopEasy taxonomy v3 core.
   One canonical product array; persistent taxonomy changes are small overrides over a published seed.
   No backend/auth implied. */
(() => {
 'use strict';
 const api=window.ShopEasyStudio,old=window.ShopEasyCatalog,seed=window.ShopEasyTreeSeed;
 if(!api||!old||!seed)return;
 const {state,safe}=api,KEY='se_tree_config_v3',ROOT_FLAG='se_tree_roots_installed_v3';
 const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))||fallback;}catch{return fallback;}};
 let changes=window.ShopEasyCatalogOnly?{added:[],updated:{},deleted:[],brands:[],migration:true}:load(KEY,{added:[],updated:{},deleted:[],brands:[],migration:false});
 if(!changes||typeof changes!=='object'||Array.isArray(changes))changes={};
 for(const [k,v] of Object.entries({added:[],updated:{},deleted:[],brands:[],migration:false})){
   if(!(k in changes)||Array.isArray(v)!==Array.isArray(changes[k]))changes[k]=v;
 }
 const roots=()=>api.getCategories();
 const slug=text=>String(text||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,32)||'custom';
 const uid=prefix=>prefix+'--'+Math.random().toString(36).slice(2,9);
 let map=new Map(),childrenIndex=new Map();
 let initialized=false;
 function saveTree(){try{localStorage.setItem(KEY,JSON.stringify(changes));}catch(e){console.warn('Tree storage error',e);api.toast('კატეგორიების შენახვის შეცდომა');}}
 function initRoots(){
   const existing=roots();
   const initializedBefore=!window.ShopEasyCatalogOnly&&localStorage.getItem(ROOT_FLAG)==='yes';
   let altered=false;
   // Migrate old cached category artwork once, including existing installations.
   const artworkVersion='se_category_artwork_v38';
   if(localStorage.getItem(artworkVersion)!=='yes'){
     const artworkIds=new Set(["appliances","art","automotive","baby","beauty","bicycles","books","construction","crafts","electronics","eyewear","fashion","fitness","gaming","garden","gifts","grocery","health","hobbies","home","household","industry","jewelry","kitchen","music","office","outdoor","party","pets","photo-video","school","seasonal","security","smart-home","textiles","tools","toys","travel","wellness"]);
     for(const cat of existing)if(artworkIds.has(cat[0])){
       const img='categories/v38/'+cat[0]+'.png';
       if(cat[2]!==img){cat[2]=img;altered=true;}
     }
     localStorage.setItem(artworkVersion,'yes');
   }
   for(const root of seed.roots){
     if(existing.some(cat=>cat[0]===root.id))continue;
     // Once seeded, a missing category was intentionally deleted in Admin.
     if(initializedBefore)continue;
     existing.push([root.id,root.title,root.image,true]);altered=true;
   }
   if(altered){api.setCategories(existing);try{localStorage.setItem('se_admin_categories',JSON.stringify(existing));}catch(e){console.warn(e);}}
   localStorage.setItem(ROOT_FLAG,'yes');
 }
 function rebuild(){
   const active=new Set(roots().map(r=>r[0]));
   map=new Map();
   for(const base of seed.nodes){
     if(!active.has(base.rootId)||changes.deleted.includes(base.id))continue;
     map.set(base.id,{...base,...(changes.updated[base.id]||{})});
   }
   for(const added of changes.added){
     if(!active.has(added.rootId)||changes.deleted.includes(added.id))continue;
     map.set(added.id,{...added,...(changes.updated[added.id]||{})});
   }
   for(const [id,n] of [...map])if(n.parentId!==n.rootId&&!map.has(n.parentId))map.delete(id);
   childrenIndex=new Map();
   for(const n of map.values()){
     if(!childrenIndex.has(n.parentId))childrenIndex.set(n.parentId,[]);
     childrenIndex.get(n.parentId).push(n);
   }
   for(const list of childrenIndex.values())list.sort((a,b)=>(Number(a.order??99999)-Number(b.order??99999))||a.title.localeCompare(b.title,'ka'));
   // Keep the intended seed order by default instead of locale sorting.
   for(const [parent,list] of childrenIndex){
     const positions=new Map(seed.nodes.filter(n=>n.parentId===parent).map((n,i)=>[n.id,i]));
     list.sort((a,b)=>(Number(a.order??positions.get(a.id)??10000)-Number(b.order??positions.get(b.id)??10000))||a.title.localeCompare(b.title,'ka'));
   }
 }
 function node(id){return map.get(id)||null;}
 function children(parentId){return (childrenIndex.get(parentId)||[]).filter(n=>n.enabled!==false);}
 function allChildren(parentId){return childrenIndex.get(parentId)||[];}
 function ancestors(id){
   const path=[];let n=node(id),seen=new Set();
   while(n&&!seen.has(n.id)){path.unshift(n);seen.add(n.id);n=node(n.parentId);}
   return path;
 }
 function isIn(id,ancestor){
   if(!ancestor)return true;
   if(id===ancestor)return true;
   let current=node(id);let count=0;
   while(current&&count++<15){
     if(current.parentId===ancestor)return true;
     if(current.parentId===current.rootId)break;
     current=node(current.parentId);
   }
   return false;
 }
 function leaf(cat,section,label='',segment=''){
   const find=arr=>arr.find(n=>n.title===label)||arr.find(n=>n.title.includes(label)&&label)||arr[0];
   let group=null;
   if(cat==='fashion'){
     const aud=children(cat).find(n=>n.id==='fashion--'+(segment||'unisex'))||children(cat)[0];
     group=children(aud?.id).find(n=>n.id.endsWith('--'+section))||children(aud?.id)[0];
   }else group=children(cat).find(n=>n.id===cat+'--'+section)||children(cat)[0];
   const options=children(group?.id);return (label?find(options):options[0])||group||children(cat)[0]||null;
 }
 function classify(p){
   if(!p||!p.category)return null;
   const cat=p.category,s=String(p.title||p.name||'').toLocaleLowerCase(),id=String(p.id||'').toLowerCase();
   if(cat==='fashion'){
     let audience=/women|woman|girl|კაბ|ქალის|ქალი|საზაფხულო კაბ/.test(id+' '+s)?'women':'unisex';
     if(/boy|ბიჭ/.test(s))audience='boys';
     if(/girl|გოგო/.test(s))audience='girls';
     let type='clothing',label='მაისურები';
     if(/sneaker|shoe|ფეხსაცმელ/.test(id+' '+s)){type='shoes';label='სპორტული ფეხსაცმელი';}
     else if(/bag|handbag|ჩანთ/.test(id+' '+s)){type='bags';label='ყოველდღიური ჩანთები';audience='women';}
     else if(/glass|სათვალ/.test(id+' '+s)){type='accessories';label='სათვალეები';}
     else if(/cap|ქუდ|კეპ/.test(id+' '+s)){type='accessories';label='ქუდები';}
     else if(/belt|ქამარ/.test(id+' '+s)){type='accessories';label='ქამრები';}
     else if(/jacket|ქურთუკ/.test(id+' '+s)){type='clothing';label='ქურთუკები';}
     else if(/hoodie|ჰუდ/.test(id+' '+s)){type='clothing';label='ჰუდები';}
     else if(/dress|კაბ/.test(id+' '+s)){type='clothing';label='კაბები';audience='women';}
     return leaf(cat,type,label,audience);
   }
   const schemes={
    electronics:[
      [/watch|საათ/i,'watches','სმარტ საათები'],
      [/earbud|tws|პატარა ყურსასმენ/i,'audio','უსადენო პატარა ყურსასმენები'],
      [/headphone|ყურსასმენ/i,'audio','ყურსასმენები Bluetooth'],
      [/speaker|დინამიკ/i,'audio','დინამიკები'],
      [/phone|სმარტფონ/i,'smartphones','სმარტფონები'],
      [/keyboard|კლავიატურ/i,'computers','კლავიატურები'],
      [/mouse|მაუს/i,'computers','მაუსები'],
      [/monitor|მონიტორ/i,'computers','მონიტორები'],
      [/tablet|პლანშეტ/i,'tablets','პლანშეტები'],
      [/camera|კამერ/i,'computers','ვებკამერები'],
      [/power-bank|power bank/i,'power','Power Bank'],
      [/console|კონსოლ/i,'computers','დესკტოპ კომპიუტერები']
    ],
    home:[
      [/sofa|დივან/i,'furniture','დივნები'],[/armchair|სავარძელ/i,'furniture','სავარძლები'],
      [/lamp|სანათ/i,'lighting','ტორშერები'],[/shelf|თარო/i,'furniture','თაროები'],
      [/table|მაგიდა/i,'furniture','მაგიდები'],[/cushion|ბალიშ/i,'decor','დეკორატიული ბალიშები'],
      [/plant|მცენარ/i,'decor','ხელოვნური მცენარეები']
    ],
    beauty:[
      [/perfume|პარფიუმ/i,'fragrance','ქალის სუნამო'],[/brush|ფუნჯ/i,'makeup','ფუნჯები'],
      [/lipstick|ტუჩსაცხ/i,'makeup','ტუჩსაცხები'],[/cream|კრემ/i,'skincare','სახის კრემები'],
      [/serum|შრატ/i,'skincare','შრატები'],[/palette|პალიტრა/i,'makeup','ჩრდილების პალიტრები'],
      [/mirror|სარკე/i,'makeup','სარკეები']
    ],
    toys:[
      [/teddy|დათუნ/i,'soft','დათუნიები'],[/car|მანქან/i,'vehicles','მანქანები'],
      [/rocket|რაკეტ/i,'vehicles','რაკეტები'],[/blocks|კუბ/i,'building','კუბიკები'],
      [/horse|ცხენ/i,'vehicles','დისტანციური მანქანები'],[/gift|საჩუქრ/i,'educational','ლოგიკური სათამაშოები']
    ],
    fitness:[
      [/dumbbell|ჰანტელ/i,'weights','ჰანტელები'],[/kettlebell|გირა/i,'weights','გირები'],
      [/yoga|იოგ/i,'yoga','იოგას ხალიჩები'],[/ball|ბურთ/i,'yoga','სავარჯიშო ბურთები'],
      [/shaker|შეიკერ/i,'recovery','შეიკერები'],[/tape|ლენტ/i,'recovery','საზომი ლენტები']
    ],
    grocery:[
      [/fruit|ხილ/i,'produce','ხილი'],[/milk|რძ/i,'dairy','რძე'],
      [/vegetable|ბოსტნ/i,'produce','ბოსტნეული'],[/basket|კალათ/i,'pantry','ბაკალეა']
    ],
    tools:[
      [/wrench|გასაღებ/i,'hand','გასაღებები'],[/measure|რულეტ/i,'measure','რულეტები'],
      [/screw|სახრახნის/i,'hand','სახრახნისები'],[/toolbox|ყუთ/i,'sets','უნივერსალური ყუთები']
    ]
   };
   const found=(schemes[cat]||[]).find(([regex])=>regex.test(id+' '+s));
   return found?leaf(cat,found[1],found[2]):children(cat)[0]?(children(children(cat)[0].id)[0]||children(cat)[0]):null;
 }
 function brandById(id){return changes.brands.find(b=>b.id===id)||null;}
 function brands(nodeId){return changes.brands.filter(b=>b.nodeId===nodeId);}
 function ensureBrand(nodeId,name){
   let title=String(name||'სხვა').trim().slice(0,75)||'სხვა';
   let b=brands(nodeId).find(x=>x.title.toLocaleLowerCase()===title.toLocaleLowerCase());
   if(!b){b={id:uid('brand'),nodeId,subcategoryId:nodeId,categoryId:node(nodeId)?.rootId||'',title};changes.brands.push(b);}
   return b;
 }
 function getBrands(nodeId){
   const out=brands(nodeId);
   if(out.length)return out;
   if(!node(nodeId))return [];
   return [ensureBrand(nodeId,'სხვა')];
 }
 function linkProduct(p){
   if(!p||!p.category||!roots().some(r=>r[0]===p.category))return;
   let n=node(p.taxonomyNodeId)||node(p.subcategoryId);
   if(!n||n.rootId!==p.category)n=classify(p);
   if(!n)return;
   p.taxonomyNodeId=n.id;p.subcategoryId=n.id;
   const oldBrandName=String(p.brand||'სხვა').slice(0,75);
   let brand=brandById(p.brandId);
   if(!brand||brand.nodeId!==n.id)brand=ensureBrand(n.id,oldBrandName);
   p.brandId=brand.id;p.brand=brand.title;
   p.name=p.title||p.name||'პროდუქტი';p.title=p.name;
   p.sku=p.sku||p.id;
   if(!Array.isArray(p.images)||!p.images.length)p.images=[p.image].filter(Boolean);
   if(!p.status)p.status='active';
 }
 function migrateOld(){
   if(changes.migration)return;
   const v2=load('se_catalog_taxonomy_v2',null);
   if(v2&&Array.isArray(v2.subs)){
     const known={
       electronics:'phones audio watches computers cameras gaming other',
       fashion:'clothing shoes bags accessories other',
       home:'furniture lighting decor plants other',
       beauty:'makeup skincare perfume beauty-tools other',
       fitness:'weights yoga accessories other',toys:'plush vehicles learning other',
       grocery:'fruit vegetables dairy bundles other',tools:'hand measurement sets other'
     };
     for(const sub of v2.subs){
       if(!sub?.id||!sub?.categoryId||!roots().some(c=>c[0]===sub.categoryId))continue;
       if((known[sub.categoryId]||'other').split(' ').some(key=>sub.id===sub.categoryId+'-'+key))continue;
       if(map.has(sub.id)||changes.added.some(n=>n.id===sub.id))continue;
       changes.added.push({id:sub.id,parentId:sub.categoryId,rootId:sub.categoryId,title:sub.title||'სხვა',
         image:roots().find(c=>c[0]===sub.categoryId)?.[2]||'',origin:'legacy'});
     }
   }
   changes.migration=true;rebuild();saveTree();
 }
 function migrateOldBrands(){
   if(changes.legacyBrandsMigrated)return;
   const oldTree=load('se_catalog_taxonomy_v2',null);
   if(Array.isArray(oldTree?.brands)){
     for(const original of oldTree.brands){
       if(!original?.title||!original.categoryId)continue;
       let n=node(original.subcategoryId);
       if(!n){
         const cat=original.categoryId,oldSub=String(original.subcategoryId||'');
         const section=oldSub.startsWith(cat+'-')?oldSub.slice(cat.length+1):'';
         n=cat==='fashion'?node('fashion--unisex--'+section):node(cat+'--'+section);
       }
       if(!n||n.rootId!==original.categoryId)continue;
       ensureBrand(n.id,original.title);
     }
   }
   changes.legacyBrandsMigrated=true;saveTree();
 }
 function attachCatalog(){
   if(state.p8)state.p8.sellerProducts=state.items;
   try{localStorage.setItem('se_admin_catalog_products',JSON.stringify(state.items));saveTree();}
   catch(e){console.warn('Catalog persistence error',e);api.toast('კატალოგის ლოკალური შენახვის შეცდომა');}
 }
 function hydrate(){
   initRoots();rebuild();if(seed.version!==4){migrateOld();migrateOldBrands();}
   for(const c of roots()){
     if(!allChildren(c[0]).length){
       // A merchant-created category starts with an editable 'Other' section.
       const add={id:uid(c[0]+'--other'),parentId:c[0],rootId:c[0],title:'სხვა',image:c[2]||''};
       changes.added.push(add);
     }
   }
   rebuild();
   for(const p of state.items)linkProduct(p);
   initialized=true;attachCatalog();
   return true;
 }
 function productCount(nId){
   return state.items.filter(p=>p&&p.status!=='draft'&&isIn(p.taxonomyNodeId,nId)).length;
 }
 function visible(p){return p&&p.status!=='draft'&&roots().some(c=>c[0]===p.category&&c[3]!==false);}
 function imageFor(n){
   if(!n)return roots()[0]?.[2]||'shopping-bags.png';
   if(n.id===n.rootId)return roots().find(c=>c[0]===n.id)?.[2]||n.image||'shopping-bags.png';
   const custom=changes.updated[n.id]?.image||changes.added.find(x=>x.id===n.id)?.image;
   if(custom)return custom;
   const first=state.items.find(p=>visible(p)&&p.taxonomyNodeId===n.id&&p.image)||state.items.find(p=>visible(p)&&isIn(p.taxonomyNodeId,n.id)&&p.image);
   if(first)return first.image;
   if(n.image&&!roots().some(c=>c[2]===n.image))return n.image;
   const title=n.title||'';
   const patterns=[
     [/ფეხსაცმელ|ბოტ|სანდლ|ჩუსტ/i,'catalog/purple-sneakers-1.png'],
     [/ჩანთ|ზურგჩანთ/i,'catalog/golden-handbag-1.png'],
     [/პარფიუმ|სუნამო/i,'catalog/perfume-violet-1.png'],
     [/კაბ|ქალი/i,'catalog/sundress-1.png'],
     [/კაცი|ჯინს|ქურთუკ/i,'catalog/denim-jacket-1.png'],
     [/ყურსასმენ|აუდიო/i,'headphones-purple.png'],
     [/საათ/i,'watch-yellow.png'],
     [/მაკიაჟ|კოსმეტ/i,'cosmetics.png'],
     [/ავეჯ|დივან/i,'sofa.png'],
     [/სათამაშო|ბავშვ/i,'teddy.png'],
     [/საკვებ|სურსათ/i,'catalog/family-grocery-basket-1.png'],
     [/ინსტრუმენტ|იარაღ/i,'catalog/toolbox-kit-1.png']
   ];
   const parent=node(n.parentId);return patterns.find(([rex])=>rex.test(title))?.[1]||(parent?imageFor(parent):null)||roots().find(c=>c[0]===n.rootId)?.[2]||'shopping-bags.png';
 }
 function updateNode(id,attrs){
   if(!node(id))return false;
   changes.updated[id]={...(changes.updated[id]||{}),...attrs};
   rebuild();saveTree();return true;
 }
 function createNode(parent,title,image=''){
   const root=roots().find(c=>c[0]===parent);
   const p=root?null:node(parent);
   if(!root&&!p)throw Error('მშობელი კატეგორია არ მოიძებნა');
   const depth=p?ancestors(p.id).length:0;
   if(depth>=8)throw Error('მაქსიმალური სიღრმე არის 8 დონე');
   const n={id:uid((p?.rootId||parent)+'--n'),parentId:parent,rootId:p?.rootId||parent,
     title:String(title||'').trim().slice(0,70),image,order:allChildren(parent).length,origin:'merchant'};
   if(!n.title)throw Error('შეიყვანე სახელი');
   changes.added.push(n);rebuild();saveTree();return n;
 }
 function removeNode(id){
   const n=node(id);if(!n)return false;
   const ids=[...map.values()].filter(x=>x.id===id||isIn(x.id,id)).map(x=>x.id),set=new Set(ids);
   const replacement=node(n.parentId)?.id||children(n.rootId).find(x=>!set.has(x.id))?.id||null;
   if(!replacement)return false;
   for(const p of state.items)if(set.has(p.taxonomyNodeId)){
     p.taxonomyNodeId=replacement;p.subcategoryId=replacement;p.brandId='';
     linkProduct(p);
   }
   changes.added=changes.added.filter(x=>!set.has(x.id));
   for(const removed of ids)if(!changes.deleted.includes(removed))changes.deleted.push(removed);
   changes.brands=changes.brands.filter(b=>!set.has(b.nodeId));
   rebuild();attachCatalog();return true;
 }
 function createBrand(nodeId,title){
   if(!node(nodeId))throw Error('აირჩიე ქვეკატეგორია');
   const exists=brands(nodeId).find(b=>b.title.toLocaleLowerCase()===String(title).trim().toLocaleLowerCase());
   if(exists)return exists;
   const b=ensureBrand(nodeId,title);saveTree();return b;
 }
 function editBrand(id,title){
   const b=brandById(id);if(!b)return false;
   b.title=String(title||'').trim().slice(0,75);if(!b.title)return false;
   state.items.filter(p=>p.brandId===id).forEach(p=>{p.brand=b.title;});
   attachCatalog();return true;
 }
 function deleteBrand(id){
   const b=brandById(id);if(!b)return false;
   changes.brands=changes.brands.filter(v=>v.id!==id);
   for(const p of state.items)if(p.brandId===id){p.brand='სხვა';p.brandId='';linkProduct(p);}
   attachCatalog();return true;
 }
 function categoryChanged(){rebuild();for(const p of state.items)linkProduct(p);attachCatalog();}
 function countNodes(){return map.size;}
 // Preserve the v2 public hooks for previous admin and banner modules.
 const extensions={hydrate,linkProduct,getSubcategories:cat=>children(cat),getBrands,
   syncProducts:()=>{for(const p of state.items)linkProduct(p);attachCatalog();},
   persistProductChanges:()=>{for(const p of state.items)linkProduct(p);attachCatalog();},
   taxonomyChange:categoryChanged,
   categoryOptions:cat=>children(cat),brandOptions:getBrands,
   getNode:node,getChildren:children,getAllChildren:allChildren,getPath:ancestors,getTree:()=>[...map.values()],
   setBrowse:(cat,nId='',bId='')=>window.ShopEasyTree?.setBrowse?.(cat,nId,bId)
 };
 Object.assign(old,extensions);
 Object.assign(api,{hydrate,linkProduct,getSubcategories:extensions.getSubcategories,
   getBrands,getTaxonomy:()=>({subs:[...map.values()].map(n=>({...n,categoryId:n.rootId,subcategoryId:n.parentId})),brands:changes.brands}),
   syncProducts:extensions.syncProducts});
 const tree={
   ...extensions,saveTree,node,children,allChildren,ancestors,isIn,roots,imageFor,productCount,visible,
   brands,brandById,createBrand,editBrand,deleteBrand,createNode,updateNode,removeNode,
   countNodes,changes,initRoots,
   formFields:null,setBrowse:null,modal:null
 };
 let assignedCategoryBrands=new Map();
 tree.assignedBrands=id=>assignedCategoryBrands.get(id)||[];
 tree.applyLocalTaxonomy=(rows,links=[])=>{
   if(!Array.isArray(rows))return;
   api.setCategories(rows.filter(n=>!n.parent_id).map(n=>[n.id,n.title,n.image,n.enabled]));
   seed.roots=[];seed.nodes=rows.filter(n=>n.parent_id).map(n=>({id:n.id,parentId:n.parent_id,rootId:n.root_id,title:n.title,image:n.image,enabled:n.enabled,order:n.position}));
   changes.added=[];changes.updated={};changes.deleted=[];changes.brands=[];rebuild();
   assignedCategoryBrands=new Map();
   for(const link of Array.isArray(links)?links:[]){
    if(!link||typeof link.categoryId!=='string'||typeof link.name!=='string'||!link.name.trim()||!/^\d+$/.test(String(link.id)))continue;
    const entries=assignedCategoryBrands.get(link.categoryId)||[];
    entries.push({id:String(link.id),title:link.name});assignedCategoryBrands.set(link.categoryId,entries);
   }
   for(const p of state.items)linkProduct(p);
 };
 window.ShopEasyTree=tree;
 initRoots();rebuild();if(!window.ShopEasyCatalogOnly){migrateOld();migrateOldBrands();}
 if(state.items.length)hydrate();
})();
