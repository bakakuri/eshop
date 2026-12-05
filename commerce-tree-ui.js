/* ShopEasy v3 hierarchical visual navigation + admin tree manager. */
(() => {
 'use strict';
 const tree=window.ShopEasyTree,api=window.ShopEasyStudio,media=window.ShopEasyMedia;
 if(!tree||!api)return;
 const {views,state,safe,render,referenceCompactHeading,photo,categoryArtwork,referenceProductCard}=api;
 const pound=api.pound;
 let adminRoot=tree.roots()[0]?.[0]||'electronics',adminFocus='',editor=null,adminSearch='';
 const option=(rows,selected)=>rows.map(([id,text])=>'<option value="'+safe(id)+'" '+(id===selected?'selected':'')+'>'+safe(text)+'</option>').join('');
 const rootCat=id=>tree.roots().find(c=>c[0]===id);
 const titleOf=id=>tree.node(id)?.title||rootCat(id)?.[1]||'კატეგორია';
 const fullPath=n=>n?tree.ancestors(n):[];
 const label=(index)=>['განყოფილება','ქვეკატეგორია','პროდუქტის ტიპი','დამატებითი დონე'][Math.min(index,3)];
 const browseParams=()=>new URLSearchParams(location.hash.split('?').slice(1).join('?'));
 function getBrowse(){
   const params=browseParams();
   const fromUrl=params.get('cat');
   const cat=tree.roots().find(c=>c[0]===fromUrl&&c[3]!==false)?.[0]||
     tree.roots().find(c=>c[0]===state.category&&c[3]!==false)?.[0]||
     tree.roots().find(c=>c[3]!==false)?.[0]||'electronics';
   let id=params.get('node')||'';
   if(!tree.node(id)||tree.node(id).rootId!==cat||tree.ancestors(id).some(n=>n.enabled===false))id='';
   let brand=params.get('brand')||'';
   if(!tree.brands(id).some(x=>x.id===brand))brand='';
   return {cat,id,brand};
 }
 function setBrowse(cat,id='',brand=''){
   if(!rootCat(cat))return;
   if(id&&(!tree.node(id)||tree.node(id).rootId!==cat))id='';
   if(brand&&!tree.brands(id).some(b=>b.id===brand))brand='';
   state.category=cat;state.query='';state.discounted=false;
   const q=new URLSearchParams({cat});
   if(id)q.set('node',id);
   if(brand)q.set('brand',brand);
   api.go('browse-category?'+q);
 }
 tree.setBrowse=setBrowse;
 function productRows(cat,nodeId,brandId){
   return state.items.filter(p=>tree.visible(p)&&p.status!=='archived'&&p.category===cat&&(!nodeId||tree.isIn(p.taxonomyNodeId,nodeId))&&(!brandId||p.brandId===brandId)&&!tree.ancestors(p.taxonomyNodeId).some(n=>n.enabled===false));
 }
 const cleanPrice=value=>value!==null&&/^\d{1,8}(?:\.\d{1,2})?$/.test(String(value))?Number(value):null;
 const brandKey=p=>String(p.brand??'').trim().normalize('NFC').toLocaleLowerCase('ka');
 const facetName=value=>String(value??'').trim().normalize('NFKC').toLocaleLowerCase('ka').replace(/[^a-z0-9ა-ჰ]+/g,'');
 const facetTypes=[
   ['size','ზომა',['size','sizes','clothing size','shoe size','ზომა','ზომები','ტანსაცმლის ზომა','ფეხსაცმლის ზომა']],
   ['color','ფერი',['color','colors','colour','colours','tone','finish','ფერი','ფერები']],
   ['memory','მეხსიერება',['memory','storage','storage size','storage capacity','internal storage','rom','ssd size','მეხსიერება','მეხსიერების მოცულობა','შიდა მეხსიერება','საცავი','დისკის მოცულობა']],
   ['battery','ბატარეა',['battery','battery capacity','battery mah','battery life','ბატარეა','ბატარეის ტევადობა','ბატარეის მოცულობა','ელემენტის ტევადობა']],
   ['ram','ოპერატიული მეხსიერება',['ram','ram capacity','operating memory','ოპერატიული მეხსიერება','ოპერატიული']],
   ['material','მასალა',['material','materials','fabric','მასალა','ქსოვილი']],
   ['capacity','მოცულობა',['capacity','volume','მოცულობა','ტევადობა']],
   ['screen','ეკრანის დიაგონალი',['screen size','display size','screen diagonal','ეკრანის ზომა','ეკრანის დიაგონალი','დიაგონალი']],
   ['connection','კავშირი',['connectivity','connection','connection type','კავშირი','კავშირის ტიპი','დაკავშირება']],
   ['warranty','გარანტია',['warranty','warranty period','გარანტია','გარანტიის ვადა']],
   ['age','ასაკი',['age','age range','recommended age','ასაკი','ასაკობრივი ჯგუფი']],
   ['weight','წონა',['weight','product weight','weight grams','წონა','წონა გრამი']],
   ['condition','მდგომარეობა',['condition','მდგომარეობა']]
 ];
 const facetPriority={
   fashion:['size','color','material'], electronics:['memory','battery','ram','screen','connection','warranty','color'],
   home:['material','size','color'], textiles:['material','size','color'], toys:['age','material'], baby:['age','size','material'],
   beauty:['capacity','color'], fitness:['weight','size','material'], appliances:['capacity','warranty','color']
 };
 const facetByAlias=new Map(facetTypes.flatMap(([key,,aliases])=>[key,...aliases].map(name=>[facetName(name),key])));
 const facetLabel=new Map(facetTypes.map(([key,label])=>[key,label]));
 const cleanFacetText=value=>typeof value==='number'&&Number.isFinite(value)||typeof value==='string'?
   String(value).normalize('NFKC').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,100):'';
 const facetValue=(value,key)=>{
   const text=cleanFacetText(value).toLocaleLowerCase('ka');
   if(key==='condition')return window.ShopEasyCatalogUpgrades?.condition(value)||text;
   if(key==='battery')return text.replace(/\s*(მაჰ|mah)$/, 'mah');
   return key==='memory'||key==='ram'?text.replace(/\s*(გბ|ტბ|მბ)$/,(_,unit)=>({გბ:'gb',ტბ:'tb',მბ:'mb'})[unit]).replace(/\s+(gb|tb|mb)$/,'$1'):text;
 };
 const facetSort={default:'ნაგულისხმევი',low:'ფასი: ზრდადობით',high:'ფასი: კლებადობით'};
 const sortKey=value=>Object.hasOwn(facetSort,value)?value:'default';
 function facetProfile(p){
   const fixed=new Map(),groups=new Map();
   const add=(name,value)=>{
     const key=facetByAlias.get(facetName(name));if(!key)return;
     for(const raw of Array.isArray(value)?value:[value]){
       const id=facetValue(raw,key),title=key==='condition'?id:cleanFacetText(raw);
       if(id){if(!fixed.has(key))fixed.set(key,new Map());fixed.get(key).set(id,title);}
     }
   };
   for(const [name,value] of Object.entries(p.specifications||{}))add(name,value);
   if(Number(p.weightGrams)>0)add('weight',p.weightGrams+' გ');
   if(p.condition)add('condition',p.condition);
   for(const g of Array.isArray(p.optionGroups)?p.optionGroups:[]){
     const key=facetByAlias.get(facetName(g?.label))||facetByAlias.get(facetName(g?.id));
     if(!key||!g?.id||!Array.isArray(g.values))continue;
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key).push(g);
   }
   return {fixed,groups};
 }
 function facetCatalog(rows,cat){
   const profiles=new Map(),values=new Map();
   const collect=(key,id,title)=>{
     if(!id)return;
     if(!values.has(key))values.set(key,new Map());
     if(!values.get(key).has(id))values.get(key).set(id,title);
   };
   for(const p of rows){
     const profile=facetProfile(p);
     profiles.set(p,profile);
     for(const [key,items] of profile.fixed)if(!profile.groups.has(key))
       for(const [id,title] of items)collect(key,id,title);
     const offers=Array.isArray(p.variants)&&p.variants.length?p.variants:null;
     for(const [key,groups] of profile.groups)for(const g of groups)
       for(const raw of offers?offers.map(v=>v?.options?.[g.id]):g.values)
         if(g.values.includes(raw))collect(key,facetValue(raw,key),cleanFacetText(raw));
   }
   const order=[...new Set([...(facetPriority[cat]||[]),...facetTypes.map(x=>x[0])])];
   const options=order.filter(key=>values.has(key)).slice(0,8).map(key=>({
     key,title:facetLabel.get(key),values:[...values.get(key)].sort((a,b)=>a[1].localeCompare(b[1],'ka',{numeric:true}))
   }));
   return {profiles,options};
 }
 function currentFilters(options=[],q=browseParams()){
   const selected=options.flatMap(({key,values})=>{
     const id=facetValue(q.get('facet-'+key),key);
     return values.some(([value])=>id===value)?[[key,id]]:[];
   });
   return {search:String(q.get('q')||'').trim().slice(0,100),brand:String(q.get('filterBrand')||'').slice(0,100),
     min:cleanPrice(q.get('minPrice')),max:cleanPrice(q.get('maxPrice')),stock:q.get('inStock')==='1',
     under:q.get('under100')==='1',pickup:q.get('pickup')==='1',selected,sort:sortKey(q.get('sort'))};
 }
 function updateFilters(values,{reset=false}={}){
   const q=browseParams(),{cat,id}=getBrowse();
   q.set('cat',cat);
   if(id)q.set('node',id);else q.delete('node');
   for(const name of ['q','filterBrand','minPrice','maxPrice','inStock','under100','pickup','sort',...facetTypes.map(([key])=>'facet-'+key)]){
     const v=values[name];
     if(reset&&name!=='sort'||v===null||v==='')q.delete(name);
     else if(v!==undefined)q.set(name,String(v));
   }
   if(reset||values.filterBrand!==undefined)q.delete('brand');
   api.go('browse-category?'+q);
 }
 function filterProducts(rows,f,profiles){
   const search=f.search.normalize('NFC').toLocaleLowerCase('ka'),matched=[];
   for(const p of rows){
     if(f.brand&&brandKey(p)!==f.brand||f.pickup&&p.pickupAvailable!==true||f.under&&p.currency!=='GEL')continue;
     const engine=window.ShopEasyPublicStore&&window.ShopEasyCatalogUpgrades;
     const relevance=search?(engine?engine.rank(p,search):[p.title,p.name,p.brand,p.sku].filter(Boolean).join(' ').normalize('NFC').toLocaleLowerCase('ka').includes(search)?1:-1):0;
     if(relevance<0)continue;
     const profile=profiles.get(p),optionMatches=f.selected.filter(([key])=>profile.groups.has(key));
     if(f.selected.some(([key,val])=>!profile.groups.has(key)&&!profile.fixed.get(key)?.has(val)))continue;
     const hasVariants=Array.isArray(p.variants)&&p.variants.length,offers=hasVariants?p.variants:[p];
     const prices=[];
     for(const offer of offers){
       const rawPrice=offer.price??p.price,price=Number(rawPrice);
       const available=Number(p.stock)>0&&Number(offer.stock)>0;
       if(f.stock&&!available||f.under&&(!Number.isFinite(price)||rawPrice===null||rawPrice===''||price>=100)||f.min!==null&&(!Number.isFinite(price)||rawPrice===null||rawPrice===''||price<f.min)||
         f.max!==null&&(!Number.isFinite(price)||rawPrice===null||rawPrice===''||price>f.max))continue;
       if(!optionMatches.every(([key,val])=>profile.groups.get(key).some(g=>{
         const choices=hasVariants?[offer.options?.[g.id]]:g.values;
         return choices.some(raw=>g.values.includes(raw)&&facetValue(raw,key)===val&&
           (!f.stock||window.ShopVariants.valueStock(p,g,raw)>0));
       })))continue;
       prices.push(Number.isFinite(price)?price:Infinity);
     }
     if(prices.length)matched.push({product:p,price:Math.min(...prices),relevance});
   }
   if(f.sort!=='default')matched.sort((a,b)=>f.sort==='low'?a.price-b.price:b.price-a.price);
   else if(search)matched.sort((a,b)=>b.relevance-a.relevance);
   return matched.map(row=>row.product);
 }
 function categorySearch(f,label){
   return '<form id="seCategorySearch" class="se-category-search" role="search" aria-label="ამ კატეგორიაში ძიება">'+
     '<input type="search" id="seCategoryQuery" name="q" maxlength="100" placeholder="მოძებნე ამ კატეგორიაში" aria-label="'+safe(label)+' — პროდუქტის ძიება" value="'+safe(f.search)+'">'+
     '<button type="submit" class="se-category-button">ძებნა</button></form>';
 }
 const globalQuickFilters=(rows,f)=>{
   if(!window.ShopEasyPublicStore)return '';
   return '<div class="se-catalog-quick" role="group" aria-label="სწრაფი ფილტრები">'+
    [[rows.some(p=>p.currency==='GEL')||f.under,'under100','100 ₾-ზე ნაკლები',f.under],
     [true,'inStock','მარაგშია',f.stock],[true,'pickup','ადგილზე გატანა',f.pickup]]
     .filter(([visible])=>visible).map(([,key,caption,active])=>'<button type="button" class="se-category-button secondary" aria-pressed="'+active+'" data-catalog-global="'+key+'">'+caption+'</button>').join('')+'</div>';
 };
 function filtersPanel(rows,f,legacyLabel,facets){
   const options=new Map();
   for(const p of rows){
     const key=brandKey(p);
     if(key&&!options.has(key))options.set(key,String(p.brand).trim());
   }
   if(f.brand&&!options.has(f.brand))options.set(f.brand,legacyLabel||f.brand);
   const brands=[...options].sort((a,b)=>a[1].localeCompare(b[1],'ka'));
   const total=Number(!!f.brand)+Number(f.min!==null||f.max!==null)+Number(f.stock)+Number(f.under)+Number(f.pickup)+f.selected.length;
   const prior=document.querySelector('#seCatalogFilters');
   const path=browseParams(),scope=[path.get('cat'),path.get('node')].join('/');
   const open=prior?.dataset.scope===scope?prior.open:total>0||f.sort!=='default';
   return '<details id="seCatalogFilters" class="se-catalog-filters" data-scope="'+safe(scope)+'"'+(open?' open':'')+'><summary>ფილტრები'+(total?' <span>'+total+'</span>':'')+'</summary>'+
     '<form id="seCatalogFilterForm"><label for="seCatalogBrand">ბრენდი</label><select name="brand" id="seCatalogBrand">'+option([['','ყველა ბრენდი'],...brands],f.brand)+'</select>'+
     '<fieldset><legend>ფასი ('+(api.state.catalogCurrency==='GEL'?'₾':'£')+')</legend><div class="se-catalog-price">'+
     '<label>მინიმუმი<input id="seCatalogMin" name="min" type="number" inputmode="decimal" min="0" max="99999999" step="0.01" value="'+safe(f.min??'')+'"></label>'+
     '<label>მაქსიმუმი<input id="seCatalogMax" name="max" type="number" inputmode="decimal" min="0" max="99999999" step="0.01" value="'+safe(f.max??'')+'"></label></div></fieldset>'+
     '<p class="se-catalog-filter-hint">ფასი შეიძლება პროდუქტის ვარიანტის მიხედვით იცვლებოდეს.</p>'+
     (facets.length?'<fieldset class="se-catalog-facets"><legend>მახასიათებლები</legend><div class="se-catalog-price">'+facets.map(({key,title,values})=>
        '<label>'+safe(title)+'<select name="facet-'+key+'">'+option([['','ყველა'],...values],new Map(f.selected).get(key)||'')+'</select></label>').join('')+'</div></fieldset>':'')+
     '<label for="seCatalogSort">დალაგება</label><select name="sort" id="seCatalogSort">'+option(Object.entries(facetSort),f.sort)+'</select>'+
     '<label class="se-catalog-stock"><input type="checkbox" name="stock"'+(f.stock?' checked':'')+'> მხოლოდ მარაგში</label>'+
     (window.ShopEasyPublicStore?'<label class="se-catalog-stock"><input type="checkbox" name="pickup"'+(f.pickup?' checked':'')+'> ადგილზე გატანა</label>':'')+
     '<div class="se-catalog-filter-actions"><button type="submit" class="se-category-button">გამოყენება</button><button type="button" class="se-category-button secondary" data-act="tree-filter-reset">გასუფთავება</button></div></form></details>';
 }
 function activeFilterOptions(f,facets,legacyBrand=''){
   const criteria=[
    ['q',f.search?'ძიება: '+f.search:''],
    ['filterBrand',f.brand?'ბრენდი: '+(legacyBrand||f.brand):''],
    ['minPrice',f.min!==null?'მინ. ფასი: '+f.min:''],
    ['maxPrice',f.max!==null?'მაქს. ფასი: '+f.max:''],
    ['inStock',f.stock?'მარაგშია':''],
    ['under100',f.under?'100 ₾-ზე ნაკლები':''],
    ['pickup',f.pickup?'ადგილზე გატანა':''],
    ...f.selected.map(([key,value])=>['facet-'+key,(facetLabel.get(key)||key)+': '+(facets.find(x=>x.key===key)?.values.find(x=>x[0]===value)?.[1]||value)])
   ];
   return criteria.filter(([,label])=>label);
 }
 function removableFilters(criteria,scope){
   if(!criteria.length)return '';
   return '<div class="se-empty-filters" role="group" aria-label="მოქმედი ფილტრები">'+criteria.map(([key,label])=>
    '<button type="button" class="se-category-button secondary" data-act="'+scope+':'+safe(key)+'" aria-label="'+safe('მოშორება: '+label)+'">'+safe(label)+' <b aria-hidden="true">×</b></button>').join('')+'</div>';
 }
 function filteredResults(items,total,filters){
   if(items.length)return '<div class="ref-product-grid">'+items.map((p,i)=>referenceProductCard(p,i)).join('')+'</div>';
   const action=(act,label)=>'<button type="button" class="se-category-button" data-act="'+act+'">'+label+'</button>';
   if(state.catalogStatus==='unavailable')return '<div class="tree-empty-products" role="status"><b>კატალოგთან კავშირი ვერ დამყარდა</b>'+action('tree-catalog-retry','ხელახლა ცდა')+'</div>';
   if(state.catalogStatus==='loading')return '<div class="tree-empty-products" role="status"><b>კატალოგი იტვირთება…</b></div>';
   if(total&&filters.length)return '<div class="tree-empty-products"><b>შესაბამისი პროდუქტები ვერ მოიძებნა</b><small>მოხსენი ერთი პირობა და დანარჩენი შენარჩუნდება.</small>'+removableFilters(filters,'tree-filter-remove')+action('tree-filter-reset','ძიებისა და ფილტრების გასუფთავება')+'</div>';
   return '<div class="tree-empty-products">'+photo('shopping-bags.png')+'<b>პროდუქტები მალე დაემატება</b><small>მანამდე შეგიძლია სხვა კატეგორია დაათვალიერო.</small>'+action('route:categories','კატეგორიების ნახვა')+'</div>';
 }
 const count=n=>window.ShopEasyPublicStore?productRows(n.rootId,n.id,'').length:tree.productCount(n.id);
 const rootImage=id=>rootCat(id)?.[2]||'';
 const artFor=n=>tree.imageFor(n);
 const cardFor=n=>api.referenceCategoryRailCard({id:n.id,title:n.title,image:artFor(n),action:'tree-open:'+n.id,
   products:count(n),children:tree.children(n.id).length});
 function openAll(kind='categories'){
   const {cat,id}=getBrowse();
   const q=new URLSearchParams({cat,kind:kind==='brands'?'brands':'categories'});
   if(id)q.set('node',id);
   api.go('tree-all?'+q);
 }
 function allCard(n,kind,index){
   const brand=kind==='brands';
   const amount=brand?state.items.filter(p=>tree.visible(p)&&p.brandId===n.id).length:count(n);
   const img=brand?(state.items.find(p=>tree.visible(p)&&p.brandId===n.id)?.image||artFor(tree.node(getBrowse().id)||{rootId:getBrowse().cat,id:getBrowse().cat})):artFor(n);
   return '<button type="button" class="ref-bigcategory tree-all-card" style="--ref-delay:'+Math.min(index*35,280)+'ms" data-act="'+(brand?'tree-brand:':'tree-open:')+safe(n.id)+'" aria-label="'+safe(n.title)+', '+amount+' პროდუქტი">'+
     '<span class="ref-category-visual" aria-hidden="true">'+(brand?photo(img||'category-placeholder.png','ref-category-art','loading="lazy" decoding="async"'):categoryArtwork(img,'ref-category-art'))+'</span>'+
     '<b>'+safe(n.title)+'</b><i aria-hidden="true">→</i></button>';
 }
 function allView(){
   const {cat,id}=getBrowse(),root=rootCat(cat),current=tree.node(id);
   state.category=cat;
   const kind=new URLSearchParams(location.hash.split('?')[1]||'').get('kind')==='brands'?'brands':'categories';
   const rows=kind==='brands'&&id?tree.getBrands(id):kind==='brands'?[]:tree.children(id||cat);
   const heading=kind==='brands'?'ბრენდები':'ქვეკატეგორიები';
   const path=[root?.[1],...fullPath(id).map(n=>n.title)].filter(Boolean);
   return '<main class="screen has-nav ref-screen ref-categories tree-all-screen">'+
     referenceCompactHeading(heading,'browse-category').replace('data-act="back:browse-category"','data-act="tree-all-back"')+
     '<div class="tree-all-context"><b>'+safe(current?.title||root?.[1]||heading)+'</b><small>'+safe(path.join(' › '))+'</small></div>'+
     (rows.length?'<div class="ref-bigcategory-grid tree-all-grid">'+rows.map((n,i)=>allCard(n,kind,i)).join('')+'</div>':
       '<div class="tree-empty-products">'+photo('shopping-bags.png')+'<b>ამ დონეზე ჩამონათვალი ჯერ ცარიელია</b></div>')+'</main>';
 }
 const seeAll=kind=>'<button type="button" class="tree-see-all" data-act="tree-see-all:'+kind+'">ყველას ნახვა <span aria-hidden="true">›</span></button>';
 function browse(){
   const {cat,id,brand}=getBrowse(),root=rootCat(cat),current=tree.node(id);
   if(root&&state.catalogStatus==='ready')window.ShopEasyGrowth?.remember('categories',id||cat);
   state.category=cat;
   const children=tree.children(id||cat),path=fullPath(id),base=productRows(cat,id,''),facets=facetCatalog(base,cat),f=currentFilters(facets.options);
   const legacyBrand=brand?tree.brands(id).find(b=>String(b.id)===brand):null;
   if(!f.brand&&legacyBrand)f.brand=String(legacyBrand.title).normalize('NFC').toLocaleLowerCase('ka');
   const items=filterProducts(base,f,facets.profiles);
   const activeFilters=activeFilterOptions(f,facets.options,legacyBrand?.title);
   const trail=[{id:'',title:root?.[1]||cat},...path.map(n=>({id:n.id,title:n.title}))];
   const categoryArt=artFor(current||{rootId:cat,title:root?.[1],image:rootImage(cat),id:cat});
   const hasChildren=children.length>0;
   const assigned=hasChildren?[]:(tree.assignedBrands?.(id||cat)||[]);
   const assignedButtons=assigned.length?'<section aria-label="ამ კატეგორიის ბრენდები"><div class="tree-level-head"><h2>ბრენდები</h2></div><div class="tree-breadcrumb">'+assigned.map(b=>{
     const selected=f.brand===brandKey({brand:b.title});
     const logo=b.image?photo(b.image+(window.ShopEasyPublicStore?'?thumb=1':''),'tree-brand-logo','data-tree-brand-logo width="24" height="24" loading="lazy" decoding="async"'):'';
     return '<button type="button" class="tree-linked-brand'+(selected?' active':'')+'" aria-pressed="'+selected+'" data-act="tree-linked-brand:'+safe(b.id)+'">'+logo+safe(b.title)+'</button>';
   }).join('')+'</div></section>':'';
   const title=current?.title||root?.[1]||'კატეგორიები';
   const subtitle=hasChildren?'აირჩიე შემდეგი განყოფილება':base.length?'დაათვალიერე პროდუქცია':'კატალოგის განყოფილება';
   return '<main class="screen has-nav ref-screen commerce-browse tree-browse">'+
     referenceCompactHeading(title,'categories')+
     '<div class="tree-current-hero">'+categoryArtwork(categoryArt,'tree-current-art')+'<div>'+
       '<small>'+(path.length?'დონე '+path.length:'კატეგორია')+'</small>'+
       '<h2 role="presentation">'+safe(current?.title||root?.[1]||'კატეგორია')+'</h2>'+
       '<p>'+safe(subtitle)+'</p></div></div>'+
     '<div class="se-tree-controls">'+categorySearch(f,title)+
     ((state.catalogStatus==='ready'||base.length)?filtersPanel(base,f,legacyBrand?.title,facets.options):'')+'</div>'+
     '<nav class="tree-breadcrumb" aria-label="კატეგორიის დონეები">'+trail.map((v,i)=>
       '<button type="button" data-act="tree-crumb:'+safe(v.id||'root')+'"'+(i===trail.length-1?' class="active" aria-current="page"':'')+'>'+
       safe(v.title)+'</button>').join('<span aria-hidden="true">›</span>')+'</nav>'+
     (hasChildren?'<div class="tree-level-head"><h2>'+(id?'აირჩიე ქვეკატეგორია':'განყოფილებები')+'</h2>'+
       seeAll('categories')+'</div>'+api.referenceCategoryRail(children.map(cardFor),'სურათიანი ქვეკატეგორიები'):'')+
     assignedButtons+
     '<div class="tree-level-head tree-product-head"><h2>პროდუქტები</h2><span role="status">'+items.length+' პროდუქტი</span></div>'+
     filteredResults(items,base.length,activeFilters)+
     '</main>';
 }
 function resolveFormPath(p,cat){
   let target=tree.node(p?.taxonomyNodeId||p?.subcategoryId);
   if(target?.rootId!==cat)target=null;
   const list=target?tree.ancestors(target.id):[];
   let parent=cat,path=[];
   for(let depth=0;depth<8;depth++){
     const options=tree.children(parent);if(!options.length)break;
     const existing=list[depth],picked=existing&&options.some(n=>n.id===existing.id)?existing:options[0];
     path.push(picked);parent=picked.id;
   }
   return path;
 }
 function hierarchySelectors(cat,path){
   const levels=[];
   let parent=cat;
   for(let i=0;i<8;i++){
     const options=tree.children(parent);
     if(!options.length)break;
     const picked=path?.[i]&&options.some(n=>n.id===path[i].id)?path[i]:options[0];
     levels.push('<label class="tree-form-level"><span>'+label(i)+(i>2?' '+(i+1):'')+'</span>'+
       '<select name="tree-level-'+i+'" data-tree-level="'+i+'" required>'+
       option(options.map(n=>[n.id,n.title]),picked.id)+'</select></label>');
     parent=picked.id;
   }
   const final=levels.length?parent:'';
   const b=final?tree.getBrands(final):[];
   const brandSelected=b.find(x=>x.id===path?.productBrand)||b[0];
   return '<div class="tree-selector-cascade">'+levels.join('')+'</div>'+
     '<input type="hidden" name="subcategory" value="'+safe(final)+'">'+
     '<label class="tree-form-level tree-form-brand"><span>ბრენდი</span>'+
     '<select name="brandId" required>'+option(b.map(x=>[x.id,x.title]),brandSelected?.id)+'</select></label>'+
     '<small class="tree-form-helper">ბრენდის დამატება: ადმინისტრატორის პანელი → ქვეკატეგორიები და ბრენდები.</small>';
 }
 function formFields(p,catHint='electronics'){
   const cat=p?.category||catHint;
   const root=tree.roots().find(r=>r[0]===cat)?.[0]||tree.roots()[0]?.[0]||'electronics';
   const path=resolveFormPath(p,root);
   const last=path[path.length-1];
   const brand=p?.brandId&&tree.getBrands(last?.id).some(b=>b.id===p.brandId)?p.brandId:'';
   const fields=hierarchySelectors(root,Object.assign([...path],{productBrand:brand}));
   return '<div class="tree-product-fields" data-tree-product-fields>'+
     '<label class="tree-form-level"><span>კატეგორია</span><select name="category" required>'+
     option(tree.roots().map(c=>[c[0],c[1]]),root)+'</select></label>'+fields+'</div>';
 }
 function rebuildForm(form,stopDepth){
   const area=form.querySelector('[data-tree-product-fields]');if(!area)return;
   const cat=area.querySelector('select[name="category"]')?.value||tree.roots()[0]?.[0];
   const existing=[...area.querySelectorAll('select[data-tree-level]')].map(e=>tree.node(e.value)).filter(Boolean);
   const path=stopDepth>=0?existing.slice(0,stopDepth+1):[];
   const selected=area.querySelector('select[name="brandId"]')?.value;
   const chain=resolveFormPath({taxonomyNodeId:path[path.length-1]?.id},cat);
   const last=chain[chain.length-1];
   const current=selected&&tree.brands(last?.id).some(b=>b.id===selected)?selected:'';
   area.innerHTML=formFields({category:cat,taxonomyNodeId:last?.id,brandId:current},cat).replace(
     /^<div class="tree-product-fields" data-tree-product-fields>/,'').replace(/<\/div>$/,'');
 }
 function formChange(e){
   const area=e.target.closest('[data-tree-product-fields]');if(!area)return;
   if(e.target.name==='category')rebuildForm(area.closest('form'),-1);
   if(e.target.hasAttribute('data-tree-level'))rebuildForm(area.closest('form'),Number(e.target.dataset.treeLevel));
 }
 function adminView(){
   if(!rootCat(adminRoot))adminRoot=tree.roots()[0]?.[0]||'electronics';
   if(adminFocus&&!tree.node(adminFocus))adminFocus='';
   if(adminFocus&&tree.node(adminFocus).rootId!==adminRoot)adminFocus='';
   const curr=tree.node(adminFocus);
   const parent=adminFocus||adminRoot,childNodes=tree.allChildren(parent);
   const paths=[{id:'',title:titleOf(adminRoot)},...tree.ancestors(adminFocus).map(n=>({id:n.id,title:n.title}))];
   const find=adminSearch.toLocaleLowerCase();
   const matches=childNodes.filter(n=>(n.title+' '+n.id).toLocaleLowerCase().includes(find));
   const nav='<div class="tree-admin-navbar"><label>მთავარი კატეგორია<select id="treeAdminRoot">'+option(tree.roots().map(c=>[c[0],c[1]]),adminRoot)+'</select></label>'+
     '<button type="button" data-act="tree-admin-add:'+(parent)+'">＋ ქვეკატეგორია</button></div>'+
     '<div class="tree-admin-crumb">'+paths.map(n=>'<button type="button" data-act="tree-admin-crumb:'+(n.id||'root')+'">'+safe(n.title)+'</button>').join('<span>›</span>')+'</div>'+
     '<div class="tree-admin-metrics"><span><strong>'+tree.countNodes()+'</strong> დონე/კვანძი</span>'+
       '<span><strong>'+tree.roots().length+'</strong> კატეგორია</span>'+
       '<span><strong>'+state.items.length+'</strong> პროდუქტი</span></div>'+
     '<div class="tree-admin-search"><input type="search" id="treeAdminSearch" value="'+safe(adminSearch)+'" placeholder="მოძებნე მიმდინარე დონეზე..."></div>';
   const rows=matches.map(n=>'<article class="tree-admin-row">'+
     '<button class="tree-admin-open" data-act="tree-admin-open:'+safe(n.id)+'">'+categoryArtwork(tree.imageFor(n),'tree-admin-icon')+
     '<span><b>'+safe(n.title)+'</b><small>'+tree.allChildren(n.id).length+' ქვეკატეგორია · '+tree.productCount(n.id)+' პროდუქტი'+
     (n.enabled===false?' · დამალულია':'')+'</small></span><i>›</i></button>'+
     '<div class="tree-admin-actions"><button data-act="tree-admin-add:'+safe(n.id)+'">＋ შიგნით</button>'+
     '<button data-act="tree-admin-edit:'+safe(n.id)+'">შეცვლა</button>'+
     '<button class="danger" data-act="tree-admin-delete:'+safe(n.id)+'">წაშლა</button></div></article>').join('');
   const brands=adminFocus?tree.getBrands(adminFocus):[];
   const brandContent=adminFocus?'<section class="tree-admin-brands">'+
     '<div class="tree-level-head"><h2>ბრენდები</h2>'+
     '<button type="button" data-act="tree-admin-brand-new:'+safe(adminFocus)+'">＋ ახალი ბრენდი</button></div>'+
     '<div class="tree-admin-brand-list">'+brands.map(b=>'<div class="tree-admin-brand"><b>'+safe(b.title)+'</b>'+
       '<span><button data-act="tree-admin-brand-edit:'+safe(b.id)+'">✎ შეცვლა</button>'+
       '<button data-act="tree-admin-brand-delete:'+safe(b.id)+'" class="danger">წაშლა</button></span></div>').join('')+'</div></section>':'';
   const body='<section class="studio-hero small"><span class="studio-kicker">GLOBAL MARKETPLACE · TAXONOMY V3</span>'+
     '<h2>კატეგორიების სრული იერარქია</h2><p>შექმენი ნებისმიერი სიღრმის ქვეკატეგორიები და მიაბი ბრენდები. თითო კვანძს საკუთარი PNG ილუსტრაცია აქვს.</p>'+
     '<button type="button" class="studio-hero-button" data-act="route:admin-categories">მთავარი კატეგორიების მართვა →</button></section>'+
     nav+'<h2 class="studio-title">'+safe(curr?.title||titleOf(adminRoot))+' — შიდა განყოფილებები</h2>'+
     (matches.length?'<div class="tree-admin-list">'+rows+'</div>':
       '<p class="studio-note">ამ დონეზე ქვეკატეგორიები არ არის — დაამატე ახალი.</p>')+
     brandContent+'<p class="studio-note">ცვლილებები მხოლოდ ამ ბრაუზერში ინახება. არსებულ პროდუქტებს კატეგორიის წაშლისას არ ვშლით — მათ მშობელ განყოფილებაში გადავიტანთ.</p>';
   return api.p4Page('კატეგორიები და ბრენდები','მრავალდონიანი სავაჭრო კატალოგი', 'CATALOG / PRODUCT TAXONOMY',body,{admin:true});
 }
 function editorModal(){
   if(!editor)return '';
   const isBrand=editor.kind==='brand';
   const existing=isBrand?tree.brandById(editor.id):tree.node(editor.id);
   const parent=editor.parent||existing?.parentId||adminRoot;
   const form='<form id="treeAdminEditForm">'+
     '<label>დასახელება<input name="title" required maxlength="70" value="'+safe(existing?.title||'')+'" placeholder="'+(isBrand?'მაგ. Nike':'მაგ. ფეხსაცმელი')+'"></label>'+
     (!isBrand?media.fileField('სურათი — გამჭვირვალე PNG','image',existing?.image||'',false)+
     '<label>გამოჩენა<select name="enabled">'+option([['true','ჩანს'],['false','დამალულია']],String(existing?.enabled!==false))+'</select></label>':'')+
     '<div class="tree-edit-meta">მშობელი: <b>'+safe(titleOf(parent))+'</b></div>'+
     '<button type="submit" class="studio-save">შენახვა</button>'+
     '<button type="button" class="studio-cancel" data-act="tree-admin-cancel">დახურვა</button></form>';
   return '<div class="modal-backdrop tree-editor-mask" role="presentation"><div class="modal-sheet tree-editor-modal" role="dialog" aria-modal="true" aria-label="კატეგორიის მართვა">'+
      '<h2>'+(isBrand?'ბრენდი':existing?'ქვეკატეგორიის რედაქტირება':'ახალი ქვეკატეგორია')+'</h2>'+
      '<p>საიტის დიზაინი და კავშირები შენარჩუნდება.</p>'+form+'</div></div>';
 }
 function clearGlobalDiscovery(){state.globalDiscovery={};}
 function globalDiscovery(rows){
   const facets=facetCatalog(rows,state.category),q=new URLSearchParams(state.globalDiscovery||{});
   const f=currentFilters(facets.options,q),prefs=globalQuickFilters(rows,f)+
    (facets.options.length?'<details class="se-catalog-filters"'+(f.selected.length?' open':'')+'><summary>მახასიათებლები</summary><form id="seGlobalDiscovery" class="se-catalog-global-form"><div class="se-catalog-price">'+
     facets.options.map(({key,title,values})=>'<label>'+safe(title)+'<select name="facet-'+key+'">'+
      option([['','ყველა'],...values],new Map(f.selected).get(key)||'')+'</select></label>').join('')+'</div>'+
     '<button type="submit" class="se-category-button">გამოყენება</button></form></details>':'');
   const filters=activeFilterOptions(f,facets.options);
   // A global price/stock filter can leave no facet options; still let the shopper remove a selected query filter.
   for(const [key,value] of q)if(key.startsWith('facet-')&&value&&!filters.some(([k])=>k===key)&&facetLabel.has(key.slice(6)))
    filters.push([key,facetLabel.get(key.slice(6))+': '+value]);
   if(state.category!=='all')filters.unshift(['category','კატეგორია: '+(rootCat(state.category)?.[1]||state.category)]);
   if(state.category==='all'&&state.query)filters.unshift(['query','ძიება: '+state.query]);
   if(state.discounted)filters.push(['discounted','ფასდაკლებები']);
   return {products:filterProducts(rows,f,facets.profiles),markup:prefs,emptyMarkup:removableFilters(filters,'tree-global-remove')};
 }
 api.globalCatalogDiscovery=globalDiscovery;
 api.clearGlobalDiscovery=clearGlobalDiscovery;
 document.addEventListener('click',e=>{
   const quick=e.target.closest?.('[data-catalog-global]');if(!quick)return;
   const key=quick.dataset.catalogGlobal,active=quick.getAttribute('aria-pressed')==='true';
   if(!['under100','inStock','pickup'].includes(key))return;
   state.globalDiscovery={...state.globalDiscovery,[key]:active?'':'1'};
   render();
   document.querySelector('[data-catalog-global="'+key+'"]')?.focus({preventScroll:true});
 },true);
 document.addEventListener('submit',e=>{
   if(e.target.id!=='seGlobalDiscovery')return;e.preventDefault();
   const values=Object.fromEntries(new FormData(e.target));
   state.globalDiscovery={...state.globalDiscovery,...values};render();
   document.querySelector('#seGlobalDiscovery')?.closest('details')?.querySelector('summary')?.focus({preventScroll:true});
 });
 function handleClick(e){
   const button=e.target.closest('[data-act^="tree-"]');if(!button)return;
   const raw=button.dataset.act;const colon=raw.indexOf(':'),act=colon<0?raw:raw.slice(0,colon),arg=colon<0?'':raw.slice(colon+1);
   if(act==='tree-filter-reset'){updateFilters({}, {reset:true});return;}
   if(act==='tree-filter-remove'||act==='tree-global-remove'){
     const key=arg,facet=key.startsWith('facet-')&&facetLabel.has(key.slice(6));
     const standard=['q','filterBrand','minPrice','maxPrice','inStock','under100','pickup'].includes(key);
     if(act==='tree-filter-remove'){
       if(facet||standard)updateFilters({[key]:null});
     }else{
       if(facet||standard){const next={...state.globalDiscovery};delete next[key];state.globalDiscovery=next;}
       else if(key==='query')state.query='';
       else if(key==='category')state.category='all';
       else if(key==='discounted')state.discounted=false;
       else return;
       render();
     }
     return;
   }
   if(act==='tree-catalog-retry'){button.disabled=true;api.reloadLocalCatalog().then(()=>{state.catalogStatus='ready';render();}).catch(()=>{button.disabled=false;api.toast('კატალოგთან კავშირი ვერ დამყარდა');});return;}
   if(act==='tree-see-all'){openAll(arg);return;}
   if(act==='tree-all-back'){
     const {cat,id}=getBrowse(),q=new URLSearchParams({cat});
     if(id)q.set('node',id);
     api.goBack('browse-category?'+q);
     return;
   }
   if(act==='tree-open'){
     const n=tree.node(arg);if(n)setBrowse(n.rootId,n.id);return;
   }
   if(act==='tree-crumb'){
     const {cat}=getBrowse();setBrowse(cat,arg==='root'?'':arg);return;
   }
   if(act==='tree-linked-brand'){
     const {cat,id}=getBrowse(),link=tree.assignedBrands?.(id||cat)?.find(b=>b.id===arg);
     if(link){const value=brandKey({brand:link.title});updateFilters({filterBrand:currentFilters().brand===value?'':value});}
     return;
   }
   if(act==='tree-brand'){
     const {cat,id}=getBrowse();setBrowse(cat,id,arg==='all'?'':arg);return;
   }
   if(act==='tree-admin-crumb'){adminFocus=arg==='root'?'':arg;adminSearch='';render();return;}
   if(act==='tree-admin-open'){adminFocus=arg;adminSearch='';render();return;}
   if(act==='tree-admin-add'){editor={kind:'node',id:'',parent:arg};render();return;}
   if(act==='tree-admin-edit'){editor={kind:'node',id:arg,parent:tree.node(arg)?.parentId};render();return;}
   if(act==='tree-admin-brand-new'){editor={kind:'brand',id:'',parent:arg};render();return;}
   if(act==='tree-admin-brand-edit'){editor={kind:'brand',id:arg,parent:tree.brandById(arg)?.nodeId};render();return;}
   if(act==='tree-admin-cancel'){editor=null;render();return;}
   if(act==='tree-admin-delete'){
     const n=tree.node(arg);
     if(!n||!confirm('წაიშალოს ქვეკატეგორია „'+n.title+'“ და მის შიგნით არსებული დონეები? პროდუქტები არ წაიშლება.'))return;
     if(!tree.removeNode(arg)){api.toast('ეს დონე ბოლოა — ჯერ დაამატე სხვა ქვეკატეგორია');return;}
     if(adminFocus===arg||!tree.node(adminFocus))adminFocus=n.parentId===n.rootId?'':n.parentId;
     render();api.toast('ქვეკატეგორია წაიშალა, პროდუქტები შენარჩუნდა');return;
   }
   if(act==='tree-admin-brand-delete'){
     const b=tree.brandById(arg);
     if(b&&confirm('წაიშალოს ბრენდი „'+b.title+'“? პროდუქტებს მიენიჭება „სხვა“.')){
       tree.deleteBrand(arg);render();
     }
   }
 }
 // A missing public logo must not obscure the brand or break its filter.
 document.addEventListener('error',e=>{
   const img=e.target;
   if(img instanceof HTMLImageElement&&img.hasAttribute('data-tree-brand-logo'))img.hidden=true;
 },true);
 document.addEventListener('click',handleClick);
 document.addEventListener('change',e=>{
   if(e.target.id==='treeAdminRoot'){adminRoot=e.target.value;adminFocus='';adminSearch='';render();return;}
   formChange(e);
 });
 document.addEventListener('input',e=>{
   if(e.target.id==='seCatalogMin'||e.target.id==='seCatalogMax')e.target.form.elements.max.setCustomValidity('');
   if(e.target.id==='treeAdminSearch'){
     adminSearch=e.target.value;
     const q=adminSearch.toLocaleLowerCase();
     document.querySelectorAll('.tree-admin-row').forEach(row=>{row.hidden=!row.innerText.toLocaleLowerCase().includes(q);});
   }
 });
 document.addEventListener('submit',async e=>{
   if(e.target.id==='seCategorySearch'||e.target.id==='seCatalogFilterForm'){
     e.preventDefault();
     const form=e.target,fd=new FormData(form);
     if(form.id==='seCategorySearch'){
       updateFilters({q:String(fd.get('q')||'').trim().slice(0,100)});return;
     }
     const min=cleanPrice(fd.get('min')),max=cleanPrice(fd.get('max'));
     if(min!==null&&max!==null&&min>max){
       form.elements.max.setCustomValidity('მაქსიმალური ფასი მინიმალურზე ნაკლები ვერ იქნება.');
       form.elements.max.reportValidity();return;
     }
     const values=Object.fromEntries(facetTypes.map(([key])=>['facet-'+key,facetValue(fd.get('facet-'+key),key)]));
     const sort=sortKey(fd.get('sort'));
     updateFilters({...values,filterBrand:fd.get('brand')||'',minPrice:min,maxPrice:max,inStock:fd.has('stock')?'1':'',under100:'',pickup:fd.has('pickup')?'1':'',sort:sort==='default'?'':sort});return;
   }
   if(e.target.id!=='treeAdminEditForm')return;e.preventDefault();
   const form=e.target;if(!form.reportValidity())return;
   const fd=new FormData(form),name=String(fd.get('title')||'').trim().slice(0,70);
   if(!name||!editor)return;
   const submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
   try{
     if(editor.kind==='brand'){
       if(editor.id)tree.editBrand(editor.id,name);
       else tree.createBrand(editor.parent,name);
     }else{
       const file=fd.get('image'),art=file instanceof File&&file.size?await media.store(file):null;
       if(editor.id)tree.updateNode(editor.id,{title:name,enabled:fd.get('enabled')==='true',
           ...(art?{image:art}:{})});
       else tree.createNode(editor.parent,name,art||'');
     }
     editor=null;render();api.toast('კატალოგის სტრუქტურა შენახულია');
   }catch(error){console.warn(error);api.toast(error.message||'შენახვის შეცდომა');}
   finally{if(submit?.isConnected)submit.disabled=false;}
 });
 views['browse-category']=browse;
 views['tree-all']=allView;
 views['admin-taxonomy']=adminView;
 tree.formFields=formFields;
 tree.modal=editorModal;
 tree.adminView=adminView;
 tree.browse=browse;
})();
