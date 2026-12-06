(() => {
  'use strict';
  // Keep the clean taxonomy policy; it must not restrict storefront routes.
  window.ShopEasyCatalogOnly=true;
  const cardOrders=()=>window.ShopEasyStripeOrdersOnly===true||window.ShopEasyStripeSandbox===true;
  const cloud=!!(window.ShopEasyCloudBackend||window.ShopEasyLocalBackend);
  const IMG = 'assets/img/';
  const ICON = 'assets/icons/';
  const $ = sel => document.querySelector(sel);
  const safe = str => String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = (name, shade='dark', cls='') => `<img class="icon ${cls}" src="${ICON}${name}-${shade}.png" alt="" aria-hidden="true">`;
  const sourceOf = name => window.ShopEasyStudio?.resolveImage?.(name) || IMG + name;
  const cardOriginal=name=>window.ShopEasyPublicStore&&typeof name==='string'&&/^media\/[a-f0-9]{64}\.png$/.test(name)?sourceOf(name)+'?thumb=1':sourceOf(name);
  const cardCutouts=new Set([
    '7a85b97ad3e25762e32a98d6a31e43234d403142fa8e2e8f109b2a1ad16a6406',
    '7e80fb6b3cecfacbf6bdf414a3f3ec950dd086fdff81f2675c67307a35abb659',
    'f21c4e7e7509c805f8911c1c04617c9f03b837f4173d55ffb183cb5ee0ca855a',
    '4eefac7c35b64bd87f48521b54b1c871e5ffe535d420027077803125faff34b2',
  ]);
  const detailThumbnail=name=>/^media\/[a-f0-9]{64}\.png$/.test(name||'')?name+'?thumb=1':name;
  document.addEventListener('error',event=>{
    const img=event.target;
    if(img instanceof HTMLImageElement&&img.classList.contains('ref-detail-thumb-image')&&img.src.endsWith('?thumb=1'))img.src=img.src.slice(0,-8);
  },true);
  const cardPath=name=>{
    const hash=/^media\/([a-f0-9]{64})\.png$/.exec(name||'')?.[1];
    return hash&&cardCutouts.has(hash)?'/assets/img/card-cutouts/'+hash+'.webp':cardOriginal(name);
  };
  document.addEventListener('error',event=>{
    const img=event.target;
    if(!(img instanceof HTMLImageElement)||!img.matches('.se-luxe-card .ref-product-png'))return;
    const cut=/\/card-cutouts\/([a-f0-9]{64})\.webp$/.exec(img.src)?.[1];
    if(cut)img.src=cardOriginal('media/'+cut+'.png');
  },true);
  const photo = (name, cls='', extra='', alt='') => `<img class="${cls}" src="${safe(sourceOf(name))}" alt="${safe(alt)}" ${extra}>`;
  const noCategoryArt='/assets/img/category-placeholder.png';
  const optimizedArtwork=(name,rendition)=>window.ShopEasyPublicStore&&
    /^media\/[a-f0-9]{64}\.png$/.test(name||'')?name+'?rendition='+rendition:name;
  const publicBannerArtwork=name=>window.ShopEasyPublicStore&&/^(shopping-bags|brand-bags)\.png$/.test(name||'')?
    'storefront-renditions/'+name.slice(0,-4)+'-v1.webp':optimizedArtwork(name,'banner-v1');
  const categoryArtwork=(name, cls='')=>{
    const art=typeof name==='string'&&/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.png$/.test(name)?name:'category-placeholder.png';
    return photo(optimizedArtwork(art,'card-v1'),cls,'data-category-art loading="lazy" decoding="async"');
  };
  document.addEventListener('error',event=>{
    const target=event.target;
    if(!(target instanceof HTMLImageElement))return;
    if(target.hasAttribute('data-category-art')||target.hasAttribute('data-banner-art')){
      const url=new URL(target.src,location.href);
      if(url.searchParams.has('rendition')){
        url.searchParams.delete('rendition');
        target.src=url.href;
      }else if(target.hasAttribute('data-banner-art')&&/\/storefront-renditions\/(shopping-bags|brand-bags)-v1\.webp$/.test(url.pathname)){
        target.src=url.pathname.replace('/storefront-renditions/','/').replace('-v1.webp','.png');
      }else if(target.hasAttribute('data-category-art')&&!target.src.endsWith(noCategoryArt)){
        target.src=noCategoryArt;
      }
    }
  },true);
  const currencyCode=code=>/^[A-Z]{3}$/.test(code||'')?code:state.catalogCurrency;
  const pound = (num,code)=> {
    const value=Number(num).toFixed(2),curr=currencyCode(code);
    return curr==='GEL'?'₾'+value:curr==='GBP'?'£'+value:safe(curr)+' '+value;
  };
  const read = (key, fallback) => { try { const r = JSON.parse(localStorage.getItem('se_'+key)); return r ?? fallback; } catch { return fallback; } };
  const save = () => { try { if(!state.loggedIn&&!window.ShopEasyAccountLoading){localStorage.setItem('se_cart',JSON.stringify(state.cart));localStorage.setItem('se_wishes',JSON.stringify([...state.wishes]));}localStorage.setItem('se_history',JSON.stringify(state.history));if(!state.loggedIn&&!window.ShopEasyAccountLoading)localStorage.setItem('se_orders',JSON.stringify(state.orders));localStorage.setItem('se_points',JSON.stringify(state.points));localStorage.setItem('se_coupon',JSON.stringify(state.couponRedeemed));localStorage.setItem('se_reviews',JSON.stringify(state.reviews));localStorage.setItem('se_readNotices',JSON.stringify(state.readNotices));if(!window.ShopEasyPublicStore){localStorage.setItem('se_profileName',JSON.stringify(state.profileName));localStorage.setItem('se_profileEmail',JSON.stringify(state.profileEmail));}localStorage.setItem('se_compare',JSON.stringify(state.compare));localStorage.setItem('se_categoryAffinity',JSON.stringify(state.categoryAffinity));localStorage.setItem('se_selectedColors',JSON.stringify(state.selectedColors)); } catch(_){} };
  const storedCart=read('cart',null);
  const ownCart=storedCart&&!Array.isArray(storedCart)&&typeof storedCart==='object'?
    Object.fromEntries(Object.entries(storedCart).filter(([id,n])=>id.length>0&&id.length<=4096&&Number.isInteger(n)&&n>0&&n<=1_000_000)):{};
  const state = {
    page: 'welcome', items:[], product:'', cart:ownCart,
    wishes:new Set(), history:[],
    query:'', category:'all', order:'default', discounted:false, shipping:'courier',
    gallery:'', color:'purple', tab:'description', address:'', toast:'', modal:'', loggedIn:false,
    cartSelected:{}, promoIndex:0, orders:[], activeOrder:'', orderTab:'all',
    compare:read('compare',[]), reviews:read('reviews',[]), reviewsTab:'all',
    noticeTab:'all', readNotices:read('readNotices',[]), points:0, couponRedeemed:read('coupon',false),
    supportMode:'',supportMessages:[], faqOpen:-1, listsOpen:false, profileName:'',profileEmail:''
  };
  // Privacy-friendly recommendations and color preferences: browser-only storage.
  state.categoryAffinity=read('categoryAffinity',{});
  state.selectedColors=read('selectedColors',{});
  state.detailSlide=0;
  state.detailQty=1;
  state.detailSnapshots=read('detail_snapshots_v2',{});
  function rememberDetail(){const id=state.product;if(!id)return;state.detailSnapshots[id]={slide:state.detailSlide,color:state.color,qty:state.detailQty,tab:state.tab};try{localStorage.setItem('se_detail_snapshots_v2',JSON.stringify(state.detailSnapshots));localStorage.setItem('se_last_detail_product',id);}catch(_){}}
  function restoreDetail(id){if(!id)return;state.product=id;const snapshot=state.detailSnapshots[id]||{};state.detailSlide=Math.max(0,Number(snapshot.slide)||0);state.detailQty=Math.max(1,Math.floor(Number(snapshot.qty)||1));state.color=snapshot.color||detailTone({id});state.tab=snapshot.tab||'description';rememberDetail();}
  function noteCategory(category,score=1){
    if(!category||category==='all')return;
    state.categoryAffinity[category]=Math.min(999,Number(state.categoryAffinity[category]||0)+score);
    save();
  }
  // Across the entire catalog, each 50-item page aims for 30 viewed-category
  // items and 20 discoveries (60/40). Once either pool is exhausted, use all
  // remaining distinct products rather than hiding or repeating inventory.
  // Keep legacy QA fixtures out of public discovery. Curated starter samples
  // can appear in both catalogs, but retain the test-product disclosure.
  const isTestListing=p=>Boolean(p&&(p.testBatch!=null||/^\[(?:სატესტო|test|demo)\]/iu.test(String(p.title||p.name||'').trim())));
  const isHiddenTestListing=p=>isTestListing(p);
  function enabledCatalogProducts(testOnly=false){
    if(window.ShopEasyPublicStore&&state.catalogStatus!=='ready')return [];
    const enabled=new Set(enabledRootCategories().map(([id])=>id));
    return state.items.filter(p=>p&&p.id&&enabled.has(p.category)&&
      (window.ShopEasyPublicStore?p.status==='active'&&p.demo!==true&&(testOnly?isTestListing(p):!isHiddenTestListing(p)):!testOnly&&p.status!=='draft'));
  }
  function isProductFeedPage(page){return page==='home';}
  function personalizedFeed(){
    const all=enabledCatalogProducts();
    const affinity=Object.entries(state.categoryAffinity).filter(([,n])=>Number(n)>0)
      .sort((a,b)=>Number(b[1])-Number(a[1]));
    if(!affinity.length){
      const groups=new Map();
      all.forEach(p=>{if(!groups.has(p.category))groups.set(p.category,[]);groups.get(p.category).push(p);});
      const balanced=[];
      while([...groups.values()].some(list=>list.length))
        for(const group of groups.values())if(group.length)balanced.push(group.shift());
      return balanced;
    }
    const seen=new Set(affinity.map(([id])=>id));
    const favored=all.filter(p=>seen.has(p.category))
      .sort((a,b)=>(state.categoryAffinity[b.category]||0)-(state.categoryAffinity[a.category]||0));
    const explore=all.filter(p=>!seen.has(p.category));
    const results=[];
    while(favored.length||explore.length){
      const chosenFav=favored.splice(0,30),chosenNew=explore.splice(0,20),batch=[];
      while(chosenFav.length||chosenNew.length){
        for(let i=0;i<3&&chosenFav.length;i++)batch.push(chosenFav.shift());
        for(let i=0;i<2&&chosenNew.length;i++)batch.push(chosenNew.shift());
      }
      while(batch.length<50&&(favored.length||explore.length))
        batch.push((favored.length?favored:explore).shift());
      results.push(...batch);
    }
    return results;
  }
  state.homeVisibleCount=50;
  state.catalogStatus='loading';
  state.catalogCurrency='GBP';
  function detailSupportsColors(p){return !!p&&['headphones','black','pink'].includes(p.id);}
  function detailTone(p){return state.selectedColors[p?.id]||
    (p?.id==='black'?'black':p?.id==='pink'?'pink':'purple');}
  const detailViews=[
    {label:'სრული ხედი',hint:'პროდუქტის სრული ხედი'},
    {label:'ახლო ხედი',hint:'უფრო ახლოდან'},
    {label:'დეტალი',hint:'დეტალების ახლო ხედი'}
  ];
  const defaultCategories=[
    ['electronics','ელექტრონიკა','categories/v38/electronics.png',true],
    ['fashion','ტანსაცმელი','categories/v38/fashion.png',true],
    ['home','სახლი და ბაღი','categories/v38/home.png',true],
    ['beauty','სილამაზე და მოვლა','categories/v38/beauty.png',true],
    ['toys','ბავშვები','categories/v38/toys.png',true],
    ['fitness','სპორტი და ფიტნესი','categories/v38/fitness.png',true],
    ['grocery','სურსათი','categories/v38/grocery.png',true],
    ['tools','ავტო და ინსტრუმენტები','categories/v38/tools.png',true]
  ];
  const storedCategories=null;
  let categories=(Array.isArray(storedCategories)&&storedCategories.length&&storedCategories.every(c=>Array.isArray(c)&&/^[a-z][a-z0-9-]{1,39}$/.test(c[0])&&typeof c[1]==='string'&&typeof c[2]==='string'))
    ?storedCategories:defaultCategories.map(c=>c.slice());
  const defaultPromoSlides=[
    {eyebrow:'შერჩეული შეთავაზებები',discount:'შენი ხმა.\nახალი ფასი.',subline:'პრემიუმ ყურსასმენები გამორჩეულ ფასად',cta:'ნახე შეთავაზება →',image:'headphones-purple.png',badge:'−32%',theme:'hero-sale',action:'route:offers'},
    {eyebrow:'საუკეთესო ტექნოლოგია',discount:'ახალი ხმა.\nმეტი სიამოვნება.',subline:'ხარისხიანი ხმა ყოველდღე',cta:'დაათვალიერე →',image:'earbuds.png',badge:'−20%',theme:'hero-tech',action:'route:popular'},
    {eyebrow:'შენი სტილის დრო',discount:'შენი დრო.\nშენი რიტმი.',subline:'გამორჩეული ჭკვიანი აქსესუარები',cta:'აღმოაჩინე →',image:'watch-yellow.png',badge:'★',theme:'hero-sport',action:'product:watch'},
    {eyebrow:'ყველაფერი ერთ სივრცეში',discount:'შეარჩიე.\nისიამოვნე.',subline:'აღმოაჩინე შენი ახალი ფავორიტი',cta:'კატეგორიები →',image:'shopping-bags.png',badge:'NEW',theme:'hero-bags',action:'route:categories'}
  ];
  const initialBanners=read('hero_banners_v2',null);
  const normalizeBanners=list=>list.map((b,i)=>({...b,id:b.id||'banner-default-'+i,enabled:b.enabled!==false}));
  let bannerRecords=normalizeBanners(cloud?[]:Array.isArray(initialBanners)&&initialBanners.length?initialBanners:defaultPromoSlides);
  let promoSlides=bannerRecords.filter(b=>b.enabled!==false);
  function setPublicBanners(rows){
    if(!window.ShopEasyPublicStore)return;
    const active=promoSlides[state.promoIndex]?.id;
    const next=Array.isArray(rows)?normalizeBanners(rows).slice(0,12).map(row=>({...row,action:'public-banner:'+row.id})):[];
    if(JSON.stringify(next)===JSON.stringify(promoSlides))return;
    promoSlides=next;bannerRecords=next;
    state.promoIndex=Math.max(0,next.findIndex(row=>row.id===active));
    renderPublicCarousel();
  }
  if(!promoSlides.length&&bannerRecords.length)promoSlides=[bannerRecords[0]];
  const baseId=id=>String(id||'').split('~variant~')[0];
  const baseItem=id=>state.items.find(p=>p.id===baseId(id));
  function variantValues(id){
    const encoded=String(id||'').split('~variant~')[1];
    if(!encoded)return [];
    try{const parsed=JSON.parse(decodeURIComponent(encoded));return Array.isArray(parsed)?parsed.filter(x=>Array.isArray(x)&&x.length===2&&x.every(v=>typeof v==='string')):[];}catch{return [];}
  }
  const item=id=>{
    const p=baseItem(id);if(!p)return undefined;
    const selected=variantValues(id);
    if(!selected.length)return p;const r=ShopVariants.resolve(p,Object.fromEntries(selected));return {...p,baseId:p.id,id,price:r.price,oldPrice:r.oldPrice,image:r.images[0]||p.image,images:r.images,title:p.title+' · '+selected.map(([k,v])=>v).join(' / '),selectedOptions:selected};
  };
  state.variantSelections=read('variant_selections_v4',{});
  function optionGroups(p){return Array.isArray(p?.optionGroups)?p.optionGroups.filter(g=>g&&typeof g.id==='string'&&typeof g.label==='string'&&Array.isArray(g.values)&&g.values.length>0):[];}
  const groupKind=g=>/^(colors?|colours?|tone|ფერ[იე]ბ?)$/i.test(g.id)||/^(ფერი|ფერები|color|colour)$/i.test(g.label.trim())?'color':/^(sizes?|clothing[_-]?size|shoe[_-]?size|ზომ[აე]ბ?)/i.test(g.id)||/^ზომ[აე]/.test(g.label)?'size':/quality|condition|ხარისხ|მდგომარეობ/.test(g.id+' '+g.label)?'quality':'other';
  const swatchPalette=[
    [/იასამნის|იისფერ|purple|violet|lilac|lavender/i,'#8036ca'],
    [/ვარდის|pink|rose/i,'#e78eac'],[/შავ|black/i,'#24212a'],
    [/თეთრ|white|ivory|cream|კრემის/i,'#fffaf0'],[/ნაცრის|რუხ|gr[ae]y/i,'#92939b'],
    [/მუქი ლურჯ|navy/i,'#233c67'],[/ცისფერ|light blue|sky/i,'#84bde9'],[/ლურჯ|blue/i,'#3269b9'],
    [/მწვან|green|olive|ზეთისხილ/i,'#43834d'],[/წითელ|red|burgundy|ბორდო/i,'#b52742'],
    [/ყვითელ|yellow|ოქროს|gold/i,'#f3c640'],[/ნარინჯ|orange/i,'#e98b32'],
    [/ყავისფერ|brown|tan/i,'#926444'],[/ბეჟ|beige|sand/i,'#d7c1a5'],
    [/ვერცხლ|silver/i,'#c2c7d0'],[/ფერად|multicolor|multi.colou?r/i,'conic-gradient(#e55,#facb43,#49a86c,#5578cc,#b25cd8,#e55)']
  ];
  function swatchColor(value,g){
    const custom=g?.swatches?.[value];if(typeof custom==='string'&&/^#[0-9a-f]{6}$/i.test(custom))return custom;
    return swatchPalette.find(([pattern])=>pattern.test(value))?.[1]||'';
  }
  function optionUnavailable(p,g,v){
    if(Number.isFinite(p.stock)&&p.stock===0)return true;
    if(Array.isArray(g.unavailableValues)&&g.unavailableValues.includes(v))return true;
    const map=g.stockByValue||g.stock||p.variantStock?.[g.id];
    const stock=map&&typeof map==='object'&&Object.prototype.hasOwnProperty.call(map,v)?map[v]:undefined;
    return typeof stock==='number'&&Number.isFinite(stock)&&stock<=0;
  }
  const variantOpen=new Set();
  function selectedOptions(p){
    if(p.id===state.detailSharedOptions?.id)return state.detailSharedOptions.pairs;
    const saved=state.variantSelections[p.id]||{};
    return optionGroups(p).map(g=>[g.id,g.values.includes(saved[g.id])&&!optionUnavailable(p,g,saved[g.id])?saved[g.id]:(g.values.find(v=>!optionUnavailable(p,g,v))??g.values[0])]);
  }
  function variantKey(p,pairs=selectedOptions(p)){
    return pairs.length?p.id+'~variant~'+encodeURIComponent(JSON.stringify(pairs)):p.id;
  }
  function variantFields(p){
    const groups=optionGroups(p), selected=Object.fromEntries(selectedOptions(p));
    if(!groups.length)return '';
    const order={color:0,size:1,quality:2,other:3};
    const sorted=groups.map((g,gi)=>({g,gi,kind:groupKind(g)})).sort((a,b)=>order[a.kind]-order[b.kind]);
    const options=(g,gi,kind)=>g.values.map((v,vi)=>{
      const optionPairs=groups.map(x=>[x.id,x.id===g.id?v:selected[x.id]]);
      const resolved=ShopVariants.resolve(p,Object.fromEntries(optionPairs));
      const active=selected[g.id]===v,disabled=optionUnavailable(p,g,v)||p.variants?.length&&!resolved.match||ShopVariants.remaining(p,optionPairs,state.cart)<=0,color=kind==='color'?swatchColor(v,g):'';
      const label=v+(disabled?' — მიუწვდომელია':'');
      return '<button type="button" class="ref-option-button'+(active?' selected':'')+(disabled?' unavailable':'')+(kind==='color'?' shop-color-swatch':'')+'" data-act="variant:'+gi+':'+vi+'" aria-pressed="'+active+'" aria-label="'+safe(label)+'" title="'+safe(label)+'"'+(disabled?' disabled':'')+(kind==='color'&&color?' style="--swatch-color:'+safe(color)+'"':'')+'>'+(kind==='color'?(color?'<span aria-hidden="true"></span>':'<span class="shop-swatch-unknown" aria-hidden="true">?</span>'):safe(v))+'</button>';
    }).join('');
    return '<section class="ref-detail-expanded ref-variant-options"><h2>აირჩიე პარამეტრები</h2>'+sorted.map(({g,gi,kind})=>{
      const list='<div class="ref-option-list">'+options(g,gi,kind)+'</div>';
      if(kind==='color'||kind==='size')return '<fieldset class="ref-option-group shop-option-'+kind+'"><legend>'+safe(g.label)+'</legend>'+list+'</fieldset>';
      const key=p.id+':'+g.id;
      return '<details class="ref-option-group shop-option-dropdown" data-option-key="'+safe(key)+'"'+(variantOpen.has(key)?' open':'')+'><summary><span>'+safe(g.label)+'</span><b>'+safe(selected[g.id]||'არჩევა')+'</b><i aria-hidden="true">⌄</i></summary>'+list+'</details>';
    }).join('')+'<p class="shop-variant-note">მითითებული ვარიანტის მონაცემები გამოიყენება; დაუზუსტებელი ფასი/მარაგი პროდუქტის საერთო მონაცემებზეა დამოკიდებული.</p></section>';
  }
  document.addEventListener('toggle',e=>{const el=e.target;if(el.matches?.('.shop-option-dropdown')){if(el.open)variantOpen.add(el.dataset.optionKey);else variantOpen.delete(el.dataset.optionKey);}},true);

  const qty = id => Number(state.cart[id]||0);
  const count = () => Object.entries(state.cart).filter(([id])=>state.cartSelected[id]!==false).reduce((s,[id,n])=>s+n,0);
  function currentCartLine(id){
    const p=baseItem(id);if(!p||(window.ShopEasyPublicStore&&isHiddenTestListing(p)))return false;
    const pairs=variantValues(id),groups=optionGroups(p);
    if(!groups.length)return id===p.id;
    return ShopVariants.sharedOptions(p,JSON.stringify(pairs))!==null;
  }
  // The baseline is the price at first observation/addition, not a quote.
  // Refreshes in this browser session keep it; account changes isolate it.
  let cartPriceActor='',cartPrices=new Map(),cartUndo=null,cartUndoTimer=0;
  const cartPriceStorageKey=actor=>actor==='guest'?'se_cart_guest_prices_v1':'se_cart_account_prices_v1';
  function cartPriceScope(){
    const actor=String(state.localUserId||'guest');
    if(actor===cartPriceActor)return;
    cartPriceActor=actor;cartPrices=new Map();
    try{
      const cached=JSON.parse(sessionStorage.getItem(cartPriceStorageKey(actor))||'null');
      if(cached?.actor===actor&&Array.isArray(cached.lines))
        cartPrices=new Map(cached.lines.slice(0,200).filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&x[0].length<=4096&&Array.isArray(x[1])&&/^[A-Z]{3}$/.test(x[1][0])&&Number.isSafeInteger(x[1][1])&&x[1][1]>=0));
    }catch{}
  }
  function persistCartPrices(){
    try{sessionStorage.setItem(cartPriceStorageKey(cartPriceActor),JSON.stringify({actor:cartPriceActor,lines:[...cartPrices].slice(-200)}));}catch{}
  }
  function rememberCartPrice(id){
    cartPriceScope();
    if(cartPrices.has(id)||!currentCartLine(id))return;
    const p=item(id),minor=Math.round(p.price*100);
    if(Number.isSafeInteger(minor)&&minor>=0){
      cartPrices.set(id,[currencyCode(p.currency),minor]);
      if(cartPrices.size>200)cartPrices.delete(cartPrices.keys().next().value);
      persistCartPrices();
    }
  }
  function forgetCartPrice(id){
    cartPriceScope();
    if(id===undefined)cartPrices.clear();else cartPrices.delete(id);
    persistCartPrices();
  }
  function cartLineLimit(id,cart){
    if(!currentCartLine(id))return 0;
    const p=baseItem(id),pairs=variantValues(id);
    const validLines=Object.fromEntries(Object.entries(cart).filter(([key,n])=>n>0&&currentCartLine(key)&&baseId(key)===p.id));
    return ShopVariants.remaining(p,pairs,validLines,id);
  }
  function cartSelectedLines(){
    return Object.fromEntries(Object.entries(state.cart).filter(([id,n])=>n>0&&state.cartSelected[id]!==false&&currentCartLine(id)));
  }
  function cartPriceChange(id){
    if(!currentCartLine(id))return null;
    cartPriceScope();rememberCartPrice(id);
    const old=cartPrices.get(id),p=item(id),currency=currencyCode(p.currency),minor=Math.round(p.price*100);
    return old&&Number.isSafeInteger(minor)&&minor>=0&&(old[0]!==currency||old[1]!==minor)?{old,currency,minor}:null;
  }
  function acknowledgeCartPrice(id,expected){
    if(state.page!=='cart'||!Object.hasOwn(state.cart,id))return;
    const change=cartPriceChange(id);if(!change)return;
    if(change.currency+'-'+change.minor!==expected){render();toast('ფასი ისევ შეიცვალა. გადაამოწმე ახალი ფასი.');return;}
    cartPrices.set(id,[change.currency,change.minor]);persistCartPrices();render();
    const row=[...document.querySelectorAll('.ref-cart-item')].find(el=>el.querySelector('[data-act]')?.dataset.act==='product:'+id);
    row?.querySelector('.ref-cart-check')?.focus({preventScroll:true});toast('ახალი ფასი დადასტურებულია');
  }
  function cartBlockers(selected=cartSelectedLines()){
    return Object.keys(selected).filter(id=>window.ShopEasyPublicStore&&cartPriceChange(id)||selected[id]>cartLineLimit(id,selected));
  }
  function cartUndoCurrent(){
    return cartUndo&&cartUndo.actor===String(state.localUserId||'guest')&&cartUndo.until>Date.now()&&!Object.hasOwn(state.cart,cartUndo.id)?cartUndo:null;
  }
  function clearCartUndo(){
    clearTimeout(cartUndoTimer);cartUndo=null;
  }
  function recordCartUndo(id,n,selected,title){
    cartPriceScope();const initialPrice=cartPrices.get(id);
    forgetCartPrice(id);clearCartUndo();
    if(!Number.isInteger(n)||n<1||!currentCartLine(id))return;
    cartUndo={id,n,selected,title,initialPrice,actor:String(state.localUserId||'guest'),until:Date.now()+30_000};
    cartUndoTimer=setTimeout(()=>{cartUndo=null;if(state.page==='cart')render();},30_000);
  }
  function finishCartUndo(undo){
    if(undo.initialPrice){cartPrices.set(undo.id,undo.initialPrice);persistCartPrices();}
    clearCartUndo();
  }
  const selectedIds = () => Object.keys(state.cart).filter(id=>qty(id)>0 && state.cartSelected[id]!==false && currentCartLine(id));
  const subtotal = () => selectedIds().reduce((s,id)=>s+item(id).price*qty(id),0);
  const sale = () => subtotal()>=500?60:0;
  const shipping = () => state.shipping==='express'?10:0;
  const total = () => Math.max(0,subtotal()-sale()+shipping());
  const publicSellerPages=new Set(['seller-dashboard','seller-store','seller-products','seller-messages','seller-taxonomy-requests']);
  const shopperTabs = {
    home:['welcome','offers','popular','promotions','collections'],
    categories:['search','results','browse-category','tree-all','subcategories','brands','brand-store','detail'],
    favorites:['comparison'],
    cart:['checkout','checkout-card','success'],
    profile:['order-notifications','demo-order-notices','demo-order-queue','demo-orders','demo-seller-orders','demo-admin-orders','demo-order','purchase-chats','purchase-chat','addresses','payment-methods','payment-history','local-invoices','edit-profile','return-request','return-status','orders','order-details','tracking','notifications','notification-settings','support','help-center','communication-chat','loyalty','gift-cards','reviews','account-security','legal-center','login','register','store-application','marketplace','marketplace-store']
  };
  const activeTab = () => window.ShopEasyPublicStore&&publicSellerPages.has(state.page)?'profile':Object.keys(shopperTabs).find(tab=>tab===state.page||shopperTabs[tab].includes(state.page))||'home';
  const cartNavCount = () => Object.values(state.cart).reduce((a,b)=>a+Number(b||0),0);
  const toast = msg => { state.toast=msg; const el=$('.toast');if(el)el.remove();const host=$('.phone');if(host){host.insertAdjacentHTML('beforeend',`<div class="toast" role="status">${safe(msg)}</div>`);setTimeout(()=>{if(state.toast===msg){state.toast='';$('.toast')?.remove();}},2500);} };
  const buttonIcon = (name,action,shade='dark',extra='') => `<button type="button" class="icon-btn" data-act="${action}" ${extra} aria-label="${safe(action)}">${icon(name,shade)}</button>`;
  const header = (title, right='', back='home') => `<header class="appbar"><div class="row gap2">${buttonIcon('arrow-left',`back:${back}`)}<h1 class="page-title">${title}</h1></div><div>${right}</div></header>`;
  const nav = () => `<nav class="bottom-nav se-shopper-nav" aria-label="მთავარი მენიუ">${[
      ['home','მთავარი','home'],['categories','კატეგორიები','grid'],['favorites','რჩეულები','heart'],['cart','კალათა','cart'],['profile','პროფილი','user']
    ].map(([page,label,ic])=>`<button class="navitem ${activeTab()===page?'active':''}" data-act="route:${page}" aria-label="${label}" ${activeTab()===page?'aria-current="page"':''}>${icon(ic,activeTab()===page?'purple':'dark')}${page==='cart'&&cartNavCount()?`<span class="count">${cartNavCount()}</span>`:''}<span>${label}</span></button>`).join('')}</nav>`;
  const searchbox = (action='search',text='') => `<div class="searchbox">${icon('search')}<input id="searchInput" name="q" type="search" value="${safe(text)}" placeholder="რას ეძებთ?" autocomplete="off" aria-label="პროდუქტის ძებნა" data-search="${action}">${action==='search'?`<button type="button" data-act="scan" aria-label="ხმოვანი ძებნა">${icon('mic')}</button>`:''}</div>`;
  const publicAdminNav=page=>{
    const founder=state.publicFounder===true&&state.localRole==='admin';
    const catalog=state.localRole==='catalog_manager',orders=state.localRole==='order_manager';
    const newWorkspace=founder&&(window.ShopEasyStripeOrdersOnly===true||window.ShopEasyStripeSandbox===true);
    const area=new URLSearchParams(location.hash.split('?')[1]||'').get('area');
    const links=[['admin-dashboard','home','პანელი']];
    if(newWorkspace)links.push(['admin-dashboard?area=orders','truck','შეკვეთები']);
    if(founder)links.push(['admin-requests?filter=pending','package','განაცხადები'],['admin-helpdesk','mail','მხარდაჭერა']);
    if(catalog)links.push(['admin-products','package','პროდუქტები'],['admin-inventory','grid','მარაგი']);
    if(orders)links.push(['admin-orders','truck','შეკვეთები']);
    links.push(['admin-menu','grid','მენიუ']);
    if(!founder&&!catalog&&!orders)return nav();
    return `<nav class="p4-admin-nav se-public-admin-nav" aria-label="მართვის ნავიგაცია">${links.map(([route,glyph,label])=>{
      const active=page===route.split('?')[0]&&(!newWorkspace||page!=='admin-dashboard'||(route.includes('?area=orders')?area==='orders':area!=='orders'));return `<button type="button" class="${active?'on':''}" ${active?'aria-current="page"':''} data-act="route:${route}">${icon(glyph,active?'purple':'muted')}<small>${label}</small></button>`;
    }).join('')}</nav>`;
  };
  const footer = (page) => window.ShopEasyPublicStore&&page.startsWith('admin-')?publicAdminNav(page):window.ShopEasyPublicStore&&publicSellerPages.has(page)?nav():p10IsPage(page) ? p10Nav() : (p8IsPage(page)||p9IsPage(page)) ? p8Nav() : p7IsPage(page) ? p7Nav() : p6IsPage(page) ? p6Nav() : p5IsPage(page) ? p5Nav() : p4Admin(page) ? p4Nav() : nav();
  // One snapshot per browser history entry, not per route name or URL. Thus a
  // new visit to the same category starts fresh, while back/forward restores it.
  const navigationSession=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const navigationSnapshots=new Map();
  const navigationListPages=new Set(['home','search','results','browse-category','tree-all','subcategories','brands','brand-store','offers','popular','promotions','collections']);
  const navigationListKeys=['query','category','order','discounted','p3Subcat','p3BrandsQuery','p3BrandFilter','p3BrandTab','p3PromoFilter'];
  const navigationRails='.tree-cards-rail,.ref-home-category-rail';
  let navigationCounter=0,renderedEntry=null,knownEntry=null,renderedListState=null;
  function navigationEntry(){
    const hash=location.hash;
    const existing=window.history.state?.seShopEntry;
    if(existing?.session===navigationSession&&existing.hash===hash){
      knownEntry=existing;
      return existing;
    }
    if(knownEntry?.hash===hash&&knownEntry?.unmarked)return knownEntry;
    const entry={session:navigationSession,key:++navigationCounter,hash,hasPrevious:!!knownEntry};
    try{window.history.replaceState({...window.history.state,seShopEntry:entry},'');}
    catch{entry.unmarked=true;entry.hasPrevious=false;}
    knownEntry=entry;
    return entry;
  }
  function navigationListState(page){
    return navigationListPages.has(page)?Object.fromEntries(navigationListKeys.map(k=>[k,state[k]])):null;
  }
  function saveEntrySnapshot(entry,page,screen){
    if(!entry||!screen)return;
    const rails=[...screen.querySelectorAll(navigationRails)].map(x=>x.scrollLeft);
    const homeVisibleCount=isProductFeedPage(page)?(Number(screen.querySelector('#refHomeProductGrid')?.dataset.loaded)||50):0;
    navigationSnapshots.delete(entry.key);
    navigationSnapshots.set(entry.key,{page,top:screen.scrollTop,rails,homeVisibleCount,list:renderedListState,
      homeSearch:page==='home'?{draft:homeSearchDraft,limit:homeSearchLimit}:null});
    if(navigationSnapshots.size>100)navigationSnapshots.delete(navigationSnapshots.keys().next().value);
  }
  function go(p,{fresh=false}={}){
    if(location.hash!=='#/'+p){location.hash='/'+p;return;}
    if(fresh)document.querySelector('.phone > .screen')?.scrollTo({top:0,behavior:'instant'});
    render();
  }
  // Prefer browser history only for entries opened inside the current SPA run.
  function goBack(fallback='home'){
    if(state.modal){state.modal='';render();return;}
    const current=navigationEntry();
    if(current.hasPrevious){window.history.back();return;}
    go(Object.hasOwn(views,fallback.split('?')[0])?fallback:'home');
  }
  function welcome(){return `<main class="screen welcome"><div style="position:relative;display:grid;place-items:center;width:100%;"><div class="orb-ring"></div>${photo('shopping-bags.png','welcome-bags')}</div><div class="welcome-logo"><span>Shop</span><span>Easy</span></div><p class="welcome-subtitle">თქვენი საყვარელი<br>ონლაინ მაღაზია</p><div class="welcome-bottom"><div class="feature-list"><div class="feature">${icon('truck','purple','big')}<span>სწრაფი<br>მიწოდება</span></div><div class="feature">${icon('shield','purple','big')}<span>უსაფრთხო<br>გადახდა</span></div><div class="feature">${icon('star','yellow','big')}<span>ორიგინალური<br>პროდუქტები</span></div></div><div class="dots"><span class="on"></span><span></span><span></span></div><button class="btn btn-yellow btn-full" data-act="route:home">დაიწყე შოპინგი ${icon('arrow-right')}</button></div></main>`;}
  function home(){ const slide=promoSlides[state.promoIndex%promoSlides.length]||defaultPromoSlides[0];return `<main class="screen has-nav home-screen"><header class="appbar"><div class="brand">${photo('brand-bags.png')}<span class="a">Shop</span><span class="b">Easy</span></div><div class="row gap1">${buttonIcon('bell','route:notifications')}${buttonIcon('heart','route:favorites')}</div></header><div class="searchline"><div style="flex:1" data-act="route:search">${searchbox('view','')}</div><button class="scan-btn" data-act="scan">${icon('scan')}</button></div><section class="hero-banner ${slide.theme}" data-act="sale"><div class="banner-copy"><div class="eyebrow">${safe(slide.eyebrow)}</div><div class="discount">${safe(slide.discount)}</div><button class="pill-cta" data-act="sale">${safe(slide.cta)}</button></div>${photo(slide.image,'banner-headphones')}<div class="sale-sign">${safe(slide.badge)}</div></section><div class="dots home-promo-dots" style="margin:3.1cqw 0 4cqw;">${promoSlides.map((_,i)=>`<button type="button" class="${i===state.promoIndex?'on':''}" data-act="promo:${i}" aria-label="სლაიდი ${i+1}"></button>`).join('')}</div><div class="home-quick"><button class="quick-card" data-act="route:promotions">${photo('promo-fire.png','promo-icon')}<span>აქციები</span></button><button class="quick-card" data-act="route:results">${photo('promo-star.png','promo-icon')}<span>ახალი</span></button><button class="quick-card" data-act="route:results">${photo('promo-trophy.png','promo-icon')}<span>ტოპები</span></button><button class="quick-card" data-act="route:collections">${photo('promo-gift.png','promo-icon')}<span>კომპლექტი</span></button></div><div class="row between"><h2 class="section-heading">გამორჩეული პროდუქტები</h2><button class="link" data-act="route:results">ყველა →</button></div><div class="product-mini-grid">${['phone','watch','sneakers','headphones','earbuds','tshirt'].map(id=>{const p=item(id);return `<article class="product-mini" data-act="product:${id}"><button class="heart-overlay" data-act="wish:${id}" aria-label="რჩეულებში დამატება">${icon('heart',state.wishes.has(id)?'purple':'dark')}</button>${photo(p.image)}<div class="price">${pound(p.price,p.currency)}</div></article>`;}).join('')}</div></main>`; }
  function categoryPage(){return `<main class="screen has-nav"><header class="appbar"><h1 class="page-title">კატეგორიები</h1>${buttonIcon('search','route:search')}</header><div class="category-grid">${categories.map(([id,label,art])=>`<button type="button" class="category-card" data-act="category:${id}">${art.endsWith('.png')?photo(art):`<span class="category-emoji">${art}</span>`}<span class="label">${label}</span></button>`).join('')}</div></main>`; }
  function searchPage(){return `<main class="screen" style="padding-bottom:43cqw;">${header('ძებნა','','home')}${searchbox('search','')}<h2 class="section-heading" style="margin-top:7cqw">პოპულარული ძიებები</h2><div class="chips">${['iPhone','ყურსასმენები','სპორტული ფეხსაცმელი','ლეპტოპი','საათი','პარფიუმერია'].map(q=>`<button class="chip" data-act="query:${safe(q)}">${q}</button>`).join('')}</div><h2 class="section-heading" style="margin-top:8cqw">ბოლო ნახვები</h2><div class="history-list">${state.history.slice(0,4).map(q=>`<div class="history-item">${icon('clock')}<span data-act="query:${safe(q)}">${safe(q)}</span><button class="icon-btn" data-act="history-remove:${safe(q)}" aria-label="ძიების წაშლა">${icon('x','dark','sm')}</button></div>`).join('')}</div><div class="search-scene">${photo('shopping-bags.png','search-bags')}</div></main>`; }
  function filtered(){let p=enabledCatalogProducts();if(state.category!=='all')p=p.filter(x=>x.category===state.category);else if(state.query){const engine=window.ShopEasyPublicStore&&window.ShopEasyCatalogUpgrades;if(engine){p=p.map(x=>[x,engine.rank(x,state.query)]).filter(([,n])=>n>=0).sort((a,b)=>b[1]-a[1]).map(([x])=>x);}else{const q=state.query.toLowerCase();const words=q==='ყურსასმენები'?['headphones','earbuds','ყურსასმენ']:q==='iPhone'?['phone']:q==='საათი'?['watch','საათი']:[q];p=p.filter(x=>words.some(w=>(x.title+' '+x.brand+' '+x.id).toLowerCase().includes(w)))}};if(state.discounted)p=p.filter(x=>x.oldPrice>x.price);if(state.order==='low')p.sort((a,b)=>a.price-b.price);if(state.order==='high')p.sort((a,b)=>b.price-a.price);return p;}
  function results(){const arr=filtered();return `<main class="screen has-nav"><div class="row gap2" style="margin-bottom:2cqw;">${buttonIcon('chevron-left','route:search')}<div style="flex:1">${searchbox('search',state.category==='all'?state.query:'')}</div><button class="icon-btn" data-act="clear-search">${icon('x')}</button></div><div class="filterbar"><button class="filter-pill ${state.discounted?'active':''}" data-act="toggle-discount">${icon('filter')}ფილტრი${state.discounted?' ✓':''}</button><button class="filter-pill" data-act="sort">${icon('sort')}დალაგება</button><button class="filter-pill" data-act="route:categories">${icon('grid')}</button></div><div class="result-note">ნაპოვნია ${arr.length} პროდუქტი <small class="muted">(დემო)</small></div><div class="result-grid">${arr.length?arr.map(p=>`<article class="result-item"><div class="result-picture" data-act="product:${p.id}">${photo(p.image)}${p.badge?`<span class="result-badge">${p.badge}</span>`:''}<button class="result-fav" data-act="wish:${p.id}" aria-label="რჩეული">${icon('heart',state.wishes.has(p.id)?'purple':'dark')}</button></div><div class="result-title" data-act="product:${p.id}">${safe(p.title)}</div><div class="stars">★ ${p.rating} <small>(${p.reviews})</small></div><div class="result-bottom"><div><span class="amount">${pound(p.price,p.currency)}</span> ${p.oldPrice>p.price?`<del class="muted" style="font-size:3cqw">${pound(p.oldPrice,p.currency)}</del>`:''}</div><button class="add-mini" data-act="add:${p.id}" aria-label="კალათაში დამატება">${icon('cart','white')}</button></div></article>`).join(''):`<div class="empty-state" style="grid-column:span 2">${photo('shopping-bags.png')}<h2>პროდუქტი ვერ მოიძებნა</h2><p>სცადეთ სხვა სიტყვა ან გახსენით კატეგორიები.</p><button class="btn btn-purple" data-act="reset-filter">ყველა პროდუქტი</button></div>`}</div></main>`;}
  function detail(){let p=item(state.product)||state.items[0];const pics=state.product==='headphones'?[p.image,'watch-yellow.png','earbuds.png','headphones-black.png','headphones-pink.png']:[p.image,'headphones-purple.png','earbuds.png','sneakers.png','watch-yellow.png'];return `<main class="screen details-screen"><div class="detail-hero"><div class="detail-top">${buttonIcon('arrow-left','route:results')}<div class="row">${buttonIcon('heart',`wish:${p.id}`,state.wishes.has(p.id)?'purple':'dark')}${buttonIcon('share','share')}</div></div>${photo(state.gallery||p.image,'detail-product')}<span class="round360">360°</span></div><div class="gallery">${pics.map(n=>`<button class="${n===state.gallery?'selected':''}" data-act="gallery:${n}" aria-label="სურათის შეცვლა">${photo(n)}</button>`).join('')}</div><h1 class="detail-name">${safe(p.title)}</h1><div class="detail-review"><span class="stars">★ ${p.rating} <small>(${p.reviews} შეფასება)</small></span><span class="stock">მარაგშია</span></div><div class="detail-brand">ბრენდი: <strong style="color:#45207d">${safe(p.brand)}</strong></div><div class="detail-price"><strong>${pound(p.price,p.currency)}</strong>${p.oldPrice>p.price?`<del>${pound(p.oldPrice,p.currency)}</del><span class="discount-tag">-${Math.round((1-p.price/p.oldPrice)*100)}%</span>`:''}</div><div class="choices"><div><div class="title">ფერი</div><div class="swatches">${[['purple','#862cdb','headphones-purple.png'],['black','#1e1d26','headphones-black.png'],['white','#f7f5ff','earbuds.png'],['pink','#fda6bc','headphones-pink.png']].map(([n,c,img])=>`<button class="swatch ${state.color===n?'active':''}" data-act="color:${n}:${img}" aria-label="${n}"><span style="background:${c}"></span></button>`).join('')}</div></div><div><div class="title">რაოდენობა</div><div class="counter"><button data-act="detail-dec">−</button><span id="detail-qty">${state.detailQty||1}</span><button data-act="detail-inc">+</button></div></div></div><div class="detail-tabs">${[['description','აღწერა'],['specs','მახასიათებლები'],['reviews',`შეფასებები (${p.reviews})`]].map(([k,t])=>`<button class="${state.tab===k?'selected':''}" data-act="tab:${k}">${t}</button>`).join('')}</div><div class="detail-extra-actions"><button data-act="route:reviews">${icon('star','yellow')} შეფასებების ნახვა</button><button data-act="compare-product:${p.id}">${icon('grid','purple')} შედარება</button></div><p class="detail-tab-text">${state.tab==='description'?'ხარისხიანი პროდუქტი, კომფორტული დიზაინი და თანამედროვე ფუნქციები.':state.tab==='specs'?'ბრენდი: '+safe(p.brand)+' · კატეგორია: ელექტრონიკა · მდგომარეობა: ახალი.':'მომხმარებელთა დემო შეფასება: '+p.rating+' / 5.'}</p></main><div class="sticky-cta"><button class="btn btn-yellow" data-act="add:${p.id}:${state.detailQty||1}">${icon('cart')} კალათაში დამატება</button></div>`;}
  function cart(){const ids=Object.keys(state.cart).filter(id=>qty(id)>0&&item(id));return `<main class="screen has-nav cart-page">${header(`კალათა (${ids.length})`,'','home')}${ids.length?`<div class="cart-list">${ids.map(id=>{const p=item(id);const selected=state.cartSelected[id]!==false;return `<article class="cart-row"><button class="cart-check" style="${!selected?'background:white;border-color:#aaa':''}" data-act="select:${id}" aria-label="მონიშვნა">${selected?icon('check','white','sm'):''}</button>${photo(p.image,'cart-thumb')}<div class="cart-details"><div class="name">${safe(p.title)}</div><div class="price">${pound(p.price,p.currency)} ${p.oldPrice>p.price?`<del>${pound(p.oldPrice,p.currency)}</del>`:''}</div><div class="counter"><button data-act="dec:${id}">−</button><span>${qty(id)}</span><button data-act="inc:${id}">+</button></div></div><button class="cart-trash" data-act="remove:${id}" aria-label="წაშლა">${icon('trash')}</button></article>`;}).join('')}</div><div class="summary-box"><div class="summary-row"><span>ჯამი (${count()} პროდუქტი)</span><strong>${pound(subtotal())}</strong></div><div class="summary-row"><span>ფასდაკლება (შეკვეთის ბონუსი)</span><strong class="green">−${pound(sale())}</strong></div></div><div class="summary-total"><span>სულ გადასახდელი</span><strong>${pound(total()-shipping())}</strong></div><button class="btn btn-purple btn-full" data-act="route:checkout">შეკვეთის გაფორმება ${icon('arrow-right','white')}</button>`:`<div class="empty-state">${photo('shopping-bags.png')}<h2>კალათა ცარიელია</h2><p>დაამატეთ თქვენთვის სასურველი პროდუქტი.</p><button class="btn btn-yellow" data-act="route:home">პროდუქტების ნახვა</button></div>`}</main>`;}
  function checkout(){return `<main class="screen">${header('შეკვეთის გაფორმება','','cart')}<div class="stepper"><div class="step done"><span class="round">${icon('check','white')}</span>მისამართი</div><div class="step current"><span class="round">${icon('truck','white')}</span>მიწოდება</div><div class="step"><span class="round">${icon('credit-card')}</span>გადახდა</div></div><h2 class="section-heading">მიწოდების მეთოდი</h2><div style="margin-top:3cqw;">${[['courier','delivery-truck.png','კურიერის მიწოდება','1–2 სამუშაო დღე',0],['post','delivery-box.png','პაკეტის მიღება','მიიღეთ პაკეტის სადგურში',0],['express','delivery-bolt.png','სწრაფი მიწოდება','იმავე დღეს (თბილისი)',10]].map(([id,emoji,label,desc,price])=>`<button class="delivery-option ${state.shipping===id?'selected':''}" data-act="shipping:${id}"><span class="radio-circle"></span><span class="delivery-art">${photo(emoji)}</span><span class="delivery-text">${label}<small>${desc}</small></span><span class="delivery-price">${pound(price)}</span></button>`).join('')}</div><div class="address-box"><div class="address-title"><span>მისამართი:</span><button class="link" data-act="address">შეცვლა</button></div><div class="address-line">${icon('pin','purple','sm')}<span>${safe(state.address)}</span></div></div><button class="p3-checkout-payment" data-act="route:payment-methods">${icon('shield','purple','sm')} <span>გადახდის მეთოდი (დემო)</span> ${icon('chevron-right','purple','sm')}</button><div class="summary-total" style="margin-top:2cqw;"><span>სულ გადასახდელი:</span><strong>${pound(total())}</strong></div><button class="btn btn-yellow btn-full" data-act="place-order">გადახდაზე გადასვლა ${icon('arrow-right')}</button><p class="empty-sub" style="text-align:center;">დემო ვერსია — თანხა არ ჩამოგეჭრებათ.</p></main>`;}
  function field(name,placeholder,type='text',ic='user',extra=''){return `<label class="input-wrap">${icon(ic)}<input name="${name}" aria-label="${placeholder}" placeholder="${placeholder}" type="${type}" ${extra}></label>`;}
  function login(){return `<main class="screen">${buttonIcon('arrow-left','route:profile')}<div class="auth-title"><div><h1>შესვლა</h1><p>შედით თქვენს ანგარიშში</p></div>${photo('login-lock.png','auth-art')}</div><form id="loginForm" class="auth-fields">${field('email','ელ. ფოსტა ან ტელეფონი','text','mail','required')}${field('password','პაროლი','password','lock','required minlength="4"')}<div class="auth-options"><label class="checklabel"><input type="checkbox" name="remember" checked>დამახსოვრება</label><button type="button" class="link" data-act="forgot">პაროლი დაგავიწყდათ?</button></div><button class="btn btn-purple btn-full" type="submit">შესვლა</button></form><div class="auth-alternative">ან შედით სხვა ქსელებით</div><div class="social"><button data-act="social"><span class="google-g">G</span>Google-ით</button><button data-act="social"><span class="apple-logo">●</span>Apple-ით</button><button data-act="social"><span class="fb-logo">f</span>Facebook-ით</button></div><div class="auth-footer">არ გაქვთ ანგარიში? <button class="link" data-act="route:register">რეგისტრაცია</button></div></main>`;}
  function register(){return `<main class="screen">${buttonIcon('arrow-left','route:login')}<div class="auth-title" style="margin-top:4cqw;margin-bottom:3cqw"><div><h1>რეგისტრაცია</h1><p>შექმენით ახალი ანგარიში</p></div>${photo('register-user.png','auth-art')}</div><form id="registerForm" class="auth-fields">${field('fullname','სახელი და გვარი','text','user','required')}${field('email','ელ. ფოსტა','email','mail','required')}${field('phone','ტელეფონის ნომერი','tel','phone','required')}${field('password','პაროლი','password','lock','required minlength="6"')}${field('repeat','გაიმეორეთ პაროლი','password','lock','required minlength="6"')}<button class="btn btn-purple btn-full" style="margin-top:5cqw" type="submit">რეგისტრაცია</button><label class="checklabel" style="margin-top:2cqw"><input type="checkbox" name="terms" required><span>ვეთანხმები <span class="purple">მომსახურების პირობებს</span> და <span class="purple">კონფიდენციალურობის პოლიტიკას</span></span></label></form></main>`;}
  function favorites(){return `<main class="screen has-nav">${header('რჩეულები','','home')}<div class="result-grid">${[...state.wishes].map(id=>item(id)).filter(Boolean).map(p=>`<article class="result-item"><div class="result-picture" data-act="product:${p.id}">${photo(p.image)}<button class="result-fav" data-act="wish:${p.id}">${icon('heart','purple')}</button></div><div class="result-title">${safe(p.title)}</div><div class="result-bottom"><span class="amount">${pound(p.price,p.currency)}</span><button class="add-mini" data-act="add:${p.id}">${icon('cart','white')}</button></div></article>`).join('')||`<div class="empty-state" style="grid-column:span 2">${photo('shopping-bags.png')}<h2>რჩეულები ჯერ ცარიელია</h2><p>დააჭირეთ გულის ხატულას ნებისმიერ პროდუქტზე.</p><button class="btn btn-yellow" data-act="route:results">პროდუქტების ნახვა</button></div>`}</div></main>`;}
  function profile(){return `<main class="screen has-nav"><header class="appbar"><h1 class="page-title">პროფილი</h1>${buttonIcon('bell','route:notifications')}</header><div class="profile-card"><div class="avatar">${icon('user','white')}</div><div><div class="page-title" style="font-size:4.7cqw">${state.loggedIn?'დემო მომხმარებელი':'სტუმრის ანგარიში'}</div><div class="muted" style="font-size:3.5cqw">${state.loggedIn?'დემო ავტორიზაცია აქტიურია':'შესვლა ან რეგისტრაცია'}</div></div></div>${!state.loggedIn?`<button class="btn btn-purple btn-full" data-act="route:login">ანგარიშში შესვლა</button>`:`<button class="btn btn-white btn-full" data-act="logout">გამოსვლა</button>`}<div style="margin-top:5cqw">${[['gift','ჩემი შეკვეთები','orders'],['heart','რჩეული პროდუქტები','route:favorites'],['pin','მისამართის შეცვლა','address'],['shield','უსაფრთხოება','security'],['info','აპის შესახებ','about']].map(([i,title,a])=>`<button class="menuitem" data-act="${a}">${icon(i,'purple')}<span>${title}</span>${icon('chevron-right','muted','sm')}</button>`).join('')}</div></main>`;}
  function success(){return `<main class="screen"><div class="success-center"><div class="success-icon">${icon('check','purple')}</div><h1 class="page-title" style="font-size:6.5cqw">${state.loggedIn?'ლოკალური შეკვეთა შეიქმნა! 🎉':'შეკვეთის დემო დასრულდა! 🎉'}</h1><p class="empty-sub">${state.loggedIn?'შეკვეთა შენახულია და მარაგი დაჯავშნილია. გადახდა ან გაგზავნა არ განხორციელებულა.':'ნაჩვენებია შეკვეთის წარმატებით დასრულების ვიზუალური სცენარი. რეალური შეკვეთა ან გადახდა არ განხორციელებულა.'}</p><p class="page-title" style="margin:5cqw 0">${pound(state.lastTotal||0)}</p><button class="btn btn-white btn-full" data-act="route:orders">ჩემი შეკვეთები</button><button class="btn btn-yellow btn-full" data-act="route:home">მთავარზე დაბრუნება ${icon('arrow-right')}</button></div></main>`;}
  function modal(){ if(!state.modal)return ''; if(state.modal==='address')return `<div class="modal-backdrop" data-act="close-modal"><div class="modal-sheet" data-stop="true"><h2>მიწოდების მისამართი</h2><label class="input-wrap">${icon('pin')}<input id="newAddress" aria-label="მისამართი" value="${safe(state.address)}"></label><button class="btn btn-purple btn-full" data-act="save-address">შენახვა</button><button class="btn btn-white btn-full" style="margin-top:2cqw" data-act="close-modal">გაუქმება</button></div></div>`; if(state.modal==='sort')return `<div class="modal-backdrop" data-act="close-modal"><div class="modal-sheet" data-stop="true"><h2>პროდუქტების დალაგება</h2>${[['default','ნაგულისხმევი'],['low','ფასი: ზრდადობით'],['high','ფასი: კლებადობით']].map(([k,s])=>`<button class="menuitem" data-act="sortby:${k}">${icon(state.order===k?'check-circle':'circle',state.order===k?'purple':'muted')}<span>${s}</span></button>`).join('')}<button class="btn btn-white btn-full" style="margin-top:4cqw" data-act="close-modal">დახურვა</button></div></div>`;if(state.modal==='compare-add')return `<div class="modal-backdrop" data-act="close-modal"><div class="modal-sheet" data-stop="true"><h2>აირჩიეთ პროდუქტი</h2><div class="phase-modal-products">${state.items.filter(p=>!state.compare.includes(p.id)).map(p=>`<button data-act="compare-select:${p.id}">${photo(p.image)}<span>${safe(p.title)}</span><b>${pound(p.price,p.currency)}</b></button>`).join('')}</div><button class="btn btn-white btn-full" data-act="close-modal">დახურვა</button></div></div>`;if(state.modal==='review')return `<div class="modal-backdrop" data-act="close-modal"><div class="modal-sheet" data-stop="true"><h2>შეფასების დამატება (დემო)</h2><form id="reviewForm"><label class="phase-label" for="reviewRating">შეფასება</label><select id="reviewRating" name="rating" required><option value="5">★★★★★ — 5</option><option value="4">★★★★ — 4</option><option value="3">★★★ — 3</option><option value="2">★★ — 2</option><option value="1">★ — 1</option></select><label class="phase-label" for="reviewText">მოსაზრება</label><textarea id="reviewText" name="text" placeholder="დაწერეთ თქვენი შეფასება" minlength="5" required></textarea><button type="submit" class="btn btn-purple btn-full">შენახვა (ლოკალურად)</button></form></div></div>`;if(state.modal==='profile-edit')return `<div class="modal-backdrop" data-act="close-modal"><div class="modal-sheet" data-stop="true"><h2>პროფილის რედაქტირება</h2><label class="phase-label" for="phase2Name">სახელი</label><input id="phase2Name" class="phase-input" value="${safe(state.profileName)}"><label class="phase-label" for="phase2Email">ელ.ფოსტა</label><input id="phase2Email" class="phase-input" value="${safe(state.profileEmail)}" type="email"><button class="btn btn-purple btn-full" data-act="save-profile">შენახვა</button></div></div>`;return ''; }
  // Phase 2 — the second group of screen references. Demo data is local, never a real order/payment.
  const demoOrders = [];
  const statusLabels = {processing:'მიმდინარე',prepared:'გამზადებულია',shipped:'გაგზავნილია',delivered:'მიწოდებულია',cancelled:'გაუქმებული'};
  // No guest demo orders in the clean catalog.
  const formatKaDate = d => `${d.getDate()} ${['იან','თებ','მარ','აპრ','მაი','ივნ','ივლ','აგვ','სექ','ოქტ','ნოე','დეკ'][d.getMonth()]}, ${d.getFullYear()}`;
  const userOrders = () => state.orders;
  const orderById = () => state.orders.find(o=>o.id===state.activeOrder)||state.orders[0];
  const optButton = (label,act,selected=false) => `<button class="phase-chip ${selected?'selected':''}" data-act="${act}">${label}</button>`;
  const sectionBack = (title,back='profile',right='') => header(title,right,back);
  const tinyThumb = (id,cls='') => item(id)?photo(item(id).image,cls):photo('shopping-bags.png',cls);
  const productName = id => item(id)?.title||'პროდუქტი';
  const phaseBadge = (txt, color='purple') => `<span class="phase-badge ${color}">${txt}</span>`;
  const datedOrder = (o) => `<button class="order-card" data-act="order-open:${safe(o.id)}"><div class="order-head"><strong>№ ${safe(o.id)}</strong>${phaseBadge(statusLabels[o.status],o.status==='delivered'?'green':o.status==='cancelled'?'gray':'purple')}</div><span class="order-date">${safe(o.date)}</span><div class="order-row"><div class="order-thumbs">${o.lines.slice(0,3).map(l=>tinyThumb(l.id)).join('')}</div><div class="order-price"><strong>${pound(o.price,o.currency||'GBP')}</strong><small>(${o.lines.reduce((a,l)=>a+l.n,0)} პროდუქტი)</small></div></div></button>`;
  function orders(){const tab=state.orderTab; const arr=state.orders.filter(o=>tab==='all'||o.status===tab);return `<main class="screen phase-screen has-nav">${sectionBack('ShopEasy','profile')}<h1 class="phase-title">ჩემი შეკვეთები</h1><p class="phase-remark">${state.loggedIn?'ლოკალური შეკვეთები · გადახდისა და გაგზავნის გარეშე':'საჩვენებელი მონაცემები · რეალური შეკვეთები არ იგზავნება'}</p><div class="phase-tabs">${[['all','ყველა'],['processing','მიმდინარე'],['prepared','გამზადებული'],['shipped','გაგზავნილი'],['delivered','მიწოდებული'],['cancelled','გაუქმებული']].map(([k,l])=>optButton(l,`order-tab:${k}`,tab===k)).join('')}</div><div class="orders-stack">${arr.length?arr.map(datedOrder).join(''):`<div class="phase-empty">ამ კატეგორიაში შეკვეთები არ არის.</div>`}</div><button class="btn btn-yellow btn-full" data-act="route:home">შოპინგის გაგრძელება ${icon('arrow-right')}</button></main>`;}
  function orderDetails(){const o=orderById();if(!o)return orders();const stage=o.status==='delivered'?4:o.status==='shipped'?3:o.status==='cancelled'?1:2;return `<main class="screen phase-screen has-nav">${sectionBack('შეკვეთის დეტალები','orders')}<div class="phase-order-heading"><strong>№ ${safe(o.id)}</strong>${phaseBadge(statusLabels[o.status],o.status==='delivered'?'green':o.status==='cancelled'?'gray':'purple')}</div><p class="phase-remark">შექმნის თარიღი: ${safe(o.date)}${o.local?' · ლოკალური':' · დემო'}</p><div class="phase-progress">${[['შეკვეთა','check'],['მუშავდება','gift'],['გაგზავნილია','truck'],['მიღებულია','home']].map(([label,ico],i)=>`<div class="phase-step ${i<stage?'complete':''}"><span class="step-circle">${icon(ico,i<stage?'white':'gray')}</span><small>${label}</small></div>`).join('')}</div><h2 class="phase-h2">შეკვეთის პროდუქტები</h2><div class="order-detail-list">${o.lines.map(l=>`<div class="order-line">${(l.image?photo(l.image,'order-line-img'):tinyThumb(l.id,'order-line-img'))}<div class="order-line-info"><b>${safe(l.title||productName(l.id))}</b><small>${pound(l.unitPrice??item(l.id)?.price??0)} ×${l.n}</small></div>${phaseBadge('×'+l.n,'gray')}</div>`).join('')}</div><div class="phase-subtotal"><span>ჯამი</span><strong>${pound(o.price,o.currency||'GBP')}</strong></div><div class="phase-bottom-actions"><button class="btn btn-white btn-full" data-act="order-download">${icon('share','purple')} დეტალების კოპირება</button>${o.local?(['processing','prepared'].includes(o.status)?'<button class="btn btn-white btn-full" data-act="local-order-cancel:'+safe(o.id)+'">შეკვეთის გაუქმება</button>':''):'<button class="btn btn-yellow btn-full" data-act="route:tracking">მიწოდების ნახვა →</button>'}</div></main>`;}
  function tracking(){if(state.loggedIn)return orderDetails();const o=orderById();const stage=o?.status==='delivered'?4:o?.status==='cancelled'?1:3;const points=[['შეკვეთა მიღებულია','14 ნოე, 10:24'],['გამზადებულია რეგიონულ ცენტრში','15 ნოე, 08:40'],['მიწოდების გზაში','16 ნოე, 09:15'],['მიწოდება დაგეგმილია',o?.eta||'მოგვიანებით']];return `<main class="screen phase-screen has-nav">${sectionBack('მიწოდების თვალის დევნება','order-details')}<div class="tracking-art">${photo('phase2-van.png')}</div><div class="tracking-id">№ ${safe(o?.id||'ES-DEMO')}</div><p class="phase-remark">ტრეკინგის ნომერი: <strong>DEMO-${safe(o?.id||'000')}</strong> <button class="link" data-act="tracking-copy">კოპირება</button></p><div class="tracking-timeline">${points.map(([label,when],i)=>`<div class="tracking-entry ${i<stage?'done':''}"><span class="track-node">${i<stage?'✓':''}</span><div><b>${label}</b><small>${safe(when)}</small></div></div>`).join('')}</div><p class="phase-remark tracking-notice">საჩვენებელი ტრეკინგი — ინფორმაცია არ მოდის რეალური გადამზიდავისგან.</p><button class="btn btn-white btn-full" data-act="route:support">${icon('pin','purple')} დახმარება მიწოდებაზე</button></main>`;}
  function favorites(){const wished=[...state.wishes].map(item).filter(Boolean);return `<main class="screen phase-screen has-nav">${sectionBack('ShopEasy', 'home',buttonIcon('search','route:search'))}<div class="row between"><h1 class="phase-title">ჩემი რჩეულები (${wished.length})</h1>${buttonIcon('cart','route:cart')}</div>${wished.length?`<div class="wishlist-list">${wished.map(p=>`<div class="wish-line"><div class="wish-photo" data-act="product:${p.id}">${photo(p.image)}</div><div class="wish-info"><b>${safe(p.title)}</b><strong>${pound(p.price,p.currency)}</strong>${p.oldPrice>p.price?phaseBadge(`-${Math.round(100*(p.oldPrice-p.price)/p.oldPrice)}%`,'yellow'):''}</div><div class="wish-actions"><button aria-label="რჩეულიდან წაშლა" data-act="wish:${p.id}">${icon('heart','purple')}</button><button aria-label="კალათაში დამატება" class="wish-cart" data-act="add:${p.id}">${icon('cart','white')}</button></div></div>`).join('')}</div>`:`<div class="phase-empty">შენ ჯერ არ გაქვს დამატებული რჩეული პროდუქტი.<br><button class="btn btn-white" data-act="route:results">პროდუქტების დათვალიერება</button></div>`}<div class="row between"><h2 class="phase-h2">ჩემი სიები</h2><button class="phase-circle-button" data-act="toggle-lists">${state.listsOpen?'−':'+'}</button></div><button class="wish-list-link" data-act="route:comparison">${icon('heart','purple')} <span>პროდუქტების შედარება</span> ${icon('chevron-right','purple')}</button>${state.listsOpen?`<button class="wish-list-link" data-act="route:loyalty">${icon('gift','purple')} <span>საჩუქრების სია</span> ${icon('chevron-right','purple')}</button>`:''}</main>`;}
  function comparison(){const picks=state.compare.map(item).filter(Boolean).slice(0,3); const unit=(p,k)=>{if(k==='ფასი')return pound(p.price,p.currency);if(k==='რეიტინგი')return '★ '+p.rating;if(k==='ბრენდი')return p.brand;if(k==='შეფასებები')return p.reviews+' შეფასება';if(k==='გარანტია')return 'დემო';return p.category;};return `<main class="screen phase-screen has-nav">${sectionBack('პროდუქტების შედარება','favorites',buttonIcon('x','route:favorites'))}<div class="compare-grid" style="--n:${Math.max(2,picks.length)}">${picks.map(p=>`<div class="compare-product"><button class="compare-delete" data-act="compare-remove:${p.id}" aria-label="შედარებიდან წაშლა">${icon('trash','purple','sm')}</button>${photo(p.image)}<b>${safe(p.title)}</b><strong>${pound(p.price,p.currency)}</strong>${p.oldPrice>p.price?phaseBadge('-'+Math.round((1-p.price/p.oldPrice)*100)+'%','yellow'):''}</div>`).join('')}${picks.length<2?`<button class="compare-product compare-add" data-act="compare-add">+<small>პროდუქტის დამატება</small></button>`:''}</div>${picks.length>=2?`<div class="compare-table" style="--n:${Math.max(2,picks.length)}">${['ფასი','რეიტინგი','ბრენდი','შეფასებები','გარანტია','კატეგორია'].map(k=>`<div class="compare-row"><span>${k}</span><div class="compare-cells">${picks.map(p=>`<b>${safe(unit(p,k))}</b>`).join('')}</div></div>`).join('')}</div>`:''}<button class="btn btn-white btn-full" style="margin-top:5cqw" data-act="compare-add">+ სხვა პროდუქტის დამატება</button><button class="btn btn-yellow btn-full" style="margin-top:3cqw" data-act="compare-cart">${icon('cart')} მონიშნულების კალათაში დამატება</button></main>`;}
  function reviews(){const p=item(state.product)||state.items[0];if(!p)return `<main class="screen phase-screen has-nav">${sectionBack('შეფასებები','categories')}<div class="phase-empty">შეფასებისთვის ჯერ პროდუქტი არ არის ხელმისაწვდომი.</div></main>`;const shown=state.reviews.filter(r=>r.product===p.id);return `<main class="screen phase-screen has-nav">${sectionBack('შეფასებები','detail')}<div class="review-product">${photo(p.image)}<div><b>${safe(p.title)}</b><div class="review-rating"><strong>${(shown.length?shown.reduce((sum,r)=>sum+Number(r.rating),0)/shown.length:0).toFixed(1)}</strong></div><small>${shown.length} შეფასება ამ მოწყობილობაზე</small></div></div><button class="btn btn-yellow btn-full" data-act="review-write">✎ შეფასების დამატება</button><div class="phase-tabs review-tabs">${[['all','ყველა'],['positive','დადებითი'],['negative','უარყოფითი']].map(([k,l])=>optButton(l,`reviews-tab:${k}`,state.reviewsTab===k)).join('')}</div><div class="reviews-list">${shown.filter(r=>state.reviewsTab==='all'||(state.reviewsTab==='positive'?r.rating>=4:r.rating<4)).map(r=>`<article class="review-card"><div class="review-meta"><div class="review-avatar">${icon('user','purple')}</div><div><strong>${safe(r.author)}</strong><small>${safe(r.date)}</small></div><span class="review-stars">${'★'.repeat(r.rating)}</span></div><p>${safe(r.text)}</p><div class="review-tools"><button data-act="review-helpful">♡ სასარგებლოა</button><button data-act="route:support">პასუხის მოთხოვნა</button></div></article>`).join('')||'<div class="phase-empty">ამ ფილტრში შეფასებები არ არის.</div>'}</div></main>`;}
  function support(){const items=[['chat','ონლაინ ჩატი','დემო შეტყობინება'],['faq','დახმარების ცენტრი (FAQ)','ყველაზე ხშირი კითხვები'],['email','მიმართვის გაგზავნა','ადგილობრივი დემო ფორმა'],['phone','დარეკვის ინფორმაცია','საკონტაქტო მონაცემები არ არის დაკავშირებული']];return `<main class="screen phase-screen has-nav">${sectionBack('მხარდაჭერა','profile')}<div class="support-art">${photo('phase2-support.png')}</div><h1 class="phase-title" style="text-align:center">როგორ შეგვიძლია დაგეხმაროთ?</h1><div class="support-menu">${items.map(([act,t,d])=>`<button class="support-row" data-act="support-${act}"><span class="support-symbol">${act==='chat'?'▣':act==='faq'?'?':act==='email'?'✉':'☎'}</span><span><b>${t}</b><small>${d}</small></span>${icon('chevron-right','purple','sm')}</button>`).join('')}</div>${state.supportMode==='faq'?`<div class="support-panel"><h2 class="phase-h2">ხშირად დასმული კითხვები</h2>${[['როგორ ვნახო შეკვეთა?','გახსენით პროფილი → ჩემი შეკვეთები.'],['როგორ დავამატო პროდუქტი რჩეულებში?','შეეხეთ გულის ხატულას პროდუქტის გვერდზე.'],['გადახდა რეალურია?','არა, მიმდინარე ვერსია მხოლოდ დემოა.']].map(([q,a],i)=>`<button class="faq-item" data-act="faq:${i}"><b>${q}</b>${state.faqOpen===i?`<small>${a}</small>`:''}</button>`).join('')}</div>`:state.supportMode==='chat'||state.supportMode==='email'?`<div class="support-panel"><h2 class="phase-h2">${state.supportMode==='chat'?'შეტყობინების დემო':'მიმართვის დემო ფორმა'}</h2><div class="chat-lines">${state.supportMessages.map(m=>`<p class="chat-msg">${safe(m)}</p>`).join('')}</div><form id="supportForm"><label class="phase-label" for="supportText">შეტყობინება</label><textarea id="supportText" name="message" required minlength="2" placeholder="დაწერეთ შეკითხვა..."></textarea><button type="submit" class="btn btn-purple btn-full">დემო შეტყობინების შენახვა</button></form></div>`:''}</main>`;}
  const sampleNotices=[
    {id:'n1',type:'orders',title:'თქვენი შეკვეთა ES-784562',body:'შეკვეთა დამუშავების ეტაპზეა',when:'ახლახან',flag:'📦'},
    {id:'n2',type:'promos',title:'სპეციალური შეთავაზება 🎉',body:'ყურსასმენებზე ფასდაკლების დემო აქცია',when:'2 სთ წინ',flag:'🏷️'},
    {id:'n3',type:'other',title:'თქვენი მარაგი განახლდა',body:'შეამოწმეთ რჩეული პროდუქტები',when:'გუშინ',flag:'🔔'},
    {id:'n4',type:'other',title:'ლოიალობის ბონუსი 🎁',body:'+500 საჩვენებელი ქულა',when:'2 დღის წინ',flag:'🎁'}
  ];
  function notifications(){const arr=sampleNotices.filter(n=>state.noticeTab==='all'||n.type===state.noticeTab);return `<main class="screen phase-screen has-nav">${sectionBack('შეტყობინებები','profile')}<div class="phase-tabs">${[['all','ყველა'],['orders','შეკვეთები'],['promos','აქციები'],['other','სხვა']].map(([k,l])=>optButton(l,`notice-tab:${k}`,state.noticeTab===k)).join('')}</div><button class="link" data-act="notice-all-read" style="display:block;margin-left:auto">ყველას წაკითხულად მონიშვნა</button><div class="notification-stack">${arr.map(n=>`<button class="notice-card ${state.readNotices.includes(n.id)?'is-read':''}" data-act="notice-open:${n.id}"><span class="notice-icon">${n.flag}</span><span class="notice-copy"><b>${n.title}</b><small>${n.body}</small><em>${n.when}</em></span>${state.readNotices.includes(n.id)?'':'<span class="notice-dot"></span>'}</button>`).join('')}</div></main>`;}
  function loyalty(){return `<main class="screen phase-screen has-nav">${sectionBack('ლოიალობის პროგრამა','profile')}<div class="loyalty-center">${photo('phase2-crown.png','loyalty-crown')}<h1 class="phase-title">ლოიალობის პროგრამა</h1></div><div class="loyalty-hero"><div class="loyalty-level">Gold წევრი</div><div class="loyalty-total">${state.points.toLocaleString('en-GB')} <small>ქულა</small></div>${photo('phase2-crown.png','loyalty-hero-art')}<div class="loyalty-progress"><span style="width:${Math.min(100,(state.points/20000)*100)}%"></span></div><div class="row between"><small>შემდეგი დონე: Platinum</small><small>20,000 ქულა</small></div></div><h2 class="phase-h2">თქვენი უპირატესობები</h2><div class="loyalty-benefits"><div><b>％</b><span>სპეციალური ფასდაკლებები</span></div><div>${icon('truck','purple','big')}<span>უფასო მიწოდება</span></div><div><b>♛</b><span>პრიორიტეტული მხარდაჭერა</span></div></div><button class="btn btn-yellow btn-full" data-act="loyalty-redeem">${icon('gift')} ${state.couponRedeemed?'დემო კუპონი გააქტიურებულია':'ქულების გამოყენება'}</button><p class="phase-remark" style="text-align:center">ქულები საჩვენებელია; რეალურ ბონუსზე არ იცვლება.</p></main>`;}
  function profile(){return `<main class="screen phase-screen has-nav">${sectionBack('ჩემი პროფილი','home')}<button class="phase-user" data-act="profile-edit"><span class="user-avatar">${icon('user','purple')}</span><span><b>${safe(state.profileName)}</b><small>${safe(state.profileEmail)}</small></span>${icon('chevron-right','purple','sm')}</button><div class="profile-link-list">${[['user','პირადი მონაცემები','profile-edit'],['pin','მისამართები','route:addresses'],['cart','გადახდის მეთოდები','route:payment-methods'],['gift','ჩემი შეკვეთები','route:orders'],['heart','რჩეულები და შედარება','route:favorites'],['bell','შეტყობინებები','route:notifications'],['bell','შეტყობინებების მართვა','route:notification-settings'],['shield','ანგარიშის უსაფრთხოება','route:account-security'],['gift','სასაჩუქრე ბარათები','route:gift-cards'],['truck','მიწოდების არჩევა','route:delivery-pickup'],['info','დახმარების ცენტრი','route:help-center'],['info','იურიდიული ინფორმაცია','route:legal-center'],['grid','ადმინ პანელი (დემო)','route:admin-dashboard'],['gift','ლოიალობის პროგრამა','route:loyalty'],['shield','უსაფრთხოება (2FA)','security'],['info','მხარდაჭერის ცენტრი','route:support'],['gift','ბრენდები','route:brands'],['star','აქციები და კოლექციები','route:promotions'],['refresh','დაბრუნების მოთხოვნა','route:return-request'],['clock','დაბრუნების სტატუსი','route:return-status']].map(([img,txt,act])=>`<button class="profile-link" data-act="${act}">${icon(img,'purple')}<span>${txt}</span>${icon('chevron-right','purple','sm')}</button>`).join('')}</div><div class="profile-secondary">${state.loggedIn?`<button class="btn btn-white btn-full" data-act="logout">გამოსვლა (დემო)</button>`:`<button class="btn btn-purple btn-full" data-act="route:login">შესვლა / რეგისტრაცია</button>`}</div></main>`;}

  // Phase 3 / Screens 21–30. Reference content is illustrative; all workflows local/demo.
  const p3Art = (name,cls='') => photo('phase3-'+name+'.png',cls);
  const p3Brands = [
    {id:'nova',name:'Nova',label:'ტექნოლოგია',art:'phone',products:['phone','headphones']},
    {id:'motion',name:'Motion',label:'სპორტი',art:'sneakers',products:['sneakers','dumbbell']},
    {id:'luna',name:'Luna',label:'მოდა',art:'bag',products:['tshirt','cosmetics']},
    {id:'pulse',name:'Pulse',label:'აქსესუარები',art:'watch',products:['watch','earbuds']},
    {id:'violet',name:'Violet',label:'სილამაზე',art:'perfume',products:['cosmetics','pink']},
    {id:'form',name:'Form',label:'ინტერიერი',art:'chair',products:['sofa','tshirt']}
  ];
  const p3StoredAddresses = read('p3_addresses', [
    {id:'a1',name:'სახლი',city:'თბილისი',street:'ვაჟა-ფშაველას გამზირი 24, ბინა 12',zip:'0179'},
    {id:'a2',name:'სამსახური',city:'თბილისი',street:'ყაზბეგის გამზირი 15',zip:'0160'}
  ]);
  state.p3Addresses = Array.isArray(p3StoredAddresses)?p3StoredAddresses:[];
  state.p3AddressId = read('p3_address_id','a1');
  const initialDelivery=state.p3Addresses.find(a=>a.id===state.p3AddressId);if(initialDelivery)state.address=initialDelivery.city+', '+initialDelivery.street;
  state.p3Payment = read('p3_payment','demo-visa');
  state.p3PaymentExtra = read('p3_payment_extra',[]);
  state.p3Returns = read('p3_returns',[
    {id:'RMA-2026-0148',orderId:'ES-784421',product:'headphones',reason:'დაზიანებული შეფუთვა (საჩვენებელი)',date:'2026-11-29',status:'processing'}
  ]);
  state.p3ActiveReturn = read('p3_return_id','RMA-2026-0148');
  state.p3Phone = read('p3_phone','');
  state.p3Brand = 'luna';
  state.p3BrandFilter = 'all';
  state.p3BrandsQuery = '';
  state.p3Subcat = 'all';
  state.p3PromoFilter = 'all';
  state.p3Collection = 'all';
  const p3Save=()=>{try{
    const values={p3_addresses:state.p3Addresses,p3_address_id:state.p3AddressId,p3_payment:state.p3Payment,p3_payment_extra:state.p3PaymentExtra,p3_returns:state.p3Returns,p3_return_id:state.p3ActiveReturn,p3_phone:state.p3Phone};
    Object.entries(values).forEach(([k,v])=>localStorage.setItem('se_'+k,JSON.stringify(v)));
  }catch(_){}};
  const p3SelectedAddress=()=>state.p3Addresses.find(a=>a.id===state.p3AddressId)||state.p3Addresses[0];
  const p3DemoNotice = `<p class="p3-smallnotice">საჩვენებელი მაღაზია • რეალური ოპერაციები არ სრულდება</p>`;
  const p3Nav=()=>nav();
  const p3Back = (back='profile')=>`<div class="p3-appbar"><button class="p3-back" data-act="route:${back}" aria-label="უკან დაბრუნება">${icon('arrow-left','purple')}</button><button class="p3-identity" data-act="route:home">${photo('brand-bags.png')}<span>Shop<span class="p3-yellow">Easy</span></span></button><div class="p3-appbar-icons">${buttonIcon('search','route:search','purple')}${buttonIcon('bell','route:notifications','purple')}</div></div>`;
  const p3Shell=(heading,desc,eyebrow,inner,back='profile',withNav=true)=>`<main class="screen p3-screen ${withNav?'has-nav':''}">${p3Back(back)}<div class="p3-titles"><div class="p3-eyebrow">${eyebrow}</div><h1>${heading}</h1><p>${desc}</p></div>${inner}</main>`;
  const p3Title=(s,right='')=>`<div class="p3-section-title"><h2>${s}</h2>${right}</div>`;
  const p3Pill=(s,act,on=false)=>`<button class="p3-pill ${on?'sel':''}" data-act="${act}">${s}</button>`;
  const p3Card=(id, art, label, price, old='',badge='',action='')=>{const p=baseItem(id);return p?referenceProductCard(p,0):'';};
  function p3Subcategories(){
    const subs=[['all','ყველა'],['phones','სმარტფონები'],['audio','ყურსასმენები'],['watches','ჭკვიანი საათები'],['accessories','აქსესუარები']];
    const tiles=[['სმარტფონები','phone','phones','128 პროდუქტი'],['ყურსასმენები','headphones','audio','186 პროდუქტი'],['ჭკვიანი საათები','watch','watches','74 პროდუქტი'],['აქსესუარები','shoppingbag','accessories','310 პროდუქტი']];
    const p=[['headphones','headphones','ყურსასმენები Pro',129,189,'-25%','audio'],['watch','watch','Smart Watch X',299,0,'-20%','watches'],['phone','phone','Nova Phone',499,0,'','phones'],['earbuds','headphones','Wireless Earbuds',79,99,'-15%','audio']].filter(v=>state.p3Subcat==='all'||v[6]===state.p3Subcat);
    return p3Shell('ელექტრონიკა','აღმოაჩინე ახალი ტექნოლოგიები საუკეთესო შეთავაზებებით','კატეგორია / ელექტრონიკა',`<button class="p3-hero p3-electro" data-act="p3-promo" aria-label="ელექტრონიკის აქციები"><span><strong>ყველაფერი ტექნოლოგიებისთვის</strong><small>ახალი მოდელები • ფასდაკლება -35%-მდე</small><em>აღმოაჩინე →</em></span>${p3Art('headphones')}</button><div class="p3-search">${icon('search','purple')}<input id="p3CatSearch" placeholder="პროდუქტის მოძებნა ელექტრონიკაში..." aria-label="მოძებნე პროდუქტი"></div>${p3Title('ქვეკატეგორიები',`<button class="link" data-act="route:brands">ყველა →</button>`)}<div class="p3-tiles">${tiles.map(([n,img,k,quantity])=>`<button class="p3-tile" data-act="p3-sub:${k}">${p3Art(img)}<b>${n}</b><small>${quantity}</small></button>`).join('')}</div>${p3Title('პოპულარული პროდუქტები')}<div class="p3-chip-row">${subs.map(([k,n])=>p3Pill(n,'p3-sub:'+k,state.p3Subcat===k)).join('')}</div><div class="p3-grid">${p.length?p.map(v=>p3Card(...v.slice(0,6))).join(''):'<p>პროდუქტები არ მოიძებნა</p>'}</div>`,'categories');
  }
  function p3BrandsPage(){
    const bs=p3Brands.filter(b=>(b.name+b.label).toLowerCase().includes(state.p3BrandsQuery.toLowerCase())&&(state.p3BrandFilter==='all'||(state.p3BrandFilter==='tech'?['nova','pulse']:state.p3BrandFilter==='fashion'?['luna','motion']:['violet','form']).includes(b.id)));
    return p3Shell('ბრენდები','იპოვე შენი საყვარელი ბრენდები და მათი კოლექციები','აღმოაჩინე',`<button class="p3-brand-feature" data-act="p3-brand:luna"><span><b>გამორჩეული ბრენდები ✦</b><small>აღმოაჩინე სეზონის საუკეთესო კოლექციები</small></span>${p3Art('bag')}</button><div class="p3-search">${icon('search','purple')}<input id="p3BrandSearch" value="${safe(state.p3BrandsQuery)}" placeholder="ბრენდის ძებნა..." aria-label="ბრენდის ძებნა"></div><div class="p3-chip-row">${[['all','ყველა'],['tech','ტექნოლოგია'],['fashion','მოდა'],['other','სხვა']].map(([k,s])=>p3Pill(s,'p3-brand-filter:'+k,k===state.p3BrandFilter)).join('')}</div>${p3Title('პოპულარული ბრენდები',`<small id="p3BrandCount">ნაპოვნია ${bs.length}</small>`)}<div class="p3-brand-grid">${bs.map(b=>`<button class="p3-brand-card" data-brand="${b.id}" data-act="p3-brand:${b.id}">${p3Art(b.art)}<span><b>${b.name}</b><small>${b.label}</small></span></button>`).join('')}</div>${p3Title('ყველა ბრენდი')}<div class="p3-line-card">A — Atelier · Arcadia · Aura</div><button class="p3-outline" data-act="route:collections">კოლექციების ნახვა →</button>`,'categories');
  }
  function p3BrandStore(){
    const b=p3Brands.find(x=>x.id===state.p3Brand)||p3Brands[2];
    const isLuna=b.id==='luna';
    return p3Shell('', '', '',`<div class="p3-brand-hero"><div class="p3-brand-hero-copy"><b>${safe(b.name.toUpperCase())}</b><h1>${isLuna?'შენი სტილის ახალი ისტორია':'აღმოაჩინე '+safe(b.name)}</h1><small>ნაზი დეტალები, გამორჩეული კოლექციები</small></div>${p3Art(b.art)}</div><div class="p3-brand-info"><div><b>${safe(b.name.toUpperCase())} ATELIER</b><small>★ 4.9 · 128 პროდუქტი · Premium Collection</small></div><span class="p3-tag">✓ ოფიციალური</span></div><div class="p3-chip-row">${['ყველა','ჩანთები','სუნამო','ტანსაცმელი'].map((l,i)=>p3Pill(l,'p3-brand-tab:'+i,state.p3BrandTab===i||(!state.p3BrandTab&&i===0))).join('')}</div><button class="p3-soft-banner" data-act="route:collections"><span><b>შეინარჩუნე სტილი</b><small>ახალი კოლექციები -25%-მდე</small></span>${p3Art('gift')}</button>${p3Title('ბრენდის ბესტსელერები',`<button class="link" data-act="route:collections">ყველას ნახვა →</button>`)}<div class="p3-grid">${p3Card('tshirt',b.art,safe(b.name)+' '+(isLuna?'Luna':'Signature'),189,249,'-21%')}${p3Card('cosmetics','perfume',safe(b.name)+' Violet',119,159,'-25%')}</div>`,'brands');
  }
  function p3Promotions(){
    const list=[['headphones','headphones','ყურსასმენები Pro',279,399,'-30%','electronics'],['tshirt','bag','ქალის ჩანთა Luna',189,289,'-35%','fashion'],['watch','watch','Smart Watch X',239,299,'-20%','electronics'],['sneakers','sneakers','Runner Sneakers',159,199,'-20%','fashion']].filter(x=>state.p3PromoFilter==='all'||x[6]===state.p3PromoFilter);
    return p3Shell('აქციები და ფასდაკლებები','დღის ყველაზე ხელსაყრელი შეთავაზებები','სპეციალური შეთავაზებები',`<div class="p3-hero p3-flash"><span><b class="p3-chip-light">⚡ FLASH SALE</b><strong>-60%-მდე</strong><small>ფასდაკლებების დემო კოლექცია</small><em>შეარჩიე →</em></span>${p3Art('gift')}</div><div class="p3-promo-timer"><b>ფლეშ აქციის დემო</b><span>შეზღუდული შეთავაზებების ვიზუალური მაგალითი</span></div><div class="p3-chip-row">${[['all','ყველა'],['electronics','ელექტრონიკა'],['fashion','მოდა']].map(([k,s])=>p3Pill(s,'p3-promo-filter:'+k,k===state.p3PromoFilter)).join('')}</div>${p3Title('დღის ტოპ შეთავაზებები',`<button class="link" data-act="route:collections">ყველა →</button>`)}<div class="p3-grid">${list.map(v=>p3Card(...v.slice(0,6))).join('')}</div><button class="p3-bottom-promo" data-act="route:collections">კოდი: HELLO20 · დემო შეთავაზება →</button>`,'home');
  }
  function p3Collections(){
    const list=[['Purple Mood','24 პროდუქტი','bag','luna'],['საჩუქრის არჩევანი','46 პროდუქტი','gift','luna'],['აქტიური დღე','38 პროდუქტი','sneakers','motion'],['Beauty Edit','29 პროდუქტი','perfume','violet']];
    return p3Shell('კოლექციები','აღმოაჩინე სპეციალურად შერჩეული პროდუქტების ნაკრებები','შთაგონება ყოველდღე',`<div class="p3-hero p3-collections-hero"><span><b class="p3-chip-light">ახალი სეზონი</b><strong>SOFT & SUNNY</strong><small>ნაზი ფერები, მსუბუქი დეტალები</small><em>კოლექციები →</em></span>${p3Art('chair')}</div>${p3Title('რჩეული კოლექციები',`<small>სულ 4</small>`)}<div class="p3-collection-grid">${list.map(([name,q,art,brand])=>`<button class="p3-collection-card" data-act="p3-brand:${brand}"><div>${p3Art(art)}</div><b>${name}</b><small>${q} · შთაგონება</small></button>`).join('')}</div>`,'home');
  }
  function p3Addresses(){
    const arr=state.p3Addresses;
    return p3Shell('მისამართები','შეინახე მიწოდების მისამართები სწრაფი შეკვეთისთვის','ჩემი ანგარიში',`<div class="p3-delivery-banner"><span><b>მიწოდება მარტივად</b><small>აირჩიე სასურველი მისამართი და მიიღე შეკვეთა დროულად</small></span>${p3Art('van')}</div>${p3Title('შენახული მისამართები',`<small>${arr.length} მისამართი</small>`)}<div class="p3-address-list">${arr.length?arr.map(a=>`<article class="p3-address ${a.id===state.p3AddressId?'active':''}"><button class="p3-address-top" data-act="p3-address-select:${safe(a.id)}"><span class="p3-address-icon">⌂</span><span><b>${safe(a.name)}</b><small>${a.id===state.p3AddressId?'ძირითადი მისამართი':'დამატებითი მისამართი'}</small></span>${a.id===state.p3AddressId?'<em>✓ აქტიური</em>':'<em>○</em>'}</button><div class="p3-address-body"><strong>${safe(a.city)}</strong><small>${safe(a.street)}</small><small>საქართველო · ${safe(a.zip)}</small></div><div class="p3-address-actions"><button data-act="p3-address-edit:${safe(a.id)}">✎ რედაქტირება</button><button data-act="p3-address-delete:${safe(a.id)}">${a.id===state.p3AddressId?'♡ გაზიარება':'წაშლა'}</button></div></article>`).join(''):'<p class="p3-line-card">ჯერ მისამართები არ არის დამატებული.</p>'}</div><button class="btn btn-yellow btn-full" data-act="p3-address-new">+ ახალი მისამართის დამატება</button>${state.p3AddressFromCheckout?'<button class="p3-outline" data-act="route:checkout">შეკვეთის გაფორმებაზე დაბრუნება →</button>':''}`,(state.p3AddressFromCheckout?'checkout':'profile'));
  }
  const p3Payments=()=>[
    {id:'demo-visa',name:'VISA',last:'2846',expiry:'08/29',art:'VISA',color:'purple'},
    {id:'demo-mastercard',name:'Mastercard',last:'7321',expiry:'05/28',art:'MC',color:'orange'},
    ...state.p3PaymentExtra
  ];
  function p3PaymentMethods(){
    const pay=p3Payments();
    return p3Shell('გადახდის მეთოდები','შეარჩიე სასურველი დემო გადახდის მეთოდი','უსაფრთხო გადახდები',`<div class="p3-method-note">${icon('shield','purple')} <b>დაცული ინფორმაცია</b><span>რეალური ბარათის მონაცემები არ ინახება</span></div>${p3Title('შენახული ბარათები',`<small>${pay.length} დემო მეთოდი</small>`)}<button class="p3-credit-card" data-act="p3-payment-select:demo-visa"><span>VISA <em>${state.p3Payment==='demo-visa'?'✓ არჩეული':''}</em></span><strong>•••• &nbsp; •••• &nbsp; 2846</strong><small>DEMO CARD <span>08/29</span></small></button><div class="p3-payment-rows">${pay.filter(x=>x.id!=='demo-visa').map(x=>`<button data-act="p3-payment-select:${safe(x.id)}"><span class="p3-card-logo">${safe(x.art)}</span><span><b>${safe(x.name)} •••• ${safe(x.last)}</b><small>ვადა ${safe(x.expiry)}</small></span>${state.p3Payment===x.id?'<em>✓ არჩეული</em>':'•••'}</button>`).join('')}</div>${p3Title('სხვა გადახდები')}<button class="p3-payment-other" data-act="p3-payment-select:cash">${icon('gift','purple')}<span><b>ნაღდი ფული მიწოდებისას</b><small>საჩვენებელი გადახდის ვარიანტი</small></span>${state.p3Payment==='cash'?'✓':icon('chevron-right','purple','sm')}</button><div class="p3-bottom-space"></div><button class="btn btn-yellow btn-full" data-act="p3-payment-new">+ ახალი დემო მეთოდის დამატება</button>${p3DemoNotice}`,'profile');
  }
  function p3EditProfile(){
    return p3Shell('პროფილის რედაქტირება','განაახლე შენი პერსონალური ინფორმაცია','პირადი ანგარიში',`<div class="p3-avatar-block"><div class="p3-big-avatar">${icon('user','purple','big')}</div><small>პირადი პროფილი</small></div><form id="p3ProfileForm" class="p3-form"><label>სახელი და გვარი<input type="text" name="name" minlength="2" maxlength="80" value="${safe(state.profileName)}" required></label><label>ელ. ფოსტა<input type="email" name="email" value="${safe(state.profileEmail)}" required></label><label>ტელეფონის ნომერი<input type="tel" name="phone" value="${safe(state.p3Phone)}" placeholder="+995 5XX XX XX XX"></label><label>დაბადების თარიღი (არასავალდებულო)<input type="date" name="birthday" max="${new Date().toISOString().slice(0,10)}" value="${safe(read('p3_birth',''))}"></label><button type="button" class="p3-menu-card" data-act="route:addresses"><span>მიწოდების მისამართების მართვა</span> ${icon('chevron-right','purple','sm')}</button><button type="submit" class="btn btn-yellow btn-full">✓ ცვლილებების შენახვა</button></form><p class="p3-smallnotice">ცვლილებები ინახება მხოლოდ ამ ბრაუზერში (დემო).</p>`,'profile');
  }
  const p3ReturnCurrent=()=>state.p3Returns.find(r=>r.id===state.p3ActiveReturn)||state.p3Returns[0];
  function p3ReturnRequest(){
    const o=state.orders.find(x=>x.status==='delivered')||state.orders[0];
    const candidate=o?.lines.find(l=>item(l.id))?.id||state.items[0]?.id;
    const id=state.p3ReturnProduct||candidate;
    const p=item(id)||state.items[0];
    return p3Shell('დაბრუნების მოთხოვნა','აირჩიე პროდუქტი და მიუთითე მიზეზი','დაბრუნება და გარანტია',`<div class="p3-return-order">✓ <span><b>შეკვეთა №${safe(o?.id||'ES-DEMO')}</b><small>საჩვენებელი შეკვეთა • დემო რეჟიმი</small></span></div><div class="p3-return-product">${photo(p.image)}<div><b>${safe(p.title)}</b><small>${safe(p.brand)} • 1 ცალი</small><strong>${pound(p.price,p.currency)}</strong></div><span>✓</span></div><form id="p3ReturnForm" class="p3-form"><label>დაბრუნების მიზეზი<select name="reason" required><option value="">აირჩიე მიზეზი</option><option>პროდუქტი დაზიანებულია</option><option>არასწორი ზომა ან ფერი</option><option>შეკვეთა არ შეესაბამება აღწერას</option><option>სხვა მიზეზი</option></select></label><label>დამატებითი კომენტარი<textarea name="comment" maxlength="500" rows="4" placeholder="მოკლედ აღწერე დაბრუნების მიზეზი..."></textarea></label><label class="p3-upload"><input id="p3Proof" type="file" name="proof" accept="image/png,image/jpeg,image/webp" /><span>⊕</span> აირჩიე ფოტო (არ იტვირთება სერვერზე)</label><div class="p3-total"><span>საჩვენებელი თანხა</span><b>${pound(p.price,p.currency)}</b></div><button class="btn btn-yellow btn-full" type="submit">დაბრუნების მოთხოვნის შექმნა →</button></form>${p3DemoNotice}`,'orders');
  }
  function p3ReturnStatus(){
    const r=p3ReturnCurrent();
    const stages=[['მოთხოვნა მიღებულია','მოთხოვნის მონაცემები შენახულია'],['მოთხოვნა დამუშავებაშია','მიმდინარეობს საჩვენებელი შემოწმება'],['პროდუქტის დაბრუნება','მოლოდინში'],['თანხის დაბრუნება','მოლოდინში']];
    return p3Shell('დაბრუნების სტატუსი','თვალი ადევნე დაბრუნების პროცესს','დაბრუნების ისტორია',r?`<div class="p3-status-hero"><span>↺</span><h2>${r.status==='done'?'დასრულებულია':'მოთხოვნა მიღებულია'}</h2><small>${safe(r.id)} · ${safe(r.date)}</small><b class="p3-tag">● ${r.status==='done'?'დასრულებული':'დამუშავებაში'}</b></div>${p3Title('დაბრუნების პროგრესი',`<small>${r.status==='done'?'4 / 4':'2 / 4'} ნაბიჯი</small>`)}<div class="p3-return-timeline">${stages.map(([title,desc],i)=>`<div class="p3-timeline-row ${i<(r.status==='done'?4:2)?'complete':''}"><span class="p3-timeline-dot">${i<(r.status==='done'?4:2)?'✓':i===2?'↗':'○'}</span><div><b>${title}</b><small>${desc}</small></div></div>`).join('')}</div>${p3Title('დაბრუნებული პროდუქტი')}<div class="p3-return-product">${photo(item(r.product)?.image||'headphones-purple.png')}<div><b>${safe(item(r.product)?.title||'პროდუქტი')}</b><small>1 პროდუქტი • დემო</small><strong>${pound(item(r.product)?.price||0)}</strong></div></div><button class="btn btn-yellow btn-full" data-act="route:orders">შეკვეთების ისტორიაში დაბრუნება →</button>`:`<div class="p3-line-card">დაბრუნების მოთხოვნები არ მოიძებნა</div><button class="btn btn-yellow btn-full" data-act="route:return-request">დაბრუნების შექმნა</button>`,'profile');
  }

  function p3Modal(){
    if(state.modal==='p3-address'){
      const a=state.p3Addresses.find(x=>x.id===state.p3EditingAddress)||{name:'',city:'',street:'',zip:''};
      return `<div class="modal-backdrop" data-act="close-modal"><div class="modal-sheet p3-modal" data-stop="true"><h2>${state.p3EditingAddress?'მისამართის რედაქტირება':'ახალი მისამართი'}</h2><form id="p3AddressForm" class="p3-form"><label>სახელი (მაგალითად, სახლი)<input name="name" value="${safe(a.name)}" placeholder="სახლი" maxlength="35" required></label><label>ქალაქი<input name="city" value="${safe(a.city)}" maxlength="80" required></label><label>ქუჩა და შენობა<input name="street" value="${safe(a.street)}" maxlength="180" required></label><label>საფოსტო ინდექსი<input name="zip" value="${safe(a.zip)}" maxlength="12" required></label><button class="btn btn-yellow btn-full" type="submit">მისამართის შენახვა</button></form><button class="p3-outline" data-act="close-modal">გაუქმება</button></div></div>`;
    }
    if(state.modal==='p3-address-confirm')return `<div class="modal-backdrop" data-act="close-modal"><div class="modal-sheet p3-modal" data-stop="true"><h2>წავშალოთ მისამართი?</h2><p>შენახული მისამართის წაშლა მხოლოდ ამ ბრაუზერზე იმოქმედებს.</p><button class="btn btn-purple btn-full" data-act="p3-confirm-remove">მისამართის წაშლა</button><button class="p3-outline" data-act="close-modal">გაუქმება</button></div></div>`;
    if(state.modal==='p3-payment')return `<div class="modal-backdrop" data-act="close-modal"><div class="modal-sheet p3-modal" data-stop="true"><h2>დემო გადახდის მეთოდი</h2><p>საიტი არ იღებს ბარათის ნომერს ან უსაფრთხოების კოდს. დაამატე მხოლოდ სატესტო მეთოდი.</p><button class="btn btn-yellow btn-full" data-act="p3-payment-create">სატესტო მეთოდის დამატება</button><button class="p3-outline" data-act="close-modal">გაუქმება</button></div></div>`;
    return '';
  }

  // Phase 4: user settings + demonstration-only admin tooling.
  const p4Photos = {headphones:'product_headphones.png',phone:'product_phone.png',bag:'product_bag.png',watch:'product_watch.png',sneakers:'product_sneakers.png',perfume:'product_perfume.png',shoppingbag:'product_shoppingbag.png'};
  const p4StockDefaults = [
    {id:'headphones',sku:'ES-HP-01',title:'ყურსასმენები Pro',price:279,stock:248,status:'active',img:'headphones'},
    {id:'phone',sku:'ES-MB-02',title:'სმარტფონი Nova X',price:1299,stock:54,status:'active',img:'phone'},
    {id:'bag',sku:'ES-BG-03',title:'ქალის ჩანთა Luna',price:189,stock:7,status:'low',img:'bag'},
    {id:'watch',sku:'ES-SW-04',title:'ჭკვიანი საათი Fit',price:199,stock:312,status:'active',img:'watch'},
    {id:'sneakers',sku:'ES-SN-05',title:'სპორტული ფეხსაცმელი Runner',price:229,stock:65,status:'active',img:'sneakers'},
    {id:'perfume',sku:'ES-PR-06',title:'პარფიუმერია Bloom',price:89,stock:3,status:'low',img:'perfume'}
  ];
  const p4OrderDefaults = [
    {id:'ES-10482',customer:'ნინო მ.',price:279,status:'new',product:'headphones'},
    {id:'ES-10481',customer:'გიორგი გ.',price:1299,status:'processing',product:'phone'},
    {id:'ES-10480',customer:'მარიამ გ.',price:189,status:'shipped',product:'bag'},
    {id:'ES-10479',customer:'ლუკა დ.',price:199,status:'new',product:'watch'},
    {id:'ES-10478',customer:'სალომე ბ.',price:229,status:'delivered',product:'sneakers'}
  ];
  const p4DefaultPreferences = {order:true,returns:true,security:true,personal:true,discount:false,newsletter:false};
  state.p4Prefs = {...p4DefaultPreferences,...read('p4_prefs',{})};
  state.p4Security = read('p4_security',{passkey:false,authenticator:false,session:false});
  state.p4GiftAmount = 100;
  state.p4SupportFAQ = -1;
  state.p4Pickup = read('p4_pickup','courier');
  state.p4Stocks = read('p4_stocks',p4StockDefaults);
  state.p4AdminOrders = read('p4_admin_orders',p4OrderDefaults);
  state.p4AdminTab='all';state.p4ProductTab='all';state.p4AdminQuery='';state.p4HelpSearch='';state.p4Modal='';state.p4ActiveId='';
  state.p4AdminPeriod='30';
  const p4Save = () => {try{const data={p4_prefs:state.p4Prefs,p4_security:state.p4Security,p4_pickup:state.p4Pickup,p4_stocks:state.p4Stocks,p4_admin_orders:state.p4AdminOrders};Object.entries(data).forEach(([k,v])=>localStorage.setItem('se_'+k,JSON.stringify(v)));}catch(_){}};
  const p4Img=(name,cls='')=>photo(name,cls);
  const p4Art=(n,cls='')=>p4Img(n+'_3d.png',cls);
  const p4ProductImg=(p)=>p4Img(p4Photos[p.img]||'product_shoppingbag.png','p4-product-thumb');
  const p4Admin = p=>p.startsWith('admin-');
  const p4Customer = p=>['notification-settings','account-security','gift-cards','help-center','delivery-pickup','legal-center'].includes(p);
  const p4Header = (admin=false)=>`<div class="p4-topbar"><button class="p4-back" data-act="${admin?'p4-admin-menu':'route:profile'}" aria-label="${admin?'მენიუ':'უკან'}">${icon(admin?'grid':'arrow-left','purple')}</button><button class="p4-mark" data-act="route:${admin?'admin-dashboard':'home'}"><span class="p4-mark-square">▣</span><strong>E-Shop</strong>${admin?'<em>ADMIN</em>':'<b class="p4-spark">✦</b>'}</button><div class="p4-topright"><button data-act="route:search" aria-label="ძებნა">${icon('search','purple')}</button><button data-act="route:notifications" aria-label="შეტყობინებები">${icon('bell','purple')}<small data-local-notice-count>${window.ShopEasyLocalBackend?'':'2'}</small></button></div></div>`;
  const p4Nav = () => `<nav class="p4-admin-nav" aria-label="ადმინისტრატორის ნავიგაცია">${[['admin-dashboard','home','პანელი'],['admin-categories','grid','კატეგორიები'],['admin-products','package','პროდუქტები'],['admin-orders','truck','შეკვეთები'],['admin-menu','user','მენიუ']].map(([key,glyph,label])=>`<button class="${state.page===key?'on':''}" data-act="route:${key}">${icon(glyph,state.page===key?'purple':'muted')}<small>${label}</small></button>`).join('')}</nav>`;
  const p4Page=(heading,desc,kicker,content,{admin=false,back='profile'}={})=>`<main class="screen p4-screen ${admin?'p4-admin-screen':''} has-nav">${p4Header(admin)}<div class="p4-heading"><div class="p4-kicker">${kicker}</div><h1>${heading}</h1><p>${desc}</p></div>${content}<p class="p4-disclaimer">${admin?'დემო პანელი: ყველა ციფრი და მონაცემი საჩვენებელია. ოპერაციები მხოლოდ ამ ბრაუზერში სრულდება.':'ShopEasy — დიზაინის დემო. რეალური ანგარიშის ან გადახდის სერვისები არ არის დაკავშირებული.'}</p></main>`;
  const p4Hero=(title,body,img,theme='gold')=>`<section class="p4-hero p4-hero-${theme}"><div><strong>${title}</strong><p>${body}</p></div>${p4Art(img)}</section>`;
  const p4Section=(name,right='›')=>`<div class="p4-section"><h2>${name}</h2><span>${right}</span></div>`;
  const p4Toggle=(k,title,desc,symbol)=>`<div class="p4-setting-row"><span class="p4-row-icon">${symbol}</span><div><b>${title}</b><small>${desc}</small></div><button data-act="p4-pref:${k}" role="switch" aria-checked="${!!state.p4Prefs[k]}" aria-label="${title}" class="p4-switch ${state.p4Prefs[k]?'on':''}"><i></i></button></div>`;
  const p4Chip=(text,action,active)=>`<button class="p4-chip ${active?'selected':''}" data-act="${action}">${text}</button>`;
  const p4Money=(n)=>'£'+Number(n||0).toLocaleString('en-GB',{maximumFractionDigits:2});
  function p4NotificationSettings(){return p4Page('შეტყობინებების მართვა','აირჩიე, რომელი შეტყობინებების მიღება გსურს','ანგარიში / პარამეტრები',`
    ${p4Hero('ყველაფერი შენს კონტროლქვეშ','მიიღე მხოლოდ მნიშვნელოვანი სიახლეები.','31_notifications','gold')}
    ${p4Section('შეკვეთებისა და მომსახურების შეტყობინებები')}<div class="p4-white-list">${p4Toggle('order','შეკვეთის სტატუსი','მომზადება, გაგზავნა, მიწოდება','▣')}${p4Toggle('returns','დაბრუნება და თანხის ჩარიცხვა','დაბრუნების პროცესის განახლებები','↺')}${p4Toggle('security','უსაფრთხოების შეტყობინებები','შესვლისა და ანგარიშის ცვლილებები','♧')}</div>
    ${p4Section('შეთავაზებები და რეკომენდაციები')}<div class="p4-white-list">${p4Toggle('personal','პერსონალური ფასდაკლებები','სპეციალური ფასები და კუპონები','★')}${p4Toggle('discount','ფასის შემცირება','რჩეული პროდუქტების ცვლილებები','♡')}${p4Toggle('newsletter','ელფოსტის სიახლეები','ბრენდები, ახალი კოლექციები','✉')}</div>
    <button class="btn btn-yellow btn-full p4-sticky-cta" data-act="p4-prefs-save">პარამეტრების შენახვა →</button>`);}
  function p4AccountSecurity(){return p4Page('უსაფრთხოება და შესვლა','შენი ანგარიშის დაცვის მართვა','ანგარიში / უსაფრთხოება',`
    ${p4Hero('დაიცავი შენი ანგარიში','დემო უსაფრთხოების პარამეტრები და აქტივობები.','32_security','purple')}
    ${p4Section('ავტორიზაცია')}<div class="p4-white-list"><button class="p4-menu-row" data-act="p4-passinfo"><span class="p4-row-icon">▣</span><div><b>პაროლის შეცვლა</b><small>საჭიროა სერვერული ავტორიზაცია</small></div><span>›</span></button><button class="p4-menu-row" data-act="p4-sec:passkey"><span class="p4-row-icon">✧</span><div><b>Passkey — პაროლის გარეშე</b><small>დემო პარამეტრი, რეალურად არ აქტიურდება</small></div><em>${state.p4Security.passkey?'არჩეულია':'დაყენება'}</em></button><button class="p4-menu-row" data-act="p4-sec:authenticator"><span class="p4-row-icon">⊞</span><div><b>ორფაქტორიანი ავტორიზაცია</b><small>რეალური 2FA ჯერ არ არის დაკავშირებული</small></div><em>${state.p4Security.authenticator?'არჩეულია':'დემო'}</em></button></div>
    ${p4Section('აქტიური მოწყობილობები')}<div class="p4-white-list"><button class="p4-menu-row" data-act="p4-sec:session"><span class="p4-row-icon">▣</span><div><b>Android • Chrome (დემო)</b><small>საჩვენებელი მოწყობილობა, არა ნამდვილი სესია</small></div><span class="p4-green">${state.p4Security.session?'მონიშნულია':'აქტიური'}</span></button><button class="p4-menu-row" data-act="p4-passinfo"><span class="p4-row-icon">▤</span><div><b>Windows • Chrome</b><small>საჩვენებელი სესია</small></div><em>გასული</em></button></div>
    <button class="btn btn-yellow btn-full p4-sticky-cta" data-act="p4-sec-save">უსაფრთხოების შენახვა →</button>`);}
  function p4GiftCards(){return p4Page('სასაჩუქრე ბარათები','აჩუქე სასიამოვნო შოპინგის გამოცდილება','საჩუქრები / შეთავაზებები',`
    ${p4Hero('საჩუქარი, რომელიც ყველას გაახარებს','აირჩიე თანხა და გაახარე საყვარელი ადამიანი.','33_giftcard','purple')}
    ${p4Section('აირჩიე სასაჩუქრე თანხა')}<div class="p4-amounts">${[30,50,100,150,200,300].map(v=>`<button data-act="p4-gift-amount:${v}" class="${state.p4GiftAmount===v?'chosen':''}">£${v}</button>`).join('')}</div>
    ${p4Section('მიმღების მონაცემები')}<form id="p4GiftForm" class="p4-form"><label>მიმღების ელფოსტა<input type="email" name="email" placeholder="example@email.com" required autocomplete="off"></label><label>პირადი შეტყობინება<textarea name="message" placeholder="გილოცავ! საუკეთესო სურვილებით..." maxlength="250"></textarea></label><div class="p4-price-line"><span>დემო ბარათის თანხა</span><b>£${state.p4GiftAmount}</b></div><button class="btn btn-yellow btn-full" type="submit">საჩუქრის გაფორმება →</button></form><p class="p4-note">საჩუქარი რეალურად არ გაიგზავნება, გადახდა არ შესრულდება.</p>`);}
  const p4Faqs=[['როგორ ვნახო ჩემი შეკვეთა?','გახსენი პროფილი → ჩემი შეკვეთები, შემდეგ აირჩიე შესაბამისი ნომერი.'],['როგორ შევცვალო მიწოდების მისამართი?','მისამართების ცვლილება შესაძლებელია პროფილის გვერდიდან ან შეკვეთის გაფორმებამდე.'],['როგორ ვითხოვო პროდუქტის დაბრუნება?','პროფილში გახსენი დაბრუნების მოთხოვნა. ეს ვერსია დემოა.'],['შეიძლება რეალური გადახდა?','არა. გადახდები, თანხის დაბრუნება და მხარდაჭერის ოპერაციები დემოა.']];
  function p4HelpCenter(){const query=state.p4HelpSearch.toLocaleLowerCase();return p4Page('დახმარების ცენტრი','პასუხები და მხარდაჭერა ერთ სივრცეში','მომხმარებლის მხარდაჭერა',`
    ${p4Hero('როგორ შეგვიძლია დაგეხმაროთ?','აირჩიე თემა ან მოგვწერე შეტყობინება.','34_support_robot','lilac')}
    <label class="p4-search">⌕ <input id="p4HelpQuery" value="${safe(state.p4HelpSearch)}" placeholder="მოძებნე სასურველი ინფორმაცია..." aria-label="დახმარების ძებნა"></label>
    ${p4Section('პოპულარული თემები')}<div class="p4-help-grid"><button data-act="route:orders"><b>▣</b><span>შეკვეთები</span><small>სტატუსი, ისტორია</small></button><button data-act="route:delivery-pickup"><b>▤</b><span>მიწოდება</span><small>კურიერი, პიკაპი</small></button><button data-act="route:return-request"><b>↺</b><span>დაბრუნება</span><small>მოთხოვნის შექმნა</small></button><button data-act="route:payment-methods"><b>▰</b><span>გადახდა</span><small>დემო მეთოდები</small></button></div>
    ${p4Section('ხშირად დასმული კითხვები')}<div class="p4-faqs">${p4Faqs.map(([q,a],i)=>`<button class="p4-faq" data-act="p4-faq:${i}" ${query&&!(q+a).toLocaleLowerCase().includes(query)?'hidden':''}><span><b>${q}</b> <em>${state.p4SupportFAQ===i?'−':'+'}</em></span>${state.p4SupportFAQ===i?`<small>${a}</small>`:''}</button>`).join('')}</div><button class="btn btn-purple btn-full" data-act="p4-help-open">მხარდაჭერისთვის მიწერა →</button>`);}
  const p4DeliveryOpts=[['courier','კურიერის მომსახურება','სახლში ან ოფისში მიწოდება','▤','1–2 სამუშაო დღე'],['pickup','პიკაპის პუნქტი','პუნქტიდან დამოუკიდებლად მიღება','▣','საჩვენებელი ლოკაცია'],['express','ექსპრეს მიწოდება','შემოკლებული დრო — დემო','♧','შემდეგი დღე (საჩვენებელი)']];
  function p4DeliveryPickup(){return p4Page('მიწოდების არჩევა','აირჩიე მოსახერხებელი მიღების მეთოდი','შეკვეთები / მომსახურება',`
    ${p4Hero('მიიღე შენთვის მოსახერხებელ ადგილზე','კურიერი, პიკაპის პუნქტი ან სწრაფი მომსახურება.','35_pickup','gold')}
    ${p4Section('მიღების მეთოდი')}<div class="p4-delivery-list">${p4DeliveryOpts.map(([id,n,d,s,eta])=>`<button class="p4-delivery-choice ${state.p4Pickup===id?'on':''}" data-act="p4-pickup:${id}"><span class="p4-row-icon">${s}</span><div><b>${n}</b><small>${d}</small></div><span class="p4-radio"></span></button>`).join('')}</div>
    ${p4Section('შერჩეული მომსახურება')}<div class="p4-white-list"><div class="p4-static-row"><span class="p4-row-icon">✧</span><div><b>${p4DeliveryOpts.find(x=>x[0]===state.p4Pickup)?.[1]}</b><small>${p4DeliveryOpts.find(x=>x[0]===state.p4Pickup)?.[4]}</small></div><span>›</span></div></div>
    ${p4Section('მიტანის პირობები')}<div class="p4-white-list"><div class="p4-static-row"><div><b>სტანდარტული მიწოდება</b><small>საჩვენებელი ვადა</small></div><span class="p4-green">2–5 დღე</span></div><div class="p4-static-row"><div><b>ექსპრეს მიწოდება</b><small>საჩვენებელი ვადა</small></div><span>დემო</span></div></div>
    <button class="btn btn-yellow btn-full p4-sticky-cta" data-act="p4-pickup-save">მიწოდების დადასტურება →</button>`);}
  function p4LegalCenter(){return p4Page('იურიდიული ინფორმაცია','წესები, კონფიდენციალურობა და პირობები','ინფორმაცია / პირობები',`
    ${p4Hero('გამჭვირვალე და სანდო გარემო','გაეცანი პლატფორმის ძირითად ინფორმაციას.','36_legal','lilac')}
    ${p4Section('დოკუმენტები და პირობები')}<div class="p4-white-list">${[['მომსახურების წესები','გამოყენების ზოგადი პირობები'],['კონფიდენციალურობის პოლიტიკა','მონაცემების დამუშავების აღწერა'],['დაბრუნებისა და გაცვლის პირობები','შეკვეთების დაბრუნების პროცესი'],['მიწოდების წესები','მიტანის პირობების მიმოხილვა']].map(([n,d],i)=>`<button class="p4-menu-row" data-act="p4-legal:${i}"><span class="p4-row-icon">▤</span><div><b>${n}</b><small>${d}</small></div><span>›</span></button>`).join('')}</div>
    ${p4Section('პარამეტრები და უსაფრთხოება')}<div class="p4-white-list"><button class="p4-menu-row" data-act="p4-legal:4"><span class="p4-row-icon">◉</span><div><b>Cookie პარამეტრები</b><small>დემო გვერდის ლოკალური შენახვა</small></div><span>›</span></button><button class="p4-menu-row" data-act="route:account-security"><span class="p4-row-icon">♧</span><div><b>ანგარიშის უსაფრთხოება</b><small>პარამეტრების მიმოხილვა</small></div><span>›</span></button></div>`);}
  const p4AdminStats=(arr)=>`<div class="p4-mini-stats">${arr.map(([number,label])=>`<div><strong>${number}</strong><small>${label}</small></div>`).join('')}</div>`;
  function p4AdminDashboard(){const bars=[37,53,45,65,56,74,68,85,78,97,88,100];return p4Page('მართვის პანელი','მაღაზიის მთავარი მაჩვენებლები','ADMIN / OVERVIEW',`
    ${p4Hero('დღის სრული მიმოხილვა','გაყიდვები, შეკვეთები და მნიშვნელოვანი აქტივობები.','37_analytics','purple')}
    ${p4Section('სადემონსტრაციო სტატისტიკა',`<button class="p4-stat-period" data-act="p4-period">ბოლო ${state.p4AdminPeriod} დღე ▾</button>`)}
    <div class="p4-dashboard-grid">${[['გაყიდვები','£48.2K','↗ +12.8%'],['შეკვეთები','1,284','↗ +8.2%'],['მომხმარებლები','8,410','↗ +5.6%'],['დაბალი მარაგი',String(state.p4Stocks.filter(x=>x.stock<15).length),'● ყურადღება']].map(([l,v,d])=>`<div class="p4-stat-card"><small>${l}</small><strong>${v}</strong><em>${d}</em></div>`).join('')}</div>
    ${p4Section('გაყიდვების დინამიკა','ანალიტიკა ›')}<div class="p4-chart"><div class="p4-chart-number"><b>£48,250</b><span>↗ 12.8%</span></div><div class="p4-bars">${bars.map((v,i)=>`<div style="height:${v}%" class="${i%2?'purple':'yellow'}"></div>`).join('')}</div><div class="p4-chart-labels"><span>იანვ</span><span>თებ</span><span>მარ</span><span>აპრ</span><span>მაი</span><span>ივნ</span></div></div>
    ${p4Section('ფაზა 5 • ბიზნესის მართვა',`<button class="p4-link" data-act="route:admin-menu">ყველა მოდული ›</button>`)}<div class="p4-shortcuts"><button data-act="route:admin-theme">▣<span>თემა CMS</span></button><button data-act="route:admin-marketing">◉<span>მარკეტინგი</span></button><button data-act="route:admin-analytics">▥<span>ანალიტიკა</span></button></div>${p4Section('ფაზა 6 • დამატებითი მართვა')}<div class="p4-shortcuts"><button data-act="route:admin-helpdesk">☏<span>Helpdesk</span></button><button data-act="route:admin-ai">✦<span>AI ასისტენტი</span></button><button data-act="route:admin-backups">▤<span>Backup</span></button></div>${p4Section('ფაზა 7 • გაფართოებული მოდულები')}<div class="p4-shortcuts"><button data-act="route:admin-tax">₾<span>ფინანსები</span></button><button data-act="route:admin-b2b">▣<span>B2B</span></button><button data-act="route:admin-qa">⚗<span>QA ცენტრი</span></button></div>${p4Section('ფაზა 8 • ლოკალიზაცია, მონაცემები და Seller')}<div class="p4-shortcuts"><button data-act="route:admin-localization">🌐<span>ენები</span></button><button data-act="route:admin-moderation">☆<span>მოდერაცია</span></button><button data-act="route:seller-dashboard">▣<span>Seller</span></button></div>${p4Section('ფაზა 10 • კორპორაციული შესყიდვები')}<div class="p4-shortcuts"><button data-act="route:b2b-dashboard">▣<span>B2B Buyer</span></button><button data-act="route:b2b-catalog">◈<span>საბითუმო</span></button><button data-act="route:b2b-approvals">✓<span>დამტკიცება</span></button></div>${p4Section('სწრაფი მოქმედებები')}<div class="p4-shortcuts"><button data-act="route:admin-orders">▤<span>შეკვეთები</span></button><button data-act="route:admin-products">▣<span>პროდუქტები</span></button><button data-act="route:admin-inventory">▥<span>მარაგი</span></button></div>
    `,{admin:true});}
  const p4StatusNames={new:'ახალი',processing:'მუშავდება',shipped:'გაგზავნილია',delivered:'მიტანილია',cancelled:'გაუქმებული'};
  const p4OrderBadge=(s)=>`<span class="p4-status ${s}">${p4StatusNames[s]||s}</span>`;
  function p4AdminOrders(){const found=state.p4AdminOrders.filter(o=>(state.p4AdminTab==='all'||o.status===state.p4AdminTab) && (o.id+o.customer).toLocaleLowerCase().includes(state.p4AdminQuery.toLocaleLowerCase()));return p4Page('შეკვეთების მართვა','ახალი შეკვეთები და შესრულების ეტაპები','ADMIN / OPERATIONS',`
    <div class="p4-search-row"><label class="p4-search">⌕ <input id="p4AdminQuery" value="${safe(state.p4AdminQuery)}" placeholder="შეკვეთის ნომერი ან მომხმარებელი" aria-label="შეკვეთის ძებნა"></label><button data-act="p4-order-filter" class="p4-filter-icon">☷</button></div>
    ${p4AdminStats([['128','ახალი'],['42','მუშავდება'],['315','გაგზავნილი']])}
    <div class="p4-filters">${[['all','ყველა'],['new','ახალი'],['processing','დამუშავებაში'],['shipped','გაგზავნილი']].map(([k,t])=>p4Chip(t,`p4-order-tab:${k}`,state.p4AdminTab===k)).join('')}</div>
    ${p4Section('ბოლო შეკვეთები',`<small>${found.length} ნაპოვნია</small>`)}<div class="p4-admin-list">${found.map(o=>`<button class="p4-admin-order" data-act="p4-order-open:${o.id}"><img src="${IMG}${p4Photos[o.product]||p4Photos.shoppingbag}" alt=""><div><strong>#${safe(o.id)}</strong><b>${safe(o.customer)}</b><small>1 პროდუქტი • დღეს · დემო</small></div><div class="p4-order-price"><strong>${p4Money(o.price)}</strong>${p4OrderBadge(o.status)}</div></button>`).join('')||'<div class="p4-empty">შეკვეთა ვერ მოიძებნა</div>'}</div><button class="p4-add-fab" data-act="p4-admin-order-new" aria-label="ახალი დემო შეკვეთა">+</button>`,{admin:true});}
  const p4StockBadge=(p)=>p.stock<=0?'out':p.stock<15?'low':'active';
  function p4AdminProducts(){const products=state.p4Stocks.filter(p=>(state.p4ProductTab==='all'||(state.p4ProductTab==='active'?p4StockBadge(p)==='active':state.p4ProductTab==='low'?p4StockBadge(p)==='low':p.stock<=0))&&(p.title+' '+p.sku).toLocaleLowerCase().includes(state.p4AdminQuery.toLocaleLowerCase()));return p4Page('პროდუქტის მართვა','კატალოგი, ფასები და გამოქვეყნება','ADMIN / CATALOG',`
    <div class="p4-search-row"><label class="p4-search">⌕ <input id="p4AdminQuery" value="${safe(state.p4AdminQuery)}" placeholder="მოძებნე პროდუქტი ან SKU" aria-label="პროდუქტის ძებნა"></label><button class="p4-filter-icon" data-act="p4-product-filter">☷</button></div>
    ${p4AdminStats([[String(state.p4Stocks.length),'სულ'],[String(state.p4Stocks.filter(p=>p.stock>0).length),'აქტიური'],[String(state.p4Stocks.filter(p=>p.stock<15).length),'მოსანიშნი']])}
    <div class="p4-filters">${[['all','ყველა'],['active','აქტიური'],['low','მონიშნავი'],['out','მარაგი 0']].map(([k,t])=>p4Chip(t,`p4-product-tab:${k}`,state.p4ProductTab===k)).join('')}</div>
    ${p4Section('პროდუქტების სია',`<button class="p4-link" data-act="p4-export">ექსპორტი ›</button>`)}<div class="p4-admin-list">${products.map(p=>`<button class="p4-admin-product" data-act="p4-product-edit:${p.id}">${p4ProductImg(p)}<div><b>${safe(p.title)}</b><small>${safe(p.sku)}</small><strong>${p4Money(p.price)}</strong><small>მარაგი: ${p.stock}</small></div><div>${p4StockBadge(p)==='active'?'<span class="p4-status delivered">აქტიური</span>':p4StockBadge(p)==='low'?'<span class="p4-status new">დაბალი მარაგი</span>':'<span class="p4-status cancelled">არ არის</span>'}<em>⋮</em></div></button>`).join('')||'<div class="p4-empty">პროდუქტი ვერ მოიძებნა</div>'}</div><button class="p4-add-fab" data-act="p4-product-new" aria-label="პროდუქტის დამატება">+</button>`,{admin:true});}
  function p4AdminInventory(){return p4Page('მარაგი და საწყობები','პროდუქტების ნაშთების მონიტორინგი','ADMIN / WAREHOUSE',`
    ${p4Hero('საწყობის სრული კონტროლი','ნაშთები, გაფრთხილებები და შევსება.','40_inventory','purple')}
    ${p4AdminStats([[state.p4Stocks.reduce((v,p)=>v+p.stock,0).toLocaleString('en-GB'),'ერთეული'],[String(state.p4Stocks.filter(p=>p.stock<15).length),'დაბალი'],[String(state.p4Stocks.filter(p=>p.stock===0).length),'ამოწურული']])}
    ${p4Section('საწყობის დატვირთვა','დემო მონაცემები')}<div class="p4-warehouse">${[['მთავარი საწყობი',78],['რეგიონული საწყობი',56],['მობილური მარაგი',34]].map(([label,n])=>`<div><b>${label}</b><span>${n}%</span><div class="p4-bar-track"><i style="width:${n}%"></i></div></div>`).join('')}</div>
    ${p4Section('დაბალი მარაგის გაფრთხილებები',`<small>${state.p4Stocks.filter(p=>p.stock<15).length}</small>`)}<div class="p4-admin-list">${state.p4Stocks.slice().sort((a,b)=>a.stock-b.stock).map(p=>`<button class="p4-stock-row" data-act="p4-stock-edit:${p.id}">${p4ProductImg(p)}<div><b>${safe(p.title)}</b><small>${safe(p.sku)}</small><div class="p4-bar-track"><i style="width:${Math.min(100,p.stock/3)}%" class="${p.stock<15?'low':''}"></i></div></div><span>${p.stock} ცალი ›</span></button>`).join('')}</div><button class="btn btn-yellow btn-full p4-sticky-cta" data-act="route:admin-products">პროდუქტების მართვა →</button>`,{admin:true});}
  function p4AdminMenu(){return p4Page('ადმინისტრატორის მენიუ','მხოლოდ სატესტო მართვის სივრცე','ADMIN / MENU',`<div class="p4-white-list">${[['⌂','მთავარი პანელი','admin-dashboard'],['▤','შეკვეთები','admin-orders'],['▣','პროდუქტები','admin-products'],['▥','საწყობი და მარაგი','admin-inventory'],['▣','თემა და CMS','admin-theme'],['⚙','პარამეტრები და როლები','admin-roles'],['◉','მარკეტინგი','admin-marketing'],['♧','მომხმარებლები / CRM','admin-customers'],['%','კუპონები','admin-coupons'],['↩','დაბრუნება და Refund','admin-refunds'],['▤','მარკეტპლეისის გამყიდველები','admin-sellers'],['▥','ანალიტიკა და რეპორტები','admin-analytics'],['£','ფინანსები','admin-finance'],['▣','მხარდაჭერის ცენტრი','admin-helpdesk'],['▤','მომწოდებლები / შესყიდვები','admin-suppliers'],['⇄','საწყობებს შორის გადატანა','admin-transfers'],['▣','მიწოდება / ლოგისტიკა','admin-logistics'],['▧','მედიათეკა','admin-media'],['⚡','ავტომატიზაცია','admin-automation'],['✦','AI დემო ასისტენტი','admin-ai'],['⌕','SEO მართვა','admin-seo'],['▣','უსაფრთხოების მონიტორინგი','admin-security'],['▤','სარეზერვო ასლები','admin-backups'],['₾','გადასახადები და ინვოისები','admin-tax'],['▣','B2B კორპორაციული ანგარიშები','admin-b2b'],['♛','გამოწერები','admin-subscriptions'],['◈','ომნიჩენელ კომერცია','admin-omnichannel'],['▤','POS და ფილიალები','admin-pos'],['♧','გუნდი და სამუშაო ძალა','admin-team'],['₾','გამყიდველთა ანაზღაურება','admin-payouts'],['◷','აუდიტის ჟურნალი','admin-audit'],['▥','სისტემის მდგომარეობა / DevOps','admin-devops'],['⚗','QA და ტესტირება','admin-qa'],['◈','ენები და ვალუტები','admin-localization'],['✰','შეფასებების მოდერაცია','admin-moderation'],['₾','ფასების მართვა','admin-pricing'],['▤','მიტოვებული კალათები','admin-abandoned'],['♛','ლოიალობის მართვა','admin-loyalty'],['⇅','იმპორტი და ექსპორტი','admin-import-export'],['♧','GDPR მოთხოვნები','admin-privacy'],['⚙','ინტეგრაციები და API','admin-integrations'],['▣','გამყიდველის მთავარი','seller-dashboard'],['▥','გამყიდველის პროდუქტები','seller-products'],['✚','პროდუქტის რედაქტორი','seller-editor'],['▤','გამყიდველის შეკვეთები','seller-orders'],['⌘','შეკვეთის დეტალები','seller-order-detail'],['▥','გამყიდველის მარაგი','seller-inventory'],['₾','გამყიდველის ფინანსები','seller-finances'],['%','საკომისიოები','seller-commissions'],['↩','გამყიდველის დაბრუნებები','seller-returns'],['✉','მომხმარებელთა მიმოწერა','seller-messages'],['▧','მაღაზიის ანალიტიკა','seller-analytics'],['⚙','მაღაზიის პარამეტრები','seller-store'],['▣','კომპანიის B2B ანგარიში','b2b-dashboard'],['▤','B2B საბითუმო კატალოგი','b2b-catalog'],['◉','RFQ მოთხოვნები','b2b-rfqs'],['▥','B2B შესყიდვის ორდერები','b2b-orders'],['♧','B2B გუნდი და დამტკიცებები','b2b-approvals'],['₾','B2B ინვოისები','b2b-invoices'],['‹','მაღაზიაში დაბრუნება','profile']].map(([i,n,key])=>`<button class="p4-menu-row" data-act="route:${key}"><span class="p4-row-icon">${i}</span><div><b>${n}</b><small>გახსენი ${n}</small></div><span>›</span></button>`).join('')}</div>`,{admin:true});}
  function p4Modal(){if(!state.p4Modal)return '';let inner='';
    if(state.p4Modal==='order'){const o=state.p4AdminOrders.find(x=>x.id===state.p4ActiveId);if(!o)return '';inner=`<h2>შეკვეთა #${safe(o.id)}</h2><p>${safe(o.customer)} · ${p4Money(o.price)} • დემო</p><form id="p4OrderForm" class="p4-form"><label>შეკვეთის სტატუსი<select name="status">${Object.entries(p4StatusNames).map(([v,n])=>`<option value="${v}" ${o.status===v?'selected':''}>${n}</option>`).join('')}</select></label><button class="btn btn-yellow btn-full" type="submit">სტატუსის შენახვა</button></form>`;}
    if(state.p4Modal==='product'){const p=state.p4Stocks.find(x=>x.id===state.p4ActiveId);inner=`<h2>${p?'პროდუქტის რედაქტირება':'პროდუქტის დამატება'} (დემო)</h2><form id="p4ProductForm" class="p4-form"><label>პროდუქტის სახელი<input name="title" required maxlength="70" value="${safe(p?.title||'')}"></label><label>SKU<input name="sku" required maxlength="28" value="${safe(p?.sku||'')}"></label><label>ფასი (£)<input type="number" min="0" max="100000" step="0.01" name="price" required value="${p?.price||0}"></label><label>მარაგი<input type="number" min="0" max="999999" step="1" name="stock" required value="${p?.stock||0}"></label><button class="btn btn-yellow btn-full" type="submit">შენახვა</button></form>`;}
    if(state.p4Modal==='stock'){const p=state.p4Stocks.find(x=>x.id===state.p4ActiveId);if(!p)return '';inner=`<h2>მარაგის განახლება</h2><p>${safe(p.title)} · ${safe(p.sku)}</p><form id="p4StockForm" class="p4-form"><label>ერთეულების რაოდენობა<input name="stock" type="number" min="0" max="999999" step="1" required value="${p.stock}"></label><button class="btn btn-yellow btn-full" type="submit">მარაგის შენახვა</button></form>`;}
    if(state.p4Modal==='help'){inner=`<h2>მოგვწერე (დემო)</h2><p>შეტყობინება ბრაუზერში დამუშავდება და მხარდაჭერასთან არ გადაიგზავნება.</p><form id="p4HelpForm" class="p4-form"><label>თქვენი შეკითხვა<textarea name="message" required minlength="5" maxlength="1000" placeholder="როგორ შეგვიძლია დაგეხმაროთ?"></textarea></label><button class="btn btn-purple btn-full" type="submit">დემო შეტყობინების შენახვა</button></form>`;}
    if(state.p4Modal==='legal'){const docs=['მომსახურების წესები','კონფიდენციალურობის პოლიტიკა','დაბრუნებისა და გაცვლის პირობები','მიწოდების წესები','Cookie პარამეტრები'];inner=`<h2>${docs[Number(state.p4ActiveId)]||'იურიდიული ინფორმაცია'}</h2><p>ეს მხოლოდ ვიზუალური მაკეტია. ოფიციალური წესები, GDPR და პირობების ტექსტი არ არის მოწოდებული; გამოქვეყნებამდე საჭიროა იურიდიული დოკუმენტების მომზადება და დამტკიცება.</p>`;}
    return `<div class="modal-backdrop" data-act="p4-modal-close"><div class="modal-sheet p4-modal" data-stop="true">${inner}<button class="btn btn-white btn-full" style="margin-top:3cqw" data-act="p4-modal-close">დახურვა</button></div></div>`;
  }

  // Phase 5 — responsive, reference-driven admin demo (no real accounts, payouts or payment processing).
  const p5Routes = [
    ['admin-theme','თემა / CMS','▣','41_cms'],
    ['admin-roles','პარამეტრები / როლები','⚙','42_roles'],
    ['admin-marketing','მარკეტინგი','◉','43_marketing'],
    ['admin-customers','მომხმარებლები / CRM','♧','44_crm'],
    ['admin-coupons','კუპონები','%','45_coupons'],
    ['admin-refunds','დაბრუნება / Refund','↩','46_refunds'],
    ['admin-sellers','Marketplace','▤','47_sellers'],
    ['admin-analytics','ანალიტიკა','▥','48_analytics'],
    ['admin-finance','ფინანსები','£','49_finance'],
    ['admin-customer','CRM პროფილი','♙','50_customer']
  ];
  const p5IsPage = name => p5Routes.some(x=>x[0]===name);
  const p5Defaults = {
    banners:[
      {id:'b1',name:'მთავარი ბანერი',image:'headphones-purple.png',enabled:true},
      {id:'b2',name:'სმარტფონების აქცია',image:'phone-purple.png',enabled:true},
      {id:'b3',name:'ახალი კოლექცია',image:'phase3-bag.png',enabled:true},
      {id:'b4',name:'ფასდაკლება −30%',image:'sneakers.png',enabled:false}
    ],
    modules:[{id:'slider',name:'პროდუქტების სლაიდერი',enabled:true},{id:'cats',name:'კატეგორიები',enabled:true},{id:'special',name:'სპეციალური შეთავაზებები',enabled:true}],
    themeColor:'#7222d4',themeMode:'light',themeFont:'Noto Sans Georgian',
    roles:[
      {id:'owner',name:'მთავარი ადმინისტრატორი',members:1,permissions:{products:true,orders:true,finance:true,settings:true}},
      {id:'manager',name:'მაღაზიის მენეჯერი',members:2,permissions:{products:true,orders:true,finance:false,settings:false}},
      {id:'support',name:'მხარდაჭერის გუნდი',members:3,permissions:{products:false,orders:true,finance:false,settings:false}}
    ],
    campaigns:[
      {id:'mk1',name:'საზაფხულო დიდი ფასდაკლება',kind:'ელფოსტა',budget:1200,spend:680,status:'active',conversion:'8.4%'},
      {id:'mk2',name:'სასაჩუქრე შეთავაზება',kind:'სოციალური მედია',budget:950,spend:340,status:'active',conversion:'6.2%'},
      {id:'mk3',name:'VIP წევრების აქცია',kind:'პუშ შეტყობინება',budget:600,spend:120,status:'paused',conversion:'4.1%'}
    ],
    customers:[
      {id:'cu1',name:'ნინო კაპანაძე',email:'nino.demo@example.com',orders:12,spent:4280,vip:true,notes:'უპირატესობას ანიჭებს ტექნიკას.'},
      {id:'cu2',name:'გიორგი მაისურაძე',email:'giorgi.demo@example.com',orders:8,spent:2450,vip:false,notes:''},
      {id:'cu3',name:'მარიამ ხუციშვილი',email:'mariam.demo@example.com',orders:5,spent:890,vip:false,notes:''},
      {id:'cu4',name:'ლუკა ბერიძე',email:'luka.demo@example.com',orders:18,spent:5160,vip:true,notes:'აქტიური VIP წევრი.'}
    ],
    coupons:[
      {id:'cp1',code:'SALE25',discount:25,used:142,max:500,enabled:true},
      {id:'cp2',code:'SPRING25',discount:20,used:64,max:300,enabled:true},
      {id:'cp3',code:'FREESHIP',discount:10,used:92,max:300,enabled:true},
      {id:'cp4',code:'VIP35',discount:35,used:11,max:100,enabled:false}
    ],
    refunds:[
      {id:'RMA-004',product:'Bluetooth ყურსასმენები Pro',image:'headphones-purple.png',customer:'ნინო კაპანაძე',amount:279,status:'pending',reason:'დაზიანებული შეფუთვა'},
      {id:'RMA-005',product:'ახალი ჩანთა',image:'phase3-bag.png',customer:'გიორგი მაისურაძე',amount:129,status:'approved',reason:'ზომა არ მოერგო'},
      {id:'RMA-006',product:'Smart Watch',image:'watch-yellow.png',customer:'მარიამ ხუციშვილი',amount:189,status:'rejected',reason:'დემო მოთხოვნა'},
      {id:'RMA-007',product:'სპორტული ფეხსაცმელი',image:'sneakers.png',customer:'ლუკა ბერიძე',amount:99,status:'pending',reason:'ფერის შეცვლა'}
    ],
    sellers:[
      {id:'se1',name:'TechPlus Store',category:'ტექნოლოგია',products:428,sales:8450,status:'active',image:'headphones-purple.png'},
      {id:'se2',name:'FashionLab',category:'მოდა',products:316,sales:6300,status:'active',image:'phase3-bag.png'},
      {id:'se3',name:'Kido Market',category:'ბავშვები',products:210,sales:3150,status:'pending',image:'teddy.png'}
    ]
  };
  state.p5 = read('p5',p5Defaults);
  // Fill missing keys when migrating from older local demo data.
  for(const [key,value] of Object.entries(p5Defaults)) if(!(key in state.p5)) state.p5[key] = structuredClone(value);
  state.p5Tabs={cms:'banners',marketing:'all',crm:'all',coupons:'all',refunds:'all',sellers:'all',finance:'all',report:'sales'};
  state.p5Period=30;state.p5Query='';state.p5ActiveId='cu1';state.p5Role='manager';state.p5Modal='';state.p5Report='';state.p5Preview=false;
  const p5Save=()=>{try{localStorage.setItem('se_p5',JSON.stringify(state.p5))}catch(_){}};
  const p5Money=n=>'£'+Number(n||0).toLocaleString('en-GB',{minimumFractionDigits:0,maximumFractionDigits:2});
  const p5Img=(name,cls='')=>photo('phase5-'+name+'.png',cls);
  const p5Badge=(kind,label)=>`<span class="p5-badge ${kind}">${label}</span>`;
  const p5Sections=p5Routes.slice(0,9);
  const p5Nav=()=>{
    const active=state.page;
    const dynamic=[['admin-dashboard','home','პანელი'],['admin-orders','package','შეკვეთები'],['admin-products','grid','პროდუქტები'],[active,'star',p5Routes.find(x=>x[0]===active)?.[1]?.split(' / ')[0]||'მოდული'],['admin-inventory','truck','მარაგი'],['admin-menu','user','მენიუ']];
    return `<nav class="p5-nav" aria-label="ადმინის ნავიგაცია">${dynamic.map(([key,glyph,label],i)=>`<button class="${i===3?'active':''}" data-act="route:${key}" aria-label="${safe(label)}">${icon(glyph,i===3?'purple':'muted')}<small>${safe(label)}</small></button>`).join('')}</nav>`;
  };
  const p5Top=(heading,kicker,description,hero,heroTitle,heroDescription)=>`<main class="screen p4-screen p5-screen p4-admin-screen has-nav">${p4Header(true)}<div class="p4-heading"><div class="p4-kicker">ADMIN / ${kicker}</div><h1>${heading}</h1><p>${description}</p></div><section class="p5-hero"><div class="p5-hero-copy"><strong>${heroTitle}</strong><p>${heroDescription}</p></div>${p5Img(hero,'p5-hero-art')}</section>`;
  const p5Finish=()=>`<p class="p5-disclaimer">დემონსტრაცია · მონაცემები ინახება მხოლოდ ამ ბრაუზერში. რეალური მაღაზიის ოპერაციები არ სრულდება.</p></main>`;
  const p5Title=(title,right='')=>`<div class="p5-heading-row"><h2>${title}</h2><span>${right}</span></div>`;
  const p5Stats=arr=>`<div class="p5-stats">${arr.map(([sym,label,val,delta])=>`<div class="p5-stat"><span class="p5-stat-icon">${sym}</span><small>${label}</small><strong>${val}</strong><em>${delta||'დემო მაჩვენებელი'}</em></div>`).join('')}</div>`;
  const p5Seg=(group,entries)=>`<div class="p5-segments" role="group" aria-label="ფილტრები">${entries.map(([key,label])=>`<button data-act="p5-tab:${group}:${key}" class="${state.p5Tabs[group]===key?'on':''}">${label}</button>`).join('')}</div>`;
  const p5Switch=(type,id,isOn,label)=>`<button class="p5-switch ${isOn?'on':''}" role="switch" aria-label="${safe(label)}" aria-checked="${!!isOn}" data-act="p5-toggle:${type}:${id}"><i></i></button>`;
  const p5MenuButton=(label,page,sym)=>`<button data-act="route:${page}" class="p5-menu-btn"><span>${sym}</span><b>${label}</b><em>›</em></button>`;
  const p5Button=(act,label,accent='purple')=>`<button class="p5-pill p5-${accent}" data-act="${act}">${label}</button>`;
  const p5Row=(content,cls='')=>`<div class="p5-item ${cls}">${content}</div>`;
  const p5Search=(placeholder='ძიება...',id='p5Query')=>`<label class="p5-search">${icon('search','purple')}<input id="${id}" value="${safe(state.p5Query)}" autocomplete="off" placeholder="${placeholder}" aria-label="${placeholder}"></label>`;
  const p5ButtonHero=(label,act)=>`<button class="btn btn-yellow btn-full p5-main-action" data-act="${act}">${label} →</button>`;
  function p5CMS(){const d=state.p5;return p5Top('თემა ბილდერი / CMS','თემა ბილდერი','ვებსაიტის დიზაინისა და შიგთავსის მართვა','41_cms','თემა და კონტენტის მენეჯმენტი','მართე ბანერები, მთავარი სექციები, ფერები, შრიფტები, გვერდები და მედია ერთ სივრცეში.')+
    p5Seg('cms',[['banners','▣ ბანერები'],['sections','▤ სექციები'],['colors','◉ ფერები'],['fonts','Aa შრიფტები'],['media','▧ მედია']])+
    `<div class="p5-cms-layout"><section class="p5-panel">${p5Title('ბანერების რედაქტორი',`<button data-act="p5-modal:banner-new" class="p5-small-yellow">+ ახალი ბანერი</button>`)}${p5Search('ბანერის მოძებნა...')}`+
    (state.p5Tabs.cms==='banners'?d.banners.filter(x=>x.name.toLowerCase().includes(state.p5Query.toLowerCase())).map(x=>p5Row(`<span class="p5-grip">⠿</span>${photo(x.image,'p5-thumb')}<div class="p5-item-main"><b>${safe(x.name)}</b><small>1920 × 720 · დემო</small></div>${p5Switch('banner',x.id,x.enabled,x.name)}<button data-act="p5-modal:banner-edit:${x.id}" class="p5-dots" aria-label="რედაქტირება">⋮</button>`)).join(''):
    state.p5Tabs.cms==='sections'?d.modules.map(x=>p5Row(`<span class="p5-grip">▣</span><div class="p5-item-main"><b>${safe(x.name)}</b><small>მთავარი გვერდის სექცია</small></div>${p5Switch('module',x.id,x.enabled,x.name)}`)).join(''):
    state.p5Tabs.cms==='colors'?`<div class="p5-color-select">${['#7222d4','#a34dea','#eddaff','#ffc821','#fff3ce'].map(c=>`<button data-act="p5-color:${c}" style="background:${c}" class="${d.themeColor===c?'selected':''}" aria-label="თემის ფერი ${c}"></button>`).join('')}</div><p class="p5-note">არჩეულია: ${safe(d.themeColor)}</p>`:
    state.p5Tabs.cms==='fonts'?`<label class="p5-select-label">შრიფტი<select id="p5Font" aria-label="შრიფტის არჩევა"><option ${d.themeFont==='Noto Sans Georgian'?'selected':''}>Noto Sans Georgian</option><option ${d.themeFont==='Arial'?'selected':''}>Arial</option><option ${d.themeFont==='sans-serif'?'selected':''}>sans-serif</option></select></label>`:
    `<div class="p5-asset-grid">${['headphones-purple.png','phone-purple.png','phase3-bag.png','sneakers.png'].map(x=>photo(x)).join('')}</div>`)+`</section><section class="p5-panel p5-cms-preview">${p5Title('ცოცხალი პრევიუ',p5Badge('green','● ლაივი'))}<div class="p5-preview-phone"><div class="p5-preview-head"><b>🟨 E-Shop</b><span>⌕　♡</span></div><div class="p5-preview-banner" style="background:linear-gradient(110deg,${safe(d.themeColor)},#c66afb)"><div><b>${safe(d.banners.find(x=>x.enabled)?.name||'ახალი კოლექცია')}</b><span>იხილეთ შეთავაზებები →</span></div>${photo(d.banners.find(x=>x.enabled)?.image||'headphones-purple.png')}</div><p class="p5-preview-dots">● ◦ ◦</p></div>${p5Title('თემის პარამეტრები')}<div class="p5-item"><div class="p5-item-main"><b>მუქი თემა</b><small>მხოლოდ დემო პრევიუ</small></div>${p5Switch('theme','dark',d.themeMode==='dark','მუქი თემა')}</div>${p5Title('ფერების პალიტრა')}<div class="p5-color-select">${['#7222d4','#9d43ea','#ebd9ff','#ffc821','#fff4cc'].map(c=>`<button data-act="p5-color:${c}" aria-label="თემის ფერი" style="background:${c}"></button>`).join('')}</div>${p5Title('შრიფტი')}<div class="p5-mini-tile">${safe(d.themeFont)}</div></section></div>`+
    p5ButtonHero('ცვლილებების გამოქვეყნება (დემო)','p5-publish')+p5Finish();}
  function p5Roles(){const d=state.p5;const selected=d.roles.find(x=>x.id===state.p5Role)||d.roles[0];return p5Top('პარამეტრები და როლები','პარამეტრები','უფლებების, გუნდებისა და სისტემის მართვა','42_roles','სისტემის პარამეტრები','მართე გუნდების როლები და სამუშაო უფლებები ერთ სივრცეში.')+
    `<div class="p5-action-row">${p5Button('p5-modal:role-new','+ ახალი როლი','yellow')}${p5Badge('green','ლოკალური დემო')}</div>${p5Title('ძირითადი პარამეტრები')}<div class="p5-panel p5-settings-grid">${[['⚙','ზოგადი პარამეტრები','მაღაზიის სახელი, ქვეყანა'],['♙','გუნდი და უფლებები','როლების დეტალური კონტროლი'],['▤','გადახდები','დემო ანგარიშსწორება'],['◉','უსაფრთხოება','რეალური სერვერი სჭირდება']].map(([sym,n,sub])=>`<button class="p5-setting-tile" data-act="p5-info:${safe(n)}"><span>${sym}</span><b>${n}</b><small>${sub}</small></button>`).join('')}</div>${p5Title('როლების მართვა')}<div class="p5-panel">${d.roles.map(x=>p5Row(`<button class="p5-radio ${x.id===state.p5Role?'on':''}" data-act="p5-role:${x.id}" aria-label="აირჩიე ${safe(x.name)}"></button><div class="p5-item-main"><b>${safe(x.name)}</b><small>${x.members} მომხმარებელი · ${Object.values(x.permissions).filter(Boolean).length} უფლება</small></div><button class="p5-icon-link" data-act="p5-role:${x.id}" aria-label="როლის ნახვა">›</button>`,x.id===state.p5Role?'active':'')).join('')}${p5Title('არჩეული როლის უფლებები')}${Object.entries({products:'პროდუქტების მართვა',orders:'შეკვეთების მართვა',finance:'ფინანსების ნახვა',settings:'სისტემის პარამეტრები'}).map(([k,label])=>p5Row(`<div class="p5-item-main"><b>${label}</b></div>${p5Switch('permission',k,selected.permissions[k],label)}`)).join('')}</div>`+
    p5ButtonHero('უფლებების შენახვა (დემო)','p5-publish')+p5Finish();}
  const p5CampaignStatus=s=>s==='active'?p5Badge('green','აქტიური'):p5Badge('amber','შეჩერებული');
  function p5Marketing(){const items=state.p5.campaigns.filter(x=>state.p5Tabs.marketing==='all'||x.status===state.p5Tabs.marketing);return p5Top('მარკეტინგის კამპანიები','მარკეტინგი','კამპანიები, აქციები და კონვერტაცია','43_marketing','გააძლიერე შენი გაყიდვები','კამპანიები, შედეგების მონიტორინგი და სარეკლამო სტრატეგია.')+
    p5Stats([['▣','სულ გაყიდვები','£48.7K','↗ +14.8%'],['◉','კონვერტაცია','5.8x','↗ +2.8%'],['♙','შეკვეთები','4,320','↗ +6.7%'],['%','CTR','8.4%','↗ +1.4%']])+p5Title('კამპანიების კალენდარი')+`<div class="p5-calendar">${['ორშ','სამშ','ოთხ','ხუთ','პარ','შაბ','კვ'].map((day,i)=>`<span>${day}<b class="${i===3?'on':''}">${23+i}</b></span>`).join('')}</div>`+p5Seg('marketing',[['all','ყველა'],['active','აქტიური'],['paused','შეჩერებული']])+p5Title('მიმდინარე კამპანიები',`${items.length} კამპანია`)+`<div class="p5-panel">${items.map(x=>p5Row(`<span class="p5-entity-icon">🎁</span><div class="p5-item-main"><b>${safe(x.name)}</b><small>${safe(x.kind)} • ხარჯი ${p5Money(x.spend)}</small><div class="p5-progress"><i style="width:${Math.min(100,x.spend/x.budget*100)}%"></i></div></div><div class="p5-side-actions">${p5CampaignStatus(x.status)}<button data-act="p5-toggle:campaign:${x.id}" class="p5-text-link">${x.status==='active'?'შეჩერება':'გააქტიურება'}</button></div>`)).join('')||'<p class="p5-empty">ამ ფილტრზე კამპანიები არ არის.</p>'}</div>`+
    p5ButtonHero('+ ახალი კამპანიის შექმნა','p5-modal:campaign-new')+p5Finish();}
  function p5Customers(){const items=state.p5.customers.filter(c=>(state.p5Tabs.crm==='all'||(state.p5Tabs.crm==='vip'?c.vip:!c.vip))&&(c.name+' '+c.email).toLowerCase().includes(state.p5Query.toLowerCase()));return p5Top('მომხმარებლები / CRM','მომხმარებლები','მომხმარებელთა ისტორია და სეგმენტაცია','44_crm','კლიენტებთან მართვის ცენტრი','დაკვირდი აქტივობას, შეკვეთებს და VIP მომხმარებლებს.')+
    p5Stats([['♙','სულ მომხმარებელი','12,840','↗ +8.2%'],['♧','აქტიური','9,420','↗ +5.2%'],['▣','შეკვეთები','78.2K','↗ +12.8%']])+p5Search('მოძებნე მომხმარებელი...')+p5Seg('crm',[['all','ყველა'],['vip','VIP'],['regular','სტანდარტული']])+p5Title('მომხმარებლების სია',`${items.length} დემო პროფილი`)+`<div class="p5-panel">${items.map((c,i)=>p5Row(`<div class="p5-avatar">${safe(c.name[0])}</div><div class="p5-item-main"><b>${safe(c.name)}</b><small>${safe(c.email)}</small><small>${c.orders} შეკვეთა · ${p5Money(c.spent)}</small></div><div class="p5-side-actions">${c.vip?p5Badge('amber','★ VIP'):p5Badge('muted','რეგულარული')}<button class="p5-icon-link" data-act="p5-open-customer:${c.id}" aria-label="პროფილის ნახვა">›</button></div>`)).join('')||'<p class="p5-empty">მომხმარებელი ვერ მოიძებნა.</p>'}</div>`+
    `<div class="p5-compare-row"><div><b>+12.5%</b><small>მომხმარებელთა ზრდა</small></div><div class="p5-spark-bars">${[20,34,29,55,61,72,81,94].map(h=>`<i style="height:${h}%"></i>`).join('')}</div></div>`+p5Finish();}
  function p5Coupons(){const all=state.p5.coupons;const items=all.filter(x=>(state.p5Tabs.coupons==='all'||(state.p5Tabs.coupons==='active'?x.enabled:!x.enabled))&&x.code.toLowerCase().includes(state.p5Query.toLowerCase()));return p5Top('ფასდაკლებები და კუპონები','აქციები','აქციების, კოდებისა და გამოყენების მართვა','45_coupons','გაყიდვების აქტივაციის პლატფორმა','შექმენი კუპონები და მართე გამოყენების ლიმიტები.')+
    p5Stats([['%','გამოყენება','8,420','↗ +9%'],['£','შემოსავალი','£48.2K','↗ +13%'],['▣','აქტიური კუპონები',String(all.filter(x=>x.enabled).length),'დემო']])+p5Seg('coupons',[['all','ყველა'],['active','აქტიური'],['disabled','გამორთული']])+p5Search('კუპონის კოდის ძებნა...')+p5Title('კუპონები',`${items.length} კოდი`)+`<div class="p5-panel">${items.map(x=>p5Row(`<span class="p5-coupon-ticket">%</span><div class="p5-item-main"><b>${safe(x.code)} ${p5Badge('purple','−'+x.discount+'%')}</b><small>გამოყენებულია ${x.used} / ${x.max}</small><div class="p5-progress"><i style="width:${Math.min(100,x.used/x.max*100)}%"></i></div></div><div class="p5-side-actions">${p5Switch('coupon',x.id,x.enabled,x.code)}<button class="p5-text-link" data-act="p5-copy:${x.code}">კოპირება</button></div>`)).join('')||'<p class="p5-empty">შესაბამისი კუპონი ვერ მოიძებნა.</p>'}</div>`+
    p5ButtonHero('+ ახალი კუპონის შექმნა','p5-modal:coupon-new')+p5Finish();}
  const p5RefundStatus=s=>s==='pending'?p5Badge('amber','განხილვაში'):s==='approved'?p5Badge('green','დამტკიცებულია'):p5Badge('red','უარყოფილია');
  function p5Refunds(){const items=state.p5.refunds.filter(x=>state.p5Tabs.refunds==='all'||x.status===state.p5Tabs.refunds);return p5Top('დაბრუნებები და Refund-ები','დაბრუნებები','მოთხოვნების დადასტურება და კონტროლი','46_refunds','დაბრუნებების მართვის ცენტრი','მართე პროდუქტის დაბრუნების მოთხოვნები და მათი სტატუსები.')+
    p5Stats([['⏱','განხილვაში',String(state.p5.refunds.filter(x=>x.status==='pending').length),'დემო'],['✓','დამტკიცებული',String(state.p5.refunds.filter(x=>x.status==='approved').length),'დემო'],['×','უარყოფილი',String(state.p5.refunds.filter(x=>x.status==='rejected').length),'დემო']])+p5Seg('refunds',[['all','ყველა'],['pending','განხილვაში'],['approved','დამტკიცებული'],['rejected','უარყოფილი']])+p5Title('დაბრუნების მოთხოვნები')+`<div class="p5-panel">${items.map(x=>p5Row(`${photo(x.image,'p5-thumb')}<div class="p5-item-main"><b>${safe(x.product)}</b><small>${safe(x.customer)} • ${safe(x.id)}</small><small>${safe(x.reason)}</small></div><div class="p5-side-actions"><b>${p5Money(x.amount)}</b>${p5RefundStatus(x.status)}<button class="p5-text-link" data-act="p5-modal:refund:${x.id}">ნახვა ›</button></div>`)).join('')||'<p class="p5-empty">მოთხოვნა არ არის.</p>'}</div>`+p5Finish();}
  const p5SellerStatus=s=>s==='active'?p5Badge('green','აქტიური'):s==='pending'?p5Badge('amber','დასამტკიცებელი'):p5Badge('muted','შეჩერებული');
  function p5Sellers(){const items=state.p5.sellers.filter(x=>(state.p5Tabs.sellers==='all'||x.status===state.p5Tabs.sellers)&&(x.name+' '+x.category).toLowerCase().includes(state.p5Query.toLowerCase()));return p5Top('მარკეტპლეისი','გამყიდველები','მაღაზიებისა და პარტნიორების მართვა','47_sellers','მარკეტპლეისის განვითარება','მართე პარტნიორების აქტივობა, შეკვეთები და სტატუსები.')+
    p5Stats([['▤','გამყიდველები','1,284','დემო'],['⏱','საჭიროებს განხილვას',String(state.p5.sellers.filter(x=>x.status==='pending').length),'დემო'],['▣','პროდუქტები','1,108','დემო'],['£','შემოსავალი','£48.2K','↗ +6.2%']])+p5Seg('sellers',[['all','ყველა'],['active','აქტიური'],['pending','მოლოდინში'],['paused','შეჩერებული']])+p5Title('პარტნიორი მაღაზიები')+`<div class="p5-panel">${items.map(x=>p5Row(`${photo(x.image,'p5-thumb')}<div class="p5-item-main"><b>${safe(x.name)}</b><small>${safe(x.category)} • ${x.products} პროდუქტი</small><small>${p5Money(x.sales)} გაყიდვები</small></div><div class="p5-side-actions">${p5SellerStatus(x.status)}<button class="p5-text-link" data-act="p5-toggle:seller:${x.id}">${x.status==='active'?'შეჩერება':'გააქტიურება'}</button></div>`)).join('')||'<p class="p5-empty">შესაბამისი გამყიდველი არ არის.</p>'}</div>`+
    p5ButtonHero('+ ახალი გამყიდველი','p5-modal:seller-new')+p5Finish();}
  const p5ChartVals=()=>state.p5Period===7?[22,28,40,33,50,59,68]:state.p5Period===90?[12,15,20,25,30,38,47,45,58,68,74,92]:[13,23,21,39,33,46,43,60,55,72,81,94];
  function p5Analytics(){const vals=p5ChartVals();return p5Top('ანალიტიკა და რეპორტები','ანალიტიკა','გაყიდვების ანალიზი, კონვერტაცია და დეტალური რეპორტები','48_analytics','ბიზნესის ეფექტურობის ანალიტიკა','გაყიდვები, შემოსავალი და ზრდის ტენდენციები ერთ სივრცეში.')+
    `<div class="p5-periods"><b>პერიოდი</b>${[30,7,90].map(x=>`<button class="${state.p5Period===x?'active':''}" data-act="p5-period:${x}">ბოლო ${x} დღე</button>`).join('')}</div>`+p5Stats([['▣','შეკვეთები','8,410','↗ +12.8%'],['£','შემოსავალი','£48.2K','↗ +14.6%'],['♧','კონვერტაცია','3.9%','↗ +0.7 პპ'],['▤','საშ. შეკვეთა','£57.3','↗ +4.2%']])+
    `<div class="p5-panel">${p5Title('გაყიდვების ტენდენცია')}${p5Seg('report',[['sales','გაყიდვები'],['income','შემოსავალი']])}<div class="p5-bars-graph" role="img" aria-label="გაყიდვების ტენდენციის გრაფიკი">${vals.map((x,i)=>`<div class="p5-bar-col"><i style="height:${x}%;background:${i%3===0?'linear-gradient(#ffdf56,#ffbd0b)':'linear-gradient(#cc84f1,#8025d2)'}"></i></div>`).join('')}</div><div class="p5-chart-labels"><span>დასაწყისი</span><span>${state.p5Period} დღე</span></div></div>`+
    `<div class="p5-chart-grid"><div class="p5-panel">${p5Title('შემოსავლის შემადგენლობა')}<div class="p5-donut"><div><b>£48.2K</b><small>სულ</small></div></div><div class="p5-legend"><span>🟣 გაყიდვები 74.9%</span><span>🟡 განმეორებითი 20.3%</span><span>⚪ სხვა 4.8%</span></div></div><div class="p5-panel">${p5Title('ტოპ კატეგორიები')}${[['ელექტრონიკა',80],['აქსესუარები',60],['სპორტი',48],['სმარტ საათები',30]].map(([label,n])=>`<div class="p5-category-bar"><b>${label}</b><span>${n}%</span><i><em style="width:${n}%"></em></i></div>`).join('')}</div></div>`+
    p5Title('რეპორტების ჩამოტვირთვა')+`<div class="p5-export-row">${p5Button('p5-export:analytics','↓ CSV','purple')}${p5Button('p5-export:analytics-json','↓ JSON','white')}${p5Button('p5-print','ბეჭდვა / PDF','white')}</div>`+p5Finish();}
  const p5Transactions=[{id:'TX-1042',person:'ონლაინ შეკვეთა #1042',amount:279,status:'paid',date:'2026-11-29'},{id:'TX-1043',person:'ონლაინ შეკვეთა #1043',amount:129,status:'paid',date:'2026-11-29'},{id:'TX-1044',person:'დაბრუნება #1044',amount:-65,status:'refund',date:'2026-11-28'},{id:'TX-1045',person:'ონლაინ შეკვეთა #1045',amount:399,status:'paid',date:'2026-11-27'}];
  function p5Finance(){const tab=state.p5Tabs.finance,items=p5Transactions.filter(x=>tab==='all'||(tab==='income'?x.amount>0:x.amount<0));return p5Top('ფინანსები და გადახდები','ფინანსები','შემოსავლები, ბალანსები და გადახდის ისტორია','49_finance','ფინანსების სრული მიმოხილვა','გადახდები, თანხის მოძრაობა და ანგარიშები ერთ სივრცეში.')+
    p5Stats([['£','შემოსავალი','£42,850','↗ +10%'],['▣','წარმატებული','£48,300','↗ +4%'],['◉','დასარიცხი','£12,450','დემო'],['↩','დაბრუნება','£4,210','დემო']])+`<div class="p5-panel">${p5Title('ბალანსის დინამიკა')}<div class="p5-bars-graph">${[30,45,40,63,70,62,88,84].map((x,i)=>`<div class="p5-bar-col"><i style="height:${x}%"></i></div>`).join('')}</div></div>`+
    p5Title('ტრანზაქციების ისტორია')+p5Seg('finance',[['all','ყველა'],['income','ჩარიცხვები'],['refund','დაბრუნებები']])+`<div class="p5-panel">${items.map(x=>p5Row(`<span class="p5-entity-icon">${x.amount>0?'↗':'↩'}</span><div class="p5-item-main"><b>${safe(x.person)}</b><small>${safe(x.date)} • ${safe(x.id)}</small></div><div class="p5-side-actions"><strong class="${x.amount<0?'p5-red-text':'p5-green-text'}">${x.amount<0?'−':'+'}${p5Money(Math.abs(x.amount))}</strong>${p5Badge(x.amount<0?'amber':'green',x.amount<0?'Refund':'გადახდილია')}</div>`)).join('')||'<p class="p5-empty">ოპერაციები არ არის.</p>'}</div>`+
    `<div class="p5-export-row">${p5Button('p5-export:finance','↓ CSV','yellow')}${p5Button('p5-export:finance-json','↓ JSON','purple')}</div>`+p5Finish();}
  function p5CustomerProfile(){const c=state.p5.customers.find(x=>x.id===state.p5ActiveId)||state.p5.customers[0];return p5Top('მომხმარებლის პროფილი','CRM პროფილი','მომხმარებლის დეტალები, აქტივობა და ისტორია','50_customer','პერსონალური მომხმარებლის გვერდი','მართე VIP სტატუსი, შენიშვნები და მომხმარებლის შეკვეთები.')+
    `<div class="p5-panel p5-customer-profile"><span class="p5-large-avatar">${safe(c.name[0])}</span><div><h2>${safe(c.name)}</h2><small>${safe(c.email)}</small><div class="p5-inline-tags">${c.vip?p5Badge('amber','★ VIP'):p5Badge('muted','სტანდარტული')}${p5Badge('green','დემო პროფილი')}</div></div></div><div class="p5-action-row">${p5Button('p5-modal:note','შენიშვნა ✎','purple')}${p5Button('p5-toggle:vip:'+c.id,c.vip?'VIP მოხსნა':'★ VIP დამატება','yellow')}${p5Button('route:admin-customers','← სია','white')}</div>`+
    p5Title('მომხმარებლის აქტივობა')+`<div class="p5-panel">${[['შეკვეთები',c.orders],['დახარჯული თანხა',p5Money(c.spent)],['სტატუსი',c.vip?'VIP':'სტანდარტული']].map(([n,v])=>p5Row(`<div class="p5-item-main"><b>${n}</b></div><strong>${v}</strong>`)).join('')}</div>`+
    p5Title('შენიშვნები')+`<div class="p5-panel"><p class="p5-note">${safe(c.notes||'შენიშვნები ჯერ არ არის დამატებული.')}</p><button class="p5-text-link" data-act="p5-modal:note">+ დაამატე შენიშვნა</button></div>`+
    p5Title('შეკვეთების ისტორია')+`<div class="p5-panel">${p5Row('<span class="p5-entity-icon">▣</span><div class="p5-item-main"><b>შეკვეთები დემო მონაცემებში</b><small>ეს პროფილი დაკავშირებული არ არის ნამდვილ შეკვეთებთან.</small></div><button class="p5-icon-link" data-act="route:admin-orders">›</button>')}</div>`+p5Finish();}
  function p5Modal(){const modal=state.p5Modal;if(!modal)return '';let body='';let formId='p5Form';let heading='';
    const act=(name,label)=>`<button type="submit" class="btn btn-yellow btn-full">${label}</button>`;
    if(modal==='banner-new'||modal==='banner-edit'){const b=state.p5.banners.find(x=>x.id===state.p5ActiveId);heading=b?'ბანერის რედაქტირება':'ახალი ბანერი';body=`<label>სახელი<input name="name" maxlength="60" required value="${safe(b?.name||'')}"></label><label>სურათი<select name="image">${[['headphones-purple.png','ყურსასმენები'],['phone-purple.png','ტელეფონი'],['phase3-bag.png','ჩანთა'],['sneakers.png','ფეხსაცმელი']].map(([v,n])=>`<option value="${v}" ${b?.image===v?'selected':''}>${n}</option>`).join('')}</select></label>`;}
    else if(modal==='role-new'){heading='ახალი როლის დამატება';body='<label>როლის სახელი<input name="name" required maxlength="40" placeholder="მაგ. კონტენტ მენეჯერი"></label>';}
    else if(modal==='campaign-new'){heading='ახალი კამპანია';body='<label>სახელი<input name="name" required maxlength="60"></label><label>ბიუჯეტი (£)<input type="number" min="1" max="1000000" name="budget" required></label><label>არხი<select name="kind"><option>ელფოსტა</option><option>სოციალური მედია</option><option>პუშ შეტყობინება</option></select></label>';}
    else if(modal==='coupon-new'){heading='ახალი კუპონი';body='<label>კოდი<input name="code" required maxlength="16" pattern="[A-Za-z0-9_-]+" placeholder="SALE25"></label><label>ფასდაკლება (%)<input type="number" name="discount" required min="1" max="90"></label><label>გამოყენების ლიმიტი<input type="number" min="1" max="1000000" name="max" required value="100"></label>';}
    else if(modal==='seller-new'){heading='ახალი გამყიდველი';body='<label>მაღაზიის სახელი<input name="name" required maxlength="60"></label><label>კატეგორია<select name="category"><option>ტექნოლოგია</option><option>მოდა</option><option>ბავშვები</option><option>სხვა</option></select></label>';}
    else if(modal==='note'){heading='შენიშვნის რედაქტირება';const c=state.p5.customers.find(x=>x.id===state.p5ActiveId);body=`<label>შენიშვნა<textarea name="note" maxlength="500" required>${safe(c?.notes||'')}</textarea></label>`;}
    else if(modal==='refund'){heading='დაბრუნების განხილვა';const r=state.p5.refunds.find(x=>x.id===state.p5ActiveId);if(!r)return '';body=`<p><b>${safe(r.id)}</b> · ${safe(r.product)}<br>${safe(r.customer)} · ${p5Money(r.amount)}<br>მიზეზი: ${safe(r.reason)}</p><p>სტატუსი: ${p5RefundStatus(r.status)}</p><div class="p5-action-row"><button type="button" class="p5-pill p5-purple" data-act="p5-refund-set:approved">დამტკიცება (დემო)</button><button type="button" class="p5-pill p5-white" data-act="p5-refund-set:rejected">უარყოფა (დემო)</button></div>`;formId='';}
    if(!body)return '';
    return `<div class="modal-backdrop" data-act="p5-modal-close"><div class="modal-sheet p4-modal" data-stop="true"><h2>${heading}</h2><p class="p5-note">ყველა ცვლილება მხოლოდ დემო მონაცემებზე მოქმედებს.</p>${formId?`<form id="${formId}" class="p4-form" data-p5-type="${modal}">${body}${act('','შენახვა (დემო)')}</form>`:body}<button class="btn btn-white btn-full" style="margin-top:3cqw" data-act="p5-modal-close">დახურვა</button></div></div>`;
  }
  function p5Export(name){const datasets={analytics:[['პერიოდი','შეკვეთები','შემოსავალი','კონვერტაცია'],[`${state.p5Period} დღე`,8410,48200,'3.9%']],finance:[['ID','თარიღი','ოპერაცია','თანხა'],...p5Transactions.map(t=>[t.id,t.date,t.person,t.amount])]};const key=name.startsWith('analytics')?'analytics':'finance',asJson=name.endsWith('-json');let content,mime,ext;if(asJson){content=JSON.stringify(datasets[key],null,2);mime='application/json';ext='json';}else{content='\uFEFF'+datasets[key].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');mime='text/csv;charset=utf-8';ext='csv';}const url=URL.createObjectURL(new Blob([content],{type:mime}));const a=document.createElement('a');a.href=url;a.download='shopeasy-demo-'+key+'.'+ext;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);toast('დემო ანგარიში ჩამოიტვირთა');}
  function p5Handle(action,arg,arg2){const d=state.p5;
    if(action==='p5-tab'){state.p5Tabs[arg]=arg2;render();return;}
    if(action==='p5-period'){state.p5Period=Number(arg)||30;render();return;}
    if(action==='p5-color'){if(/^#[a-f0-9]{6}$/i.test(arg)){d.themeColor=arg;p5Save();render();}return;}
    if(action==='p5-publish'){p5Save();toast('ცვლილებები შენახულია მხოლოდ ბრაუზერში ✓');return;}
    if(action==='p5-info'){toast('დეტალური პარამეტრები ამ ფაზაში დემოა: '+arg);return;}
    if(action==='p5-role'){state.p5Role=arg;render();return;}
    if(action==='p5-modal'){state.p5Modal=arg;state.p5ActiveId=arg2||state.p5ActiveId;render();return;}
    if(action==='p5-modal-close'){state.p5Modal='';render();return;}
    if(action==='p5-open-customer'){state.p5ActiveId=arg;go('admin-customer');return;}
    if(action==='p5-refund-set'){const x=d.refunds.find(x=>x.id===state.p5ActiveId);if(x){x.status=arg;p5Save();state.p5Modal='';render();toast('Refund სტატუსი განახლდა მხოლოდ დემოში ✓');}return;}
    if(action==='p5-copy'){if(navigator.clipboard?.writeText){navigator.clipboard.writeText(arg).then(()=>toast('კოდი დაკოპირდა')).catch(()=>toast('კოდი: '+arg));}else toast('კოდი: '+arg);return;}
    if(action==='p5-export'){p5Export(arg);return;}
    if(action==='p5-print'){window.print();return;}
    if(action==='p5-toggle'){
      const target=arg, id=arg2;
      if(target==='banner'||target==='module'||target==='coupon'){const list=d[target==='banner'?'banners':target==='module'?'modules':'coupons'];const v=list.find(x=>x.id===id);if(v)v.enabled=!v.enabled;}
      else if(target==='theme')d.themeMode=d.themeMode==='dark'?'light':'dark';
      else if(target==='campaign'){const v=d.campaigns.find(x=>x.id===id);if(v)v.status=v.status==='active'?'paused':'active';}
      else if(target==='seller'){const v=d.sellers.find(x=>x.id===id);if(v)v.status=v.status==='active'?'paused':'active';}
      else if(target==='vip'){const v=d.customers.find(x=>x.id===id);if(v)v.vip=!v.vip;}
      else if(target==='permission'){const v=d.roles.find(x=>x.id===state.p5Role);if(v&&v.id!=='owner')v.permissions[id]=!v.permissions[id];else{toast('მთავარი ადმინისტრატორის უფლებები დემოში ფიქსირებულია');return;}}
      p5Save();render();return;
    }
  }
  function p5Submit(e){const form=e.target;if(form.id!=='p5Form')return false;e.preventDefault();if(!form.reportValidity())return true;const fd=new FormData(form),name=String(fd.get('name')||'').trim(),t=form.dataset.p5Type,d=state.p5;
    if(t==='banner-new'||t==='banner-edit'){const image=String(fd.get('image')||'headphones-purple.png');const x=d.banners.find(x=>x.id===state.p5ActiveId);if(t==='banner-edit'&&x)Object.assign(x,{name,image});else d.banners.push({id:'b'+Date.now(),name,image,enabled:true});}
    else if(t==='role-new'){d.roles.push({id:'role'+Date.now(),name,members:0,permissions:{products:false,orders:false,finance:false,settings:false}});state.p5Role=d.roles[d.roles.length-1].id;}
    else if(t==='campaign-new'){d.campaigns.unshift({id:'mk'+Date.now(),name,kind:String(fd.get('kind')),budget:Number(fd.get('budget')),spend:0,status:'active',conversion:'0%'});}
    else if(t==='coupon-new'){const code=String(fd.get('code')||'').toUpperCase();if(d.coupons.some(x=>x.code===code)){toast('ეს კუპონის კოდი უკვე არსებობს');return true;}d.coupons.unshift({id:'cp'+Date.now(),code,discount:Number(fd.get('discount')),max:Number(fd.get('max')),used:0,enabled:true});}
    else if(t==='seller-new'){d.sellers.unshift({id:'se'+Date.now(),name,category:String(fd.get('category')),products:0,sales:0,status:'pending',image:'phase3-shoppingbag.png'});}
    else if(t==='note'){const x=d.customers.find(x=>x.id===state.p5ActiveId);if(x)x.notes=String(fd.get('note')||'').trim();}
    p5Save();state.p5Modal='';render();toast('დემო მონაცემები შენახულია ✓');return true;
  }

  // Phase 6 — screens 51–60. User-provided transparent PNG art; browser-only demo workflows.
  const p6Routes = [
    ['admin-helpdesk','მხარდაჭერა','51_support_bot','HELPDESK'],
    ['admin-suppliers','მომწოდებლები','52_procurement','PROCUREMENT'],
    ['admin-transfers','მარაგის გადატანა','53_stock_transfers','WAREHOUSE'],
    ['admin-logistics','ლოგისტიკა','54_shipping','LOGISTICS'],
    ['admin-media','მედიათეკა','55_media_manager','MEDIA'],
    ['admin-automation','ავტომატიზაცია','56_automation','WORKFLOWS'],
    ['admin-ai','AI ასისტენტი','57_ai_assistant','AI ASSISTANT'],
    ['admin-seo','SEO მართვა','58_seo','SEO'],
    ['admin-security','უსაფრთხოება','59_security','SECURITY'],
    ['admin-backups','სარეზერვო ასლები','60_backup','BACKUP']
  ];
  const p6IsPage=page=>p6Routes.some(x=>x[0]===page);
  const p6Defaults={
    tickets:[
      {id:'SUP-4821',subject:'შეკვეთის მიწოდება',customer:'ნინო მელაძე',priority:'medium',status:'processing',mins:126},
      {id:'SUP-4819',subject:'თანხის დაბრუნება',customer:'გიორგი ნადირაძე',priority:'high',status:'new',mins:356},
      {id:'SUP-4815',subject:'მისამართის შეცვლა',customer:'მარიამ კახიძე',priority:'medium',status:'processing',mins:100},
      {id:'SUP-4812',subject:'პროდუქტის გარანტია',customer:'დავით არჩვაძე',priority:'high',status:'urgent',mins:486}
    ],
    suppliers:[
      {id:'PO-2026-001',name:'TechSupply GmbH',item:'Bluetooth ყურსასმენები',amount:1240,status:'delivered'},
      {id:'PO-2026-002',name:'Global Parts',item:'Smart Watch',amount:850,status:'pending'},
      {id:'PO-2026-003',name:'Moda Partners',item:'აქსესუარები',amount:425,status:'processing'}
    ],
    transfers:[
      {id:'TR-1001',title:'თბილისი → ბათუმი',items:24,status:'processing'},
      {id:'TR-1002',title:'მთავარი → რეგიონული',items:18,status:'pending'},
      {id:'TR-1003',title:'ბათუმი → თბილისი',items:9,status:'delivered'}
    ],
    shipments:[
      {id:'SHIP-78645',carrier:'DHL Express',customer:'ნინო მელაძე',status:'in_transit',progress:72},
      {id:'SHIP-78643',carrier:'DPD',customer:'გიორგი ნადირაძე',status:'preparing',progress:22},
      {id:'SHIP-78639',carrier:'UPS',customer:'მარიამ კახიძე',status:'delivered',progress:100}
    ],
    media:[{id:'m1',name:'პროდუქტის ბანერი',art:'phase6-55_media_manager.png',type:'banner'},{id:'m2',name:'მთავარი სლაიდი',art:'headphones-purple.png',type:'product'},{id:'m3',name:'ლოგისტიკის ფოტო',art:'phase6-54_shipping.png',type:'banner'},{id:'m4',name:'თემის დეკორი',art:'phase6-58_seo.png',type:'other'}],
    workflows:[
      {id:'w1',name:'ახალი შეკვეთის შეტყობინება',trigger:'შეკვეთის შექმნა',action:'შეტყობინება',enabled:true,runs:12840},
      {id:'w2',name:'დაბალი მარაგის გაფრთხილება',trigger:'მარაგი < 10',action:'გაფრთხილება',enabled:true,runs:820},
      {id:'w3',name:'VIP კლიენტის მისალმება',trigger:'ახალი VIP',action:'ელფოსტა',enabled:false,runs:0}
    ],
    aiMessages:[{role:'assistant',text:'გამარჯობა! მე ვარ ShopEasy-ის დემო ასისტენტი. შემიძლია ვაჩვენო მაგალითები შეკვეთების, მარკეტინგისა და მარაგების შესახებ. რეალურ AI სერვერთან არ ვარ დაკავშირებული.'}],
    keywords:[{word:'ონლაინ მაღაზია',position:3,searches:5400},{word:'ყურსასმენები',position:8,searches:3600},{word:'საჩუქრები',position:14,searches:2100}],
    seoTitle:'ShopEasy — ონლაინ მაღაზია',seoDescription:'აღმოაჩინე საუკეთესო შეთავაზებები ShopEasy-ში.',
    alerts:[{id:'al1',event:'სისტემაში შესვლის წარუმატებელი მცდელობა',kind:'high',time:'10:24',seen:false},{id:'al2',event:'დემო უფლებების კონფიგურაციის ცვლილება',kind:'medium',time:'09:45',seen:false},{id:'al3',event:'სისტემური შემოწმება დასრულდა',kind:'low',time:'08:10',seen:true}],
    monitoring:true,backups:[{id:'demo1',date:'2026-12-01',title:'საწყისი დემო ასლი',size:'ლოკალური ჩანაწერი'}]
  };
  state.p6=read('p6',p6Defaults);
  if(!state.p6||typeof state.p6!=='object'||Array.isArray(state.p6))state.p6=structuredClone(p6Defaults);
  for(const [k,v] of Object.entries(p6Defaults))if(!(k in state.p6)|| (Array.isArray(v)&&!Array.isArray(state.p6[k])))state.p6[k]=structuredClone(v);
  state.p6Filters={tickets:'all',suppliers:'all',transfers:'all',shipments:'all',media:'all',workflows:'all',security:'all'};
  state.p6Search='';state.p6Modal='';state.p6Active='';state.p6AiInput='';state.p6Notice='';state.p6MediaPreview=null;
  const p6Save=()=>{try{localStorage.setItem('se_p6',JSON.stringify(state.p6));return true;}catch(err){toast('მეხსიერება სავსეა — მონაცემი არ შეინახა');return false;}};
  const p6Art=(id,cls='')=>photo('phase6-'+id+'.png',cls);
  const p6Status=(s)=>({new:'ახალი',processing:'მუშავდება',pending:'მოლოდინში',delivered:'დასრულებული',urgent:'სასწრაფო',in_transit:'გზაში',preparing:'მზადდება',high:'მაღალი',medium:'საშუალო',low:'დაბალი'}[s]||s);
  const p6Badge=s=>`<span class="p6-badge p6-${safe(s)}">${safe(p6Status(s))}</span>`;
  const p6Title=(title,right='')=>`<div class="p6-section-title"><h2>${title}</h2><span>${right}</span></div>`;
  const p6Tabs=(key,opts)=>`<div class="p6-tabs" role="group" aria-label="${safe(key)} ფილტრი">${opts.map(([id,n])=>`<button data-act="p6-filter:${key}:${id}" class="${state.p6Filters[key]===id?'active':''}">${safe(n)}</button>`).join('')}</div>`;
  const p6Stats=(arr)=>`<div class="p6-stats">${arr.map(([name,value,delta,symbol])=>`<div class="p6-stat"><small>${safe(name)} <i>${symbol||'▣'}</i></small><strong>${safe(value)}</strong><em>${safe(delta||'დემო მაჩვენებელი')}</em></div>`).join('')}</div>`;
  const p6Bar=(name,num,pct,color='purple')=>`<div class="p6-meter"><div><b>${safe(name)}</b><span>${safe(num)}</span></div><i><em class="${color}" style="width:${Math.max(0,Math.min(100,Number(pct)||0))}%"></em></i></div>`;
  const p6Panel=html=>`<section class="p6-panel">${html}</section>`;
  const p6Row=(mark,title,desc,right='',act='')=>`<div class="p6-row"><span class="p6-row-mark">${mark}</span><div class="p6-row-main"><b>${safe(title)}</b><small>${safe(desc)}</small></div><div class="p6-row-side">${right}${act?`<button class="p6-arrow" data-act="${safe(act)}" aria-label="${safe(title)} გახსნა">›</button>`:''}</div></div>`;
  const p6Button=(label,action,style='purple')=>`<button class="p6-action ${style}" data-act="${safe(action)}">${label}</button>`;
  const p6Nav=()=>{
    const active=state.page, label=({
      'admin-helpdesk':'მხარდაჭერა','admin-suppliers':'შესყიდვა','admin-transfers':'გადატანა','admin-logistics':'ლოგისტიკა','admin-media':'მედია','admin-automation':'ავტომატიზაცია','admin-ai':'AI','admin-seo':'SEO','admin-security':'უსაფრთხოება','admin-backups':'Backup'
    }[active]||'მოდული');
    const menus=[['admin-dashboard','home','პანელი'],['admin-orders','package','შეკვეთები'],['admin-products','grid','პროდუქტები'],['admin-inventory','truck','მარაგი'],[active,'star',label],['admin-menu','user','მენიუ']];
    return `<nav class="p5-nav p6-nav" aria-label="ადმინისტრაციის ნავიგაცია">${menus.map(([target,ico,txt],i)=>`<button class="${i===4?'active':''}" data-act="route:${target}">${icon(ico,i===4?'purple':'muted')}<small>${safe(txt)}</small></button>`).join('')}</nav>`;
  };
  const p6Top=(title,kicker,subtitle,art,headline,brief,stats)=>`<main class="screen p4-screen p5-screen p6-screen p4-admin-screen has-nav">${p4Header(true)}<div class="p4-heading"><div class="p4-kicker">ADMIN / ${safe(kicker)}</div><h1>${safe(title)}</h1><p>${safe(subtitle)}</p></div><section class="p6-hero"><div><h2>${safe(headline)}</h2><p>${safe(brief)}</p></div>${p6Art(art,'p6-hero-art')}</section>${p6Stats(stats)}`;
  const p6End=()=>`<p class="p6-disclaimer">DEMO · მაჩვენებლები, სტატუსები და აქტივობები საჩვენებელია. რეალურ სერვერებთან კავშირი არ არის.</p></main>`;
  const p6Filtered=(key,arr,fields=['title','name','id'])=>arr.filter(x=>(state.p6Filters[key]==='all'||x.status===state.p6Filters[key]||x.type===state.p6Filters[key]||x.kind===state.p6Filters[key]||(key==='workflows'&&(x.enabled?'active':'paused')===state.p6Filters[key]))&&fields.some(f=>String(x[f]||'').toLocaleLowerCase().includes(state.p6Search.toLocaleLowerCase())));
  const p6Find=key=>state.p6[key].find(x=>x.id===state.p6Active);
  const p6Graph=()=>`<div class="p6-graph">${[33,46,41,59,53,70,62].map((n,i)=>`<div><i style="height:${n}%"></i><small>${['ორშ','სამ','ოთხ','ხუთ','პარ','შაბ','კვი'][i]}</small></div>`).join('')}</div>`;

  function p6Helpdesk(){const d=state.p6;const filtered=p6Filtered('tickets',d.tickets,['id','subject','customer']);return p6Top('მხარდაჭერის ცენტრი','HELPDESK','მიმართვები, Live Chat და ოპერატორების ეფექტიანობა ერთ სივრცეში.','51_support_bot','მომხმარებელთა მხარდაჭერა','მიმართვები, Live Chat და ოპერატორების ეფექტიანობა ერთ სივრცეში.',[['ღია ტიკეტები','128','↗ +8.2%','≡'],['პრიორიტეტული','12','↘ -4','!'],['საშ. პასუხი','4 წთ','↗ 18% სწრაფად','◷'],['კმაყოფილება','96%','↗ +2.6%','★']])+
    p6Title('მიმართვების რიგი','სრული Inbox ›')+p6Tabs('tickets',[['all','ყველა'],['processing','მუშავდება'],['new','ახალი'],['urgent','სასწრაფო']])+p6Panel(filtered.map(t=>p6Row('◉','#'+t.id+' · '+t.subject,t.customer+' · '+t.mins+' წთ წინ',`<span class="p6-small">SLA ${t.mins}წთ</span>${p6Badge(t.status)}`,'p6-open:ticket:'+t.id)).join('')||'<p class="p6-muted">ჩანაწერები ვერ მოიძებნა.</p>')+
    p6Title('ოპერატორების ეფექტიანობა','ბოლო 7 დღე')+`<div class="p6-duo">${p6Panel('<small>პასუხის საშუალო დრო</small><h2>4 წთ</h2>'+p6Graph())}${p6Panel('<small>SLA-ის შესრულება</small><div class="p6-donut"><b>96%</b></div><small>მიზანი 95%+</small>')}</div>`+
    p6Title('არხების დატვირთვა')+p6Panel(p6Bar('Live Chat · 72%','72%',72)+p6Bar('ელფოსტა · 18%','18%',18,'yellow')+p6Bar('სხვა · 10%','10%',10))+
    p6Button('＋ ახალი დემო მიმართვა','p6-new:ticket','yellow')+p6End();}

  function p6Suppliers(){const d=state.p6;const filtered=p6Filtered('suppliers',d.suppliers,['id','name','item']);return p6Top('მომწოდებლები და შესყიდვები','PROCUREMENT','მომწოდებლები, შესყიდვის ორდერები და კონტრაქტები.','52_procurement','შესყიდვების მართვა','მომწოდებლების ქსელი, მიწოდების რისკები და აქტიური ორდერები.',[['ორდერები','86','↗ +12%','▣'],['მომწოდებლები','34','↗ +4','♧'],['მოლოდინში','19','→ სტატუსი','◷'],['შესყიდვები','£82.4K','↗ +8.5%','£']])+
    p6Title('მიმდინარე შესყიდვები','ბოლო თვე')+p6Tabs('suppliers',[['all','ყველა'],['pending','მოლოდინში'],['processing','გზაში'],['delivered','მიღებული']])+p6Panel(filtered.map(x=>p6Row('▣',x.id+' · '+x.name,x.item,p6Badge(x.status)+`<b>£${x.amount.toLocaleString('en-GB')}</b>`,'p6-open:supplier:'+x.id)).join('')||'<p class="p6-muted">ჩანაწერები ვერ მოიძებნა.</p>')+
    p6Title('შესყიდვების ეფექტიანობა','საჩვენებელი მონაცემები')+`<div class="p6-duo">${p6Panel('<small>დროული მიწოდება</small><div class="p6-donut"><b>92%</b></div>')}${p6Panel('<small>მომწოდებლის შეფასება</small>'+p6Bar('TechSupply','92%',92)+p6Bar('Global Parts','78%',78,'yellow')+p6Bar('Moda Partners','86%',86))}</div>`+
    p6Button('＋ ახალი შესყიდვის ორდერი','p6-new:supplier','yellow')+p6End();}

  function p6Transfers(){const filtered=p6Filtered('transfers',state.p6.transfers,['id','title']);return p6Top('საწყობებს შორის გადატანა','WAREHOUSE','საქონლის უსაფრთხო გადატანების მართვა.','53_stock_transfers','მარაგის გადანაწილება','საწყობებს შორის მოძრაობა, კონტროლი და სტატუსები.',[['გადატანები','42','↗ +2','▤'],['აქტიური','18','↗ +4','◷'],['პროდუქტები','156','↗ +11%','▥'],['დაყოვნება','3','↘ -1','!']])+
    p6Title('საწყობების ქსელი','2 საწყობი')+p6Panel(`<div class="p6-transfer-map"><span>▣ მთავარი საწყობი</span><strong>⟶ ⟶ ⟶</strong><span>▣ რეგიონული საწყობი</span></div>`)+
    p6Title('მიმდინარე გადატანები')+p6Tabs('transfers',[['all','ყველა'],['pending','მოლოდინში'],['processing','გზაში'],['delivered','დასრულებული']])+p6Panel(filtered.map(x=>p6Row('⇄',x.id+' · '+x.title,x.items+' პროდუქტი',p6Badge(x.status),'p6-open:transfer:'+x.id)).join('')||'<p class="p6-muted">შედეგები არ არის.</p>')+
    p6Title('მარაგების მოძრაობა')+`<div class="p6-duo">${p6Panel('<small>ბოლო კვირა</small>'+p6Graph())}${p6Panel('<small>პრიორიტეტები</small><h2>03</h2><p class="p6-muted">დემო გადატანები დასამუშავებელია</p>')}</div>`+
    p6Button('＋ ახალი გადატანის შექმნა','p6-new:transfer','yellow')+p6End();}

  function p6Logistics(){const filtered=p6Filtered('shipments',state.p6.shipments,['id','carrier','customer']);return p6Top('მიწოდება და ლოგისტიკა','LOGISTICS','კურიერები, ტრეკინგი და მიწოდების SLA.','54_shipping','მიწოდებების მართვა','კურიერების ეფექტიანობა, ამანათების სტატუსები და SLA.',[['მიწოდებები','264','↗ +14.5%','▣'],['გზაში','86','↗ +9','◷'],['დაყოვნება','8','↘ -3','!'],['SLA','98.2%','↗ +1.4%','★']])+
    p6Title('მიწოდებების სტატუსები')+p6Tabs('shipments',[['all','ყველა'],['preparing','მზადდება'],['in_transit','გზაში'],['delivered','მიწოდებული']])+p6Panel(filtered.map(x=>p6Row('▤',x.id+' · '+x.carrier,x.customer+' · ტრეკინგი დემო',p6Badge(x.status),'p6-open:shipment:'+x.id)).join('')||'<p class="p6-muted">ამანათები ვერ მოიძებნა.</p>')+
    p6Title('კურიერების შესრულება')+p6Panel(p6Bar('DHL Express','92%',92)+p6Bar('DPD','84%',84,'yellow')+p6Bar('UPS','96%',96))+
    p6Title('ბოლო ტრანზაქციები')+p6Panel(p6Row('▥','SHIP-78645 · DHL Express','ტრანზიტი',p6Badge('in_transit'))+p6Row('▥','SHIP-78639 · UPS','მიწოდება დასრულებულია',p6Badge('delivered')))+
    p6Button('＋ შექმენი დემო მიწოდება','p6-new:shipment','yellow')+p6End();}

  function p6Media(){const files=p6Filtered('media',state.p6.media,['name','type']);return p6Top('მედია მენეჯერი','MEDIA','სურათები, ფაილები და ბიბლიოთეკის მართვა.','55_media_manager','სურათები და ფაილები','პროდუქტის ვიზუალები, მარკეტინგის ელემენტები და რესურსები.',[['ფაილები','2,846','↗ +42','▣'],['სურათები','2,120','↗ +8%','▧'],['ვიდეო','182','↗ +3','▷'],['გამოყენება','78%','→ ლიმიტი','▦']])+
    p6Title('ფაილების ბიბლიოთეკა','ლოკალური დემო')+p6Tabs('media',[['all','ყველა'],['banner','ბანერები'],['product','პროდუქტები'],['other','სხვა']])+`<label class="p6-upload"><input type="file" id="p6File" accept="image/png,image/jpeg,image/webp" aria-label="სურათის დამატება"><span>▣</span><b>აირჩიე სურათი მოწყობილობიდან</b><small>მხოლოდ ლოკალური Preview, სერვერზე არ იტვირთება</small></label>`+
    p6Title('ფაილების კოლექცია',`${files.length} დემო რესურსი`)+`<div class="p6-media-grid">${files.map(x=>`<button data-act="p6-open:media:${safe(x.id)}"><img src="${x.localData||IMG+safe(x.art)}" alt="${safe(x.name)}"><b>${safe(x.name)}</b><small>${safe(x.type)}</small></button>`).join('')}</div>`+
    p6Title('საცავის გამოყენება')+p6Panel(p6Bar('დემო შეზღუდვა','7.8 GB / 10 GB',78)+p6Row('✓','ოპტიმიზებული ვიზუალები','ფაილების მეტამონაცემები მხოლოდ ლოკალურადაა',p6Badge('delivered')))+p6End();}

  function p6Automation(){const filtered=p6Filtered('workflows',state.p6.workflows,['name','trigger']);return p6Top('ავტომატიზაციის ძრავა','WORKFLOWS','სამუშაო პროცესების დიზაინი და წესების მართვა.','56_automation','ჭკვიანი პროცესები','Trigger, Condition, Action — ავტომატიზაციის სცენარები (დემო).',[['სცენარები','24','↗ +4','⚡'],['გაშვებები','12.8K','↗ +12.3%','▷'],['წარმატება','99.4%','↗ +1.8%','✓'],['შეცდომები','7','↘ -3','!']])+
    p6Title('აქტიური ავტომატიზაციები')+p6Tabs('workflows',[['all','ყველა'],['active','აქტიური'],['paused','შეჩერებული']])+p6Panel(filtered.map(x=>`<div class="p6-workflow"><span>⚡</span><div><b>${safe(x.name)}</b><small>${safe(x.trigger)} → ${safe(x.action)} · ${x.runs} გაშვება</small></div>${p5Switch('ignore','',x.enabled,x.name).replace('data-act="p5-toggle:ignore:"',`data-act="p6-toggle:workflow:${safe(x.id)}"`)}</div>`).join('')||'<p class="p6-muted">სცენარი ვერ მოიძებნა.</p>')+
    p6Title('შესრულების ანალიზი')+p6Panel(p6Bar('წარმატებით შესრულდა','99.4%',99)+p6Bar('მოლოდინში','0.4%',4,'yellow')+p6Bar('შეცდომები','0.2%',2))+
    p6Button('＋ ახალი ავტომატიზაციის წესი','p6-new:workflow','yellow')+p6End();}

  function p6Ai(){return p6Top('AI კომერციის ასისტენტი','AI ASSISTANT','ანალიტიკური მინიშნებები და დემო დიალოგი.','57_ai_assistant','გაიცანი AI დამხმარე','საჩვენებელი ბიზნეს რჩევები, იდეები და კითხვების მაგალითები.',[['რჩევები','128','↗ +18','✦'],['იდეები','86','↗ +9','✎'],['დრო','42 წთ','→ დაზოგვა','◷'],['სცენარები','9','→ დემო','▤']])+
    p6Title('რა გჭირდება დღეს?','წინასწარ განსაზღვრული პასუხები')+`<div class="p6-prompt-grid">${[['შეკვეთების ზრდის ანალიზი','sales'],['მარაგების შემოწმება','inventory'],['აქციის იდეა','marketing'],['SEO რეკომენდაცია','seo']].map(([n,k])=>`<button data-act="p6-ai-prompt:${k}">✦ ${n}</button>`).join('')}</div>`+
    p6Title('დემო ასისტენტის ჩატი')+p6Panel(`<div class="p6-chat" id="p6Chat">${state.p6.aiMessages.slice(-12).map(m=>`<div class="p6-bubble ${m.role==='user'?'user':''}"><b>${m.role==='user'?'თქვენ':'დემო ასისტენტი'}</b><p>${safe(m.text)}</p></div>`).join('')}</div><form id="p6ChatForm" class="p6-chat-form"><input aria-label="შეკითხვა" name="message" required maxlength="260" placeholder="დასვი შეკითხვა..."><button type="submit">➤</button></form><small class="p6-muted">ეს არ არის რეალური AI მოდელი. პასუხები წინასწარაა პროგრამირებული.</small>`)+
    p6Title('მაგალითები')+p6Panel(p6Row('✓','კალათის მიტოვების შემცირება','შეამოწმე ფასდაკლების კამპანიები')+p6Row('✦','გაყიდვების ზრდის იდეა','შექმენი VIP შეთავაზების დემო'))+p6End();}

  function p6Seo(){return p6Top('SEO და ძიების მართვა','SEO','საძიებო შედეგების მიმოხილვა და მეტამონაცემები.','58_seo','ორგანული ზრდა','საძიებო პოზიციები, საკვანძო სიტყვები და ტექნიკური SEO (საჩვენებელი).',[['ქულა','91/100','↗ +6','◉'],['ხილვადობა','148K','↗ +14%','◷'],['კლიკები','8,420','↗ +4%','↗'],['პოზიცია','14','↗ +3','♙']])+
    p6Title('ოპტიმიზაციის ქულა','საჩვენებელი მონაცემები')+`<div class="p6-duo">${p6Panel('<div class="p6-donut"><b>91</b></div><small>ტექნიკური SEO</small>')}${p6Panel(p6Bar('Title ტეგები','93%',93)+p6Bar('Alt ტექსტები','82%',82,'yellow')+p6Bar('სიჩქარე','88%',88))}</div>`+
    p6Title('საკვანძო სიტყვების პოზიციები')+p6Panel(state.p6.keywords.map(k=>p6Row('⌕',k.word,k.searches.toLocaleString('en-GB')+' მოძებნა',p6Badge(k.position<=10?'delivered':'pending')+`<b>#${k.position}</b>`)).join('')+`<button class="p6-inline-btn" data-act="p6-new:keyword">＋ საკვანძო სიტყვის დამატება</button>`)+
    p6Title('მეტა მონაცემები')+p6Panel(`<form class="p6-form" id="p6SeoForm"><label>მთავარი გვერდის Title<input name="title" maxlength="65" required value="${safe(state.p6.seoTitle)}"></label><label>Meta Description<textarea name="description" maxlength="160" required>${safe(state.p6.seoDescription)}</textarea></label><button class="p6-action yellow" type="submit">შენახვა (ლოკალური დემო)</button></form>`)+p6End();}

  function p6Security(){const d=state.p6;const filtered=p6Filtered('security',d.alerts,['event','id']);return p6Top('უსაფრთხოების მონიტორინგი','SECURITY','მოვლენები, ანგარიშების დაცვა და აუდიტი.','59_security','სისტემის დაცვა','საფრთხეების აღმოჩენისა და აუდიტის დემო პანელი.',[['ფრთხილება','დაცული','დემო სტატუსი','▣'],['24 სთ','24','საჩვენებელი','⚡'],['კრიტიკული','3','⚑ სტატუსი','!'],['SLA','99.99%','დემო','✓']])+
    p6Panel(`<div class="p6-health"><span>✓</span><div><strong>სისტემის მდგომარეობა: დემო რეჟიმი</strong><small>რეალური ქსელის მონიტორინგი არ სრულდება</small></div></div>`)+
    p6Title('უსაფრთხოების მოვლენები')+p6Tabs('security',[['all','ყველა'],['high','მაღალი'],['medium','საშუალო'],['low','დაბალი']])+p6Panel(filtered.map(a=>p6Row('⚑',a.event,`${a.time} · ${a.seen?'განხილულია':'ახალი მოვლენა'}`,p6Badge(a.kind),a.seen?'':'p6-seen:alert:'+a.id)).join('')||'<p class="p6-muted">მოვლენები არ არის.</p>')+
    p6Title('მონიტორინგის პარამეტრები')+p6Panel(`<div class="p6-workflow"><span>🛡</span><div><b>დემო მონიტორინგი</b><small>ვიზუალური სტატუსის გადართვა</small></div><button class="p6-toggle ${d.monitoring?'on':''}" role="switch" aria-checked="${!!d.monitoring}" aria-label="დემო მონიტორინგის გადართვა" data-act="p6-toggle:monitoring"><i></i></button></div>`+p6Bar('რეკომენდებული პარამეტრები','90%',90)+p6Bar('აუდიტის დაფარვა','75%',75,'yellow'))+
    p6Button('აუდიტის დემო JSON ექსპორტი','p6-export:audit','yellow')+p6End();}

  function p6Backups(){const d=state.p6;return p6Top('Backup და Restore','BACKUP','ლოკალური სარეზერვო ასლების იმიტაცია და ექსპორტი.','60_backup','მონაცემების აღდგენა','სარეზერვო ასლის გადმოწერა და ლოკალური დემო მონაცემების დაბრუნება.',[['დღიური','დემო','✓ სტატუსი','◴'],['ასლები',String(d.backups.length),'→ ლოკალური','▤'],['ბაზა','128 GB','საჩვენებელი','▧'],['შეცდომები','0K','საჩვენებელი','✓']])+
    p6Panel(`<div class="p6-health"><span>✓</span><div><strong>სარეზერვო სისტემის დემო</strong><small>სერვერის PostgreSQL/Storage ბექაფი არ იქმნება</small></div></div>`)+
    p6Title('სარეზერვო ასლების ისტორია','ლოკალური')+p6Panel(d.backups.slice(0,8).map(x=>p6Row('▣',x.title,x.date+' · '+x.size,p6Badge('delivered'))).join('')||'<p class="p6-muted">ასლები არ არის.</p>')+
    p6Title('სარეზერვო მოქმედებები')+`<div class="p6-backup-buttons">${p6Button('⬇ JSON ასლის შექმნა','p6-export:backup','yellow')}${p6Button('↻ დემო მონაცემების აღდგენა','p6-new:restore','purple')}</div>`+
    p6Panel(`<label class="p6-upload p6-backup-upload"><input type="file" id="p6RestoreFile" accept="application/json,.json" aria-label="სარეზერვო JSON-ის ატვირთვა"><b>მოიძიე ადრე გადმოწერილი JSON</b><small>აღდგება მხოლოდ ფაზა 6-ის დემო მონაცემები; სხვა ფაზის მონაცემები არ წაიშლება.</small></label>`)+
    p6Title('საცავის გამოყენება')+p6Panel(p6Bar('საილუსტრაციო რესურსი','42 GB / 128 GB',33)+p6Row('✓','მხოლოდ ლოკალური ექსპორტი','რეალური სერვერის ბექაფი და აღდგენა არაა დაკავშირებული',p6Badge('delivered')))+p6End();}

  function p6Modal(){if(!state.p6Modal)return '';const type=state.p6Modal,id=state.p6Active;let title='',html='',form=false;
    if(type==='ticket'){const x=p6Find('tickets');title=x?'მიმართვის დეტალები':'ახალი მიმართვა';html=`<label>საკითხი<input name="subject" value="${safe(x?.subject||'')}" maxlength="75" required></label><label>მომხმარებელი<input name="customer" value="${safe(x?.customer||'')}" maxlength="60" required></label><label>სტატუსი<select name="status">${[['new','ახალი'],['processing','მუშავდება'],['urgent','სასწრაფო'],['delivered','დასრულებული']].map(([s,n])=>`<option value="${s}" ${x?.status===s?'selected':''}>${n}</option>`).join('')}</select></label>`;form=true;}
    if(type==='supplier'){const x=p6Find('suppliers');title=x?'შესყიდვის რედაქტირება':'ახალი შესყიდვის ორდერი';html=`<label>მომწოდებელი<input name="name" value="${safe(x?.name||'')}" required maxlength="70"></label><label>პროდუქტი<input name="item" value="${safe(x?.item||'')}" required maxlength="80"></label><label>თანხა (£)<input type="number" name="amount" min="0" max="1000000" value="${x?.amount||0}" required></label><label>სტატუსი<select name="status">${[['pending','მოლოდინში'],['processing','მუშავდება'],['delivered','მიღებულია']].map(([s,n])=>`<option value="${s}" ${x?.status===s?'selected':''}>${n}</option>`).join('')}</select></label>`;form=true;}
    if(type==='transfer'){const x=p6Find('transfers');title=x?'გადატანის დეტალები':'ახალი გადატანა';html=`<label>მიმართულება<input name="title" value="${safe(x?.title||'')}" required maxlength="70" placeholder="თბილისი → ბათუმი"></label><label>პროდუქტების რაოდენობა<input type="number" name="items" min="1" max="9999" value="${x?.items||1}" required></label><label>სტატუსი<select name="status">${[['pending','მოლოდინში'],['processing','გზაში'],['delivered','დასრულებული']].map(([s,n])=>`<option value="${s}" ${x?.status===s?'selected':''}>${n}</option>`).join('')}</select></label>`;form=true;}
    if(type==='shipment'){const x=p6Find('shipments');title=x?'მიწოდების სტატუსი':'ახალი დემო მიწოდება';html=`<label>კურიერი<input name="carrier" value="${safe(x?.carrier||'')}" required maxlength="70"></label><label>მიმღები<input name="customer" value="${safe(x?.customer||'')}" required maxlength="70"></label><label>სტატუსი<select name="status">${[['preparing','მზადდება'],['in_transit','გზაში'],['delivered','მიტანილია']].map(([s,n])=>`<option value="${s}" ${x?.status===s?'selected':''}>${n}</option>`).join('')}</select></label>`;form=true;}
    if(type==='workflow'){title='ახალი ავტომატიზაციის წესი';html=`<label>სახელი<input name="name" maxlength="80" required></label><label>ტრიგერი<select name="trigger"><option>ახალი შეკვეთა</option><option>მარაგი დაბალია</option><option>ახალი მომხმარებელი</option></select></label><label>მოქმედება<select name="action"><option>შეტყობინება</option><option>შიდა გაფრთხილება</option><option>დემო ელფოსტა</option></select></label>`;form=true;}
    if(type==='keyword'){title='საკვანძო სიტყვის დამატება';html=`<label>საკვანძო სიტყვა<input name="word" maxlength="50" required></label><p class="p6-muted">ახალი სიტყვის პოზიცია იქნება საჩვენებელი, Search Console-თან კავშირი არ არსებობს.</p>`;form=true;}
    if(type==='media'){const x=p6Find('media');title='ფაილის დეტალები';html=`<p><b>${safe(x?.name||'')}</b></p><p>კატეგორია: ${safe(x?.type||'')}</p><button class="p6-action yellow" data-act="p6-delete:media:${safe(x?.id||'')}">სიის ჩანაწერის წაშლა</button>`;}
    if(type==='restore'){title='დემო მონაცემების აღდგენა';html='<p>ეს ღილაკი ფაზა 6-ის ლოკალურ დემო მონაცემებს საწყის მდგომარეობაში დააბრუნებს. სხვა ფაზის მონაცემები უცვლელი დარჩება.</p><button class="p6-action yellow" data-act="p6-confirm:restore">ფაზა 6-ის დემოს განულება</button>';}
    return `<div class="modal-backdrop" data-act="p6-close"><div class="modal-sheet p4-modal p6-dialog" data-stop="true"><h2>${title}</h2><p class="p6-muted">ShopEasy · ლოკალური დემო</p>${form?`<form id="p6Form" class="p6-form" data-p6-type="${type}">${html}<button class="p6-action yellow" type="submit">შენახვა</button></form>`:html}<button class="p6-action white" data-act="p6-close">დახურვა</button></div></div>`;
  }
  function p6Download(filename,data){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  function p6DemoReply(text){const q=text.toLowerCase();if(/მარაგ|საწყობ|stock/.test(q))return 'დემო რჩევა: გადახედე დაბალი მარაგის პროდუქტებს და საწყობებს შორის გადატანების სტატუსს. აქ მოცემული რიცხვები ნიმუშებია.';if(/seo|ძიებ|საძიებ/.test(q))return 'დემო რჩევა: გადაამოწმე Title და Meta Description, შემდეგ დაამატე საკვანძო სიტყვები SEO გვერდზე. მონაცემები Google-დან არ მოდის.';if(/აქცი|მარკეტ|კამპანი|ფასდაკლებ/.test(q))return 'დემო იდეა: შექმენი VIP კუპონი, შეადარე კამპანიების შედეგები და გამოიყენე სეზონური ბანერი. რეალური აუდიტორია არ მოწმდება.';if(/შეკვეთ|გაყიდვ|შემოსავ/.test(q))return 'დემო ანალიზი: შეადარე შეკვეთების სტატუსები და ფინანსების საჩვენებელი ანგარიშები. ეს არ არის რეალური გაყიდვების პროგნოზი.';return 'ეს დემო ასისტენტია: შემიძლია მოგცე წინასწარ განსაზღვრული მინიშნებები შეკვეთებზე, მარაგებზე, SEO-სა და მარკეტინგზე.';}
  function p6AiSend(message){const s=String(message||'').trim();if(!s)return;state.p6.aiMessages.push({role:'user',text:s.slice(0,260)},{role:'assistant',text:p6DemoReply(s)});state.p6.aiMessages=state.p6.aiMessages.slice(-30);p6Save();render();const area=document.querySelector('#p6Chat');if(area)area.scrollTop=area.scrollHeight;}
  function p6Handle(action,arg,arg2){const d=state.p6;
    if(action==='p6-filter'){state.p6Filters[arg]=arg2;render();return;}
    if(action==='p6-new'){state.p6Modal=arg;state.p6Active='';render();return;}
    if(action==='p6-open'){state.p6Modal=arg;state.p6Active=arg2;render();return;}
    if(action==='p6-close'){state.p6Modal='';render();return;}
    if(action==='p6-toggle'&&arg==='workflow'){const x=d.workflows.find(x=>x.id===arg2);if(x)x.enabled=!x.enabled;p6Save();render();return;}
    if(action==='p6-toggle'&&arg==='monitoring'){d.monitoring=!d.monitoring;p6Save();render();toast('მხოლოდ დემო მონიტორინგის ვიზუალური არჩევანი შეიცვალა');return;}
    if(action==='p6-seen'){const x=d.alerts.find(x=>x.id===arg2);if(x)x.seen=true;p6Save();render();toast('დემო მოვლენა მონიშნულია განხილულად');return;}
    if(action==='p6-delete'&&arg==='media'){d.media=d.media.filter(x=>x.id!==arg2);state.p6Modal='';p6Save();render();return;}
    if(action==='p6-confirm'&&arg==='restore'){state.p6=structuredClone(p6Defaults);state.p6Modal='';p6Save();render();toast('ფაზა 6-ის დემო მონაცემები აღდგენილია');return;}
    if(action==='p6-export'&&arg==='audit'){p6Download('shopeasy-demo-security-audit.json',{demo:true,events:d.alerts,monitoring_does_not_protect:true});toast('აუდიტის დემო JSON ჩამოიტვირთა');return;}
    if(action==='p6-export'&&arg==='backup'){d.backups.unshift({id:'b'+Date.now(),date:new Date().toISOString().slice(0,10),title:'დემო ექსპორტი',size:'JSON'});p6Save();p6Download('shopeasy-phase6-demo-backup.json',{kind:'shopeasy-phase6-demo',version:1,exportedAt:new Date().toISOString(),data:d});render();toast('ფაზა 6-ის ლოკალური JSON ასლი შეიქმნა');return;}
    if(action==='p6-ai-prompt'){const prompts={sales:'როგორ გავზარდო შეკვეთების რაოდენობა?',inventory:'როგორ შევამოწმო დაბალი მარაგი?',marketing:'რა აქციის იდეას მირჩევ?',seo:'რა გავაუმჯობესო SEO-ში?'};p6AiSend(prompts[arg]||'');return;}
  }
  function p6Submit(e){const form=e.target;
    if(form.id==='p6ChatForm'){e.preventDefault();const msg=String(new FormData(form).get('message')||'');p6AiSend(msg);return true;}
    if(form.id==='p6SeoForm'){e.preventDefault();if(!form.reportValidity())return true;const fd=new FormData(form);state.p6.seoTitle=String(fd.get('title')||'').trim();state.p6.seoDescription=String(fd.get('description')||'').trim();p6Save();render();toast('SEO ტექსტი მხოლოდ დემოში შეინახა');return true;}
    if(form.id!=='p6Form')return false;e.preventDefault();if(!form.reportValidity())return true;
    const fd=new FormData(form),type=form.dataset.p6Type,d=state.p6;const id=state.p6Active,existing=({ticket:'tickets',supplier:'suppliers',transfer:'transfers',shipment:'shipments'})[type];
    if(existing){const x=d[existing].find(x=>x.id===id);const next={id:x?.id||({ticket:'SUP-D',supplier:'PO-D',transfer:'TR-D',shipment:'SHIP-D'}[type]+Date.now().toString().slice(-6))};
      if(type==='ticket')Object.assign(next,{subject:String(fd.get('subject')).trim(),customer:String(fd.get('customer')).trim(),priority:'medium',status:String(fd.get('status')),mins:x?.mins||1});
      if(type==='supplier')Object.assign(next,{name:String(fd.get('name')).trim(),item:String(fd.get('item')).trim(),amount:Number(fd.get('amount')),status:String(fd.get('status'))});
      if(type==='transfer')Object.assign(next,{title:String(fd.get('title')).trim(),items:Number(fd.get('items')),status:String(fd.get('status'))});
      if(type==='shipment')Object.assign(next,{carrier:String(fd.get('carrier')).trim(),customer:String(fd.get('customer')).trim(),status:String(fd.get('status')),progress:{preparing:22,in_transit:72,delivered:100}[String(fd.get('status'))]||0});
      if(x)Object.assign(x,next);else d[existing].unshift(next);
    }else if(type==='workflow')d.workflows.unshift({id:'w'+Date.now(),name:String(fd.get('name')).trim(),trigger:String(fd.get('trigger')),action:String(fd.get('action')),enabled:false,runs:0});
    else if(type==='keyword'){const word=String(fd.get('word')||'').trim();if(d.keywords.some(x=>x.word.toLowerCase()===word.toLowerCase())){toast('ეს სიტყვა უკვე არსებობს');return true;}d.keywords.unshift({word,position:20,searches:0});}
    state.p6Modal='';p6Save();render();toast('დემო მონაცემი შენახულია ✓');return true;
  }
  function p6FileChange(e){const input=e.target,file=input.files?.[0];if(!file)return;
    if(input.id==='p6File'){
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>350000){toast('მხოლოდ PNG/JPEG/WebP ფაილი, მაქსიმუმ 350 KB (ლოკალური დემო)');input.value='';return;}
      const reader=new FileReader();reader.onload=()=>{const data=String(reader.result||'');state.p6.media.unshift({id:'m'+Date.now(),name:file.name.slice(0,60),localData:data,type:'other'});p6Save();render();toast('სურათი დაემატა ლოკალურ დემო გალერეას');};reader.readAsDataURL(file);
    }
    if(input.id==='p6RestoreFile'){
      if(file.size>2000000){toast('JSON ასლი ზედმეტად დიდია');return;}
      const reader=new FileReader();reader.onload=()=>{try{const obj=JSON.parse(String(reader.result||''));if(obj.kind!=='shopeasy-phase6-demo'||obj.version!==1||!obj.data||typeof obj.data!=='object'||!['tickets','suppliers','transfers','shipments','media','workflows','keywords','alerts','backups','aiMessages'].every(k=>Array.isArray(obj.data[k]))){throw new Error('schema');}
      const clean=structuredClone(p6Defaults);for(const [key,val] of Object.entries(clean)){if(key in obj.data){if(Array.isArray(val))clean[key]=obj.data[key].slice(0,50);else if(typeof obj.data[key]===typeof val)clean[key]=obj.data[key];}}
      clean.media=clean.media.filter(m=>m&&typeof m==='object'&&typeof m.name==='string').slice(0,25);clean.aiMessages=clean.aiMessages.filter(m=>m&&typeof m.text==='string'&&['assistant','user'].includes(m.role)).slice(-30);state.p6=clean;p6Save();render();toast('ფაზა 6-ის დემო ასლი აღდგენილია ✓');}catch(err){toast('შეუსაბამო JSON — მონაცემები არ შეცვლილა');}};reader.readAsText(file);
    }
  }

  // Phase 7 — screens 61–70: editable local demonstrations, never live tax/payments/access control.
  const p7Routes = [
    ['admin-tax','გადასახადები და ინვოისები','61_tax','FINANCE'],
    ['admin-b2b','B2B ანგარიშები','62_b2b','B2B'],
    ['admin-subscriptions','გამოწერები','63_subscription','SUBSCRIPTIONS'],
    ['admin-omnichannel','ომნიჩენელ კომერცია','64_channels','CHANNELS'],
    ['admin-pos','POS და ფიზიკური მაღაზიები','65_pos','POS'],
    ['admin-team','გუნდი და სამუშაო ძალა','66_team','WORKFORCE'],
    ['admin-payouts','გამყიდველთა ანაზღაურება','67_payouts','PAYOUTS'],
    ['admin-audit','აუდიტის ჟურნალი','68_audit','AUDIT'],
    ['admin-devops','სისტემის მდგომარეობა','69_health','DEVOPS'],
    ['admin-qa','QA და ტესტირების ცენტრი','70_qa','QUALITY']
  ];
  const p7IsPage=p=>p7Routes.some(r=>r[0]===p);
  const p7Defaults={
    invoices:[
      {id:'INV-2025-01482',company:'ტექნო მარკეტი',net:2820,vat:508,status:'paid',date:'2025-11-28'},
      {id:'INV-2025-01481',company:'გლობალ ტრეიდი',net:5600,vat:1008,status:'unpaid',date:'2025-11-27'},
      {id:'INV-2025-01480',company:'ელექტრონიკა+',net:1240,vat:223,status:'paid',date:'2025-11-27'},
      {id:'INV-2025-01479',company:'კომპ სტორი',net:3980,vat:716,status:'refunded',date:'2025-11-26'},
      {id:'INV-2025-01478',company:'მაგნიტ პლასი',net:4200,vat:756,status:'paid',date:'2025-11-26'}
    ],
    b2b:[
      {id:'B2B-001',name:'Techno Distribution',tier:'Gold',orders:43,credit:18420,status:'active'},
      {id:'B2B-002',name:'Global Trade',tier:'Silver',orders:28,credit:9800,status:'active'},
      {id:'B2B-003',name:'Mega Imports',tier:'Basic',orders:7,credit:3100,status:'pending'}
    ],
    subscriptions:[
      {id:'SUB-1001',name:'Premium Plus',customer:'ნინო მელაძე',fee:29,status:'active',renew:'2026-12-15'},
      {id:'SUB-1002',name:'Business Pro',customer:'გიორგი ნადირაძე',fee:59,status:'active',renew:'2026-12-18'},
      {id:'SUB-1003',name:'Basic',customer:'მარიამ კახიძე',fee:9,status:'paused',renew:'2026-12-21'}
    ],
    channels:[
      {id:'web',name:'ShopEasy ვებსაიტი',sales:38420,orders:328,enabled:true,symbol:'⌂'},
      {id:'app',name:'მობილური აპლიკაცია',sales:22840,orders:184,enabled:true,symbol:'▣'},
      {id:'social',name:'სოციალური გაყიდვები',sales:12840,orders:106,enabled:false,symbol:'✦'},
      {id:'marketplace',name:'Marketplace',sales:17280,orders:142,enabled:true,symbol:'◈'}
    ],
    stores:[
      {id:'POS-01',name:'თბილისი • ცენტრალური',operator:'ანა',revenue:12480,open:true},
      {id:'POS-02',name:'ბათუმი • მოლის ფილიალი',operator:'ლაშა',revenue:8720,open:true},
      {id:'POS-03',name:'ქუთაისი • ფილიალი',operator:'მარიამი',revenue:4210,open:false}
    ],
    posSales:[{id:'P-S001',store:'POS-01',amount:129,method:'card',date:'2026-12-01'}],
    team:[
      {id:'T01',name:'ანა კაპანაძე',role:'მმართველი',shift:'09:00–18:00',status:'active'},
      {id:'T02',name:'გიორგი ლომიძე',role:'კონსულტანტი',shift:'10:00–19:00',status:'active'},
      {id:'T03',name:'მარიამ ქავთარაძე',role:'ოპერატორი',shift:'12:00–21:00',status:'leave'},
      {id:'T04',name:'ლაშა ჯაფარიძე',role:'საწყობის მენეჯერი',shift:'08:00–17:00',status:'active'}
    ],
    payouts:[
      {id:'POUT-1001',seller:'ტექნო პლასი',amount:4820,fee:482,status:'pending'},
      {id:'POUT-1002',seller:'ფეშენ ჰაბი',amount:3560,fee:356,status:'pending'},
      {id:'POUT-1003',seller:'სახლი და დეკორი',amount:2910,fee:291,status:'paid'}
    ],
    payoutMethod:'bank',
    audit:[
      {id:'AUD-1001',actor:'დემო ადმინისტრატორი',event:'პროდუქტის ფასის ცვლილება',severity:'info',time:'11:42',reviewed:false},
      {id:'AUD-1002',actor:'სისტემის დემო',event:'სისტემური სარეზერვო ასლის შექმნა',severity:'info',time:'10:24',reviewed:true},
      {id:'AUD-1003',actor:'დემო ოპერატორი',event:'მრავალჯერადი არასწორი პაროლი (საჩვენებელი)',severity:'warning',time:'09:15',reviewed:false},
      {id:'AUD-1004',actor:'დემო მენეჯერი',event:'ადმინისტრაციული როლის ცვლილება',severity:'critical',time:'08:30',reviewed:false}
    ],
    checks:[
      {id:'api',name:'API პასუხები',status:'ok',ms:42},
      {id:'db',name:'მონაცემთა ბაზა',status:'ok',ms:28},
      {id:'cache',name:'კეშის სერვერი',status:'warn',ms:120},
      {id:'cdn',name:'სტატიკური რესურსები',status:'ok',ms:34}
    ],
    incidents:[{id:'INC-001',title:'დემო ქეშის დაგვიანება',status:'open',severity:'warning'},{id:'INC-002',title:'საჩვენებელი CDN გაფრთხილება',status:'resolved',severity:'info'}],
    suites:[
      {id:'QA-REG',name:'Regression Suite',tests:1240,status:'passed',last:'28 ნოე, 14:20'},
      {id:'QA-CHECKOUT',name:'Checkout Functional',tests:320,status:'passed',last:'24 ნოე, 19:05'},
      {id:'QA-CROSS',name:'Cross-Browser Suite',tests:560,status:'failed',last:'24 ნოე, 11:47'},
      {id:'QA-SMOKE',name:'Smoke Test',tests:120,status:'passed',last:'23 ნოე, 21:32'}
    ],
    checklist:[{id:'functional',label:'ფუნქციური ტესტების დასრულება',done:true},{id:'regression',label:'რეგრესიული ტესტების დასრულება',done:true},{id:'ui',label:'UI/UX ვალიდაცია',done:true},{id:'devices',label:'მოწყობილობების ტესტირება',done:true},{id:'critical',label:'კრიტიკული ბაგების გამოსწორება',done:true},{id:'smoke',label:'ფინალური Smoke Test',done:false}],
    taxRate:18,
    qaNotes:[],
    lastHealthRun:''
  };
  state.p7=read('p7',p7Defaults);
  if(!state.p7 || typeof state.p7!=='object' || Array.isArray(state.p7))state.p7=structuredClone(p7Defaults);
  for(const [k,v] of Object.entries(p7Defaults))if(!(k in state.p7)||(Array.isArray(v)&&!Array.isArray(state.p7[k])))state.p7[k]=structuredClone(v);
  state.p7Filters={invoices:'all',b2b:'all',subscriptions:'all',audit:'all',payouts:'all'};
  state.p7Search='';state.p7Modal='';state.p7Active='';state.p7Month=0;
  const p7Save=()=>{try{localStorage.setItem('se_p7',JSON.stringify(state.p7));return true;}catch(_){toast('მონაცემების შენახვა ვერ მოხერხდა');return false;}};
  const p7Money=n=>`₾${Number(n||0).toLocaleString('en-GB',{minimumFractionDigits:0,maximumFractionDigits:2})}`;
  const p7Art=id=>photo('phase7-'+id+'.png','p7-hero-art');
  const p7Card=(s)=>`<section class="p7-card">${s}</section>`;
  const p7Title=(h,extra='')=>`<div class="p7-title"><h2>${safe(h)}</h2>${extra}</div>`;
  const p7Label=(key)=>({paid:'გადახდილი',unpaid:'გადასახდელი',refunded:'დაბრუნებული',pending:'მოლოდინში',active:'აქტიური',paused:'შეჩერებული',leave:'შვებულება',ok:'გამართული',warn:'გაფრთხილება',info:'ინფორმაცია',warning:'საშუალო',critical:'კრიტიკული',reviewed:'განხილული',passed:'წარმატებული',failed:'ჩავარდნილი',open:'ღია',resolved:'მოგვარებული'}[key]||key);
  const p7Badge=st=>`<span class="p7-pill p7-pill-${safe(st)}">${safe(p7Label(st))}</span>`;
  const p7Row=(ico,title,sub,side='',action='')=>`<div class="p7-row"><span class="p7-row-icon">${ico}</span><div class="p7-row-copy"><b>${safe(title)}</b><small>${safe(sub)}</small></div><div class="p7-row-side">${side}</div>${action?`<button class="p7-open" data-act="${safe(action)}" aria-label="${safe(title)} გახსნა">›</button>`:''}</div>`;
  const p7Bars=(height=[34,48,61,49,74,89])=>`<div class="p7-bars">${height.map((h,i)=>`<div><i style="height:${Math.max(3,Math.min(100,h))}%"></i><small>${['იან','თებ','მარ','აპრ','მაი','ივნ'][i]}</small></div>`).join('')}</div>`;
  const p7Tabs=(key,choices)=>`<div class="p7-tabs">${choices.map(([id,text])=>`<button data-act="p7-filter:${key}:${id}" class="${state.p7Filters[key]===id?'active':''}">${safe(text)}</button>`).join('')}</div>`;
  const p7Stat=(s)=>`<div class="p7-stats">${s.map(([label,number,trend,ico])=>`<div class="p7-stat"><div><small>${safe(label)}</small><span>${ico||'◈'}</span></div><strong>${safe(number)}</strong><em>${safe(trend||'დემო მონაცემები')}</em></div>`).join('')}</div>`;
  const p7Shortcuts=(items)=>`<div class="p7-shortcuts">${items.map(([ico,label,act])=>`<button data-act="${safe(act)}"><span>${ico}</span><small>${safe(label)}</small></button>`).join('')}</div>`;
  const p7Kpi=(text,value,percent)=>`<div class="p7-kpi"><span>${safe(text)}</span><b>${safe(value)}</b><i><em style="width:${Math.max(0,Math.min(100,Number(percent)||0))}%"></em></i></div>`;
  const p7Empty='<p class="p7-empty">ჩანაწერები არ მოიძებნა.</p>';
  const p7Match=(list,fields,filterKey)=>list.filter(v=>(state.p7Filters[filterKey]==='all'||v.status===state.p7Filters[filterKey]||v.severity===state.p7Filters[filterKey]) && fields.some(f=>String(v[f]??'').toLocaleLowerCase().includes(state.p7Search.toLocaleLowerCase())));
  const p7Nav=()=>{
    const current=p7Routes.find(x=>x[0]===state.page)||p7Routes[0];
    const tabs=[['admin-dashboard','home','პანელი'],['admin-orders','package','შეკვეთები'],['admin-sellers','grid','გამყიდველები'],[state.page,'star',current[1].split(' ')[0]],['admin-analytics','truck','ანალიტიკა'],['admin-menu','user','მენიუ']];
    return `<nav class="p5-nav p7-nav" aria-label="ფაზა 7-ის ადმინისტრაციული ნავიგაცია">${tabs.map(([dest,ic,label],i)=>`<button class="${i===3?'active':''}" data-act="route:${safe(dest)}">${icon(ic,i===3?'purple':'muted')}<small>${safe(label)}</small></button>`).join('')}</nav>`;
  };
  const p7Page=(title,code,subtitle,art,headline,description,stats,body)=>`<main class="screen p4-screen p5-screen p6-screen p7-screen p4-admin-screen has-nav">${p4Header(true)}<div class="p4-heading"><div class="p4-kicker">ადმინისტრატორი › ${safe(code)}</div><h1>${safe(title)}</h1><p>${safe(subtitle)}</p></div><section class="p7-hero"><div class="p7-hero-text"><h2>${safe(headline)}</h2><p>${safe(description)}</p></div>${p7Art(art)}</section>${p7Stat(stats)}${body}<p class="p7-demo">ShopEasy · ლოკალური დემო — ეს არ არის რეალური საბუღალტრო, საბანკო ან უსაფრთხოების სისტემა.</p></main>`;
  const p7Actions=(buttons)=>p7Shortcuts(buttons);

  function p7Tax(){const d=state.p7;const list=p7Match(d.invoices,['id','company'],'invoices');return p7Page('გადასახადები და ინვოისები','ფინანსები','დღგ, საბუღალტრო ანგარიშგება, ინვოისები და კორექტირებები.','61_tax','საგადასახადო მართვა','დღგ-ს ანგარიშგების, ინვოისების გენერაციისა და კორექტირების დემო.',[
    ['გაყიდვები','₾86,420','▲ +12.8%','▣'],['დღგ (18%)','₾15,556','▲ +12.8%','%'],['სულ გადასახდელი','₾101,976','▲ +12.8%','▤'],['გადასახდელი',p7Money(d.invoices.filter(x=>x.status==='unpaid').reduce((n,x)=>n+x.net+x.vat,0)),'საჩვენებელი','◈']
  ],p7Actions([['▣','ინვოისის შექმნა','p7-new:invoice'],['⇩','ინვოისების ექსპორტი','p7-export:invoices'],['%','დღგ-ს პარამეტრები','p7-new:taxrate'],['↺','კორექტირება','p7-action:tax-help']])+`<div class="p7-two">${p7Card('<h3>დღგ-ს და საგადასახადო ჯამები</h3>'+p7Kpi('გაყიდვები','₾86,420',78)+p7Kpi('დღგ ('+d.taxRate+'%)','₾15,556',58)+p7Kpi('სულ გადასახდელი','₾101,976',92))}${p7Card('<h3>გადასახდელი ინვოისები</h3><div class="p7-donut"><b>'+d.invoices.filter(x=>x.status==='unpaid').length+'</b></div><small>საჩვენებელი ვალდებულებები</small>')}</div>`+p7Title('ინვოისების სია',`<button data-act="p7-export:invoices">ექსპორტი ↗</button>`)+p7Tabs('invoices',[['all','ყველა'],['paid','გადახდილი'],['unpaid','გადასახდელი'],['refunded','დაბრუნებული']])+p7Card(list.map(x=>p7Row('▤',x.id,x.company+' · '+x.date,`<b>${p7Money(x.net)}</b>${p7Badge(x.status)}`,'p7-open:invoice:'+x.id)).join('')||p7Empty)+`<div class="p7-two">${p7Card('<h3>ყოველთვიური ანგარიშები</h3>'+p7Bars())}${p7Card('<h3>დაბრუნებები და კორექტირება</h3>'+p7Kpi('დაბრუნებული ინვოისები',String(d.invoices.filter(x=>x.status==='refunded').length),20)+p7Kpi('დოკუმენტაციის მზადყოფნა','90%',90))}</div>`+`<button class="p7-main-action" data-act="p7-export:invoices">დეკლარაციის დემო ანგარიშის ჩამოტვირთვა →</button>`);}

  function p7B2B(){const d=state.p7;const list=p7Match(d.b2b,['id','name','tier'],'b2b');return p7Page('B2B კორპორაციული ანგარიშები','B2B','კორპორაციული კლიენტები, შეთავაზებები და ფასების დონეები.','62_b2b','კორპორაციული მომხმარებლები','მოქნილი ფასდაკლებები, შეკვეთები და დამტკიცების პროცესის დემო.',[
    ['კომპანიები',String(d.b2b.length),'▲ +4','▣'],['აქტიური',String(d.b2b.filter(x=>x.status==='active').length),'დემო','✓'],['შეკვეთები',String(d.b2b.reduce((n,x)=>n+x.orders,0)),'▲ +8%','▥'],['საბითუმო მოცულობა','₾128.4K','საჩვენებელი','₾']
  ],p7Actions([['＋','B2B დამატება','p7-new:b2b'],['▣','დასამტკიცებელი','p7-filter:b2b:pending'],['◈','VIP დონეები','p7-action:b2b-tiers'],['⇩','ექსპორტი','p7-export:b2b']])+p7Title('კორპორაციული კლიენტები',`<small>${list.length} ჩანაწერი</small>`)+p7Tabs('b2b',[['all','ყველა'],['active','აქტიური'],['pending','მოლოდინში']])+p7Card(list.map(x=>p7Row('▦',x.name,x.id+' · '+x.tier+' · '+x.orders+' შეკვეთა',`<b>${p7Money(x.credit)}</b>${p7Badge(x.status)}`,'p7-open:b2b:'+x.id)).join('')||p7Empty)+`<div class="p7-two">${p7Card('<h3>საბითუმო გაყიდვები</h3>'+p7Bars([33,57,51,70,85,96]))}${p7Card('<h3>დამტკიცება და ლიმიტები</h3>'+p7Kpi('აქტიური კომპანიები',String(d.b2b.filter(x=>x.status==='active').length),82)+p7Kpi('განხილვის პროცესი','80%',80))}</div>`+`<button class="p7-main-action" data-act="p7-new:b2b">＋ კორპორაციული ანგარიშის შექმნა →</button>`);}

  function p7Subscriptions(){const d=state.p7;const list=p7Match(d.subscriptions,['id','name','customer'],'subscriptions');return p7Page('გამოწერები და განმეორებადი შეკვეთები','გამოწერები','გეგმები, ავტომატური განახლებები და კლიენტების მართვა.','63_subscription','სააბონენტო მოდელები','გამოწერების პაკეტები და განმეორებადი შეკვეთების დემო.',[
    ['აქტიური გამოწერები',String(d.subscriptions.filter(x=>x.status==='active').length),'▲ +12%','▣'],['განახლება',String(d.subscriptions.length),'დემო','↻'],['მოლოდინში','7','საჩვენებელი','◷'],['შემოსავალი',p7Money(d.subscriptions.filter(x=>x.status==='active').reduce((s,x)=>s+x.fee,0)),'თვეში','₾']
  ],p7Actions([['＋','ახალი პაკეტი','p7-new:subscription'],['◷','განახლებები','p7-filter:subscriptions:active'],['⇩','ექსპორტი','p7-export:subscriptions'],['▥','ანალიტიკა','p7-action:subs-report']])+p7Title('გამოწერების სია')+p7Tabs('subscriptions',[['all','ყველა'],['active','აქტიური'],['paused','შეჩერებული']])+p7Card(list.map(x=>p7Row('♛',x.name,x.customer+' · განახლება '+x.renew,`<b>${p7Money(x.fee)}/თვე</b>${p7Badge(x.status)}`,'p7-open:subscription:'+x.id)).join('')||p7Empty)+`<div class="p7-two">${p7Card('<h3>განახლების პროგნოზი</h3>'+p7Bars([30,44,55,66,79,93]))}${p7Card('<h3>შენარჩუნება</h3><div class="p7-donut"><b>92%</b></div><small>საჩვენებელი მეტრიკა</small>')}</div>`+p7Title('პოპულარული გეგმები')+p7Card(p7Row('★','Premium Plus','პრემიუმ პაკეტი',p7Badge('active'))+p7Row('◆','Business Pro','კორპორაციული პაკეტი',p7Badge('active')))+`<button class="p7-main-action" data-act="p7-new:subscription">ახალი გამოწერის შექმნა →</button>`);}

  function p7Omnichannel(){const d=state.p7;return p7Page('ომნიჩენელ კომერცია','არხები','ერთი სივრცე გაყიდვებისა და სოციალური არხებისთვის.','64_channels','ყველა არხი ერთ სივრცეში','ვებსაიტის, აპის, სოციალური ქსელებისა და Marketplace-ის დემო კავშირები.',[
    ['მთლიანი გაყიდვები','₾96,420','▲ +9.8%','▣'],['ონლაინ არხები',String(d.channels.length),'საჩვენებელი','▧'],['შეკვეთები',String(d.channels.reduce((s,x)=>s+x.orders,0)),'▲ +12.4%','▤'],['კონვერსია','4.9%','დემო','◉']
  ],p7Title('გაყიდვების არხები')+p7Card(d.channels.map(x=>`<div class="p7-switch-row"><span class="p7-row-icon">${x.symbol}</span><div><b>${safe(x.name)}</b><small>${safe(String(x.orders))} შეკვეთა · ${p7Money(x.sales)}</small></div><button role="switch" aria-checked="${x.enabled}" data-act="p7-toggle:channel:${safe(x.id)}" class="p7-switch ${x.enabled?'on':''}" aria-label="${safe(x.name)} დემო სტატუსი"><i></i></button></div>`).join(''))+`<div class="p7-two">${p7Card('<h3>არხების განაწილება</h3><div class="p7-donut"><b>4</b></div><small>საჩვენებელი არხები</small>')}${p7Card('<h3>არხების შემოსავალი</h3>'+d.channels.map(c=>p7Kpi(c.name,p7Money(c.sales),c.sales/400)).join(''))}</div>`+p7Title('გაყიდვების დინამიკა')+p7Card(p7Bars([45,52,61,74,85,96]))+p7Actions([['▣','შეკვეთები','route:admin-orders'],['▥','ანალიტიკა','route:admin-analytics'],['⇩','CSV ექსპორტი','p7-export:channels'],['⚙','პარამეტრები','p7-action:channels-help']])+`<button class="p7-main-action" data-act="p7-export:channels">არხების ანგარიშის ჩამოტვირთვა →</button>`);}

  function p7POS(){const d=state.p7;return p7Page('POS და ფიზიკური მაღაზიები','POS','სალაროები, ფილიალები, ტრანზაქციები და ოპერატორები.','65_pos','ფიზიკური და POS სისტემა','ფილიალების მონაცემები და საცალო გაყიდვების დემო რეჟიმი.',[
    ['ფილიალები',String(d.stores.length),'დემო','⌂'],['აქტიური სალარო',String(d.stores.filter(x=>x.open).length),'საჩვენებელი','▣'],['ბრუნვა','₾48,720','▲ +8.2%','₾'],['ტრანზაქციები',String(1642+d.posSales.length),'დემო','▤']
  ],p7Actions([['＋','დემო გაყიდვა','p7-new:pos'],['▣','ფილიალები','p7-action:pos-stores'],['⇩','ექსპორტი','p7-export:posSales'],['♧','გუნდი','route:admin-team']])+`<div class="p7-two">${p7Card('<h3>გაყიდვები</h3>'+p7Bars([42,48,61,57,83,98]))}${p7Card('<h3>POS ეფექტიანობა</h3><div class="p7-donut"><b>68%</b></div><small>საჩვენებელი მაჩვენებელი</small>')}</div>`+p7Title('ფილიალები და სალაროები')+p7Card(d.stores.map(s=>p7Row('⌂',s.name,s.operator+' · '+p7Money(s.revenue),p7Badge(s.open?'active':'paused'),'p7-open:store:'+s.id)).join(''))+p7Title('ბოლო დემო ტრანზაქციები')+p7Card(d.posSales.slice().reverse().slice(0,5).map(x=>p7Row('▤',x.id,x.store+' · '+x.date,`<b>${p7Money(x.amount)}</b>`)).join(''))+`<button class="p7-main-action" data-act="p7-new:pos">＋ ახალი POS ტრანზაქცია (დემო) →</button>`);}

  function p7Team(){const d=state.p7;return p7Page('გუნდი და სამუშაო ძალა','პერსონალი','თანამშრომლები, სამუშაო ცვლები და უფლებების განაწილება.','66_team','გუნდის ერთიანი მართვა','მუშაობის განრიგი და პერსონალის ადგილობრივი დემო ჩანაწერები.',[
    ['თანამშრომლები',String(d.team.length),'დემო','♧'],['აქტიური',String(d.team.filter(x=>x.status==='active').length),'საჩვენებელი','✓'],['შვებულება',String(d.team.filter(x=>x.status==='leave').length),'დემო','☼'],['დაფარვა','96.4%','საჩვენებელი','◉']
  ],p7Actions([['＋','თანამშრომლის დამატება','p7-new:team'],['◷','განრიგი','p7-action:team-shifts'],['⇩','CSV','p7-export:team'],['⚙','დემო როლები','route:admin-roles']])+p7Title('თანამშრომლების სია')+p7Card(d.team.map(t=>p7Row('♧',t.name,t.role+' · '+t.shift,p7Badge(t.status),'p7-open:team:'+t.id)).join(''))+`<div class="p7-two">${p7Card('<h3>დატვირთვის კალენდარი</h3><div class="p7-weekdays">'+['ორშ','სამ','ოთხ','ხუთ','პარ','შაბ','კვი'].map((day,i)=>`<span>${day}<b class="${i===2||i===5?'picked':''}">${i+9}</b></span>`).join('')+'</div>')}${p7Card('<h3>როლების განაწილება</h3>'+p7Kpi('კონსულტანტები','42%',42)+p7Kpi('ოპერატორები','35%',35)+p7Kpi('მენეჯმენტი','23%',23))}</div>`+`<button class="p7-main-action" data-act="p7-new:team">ახალი თანამშრომლის დამატება →</button>`);}

  function p7Payouts(){const d=state.p7;const list=p7Match(d.payouts,['id','seller'],'payouts');return p7Page('მომწოდებლების გადახდები და ანაზღაურება','ფინანსები','გამყიდველთა ბალანსები, საკომისიო და თანხების განაწილება.','67_payouts','გამყიდველთა ანგარიშსწორება','გადარიცხვები მხოლოდ ლოკალურად აღინიშნება, ბანკს არ უკავშირდება.',[
    ['მომწოდებლები','428','საჩვენებელი','♧'],['საერთო ბალანსი','₾82,640','დემო','▤'],['საკომისიო','₾8,264','10% საშუალო','%'],['გადასახდელი',p7Money(d.payouts.filter(x=>x.status==='pending').reduce((s,x)=>s+x.amount,0)),'დემო','↗']
  ],p7Title('გადახდის რიგი',`<small>${list.length} ჩანაწერი</small>`)+p7Tabs('payouts',[['all','ყველა'],['pending','მოლოდინში'],['paid','გადახდილი']])+p7Card(list.map(x=>p7Row('▣',x.seller,x.id+' · საკომისიო '+p7Money(x.fee),`<b>${p7Money(x.amount)}</b>${p7Badge(x.status)}`,'p7-open:payout:'+x.id)).join('')||p7Empty)+`<div class="p7-two">${p7Card('<h3>თვიური ანაზღაურება</h3>'+p7Bars([38,51,60,55,74,92]))}${p7Card('<h3>დადასტურების დონე</h3><div class="p7-donut"><b>82%</b></div><small>მხოლოდ დემო</small>')}</div>`+p7Title('გადახდის მეთოდი')+p7Card(`<div class="p7-methods">${[['bank','საბანკო გადარიცხვა'],['card','ბარათი'],['wallet','ელექტრონული საფულე']].map(([key,text])=>`<button data-act="p7-method:${key}" class="${d.payoutMethod===key?'picked':''}">◉<b>${text}</b><span>${d.payoutMethod===key?'✓':'○'}</span></button>`).join('')}</div>`)+`<button class="p7-main-action" data-act="p7-action:payout-demo">გადახდების დემო დამუშავება →</button>`);}

  function p7Audit(){const d=state.p7;const list=p7Match(d.audit,['actor','event','id'],'audit');return p7Page('აუდიტი, ლოგები და ქმედებების ისტორია','აუდიტი','ადმინისტრაციული მოქმედებების საჩვენებელი ისტორია.','68_audit','ქმედებების სრული ჟურნალი','სისტემური ცვლილებებისა და წვდომის მოვლენების დემო ჩანაწერები.',[
    ['სულ მოვლენები',String(d.audit.length),'საჩვენებელი','▤'],['განხილული',String(d.audit.filter(x=>x.reviewed).length),'დემო','✓'],['რისკები',String(d.audit.filter(x=>x.severity==='critical').length),'დემო','!'],['მონიტორინგი','დემო','აქტიური','◉']
  ],p7Actions([['⌕','ძიება','p7-action:audit-search'],['⇩','CSV ექსპორტი','p7-export:audit'],['▣','უსაფრთხოება','route:admin-security'],['✓','ყველას განხილვა','p7-action:audit-all']])+p7Title('აუდიტის მოვლენები')+`<label class="p7-search">⌕ <input id="p7Search" placeholder="მოძებნე ქმედება ან ავტორი" aria-label="აუდიტის ძებნა" value="${safe(state.p7Search)}"></label>`+p7Tabs('audit',[['all','ყველა'],['critical','კრიტიკული'],['warning','გაფრთხილება'],['info','ინფორმაცია']])+p7Card(list.map(x=>p7Row('◷',x.event,x.actor+' · '+x.time,`${p7Badge(x.severity)}${x.reviewed?'<small>✓</small>':''}`,'p7-open:audit:'+x.id)).join('')||p7Empty)+`<div class="p7-two">${p7Card('<h3>მოვლენების სტატისტიკა</h3>'+p7Bars([23,48,31,66,55,76]))}${p7Card('<h3>აუდიტის სტატუსი</h3><div class="p7-donut"><b>94%</b></div><small>საჩვენებელი დაფარვა</small>')}</div>`+`<button class="p7-main-action" data-act="p7-export:audit">აუდიტის დემო ჟურნალის ჩამოტვირთვა →</button>`);}

  function p7Devops(){const d=state.p7;return p7Page('სისტემის მდგომარეობა / DevOps','სისტემა','მონიტორინგი, ინფრასტრუქტურა და შეცდომების დამუშავება.','69_health','სისტემის ჯანმრთელობა','სერვერული რეალური ტელემეტრია არ გამოიყენება, მონაცემები საჩვენებელია.',[
    ['ხელმისაწვდომობა','99.98%','დემო','✓'],['პასუხი','242 ms','საჩვენებელი','◷'],['ინციდენტი',String(d.incidents.filter(x=>x.status==='open').length),'დემო','!'],['განთავსება','14','საჩვენებელი','⇧']
  ],p7Title('სერვისების მდგომარეობა')+p7Card(d.checks.map(x=>p7Row('✦',x.name,x.ms+' ms · სტატიკური დემო',p7Badge(x.status))).join(''))+`<div class="p7-two">${p7Card('<h3>CPU დატვირთვა</h3>'+p7Kpi('CPU','42%',42)+p7Kpi('RAM','68%',68))}${p7Card('<h3>მონიტორინგის ქულა</h3><div class="p7-donut"><b>98%</b></div><small>საჩვენებელი მეტრიკა</small>')}</div>`+p7Title('ბოლო ინციდენტები')+p7Card(d.incidents.map(x=>p7Row('⚑',x.title,x.id,p7Badge(x.status),'p7-open:incident:'+x.id)).join(''))+p7Title('დროითი გრაფიკი')+p7Card(p7Bars([59,68,43,82,74,87]))+`<button class="p7-main-action" data-act="p7-action:health-run">საჩვენებელი ჯანმრთელობის შემოწმება →</button>${d.lastHealthRun?`<p class="p7-muted">ბოლო სიმულაცია: ${safe(d.lastHealthRun)}</p>`:''}`);}

  function p7QA(){const d=state.p7;return p7Page('QA და ტესტირების ცენტრი','ხარისხი','ხარისხის კონტროლი, ტესტები, ბაგები და რელიზის მზადყოფნა.','70_qa','QA & ტესტირების მოდული','ტესტების გაშვების, შედეგების ანალიზისა და რელიზის კონტროლის სიმულაცია.',[
    ['ტესტ-გაშვებები',String(d.suites.length),'დემო','▷'],['წარმატებული',String(d.suites.filter(x=>x.status==='passed').length),'საჩვენებელი','✓'],['წარუმატებელი',String(d.suites.filter(x=>x.status==='failed').length),'დემო','×'],['ბაგები (აქტიური)','36','საჩვენებელი','⚑']
  ],`<div class="p7-two">${p7Card('<h3>რელიზის მზადყოფნა</h3><div class="p7-donut"><b>92%</b></div><small>საჩვენებელი v2.8.0</small>')}${p7Card('<h3>დაფარვა (Coverage)</h3>'+p7Kpi('ბრაუზერები','96%',96)+p7Kpi('მობილურები','93%',93))}</div>`+p7Title('QA ჩეკლისტი','ლოკალური მონიშვნები')+p7Card(d.checklist.map(x=>`<button class="p7-checkitem" data-act="p7-check:${safe(x.id)}" aria-pressed="${x.done}"><span class="${x.done?'checked':''}">${x.done?'✓':''}</span><b>${safe(x.label)}</b></button>`).join(''))+p7Title('ბოლო ტესტ-გაშვებები')+p7Card(d.suites.map(x=>p7Row('⚗',x.name,x.last+' · '+x.tests+' ტესტი',p7Badge(x.status),'p7-open:suite:'+x.id)).join(''))+`<div class="p7-two">${p7Card('<h3>შეცდომების კლასიფიკაცია</h3>'+p7Kpi('კრიტიკული','4',21)+p7Kpi('საშუალო','9',45)+p7Kpi('დაბალი','15',75))}${p7Card('<h3>რელიზის ისტორია</h3>'+p7Bars([34,48,52,71,81,91]))}</div>`+`<button class="p7-main-action" data-act="p7-action:qa-run">▷ ახალი დემო ტესტ-გაშვება →</button>`);}

  function p7Modal(){const modal=state.p7Modal;if(!modal)return '';const id=state.p7Active,d=state.p7;let body='',title='დემო ჩანაწერის მართვა',form=false,kind=modal;
    if(modal==='invoice'){const x=d.invoices.find(x=>x.id===id);title=x?'ინვოისის რედაქტირება':'ინვოისის შექმნა';form=true;body=`<label>კომპანიის სახელი<input name="company" required maxlength="80" value="${safe(x?.company||'')}"></label><label>თანხა დღგ-ის გარეშე (₾)<input type="number" name="net" min="1" max="1000000" step="0.01" required value="${x?.net||''}"></label><label>სტატუსი<select name="status">${['unpaid','paid','refunded'].map(v=>`<option value="${v}" ${x?.status===v?'selected':''}>${p7Label(v)}</option>`).join('')}</select></label>`;}
    else if(modal==='taxrate'){title='დღგ-ს სავარაუდო განაკვეთი';form=true;body=`<label>დემო დღგ (%)<input type="number" name="rate" min="0" max="100" step="1" required value="${d.taxRate}"></label><p class="p7-muted">ეს არ განსაზღვრავს კანონით მოქმედ განაკვეთს; გამოიყენება მხოლოდ ახალი დემო ინვოისების გამოსათვლელად.</p>`;}
    else if(modal==='b2b'){const x=d.b2b.find(x=>x.id===id);title=x?'B2B ანგარიშის მართვა':'ახალი B2B ანგარიში';form=true;body=`<label>ორგანიზაცია<input name="name" maxlength="90" required value="${safe(x?.name||'')}"></label><label>დონე<select name="tier">${['Basic','Silver','Gold'].map(t=>`<option ${x?.tier===t?'selected':''}>${t}</option>`).join('')}</select></label><label>დემო ბალანსი (₾)<input type="number" min="0" max="1000000" step="1" name="credit" required value="${x?.credit??0}"></label><label>სტატუსი<select name="status">${['pending','active'].map(v=>`<option value="${v}" ${x?.status===v?'selected':''}>${p7Label(v)}</option>`).join('')}</select></label>`;}
    else if(modal==='subscription'){const x=d.subscriptions.find(x=>x.id===id);title=x?'გამოწერის რედაქტირება':'ახალი გამოწერა';form=true;body=`<label>გეგმის სახელი<input name="name" required maxlength="80" value="${safe(x?.name||'')}"></label><label>მომხმარებელი<input name="customer" required maxlength="80" value="${safe(x?.customer||'')}"></label><label>საჩვენებელი ყოველთვიური ფასი (₾)<input name="fee" required min="0" max="10000" step="0.01" type="number" value="${x?.fee??29}"></label><label>სტატუსი<select name="status">${['active','paused'].map(v=>`<option value="${v}" ${x?.status===v?'selected':''}>${p7Label(v)}</option>`).join('')}</select></label>`;}
    else if(modal==='pos'){title='ახალი დემო POS გაყიდვა';form=true;body=`<label>ფილიალი<select name="store">${d.stores.map(s=>`<option value="${safe(s.id)}">${safe(s.name)}</option>`).join('')}</select></label><label>თანხა (₾)<input type="number" name="amount" min="0.01" step="0.01" max="1000000" required placeholder="129.00"></label><label>მეთოდი<select name="method"><option value="card">სატესტო ბარათი</option><option value="cash">სატესტო ნაღდი</option></select></label>`;}
    else if(modal==='store'){const x=d.stores.find(x=>x.id===id);title='ფილიალი: '+safe(x?.name||'');body=`<p>ოპერატორი: ${safe(x?.operator||'—')}</p><p>საჩვენებელი ბრუნვა: ${p7Money(x?.revenue||0)}</p><button class="p7-main-action" data-act="p7-toggle:store:${safe(id)}">${x?.open?'დემო ფილიალის დახურვა':'დემო ფილიალის გახსნა'}</button>`;}
    else if(modal==='team'){const x=d.team.find(x=>x.id===id);title=x?'თანამშრომლის ჩანაწერის რედაქტირება':'თანამშრომლის დამატება';form=true;body=`<label>სახელი და გვარი<input name="name" required maxlength="80" value="${safe(x?.name||'')}"></label><label>დემო როლი<input name="role" required maxlength="60" value="${safe(x?.role||'კონსულტანტი')}"></label><label>ცვლა<input name="shift" required maxlength="25" value="${safe(x?.shift||'09:00–18:00')}"></label><label>სტატუსი<select name="status">${['active','leave'].map(v=>`<option value="${v}" ${x?.status===v?'selected':''}>${p7Label(v)}</option>`).join('')}</select></label>`;}
    else if(modal==='payout'){const x=d.payouts.find(x=>x.id===id);title='დემო ანაზღაურება';body=`<p><b>${safe(x?.seller||'')}</b></p><p>${p7Money(x?.amount||0)} · საკომისიო ${p7Money(x?.fee||0)}</p><p>სტატუსი: ${p7Badge(x?.status||'pending')}</p>${x?.status==='pending'?`<button class="p7-main-action" data-act="p7-action:payout-mark:${safe(id)}">დემოში გადახდილად მონიშვნა</button>`:''}<p class="p7-muted">ფული რეალურად არ გადაირიცხება.</p>`;}
    else if(modal==='audit'){const x=d.audit.find(x=>x.id===id);title='აუდიტის ჩანაწერი';body=`<p><b>${safe(x?.event||'')}</b></p><p>${safe(x?.actor||'')} · ${safe(x?.time||'')}</p><p>${p7Badge(x?.severity||'info')}</p>${!x?.reviewed?`<button class="p7-main-action" data-act="p7-action:audit-review:${safe(id)}">განხილულად მონიშვნა</button>`:''}`;}
    else if(modal==='incident'){const x=d.incidents.find(x=>x.id===id);title='დემო ინციდენტი';body=`<p><b>${safe(x?.title||'')}</b></p><p>სტატუსი: ${p7Badge(x?.status||'open')}</p>${x?.status==='open'?`<button class="p7-main-action" data-act="p7-action:incident-resolve:${safe(id)}">მოგვარებულად მონიშვნა (დემო)</button>`:''}`;}
    else if(modal==='suite'){const x=d.suites.find(x=>x.id===id);title='ტესტების ნაკრები';body=`<p><b>${safe(x?.name||'')}</b></p><p>${Number(x?.tests||0)} საჩვენებელი ტესტი · ${p7Badge(x?.status||'passed')}</p><button class="p7-main-action" data-act="p7-action:qa-suite:${safe(id)}">ამ ნაკრების სიმულაცია →</button>`;}
    else {title='დემო ფუნქცია';body='<p>ეს მხოლოდ ვიზუალური დემო რეჟიმია — რეალური სერვერული კავშირი არ არის.</p>';}
    return `<div class="modal-backdrop" data-act="p7-close"><div class="modal-sheet p7-modal" data-stop="true"><h2>${title}</h2><small>ShopEasy · ადგილობრივი დემო</small>${form?`<form id="p7Form" data-kind="${safe(kind)}" class="p6-form">${body}<button class="p7-main-action" type="submit">შენახვა (დემო)</button></form>`:body}<button class="p7-close" data-act="p7-close">დახურვა</button></div></div>`;
  }
  function p7CSV(name,records){const rows=Array.isArray(records)?records:[];if(!rows.length){toast('გასატანი ჩანაწერები არ არის');return;}const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const csv='\ufeff'+keys.map(q).join(',')+'\r\n'+rows.map(r=>keys.map(k=>q(typeof r[k]==='object'?JSON.stringify(r[k]):r[k])).join(',')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='shopeasy-demo-'+name+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);}
  function p7Handle(action,arg,arg2){const d=state.p7;
    if(action==='p7-filter'){state.p7Filters[arg]=arg2;render();return;}
    if(action==='p7-new'){state.p7Modal=arg;state.p7Active='';render();return;}
    if(action==='p7-open'){state.p7Modal=arg;state.p7Active=arg2;render();return;}
    if(action==='p7-close'){state.p7Modal='';render();return;}
    if(action==='p7-check'){const x=d.checklist.find(x=>x.id===arg);if(x)x.done=!x.done;p7Save();render();return;}
    if(action==='p7-toggle'){if(arg==='channel'){const c=d.channels.find(x=>x.id===arg2);if(c)c.enabled=!c.enabled;}if(arg==='store'){const c=d.stores.find(x=>x.id===arg2);if(c)c.open=!c.open;state.p7Modal='';}p7Save();render();toast('მხოლოდ დემო სტატუსი შეიცვალა');return;}
    if(action==='p7-method'){d.payoutMethod=arg;p7Save();render();return;}
    if(action==='p7-export'){const data=d[arg];if(Array.isArray(data))p7CSV(arg,data);else toast('ექსპორტისთვის მონაცემები არ მოიძებნა');return;}
    if(action==='p7-action'){
      if(arg==='payout-mark'){const x=d.payouts.find(x=>x.id===arg2);if(x)x.status='paid';state.p7Modal='';p7Save();render();toast('მხოლოდ დემოში მონიშნულია გადახდილად — თანხა არ გადარიცხულა');return;}
      if(arg==='audit-review'){const x=d.audit.find(x=>x.id===arg2);if(x)x.reviewed=true;state.p7Modal='';p7Save();render();toast('აუდიტის დემო ჩანაწერი განხილულია');return;}
      if(arg==='incident-resolve'){const x=d.incidents.find(x=>x.id===arg2);if(x)x.status='resolved';state.p7Modal='';p7Save();render();toast('დემო ინციდენტის სტატუსი განახლებულია');return;}
      if(arg==='audit-all'){d.audit.forEach(x=>x.reviewed=true);p7Save();render();toast('დემო ჩანაწერები მონიშნულია განხილულად');return;}
      if(arg==='health-run'){d.lastHealthRun=new Date().toLocaleString('ka-GE');p7Save();render();toast('მხოლოდ ლოკალური ვიზუალური შემოწმება შესრულდა');return;}
      if(arg==='qa-run'){const id='QA-D'+Date.now().toString().slice(-6);d.suites.unshift({id,name:'ახალი დემო ტესტირება',tests:8,status:'passed',last:new Date().toLocaleString('ka-GE')});p7Save();render();toast('QA ტესტირება სიმულირებულია; რეალური აპის ტესტი არ გაშვებულა');return;}
      if(arg==='qa-suite'){const x=d.suites.find(x=>x.id===arg2);if(x){x.status='passed';x.last=new Date().toLocaleString('ka-GE');}state.p7Modal='';p7Save();render();toast('QA ნაკრების შედეგი მხოლოდ სიმულირებულია');return;}
      if(arg==='payout-demo'){toast('დემო რეჟიმი: გადარიცხვისთვის აირჩიე რიგში მყოფი ჩანაწერი. ბანკთან კავშირი არ არის.');return;}
      if(arg==='tax-help'){toast('კორექტირების დემო: ინვოისს გახსნი და სტატუსს შეცვლი');return;}
      if(arg==='audit-search'){document.querySelector('#p7Search')?.focus();return;}
      toast('ეს მხოლოდ ლოკალური დემო ფუნქციაა');return;
    }
  }
  function p7Submit(e){const form=e.target;if(form.id!=='p7Form')return false;e.preventDefault();if(!form.reportValidity())return true;const fd=new FormData(form),d=state.p7,k=form.dataset.kind,id=state.p7Active;
    const str=(name,max=100)=>String(fd.get(name)||'').trim().slice(0,max);
    const number=(name)=>Number(fd.get(name));
    if(k==='invoice'){const company=str('company',80),net=number('net'),status=str('status',20);if(!company||!Number.isFinite(net)||net<=0||net>1e6)return true;const x=d.invoices.find(x=>x.id===id),obj={company,net,vat:Math.round(net*d.taxRate)/100,status};if(x)Object.assign(x,obj);else d.invoices.unshift({id:'INV-DEMO-'+Date.now().toString().slice(-7),...obj,date:new Date().toISOString().slice(0,10)});}
    else if(k==='taxrate'){const r=number('rate');if(!Number.isInteger(r)||r<0||r>100)return true;d.taxRate=r;}
    else if(k==='b2b'){const name=str('name',90),credit=number('credit'),tier=str('tier',20),status=str('status',20);if(!name||!Number.isFinite(credit)||credit<0||credit>1e6)return true;const x=d.b2b.find(x=>x.id===id);if(x)Object.assign(x,{name,credit,tier,status});else d.b2b.unshift({id:'B2B-'+Date.now().toString().slice(-6),name,tier,credit,status,orders:0});}
    else if(k==='subscription'){const name=str('name',80),customer=str('customer',80),fee=number('fee'),status=str('status',20);if(!name||!customer||!Number.isFinite(fee)||fee<0||fee>10000)return true;const x=d.subscriptions.find(x=>x.id===id);if(x)Object.assign(x,{name,customer,fee,status});else d.subscriptions.unshift({id:'SUB-'+Date.now().toString().slice(-6),name,customer,fee,status,renew:'დემო'});}
    else if(k==='pos'){const store=str('store',20),amount=number('amount'),method=str('method',20);if(!d.stores.some(x=>x.id===store)||!Number.isFinite(amount)||amount<=0||amount>1e6)return true;d.posSales.push({id:'P-'+Date.now().toString().slice(-7),store,amount,method,date:new Date().toISOString().slice(0,10)});}
    else if(k==='team'){const name=str('name',80),role=str('role',60),shift=str('shift',25),status=str('status',20);if(!name||!role||!shift)return true;const x=d.team.find(x=>x.id===id);if(x)Object.assign(x,{name,role,shift,status});else d.team.push({id:'T-'+Date.now().toString().slice(-6),name,role,shift,status});}
    else return true;
    state.p7Modal='';p7Save();render();toast('დემო ჩანაწერი შენახულია მხოლოდ ამ ბრაუზერში ✓');return true;
  }

  // Phase 8 — 71–80. Local-only dashboard interactions based on the supplied 880×1912 design references.
  const p8Routes=[
    ['admin-localization','ენები და ვალუტები','71','INTERNATIONAL'],
    ['admin-moderation','შეფასებების მოდერაცია','72','TRUST'],
    ['admin-pricing','ფასების მართვა','73','PRICING'],
    ['admin-abandoned','მიტოვებული კალათები','74','RECOVERY'],
    ['admin-loyalty','ლოიალობის პროგრამა','75','LOYALTY'],
    ['admin-import-export','იმპორტი და ექსპორტი','76','DATA'],
    ['admin-privacy','მონაცემთა დაცვის მოთხოვნები','77','PRIVACY'],
    ['admin-integrations','ინტეგრაციები და API','78','CONNECTORS'],
    ['seller-dashboard','გამყიდველის მთავარი','79','OVERVIEW'],
    ['seller-products','ჩემი პროდუქტები','80','PRODUCTS']
  ];
  const p8IsPage=p=>p8Routes.some(r=>r[0]===p);
  const p8Defaults={
    languages:[
      {id:'ka',name:'ქართული',flag:'🇬🇪',note:'მთავარი ენა',status:'primary',coverage:100},
      {id:'de',name:'გერმანული',flag:'🇩🇪',note:'კონტენტი: 96%',status:'active',coverage:96},
      {id:'en',name:'ინგლისური',flag:'🇬🇧',note:'კონტენტი: 100%',status:'active',coverage:100},
      {id:'fr',name:'ფრანგული',flag:'🇫🇷',note:'კონტენტი: 72%',status:'draft',coverage:72}
    ],
    currencies:[{code:'GEL',region:'საქართველო',rate:1,active:true},{code:'EUR',region:'ევროპა',rate:0.34,active:true},{code:'GBP',region:'ბრიტანეთი',rate:0.29,active:true},{code:'USD',region:'აშშ',rate:0.37,active:false}],
    reviewItems:[
      {id:'RW-1001',name:'ნინო ბერიძე',product:'Bluetooth ყურსასმენები Pro',rating:5,text:'ძალიან კარგი ხარისხი და სწრაფი მიწოდება.',status:'pending'},
      {id:'RW-1002',name:'გიორგი აბაშიძე',product:'სმარტ საათი X',rating:4,text:'კმაყოფილი ვარ, შეფუთვა კარგი იყო.',status:'pending'},
      {id:'RW-1003',name:'მარიამ ლომიძე',product:'სპორტული ფეხსაცმელი Runner',rating:5,text:'მოსახერხებელია ყოველდღიური გამოყენებისთვის.',status:'approved'},
      {id:'RW-1004',name:'ლაშა კიკნაძე',product:'ყურსასმენი Nova X',rating:2,text:'ზომა სხვანაირი მეგონა.',status:'rejected'}
    ],
    prices:[
      {id:'PR-1001',name:'Bluetooth ყურსასმენები Pro',sku:'SKU-HDP-001',price:279,cost:135,stock:18,category:'ელექტრონიკა'},
      {id:'PR-1002',name:'სმარტ საათი Nova X',sku:'SKU-WAT-002',price:299,cost:130,stock:35,category:'ელექტრონიკა'},
      {id:'PR-1003',name:'ნათურა Luna',sku:'SKU-LMP-003',price:199,cost:115,stock:5,category:'სახლი'}
    ],
    carts:[
      {id:'CA-1001',customer:'ელენე მჭედლიძე',total:438,items:3,age:'2 საათის წინ',status:'abandoned'},
      {id:'CA-1002',customer:'გიორგი ნ.',total:129,items:2,age:'1 დღის წინ',status:'contacted'},
      {id:'CA-1003',customer:'ნინო ბ.',total:275,items:4,age:'3 საათის წინ',status:'abandoned'}
    ],
    tiers:[{id:'bronze',name:'Bronze',min:0,members:2940,color:'bronze'},{id:'silver',name:'Silver',min:500,members:1240,color:'silver'},{id:'gold',name:'Gold',min:1500,members:520,color:'gold'},{id:'platinum',name:'Platinum',min:4000,members:120,color:'platinum'}],
    loyaltyMultiplier:1, loyaltyActive:true,
    imports:[], importPreview:[], importName:'', importType:'products',
    privacy:[
      {id:'REQ-1052',name:'მარიამ კ.',kind:'მონაცემების წაშლა',status:'pending'},
      {id:'REQ-1051',name:'გიორგი ა.',kind:'მონაცემების ექსპორტი',status:'processing'},
      {id:'REQ-1050',name:'ნინო ლ.',kind:'მონაცემების კორექტირება',status:'resolved'}
    ],
    integrations:[
      {id:'stripe',name:'Stripe Payments',details:'Webhook / გადახდები',connected:false},
      {id:'dhl',name:'DHL Shipping',details:'მიწოდების API',connected:false},
      {id:'ga4',name:'GA4 Analytics',details:'ანალიტიკის მონიტორინგი',connected:false},
      {id:'email',name:'Email / Push',details:'მომხმარებლის შეტყობინებები',connected:false}
    ],
    sellerProducts:[
      {id:'SP-001',name:'Bluetooth ყურსასმენები Pro',sku:'SKU-HDP-001',price:279,stock:18,status:'active',image:'headphones-purple.png'},
      {id:'SP-002',name:'სპორტული საათი Fit',sku:'SKU-WAT-002',price:199,stock:24,status:'active',image:'watch-yellow.png'},
      {id:'SP-003',name:'მობილური ნათურა',sku:'SKU-LMP-003',price:149,stock:0,status:'draft',image:'phone-purple.png'},
      {id:'SP-004',name:'Bluetooth ყურსასმენი',sku:'SKU-HDP-004',price:159,stock:9,status:'active',image:'headphones-black.png'}
    ]
  };
  state.p8=read('p8',p8Defaults);
  if(!state.p8||typeof state.p8!=='object'||Array.isArray(state.p8))state.p8=structuredClone(p8Defaults);
  for(const [k,v] of Object.entries(p8Defaults))if(!(k in state.p8)||(Array.isArray(v)&&!Array.isArray(state.p8[k])))state.p8[k]=structuredClone(v);
  state.p8Filters={moderation:'all',carts:'all',privacy:'all',prices:'all',seller:'all'};
  state.p8Query='';state.p8Dialog='';state.p8Edit='';state.p8Kind='';state.p8FileError='';
  const p8Save=()=>{try{const {sellerProducts,...settings}=state.p8;localStorage.setItem('se_p8',JSON.stringify(settings));if(window.ShopEasyCatalog?.syncProducts)window.ShopEasyCatalog.syncProducts();return true;}catch(_){toast('მონაცემების შენახვის შეცდომა');return false;}};
  const p8Money=n=>`₾${Number(n||0).toLocaleString('en-GB',{maximumFractionDigits:2})}`;
  const p8List=(arr,filter='all',key='status')=>arr.filter(x=>(filter==='all'||x[key]===filter)&&(!state.p8Query||JSON.stringify(x).toLocaleLowerCase().includes(state.p8Query.toLocaleLowerCase())));
  const p8Badge=(status)=>{const label={primary:'ძირითადი',active:'აქტიური',draft:'რედაქტირება',approved:'დამტკიცებული',pending:'მოლოდინში',rejected:'უარყოფილი',contacted:'შეტყობინება',abandoned:'დატოვებული',processing:'დამუშავებაში',resolved:'დასრულებული'}[status]||status;return `<span class="p8-badge p8-${safe(status)}">${safe(label)}</span>`;};
  const p8Title=(heading,right='')=>`<div class="p8-section-title"><h2>${safe(heading)}</h2>${right}</div>`;
  const p8Card=content=>`<section class="p8-card">${content}</section>`;
  const p8Search=(placeholder='ძიება')=>`<label class="p8-search">⌕ <input id="p8Search" autocomplete="off" type="search" value="${safe(state.p8Query)}" placeholder="${safe(placeholder)}" aria-label="${safe(placeholder)}"></label>`;
  const p8Tabs=(key,choices)=>`<div class="p8-tabs">${choices.map(([id,text])=>`<button type="button" class="${state.p8Filters[key]===id?'active':''}" data-act="p8-filter:${key}:${id}">${safe(text)}</button>`).join('')}</div>`;
  const p8Button=(title,act,kind='primary')=>`<button type="button" class="p8-button ${kind==='primary'?'':'p8-button-'+kind}" data-act="${safe(act)}">${safe(title)}</button>`;
  const p8Row=(symbol,title,subtitle,side='',action='')=>`<div class="p8-row"><span class="p8-row-icon">${symbol}</span><div class="p8-row-main"><b>${safe(title)}</b><small>${safe(subtitle)}</small></div><div class="p8-row-side">${side}</div>${action?`<button class="p8-chevron" aria-label="${safe(title)} გახსნა" data-act="${safe(action)}">›</button>`:''}</div>`;
  function p8Nav(){const seller=state.page.startsWith('seller-');const navItems=seller?
    [['seller-dashboard','home','მთავარი'],['seller-products','grid','პროდუქტები'],['seller-orders','package','შეკვეთები'],['seller-finances','star','ფინანსები'],['seller-store','user','მენიუ']]:
    [['admin-dashboard','home','პანელი'],['admin-orders','package','შეკვეთები'],['admin-products','grid','პროდუქტები'],['admin-inventory','truck','მარაგი'],['admin-menu','user','მენიუ']];
    return `<nav class="p8-nav" aria-label="${seller?'გამყიდველის':'ადმინისტრატორის'} მენიუ">${navItems.map(([route,ic,label])=>`<button class="${state.page===route?'active':''}" data-act="route:${route}">${icon(ic,state.page===route?'purple':'muted')}<span>${safe(label)}</span></button>`).join('')}</nav>`;
  }
  function p8Page(title,eyebrow,description,heroTitle,heroDescription,number,stats,content,seller=false){
    const head=p4Header(true).replace('<em>ADMIN</em>',`<em class="${seller?'p8-seller-tag':''}">${seller?'SELLER':'ADMIN'}</em>`);
    return `<main class="screen p4-screen p5-screen p7-screen p8-screen p4-admin-screen has-nav">${head}<div class="p4-heading"><div class="p4-kicker">${seller?'SELLER':'ADMIN'} / ${safe(eyebrow)}</div><h1>${safe(title)}</h1><p>${safe(description)}</p></div><section class="p8-hero"><div class="p8-hero-copy"><h2>${safe(heroTitle)}</h2><p>${safe(heroDescription)}</p></div>${photo('phase8-'+number+'.png','p8-hero-art')}</section><div class="p8-stat-grid">${stats.map(([name,value,trend])=>`<div class="p8-stat"><small>${safe(name)}</small><b>${safe(value)}</b><em>${safe(trend)}</em></div>`).join('')}</div>${content}<p class="p8-disclaimer">ShopEasy • ფაზა 8 • მხოლოდ ლოკალური დემო — არ არის დაკავშირებული რეალურ ანგარიშებთან ან სერვერებთან.</p></main>`;
  }
  function p8Localization(){const d=state.p8;return p8Page('ენები და ვალუტები','INTERNATIONAL','საერთაშორისო გაყიდვების ლოკალიზაციის მართვა','გაყიდვები საზღვრების გარეშე','ენები, ქვეყნები და ფასები ერთიანი კონტროლით.','71',[["აქტიური ქვეყნები","12","↗ +3"],["ენები",String(d.languages.length),"+1 ახალი"],["ვალუტები",String(d.currencies.length),"განახლებულია"]],
    p8Title('მაღაზიის ენები',`<button data-act="p8-new:language">ენის დამატება ›</button>`)+p8Card(d.languages.map(x=>p8Row(`<span class="p8-flag">${x.flag}</span>`,x.name,x.note,p8Badge(x.status),`p8-edit:language:${x.id}`)).join(''))+
    p8Title('ვალუტისა და ფასების წესები',`<button data-act="p8-new:currency">ვალუტის დამატება ›</button>`)+p8Card(`<div class="p8-currency-head"><span>რეგიონი</span><span>ვალუტა</span><span>კურსი (დემო)</span></div>`+d.currencies.map(c=>`<button class="p8-currency-row" data-act="p8-edit:currency:${safe(c.code)}"><span>${safe(c.region)}</span><b>${safe(c.code)}</b><span>${Number(c.rate).toFixed(2)} ${c.active?'✓':'○'}</span></button>`).join(''))+p8Button('ლოკალური პარამეტრების შენახვა','p8-save'),false);}
  function p8Moderation(){const d=state.p8,r=p8List(d.reviewItems,state.p8Filters.moderation);return p8Page('შეფასებების მოდერაცია','TRUST','მომხმარებლის შეფასებების ხარისხისა და სანდოობის კონტროლი','რეალური შეფასებები — მეტი ნდობა','გადახედე, დაამტკიცე ან უარყავი დემო შეფასებები.','72',[["სულ შეფასებები",String(d.reviewItems.length+8408),"↗ +12%"],["მოლოდინში",String(d.reviewItems.filter(x=>x.status==='pending').length+30),"საჩვენებელი"],["საშ. რეიტინგი","4.8","★★★★★"]],
    p8Tabs('moderation',[['all','ყველა'],['pending','მოლოდინში'],['approved','დამტკიცებული'],['rejected','უარყოფილი']])+p8Title('გამოსაქვეყნებელი შეფასებები',`<small>${r.length} ჩანაწერი</small>`)+p8Card((r.length?r.map(x=>`<div class="p8-review"><div class="p8-row-main"><b>${safe(x.name)}</b><small>${safe(x.product)} • ${'★'.repeat(x.rating)}${'☆'.repeat(5-x.rating)}</small><p>${safe(x.text)}</p>${p8Badge(x.status)}</div><div class="p8-review-actions"><button data-act="p8-status:review:${x.id}" data-p8-status="approved" aria-label="დამტკიცება">✓</button><button data-act="p8-status:review:${x.id}" data-p8-status="rejected" aria-label="უარყოფა">✕</button><button data-act="p8-edit:review:${x.id}" aria-label="დეტალები">•••</button></div></div>`).join(''):p7Empty))+
    p8Button('შეფასებების CSV ექსპორტი','p8-export:reviews'),false);}
  function p8Pricing(){const d=state.p8,arr=d.prices.filter(p=>state.p8Filters.prices==='all'||(state.p8Filters.prices==='low'&&p.stock<10)||(state.p8Filters.prices==='high'&&p.price>=200));return p8Page('ფასების მართვა','PRICING','ფასების ცვლილება, მარჟა და მოგების კონტროლი','მართე ფასები ზუსტად','ერთიანი კონტროლი SKU-ებსა და ფასებზე.','73',[["პროდუქტები",String(d.prices.length+3237),"↗ +4%"],["საშ. მარჟა","31.4%","საჩვენებელი"],["აქციები","18","აქტიური"]],
    p8Tabs('prices',[['all','ყველა'],['high','მაღალი ფასი'],['low','დაბალი მარაგი']])+p8Title('აქტუალური ფასები',`<button data-act="p8-new:price">ფასის დამატება ›</button>`)+p8Card(arr.map(x=>p8Row('▣',x.name,x.sku+' • მარაგი '+x.stock,`<b>${p8Money(x.price)}</b>`,`p8-edit:price:${x.id}`)).join('')||p7Empty)+p8Title('ფასების მასობრივი ცვლილება')+p8Card('<p class="p8-small">ეს ოპერაცია მხოლოდ ფაზა 8-ის ლოკალურ პროდუქტებზე მოქმედებს.</p>'+p8Button('ფასის პროცენტის შეცვლა','p8-new:bulk'))+p8Button('ფასების CSV ჩამოტვირთვა','p8-export:prices'),false);}
  function p8Abandoned(){const d=state.p8,arr=p8List(d.carts,state.p8Filters.carts);return p8Page('მიტოვებული კალათები','RECOVERY','კალათიდან გასული მომხმარებლების დაბრუნება','დააბრუნე დაკარგული გაყიდვები','კალათების დემო-ისტორია და აღდგენის მოქმედებები.','74',[["მიტოვებული",String(d.carts.length+2444),"ბოლო 7 დღე"],["დაბრუნებული",'62',"↗ +14%"],["საშ. მაჩვენებელი","25.1%","საჩვენებელი"]],
    p8Title('აღდგენის არხები',`<button data-act="p8-export:carts">ექსპორტი ›</button>`)+p8Card(['ელფოსტის შეხსენება','Push შეტყობინება','SMS შეხსენება'].map((x,i)=>p8Row(['✉','◉','▣'][i],x,'დემო შეტყობინებების სიმულაცია',p8Badge(i===2?'pending':'active'))).join(''))+
    p8Title('ბოლო მიტოვებული კალათები')+p8Tabs('carts',[['all','ყველა'],['abandoned','მიტოვებული'],['contacted','მონიშნული']])+p8Card(arr.map(x=>p8Row('▤',x.customer,x.items+' პროდუქტი · '+x.age,`<b>${p8Money(x.total)}</b>${p8Badge(x.status)}`,`p8-edit:cart:${x.id}`)).join('')||p7Empty)+p8Button('დემო აღდგენის კამპანიის დაწყება','p8-campaign'),false);}
  function p8Loyalty(){const d=state.p8;return p8Page('ლოიალობის პროგრამა','LOYALTY','ქულების, დონეებისა და ჯილდოების მართვა','დააფასე ერთგული მყიდველები','ქულები, პრივილეგიები და წევრთა დონეები.','75',[["წევრები","4,820","↗ +9%"],["გაცემული ქულები","782K","საჩვენებელი"],["აქტივობა",'31%',"↗ +2%"]],
    p8Title('წევრობის დონეები',`<button data-act="p8-new:tier">დონის დამატება ›</button>`)+p8Card(d.tiers.map(t=>p8Row('♛',t.name,t.min.toLocaleString('en-GB')+'+ ქულა',`<small>${t.members.toLocaleString('en-GB')} წევრი</small>`,`p8-edit:tier:${t.id}`)).join(''))+
    p8Title('ქულების პარამეტრები')+p8Card(`<div class="p8-inline"><b>პროგრამა ჩართულია (დემო)</b><button class="p8-toggle ${d.loyaltyActive?'on':''}" role="switch" aria-checked="${d.loyaltyActive}" aria-label="ლოიალობის პროგრამის ჩართვა" data-act="p8-toggle:loyalty"><i></i></button></div><div class="p8-inline"><span>ქულების მულტიპლიკატორი</span><b>×${d.loyaltyMultiplier}</b></div>${p8Button('მულტიპლიკატორის რედაქტირება','p8-new:multiplier')}`),false);}
  function p8ImportExport(){const d=state.p8;return p8Page('იმპორტი და ექსპორტი','DATA','კატალოგისა და ადმინისტრაციული მონაცემების მართვა','მონაცემები ერთი მოქმედებით','CSV და JSON ფაილების შეზღუდული ლოკალური დემო იმპორტი.','76',[["ჩანაწერები","2,480","საჩვენებელი"],["იმპორტები",String(d.imports.length+12),"ლოკალური"],["ექსპორტები","38","საჩვენებელი"]],
    p8Title('ცნობარის მართვა')+p8Tabs('seller',[['all','იმპორტი / პროდუქტი'],['active','სატესტო მონაცემები']])+p8Card(`<h3>ფაილის იმპორტი (დემო)</h3><label class="p8-field">ფაილის ტიპი<select id="p8ImportType"><option value="products" ${d.importType==='products'?'selected':''}>პროდუქტები (JSON)</option><option value="csv" ${d.importType==='csv'?'selected':''}>CSV ჩანაწერები</option></select></label><label class="p8-upload" for="p8ImportFile">⇧<b>აირჩიე CSV / JSON ფაილი</b><small>მაქსიმუმ 500 KB · ლოკალური წინასწარი ნახვა</small></label><input id="p8ImportFile" type="file" accept=".json,.csv,text/csv,application/json" class="p8-hidden">${d.importPreview.length?`<p class="p8-small">${safe(d.importName)} • ${d.importPreview.length} ჩანაწერი წინასწარ სანახავად</p>${p8Button('გადმოიტანე ლოკალურ დემოში','p8-import-confirm')}`:''}<p class="p8-small">ფაილი არ იტვირთება სერვერზე; რეალური კატალოგი არ იცვლება.</p>`)+
    p8Title('ექსპორტი')+p8Card(p8Row('⇩','პროდუქტების JSON','დემო-კატალოგის გადმოწერა','', 'p8-export:seller')+p8Row('▤','პროდუქტების CSV','CSV თავსებადი ფაილი','', 'p8-export:prices')+p8Row('◈','ფაზა 8-ის მონაცემები','JSON სარეზერვო ასლი','', 'p8-export:backup'))+p8Title('იმპორტის ისტორია')+p8Card((d.imports.length?d.imports.map(x=>p8Row('✓',x.name,`${x.count} ჩანაწერი · ${x.date}`,p8Badge('resolved'))).join(''):'<p class="p8-small">იმპორტის ისტორია ჯერჯერობით ცარიელია.</p>')),false);}
  function p8Privacy(){const d=state.p8,a=p8List(d.privacy,state.p8Filters.privacy);return p8Page('მონაცემთა დაცვის მოთხოვნები','PRIVACY','კონფიდენციალურობის მოთხოვნების დამუშავების ისტორია','კონფიდენციალურობა კონტროლქვეშ','მომხმარებლის მოთხოვნები სრულად ლოკალური დემოა.','77',[["ღია მოთხოვნები",String(d.privacy.filter(x=>x.status==='pending').length+13),"საჩვენებელი"],["დამუშავებული",String(d.privacy.length+235),"↗ +12%"],["მომხმარებლები","6,410","საჩვენებელი"]],
    p8Tabs('privacy',[['all','ყველა'],['pending','მოლოდინში'],['processing','მუშავდება'],['resolved','დასრულებული']])+p8Title('მიმდინარე მოთხოვნები',`<button data-act="p8-export:privacy">ექსპორტი ›</button>`)+p8Card(a.map(x=>p8Row('♙',x.kind,x.id+' · '+x.name,p8Badge(x.status),`p8-edit:privacy:${x.id}`)).join('')||p7Empty)+p8Title('მოთხოვნების სტატისტიკა')+p8Card(p7Kpi('დამუშავება','100%',100)+p7Kpi('მიმდინარე','64%',64)+'<p class="p8-small">სტატუსის ცვლილება არ შლის რეალურ პერსონალურ მონაცემებს და არ წარმოადგენს GDPR პროცესის შესრულებას.</p>'),false);}
  function p8Integrations(){const d=state.p8;return p8Page('ინტეგრაციები და API','CONNECTORS','გადახდები, ლოგისტიკა და სხვა სისტემების დაკავშირება','დააკავშირე მთელი ეკოსისტემა','API, Webhook და გარე სისტემების ვიზუალური დემო.','78',[["მოდულები",String(d.integrations.length+14),"საჩვენებელი"],["კავშირები",String(d.integrations.filter(x=>x.connected).length+42),"დემო"],["შეცდომები",'2',"სიმულაცია"]],
    p8Title('ინტეგრაციების კატეგორიები')+`<div class="p8-category-grid">${[['◈','გადახდები'],['▣','ლოგისტიკა'],['▥','ანალიტიკა'],['⚙','მარკეტინგი']].map(([i,n])=>`<div>${i}<b>${n}</b></div>`).join('')}</div>`+
    p8Title('აქტიური ინტეგრაციები',`<small>ლოკალური დემო</small>`)+p8Card(d.integrations.map(x=>`<div class="p8-row"><span class="p8-row-icon">✧</span><div class="p8-row-main"><b>${safe(x.name)}</b><small>${safe(x.details)}</small></div><button class="p8-toggle ${x.connected?'on':''}" role="switch" aria-checked="${x.connected}" aria-label="${safe(x.name)} დემო სტატუსი" data-act="p8-toggle:integration:${x.id}"><i></i></button></div>`).join(''))+p8Button('ახალი ინტეგრაციის დამატება (დემო)','p8-new:integration'),false);}
  function p8SellerDashboard(){const d=state.p8;return p8Page('გამყიდველის მთავარი','OVERVIEW','შენი მაღაზიის გაყიდვები და საქმიანობა','მოგესალმები, TechPlus!','მართე პროდუქტები, შეკვეთები და შემოსავალი.','79',[["გაყიდვები","₾18.4K","↗ +18%"],["შეკვეთები",'286',"↗ +9%"],["რეიტინგი",'4.8',"★★★★★"]],
    p8Title('დღის საქმიანობა',`<button data-act="route:seller-products">დეტალები ›</button>`)+p8Card(p8Row('▤','ახალი შეკვეთები','12 შესასრულებელი შეკვეთა',p8Badge('pending'),'route:admin-orders')+p8Row('▥','დაბალი მარაგი',d.sellerProducts.filter(x=>x.stock<10).length+' პროდუქტის მარაგი დაბალია',p8Badge('rejected'),'route:seller-products')+p8Row('↺','დაბრუნების მოთხოვნები','2 საჩვენებელი მოთხოვნა',p8Badge('pending'),'route:admin-refunds'))+
    p8Title('შემოსავლების დინამიკა',`<button data-act="route:admin-finance">ბოლო 7 დღე ›</button>`)+p8Card('<div class="p8-seller-income"><b>₾18,420</b><span>↗ +18.4%</span></div>'+p7Bars([32,46,57,51,70,83,98]))+
    `<div class="p8-seller-quick">${p8Button('ჩემი პროდუქტები','route:seller-products')}${p8Button('ახალი პროდუქტი','p9-new-editor')}</div>`+p9Section('Seller Center — სწრაფი გადასვლები')+p9Box([['▤','შეკვეთები','seller-orders'],['▥','მარაგი','seller-inventory'],['✉','მიმოწერა','seller-messages'],['▧','ანალიტიკა','seller-analytics']].map(([i,n,id])=>p9Item(i,n,'გახსენი მოდული','',`route:${id}`)).join('')),true);}
  function p8SellerProducts(){const d=state.p8;const filtered=p8List(d.sellerProducts,state.p8Filters.seller);return p8Page('ჩემი პროდუქტები','PRODUCTS','შენი მაღაზიის პროდუქტები, ფასები და მარაგი','აკონტროლე შენი კატალოგი','დაამატე, შეცვალე და განაახლე პროდუქტები.','80',[["პროდუქტები",String(d.sellerProducts.length+120),"სულ"],["აქტიური",String(d.sellerProducts.filter(x=>x.status==='active').length+115),"↗"],["დაბალი მარაგი",String(d.sellerProducts.filter(x=>x.stock<10).length+4),"ყურადღება"]],
    p8Search('მოძებნე SKU ან პროდუქტი')+p8Tabs('seller',[['all','ყველა'],['active','აქტიური'],['draft','შავი']])+p8Title('პროდუქტების სია',`<small>${filtered.length} ჩანაწერი</small>`)+p8Card((filtered.length?filtered.map(x=>`<div class="p8-row"><span class="p8-row-thumb">${photo(x.image)}</span><div class="p8-row-main"><b>${safe(x.name)}</b><small>${safe(x.sku)} • ${x.stock} ცალი</small></div><div class="p8-row-side"><b>${p8Money(x.price)}</b>${p8Badge(x.status)}</div><button class="p8-chevron" aria-label="${safe(x.name)} რედაქტირება" data-act="p9-edit-editor:${safe(x.id)}">›</button></div>`).join(''):p7Empty))+
    p8Button('ახალი პროდუქტის დამატება ＋','p9-new-editor'),true);}
  function p8Modal(){if(!state.p8Dialog)return '';const type=state.p8Dialog,id=state.p8Edit,d=state.p8;
    const map={language:'languages',currency:'currencies',review:'reviewItems',price:'prices',cart:'carts',tier:'tiers',privacy:'privacy',integration:'integrations',seller:'sellerProducts'};
    const record=(d[map[type]]||[]).find(x=>(x.id||x.code)===id)||{};
    const field=(title,name,value='',kind='text',extra='')=>`<label class="p8-field">${safe(title)}<input name="${safe(name)}" type="${kind}" value="${safe(value)}" maxlength="120" ${extra} required></label>`;
    const select=(title,name,options,value)=>`<label class="p8-field">${safe(title)}<select name="${safe(name)}">${options.map(([k,t])=>`<option value="${safe(k)}" ${value===k?'selected':''}>${safe(t)}</option>`).join('')}</select></label>`;
    let body='',title='დემო ჩანაწერის მართვა';
    if(type==='language'){title=id?'ენის რედაქტირება':'ენის დამატება';body=field('ენა','name',record.name)+field('კოდი','id',record.id,'text',id?'readonly':'')+select('სტატუსი','status',[['active','აქტიური'],['draft','რედაქტირება'],['primary','ძირითადი']],record.status||'draft')+field('დაფარვა (%)','coverage',record.coverage??0,'number','min="0" max="100"');}
    else if(type==='currency'){title='ვალუტის მართვა';body=field('რეგიონი','region',record.region)+field('ვალუტის ISO კოდი','code',record.code,'text',id?'readonly':'')+field('საჩვენებელი კურსი','rate',record.rate??1,'number','min="0.00001" max="100000" step="0.00001"')+select('სტატუსი','active',[['true','აქტიური'],['false','გამორთული']],String(record.active??true));}
    else if(type==='price'||type==='seller'){title=id?'პროდუქტის რედაქტირება':'ახალი პროდუქტი';body=field('დასახელება','name',record.name)+field('SKU','sku',record.sku||'', 'text')+field('ფასი (₾)','price',record.price??99,'number','min="0.01" max="1000000" step="0.01"')+field('მარაგი','stock',record.stock??1,'number','min="0" max="100000" step="1"')+(type==='seller'?select('სტატუსი','status',[['active','აქტიური'],['draft','დრაფტი']],record.status||'draft'):'');}
    else if(type==='tier'){title='წევრობის დონე';body=field('სახელი','name',record.name)+field('ქულების ზღვარი','min',record.min??0,'number','min="0" max="100000" step="1"');}
    else if(type==='bulk'){title='მასობრივი ფასის ცვლილება';body=field('პროცენტი (-50-დან +50-მდე)','percent',5,'number','min="-50" max="50" step="1"')+'<p class="p8-small">ცვლილება შეეხება მხოლოდ ფაზა 8-ის ლოკალურ ფასების სიას.</p>';}
    else if(type==='multiplier'){title='ლოიალობის მულტიპლიკატორი';body=field('მულტიპლიკატორი (1–10)','multiplier',d.loyaltyMultiplier,'number','min="1" max="10" step="1"');}
    else if(type==='integration'){title='ინტეგრაციის დემო ჩანაწერი';body=field('სახელი','name',record.name)+field('აღწერა','details',record.details);}
    else if(type==='cart'){title='მიტოვებული კალათა';body=`<p><b>${safe(record.customer)}</b><br>${p8Money(record.total)} • ${record.items} პროდუქტი</p><p class="p8-small">რეალური შეტყობინება არ იგზავნება.</p>${p8Button('მონიშნე შეხსენებულად','p8-status:cart:'+safe(id))}`;}
    else if(type==='privacy'){title='მონაცემთა დაცვის მოთხოვნა';body=`<p>${safe(record.id)} · ${safe(record.kind)}</p><p class="p8-small">რეალური მონაცემების წაშლა, კოპირება და ექსპორტი არ ხდება.</p>${select('დემო სტატუსი','status',[['pending','მოლოდინში'],['processing','დამუშავებაში'],['resolved','დასრულებული']],record.status)}`;}
    else if(type==='review'){title='შეფასების დეტალები';body=`<p><b>${safe(record.name)}</b> • ${safe(record.product)}</p><p>${safe(record.text)}</p><p>${p8Badge(record.status)}</p>${p8Button('დამტკიცება','p8-status:review:'+safe(id))}`;}
    const informational=['cart','review'].includes(type);
    return `<div class="modal-backdrop" data-act="p8-close"><section class="modal-sheet p8-dialog" data-stop="true" role="dialog" aria-modal="true" aria-label="${safe(title)}"><h2>${safe(title)}</h2><small>ShopEasy · ლოკალური დემო</small>${informational?body:`<form id="p8Form" data-kind="${safe(type)}" class="p8-form">${body}${p8Button('შენახვა (დემო)','p8-form-submit')}</form>`}<button type="button" class="p7-close" data-act="p8-close">დახურვა</button></section></div>`;
  }
  function p8Download(name,contents,type){const blob=new Blob([contents],{type});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  function p8Export(which){const d=state.p8,sets={reviews:d.reviewItems,prices:d.prices,carts:d.carts,privacy:d.privacy,seller:d.sellerProducts};if(which==='backup'){p8Download('shopeasy-phase8-demo-backup.json',JSON.stringify({kind:'shopeasy-phase8-demo',exportedAt:new Date().toISOString(),data:d},null,2),'application/json');return;}
    const arr=sets[which];if(!arr?.length)return toast('ცარიელი მონაცემები');const keys=[...new Set(arr.flatMap(x=>Object.keys(x)))];const q=x=>'"'+String(x??'').replace(/"/g,'""')+'"';const csv='\ufeff'+keys.map(q).join(',')+'\r\n'+arr.map(x=>keys.map(k=>q(x[k])).join(',')).join('\r\n');p8Download('shopeasy-phase8-'+which+'.csv',csv,'text/csv;charset=utf-8');}
  function p8Handle(action,arg,arg2,el){const d=state.p8;
    if(action==='p8-filter'){state.p8Filters[arg]=arg2;render();return;}
    if(action==='p8-new'){state.p8Dialog=arg;state.p8Edit='';render();return;}
    if(action==='p8-edit'){state.p8Dialog=arg;state.p8Edit=arg2;render();return;}
    if(action==='p8-close'){state.p8Dialog='';render();return;}
    if(action==='p8-form-submit'){document.querySelector('#p8Form')?.requestSubmit();return;}
    if(action==='p8-save'){p8Save();toast('დემო პარამეტრები შენახულია');return;}
    if(action==='p8-status'&&arg==='review'){const x=d.reviewItems.find(x=>x.id===arg2);if(x)x.status=el?.dataset.p8Status||'approved';state.p8Dialog='';p8Save();render();toast('შეფასების სტატუსი განახლებულია დემოში');return;}
    if(action==='p8-status'&&arg==='cart'){const x=d.carts.find(x=>x.id===arg2);if(x)x.status='contacted';state.p8Dialog='';p8Save();render();toast('რეალური შეტყობინება არ გაგზავნილა');return;}
    if(action==='p8-toggle'&&arg==='loyalty'){d.loyaltyActive=!d.loyaltyActive;p8Save();render();toast('მხოლოდ დემო სტატუსი შეიცვალა');return;}
    if(action==='p8-toggle'&&arg==='integration'){const x=d.integrations.find(x=>x.id===arg2);if(x)x.connected=!x.connected;p8Save();render();toast('კავშირი სიმულირებულია; API არ არის დაკავშირებული');return;}
    if(action==='p8-campaign'){d.carts.filter(x=>x.status==='abandoned').forEach(x=>x.status='contacted');p8Save();render();toast('კამპანია სიმულირებულია — შეტყობინებები არ გაგზავნილა');return;}
    if(action==='p8-export'){p8Export(arg);toast('ლოკალური ფაილი მომზადებულია');return;}
    if(action==='p8-import-confirm'){const next=d.importPreview;if(!next.length)return;const safeItems=next.map((x,i)=>({id:'SP-IMP-'+Date.now()+'-'+i,name:String(x.name||x.title||'იმპორტირებული პროდუქტი').slice(0,90),sku:String(x.sku||'IMP-'+(i+1)).slice(0,55),price:Math.min(1e6,Math.max(0.01,Number(x.price)||1)),stock:Math.min(1e5,Math.max(0,Math.floor(Number(x.stock)||0))),status:'draft',image:'headphones-purple.png'}));d.sellerProducts.unshift(...safeItems);d.imports.unshift({name:d.importName.slice(0,100),count:safeItems.length,date:new Date().toISOString().slice(0,10)});d.importPreview=[];d.importName='';p8Save();render();toast('ლოკალურ დემო-კატალოგს დაემატა '+safeItems.length+' ჩანაწერი');return;}
  }
  function p8Submit(e){const form=e.target;if(form.getAttribute('id')!=='p8Form')return false;e.preventDefault();if(!form.reportValidity())return true;const k=form.dataset.kind,fd=new FormData(form),d=state.p8,id=state.p8Edit;
    const text=(n,len=90)=>String(fd.get(n)||'').trim().slice(0,len),num=n=>Number(fd.get(n));
    const configs={language:['languages','id'],currency:['currencies','code'],price:['prices','id'],seller:['sellerProducts','id'],tier:['tiers','id'],integration:['integrations','id']};
    if(k in configs){const [key,index]=configs[k],x=d[key].find(x=>x[index]===id);let next;
      if(k==='language'){next={id:(text('id',8)||('lg'+Date.now())).toLowerCase(),name:text('name'),flag:'🌐',status:text('status'),coverage:num('coverage'),note:'კონტენტი: '+num('coverage')+'%'};if(!next.name||!Number.isInteger(next.coverage)||next.coverage<0||next.coverage>100)return true;}
      if(k==='currency'){next={code:text('code',3).toUpperCase(),region:text('region'),rate:num('rate'),active:text('active')==='true'};if(!/^[A-Z]{3}$/.test(next.code)||!Number.isFinite(next.rate)||next.rate<=0)return true;}
      if(k==='price'||k==='seller'){next={id:id||('D-'+Date.now()),name:text('name'),sku:text('sku',55),price:num('price'),stock:num('stock')};if(!next.name||!next.sku||!Number.isFinite(next.price)||next.price<=0||next.price>1e6||!Number.isInteger(next.stock)||next.stock<0||next.stock>1e5)return true;if(k==='price')next.category=x?.category||'სხვა';else {next.status=text('status');next.image=x?.image||'headphones-purple.png';}}
      if(k==='tier'){next={id:id||('T-'+Date.now()),name:text('name'),min:num('min'),members:x?.members||0,color:x?.color||'bronze'};if(!next.name||!Number.isInteger(next.min)||next.min<0)return true;}
      if(k==='integration'){next={id:id||('I-'+Date.now()),name:text('name'),details:text('details'),connected:false};if(!next.name)return true;}
      if(x)Object.assign(x,next);else {if(d[key].some(y=>y[index]===next[index])){toast('ეს კოდი უკვე არსებობს');return true;}d[key].unshift(next);}
    }else if(k==='multiplier'){const n=num('multiplier');if(!Number.isInteger(n)||n<1||n>10)return true;d.loyaltyMultiplier=n;}
    else if(k==='bulk'){const n=num('percent');if(!Number.isInteger(n)||n < -50||n>50)return true;d.prices.forEach(p=>{p.price=Math.max(.01,Math.round(p.price*(1+n/100)*100)/100);});}
    else if(k==='privacy'){const x=d.privacy.find(x=>x.id===id);if(!x)return true;x.status=text('status');}
    else return true;
    state.p8Dialog='';p8Save();render();toast('ცვლილება შენახულია მხოლოდ დემოში ✓');return true;
  }
  function p8FileChange(e){const file=e.target.files?.[0];if(!file)return;if(file.size>500000){toast('ფაილი აღემატება 500 KB-ს');return;}const ext=file.name.split('.').pop().toLowerCase();if(!['json','csv'].includes(ext)){toast('მხოლოდ JSON ან CSV');return;}
    const reader=new FileReader();reader.onload=()=>{try{const raw=String(reader.result||'');let arr;if(ext==='json'){const value=JSON.parse(raw);arr=Array.isArray(value)?value:Array.isArray(value.products)?value.products:Array.isArray(value.data?.sellerProducts)?value.data.sellerProducts:null;}else {const lines=raw.replace(/^\ufeff/,'').split(/\r?\n/).filter(Boolean);if(lines.length<2)throw new Error('Empty CSV');const headers=lines[0].split(',').map(x=>x.replace(/^"|"$/g,'').trim());arr=lines.slice(1).map(l=>Object.fromEntries(l.split(',').map((part,i)=>[headers[i],part.replace(/^"|"$/g,'').trim()])));}
      if(!Array.isArray(arr)||arr.length===0||!arr.every(x=>x&&typeof x==='object'&&!Array.isArray(x)))throw new Error('Invalid records');state.p8.importPreview=arr;state.p8.importName=file.name;state.p8.importType=ext;p8Save();render();toast('ფაილი წაკითხულია — წინასწარი ნახვა');}catch(_){toast('ფაილის ფორმატი არასწორია; ცვლილებები არ შესრულდა');}};reader.readAsText(file);}

  // Phase 9 · Seller Center: Screens 81–90 · functional local-only demonstrations.
  const p9Routes=[
    ['seller-editor','პროდუქტის დამატება','81','CATALOG'],
    ['seller-orders','ჩემი შეკვეთები','82','ORDERS'],
    ['seller-order-detail','შეკვეთის დეტალები','83','ORDER DETAIL'],
    ['seller-inventory','ჩემი მარაგი','84','STOCK'],
    ['seller-finances','ფინანსები და ტრანზაქციები','85','FINANCE'],
    ['seller-commissions','საკომისიოები და ხარჯები','86','FEES'],
    ['seller-returns','დაბრუნებები და მოთხოვნები','87','RETURNS'],
    ['seller-messages','მომხმარებელთა მიმოწერა','88','MESSAGES'],
    ['seller-analytics','მაღაზიის ანალიტიკა','89','ANALYTICS'],
    ['seller-store','ჩემი მაღაზიის პარამეტრები','90','SETTINGS']
  ];
  const p9IsPage=page=>p9Routes.some(x=>x[0]===page);
  const p9Today=()=>new Date().toISOString().slice(0,10);
  const p9Defaults={
    orders:[
      {id:'ES-12841',buyer:'ნინო ბერიძე',date:'2026-12-01',status:'new',price:279,shipping:'კურიერი',address:'თბილისი, ვაჟა-ფშაველას გამზირი 12',items:[{name:'Bluetooth ყურსასმენები Premium',qty:1,price:279,sku:'SKU-HDP-001'}]},
      {id:'ES-12840',buyer:'გიორგი აბაშიძე',date:'2026-11-30',status:'processing',price:189,shipping:'კურიერი',address:'თბილისი, კოსტავას ქუჩა 5',items:[{name:'სპორტული საათი Fit',qty:1,price:189,sku:'SKU-WAT-002'}]},
      {id:'ES-12839',buyer:'მარიამ ლომიძე',date:'2026-11-29',status:'delivered',price:1299,shipping:'პიკაპი',address:'თბილისი, ფილიალი №2',items:[{name:'Bluetooth ყურსასმენები Pro',qty:2,price:649.50,sku:'SKU-HDP-004'}]},
      {id:'ES-12838',buyer:'ანა გელაშვილი',date:'2026-11-28',status:'new',price:199,shipping:'კურიერი',address:'ბათუმი, ჭავჭავაძის 14',items:[{name:'მობილური ნათურა',qty:1,price:199,sku:'SKU-LMP-003'}]}
    ],
    returns:[{id:'RMA-2418',orderId:'ES-12841',name:'Bluetooth ყურსასმენები Premium',reason:'ფერის შეცვლა',status:'pending',amount:279},{id:'RMA-2417',orderId:'ES-12840',name:'სპორტული საათი Fit',reason:'დაზიანებული შეფუთვა',status:'processing',amount:189},{id:'RMA-2416',orderId:'ES-12839',name:'Bluetooth ყურსასმენები Pro',reason:'ზომა',status:'approved',amount:1299}],
    threads:[{id:'CH-001',name:'ნინო ბერიძე',subject:'შეკვეთა ES-12841',unread:2,messages:[{who:'customer',text:'გამარჯობა, როდის იქნება მიწოდება?'},{who:'seller',text:'გამარჯობა! ვამუშავებთ შეკვეთას.'}]},{id:'CH-002',name:'ელენე კიკნაძე',subject:'პროდუქტის ფერი',unread:1,messages:[{who:'customer',text:'ამ მოდელს სხვა ფერიც აქვს?'}]},{id:'CH-003',name:'მარიამ წერეთელი',subject:'გარანტია',unread:0,messages:[{who:'customer',text:'როგორია გარანტიის პირობები?'},{who:'seller',text:'დემო პასუხი: პირობები პროდუქტის მიხედვით განისაზღვრება.'}]}],
    fees:[{id:'ES-12841',total:279,rate:8},{id:'ES-12840',total:189,rate:12},{id:'ES-12839',total:1299,rate:10}],
    store:{name:'TechPlus Store',slug:'techplus-store',about:'ტექნოლოგიური პროდუქტები და აქსესუარები',email:'seller@example.com',phone:'',vacation:false,notifications:true,delivery:true},
    payoutMethod:'დემო საბანკო ანგარიში ···· 0000',editorStep:1,
    payouts:[{date:'2026-11-28',amount:6280,status:'completed'},{date:'2026-12-03',amount:8420,status:'pending'}],
    notices:[],selectedThread:'CH-001'
  };
  state.p9=read('p9',p9Defaults);
  if(!state.p9||typeof state.p9!=='object'||Array.isArray(state.p9))state.p9=structuredClone(p9Defaults);
  for(const [k,v] of Object.entries(p9Defaults))if(!(k in state.p9)||(Array.isArray(v)&&!Array.isArray(state.p9[k])))state.p9[k]=structuredClone(v);
  state.p9Tab='all';state.p9Query='';state.p9Order='ES-12841';state.p9Dialog='';state.p9Edit='';state.p9Stock='';state.p9Thread='CH-001';state.p9Period='30';
  const p9Save=()=>{try{localStorage.setItem('se_p9',JSON.stringify(state.p9));return true;}catch(_){toast('ლოკალური შენახვა ვერ შესრულდა');return false;}};
  const p9Money=n=>`₾${Number(n||0).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const p9Tag=status=>{let labels={new:'ახალი',processing:'მზადდება',delivered:'მიწოდებული',cancelled:'გაუქმებული',pending:'მოლოდინში',approved:'დამტკიცებული',rejected:'უარყოფილი',completed:'შესრულებული',active:'აქტიური',draft:'დრაფტი'};return `<span class="p9-tag p9-${safe(status)}">${safe(labels[status]||status)}</span>`;};
  const p9Empty='<div class="p9-empty">ჩანაწერები ვერ მოიძებნა</div>';
  const p9Button=(caption,command,variant='primary')=>`<button type="button" class="p9-btn ${safe(variant)}" data-act="${safe(command)}">${safe(caption)}</button>`;
  const p9Section=(title,right='')=>`<div class="p9-section"><h2>${safe(title)}</h2>${right}</div>`;
  const p9Box=inner=>`<section class="p9-box">${inner}</section>`;
  const p9Input=(label,name,value='',type='text',extra='')=>`<label class="p9-field"><span>${safe(label)}</span><input name="${safe(name)}" type="${safe(type)}" value="${safe(value)}" ${extra} /></label>`;
  const p9Choice=(label,name,opts,val)=>`<label class="p9-field"><span>${safe(label)}</span><select name="${safe(name)}">${opts.map(([key,title])=>`<option value="${safe(key)}" ${key===val?'selected':''}>${safe(title)}</option>`).join('')}</select></label>`;
  const p9Status=[['new','ახალი'],['processing','მზადდება'],['delivered','მიწოდებული'],['cancelled','გაუქმებული']];
  const p9Rows=(items,renderRow)=>items.length?items.map(renderRow).join(''):p9Empty;
  function p9Page(title,eyebrow,description,heroTitle,heroText,number,body,stats=[],cta=''){
    const head=p4Header(true).replace('<em>ADMIN</em>','<em class="p8-seller-tag">SELLER</em>');
    return `<main class="screen p4-screen p5-screen p7-screen p8-screen p9-screen p4-admin-screen has-nav">${head}<div class="p4-heading"><div class="p4-kicker">SELLER / ${safe(eyebrow)}</div><h1>${safe(title)}</h1><p>${safe(description)}</p></div><section class="p9-hero"><div class="p9-hero-copy"><h2>${safe(heroTitle)}</h2><p>${safe(heroText)}</p></div>${photo('phase9-'+number+'.png','p9-hero-img')}</section>${stats.length?`<div class="p9-stats">${stats.map(([label,value,note])=>`<div class="p9-stat"><small>${safe(label)}</small><b>${safe(value)}</b><em>${safe(note)}</em></div>`).join('')}</div>`:''}<div class="p9-content">${body}</div>${cta?`<div class="p9-sticky">${cta}</div>`:''}<p class="p8-disclaimer">ფაზა 9 • Seller Center • მხოლოდ ლოკალური დემო — რეალური მომხმარებლის, გადახდისა და საწყობის სერვისები არ არის დაკავშირებული.</p></main>`;
  }
  function p9SearchBar(placeholder='შეკვეთის ან პროდუქტის ძიება') {return `<label class="p9-search">⌕ <input id="p9Search" aria-label="${safe(placeholder)}" placeholder="${safe(placeholder)}" value="${safe(state.p9Query)}"></label>`;}
  function p9Chips(chips){return `<div class="p9-chips">${chips.map(([value,title])=>`<button type="button" class="${state.p9Tab===value?'selected':''}" data-act="p9-tab:${safe(value)}">${safe(title)}</button>`).join('')}</div>`;}
  function p9Item(iconHtml,title,desc,right='',act=''){return `<div class="p9-item"><div class="p9-item-img">${iconHtml}</div><div class="p9-item-main"><b>${safe(title)}</b><small>${safe(desc)}</small></div><div class="p9-item-right">${right}</div>${act?`<button type="button" data-act="${safe(act)}" class="p9-arrow" aria-label="${safe(title)} გახსნა">›</button>`:''}</div>`;}
  function p9Editor(){const d=state.p8.sellerProducts,which=state.p9Edit&&d.find(x=>x.id===state.p9Edit);return p9Page('ახალი პროდუქტის დამატება','CATALOG','პროდუქტის შექმნა და მონაცემების შემოწმება','შექმენი პროდუქტის ახალი გვერდი','ფოტოები, ვარიანტები და ფასი ერთ ადგილას.','81',
    p9Chips([['all','1 · ინფორმაცია'],['photos','2 · მახასიათებლები'],['publish','3 · გამოქვეყნება']])+p9Section('პროდუქტის მონაცემები',`<button data-act="route:seller-products">კატალოგში დაბრუნება ›</button>`)+
    p9Box(`<form id="p9ProductForm" class="p9-form">${p9Input('პროდუქტის დასახელება *','name',which?.name||'','text','required maxlength="90" placeholder="უკაბელო ყურსასმენები Premium"')}${p9Input('SKU / არტიკული *','sku',which?.sku||'','text','required maxlength="40"')}<div class="p9-cols">${window.ShopEasyTree?.formFields?.(which,which?.category||'electronics')||p9Choice('კატეგორია','category',categories.map(([id,label])=>[id,label]),which?.category||'electronics')}</div>${window.ShopEasyMedia?.fileField('მთავარი PNG ფოტო','image1',which?.image||'',!which)||''}${window.ShopEasyMedia?.fileField('მეორე PNG ფოტო','image2',which?.images?.[1]||'')||''}${window.ShopEasyMedia?.fileField('მესამე PNG ფოტო','image3',which?.images?.[2]||'')||''}<label class="p9-field"><span>მოკლე აღწერა</span><textarea name="description" maxlength="600" placeholder="პროდუქტის აღწერა...">${safe(which?.description||'')}</textarea></label><div class="p9-cols">${p9Input('ფასი £ *','price',which?.price||129,'number','min="0.01" max="1000000" step="0.01" required')}${p9Input('მარაგი *','stock',which?.stock??10,'number','min="0" max="100000" step="1" required')}</div>${p9Choice('გამოქვეყნება','status',[['draft','დრაფტი'],['active','აქტიური']],which?.status||'draft')}<p class="studio-note">ატვირთე 1–3 გამჭვირვალე PNG. ფოტოები შეინახება მხოლოდ ამ ბრაუზერში (დემო).</p><button class="p9-submit" type="submit">${which?'პროდუქტის განახლება':'პროდუქტის შენახვა'} →</button></form>`)+p9Section('სარედაქციო ეტაპები')+p9Box(p9Item('①','ინფორმაცია','დასახელება, ბრენდი, SKU','✓')+p9Item('②','მახასიათებლები','ფასი, მარაგი და სტატუსი','✓')+p9Item('③','გამოქვეყნება','დრაფტიდან აქტიურ პროდუქტამდე',p9Tag(which?.status||'draft'))),[],p9Button('კატალოგის ნახვა','route:seller-products'));
  }
  function p9Orders(){const list=state.p9.orders.filter(o=>(state.p9Tab==='all'||o.status===state.p9Tab)&&JSON.stringify(o).toLocaleLowerCase().includes(state.p9Query.toLocaleLowerCase()));return p9Page('ჩემი შეკვეთები','ORDERS','მაღაზიის შეკვეთების კონტროლი და სტატუსები','ახალი შეკვეთები შენს მაღაზიაში','მოამზადე, დაამუშავე და გაგზავნე შეკვეთები.','82',
    p9SearchBar('შეკვეთის ID ან მყიდველი')+p9Chips([['all','ყველა'],['new','ახალი'],['processing','მზადდება'],['delivered','მიწოდებული']])+p9Section('ბოლო შეკვეთები',`<small>${list.length} ჩანაწერი</small>`)+p9Box(p9Rows(list,o=>p9Item('▣',o.id+' · '+o.buyer,o.date+' · '+o.items.length+' პროდუქტი',`<b>${p9Money(o.price)}</b>${p9Tag(o.status)}`,`p9-order:${o.id}`)))+
    p9Section('შეკვეთების მართვა')+p9Box(`<div class="p9-note">შეკვეთის გასახსნელად შეეხე მის მარჯვენა ისარს. სტატუსის ცვლილებები ინახება მხოლოდ დემოში.</div>${p9Button('CSV ექსპორტი','p9-export:orders','outline')}`),[['ახალი',String(state.p9.orders.filter(o=>o.status==='new').length),'დემო'],['მზადდება',String(state.p9.orders.filter(o=>o.status==='processing').length),'დემო'],['სულ',String(state.p9.orders.length),'ჩანაწერი']],p9Button('შეკვეთების CSV ექსპორტი','p9-export:orders'));
  }
  function p9OrderDetail(){const o=state.p9.orders.find(x=>x.id===state.p9Order)||state.p9.orders[0];return p9Page('შეკვეთის დეტალები','ORDERS','მყიდველი, პროდუქტები და შეკვეთის დამუშავება','შეკვეთა მზადაა დასამუშავებლად','დაამოწმე მონაცემები და განაახლე სტატუსი.','83',
    `<div class="p9-highlight"><small>გახსნილი შეკვეთა #${safe(o.id)}</small><div class="p9-inline"><b>${safe(o.buyer)}</b>${p9Tag(o.status)}</div><small>${safe(o.date)}</small></div>`+
    p9Section('შეკვეთის მონაცემები')+p9Box(p9Item('♙','მყიდველი',o.buyer,'')+p9Item('⌂','მიწოდება',o.shipping+' · '+o.address,''))+
    p9Section('შეკვეთილი პროდუქტები')+p9Box(o.items.map(x=>p9Item('▣',x.name,x.sku+' · '+x.qty+' ცალი',`<b>${p9Money(x.price*x.qty)}</b>`)).join(''))+
    p9Section('ანგარიშის შეჯამება')+p9Box(`<div class="p9-sum"><span>პროდუქტები</span><b>${p9Money(o.price)}</b></div><div class="p9-sum"><span>მიწოდება</span><b>დემო</b></div><div class="p9-sum total"><span>სულ</span><b>${p9Money(o.price)}</b></div>`)+
    p9Section('შეკვეთის სტატუსის მართვა')+p9Box(`<label class="p9-field"><span>ახალი სტატუსი</span><select id="p9OrderStatus">${p9Status.map(([v,t])=>`<option value="${v}" ${v===o.status?'selected':''}>${t}</option>`).join('')}</select></label>${p9Button('სტატუსის შენახვა','p9-status:order')}`),[],p9Button('უკან · ჩემი შეკვეთები','route:seller-orders'));
  }
  function p9Inventory(){const rows=state.p8.sellerProducts.filter(p=>(state.p9Tab==='all'||(state.p9Tab==='low'&&p.stock<10)||(state.p9Tab==='active'&&p.status==='active'))&&JSON.stringify(p).toLocaleLowerCase().includes(state.p9Query.toLocaleLowerCase()));return p9Page('ჩემი მარაგი','STOCK','ნაშთები, დეფიციტი და საწყობის განახლებები','ყველა პროდუქტის მარაგი ერთ სივრცეში','ინვენტარიზაცია და საჭირო რაოდენობის კონტროლი.','84',
    p9SearchBar('SKU ან დასახელება')+p9Chips([['all','ყველა'],['low','დაბალი მარაგი'],['active','აქტიური']])+p9Section('საწყობის შეკვეთები',`<small>${rows.length} SKU</small>`)+p9Box(p9Rows(rows,p=>p9Item(photo(p.image),p.name,p.sku+` · ${p.stock} ცალი`,`<b>${p.stock} ც.</b>${p.stock<10?p9Tag('pending'):p9Tag('active')}`,`p9-stock:${p.id}`)))+
    p9Section('მარაგის სტატისტიკა')+p9Box(`<div class="p9-progress"><span>ხელმისაწვდომი პროდუქტები</span><b>${state.p8.sellerProducts.filter(p=>p.stock>0).length}/${state.p8.sellerProducts.length}</b><i><u style="width:${100*state.p8.sellerProducts.filter(p=>p.stock>0).length/Math.max(1,state.p8.sellerProducts.length)}%"></u></i></div>`),[['SKU',String(state.p8.sellerProducts.length),'სულ'],['ერთეული',String(state.p8.sellerProducts.reduce((n,p)=>n+p.stock,0)),'ნაშთი'],['დეფიციტი',String(state.p8.sellerProducts.filter(p=>p.stock<10).length),'ყურადღება']],p9Button('მარაგის CSV ექსპორტი','p9-export:inventory'));
  }
  function p9Finances(){const daily=[21,33,27,42,38,53,60,46,57,70,62,81,75,93],sum=state.p9.orders.filter(x=>x.status!=='cancelled').reduce((n,x)=>n+x.price,0);return p9Page('ფინანსები და ტრანზაქციები','FINANCE','შემოსავალი, ხარჯები და ტრანზაქციები','შენი ფინანსები მარტივად','გადახედე გაყიდვებს და დაგეგმილ ანაზღაურებას.','85',
    p9Section('შემოსავლის დინამიკა',`<button data-act="p9-period">${safe(state.p9Period)} დღე ▾</button>`)+p9Box(`<div class="p9-revenue">${p9Money(sum)} <span>↗ 12.8%</span></div><div class="p9-bars">${daily.map(v=>`<i style="height:${v}%"></i>`).join('')}</div><div class="p9-inline"><small>გასული პერიოდი</small><small>ბოლო დღეები (დემო)</small></div>`)+
    p9Section('ფინანსური აქტივობა')+p9Box(state.p9.payouts.map(p=>p9Item('◉',p.status==='completed'?'გაცემული თანხა':'დაგეგმილი გადახდა',p.date,`<b>${p9Money(p.amount)}</b>${p9Tag(p.status)}`)).join(''))+
    p9Section('მიმდინარე შეკვეთები')+p9Box(state.p9.orders.slice(0,3).map(p=>p9Item('▤',p.id,p.buyer,`<b>${p9Money(p.price)}</b>`,`p9-order:${p.id}`)).join('')),
    [['შემოსავალი','₾48.2K','საჩვენებელი'],['გადახდები','₾8,420','საჩვენებელი'],['საკომისიო','₾2,150','საჩვენებელი']],p9Button('ანგარიშგების CSV ჩამოტვირთვა','p9-export:finance'));
  }
  function p9Commissions(){const fees=state.p9.fees,rate=fees.length?Math.round(fees.reduce((s,x)=>s+x.rate,0)/fees.length*10)/10:0;return p9Page('საკომისიოები და ხარჯები','FEES','პლატფორმის საკომისიოს ვიზუალური ანალიზი','სრულად გამჭვირვალე საკომისიოები','გაიგე, რა ნაწილს იკავებს პლატფორმა.','86',
    p9Section('საკომისიოს კატეგორიები')+p9Box([['ელექტრონიკა','8%',78],['მოდა და აქსესუარები','12%',62],['სახლი და ტექნიკა','10%',71]].map(([name,value,pct])=>`<div class="p9-progress"><div class="p9-inline"><b>${safe(name)}</b><b>${value}</b></div><i><u style="width:${pct}%"></u></i></div>`).join(''))+
    p9Section('ბოლო საკომისიოები')+p9Box(fees.map(f=>p9Item('▥',f.id,`გაყიდვა ${p9Money(f.total)} · ${f.rate}%`,`<b>${p9Money(f.total*f.rate/100)}</b>`)).join(''))+
    p9Section('ანგარიშის განმარტება')+p9Box(`<div class="p9-note">ეს არის ილუსტრაციული მონაცემები და არა საგადასახადო ან ფინანსური ანგარიშგება. საკომისიოები რეალურად არ ჩამოიჭრება.</div>`),[['საშ. საკომისიო',rate+'%','დემო'],['საკომისიო სულ',p9Money(fees.reduce((s,x)=>s+x.total*x.rate/100,0)),'დემო'],['გამონაკლისები','0','საჩვენებელი']],p9Button('საკომისიოების CSV ექსპორტი','p9-export:fees'));
  }
  function p9Returns(){const rows=state.p9.returns.filter(r=>(state.p9Tab==='all'||r.status===state.p9Tab)&&JSON.stringify(r).toLocaleLowerCase().includes(state.p9Query.toLocaleLowerCase()));return p9Page('დაბრუნებები და მოთხოვნები','RETURNS','დაბრუნებების განხილვა და სტატუსების მართვა','მართე დაბრუნებები მარტივად','გადახედე მიზეზებს, სტატუსებს და თანხებს.','87',
    p9Chips([['all','ყველა'],['pending','ახალი'],['processing','დამუშავებაში'],['approved','დამტკიცებული']])+p9Section('დაბრუნების მოთხოვნები',`<small>${rows.length} ჩანაწერი</small>`)+p9Box(p9Rows(rows,r=>p9Item('↩',r.id+' · '+r.name,r.reason+' · '+r.orderId,`<b>${p9Money(r.amount)}</b>${p9Tag(r.status)}`,`p9-return:${r.id}`)))+
    p9Section('დაბრუნების პროცესი')+p9Box(`<div class="p9-note">მოთხოვნის გახსნით შეცვლი მხოლოდ ადგილობრივ დემო სტატუსს. რეალური თანხის დაბრუნება არ შესრულდება.</div>`),[['სულ',String(state.p9.returns.length),'მოთხოვნა'],['დამუშავებაში',String(state.p9.returns.filter(x=>x.status==='processing').length),'აქტიური'],['საშ. დრო','2.1 დღე','დემო']],p9Button('ყველა დაბრუნების CSV ექსპორტი','p9-export:returns'));
  }
  function p9Messages(){const d=state.p9,rows=d.threads.filter(t=>(state.p9Tab==='all'||(state.p9Tab==='unread'&&t.unread>0))&&JSON.stringify(t).toLocaleLowerCase().includes(state.p9Query.toLocaleLowerCase()));return p9Page('მომხმარებელთა მიმოწერა','MESSAGES','შეკითხვები, გამოხმაურება და პასუხები','იყავი ახლოს მყიდველთან','უპასუხე კითხვებს და მართე ინბოქსი.','88',
    p9SearchBar('მყიდველის ან საუბრის ძიება')+p9Chips([['all','ყველა'],['unread','წაუკითხავი']])+p9Section('მიმოწერები',`<small>${rows.length} საუბარი</small>`)+p9Box(p9Rows(rows,t=>p9Item('◉',t.name,t.subject+' · '+(t.messages.at(-1)?.text||''),t.unread?`<span class="p9-unread">${t.unread}</span>`:p9Tag('active'),`p9-thread:${t.id}`)))+
    p9Section('პასუხის დრო')+p9Box('<div class="p9-note">დემო მიმოწერა ინახება მხოლოდ ამ ბრაუზერში და რეალურ მომხმარებელს არ ეგზავნება.</div>'),[['ახალი დიალოგი',String(d.threads.filter(x=>x.unread>0).length),'დემო'],['საუბრები',String(d.threads.length),'სულ'],['რეიტინგი','4.9','საჩვენებელი']],p9Button('პირველი მიმოწერის გახსნა','p9-thread:CH-001'));
  }
  function p9Analytics(){let stats=[36,42,51,43,59,68,64,76,71,81,88,96],d=state.p9;return p9Page('მაღაზიის ანალიტიკა','ANALYTICS','მაღაზიის გაყიდვების დეტალური მაჩვენებლები','მიიღე გადაწყვეტილებები მონაცემებით','გაყიდვების, მნახველებისა და კონვერსიის სურათი.','89',
    p9Section('შემოსავლების დინამიკა',`<button data-act="p9-period">ბოლო ${safe(state.p9Period)} დღე ▾</button>`)+p9Box(`<div class="p9-revenue">₾48,240 <span>↗ +12.8%</span></div><div class="p9-bars">${stats.map(v=>`<i style="height:${v}%"></i>`).join('')}</div>`)+
    p9Section('ყველაზე პოპულარული პროდუქტები')+p9Box(state.p8.sellerProducts.slice(0,3).map((p,i)=>p9Item(`<b>${i+1}</b>`,p.name,p.sku,`${[34,27,16][i]}%`,`p9-stock:${p.id}`)).join(''))+
    p9Section('კონვერსია და ნახვები')+p9Box('<div class="p9-progress"><div class="p9-inline"><b>გადახედვებიდან შესყიდვამდე</b><b>4.6%</b></div><i><u style="width:46%"></u></i></div>'),[['შემოსავალი','₾48.2K','↗ +12.8%'],['მნახველი','1,284','↗ +8.2%'],['კონვერსია','4.6%','↗ +0.3%']],p9Button('დემო ანალიტიკის CSV','p9-export:analytics'));
  }
  function p9Store(){const s=state.p9.store;return p9Page('ჩემი მაღაზიის პარამეტრები','SETTINGS','ბრენდინგი, მიწოდება და შეტყობინებები','გააფორმე საკუთარი მაღაზია','მართე იდენტობა და გამყიდველის სამუშაო წესები.','90',
    `<div class="p9-highlight"><div class="p9-inline"><b>${safe(s.name)}</b>${p9Tag('active')}</div><small>${safe(s.slug)} · მხოლოდ დემო მაღაზია</small></div>`+
    p9Section('მაღაზიის ინფორმაცია')+p9Box(`<form id="p9StoreForm" class="p9-form">${p9Input('მაღაზიის დასახელება','name',s.name,'text','required maxlength="70"')}${p9Input('საჯარო იდენტიფიკატორი','slug',s.slug,'text','required maxlength="60" pattern="[a-z0-9-]+"')}${p9Input('საკონტაქტო ელფოსტა','email',s.email,'email','required maxlength="120"')}<label class="p9-field"><span>მაღაზიის აღწერა</span><textarea name="about" maxlength="500">${safe(s.about)}</textarea></label><button class="p9-submit" type="submit">ცვლილებების შენახვა →</button></form>`)+
    p9Section('მომსახურების პარამეტრები')+p9Box([['delivery','მიწოდების ჩართვა','კურიერის დემო მეთოდი'],['notifications','შეტყობინებები','მხოლოდ ლოკალური პარამეტრი'],['vacation','დასვენების რეჟიმი','გამყიდველის ხელმისაწვდომობა']].map(([key,title,desc])=>`<div class="p9-item"><div class="p9-item-img">⚙</div><div class="p9-item-main"><b>${safe(title)}</b><small>${safe(desc)}</small></div><button class="p8-toggle ${s[key]?'on':''}" role="switch" aria-checked="${!!s[key]}" aria-label="${safe(title)}" data-act="p9-toggle:${key}"><i></i></button></div>`).join(''))+
    p9Section('Seller Center • ყველა მოდული')+p9Box([['▣','პროდუქტის დამატება','seller-editor'],['▤','შეკვეთები','seller-orders'],['⌘','შეკვეთის დეტალები','seller-order-detail'],['▥','მარაგი','seller-inventory'],['₾','ფინანსები','seller-finances'],['%','საკომისიოები','seller-commissions'],['↩','დაბრუნებები','seller-returns'],['✉','მიმოწერა','seller-messages'],['▧','ანალიტიკა','seller-analytics']].map(([i,n,id])=>p9Item(i,n,'გახსენი მოდული','',`route:${id}`)).join('')),[],p9Button('პარამეტრების შენახვა','p9-save'));
  }
  function p9Modal(){let type=state.p9Dialog,id=state.p9Stock,product=state.p8.sellerProducts.find(p=>p.id===id);if(!type)return '';
    const wrap=(title,body)=>`<div class="modal-backdrop" data-act="p9-close"><section class="modal-sheet p9-dialog" role="dialog" aria-modal="true" aria-label="${safe(title)}" data-stop="true"><h2>${safe(title)}</h2>${body}<button class="p9-btn outline" data-act="p9-close">დახურვა</button></section></div>`;
    if(type==='stock'&&product)return wrap('მარაგის განახლება',`<p><b>${safe(product.name)}</b> · ${safe(product.sku)}</p><form id="p9StockForm">${p9Input('ახალი ნაშთი','stock',product.stock,'number','required min="0" max="100000" step="1"')}<button class="p9-submit" type="submit">მარაგის შენახვა</button></form>`);
    if(type==='return'){const r=state.p9.returns.find(x=>x.id===id);if(!r)return '';return wrap('დაბრუნების მოთხოვნა',`<p><b>${safe(r.id)}</b> • ${safe(r.name)}</p><p>${safe(r.reason)} • ${p9Money(r.amount)}</p><form id="p9ReturnForm">${p9Choice('დემო სტატუსი','status',[['pending','ახალი'],['processing','დამუშავებაში'],['approved','დამტკიცებული'],['rejected','უარყოფილი']],r.status)}<button class="p9-submit" type="submit">დემო სტატუსის შენახვა</button></form><small>რეალური თანხა არ ბრუნდება.</small>`);}
    if(type==='thread'){const t=state.p9.threads.find(x=>x.id===state.p9Thread);if(!t)return '';return wrap('მიმოწერა · '+t.name,`<div class="p9-chat">${t.messages.map(m=>`<div class="${m.who==='seller'?'seller':''}">${safe(m.text)}</div>`).join('')}</div><form id="p9MessageForm"><label class="p9-field">პასუხი<textarea required name="message" maxlength="800" placeholder="შეიყვანე პასუხი..."></textarea></label><button type="submit" class="p9-submit">დემო პასუხის დამატება</button></form><small>შეტყობინება არ ეგზავნება რეალურ მომხმარებელს.</small>`);}
    return '';
  }
  function p9Download(which){const datasets={orders:state.p9.orders,inventory:state.p8.sellerProducts,returns:state.p9.returns,fees:state.p9.fees,finance:state.p9.payouts,analytics:[{metric:'revenue',value:48240},{metric:'visits',value:1284},{metric:'conversion_percent',value:4.6}]};let rows=datasets[which];if(!rows)return;let keys=[...new Set(rows.flatMap(x=>Object.keys(x)))],q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';let csv='\ufeff'+keys.map(q).join(',')+'\r\n'+rows.map(row=>keys.map(k=>q(typeof row[k]==='object'?JSON.stringify(row[k]):row[k])).join(',')).join('\r\n');p8Download('shopeasy-phase9-'+which+'.csv',csv,'text/csv;charset=utf-8');}
  function p9Handle(action,arg,arg2){const d=state.p9;
    if(action==='p9-new-editor'){state.p9Edit='';state.p9Tab='all';go('seller-editor');return;}
    if(action==='p9-edit-editor'){state.p9Edit=arg;state.p9Tab='all';go('seller-editor');return;}
    if(action==='p9-tab'){state.p9Tab=arg;render();return;}
    if(action==='p9-close'){state.p9Dialog='';render();return;}
    if(action==='p9-export'){p9Download(arg);toast('მხოლოდ დემო CSV ფაილი ჩამოტვირთულია');return;}
    if(action==='p9-save'){p9Save();toast('ლოკალური პარამეტრები შენახულია');return;}
    if(action==='p9-period'){state.p9Period=state.p9Period==='30'?'7':state.p9Period==='7'?'90':'30';render();return;}
    if(action==='p9-order'){if(d.orders.some(x=>x.id===arg)){state.p9Order=arg;go('seller-order-detail');}return;}
    if(action==='p9-status'&&arg==='order'){const o=d.orders.find(x=>x.id===state.p9Order),v=document.querySelector('#p9OrderStatus')?.value;if(o&&p9Status.some(x=>x[0]===v)){o.status=v;p9Save();render();toast('შეკვეთის დემო სტატუსი განახლებულია');}return;}
    if(action==='p9-stock'){state.p9Stock=arg;state.p9Dialog='stock';render();return;}
    if(action==='p9-return'){state.p9Stock=arg;state.p9Dialog='return';render();return;}
    if(action==='p9-thread'){state.p9Thread=arg;const t=d.threads.find(x=>x.id===arg);if(t){t.unread=0;p9Save();state.p9Dialog='thread';render();}return;}
    if(action==='p9-toggle'&&arg in d.store){d.store[arg]=!d.store[arg];p9Save();render();toast('დემო პარამეტრი განახლებულია');return;}
  }
  function p9Submit(e){const form=e.target,id=form.id;if(!['p9ProductForm','p9StockForm','p9ReturnForm','p9MessageForm','p9StoreForm'].includes(id))return false;e.preventDefault();if(!form.reportValidity())return true;const fd=new FormData(form),text=(k,max=120)=>String(fd.get(k)||'').trim().slice(0,max);
    if(id==='p9ProductForm'&&window.ShopEasyStudio?.saveSellerProduct){window.ShopEasyStudio.saveSellerProduct(form);return true;}
    if(id==='p9ProductForm'){const name=text('name',90),sku=text('sku',40),price=Number(fd.get('price')),stock=Number(fd.get('stock'));if(!name||!sku||!Number.isFinite(price)||price<=0||price>1e6||!Number.isInteger(stock)||stock<0||stock>100000){toast('შეამოწმე პროდუქტის მონაცემები');return true;}
      if(state.p8.sellerProducts.some(p=>p.sku===sku&&p.id!==state.p9Edit)){toast('SKU უკვე არსებობს');return true;}const current=state.p8.sellerProducts.find(x=>x.id===state.p9Edit);const record={name,sku,price,stock,status:text('status',20)==='active'?'active':'draft',brand:text('brand',80),category:text('category',40),description:text('description',600),image:text('image',100)||current?.image||'headphones-purple.png'};
      if(current)Object.assign(current,record);else state.p8.sellerProducts.unshift({id:'SP-DEMO-'+Date.now().toString().slice(-8),...record});window.ShopEasyStudio?.syncSellerProduct?.(state.p8.sellerProducts.find(p=>p.sku===sku));p8Save();state.p9Edit='';state.p8Filters.seller='all';state.p8Query='';go('seller-products');toast('პროდუქტი შენახულია საერთო Seller კატალოგში ✓');return true;}
    if(id==='p9StockForm'){const p=state.p8.sellerProducts.find(x=>x.id===state.p9Stock),n=Number(fd.get('stock'));if(p&&Number.isInteger(n)&&n>=0&&n<=100000){p.stock=n;p8Save();state.p9Dialog='';render();toast('მარაგი განახლებულია Seller კატალოგშიც ✓');}return true;}
    if(id==='p9ReturnForm'){const r=state.p9.returns.find(x=>x.id===state.p9Stock),status=text('status',20);if(r&&['pending','processing','approved','rejected'].includes(status)){r.status=status;p9Save();state.p9Dialog='';render();toast('მხოლოდ დემო სტატუსი შეიცვალა — თანხა არ დაბრუნებულა');}return true;}
    if(id==='p9MessageForm'){const t=state.p9.threads.find(x=>x.id===state.p9Thread),msg=text('message',800);if(t&&msg){t.messages.push({who:'seller',text:msg});p9Save();render();toast('დემო პასუხი შენახულია, რეალურად არ გაიგზავნა');}return true;}
    if(id==='p9StoreForm'){let slug=text('slug',60),email=text('email',120);if(!/^[a-z0-9-]{2,60}$/.test(slug)||!/^\S+@\S+\.\S+$/.test(email)){toast('შეამოწმე ელფოსტა და იდენტიფიკატორი');return true;}Object.assign(state.p9.store,{name:text('name',70),slug,email,about:text('about',500)});p9Save();render();toast('მაღაზიის დემო პარამეტრები შენახულია ✓');return true;}
    return true;
  }

  // Phase 10 — Corporate Buyer / B2B. All information is demonstration data.
  const p10Routes=[
    ['b2b-dashboard','კომპანიის ანგარიში'],['b2b-catalog','საბითუმო კატალოგი'],
    ['b2b-rfqs','ფასის მოთხოვნები (RFQ)'],['b2b-orders','შესყიდვის ორდერები'],
    ['b2b-approvals','გუნდი და დამტკიცებები'],['b2b-invoices','ინვოისები და გადახდები']
  ];
  const p10IsPage=p=>p10Routes.some(r=>r[0]===p);
  const p10Defaults={
    company:{name:'შპს ალფა ჯგუფი',code:'406123456',tier:'GOLD',limit:50000,used:35000,contact:'b2b@example.com'},
    products:[
      {id:'p-paper',name:'საოფისე ქაღალდი A4, 80 გ/მ²',sku:'PO-18427',category:'office',image:'phase9-81.png',unit:'შეკვრა',price:42.5,min:20,stock:240},
      {id:'p-binders',name:'საბუთების A4 საქაღალდე, 75 მმ',sku:'PO-18411',category:'office',image:'phase3-bag.png',unit:'ცალი',price:28,min:15,stock:400},
      {id:'p-laptop',name:'HP ProBook 450 G10 Laptop',sku:'PO-18376',category:'tech',image:'phase3-phone.png',unit:'ცალი',price:1299,min:2,stock:40},
      {id:'p-chair',name:'საოფისე ერგონომიული სკამი',sku:'PO-18390',category:'furniture',image:'phase3-chair.png',unit:'ცალი',price:520,min:4,stock:74},
      {id:'p-clean',name:'საოფისე ჰიგიენის ნაკრები',sku:'PO-18456',category:'clean',image:'phase3-perfume.png',unit:'ნაკრები',price:79,min:10,stock:88},
      {id:'p-helmet',name:'უსაფრთხოების ჩაფხუტი',sku:'PO-18321',category:'safety',image:'phase6-52_procurement.png',unit:'ცალი',price:34,min:25,stock:180}
    ],
    basket:{},
    rfqs:[
      {id:'RFQ-18427',title:'საოფისე მომარაგება',supplier:'OfficePlus',qty:200,price:2400,status:'quoted',date:'2026-11-29'},
      {id:'RFQ-18411',title:'კომპიუტერული ტექნიკა',supplier:'TechPoint',qty:12,price:13500,status:'pending',date:'2026-11-30'},
      {id:'RFQ-18376',title:'ავეჯის განახლება',supplier:'ErgoHome',qty:30,price:5200,status:'approved',date:'2026-11-26'}
    ],
    orders:[
      {id:'PO-18427',supplier:'OfficePlus',items:'საოფისე ქაღალდი და აქსესუარები',amount:12480,status:'approved',date:'2026-11-29',qty:180},
      {id:'PO-18411',supplier:'TechPoint',items:'კომპიუტერული ტექნიკა',amount:8900,status:'processing',date:'2026-11-28',qty:6},
      {id:'PO-18376',supplier:'ErgoHome',items:'საოფისე ავეჯი',amount:5320,status:'delivered',date:'2026-11-25',qty:10},
      {id:'PO-18360',supplier:'SafeGear',items:'უსაფრთხოების აღჭურვილობა',amount:2760,status:'draft',date:'2026-11-24',qty:45}
    ],
    members:[
      {id:'MB-1',name:'ნინო ბერიძე',role:'ადმინისტრატორი',email:'nino@example.com'},
      {id:'MB-2',name:'გიორგი აბაშიძე',role:'შესყიდვები',email:'giorgi@example.com'},
      {id:'MB-3',name:'მარიამ ლომიძე',role:'ფინანსები',email:'mariam@example.com'}
    ],
    approvals:[
      {id:'AP-1001',name:'გიორგი აბაშიძე',title:'კომპიუტერული ტექნიკის შეკვეთა',amount:10000,status:'pending',date:'2026-12-01',po:'PO-18411'},
      {id:'AP-1002',name:'მარიამ ლომიძე',title:'საოფისე ავეჯის შეძენა',amount:5000,status:'pending',date:'2026-11-30',po:'PO-18376'},
      {id:'AP-1003',name:'ნინო ბერიძე',title:'საოფისე აქსესუარები',amount:2400,status:'approved',date:'2026-11-29',po:'PO-18427'}
    ],
    invoices:[
      {id:'INV-08427',supplier:'OfficePlus',po:'PO-18427',date:'2026-11-29',due:'2026-12-29',amount:12480,status:'paid'},
      {id:'INV-08426',supplier:'TechPoint',po:'PO-18411',date:'2026-11-28',due:'2026-12-28',amount:8900,status:'unpaid'},
      {id:'INV-08425',supplier:'ErgoHome',po:'PO-18376',date:'2026-11-26',due:'2026-12-26',amount:5320,status:'pending'},
      {id:'INV-08424',supplier:'SafeGear',po:'PO-18360',date:'2026-11-24',due:'2026-12-24',amount:2760,status:'paid'}
    ]
  };
  state.p10=read('p10',p10Defaults);
  if(!state.p10||typeof state.p10!=='object'||Array.isArray(state.p10))state.p10=structuredClone(p10Defaults);
  for(const [k,v] of Object.entries(p10Defaults)) if(!(k in state.p10)||(Array.isArray(v)&&!Array.isArray(state.p10[k]))||(!Array.isArray(v)&&v&&typeof v==='object'&&typeof state.p10[k]!=='object'))state.p10[k]=structuredClone(v);
  state.p10Tab='all';state.p10Search='';state.p10Dialog='';state.p10Item='';state.p10Menu=false;
  const p10Save=()=>{try{localStorage.setItem('se_p10',JSON.stringify(state.p10));return true;}catch(_){toast('B2B დემო მონაცემების შენახვა ვერ მოხერხდა');return false;}};
  const p10Money=n=>'₾'+Number(n||0).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
  const p10Short=n=>'₾'+Number(n||0).toLocaleString('en-GB',{maximumFractionDigits:0});
  const p10Label={pending:'განხილვაში',quoted:'შეთავაზება მიღებულია',approved:'დამტკიცებული',rejected:'უარყოფილი',submitted:'გაგზავნილია',processing:'მზადდება',delivered:'მიწოდებულია',draft:'შავი ვერსია',paid:'გადახდილი (დემო)',unpaid:'გადასახდელი',all:'ყველა'};
  const p10Pill=status=>`<span class="p10-pill p10-${safe(status)}">${safe(p10Label[status]||status)}</span>`;
  const p10Title=(title,right='')=>`<div class="p10-section-heading"><h2>${safe(title)}</h2>${right}</div>`;
  const p10Box=inner=>`<section class="p10-card">${inner}</section>`;
  const p10Button=(label,action,style='yellow')=>`<button type="button" class="p10-button p10-${safe(style)}" data-act="${safe(action)}">${safe(label)}</button>`;
  const p10Field=(label,name,val='',type='text',extra='')=>`<label class="p10-field"><span>${safe(label)}</span><input type="${safe(type)}" name="${safe(name)}" value="${safe(val)}" ${extra}></label>`;
  const p10Select=(label,name,options)=>`<label class="p10-field"><span>${safe(label)}</span><select name="${safe(name)}">${options.map(([id,text])=>`<option value="${safe(id)}">${safe(text)}</option>`).join('')}</select></label>`;
  const p10Today=()=>new Date().toISOString().slice(0,10);
  const p10Match=(x)=>!state.p10Search||JSON.stringify(x).toLocaleLowerCase().includes(state.p10Search.toLocaleLowerCase());
  const p10Filter=(records)=>records.filter(x=>(state.p10Tab==='all'||x.status===state.p10Tab)&&p10Match(x));
  const p10Tabs=items=>`<div class="p10-tabs">${items.map(([id,text])=>`<button class="${state.p10Tab===id?'active':''}" data-act="p10-tab:${safe(id)}">${safe(text)}</button>`).join('')}</div>`;
  const p10SearchBar=(placeholder='ძიება')=>`<label class="p10-search">${icon('search','purple')}<input id="p10Search" type="search" value="${safe(state.p10Search)}" placeholder="${safe(placeholder)}" aria-label="${safe(placeholder)}"></label>`;
  const p10Symbol=symbol=>icon(({'📦':'package','▤':'package','📋':'package','✦':'gift','👤':'user','▣':'check-circle'})[symbol]||'grid','purple');
  const p10Row=(symbol,title,subtitle,right='',act='')=>`<article class="p10-row"><div class="p10-row-icon">${p10Symbol(symbol)}</div><div class="p10-row-main"><b>${safe(title)}</b><small>${safe(subtitle)}</small></div><div class="p10-row-side">${right}</div>${act?`<button class="p10-open" data-act="${safe(act)}" aria-label="${safe(title)} გახსნა">›</button>`:''}</article>`;
  const p10Nav=()=>{
    const tabs=[['home','home','მთავარი'],['b2b-catalog','grid','კატალოგი'],['b2b-dashboard','user','B2B'],['b2b-orders','package','შეკვეთები'],['menu','user','მენიუ']];
    return `<nav class="p10-nav" aria-label="B2B მენიუ">${tabs.map(([r,i,t])=>`<button type="button" data-act="${r==='menu'?'p10-menu':`route:${r}`}" class="${state.page===r?'active':''}">${icon(i,state.page===r?'purple':'muted')}<span>${safe(t)}</span></button>`).join('')}</nav>`;
  };
  const p10Head=()=>`<header class="p10-head"><button class="p10-hamburger" data-act="p10-menu" aria-label="B2B მენიუს გახსნა">☰</button><button class="p10-brand" data-act="route:b2b-dashboard"><span class="p10-brand-logo">${icon("grid","purple")}</span><strong>E-Shop</strong><small>BUYER / B2B</small></button><button class="p10-head-icon" data-act="route:b2b-approvals" aria-label="დამტკიცებები">${icon("bell","purple")}<sup>${state.p10.approvals.filter(x=>x.status==='pending').length||''}</sup></button><button class="p10-head-icon p10-avatar" data-act="p10-menu" aria-label="ანგარიშის მენიუ">ბ</button></header>`;
  function p10Page(title,eyebrow,description,heroTitle,heroText,number,body,stats=[],cta=''){
    return `<main class="screen p10-screen has-nav">${p10Head()}<div class="p10-crumb">კორპორაციული / B2B</div><div class="p10-heading"><h1>${safe(title)}</h1><p>${safe(description)}</p></div><section class="p10-hero"><div class="p10-hero-copy"><h2>${safe(heroTitle)}</h2><p>${safe(heroText)}</p></div>${photo('phase10-'+number+'.png','p10-hero-art')}</section>${stats.length?`<div class="p10-stats">${stats.map(([l,v,s])=>`<div class="p10-stat"><small>${safe(l)}</small><b>${safe(v)}</b><em>${safe(s||'დემო მაჩვენებელი')}</em></div>`).join('')}</div>`:''}<div class="p10-content">${body}</div>${cta?`<div class="p10-sticky">${cta}</div>`:''}<p class="p10-disclaimer">ფაზა 10 · B2B Buyer • მხოლოდ ლოკალური დემო — რეალური შესყიდვა, საბანკო ოპერაციები, დღგ და მომხმარებლის უფლებები არ სრულდება.</p></main>`;
  }
  function p10Dashboard(){const d=state.p10,pending=d.approvals.filter(x=>x.status==='pending').length;return p10Page('კომპანიის ანგარიში','DASHBOARD','კორპორაციული შესყიდვების მართვის ცენტრი','კორპორაციული ანგარიში','B2B შესყიდვები, კონტრაქტები, ლიმიტები და გუნდური მართვა ერთ სივრცეში.','91',
    p10Box(`<div class="p10-company"><span class="p10-company-icon">▥</span><div><b>${safe(d.company.name)} <span class="p10-gold">★ ${safe(d.company.tier)}</span></b><small>კომპანიის კოდი: ${safe(d.company.code)}</small><small>B2B ანგარიში • აქტიური</small></div>${p10Button('პროფილი ›','p10-company','white')}</div>`)+
    `<div class="p10-duo">${p10Box(`<b>საკრედიტო ლიმიტი</b><div class="p10-big">${p10Short(d.company.used)} <small>/ ${p10Short(d.company.limit)}</small></div><div class="p10-progress"><i style="width:${Math.min(100,d.company.used/d.company.limit*100)}%"></i></div><small>დემო გამოყენება • ${Math.round(d.company.used/d.company.limit*100)}%</small>`)}${p10Box(`<b>საჭირო დამტკიცებები</b><div class="p10-big">${pending}</div><small>ჯგუფის განხილვა</small>${p10Button('ნახვა','route:b2b-approvals','soft')}`)}</div>`+
    p10Title('სწრაფი მოქმედებები')+`<div class="p10-shortcuts">${[['📦','საბითუმო კატალოგი','b2b-catalog'],['▤','RFQ მოთხოვნა','b2b-rfqs'],['🛒','შეკვეთები','b2b-orders'],['▧','ინვოისები','b2b-invoices'],['✓','დამტკიცებები','b2b-approvals']].map(([i,n,id])=>`<button data-act="route:${id}"><span>${i}</span><small>${n}</small></button>`).join('')}</div>`+
    p10Title('ბოლო შეკვეთები',`<button data-act="route:b2b-orders">ყველა შეკვეთა ›</button>`)+p10Box(d.orders.slice(0,3).map(o=>p10Row('📦',o.id,o.supplier+' • '+o.date,`<b>${p10Short(o.amount)}</b>${p10Pill(o.status)}`,`p10-detail:order:${o.id}`)).join(''))+
    p10Title('ბოლო მოთხოვნები')+p10Box(d.rfqs.slice(0,2).map(o=>p10Row('▤',o.id,o.title,p10Pill(o.status),`p10-detail:rfq:${o.id}`)).join('')),
    [['აქტიური მოთხოვნები',String(d.rfqs.length),'RFQ'],['გუნდის წევრები',String(d.members.length),'აქტიური'],['დამტკიცებები',String(pending),'მოლოდინში']],p10Button('კორპორაციული შესყიდვების დაწყება →','route:b2b-catalog'));
  }
  function p10Catalog(){const d=state.p10,cat=state.p10Tab,rows=d.products.filter(p=>(cat==='all'||p.category===cat)&&p10Match(p));return p10Page('საბითუმო კატალოგი','CATALOG','პროდუქტები კორპორაციული შეღავათებით და MOQ პირობებით','საბითუმო შესყიდვები','მოიძიეთ პროდუქტები, შეარჩიეთ რაოდენობა და დაიწყეთ შეკვეთის პროცესი.','92',
    p10SearchBar('პროდუქტის სახელი, SKU, კატეგორია...')+p10Tabs([['all','ყველა'],['office','ოფისი'],['tech','ტექნიკა'],['furniture','ავეჯი'],['clean','ჰიგიენა'],['safety','უსაფრთხოება']])+p10Title('კორპორაციული ფასები',`<small>${rows.length} პროდუქტი</small>`)+
    `<div class="p10-products">${rows.map(p=>`<article class="p10-product"><div class="p10-product-pic">${photo(p.image)}</div><div class="p10-product-info"><h3 title="${safe(p.name)}">${safe(p.name)}</h3><div class="p10-moq">MOQ: ${p.min}</div><strong>${p10Money(p.price)} <span>/ ${safe(p.unit)}</span></strong><div class="p10-product-actions"><button class="p10-mini" data-act="p10-add:${p.id}">＋ არჩევა</button><button class="p10-mini p10-mini-light" data-act="p10-rfq-product:${p.id}">RFQ ↗</button></div></div></article>`).join('')||'<p class="p10-empty">პროდუქტები არ მოიძებნა.</p>'}</div>`+
    p10Box(`<div class="p10-basket-title"><b>შესყიდვის სია</b><strong>${Object.values(d.basket).reduce((a,b)=>a+b,0)} ერთეული</strong></div>${Object.entries(d.basket).filter(([id,n])=>n>0&&d.products.some(p=>p.id===id)).map(([id,n])=>{const p=d.products.find(x=>x.id===id);return `<div class="p10-cart-row"><small>${safe(p.name)}</small><span><button data-act="p10-dec:${id}">−</button> ${n} <button data-act="p10-add:${id}">＋</button></span><b>${p10Short(n*p.price)}</b></div>`;}).join('')||'<p class="p10-muted">აირჩიეთ პროდუქტები ზემოთ არსებული კატალოგიდან.</p>'}<div class="p10-total"><span>ჯამური ღირებულება (დემო)</span><b>${p10Money(d.products.reduce((s,p)=>s+(d.basket[p.id]||0)*p.price,0))}</b></div>`)+p10Button('ფასის მოთხოვნის გაგზავნა (RFQ) →','p10-new-rfq'),
    [['საბითუმო კატალოგი',String(d.products.length),'პროდუქტი'],['საშ. ფასდაკლება','18%','საჩვენებელი']],p10Button('შესყიდვის ორდერის შექმნა →','p10-from-basket'));
  }
  function p10Rfqs(){const d=state.p10,rows=p10Filter(d.rfqs);return p10Page('ფასის მოთხოვნები (RFQ)','REQUESTS','მომწოდებლებისთვის შეთავაზებების მოთხოვნა','მოითხოვეთ შეთავაზება','RFQ პროცესით შეადარეთ პირობები და მართეთ მოთხოვნები.','93',
    p10Title('ჩემი მოთხოვნები',`<button data-act="p10-new-rfq">＋ ახალი RFQ</button>`)+p10Tabs([['all','ყველა'],['pending','განხილვაში'],['quoted','შეთავაზება'],['approved','დამტკიცებული']])+p10Box(rows.map(x=>p10Row('📋',x.title,x.id+' • '+x.supplier+' • '+x.qty+' ცალი',`<b>${p10Short(x.price)}</b>${p10Pill(x.status)}`,`p10-detail:rfq:${x.id}`)).join('')||'<p class="p10-empty">მოთხოვნები არ მოიძებნა.</p>')+
    p10Title('მიღებული შეთავაზებები')+p10Box(d.rfqs.filter(x=>['quoted','approved'].includes(x.status)).map(x=>p10Row('✦',x.supplier,x.title,`<b>${p10Money(x.price)}</b>`,`p10-detail:rfq:${x.id}`)).join('')||'<p class="p10-empty">შეთავაზებები ჯერ არ არის.</p>')+
    p10Button('ახალი ფასის მოთხოვნის შექმნა →','p10-new-rfq'),
    [['სულ მოთხოვნები',String(d.rfqs.length),'დემო'],['შეთავაზებები',String(d.rfqs.filter(x=>x.status==='quoted').length),'დემო'],['დამტკიცებული',String(d.rfqs.filter(x=>x.status==='approved').length),'დემო']],p10Button('შესყიდვის ორდერებზე გადასვლა →','route:b2b-orders'));
  }
  function p10Orders(){const d=state.p10,rows=p10Filter(d.orders);return p10Page('შესყიდვის ორდერები','PURCHASE ORDERS','B2B შეკვეთები, დამტკიცება და მიწოდების მონიტორინგი','შესყიდვის ორდერები (PO)','გააკონტროლეთ შეკვეთები, ბიუჯეტი და მიღების პროცესები.','94',
    p10Title('შეკვეთების სია',`<button data-act="p10-new-po">＋ ახალი ორდერი</button>`)+p10SearchBar('PO ნომერი ან მომწოდებელი')+p10Tabs([['all','ყველა'],['draft','დრაფტი'],['approved','დამტკიცებული'],['processing','მუშავდება'],['delivered','მიწოდებული']])+p10Box(rows.map(o=>p10Row('📦',o.id,o.supplier+' • '+o.items+' • '+o.date,`<b>${p10Money(o.amount)}</b>${p10Pill(o.status)}`,`p10-detail:order:${o.id}`)).join('')||'<p class="p10-empty">შეკვეთები არ მოიძებნა.</p>')+
    p10Title('შესყიდვების ბიუჯეტი')+p10Box(`<div class="p10-duo-text"><strong>${p10Short(d.orders.reduce((s,x)=>s+x.amount,0))}</strong><span>შესყიდვების ჯამი</span></div><div class="p10-progress"><i style="width:70%"></i></div><p class="p10-muted">ფინანსური მონაცემები არის მხოლოდ საჩვენებელი.</p>`)+p10Button('შეკვეთების CSV ექსპორტი','p10-export:orders','soft'),
    [['ჯამური ღირებულება',p10Short(d.orders.reduce((s,x)=>s+x.amount,0)),'დემო'],['შეკვეთები',String(d.orders.length),'აქტიური'],['მიწოდებული',String(d.orders.filter(x=>x.status==='delivered').length),'დემო']],p10Button('ახალი შესყიდვის ორდერი →','p10-new-po'));
  }
  function p10Approvals(){const d=state.p10,pending=d.approvals.filter(x=>x.status==='pending'),rows=p10Filter(d.approvals);return p10Page('გუნდი და დამტკიცებები','TEAM','კორპორაციული შესყიდვების შეთანხმების პროცესი','გუნდის მართვა და დამტკიცებები','ჩამოაყალიბეთ შესყიდვების თანხმობის დემო-პროცესი.','95',
    p10Title('დამტკიცების ეტაპები')+`<div class="p10-flow"><div>${icon("cart","purple")}<small>მოთხოვნა</small></div><b>→</b><div>${icon("user","purple")}<small>შემოწმება</small></div><b>→</b><div>${icon("credit-card","purple")}<small>ბიუჯეტი</small></div><b>→</b><div>${icon("check-circle","purple")}<small>დამტკიცება</small></div></div>`+
    p10Title('გუნდის წევრები',`<button data-act="p10-new-member">＋ დამატება</button>`)+p10Box(d.members.map(m=>p10Row('👤',m.name,m.role+' • '+m.email,'',`p10-detail:member:${m.id}`)).join(''))+
    p10Title('შესყიდვების დამტკიცება',`<span class="p10-count">${pending.length} მოლოდინში</span>`)+p10Tabs([['all','ყველა'],['pending','მოლოდინში'],['approved','დამტკიცებული'],['rejected','უარყოფილი']])+p10Box(rows.map(a=>`<div class="p10-approval"><div>${p10Row('▣',a.title,a.name+' • '+a.date,`<b>${p10Money(a.amount)}</b>${p10Pill(a.status)}`)}</div>${a.status==='pending'?`<div class="p10-row-buttons"><button data-act="p10-approve:${a.id}">✓ დამტკიცება</button><button data-act="p10-reject:${a.id}">✕ უარყოფა</button></div>`:''}</div>`).join('')||'<p class="p10-empty">ჩანაწერები არ მოიძებნა.</p>')+p10Button('გუნდის წევრის დამატება','p10-new-member','soft'),
    [['გუნდის წევრები',String(d.members.length),'დემო'],['დასამტკიცებელი',String(pending.length),'მოლოდინში'],['დამტკიცებული',String(d.approvals.filter(x=>x.status==='approved').length),'დემო']],p10Button('დამტკიცებების CSV ექსპორტი →','p10-export:approvals'));
  }
  function p10Invoices(){const d=state.p10,rows=p10Filter(d.invoices),unpaid=d.invoices.filter(x=>x.status!=='paid').reduce((s,x)=>s+x.amount,0);return p10Page('ინვოისები და გადახდები','FINANCE','კორპორაციული ინვოისების და გადახდის პირობების კონტროლი','ინვოისები, ბალანსი და გადახდები','მართეთ ვადები, სტატუსები და დოკუმენტები.','96',
    p10Box('<div class="p10-banner-note"><b>გადახდის პირობები: Net 30</b><small>ინვოისი ფორმირდება და ინახება მხოლოდ დემო მონაცემებში, თანხა არ გადაირიცხება.</small></div>')+
    p10Title('ინვოისების სია',`<button data-act="p10-export:invoices">CSV ექსპორტი ↗</button>`)+p10Tabs([['all','ყველა'],['paid','გადახდილი'],['unpaid','გადასახდელი'],['pending','მოლოდინში']])+p10Box(rows.map(inv=>p10Row('▤',inv.id,inv.supplier+' · ვადა: '+inv.due,`<b>${p10Money(inv.amount)}</b>${p10Pill(inv.status)}`,`p10-detail:invoice:${inv.id}`)).join('')||'<p class="p10-empty">ინვოისები არ მოიძებნა.</p>')+
    p10Title('მაჩვენებლები')+p10Box(`<div class="p10-total"><span>გადასახდელი (საჩვენებელი)</span><strong>${p10Money(unpaid)}</strong></div><div class="p10-total"><span>გადახდილი (საჩვენებელი)</span><strong>${p10Money(d.invoices.filter(x=>x.status==='paid').reduce((s,x)=>s+x.amount,0))}</strong></div>`)+p10Button('ანგარიშგების CSV ჩამოტვირთვა →','p10-export:invoices'),
    [['ჯამი',p10Short(d.invoices.reduce((s,x)=>s+x.amount,0)),'დემო'],['გადასახდელი',p10Short(unpaid),'საჩვენებელი'],['ინვოისები',String(d.invoices.length),'სულ']],p10Button('ინვოისების ექსპორტი →','p10-export:invoices'));
  }
  function p10Modal(){if(!state.p10Menu&&!state.p10Dialog)return '';
    if(state.p10Menu)return `<div class="modal-backdrop p10-backdrop" data-act="p10-close"><div class="p10-dialog" data-stop="true"><div class="p10-dialog-header"><h2>კორპორაციული მენიუ</h2><button data-act="p10-close">✕</button></div><p class="p10-muted">კომპანიის შესყიდვების სამუშაო სივრცე · DEMO</p>${p10Routes.map(([r,n])=>`<button class="p10-menu-item" data-act="route:${r}">${safe(n)} <span>›</span></button>`).join('')}<button class="p10-menu-item" data-act="route:admin-b2b">ადმინისტრატორის B2B მოდული <span>›</span></button><button class="p10-menu-item" data-act="route:profile">მომხმარებლის პროფილი <span>›</span></button></div></div>`;
    const type=state.p10Dialog,find=(arr)=>arr.find(x=>x.id===state.p10Item),d=state.p10;
    let body='',title='';
    if(type==='company'){title='კომპანიის ანგარიში';body=`<div class="p10-dialog-copy"><b>${safe(d.company.name)}</b><p>კოდი: ${safe(d.company.code)}</p><p>დონე: ${safe(d.company.tier)}</p><p>დემო ლიმიტი: ${p10Money(d.company.limit)}</p></div>`;}
    if(type==='rfq'){const r=find(d.rfqs);if(r){title=r.id;body=`<p><b>${safe(r.title)}</b></p><p>მომწოდებელი: ${safe(r.supplier)}</p><p>რაოდენობა: ${r.qty}</p><p>თანხა: ${p10Money(r.price)}</p><p>სტატუსი: ${p10Pill(r.status)}</p>${r.status==='pending'?p10Button('დემო შეთავაზების მიღება','p10-quote:'+r.id):''}${r.status==='quoted'?p10Button('შეთავაზების დამტკიცება (დემო)','p10-accept:'+r.id):''}`;}}
    if(type==='order'){const o=find(d.orders);if(o){title='ორდერი '+o.id;body=`<p><b>${safe(o.supplier)}</b></p><p>${safe(o.items)}</p><p>რაოდენობა: ${o.qty}</p><p>ღირებულება: <b>${p10Money(o.amount)}</b></p>${p10Pill(o.status)}${o.status==='draft'?p10Button('დემო ორდერის გაგზავნა','p10-order-progress:'+o.id):''}${o.status==='processing'?p10Button('დემო მიწოდების დასრულება','p10-order-progress:'+o.id):''}`;}}
    if(type==='invoice'){const inv=find(d.invoices);if(inv){title='ინვოისი '+inv.id;body=`<p><b>${safe(inv.supplier)}</b> • ${safe(inv.po)}</p><p>თარიღი: ${safe(inv.date)}</p><p>გადახდის ვადა: ${safe(inv.due)}</p><p>თანხა: <b>${p10Money(inv.amount)}</b></p>${p10Pill(inv.status)}${inv.status!=='paid'?p10Button('მონიშნე გადახდილად (მხოლოდ დემო)','p10-mark-paid:'+inv.id):''}`;}}
    if(type==='member'){const m=find(d.members);if(m){title=m.name;body=`<p>როლი: ${safe(m.role)}</p><p>ელფოსტა: ${safe(m.email)}</p><p class="p10-muted">ამ ეკრანიდან რეალური მომხმარებლის უფლებები არ იცვლება.</p>`;}}
    if(type==='rfq-new'){title='ახალი ფასის მოთხოვნა';body=`<form id="p10RfqForm">${p10Field('მოთხოვნის დასახელება *','title','','text','required maxlength="90"')}${p10Select('პროდუქტი','product',d.products.map(p=>[p.id,p.name]))}${p10Field('რაოდენობა *','qty','10','number','required min="1" max="100000" step="1"')}${p10Field('მომწოდებელი','supplier','OfficePlus','text','maxlength="90"')}<button type="submit" class="p10-button p10-yellow">მოთხოვნის შენახვა (დემო)</button></form>`;}
    if(type==='po-new'){title='ახალი შესყიდვის ორდერი';body=`<form id="p10PoForm">${p10Select('პროდუქტი','product',d.products.map(p=>[p.id,p.name]))}${p10Field('რაოდენობა *','qty','10','number','required min="1" max="100000" step="1"')}${p10Field('მომწოდებელი *','supplier','OfficePlus','text','required maxlength="90"')}<button type="submit" class="p10-button p10-yellow">დემო ორდერის შექმნა</button></form>`;}
    if(type==='member-new'){title='გუნდის წევრის დამატება';body=`<form id="p10MemberForm">${p10Field('სახელი და გვარი *','name','','text','required maxlength="90"')}${p10Field('ელფოსტა *','email','','email','required maxlength="100"')}${p10Select('როლი','role',[['მკითხველი','მკითხველი'],['შესყიდვები','შესყიდვები'],['ფინანსები','ფინანსები']])}<p class="p10-muted">რეალური მოწვევა არ გაიგზავნება, წვდომა არ გაიცემა.</p><button type="submit" class="p10-button p10-yellow">დემო წევრის დამატება</button></form>`;}
    return `<div class="modal-backdrop p10-backdrop" data-act="p10-close"><div class="p10-dialog" data-stop="true"><div class="p10-dialog-header"><h2>${safe(title)}</h2><button data-act="p10-close" aria-label="დახურვა">✕</button></div>${body}</div></div>`;
  }
  function p10Download(what){const arr=state.p10[what];if(!Array.isArray(arr))return;const cols=[...new Set(arr.flatMap(x=>Object.keys(x)))],quote=s=>'"'+String(s??'').replace(/"/g,'""')+'"';const csv='\ufeff'+cols.map(quote).join(',')+'\r\n'+arr.map(x=>cols.map(c=>quote(x[c])).join(',')).join('\r\n');p8Download('shopeasy-b2b-'+what+'.csv',csv,'text/csv;charset=utf-8');}
  function p10Action(action,arg,arg2){const d=state.p10;
    if(action==='p10-close'){state.p10Dialog='';state.p10Menu=false;render();return;}
    if(action==='p10-menu'){state.p10Menu=true;state.p10Dialog='';render();return;}
    if(action==='p10-company'){state.p10Dialog='company';render();return;}
    if(action==='p10-tab'){state.p10Tab=arg;render();return;}
    if(action==='p10-add'){const p=d.products.find(x=>x.id===arg);if(!p)return;d.basket[arg]=Math.min(p.stock,(d.basket[arg]||0)+p.min);p10Save();render();toast('საბითუმო შესყიდვის სიაში დაემატა ✓');return;}
    if(action==='p10-dec'){const p=d.products.find(x=>x.id===arg);if(!p)return;d.basket[arg]=Math.max(0,(d.basket[arg]||0)-p.min);if(!d.basket[arg])delete d.basket[arg];p10Save();render();return;}
    if(action==='p10-rfq-product'){const p=d.products.find(x=>x.id===arg);if(!p)return;d.basket[arg]=p.min;p10Save();state.p10Dialog='rfq-new';render();return;}
    if(action==='p10-new-rfq'){state.p10Dialog='rfq-new';render();return;}
    if(action==='p10-new-po'){state.p10Dialog='po-new';render();return;}
    if(action==='p10-new-member'){state.p10Dialog='member-new';render();return;}
    if(action==='p10-detail'){state.p10Dialog=arg;state.p10Item=arg2;render();return;}
    if(action==='p10-quote'||action==='p10-accept'){const x=d.rfqs.find(r=>r.id===arg);if(!x)return;x.status=action==='p10-quote'?'quoted':'approved';p10Save();state.p10Dialog='';render();toast('RFQ დემო სტატუსი განახლებულია');return;}
    if(action==='p10-order-progress'){const x=d.orders.find(r=>r.id===arg);if(!x)return;x.status=x.status==='draft'?'submitted':x.status==='processing'?'delivered':x.status;p10Save();state.p10Dialog='';render();toast('ორდერის სტატუსი შეიცვალა მხოლოდ დემოში');return;}
    if(action==='p10-approve'||action==='p10-reject'){const x=d.approvals.find(r=>r.id===arg);if(!x||x.status!=='pending')return;x.status=action==='p10-approve'?'approved':'rejected';p10Save();render();toast('დემო დამტკიცების ჩანაწერი განახლებულია');return;}
    if(action==='p10-mark-paid'){const x=d.invoices.find(r=>r.id===arg);if(!x)return;x.status='paid';p10Save();state.p10Dialog='';render();toast('მხოლოდ დემო აღრიცხვა — რეალური გადახდა არ შესრულებულა');return;}
    if(action==='p10-export'){p10Download(arg);return;}
    if(action==='p10-from-basket'){const picked=d.products.filter(p=>(d.basket[p.id]||0)>0);if(!picked.length){toast('ჯერ აირჩიეთ პროდუქტები');return;}const total=picked.reduce((s,p)=>s+p.price*d.basket[p.id],0),number='PO-D'+Date.now().toString().slice(-7);d.orders.unshift({id:number,supplier:'საბითუმო მომწოდებელი',items:picked.map(p=>p.name).join(', ').slice(0,170),amount:+total.toFixed(2),status:'draft',date:p10Today(),qty:Object.values(d.basket).reduce((s,n)=>s+n,0)});d.basket={};p10Save();go('b2b-orders');toast('შექმნილია დემო შესყიდვის ორდერი '+number);return;}
  }
  function p10Submit(e){const form=e.target,id=form.id;if(!['p10RfqForm','p10PoForm','p10MemberForm'].includes(id))return false;e.preventDefault();if(!form.reportValidity())return true;const d=state.p10,fd=new FormData(form),value=(k,n=120)=>String(fd.get(k)||'').trim().slice(0,n);
    if(id==='p10MemberForm'){const name=value('name',90),email=value('email',100);if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){toast('შეამოწმე მონაცემები');return true;}d.members.push({id:'MB-D'+Date.now().toString().slice(-7),name,email,role:value('role',30)});p10Save();state.p10Dialog='';render();toast('დემო გუნდის წევრი დამატებულია — მოწვევა არ გაგზავნილა');return true;}
    const p=d.products.find(x=>x.id===value('product')),qty=Number(fd.get('qty')),supplier=value('supplier',90);if(!p||!Number.isInteger(qty)||qty<1||qty>100000||!supplier){toast('შეამოწმე ფორმა');return true;}
    if(id==='p10RfqForm'){d.rfqs.unshift({id:'RFQ-D'+Date.now().toString().slice(-7),title:value('title',90)||p.name,supplier,qty,price:+(qty*p.price).toFixed(2),status:'pending',date:p10Today()});p10Save();state.p10Dialog='';go('b2b-rfqs');toast('დემო RFQ შეიქმნა, რეალურად არ გაგზავნილა');return true;}
    if(id==='p10PoForm'){d.orders.unshift({id:'PO-D'+Date.now().toString().slice(-7),supplier,items:p.name,amount:+(qty*p.price).toFixed(2),status:'draft',date:p10Today(),qty});p10Save();state.p10Dialog='';go('b2b-orders');toast('შექმნილია ახალი დემო შესყიდვის ორდერი');return true;}
    return true;
  }


  // 2026 Premium storefront: accessible, data-driven, uses the same shop state.
  function referenceHeader() {
    return '<header class="ref-header" aria-label="ShopEasy ჰედერი">'+
      '<button class="ref-logo" type="button" data-act="route:home" aria-label="ShopEasy მთავარი">'+
      '<span class="ref-logo-figure">'+photo('brand-bags.png')+'</span>'+
      '<span class="ref-logo-name"><strong>shop<span>easy</span><i>.</i></strong><small>შენი ყოველდღიური ონლაინ მაღაზია</small></span></button>'+
      '<div class="ref-header-buttons">'+
      ('<button type="button" class="ref-header-icon" data-act="route:notifications" aria-label="შეტყობინებები">'+icon('bell')+'</button>'+
      '<button type="button" class="ref-header-icon" data-act="route:favorites" aria-label="რჩეულები">'+icon('heart')+'</button>')+
      '</div></header>';
  }
  function referenceBackButton(fallback='home'){
    return '<div class="ref-back-row"><button type="button" class="ref-back-button" data-act="back:'+safe(fallback)+'" aria-label="უკან დაბრუნება">'+
      '<span class="ref-back-circle">'+icon('arrow-left','purple')+'</span><span>უკან</span></button></div>';
  }
  function referenceTop(label,heading,sub,extra,back='home') {
    return '<div class="ref-section-header">'+referenceBackButton(back)+
      (label?'<span class="ref-pretitle"><span aria-hidden="true">✦</span> '+safe(label)+'</span>':'')+
      '<div class="ref-section-row"><div><h1>'+safe(heading)+'</h1>'+(sub?'<p>'+safe(sub)+'</p>':'')+'</div>'+
      (extra||'')+'</div></div>';
  }
  // Common mobile header: back icon, centered page title, no extra subtitle.
  function referenceCompactHeading(title,back='home'){
    return '<div class="ref-categories-heading ref-simple-heading">'+
      '<button class="ref-back-button ref-categories-go-back" type="button" data-act="back:'+safe(back)+'" aria-label="უკან დაბრუნება">'+icon('arrow-left','purple')+'</button>'+
      '<div class="ref-categories-heading-text"><h1>'+safe(title)+'</h1></div>'+
      '<span class="ref-categories-heading-spacer" aria-hidden="true"></span></div>';
  }
  const HOME_SEARCH_LIMIT=24;
  let homeSearchDraft='',homeSearchTerm='',homeSearchLimit=HOME_SEARCH_LIMIT,homeSearchTimer=0;
  let homeSearchCache=null;
  function referenceSearchBox(inline=false) {
    if(inline) {
      return '<div class="ref-search-row se-home-search-row">'+
        '<form id="seHomeSearchForm" class="ref-search-input se-home-search-form" role="search" aria-label="მთავარ გვერდზე პროდუქტების ძებნა">'+
        '<button type="submit" class="se-home-search-submit" aria-label="ძებნა">'+icon('search')+'</button>'+
        '<input id="seHomeSearch" name="q" type="search" value="'+safe(homeSearchDraft)+'" maxlength="80" autocomplete="off" enterkeyhint="search" placeholder="რას ეძებ დღეს?" aria-label="პროდუქტის ძებნა" aria-controls="seHomeSearchResults">'+
        '<button type="button" class="se-home-search-clear" data-act="home-search-clear" aria-label="ძებნის გასუფთავება"'+(homeSearchDraft?'':' hidden')+'>×</button></form>'+
        '<button class="ref-scan-button" type="button" data-act="scan" aria-label="სკანირება">'+icon('scan')+'</button></div>';
    }
    return '<div class="ref-search-row">'+
      '<button class="ref-search-input" type="button" data-act="route:search">'+icon('search')+'<span>რას ეძებ დღეს?</span></button>'+
      '<button class="ref-scan-button" type="button" data-act="scan" aria-label="სკანირება">'+icon('scan')+'</button></div>';
  }
  function homeSearchMatches(term){
    if(homeSearchCache?.items===state.items&&homeSearchCache.categories===categories&&homeSearchCache.len===state.items.length&&homeSearchCache.term===term)return homeSearchCache.matches;
    const engine=window.ShopEasyPublicStore&&window.ShopEasyCatalogUpgrades;
    const fold=x=>String(x??'').normalize('NFC').toLocaleLowerCase('ka');
    const words=fold(term).split(/\s+/u);
    const matches=enabledCatalogProducts()
      .map(p=>[p,engine?engine.rank(p,term):words.every(w=>fold([p.title,p.name,p.brand,p.sku,p.id].join(' ')).includes(w))?0:-1])
      .filter(([,rank])=>rank>=0).sort((a,b)=>b[1]-a[1]).map(([p])=>p);
    homeSearchCache={items:state.items,categories,len:state.items.length,term,matches};
    return matches;
  }
  const catalogRetryButton=()=>'<button class="se-catalog-retry" type="button" data-act="catalog-retry">ხელახლა ჩატვირთვა</button>';
  const catalogUnavailable=(message='კატალოგთან კავშირი ვერ დამყარდა.')=>
    '<div class="se-catalog-recovery"><p role="status">'+safe(message)+'</p>'+catalogRetryButton()+'</div>';
  function referenceHomeSearchResults(){
    if(!homeSearchDraft.trim())return '';
    if(!homeSearchTerm||homeSearchTerm!==homeSearchDraft.trim()||state.catalogStatus==='loading')
      return '<p class="se-home-search-summary" role="status">პროდუქტები იძებნება…</p>';
    if(state.catalogStatus!=='ready')
      return catalogUnavailable('ძიებისთვის კატალოგი სრულად ვერ ჩაიტვირთა.');
    const matches=homeSearchMatches(homeSearchTerm);
    return '<div class="se-home-search-heading"><h2>ძიების შედეგები</h2><p role="status">'+
      (matches.length?'ნაპოვნია '+matches.length+' პროდუქტი':'პროდუქტი ვერ მოიძებნა')+'</p></div>'+
      (matches.length?'<div class="ref-product-grid">'+matches.slice(0,homeSearchLimit).map((p,i)=>referenceProductCard(p,i)).join('')+'</div>'+
        (homeSearchLimit<matches.length?'<button type="button" class="se-home-search-more" data-act="home-search-more">მეტი პროდუქტის ჩვენება</button>':''):
        '<p class="se-home-search-summary">სცადე სხვა დასახელება, ბრენდი ან პროდუქტის კოდი.</p>'+
        '<div class="se-empty-filters"><button type="button" class="se-category-button secondary" data-act="home-search-clear" aria-label="ძიების გასუფთავება">ძიება: '+safe(homeSearchTerm)+' <b aria-hidden="true">×</b></button></div>');
  }
  function paintHomeSearch(){
    const main=document.querySelector('main.ref-home'),slot=main?.querySelector('#seHomeSearchResults');
    if(!slot)return;
    const searching=!!homeSearchDraft.trim();
    main.classList.toggle('se-home-search-active',searching);
    slot.hidden=!searching;
    slot.setAttribute('aria-busy',String(searching&&(homeSearchTerm!==homeSearchDraft.trim()||state.catalogStatus==='loading')));
    unregisterHomePhotos(slot);
    slot.innerHTML=referenceHomeSearchResults();
    registerHomePhotos(slot);
    const clear=main.querySelector('.se-home-search-clear');if(clear)clear.hidden=!homeSearchDraft;
  }
  function updateHomeSearch(value,settle=false){
    homeSearchDraft=value.slice(0,80);
    clearTimeout(homeSearchTimer);
    const term=homeSearchDraft.trim();
    if(term!==homeSearchTerm)homeSearchLimit=HOME_SEARCH_LIMIT;
    if(settle||!term){
      homeSearchTerm=term;
      if(settle&&term){
        state.history=[term,...state.history.filter(v=>v!==term)].slice(0,5);
        save();
      }
    }else if(term!==homeSearchTerm)homeSearchTimer=setTimeout(()=>{
      if(state.page!=='home'||term!==homeSearchDraft.trim())return;
      homeSearchTerm=term;paintHomeSearch();
    },160);
    paintHomeSearch();
  }
  function homeCardImages(p){
    return [...new Set((Array.isArray(p.images)&&p.images.some(Boolean)?p.images:[p.image]).filter(path=>typeof path==='string'&&path.trim()))];
  }
  function productCardView(p){
    const pairs=selectedOptions(p), resolved=ShopVariants.resolve(p,Object.fromEntries(pairs));
    const valid=!p.variants?.length||Boolean(resolved.match);
    const images=[...new Set((resolved.images.length?resolved.images:homeCardImages(p)))];
    const levels=[p.stockLevel,resolved.match?.stockLevel].filter(n=>Number.isInteger(n)&&n>=1&&n<=4);
    return {pairs,images,colorPhotoMissing:resolved.colorPhotoMissing,price:resolved.price,oldPrice:resolved.oldPrice,stock:valid?resolved.stock:0,stockLevel:levels.length?Math.min(...levels):null};
  }
  function referenceProductCard(p,n,home=false) {
    if(!p)return '';
    const condition=window.ShopEasyPublicStore?window.ShopEasyCatalogUpgrades?.conditionFor(p):'';
    const title=window.ShopEasyGrowth?.title(p)||p.title;
    const {pairs,price,oldPrice,stock,stockLevel,images,colorPhotoMissing}=productCardView(p),multiple=images.length>1,orderKey=variantKey(p,pairs);
    const sale=oldPrice>price&&oldPrice>0?Math.round((1-price/oldPrice)*100):0;
    const previous=homeCardMemory.get(p.id);
    const index=images.includes(previous?.photo)?images.indexOf(previous.photo):0,paused=Boolean(previous?.paused);
    const route='#/'+detailRoute(p,pairs);
    const imageLabel=title||'პროდუქტის ფოტო';
    const priority=!home&&n===0&&state.page==='results'?' fetchpriority="high"':'';
    const media='<a class="se-home-product-photo" href="'+safe(route)+'" data-act="product:'+safe(orderKey)+'" aria-label="'+safe(title)+'">'+
      '<img class="ref-product-png" src="'+safe(cardPath(images[index]||p.image||'category-placeholder.png'))+'" alt="'+safe(imageLabel+(colorPhotoMissing?' — საერთო ფოტო':''))+'" loading="lazy" decoding="async" draggable="false"'+priority+'></a>';
    const dots=()=>images.map((_,i)=>'<i'+(i===index?' class="current"':'')+'></i>').join('');
    const gallery=multiple?'<div class="se-home-photo-controls" role="group" aria-label="ფოტოები — '+safe(title)+'">'+
      '<button type="button" data-home-photo-action="prev" aria-label="წინა ფოტო">‹</button>'+
      '<span class="se-home-photo-count" aria-hidden="true">'+(index+1)+' / '+images.length+'</span><span class="se-card-dots" aria-hidden="true">'+dots()+'</span>'+
      '<button type="button" data-home-photo-action="next" aria-label="შემდეგი ფოტო">›</button>'+
      (home?'<button type="button" data-home-photo-action="pause" aria-label="ფოტოების ავტომატური მოძრაობის გაჩერება" aria-pressed="'+paused+'"><span aria-hidden="true">'+(paused?'▶':'Ⅱ')+'</span></button>':'')+
      '<span class="se-home-photo-status" role="status" aria-atomic="true"></span></div>':'';
    const heart='<button class="ref-heart" type="button" data-act="wish:'+safe(p.id)+'" aria-pressed="'+state.wishes.has(p.id)+'" aria-label="'+(state.wishes.has(p.id)?'რჩეულებიდან წაშლა':'რჩეულებში დამატება')+'">'+icon('heart','white')+'</button>';
    const shippingInfo=p.sellerId?'<button class="se-card-shipping" type="button" data-act="product-delivery:'+safe(orderKey)+'" aria-label="მიწოდების პირობები" title="მიწოდების პირობები">'+icon('truck','white')+'</button>':'';
    const count=Math.floor(Number(p.reviews)),average=Number(p.rating);
    const rated=Number.isSafeInteger(count)&&count>0&&average>=1&&average<=5;
    const ratingLabel=rated?'რეიტინგი '+average.toFixed(1)+' / 5 · '+count+' შეფასება':'შეფასება ჯერ არ არის';
    const ratingLine='<div class="se-card-review-line" role="img" aria-label="'+ratingLabel+'" title="'+ratingLabel+'"><span class="se-card-review-stars" aria-hidden="true">'+
      Array.from({length:5},(_,i)=>'<span style="--star-fill:'+(rated?Math.round(Math.max(0,Math.min(1,average-i))*100):0)+'%"><i>★</i></span>').join('')+'</span>'+
      (rated?'<small aria-hidden="true">'+average.toFixed(1)+' ('+count+')</small>':'')+'</div>';
    const testListing=window.ShopEasyPublicStore&&isTestListing(p);
    const stockText=testListing?'სატესტო მარაგი':Number.isFinite(stock)?(stock>0?'მარაგშია':'ცარიელია'):'';
    const stockBand=testListing?'unknown':stock<=0?0:stockLevel??'unknown';
    const stockHint=testListing?'სატესტო მარაგი':({0:'ცარიელია',1:'კრიტიკულად დაბალი მარაგი',2:'დაბალი მარაგი',3:'საშუალო მარაგი',4:'მაღალი მარაგი'})[stockBand]||'მარაგშია';
    const groups=optionGroups(p),color=groups.find(g=>groupKind(g)==='color'),first=Object.fromEntries(pairs);
    const colorValues=color?color.values.slice(0,5):[];
    const colors=colorValues.length?'<div class="se-card-colors" role="group" aria-label="ფერი">'+colorValues.map((value,i)=>{
      const shade=swatchColor(value,color),on=first[color.id]===value;
      const selection={...first,[color.id]:value},resolved=ShopVariants.resolve(p,selection);
      const disabled=optionUnavailable(p,color,value)||resolved.stock<=0||(p.variants?.length&&!resolved.match);
      const caption=value+(disabled?' — მიუწვდომელია':'');
      return '<button class="se-card-color" type="button" data-act="card-color:'+safe(p.id)+':'+i+'" title="'+safe(caption)+'" aria-label="'+safe(caption)+'" aria-pressed="'+on+'"'+(disabled?' disabled':'')+'><span aria-hidden="true"'+(shade?' style="--card-swatch:'+safe(shade)+'"':'')+'>'+(!shade?'?':'')+'</span></button>';
    }).join('')+(color.values.length>5?'<small>+'+(color.values.length-5)+'</small>':'')+'</div>':'';
    const quickBuy=stock>0&&(!window.ShopEasyPublicStore||p.sellerId)&&(!cardOrders()||window.ShopEasyStripeSandbox===true&&p.currency==='GEL');
    const buyAct=quickBuy&&window.ShopEasyPublicStore&&(!cardOrders()||window.ShopEasyStripeSandbox===true)?'checkout-product:':'product:';
    return '<article class="ref-product se-luxe-card'+(home?' se-home-product':'')+(sale?' shop-discounted':'')+'"'+
      ' data-act="product:'+safe(p.id)+'"'+(multiple?' data-home-photo-card data-product-id="'+safe(p.id)+'" data-photo-index="'+index+'" data-photo-paused="'+paused+'"':'')+
      ' style="--ref-delay:'+(Math.min(n%50,8)*35)+'ms">'+
      '<div class="ref-product-image">'+media+(sale?'<span class="se-card-sale">−'+sale+'%</span>':'')+gallery+
      '<div class="se-card-media-buttons">'+heart+shippingInfo+'</div></div><div class="ref-product-meta">'+
      ratingLine+'<div class="se-home-product-title"><h3 title="'+safe(title)+'">'+safe(title)+'</h3></div>'+
      (testListing?'<span class="se-demo-product-badge">სატესტო პროდუქტი</span>':'')+
      (condition?'<span class="se-extra-condition">'+safe(condition)+'</span>':'')+
      '<div class="ref-product-price"><div class="shop-price-pair"><span class="ref-new-price">'+pound(price,p.currency)+'</span>'+(sale?'<del>'+pound(oldPrice,p.currency)+'</del>':'')+'</div>'+
      (stockText?'<span class="se-card-stock" data-stock-level="'+stockBand+'" title="'+stockHint+'"><span aria-hidden="true">'+stockText+'</span><span class="se-card-stock-sr">'+stockHint+'</span></span>':'')+'</div>'+
      colors+(window.ShopEasyPublicStore&&colorPhotoMissing?'<small class="se-variant-photo-note">საერთო ფოტო</small>':'')+'<div class="se-card-actions">'+
      '<button class="se-card-buy" type="button" data-act="'+buyAct+safe(orderKey)+'" aria-label="'+(quickBuy?'შეიძინე':'დეტალები')+': '+safe(title)+'">'+icon('cart','purple')+'<span>'+(quickBuy?'შეიძინე':'დეტალები')+'</span></button>'+
      '<button type="button" class="ref-cart-add" data-act="add:'+safe(orderKey)+'"'+(stock<=0?' disabled':'')+'><span class="se-card-cart-icon" aria-hidden="true">'+icon('cart','white')+'</span><span class="se-card-cart-label">კალათაში</span></button>'+
      '</div></div></article>';
  }
  let categoryPopularity=new Map();
  function loadCategoryPopularity(rows){
    categoryPopularity=new Map();
    if(!Array.isArray(rows))return;
    for(const root of rows)if(root&&!root.parent_id&&typeof root.id==='string'&&
      typeof root.popularity==='number'&&Number.isFinite(root.popularity)&&root.popularity>=0)
      categoryPopularity.set(root.id,root.popularity);
  }
  function enabledRootCategories(){
    return cloud&&state.catalogStatus!=='ready'&&!state.catalogCategoriesReady?[]:categories.filter(c=>c[3]!==false);
  }
  function popularRootCategories(){
    return enabledRootCategories().map((category,index)=>({category,index,score:categoryPopularity.get(category[0])||0}))
      .sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.category);
  }
  function storefrontCarousel(label){
    const slide=promoSlides[state.promoIndex%promoSlides.length];
    return (slide?'<section data-storefront-carousel class="ref-hero hero-banner '+safe(slide.theme)+'" aria-roledescription="სლაიდშოუ" aria-label="'+safe(label)+'" tabindex="0">'+
      '<span class="ref-hero-halo" aria-hidden="true"></span>'+
      '<span class="ref-hero-arc ref-arc-one" aria-hidden="true"></span><span class="ref-hero-arc ref-arc-two" aria-hidden="true"></span>'+
      '<div class="ref-hero-copy"><span class="eyebrow"><span class="ref-flash">⚡</span>'+safe(slide.eyebrow)+'</span>'+
      '<h2 class="discount">'+safe(slide.discount)+'</h2>'+
      '<p class="ref-hero-sub">'+safe(slide.subline||'')+'</p>'+
      '<button class="pill-cta" type="button" data-act="'+safe(slide.action||'sale')+'">'+safe(slide.cta)+'</button></div>'+
      photo(publicBannerArtwork(slide.image),'banner-headphones','data-banner-art loading="eager" fetchpriority="high" decoding="async"')+
      '<span class="sale-sign"'+(!slide.badge?' hidden':'')+'>'+safe(slide.badge)+'</span>'+
      (promoSlides.length>1?'<button class="ref-arrow ref-arrow-left" data-act="ref-prev" type="button" aria-label="წინა შეთავაზება">‹</button>'+
      '<button class="ref-arrow ref-arrow-right" data-act="ref-next" type="button" aria-label="შემდეგი შეთავაზება">›</button>'+
      '<span class="ref-hero-progress" aria-hidden="true"><span></span></span><button type="button" class="shop-promo-toggle" data-act="promo-pause" aria-label="სლაიდშოუს გაჩერება" aria-pressed="'+!!state.promoPaused+'">'+(state.promoPaused?'▶':'Ⅱ')+'</button>':'')+'</section>'+
      (promoSlides.length>1?'<div class="dots home-promo-dots ref-slide-dots" role="group" aria-label="სლაიდების არჩევა">'+
      promoSlides.map((s,i)=>'<button type="button" class="'+(i===state.promoIndex?'on':'')+'" data-act="promo:'+i+'" aria-pressed="'+(i===state.promoIndex)+'" aria-label="სლაიდი '+(i+1)+'"></button>').join('')+'</div>':'') : (window.ShopEasyStudio?.homeBannerNotice?.()||''));
  }
  let carouselRevision=0;
  function renderPublicCarousel(){
    carouselRevision++;
    const slot=document.querySelector('[data-storefront-carousel-slot]');
    if(!slot)return;
    updatePublicCarouselSlot(slot);
  }
  function updatePublicCarouselSlot(slot){
    const label=slot.dataset.storefrontCarouselSlot;
    slot.innerHTML=storefrontCarousel(label);
    slot.dataset.carouselRevision=String(carouselRevision);
    const hero=slot.querySelector('[data-storefront-carousel]');
    if(hero)hero.dataset.paused=String(!!state.promoPaused);
    schedulePromo();
  }
  function carouselSlot(label){
    const inner=storefrontCarousel(label);
    return window.ShopEasyPublicStore?'<div style="display:contents" data-storefront-carousel-slot="'+safe(label)+'" data-carousel-revision="'+carouselRevision+'">'+inner+'</div>':inner;
  }
  const categoryRailGlyphs={
    'electronics':'phone','el-phones':'phone','el-computers-networking':'grid','el-audio-video':'mic',
    'el-tv-home-theater':'grid','el-imaging':'scan','el-wearables':'clock','el-smart-home':'home',
    'el-office-pos':'credit-card','el-communications':'phone','home':'home','smart-home':'home',
    'beauty':'heart','wellness':'heart','gifts':'gift','party':'gift','security':'shield','photo-video':'scan','music':'mic'
  };
  function referenceCategoryRailCard({id,title,image,action,products,children}){
    const summary=Number(products||0)+' პროდუქტი'+(children?' · '+children+' ტიპი':'');
    const glyph=Object.hasOwn(categoryRailGlyphs,id)?categoryRailGlyphs[id]:'grid';
    return '<button type="button" class="se-category-rail-card" data-act="'+safe(action)+'" aria-label="'+safe(title+', '+summary)+'">'+
      '<span class="se-category-rail-art" aria-hidden="true">'+categoryArtwork(image,'se-category-rail-image')+'</span>'+
      '<span class="se-category-rail-body"><b>'+safe(title)+'</b><span class="se-category-rail-info" aria-hidden="true">'+
      '<span class="se-category-rail-icon">'+icon(glyph,'purple')+'</span><small>'+safe(summary)+'</small>'+
      '<span class="se-category-rail-arrow">→</span></span></span></button>';
  }
  function referenceCategoryRail(cards,label,kind='tree'){
    if(!cards.length)return '';
    const nav=dir=>'<button type="button" class="se-category-rail-nav '+dir+'" data-act="category-rail:'+dir+'" aria-label="'+
      (dir==='prev'?'მარცხნივ გადაფურცვლა':'მარჯვნივ გადაფურცვლა')+'">'+(dir==='prev'?'‹':'›')+'</button>';
    return '<div class="se-category-rail-shell">'+
      '<div class="se-category-rail '+(kind==='home'?'ref-home-category-rail':'tree-cards-rail')+'" role="region" aria-label="'+safe(label)+'" tabindex="0">'+cards.join('')+'</div>'+
      (cards.length>1?nav('prev')+nav('next'):'')+'</div>';
  }
  function referenceHome(){
    homeFeedOrder=personalizedFeed();
    const homeCategories=popularRootCategories(),totals=new Map();
    for(const product of homeFeedOrder)totals.set(product.category,(totals.get(product.category)||0)+1);
    const searching=!!homeSearchDraft.trim();
    return '<main class="screen has-nav ref-screen ref-home home-screen'+(searching?' se-home-search-active':'')+'">'+
      '<section class="ref-home-intro"><p><span>✦</span> '+(cloud?'ონლაინ მაღაზია':'ახალი დღე, ახალი შემოთავაზებები')+'</p>'+
      '<h1>შეარჩიე ის, რაც <em>გიყვარს.</em></h1></section>'+
      referenceSearchBox(true)+
      '<section class="se-home-search-results" id="seHomeSearchResults" aria-label="ძიების შედეგები"'+(searching?'':' hidden')+' aria-busy="'+(searching&&(homeSearchTerm!==homeSearchDraft.trim()||state.catalogStatus==='loading'))+'">'+referenceHomeSearchResults()+'</section>'+
      carouselSlot('მთავარი გვერდის ბანერები')+
      (window.ShopEasyGrowth?.reminder('home',Object.keys(state.cart).some(k=>qty(k)>0))||'')+
      (window.ShopEasyGrowth?.showcase()||'')+
      '<div class="ref-caption-row se-feed-heading"><h2>კატეგორიები</h2>'+
      '<button type="button" class="se-feed-link" data-act="route:categories">ყველა კატეგორია <b aria-hidden="true">→</b></button></div>'+
      referenceCategoryRail(homeCategories.map(([id,title,image])=>referenceCategoryRailCard({
        id,title,image,action:'category:'+id,products:totals.get(id)||0,children:window.ShopEasyTree?.children(id)?.length||0
      })),'მთავარი კატეგორიები','home')+
      productFeed('შენთვის შერჩეული','<button type="button" class="se-feed-link" data-act="browse-all">ყველა პროდუქტი <b aria-hidden="true">→</b></button>')+
      (!cloud?'<p class="ref-demo">საჩვენებელი პროდუქტები • გადახდები დემო რეჟიმშია</p>':'')+'</main>';
  }
  function productFeed(title,more=''){
    const loaded=Math.min(state.homeVisibleCount,homeFeedOrder.length);
    return '<section class="se-catalog-feed" aria-labelledby="seProductFeedTitle">'+
      '<div class="ref-caption-row se-feed-heading ref-featured-heading"><h2 id="seProductFeedTitle">'+safe(title)+'</h2>'+more+'</div>'+
      '<div class="ref-product-grid" id="refHomeProductGrid" data-loaded="'+loaded+'">'+homeFeedMarkup()+'</div>'+
      (loaded<homeFeedOrder.length?'<div class="ref-feed-sentinel" id="refFeedSentinel" role="status"><small>ნაჩვენებია '+loaded+' / '+homeFeedOrder.length+'</small></div>':'')+
      (state.catalogStatus==='unavailable'?catalogUnavailable(homeFeedOrder.length?'კატალოგის ნაწილი ვერ ჩაიტვირთა.':'კატალოგთან კავშირი ვერ დამყარდა.'):
      !homeFeedOrder.length?'<div class="se-feed-empty" role="status">'+
      (state.catalogStatus==='loading'?'პროდუქტები იტვირთება…':'პროდუქცია ჯერ არ არის.')+'</div>':'')+'</section>';
  }
  const DEMO_CATALOG_PAGE_SIZE=24;
  function referenceDemoCatalog(){
    const items=enabledCatalogProducts(true);
    const query=new URLSearchParams(location.hash.split('?')[1]||'');
    const pages=Math.max(1,Math.ceil(items.length/DEMO_CATALOG_PAGE_SIZE));
    const page=Math.min(pages,Math.max(1,Number.parseInt(query.get('page'),10)||1));
    const rows=items.slice((page-1)*DEMO_CATALOG_PAGE_SIZE,page*DEMO_CATALOG_PAGE_SIZE);
    return '<main class="screen has-nav ref-screen ref-results">'+referenceCompactHeading('სატესტო კატალოგი')+
      '<aside class="se-demo-catalog-note"><p><strong>მხოლოდ სატესტო პროდუქტები.</strong> აქ შეგიძლია მოსინჯო შეძენა. თანხა არ ჩამოგეჭრება.</p></aside>'+
      (rows.length?'<div class="ref-product-grid">'+rows.map((p,i)=>referenceProductCard(p,i)).join('')+'</div>':
        '<p class="ref-empty" role="status">'+(state.catalogStatus==='unavailable'?'კატალოგთან კავშირი ვერ დამყარდა.':state.catalogStatus==='loading'?'პროდუქტები იტვირთება…':'სატესტო პროდუქტი ჯერ არ არის.')+'</p>')+
      (pages>1?'<nav class="se-demo-catalog-pages" aria-label="სატესტო კატალოგის გვერდები">'+
        (page>1?'<a href="#/demo-catalog?page='+(page-1)+'">წინა</a>':'')+'<span>'+page+' / '+pages+'</span>'+
        (page<pages?'<a href="#/demo-catalog?page='+(page+1)+'">შემდეგი</a>':'')+'</nav>':'')+'</main>';
  }
  function referenceCategories(){
    if(state.catalogStatus==='ready')window.ShopEasyGrowth?.remember('categories');
    const display=enabledRootCategories();
    const empty=state.catalogStatus==='loading'?'კატეგორიები იტვირთება…':'კატეგორიები ჯერ არ არის დამატებული.';
    return '<main class="screen has-nav ref-screen ref-categories">'+
      referenceCompactHeading('კატეგორიები')+
      referenceSearchBox()+
      (cloud?carouselSlot('კატეგორიების ბანერები'):
      '<button type="button" class="ref-category-promo" data-act="browse-all">'+
      '<div><span>⚡ ShopEasy არჩევანი</span><strong>ყველაფერი შენთვის</strong><small>იპოვე სასურველი ერთ სივრცეში</small>'+
      '<b class="ref-cta-small">დათვალიერება →</b></div>'+photo('shopping-bags.png')+'</button>')+
      (display.length?'<div class="ref-bigcategory-grid se-category-grid se-root-category-grid" role="group" aria-label="ყველა კატეგორია">'+display.map(([id,label,img],i)=>
       '<button type="button" class="ref-bigcategory" style="--ref-delay:'+Math.min(i*45,280)+'ms" data-act="category:'+safe(id)+'" aria-label="'+safe(label)+'">'+
       '<span class="ref-category-visual" aria-hidden="true">'+categoryArtwork(img,'ref-category-art')+'</span>'+
       '<b>'+safe(label)+'</b><i aria-hidden="true">→</i></button>').join('')+'</div>':state.catalogStatus==='unavailable'?catalogUnavailable('კატეგორიები ვერ ჩაიტვირთა.'):'<p class="ref-empty" role="status">'+empty+'</p>')+'</main>';
  }
  function referenceSearch(){
    return '<main class="screen has-nav ref-screen ref-search-page">'+
      referenceTop('აირჩიე მარტივად','ძებნა','იპოვე სასურველი პროდუქტი')+
      searchbox('search','')+
      (cloud?'':'<div class="ref-caption-row"><div><small>სწრაფი ძიება</small><h2>პოპულარული მოთხოვნები</h2></div></div>'+
      '<div class="ref-search-chips">'+['ყურსასმენები','საათი','iPhone','სპორტული ფეხსაცმელი','კოსმეტიკა'].map(q=>
       '<button data-act="query:'+safe(q)+'" type="button">⌕ '+safe(q)+'</button>').join('')+'</div>')+
      '<div class="ref-caption-row"><div><small>შენი ისტორია</small><h2>ბოლო ძიებები</h2></div></div>'+
      '<div class="ref-search-history">'+state.history.slice(0,5).map(q=>
       '<button type="button" data-act="query:'+safe(q)+'">'+icon('clock')+'<span>'+safe(q)+'</span><b>→</b></button>').join('')+'</div>'+
      '<div class="ref-search-decor">'+photo('shopping-bags.png')+'</div></main>';
  }
  function referenceResults(){
    if(window.ShopEasyPublicStore&&state.catalogStatus!=='ready')return '<main class="screen has-nav ref-screen ref-results">'+referenceCompactHeading('პროდუქტები','search')+
      (state.catalogStatus==='unavailable'?catalogUnavailable():'<p class="ref-empty" role="status">კატალოგი იტვირთება…</p>')+'</main>';
    const base=filtered(),discover=window.ShopEasyPublicStore&&window.ShopEasyStudio?.globalCatalogDiscovery?.(base);
    const products=discover?.products||base;
    return '<main class="screen has-nav ref-screen ref-results">'+
      referenceTop('მაღაზიის კატალოგი','პროდუქტები',products.length+' პროდუქტი','','categories')+
      '<div class="ref-results-actions"><button type="button" data-act="route:search">'+icon('search')+' ძებნა</button>'+
      '<button type="button" data-act="toggle-discount">'+icon('filter')+' '+(state.discounted?'ფასდაკლებები ✓':'ფილტრი')+'</button>'+
      '<button type="button" data-act="sort">'+icon('sort')+' დალაგება</button></div>'+(discover?.markup||'')+
      (products.length?'<div class="ref-product-grid">'+products.map((p,i)=>referenceProductCard(p,i)).join('')+'</div>':
        '<div class="ref-empty">'+photo('shopping-bags.png')+'<h2>პროდუქტი ვერ მოიძებნა</h2>'+
        (discover?.emptyMarkup?'<p>მოხსენი ერთი პირობა და დანარჩენი შენარჩუნდება.</p>'+discover.emptyMarkup:
         '<p>სცადე სხვა საძიებო სიტყვა ან გახსენი ყველა პროდუქტი.</p>')+
        '<button data-act="reset-filter" class="ref-primary" type="button">ყველა პროდუქტის ნახვა →</button></div>')+
      (window.ShopEasyPublicStore?(window.ShopEasyGrowth?.catalogTools()||''):'')+'</main>';
  }

  function hydrateDetailLink(id,query,key){
    const p=state.items.find(row=>row.id===id);
    if(!p)return;
    const raw=query.get('options'),scope=key+':'+id+':'+(raw===null?'':raw);
    if(scope===state.detailSharedScope)return;
    state.detailSharedScope=scope;
    state.detailSharedOptions=null;state.detailSharedInvalid=false;
    if(raw===null)return;
    const pairs=query.getAll('options').length===1?ShopVariants.sharedOptions(p,raw):null;
    if(!pairs){state.detailSharedInvalid=true;return;}
    state.detailSharedOptions={id,pairs};state.detailSlide=0;state.detailQty=1;
  }
  function detailRoute(p,pairs=selectedOptions(p)){
    const query=new URLSearchParams({id:p.id}),options=JSON.stringify(pairs);
    if(ShopVariants.sharedOptions(p,options))query.set('options',options);
    return 'detail?'+query;
  }
  function detailShareUrl(p){
    const url=new URL(location.pathname,location.origin);
    url.hash='/'+detailRoute(p);
    return url.href;
  }
  function productGallery(p){if(!p)return [];return ShopVariants.resolve(p,{...Object.fromEntries(p.selectedOptions||selectedOptions(p)),__legacyColor:detailTone(p)}).images;}
  function purchaseDetailSelection(){
    const p=baseItem(state.product),requested=new URLSearchParams(location.hash.split('?')[1]||'').get('id');
    if(!p||p.id!==state.product||requested!==p.id)return null;
    return {productId:p.id,options:selectedOptions(p),quantity:Math.max(1,Math.floor(Number(state.detailQty)||1))};
  }
  function purchaseCartSelection(key){
    const p=baseItem(key),quantity=qty(key);
    if(!p||quantity<1)return null;
    const pairs=variantValues(key);
    return {productId:p.id,options:pairs.length?pairs:selectedOptions(p),quantity};
  }
  function selectedPurchaseCart(){
    const keys=selectedIds(),products=keys.map(baseItem);
    if(keys.length<2)return {count:keys.length};
    if(products.some(p=>!p?.sellerId)||new Set(products.map(p=>p.sellerId)).size!==1)return {count:keys.length,error:'seller'};
    if(new Set(products.map(p=>currencyCode(p.currency))).size!==1)return {count:keys.length,error:'currency'};
    if(keys.length>10)return {count:keys.length,error:'limit'};
    if(keys.some((key,i)=>optionGroups(products[i]).length!==variantValues(key).length))return {count:keys.length,error:'options'};
    return {count:keys.length,items:keys.map(purchaseCartSelection)};
  }
  function checkoutFromCard(key){
    const p=baseItem(key),pairs=variantValues(key);
    return p?{productId:p.id,options:pairs.length?pairs:selectedOptions(p),quantity:1}:null;
  }
  function checkoutFromCart(){
    if(cartBlockers().length)return null;
    const keys=selectedIds();if(keys.length===1)return {items:[purchaseCartSelection(keys[0])].filter(Boolean)};
    return selectedPurchaseCart();
  }
  function checkoutCartGroups(){
    const groups=new Map(),unavailable=[],keys=selectedIds(),blocked=new Set(cartBlockers());
    for(const key of keys){
      const p=baseItem(key),line=purchaseCartSelection(key),currency=currencyCode(p?.currency);
      if(blocked.has(key)||!p?.sellerId||!line||optionGroups(p).length!==variantValues(key).length){
        unavailable.push(p?.title||'მონიშნული ნივთი');continue;
      }
      const bucket=JSON.stringify([p.sellerId,currency]);
      let chunks=groups.get(bucket);
      if(!chunks){chunks=[];groups.set(bucket,chunks);}
      let g=chunks[chunks.length-1];
      if(!g||g.items.length===10){
        g={label:p.sellerName||'მაღაზია',currency,items:[],titles:[],subtotal:0};
        chunks.push(g);
      }
      g.items.push(line);g.titles.push(p.title);g.subtotal+=(item(key)?.price||0)*line.quantity;
    }
    return {groups:[...groups.values()].flat(),unavailable};
  }
  function canPayCartTogether({groups,unavailable}){
    return groups.length>1&&!unavailable.length&&groups.every(g=>g.currency==='GEL')&&groups.reduce((sum,g)=>sum+g.items.length,0)<=10;
  }
  function splitCartMarkup(grouping){
    const {groups,unavailable}=grouping;
    const warning=unavailable.length?'<p class="se-checkout-status" role="status">გადაამოწმე რაოდენობა, მაღაზია და ვარიანტები: '+unavailable.slice(0,5).map(safe).join(', ')+(unavailable.length>5?'…':'')+'</p>':'';
    const combined=canPayCartTogether(grouping);
    return '<div class="se-cart-split"><p class="se-checkout-status">'+(combined?'ერთი გადახდა, ცალკე მიწოდება და დაბრუნება თითოეული მაღაზიისთვის. სურვილის შემთხვევაში ცალ-ცალკეც შეგიძლია გაფორმება.':'კალათა იყოფა მაღაზიისა და ვალუტის მიხედვით. ამ არჩევანს ცალ-ცალკე დაადასტურებ.')+'</p>'+
      '<ol aria-label="ცალკეული შეკვეთები">'+groups.map((g,i)=>'<li><div><strong>'+safe(g.label)+' · '+safe(g.currency)+'</strong><span>'+g.items.length+' პოზიცია · '+safe(pound(g.subtotal,g.currency))+'</span></div>'+
      '<small>'+g.titles.slice(0,3).map(safe).join(', ')+(g.titles.length>3?'…':'')+'</small>'+
      (g.currency!=='GEL'?'<small>'+(cardOrders()?'Stripe Checkout ხელმისაწვდომია მხოლოდ ლარში.':'ამ ვალუტაზე მხოლოდ შეკვეთის მოთხოვნაა ხელმისაწვდომი.')+'</small>':'')+
      '<button class="se-chat-button main se-cart-group-purchase" type="button" data-act="checkout-group:'+i+'"'+(cardOrders()&&g.currency!=='GEL'?' disabled':'')+'>შეკვეთის გაფორმება '+(i+1)+'</button></li>').join('')+'</ol>'+warning+'</div>';
  }
  const trialCheckoutMarkup=(className,action,disabled=false)=>(window.ShopEasyIntegratedTrial===true||window.ShopEasyTrialCheckout)?
   '<button class="'+className+'" type="button" data-act="'+action+'"'+(disabled?' disabled':'')+'>სატესტო გადახდა <span aria-hidden="true">→</span></button>':'';
  const trialCheckoutNotice='შეამოწმე შენ მიერ არჩეული ნივთი. რეალური თანხა არ ჩამოგეჭრება.';
  function publicCartCheckout(grouping,chosen){
    const {groups,unavailable}=grouping;
    const multi=groups.length>1||unavailable.length>0;
    const single=groups[0],combined=canPayCartTogether(grouping);
    if(cardOrders()){
      const available=window.ShopEasyStripeSandbox===true;
      const ready=chosen.length>0&&unavailable.length===0&&groups.every(g=>g.currency==='GEL')&&groups.reduce((n,g)=>n+g.items.length,0)<=10;
      const trial=!available&&trialCheckoutMarkup('se-cart-cta se-checkout-trial-link','checkout-test-cart',!ready);
      if(trial)return {multi:false,cta:trial,note:ready?trialCheckoutNotice:!chosen.length?'გასაგრძელებლად მონიშნე ნივთი.':chosen.some(cartPriceChange)?'მონიშნულ ნივთზე ფასი შეიცვალა. გაგრძელებამდე დაადასტურე ახალი ფასი ან მოხსენი მონიშვნა.':cartBlockers().length?'შეამცირე პრობლემური ნივთის რაოდენობა ან მოხსენი მონიშვნა.':'გადაამოწმე ვარიანტები და მონიშნე მაქსიმუმ 10 პოზიცია ლარში.'};
      const supported=multi?groups.some(g=>g.currency==='GEL'):single?.currency==='GEL';
      const next=combined?'checkout-marketplace':multi?'cart-groups':'checkout-selected';
      return {multi:multi&&available,note:!available?'ონლაინ გადახდა ჯერ არ არის ჩართული.':!chosen.length?'გაგრძელებისთვის მონიშნე ნივთები.':!supported?'Stripe Checkout ხელმისაწვდომია ლარში, დადასტურებულ პროდუქტზე.':'Stripe Sandbox · რეალური თანხა არ ჩამოგეჭრება.',
       cta:'<button class="se-cart-cta" type="button" data-act="'+next+'"'+(!available||!supported?' disabled':'')+(multi&&!combined?' aria-controls="cart-checkout-options"':'')+'>'+(combined?'ერთად გადახდა':multi?'შეკვეთების არჩევა':'შეკვეთის გაფორმება')+' <span aria-hidden="true">→</span></button>'};
    }
    const action=combined?'checkout-marketplace':multi?'cart-groups':chosen.length===1?'checkout-selected':'purchase-chat-cart-group';
    const label=combined?'ერთად გადახდა · DEMO':multi?'შეკვეთების არჩევა':!single||single.currency==='GEL'?'შეკვეთის გაფორმება':'შეკვეთის მოთხოვნა';
    const note=chosen.length===0?'გაგრძელებისთვის მონიშნე ნივთები.':combined?'ერთი სატესტო გადახდა ყველა მონიშნულ მაღაზიაზე.':multi&&groups.length?'თითო შეკვეთას ცალ-ცალკე დაადასტურებ.':!single?
      'მონიშნულ ნივთს გადაამოწმე მაღაზია და ვარიანტები.':single.currency==='GEL'?'სატესტო გადახდა · თანხა არ ჩამოგეჭრება.':'ამ ვალუტაზე ხელმისაწვდომია შეკვეთის მოთხოვნა.';
    return {multi,note,cta:'<button class="se-cart-cta" type="button" data-act="'+action+'"'+(!single?' disabled':'')+
      (multi&&!combined?' aria-controls="cart-checkout-options"':'')+'>'+label+' <span aria-hidden="true">→</span></button>'};
  }
  function restorePurchaseDetail(intent){
    const p=baseItem(intent?.productId);
    if(!p||p.id!==intent.productId)return '';
    restoreDetail(p.id);
    const chosen=Array.isArray(intent.options)?Object.fromEntries(intent.options.filter(pair=>Array.isArray(pair)&&pair.length===2)):Object.create(null);
    const available=optionGroups(p).filter(g=>Object.hasOwn(chosen,g.id)&&g.values.includes(chosen[g.id])&&!optionUnavailable(p,g,chosen[g.id]));
    if(available.length)state.variantSelections[p.id]=Object.fromEntries(available.map(g=>[g.id,chosen[g.id]]));
    const requested=Math.max(1,Math.min(99,Math.floor(Number(intent.quantity)||1)));
    const remaining=ShopVariants.remaining(p,selectedOptions(p),{});
    state.detailQty=remaining>0?Math.min(requested,remaining):1;
    state.detailHydrated=true;rememberDetail();
    return 'detail?id='+encodeURIComponent(p.id);
  }
  function purchaseActions(p,resolved){
    if(!window.ShopEasyPublicStore)return {button:'',note:''};
    const n=Number(state.detailQty||1);
    const inquiryUnavailable=!p.sellerId?'ამ პროდუქტზე დადასტურებული გამყიდველი ჯერ არ არის.':
      (Array.isArray(p.variants)&&p.variants.length&&!resolved.match)||resolved.stock<n?'არჩეული ვარიანტი ან რაოდენობა ახლა მიუწვდომელია.':'';
    const stripe=cardOrders();
    const trialUnavailable=inquiryUnavailable||(p.currency!=='GEL'?'სატესტო გადახდა შესაძლებელია მხოლოდ ლარში.':'');
    const trial=stripe&&window.ShopEasyStripeSandbox!==true&&trialCheckoutMarkup('se-purchase-cta se-checkout-trial-link','checkout-detail',!!trialUnavailable);
    const note=label=>label?'<small id="se-purchase-state">'+safe(label)+'</small>':'';
    if(trial)return {button:trialUnavailable?trial.replace(' disabled',' disabled aria-describedby="se-purchase-state"'):trial,note:note(trialUnavailable)};
    const unavailable=inquiryUnavailable||(stripe&&window.ShopEasyStripeSandbox!==true?'ონლაინ გადახდა ჯერ არ არის ჩართული.':stripe&&p.currency!=='GEL'?'Stripe Checkout ხელმისაწვდომია მხოლოდ ლარში.':'');
    return {button:'<button class="se-purchase-cta" type="button" data-act="'+(stripe?'checkout-detail':'purchase-chat-open')+'"'+(unavailable?' disabled aria-describedby="se-purchase-state"':'')+'>'+
      icon('cart','white')+' შეკვეთის გაფორმება</button>',note:note(unavailable)};
  }
  const detailDisclosureKey=(product,key)=>product+'|'+key;
  const detailDisclosures=new Map();
  document.addEventListener('toggle',event=>{
    const panel=event.target;
    if(!panel.isConnected||!panel.matches?.('details[data-detail-panel][data-detail-product]'))return;
    if(detailDisclosures.size>=80)detailDisclosures.delete(detailDisclosures.keys().next().value);
    detailDisclosures.set(detailDisclosureKey(panel.dataset.detailProduct,panel.dataset.detailPanel),panel.open);
  },true);
  function detailDisclosure(product,key,title,glyph,body,open=false){
    return '<details class="shop-detail-disclosure'+(key==='delivery'?' ref-delivery-info':'')+'" data-detail-product="'+safe(product)+'" data-detail-panel="'+key+'"'+
      ((detailDisclosures.get(detailDisclosureKey(product,key))??open)?' open':'')+'><summary><span class="shop-detail-section-icon">'+icon(glyph,'purple')+'</span>'+
      '<strong>'+title+'</strong><span class="shop-detail-disclosure-arrow" aria-hidden="true">›</span></summary>'+
      '<div class="shop-detail-disclosure-body">'+body+'</div></details>';
  }
  function detailZoomMarkup(p,gallery,slide){
    const multi=gallery.length>1;
    return '<dialog class="shop-gallery-dialog" data-zoom-product="'+safe(p.id)+'" aria-label="პროდუქტის ფოტოები">'+
      '<div class="shop-zoom-layout"><header class="shop-zoom-header"><div><strong>'+safe(p.title)+'</strong></div>'+
      '<button class="shop-zoom-close" type="button" data-act="detail-photo-close" aria-label="ფოტოს დახურვა" autofocus>×</button></header>'+
      '<div class="shop-zoom-stage" data-zoom-swipe><img class="shop-zoom-image" alt="" draggable="false" decoding="async">'+
      (multi?'<button class="shop-zoom-prev" type="button" data-act="detail-slide-prev" aria-label="წინა ფოტო"><i aria-hidden="true"></i></button>'+
      '<button class="shop-zoom-next" type="button" data-act="detail-slide-next" aria-label="შემდეგი ფოტო"><i aria-hidden="true"></i></button>':'')+'</div>'+
      (multi?'<footer class="shop-zoom-footer"><div class="shop-zoom-thumbs" role="group" aria-label="ფოტოს არჩევა">'+
      gallery.map((img,i)=>'<button type="button" data-act="detail-slide:'+i+'" data-zoom-index="'+i+'" aria-pressed="'+(slide===i)+
        '" aria-label="ფოტო '+(i+1)+'"><img class="shop-zoom-thumb" src="'+safe(cardOriginal(img))+'" alt="" loading="lazy" decoding="async" draggable="false"></button>').join('')+
      '</div><p><span data-zoom-count role="status">'+(slide+1)+' / '+gallery.length+'</span></p></footer>':'')+
      '</div></dialog>';
  }
  function referenceDetail(previewProduct=null){
    const requested=new URLSearchParams(location.hash.split('?')[1]||'').get('id');
    const p=previewProduct||(window.ShopEasyPublicStore?(requested?state.items.find(row=>row.id===requested&&!isHiddenTestListing(row)):null):baseItem(state.product)||state.items[0]);
    if(!p)return '<main class="screen ref-screen has-nav">'+referenceCompactHeading('პროდუქტი','categories')+
      (state.catalogStatus==='unavailable'?catalogUnavailable('პროდუქტის ინფორმაცია ვერ ჩაიტვირთა.'):
      state.catalogStatus==='loading'?'<div class="ref-empty" role="status"><p>პროდუქტი იტვირთება…</p></div>':
      '<div class="ref-empty"><h2>პროდუქტი მიუწვდომელია</h2><button class="ref-primary" type="button" data-act="route:categories">კატეგორიების ნახვა</button></div>')+'</main>';
    const trimPublicDetail=!!window.ShopEasyPublicStore&&!previewProduct&&location.hostname==='eshop-five-puce.vercel.app';
    const displayTitle=!previewProduct&&window.ShopEasyGrowth?.title(p)||p.title;
    const allowsColor=detailSupportsColors(p);
    const hasColorGroup=optionGroups(p).some(g=>groupKind(g)==='color');
    const resolved=ShopVariants.resolve(p,Object.fromEntries(selectedOptions(p)));
    const purchase=purchaseActions(p,resolved);
    const pauseNotice=window.ShopEasyPublicStore?window.ShopEasySellerPause?.storefrontNotice(p.sellerId)||'':'';
    const selectedTone='original';
    const gallery=productGallery(p);
    // Existing colored headphones retain the original in-place tint effect.
    const slide=Math.max(0,Math.min(gallery.length-1,previewProduct?0:Math.max(0,Number(state.detailSlide)||0)));
    const master=gallery[slide]||p.image;
    const discount=resolved.oldPrice>resolved.price?Math.round((1-resolved.price/resolved.oldPrice)*100):0;
    const toneName={purple:'იასამნისფერი',black:'შავი',pink:'ვარდისფერი'};
    const label=p.categoryLabel||categories.find(c=>c[0]===p.category)?.[1]||'პროდუქტი';
    const sellerPolicies=p.sellerId?[['დაბრუნება',p.sellerReturnsPolicy],['გარანტია',p.sellerWarrantyPolicy]].filter(([,v])=>typeof v==='string'&&v.trim()):[];
    const rawSpecs=Object.entries(p.specifications||{}).filter(([,v])=>v!==null&&v!==undefined&&String(v).trim());
    const related=previewProduct?[]:enabledCatalogProducts(window.ShopEasyPublicStore&&isTestListing(p)===true).filter(x=>x.id!==p.id&&x.category===p.category).slice(0,3);
    const description=typeof p.description==='string'?p.description.trim():'';
    // The pilot is displayed only when the listing carries the store's confirmed public terms.
    const pickupTerms='ონლაინ შეკვეთის ჩართვის შემდეგ ნივთის გატანა შესაძლებელი იქნება შეკვეთის დადასტურებიდან 24 საათის განმავლობაში, ახალ რუსთავში, მყიდველთან შეთანხმებულ ნებისმიერ ადგილზე.';
    const hasPickup=!previewProduct&&p.sellerId==='3168a7a4-b787-4401-adb8-eade9c4ba79c'&&window.ShopEasyPublicStore&&
      description.endsWith(pickupTerms)&&!isTestListing(p);
    const pickupCard=hasPickup?'<aside class="se-detail-pickup" aria-label="ნივთის გატანა">'+icon('truck','purple')+
      '<div><strong>ახალი რუსთავი · 24 საათში</strong><small>ონლაინ შეკვეთის ჩართვის შემდეგ, დადასტურებიდან 24 საათში, შეთანხმებულ ადგილზე.</small></div></aside>':'';
    const reference=String(p.sku||p.id||'');
    const boxContents=window.ShopEasyCatalogUpgrades?.boxContents(p)||[];
    const highlights=Array.isArray(p.features)?p.features.filter(x=>typeof x==='string'&&x.trim()):[];
    const colorSpec=rawSpecs.some(([name])=>/^(ფერი|ფერები|color|colour)$/i.test(name.trim()));
    const deliveryNote=window.ShopEasyPublicStore?'მიწოდების საბოლოო ფასი და ვადა გამყიდველთან ჩატში დასტურდება.':'მიწოდების დრო და ფასი სატესტოა.';
    const liveQuote=!trimPublicDetail&&!previewProduct&&p.sellerId?window.ShopEasyCityDelivery?.product(p.id)||'':'';
    const guide=!previewProduct?window.ShopEasyProductGuides?.view(p.id)||'':'';
    const questions=!trimPublicDetail&&p.sellerId?window.ShopEasyCommunity?.questions(p.id)||'':'';
    const details=[
      ...(p.model||p.modelNumber?[['მოდელი',p.model||p.modelNumber]]:[]),
      ...(window.ShopEasyPublicStore&&window.ShopEasyCatalogUpgrades?.conditionFor(p)?[['მდგომარეობა',window.ShopEasyCatalogUpgrades.conditionFor(p)]]:[]),
      ...optionGroups(p).map(g=>[g.label,Object.fromEntries(selectedOptions(p))[g.id]]),
      ...(optionGroups(p).length||colorSpec?[]:[['ფერი',allowsColor?toneName[detailTone(p)]:'როგორც სურათზე']]),
      ...(!window.ShopEasyPublicStore?[['გარანტია',p.warranty||'პირობები დასაზუსტებელია'],['მიწოდება',p.shipping||'დრო და ფასი საჩვენებელია']]:[]),
      ...rawSpecs.filter(([key])=>!['ბრენდი','კატეგორია','ფასი',...optionGroups(p).map(g=>g.label)].includes(key)&&!(window.ShopEasyPublicStore&&/^(condition|მდგომარეობა|box contents|in the box|package contents|კომპლექტაცია|რა მოყვება|ყუთის შიგთავსი)$/i.test(key)))
    ];
    const quick=details.slice(0,4),extra=details.slice(quick.length);
    const factRows=rows=>rows.map(([key,value])=>'<div><dt>'+safe(key)+'</dt><dd>'+safe(value)+'</dd></div>').join('');
    const serviceRows=trimPublicDetail?'':
      detailDisclosure(p.id,'delivery','მიწოდება და დაბრუნება','truck','<p>'+safe(deliveryNote)+'</p>'+liveQuote+
        (sellerPolicies.length?'<div class="se-seller-public-policy">'+sellerPolicies.map(([name,value])=>'<h3>'+safe(name)+'</h3><p>'+safe(value)+'</p>').join('')+'</div>':''))+
      (questions?detailDisclosure(p.id,'questions','კითხე გამყიდველს','mail',questions):'');
    const showReviews=!previewProduct&&window.ShopEasyPublicStore;
    const productReviewCount=Math.floor(Number(p.reviews)),productReviewRating=Number(p.rating);
    const productIsRated=productReviewCount>0&&productReviewRating>=1&&productReviewRating<=5;
    return '<main class="screen ref-screen ref-detail ref-detail-upgraded se-detail-polished se-detail-studio se-detail-practical'+(trimPublicDetail?' se-detail-streamlined':'')+'">'+
      '<div class="ref-detail-toolbar">'+
      '<button type="button" data-act="back:results" class="ref-back-button" aria-label="უკან დაბრუნება">'+icon('arrow-left','purple')+' <span>კატალოგი</span></button>'+
      '<div><button type="button" data-act="wish:'+safe(p.id)+'" aria-label="რჩეულებში დამატება">'+icon('heart',state.wishes.has(p.id)?'purple':'dark')+'</button>'+
      '<button type="button" data-act="share" aria-label="გაზიარება">'+icon('share')+'</button></div></div>'+
      (!previewProduct&&window.ShopEasyPublicStore&&isTestListing(p)?'<p class="se-demo-catalog-note"><strong>სატესტო პროდუქტი:</strong> თანხა არ ჩამოგეჭრება. ნაჩვენები მარაგი სატესტოა.</p>':'')+
      (state.detailSharedInvalid?'<p class="se-panel-warning" role="status">გაზიარებული ვარიანტი აღარ არის ხელმისაწვდომი. შეგიძლია აირჩიო სხვა ვარიანტი.</p>':'')+
      '<div class="shop-detail-media"><div class="ref-detail-visual slide-'+slide+(gallery.length>1&&!allowsColor?' has-real-photos':'')+'" data-tone="'+selectedTone+'" data-slide="'+slide+
      '" aria-label="პროდუქტის გალერეა — '+safe(slide===0?'სრული ხედი':'დამატებითი ფოტო '+(slide+1))+'" tabindex="0">'+
      '<div class="ref-product-figure">'+photo(master,'ref-detail-main','draggable="false" loading="eager" fetchpriority="high" decoding="async"',p.title)+'</div>'+
      '<button class="shop-gallery-expand" type="button" data-act="detail-photo-open" aria-label="ფოტოს სრულად ნახვა"><span aria-hidden="true">⤢</span></button>'+
      detailZoomMarkup(p,gallery,slide)+

      (gallery.length>1?'<button class="ref-gallery-prev" data-act="detail-slide-prev" type="button" aria-label="წინა ხედი">‹</button>'+
      '<button class="ref-gallery-next" data-act="detail-slide-next" type="button" aria-label="შემდეგი ხედი">›</button>'+
      '<span class="ref-gallery-indicator" aria-live="polite">'+(slide+1)+' / '+gallery.length+'</span>'+
      '<div class="ref-gallery-progress" aria-hidden="true"><span></span></div><button type="button" class="shop-gallery-toggle" data-act="gallery-pause" aria-label="გალერეის გაჩერება" aria-pressed="'+!!state.galleryPaused+'">'+(state.galleryPaused?'▶':'Ⅱ')+'</button>':'')+'</div>'+
      (gallery.length>1?'<div class="ref-gallery ref-detail-thumbs '+(gallery.length>1&&!allowsColor?'has-real-photos':'')+'" data-tone="'+selectedTone+'" role="group" aria-label="გალერეის ხედები">'+
      gallery.map((img,i)=>'<button type="button" data-act="detail-slide:'+i+
        '" class="slide-'+i+' '+(slide===i?'selected':'')+'" aria-pressed="'+(slide===i)+
        '" aria-label="'+(i===0?'სრული ხედი':'დამატებითი ფოტო '+(i+1))+'">'+photo(window.ShopEasyPublicStore&&i!==slide?detailThumbnail(img):img,'ref-detail-thumb-image','loading="lazy" fetchpriority="low" decoding="async"')+
        '<small aria-hidden="true">'+(i+1)+'</small></button>').join('')+'</div>':'')+
      (window.ShopEasyPublicStore&&resolved.colorPhotoMissing?'<p class="se-variant-photo-note" role="status">ნაჩვენებია საერთო ფოტო. ამ ფერის ფოტო ჯერ არ არის მითითებული.</p>':'')+
      '</div><div class="shop-detail-summary"><div class="ref-detail-title"><small class="se-detail-pills"><span>'+safe(label)+'</span>'+
      (p.brand?'<span>'+safe(p.brand)+'</span>':'')+'</small>'+
      '<h1>'+safe(displayTitle)+'</h1></div>'+
      (showReviews?'<button type="button" class="se-detail-review-link" data-act="detail-reviews" aria-controls="se-product-reviews"><span aria-hidden="true">★</span>'+
        (productIsRated?'<strong>'+productReviewRating.toFixed(1)+'</strong> <span>'+productReviewCount+' შეფასება</span>':'<span>შეფასებები და კომენტარები</span>')+'<span aria-hidden="true">↓</span></button>':'')+
      '<div class="ref-detail-cost"><strong>'+pound(resolved.price,p.currency)+'</strong>'+
      (discount?'<del>'+pound(resolved.oldPrice,p.currency)+'</del><span class="ref-price-save">−'+discount+'%</span>':'')+
      '<span class="ref-detail-stock" data-stock="'+(!Number.isFinite(resolved.stock)?'unknown':resolved.stock<=0?'empty':'available')+'">'+
      (Number.isFinite(resolved.stock)?(resolved.stock>0?'მარაგში: '+safe(resolved.stock):'მარაგი ამოიწურა'):'მარაგი დასაზუსტებელია')+'</span></div>'+
      (!previewProduct?window.ShopEasyGrowth?.product(p,resolved,state.detailQty||1)||'':'')+
      (allowsColor&&!hasColorGroup?'<section class="ref-field-group ref-color-selection">'+
        '<div class="ref-field-heading"><b>ფერი</b></div>'+
        '<div class="ref-color-list">'+
        [['purple','#8036ca','იასამნისფერი'],['black','#241d30','შავი'],['pink','#ed9ab7','ვარდისფერი']]
        .map(([id,c,name])=>'<button type="button" class="'+(id===detailTone(p)?'on':'')+
          '" style="--swatch:'+c+'" data-act="color:'+id+'" aria-pressed="'+(id===detailTone(p))+
          '" aria-label="'+name+'"><span></span></button>').join('')+'</div>'+
        '</section>':'')+
      (trimPublicDetail?pauseNotice:'')+variantFields(p)+
      '<div class="ref-detail-qty"><b>რაოდენობა</b><div class="ref-stepper">'+
      '<button data-act="detail-dec" aria-label="რაოდენობის შემცირება">−</button>'+
      '<span>'+Number(state.detailQty||1)+'</span>'+
      '<button data-act="detail-inc" aria-label="რაოდენობის გაზრდა">+</button></div></div>'+
      '</div>'+
      '<div class="shop-detail-sections">'+pickupCard+
      '<section class="shop-detail-description se-detail-overview" aria-labelledby="shop-detail-description">'+
      '<header class="se-detail-info-heading"><h2 id="shop-detail-description">პროდუქტის შესახებ</h2></header>'+
      (description?'<p>'+safe(description)+'</p>':'')+
      (highlights.length?'<ul class="ref-product-feature-list">'+highlights.map(x=>'<li>'+safe(x)+'</li>').join('')+'</ul>':'')+
      (quick.length?'<div class="shop-detail-keyfacts" aria-labelledby="shop-detail-facts"><h3 id="shop-detail-facts">მთავარი მახასიათებლები</h3><dl>'+factRows(quick)+'</dl></div>':'')+
      detailDisclosure(p.id,'spec','სრული სპეციფიკაციები','grid',
        '<dl class="shop-detail-specs">'+factRows([...(reference?[['პროდუქტის კოდი',reference]]:[]),...extra])+'</dl>'+
        (boxContents.length?'<h3>რა მოყვება ყუთში</h3><ul class="shop-detail-box">'+boxContents.map(row=>'<li>'+safe(row)+'</li>').join('')+'</ul><small>მონაცემები მოწოდებულია გამყიდველის მიერ.</small>':'')+
        guide)+
      '</section>'+(trimPublicDetail?'':'<section class="se-detail-more" aria-labelledby="se-detail-more-title"><h2 id="se-detail-more-title">მიწოდება და გამოხმაურება</h2>'+
      pauseNotice+serviceRows+'</section>')+'<div data-se-detail-tools></div>'+
      (window.ShopEasyPublicStore?detailDisclosure(p.id,'product-alerts','შემატყობინე','bell',
        '<div data-se-product-stock-alerts></div><div data-se-product-price-alerts></div>'):'')+'</div>'+
      (showReviews?'<section class="se-product-reviews" id="se-product-reviews" aria-label="შეფასებები და კომენტარები" tabindex="-1" data-se-detail-engagement></section>':'')+
      (!window.ShopEasyPublicStore?'<button type="button" class="ref-reviews-link" data-act="route:reviews"><span>მომხმარებლის შეფასებები</span><strong>→</strong></button>':'')+
      (related.length?'<div class="ref-related-head"><h2>შესაძლოა მოგეწონოს</h2><button type="button" data-act="browse-all">კატალოგი →</button></div>'+
      '<div class="ref-related-products">'+related.map((item,i)=>referenceProductCard(item,i)).join('')+'</div>':'<div class="ref-related-head" hidden></div>')+
      '</main><div class="ref-detail-bar se-detail-dock'+(window.ShopEasyPublicStore?' se-purchase-bar':'')+(trimPublicDetail?' se-detail-dock-inline':'')+'">'+
      purchase.button+'<button class="se-purchase-cart" type="button" aria-label="კალათაში დამატება" data-act="add:'+safe(p.id)+':'+(state.detailQty||1)+'"'+(ShopVariants.remaining(p,selectedOptions(p),state.cart)<(state.detailQty||1)?' disabled aria-disabled="true"':'')+'">'+
      icon('cart','white')+(window.ShopEasyPublicStore?' კალათაში':' კალათაში დამატება <b>→</b>')+'</button>'+purchase.note+'</div>';
  }

  let cartClearDialog=null;
  function showCartClearDialog(){
    if(state.page!=='cart'||!Object.keys(state.cart).some(id=>qty(id)>0)||cartClearDialog?.open)return;
    const dialog=document.createElement('dialog');
    dialog.className='se-cart-clear-dialog';
    dialog.setAttribute('aria-labelledby','se-cart-clear-title');
    dialog.setAttribute('aria-describedby','se-cart-clear-message');
    dialog.innerHTML='<h2 id="se-cart-clear-title">გავასუფთავოთ კალათა?</h2>'+
      '<p id="se-cart-clear-message">კალათიდან ყველა ნივთი მოიშლება, მათ შორის მოუნიშნავიც. რჩეულები და შეკვეთები არ შეიცვლება.</p>'+
      '<div class="se-cart-clear-actions"><button type="button" class="btn btn-white" data-cart-clear-cancel autofocus>დატოვე კალათა</button>'+
      '<button type="button" class="btn se-cart-clear-confirm" data-act="clear-cart">გაასუფთავე კალათა</button></div><p class="se-cart-clear-status" data-cart-clear-status role="status"></p>';
    dialog.querySelector('[data-cart-clear-cancel]').addEventListener('click',()=>dialog.close('cancel'));
    dialog.addEventListener('close',()=>{
      dialog.remove();if(cartClearDialog===dialog)cartClearDialog=null;
      if(state.page==='cart'){
       const target=document.querySelector('[data-act="cart-clear-open"]')||document.querySelector('.se-cart-empty h2');
       if(target){if(target.tagName==='H2')target.setAttribute('tabindex','-1');target.focus({preventScroll:true});}
      }
    });
    document.body.append(dialog);cartClearDialog=dialog;dialog.showModal();
  }
  function finishCartClear(){
    clearCartUndo();forgetCartPrice();cartClearDialog?.close('cleared');
    if(state.page==='cart'){
     const target=document.querySelector('.se-cart-empty h2');
     if(target){target.setAttribute('tabindex','-1');target.focus({preventScroll:true});}
    }
  }
  window.addEventListener('hashchange',()=>{if(cartClearDialog?.open)cartClearDialog.close('cancel');});
  window.addEventListener('eshop-account-changed',()=>{
    clearCartUndo();
    if(!state.localUserId&&cartPriceActor&&cartPriceActor!=='guest')try{sessionStorage.removeItem(cartPriceStorageKey(cartPriceActor));}catch{}
    cartPriceScope();if(cartClearDialog?.open)cartClearDialog.close('cancel');
  });
  function referenceCart(){
    const heading=referenceCompactHeading('კალათა');
    const publicMode=Boolean(window.ShopEasyPublicStore);
    if(publicMode&&state.catalogStatus!=='ready')
      return '<main class="screen has-nav ref-screen ref-cart se-cart-redesign">'+heading+
        (state.catalogStatus==='unavailable'?catalogUnavailable('კალათის ნივთების ინფორმაცია ვერ ჩაიტვირთა.'):
        '<div class="se-cart-state" role="status">'+icon('cart','purple')+'<p>კალათა იტვირთება…</p></div>')+'</main>';
    const cartTotals=new Map(),growthGroups=new Map(),chosen=selectedIds(),selectedLines=cartSelectedLines(),blocked=new Set(cartBlockers(selectedLines));
    for(const id of chosen){
      if(blocked.has(id))continue;
      const p=item(id),code=currencyCode(p.currency);
      cartTotals.set(code,(cartTotals.get(code)||0)+p.price*qty(id));
      if(p.sellerId&&window.ShopEasyGrowth){
        const g=p.sellerId+':'+code,group=growthGroups.get(g)||{product:p.baseId||p.id,currency:code,amountMinor:0,name:p.sellerName||'მაღაზია'};
        group.amountMinor+=Math.round(p.price*100)*qty(id);growthGroups.set(g,group);
      }
    }
    const cartKeys=Object.keys(state.cart).filter(id=>qty(id)>0);
    const ids=cartKeys.filter(currentCartLine),stale=cartKeys.filter(id=>!currentCartLine(id));
    const undo=cartUndoCurrent(),undoMarkup=undo?'<div class="se-cart-undo"><p role="status">'+safe(undo.title)+' კალათიდან ამოღებულია.</p><button type="button" data-act="cart-undo">დაბრუნება</button></div>':'';
    const clearButton=cartKeys.length?'<button type="button" class="se-cart-clear" aria-haspopup="dialog" data-act="cart-clear-open">'+icon('trash')+' კალათის გასუფთავება</button>':'';
    const unavailable=stale.length?'<section class="se-cart-unavailable" aria-labelledby="se-cart-unavailable-title"><h2 id="se-cart-unavailable-title">მიუწვდომელი ნივთები</h2>'+
      '<p>ეს ნივთები კატალოგში აღარ არის ან მათი ვარიანტი შეიცვალა. თანხის ჯამში არ შედის.</p>'+
      '<ul>'+stale.map(id=>'<li><span>'+safe(baseItem(id)?.title||'კატალოგიდან ამოღებული ნივთი')+'</span>'+
      '<button type="button" data-act="remove:'+safe(id)+'" aria-label="ამოღება: '+safe(baseItem(id)?.title||'მიუწვდომელი ნივთი')+'">ამოღება</button></li>').join('')+'</ul></section>':'';
    const reminder=window.ShopEasyGrowth?.reminder('cart',ids.length>0)||'';
    const itemCount=ids.reduce((sum,id)=>sum+qty(id),0);
    const all=chosen.length===ids.length,groups=publicMode?checkoutCartGroups():null;
    const basket=groups?publicCartCheckout(groups,chosen):null;
    const totals=[...cartTotals].map(([code,amount])=>'<b>'+safe(pound(amount,code))+'</b>').join('')||'<b>'+safe(pound(0,'GEL'))+'</b>';
    const quick=basket&&ids.length?'<section class="se-cart-fast" aria-label="კალათის შეჯამება"><div class="se-cart-fast-total"><span>საორიენტაციო ჯამი</span><strong aria-live="polite">'+totals+'</strong></div>'+
      basket.cta+'<p>'+basket.note+'</p></section>':'';
    return '<main class="screen has-nav ref-screen ref-cart se-cart-redesign se-cart-compact">'+heading+quick+undoMarkup+(clearButton?'<div class="se-cart-tools">'+clearButton+'</div>':'')+
      (ids.length?'<div class="se-cart-layout"><section class="se-cart-items" aria-labelledby="cart-items-title">'+
        '<div class="se-cart-intro"><div><h2 id="cart-items-title">შენი ნივთები</h2><p>'+itemCount+' ერთეული · '+chosen.length+' მონიშნული პოზიცია</p></div>'+
        '<button class="se-cart-all" type="button" data-act="cart-toggle-all" aria-pressed="'+all+'">'+(all?'მონიშვნის მოხსნა':'ყველას მონიშვნა')+'</button></div>'+
        '<div class="ref-cart-list">'+ids.map(id=>{
          const p=item(id),selected=state.cartSelected[id]!==false,n=qty(id),key=safe(id),title=safe(p.title);
          const base=baseItem(id),groups=optionGroups(base||p),options=variantValues(id).map(([k,v])=>[groups.find(g=>g.id===k)?.label,v].filter(Boolean).join(': ')).join(' · ');
          rememberCartPrice(id);
          const priceChange=cartPriceChange(id),limit=cartLineLimit(id,selected?selectedLines:{[id]:n});
          const noStock=limit===0&&ShopVariants.resolve(base,Object.fromEntries(variantValues(id))).stock===0;
          const issues=[
            priceChange?['price','ფასი შეიცვალა: '+pound(priceChange.old[1]/100,priceChange.old[0])+' → '+pound(p.price,p.currency)]:null,
            limit<n?(noStock?['unavailable','მარაგი ამოიწურა. ნივთი შენს კალათაში რჩება.']:['limited',limit?'მარაგი შემცირდა: დარჩენილია '+limit+' ერთეული.':'არჩეული ნივთების ამ რაოდენობაზე საერთო მარაგი არ კმარა.']):null
          ].filter(Boolean);
          return '<article class="ref-cart-item'+(selected?' is-selected':'')+'">'+
            '<button type="button" class="ref-cart-photo" data-act="product:'+key+'" aria-label="დეტალები: '+title+'">'+
            photo(p.image,'','loading="lazy" decoding="async"','')+'</button>'+
            '<div class="se-cart-line-copy"><h3>'+title+'</h3>'+
            (options?'<small class="ref-cart-variant">'+safe(options)+'</small>':'')+
            '<div class="se-cart-line-price"><strong>'+pound(p.price,p.currency)+'</strong><span> / ერთეული</span></div></div>'+
            '<button class="ref-cart-check '+(selected?'on':'')+'" type="button" data-act="select:'+key+'" aria-label="მონიშვნა: '+title+'" aria-pressed="'+selected+'"><span aria-hidden="true">'+(selected?'✓':'')+'</span></button>'+
            '<div class="se-cart-line-actions"><div class="ref-cart-qty" role="group" aria-label="რაოდენობა: '+title+'"><button type="button" data-act="dec:'+key+'" aria-label="შემცირება"'+(n<=1?' disabled':'')+'>−</button><strong>'+n+'</strong>'+
            '<button type="button" data-act="inc:'+key+'" aria-label="გაზრდა"'+(!cartCanAdd(id,1)?' disabled':'')+'>+</button></div>'+
            (n>1&&!blocked.has(id)?'<span class="se-cart-line-subtotal" aria-label="პოზიციის ჯამი">'+pound(p.price*n,p.currency)+'</span>':'')+
            '<button class="ref-cart-remove" type="button" data-act="remove:'+key+'" aria-label="წაშლა: '+title+'">'+icon('trash')+'</button></div>'+
            (issues.length?'<ul class="se-cart-issues">'+issues.map(([kind,msg])=>'<li data-cart-issue="'+kind+'">'+safe(msg)+(kind==='price'&&publicMode?
              ' <button type="button" class="se-cart-accept-price" data-act="cart-accept-price:'+key+'" data-price-expected="'+safe(priceChange.currency+'-'+priceChange.minor)+'">ახალი ფასის დადასტურება</button>':'')+'</li>').join('')+'</ul>':'')+'</article>';
        }).join('')+'</div></section><aside class="se-cart-side" aria-label="შეკვეთები და დამატებითი არჩევანი">'+
        (publicMode? (basket.multi&&groups.groups.length?'<section id="cart-checkout-options" tabindex="-1" class="ref-order-summary"><h2>ცალკეული შეკვეთები</h2>'+splitCartMarkup(groups)+'</section>':'')+
          (window.ShopEasyGrowth?.thresholds([...growthGroups.values()])||''):
          '<section class="ref-order-summary"><h2>შეკვეთის შეჯამება</h2>'+
          '<p><span>ქვეჯამი</span><b>'+pound(subtotal())+'</b></p>'+
          '<p><span>ფასდაკლება</span><b class="ref-save">−'+pound(sale())+'</b></p>'+
          '<div class="ref-order-total"><span>სულ გადასახდელი</span><strong>'+pound(total()-shipping())+'</strong></div>'+
          '<button class="ref-primary" type="button" data-act="route:checkout">შეკვეთის გაფორმება →</button></section>')+
        (reminder?'<div class="se-cart-reminder"><span aria-hidden="true">'+icon('bell','purple')+'</span>'+reminder+'</div>':'')+
        '</aside></div>':stale.length?'':
        '<section class="ref-empty se-cart-empty">'+photo('shopping-bags.png')+'<h2>კალათა ცარიელია</h2>'+
        '<p>შეარჩიე სასურველი პროდუქტი და დაამატე კალათაში.</p>'+
        '<button class="ref-primary" type="button" data-act="route:home">პროდუქტებზე გადასვლა →</button></section>')+unavailable+
      '</main>';
  }
  function referenceFavorites(){
    if(window.ShopEasyPublicStore&&state.catalogStatus!=='ready')
      return '<main class="screen has-nav ref-screen ref-favorites">'+referenceCompactHeading('რჩეულები')+
        (state.catalogStatus==='unavailable'?catalogUnavailable('რჩეული ნივთების ინფორმაცია ვერ ჩაიტვირთა.'):
        '<p class="ref-empty" role="status">რჩეულები იტვირთება…</p>')+'</main>';
    const products=[...state.wishes].map(item).filter(Boolean);
    return '<main class="screen has-nav ref-screen ref-favorites">'+
      referenceCompactHeading('რჩეულები')+
      (products.length?'<div class="ref-product-grid">'+products.map((p,i)=>referenceProductCard(p,i)).join('')+'</div>':
       '<div class="ref-empty">'+photo('shopping-bags.png')+'<h2>შენი რჩეულები ჯერ ცარიელია</h2>'+
       '<p>გულიანი ღილაკით შეინახე საინტერესო პროდუქტები.</p>'+
       '<button class="ref-primary" type="button" data-act="browse-all">პროდუქტების ნახვა →</button></div>')+'</main>';
  }
  function referenceProfile(){
    const links=[
      ...(state.loggedIn&&window.ShopEasyPublicStore?[['user','პროფილის რედაქტირება','route:edit-profile']]:[]),
      ['gift','ჩემი შეკვეთები','route:orders'],
      ['heart','რჩეულები','route:favorites'],
      ['pin','მისამართები','route:addresses'],['bell','შეტყობინებები','route:notifications'],['info','მხარდაჭერა','route:support'],['gift','გამყიდველთან მიმოწერა','route:seller-messages'],['grid','კორპორაციული ანგარიში','route:b2b-dashboard'],
      ['shield','უსაფრთხოება','route:account-security'],['grid',window.ShopEasyLocalBackend?'ადმინისტრაციის პანელი':'ადმინისტრატორის დემო','route:admin-dashboard'],['gift','გამყიდველის პანელი','route:seller-dashboard'],['grid','მაღაზიები','route:marketplace'],
      ...(!cloud?[['user','გამყიდველის დემო','route:seller-dashboard']]:[])].filter(([, ,route])=>!window.ShopEasyPublicStore||!['route:seller-messages','route:seller-dashboard','route:b2b-dashboard'].includes(route)).filter(([, ,route])=>!cloud||route!=='route:admin-dashboard'||(!state.publicFounder&&['admin','catalog_manager','order_manager'].includes(state.localRole))||!window.ShopEasyPublicStore&&state.localRole==='admin');
    return '<main class="screen has-nav ref-screen ref-profile">'+
      referenceCompactHeading('პროფილი')+
      '<section class="ref-profile-hero">'+
      '<span class="ref-avatar">'+icon('user','white')+'</span><div><h2>'+safe(state.loggedIn?state.profileName:'სტუმრის ანგარიში')+
      '</h2><p>'+(state.loggedIn?safe(state.profileEmail):'შესვლა ან რეგისტრაცია')+'</p></div></section>'+
      '<button class="ref-primary ref-profile-login" data-act="'+(state.loggedIn?'logout':'route:login')+'">'+
      (state.loggedIn?'გამოსვლა':'შესვლა / რეგისტრაცია')+' →</button>'+
      '<div class="ref-profile-links">'+links.map(([ico,title,act])=>
       '<button data-act="'+act+'" type="button">'+
       '<span class="ref-link-icon">'+icon(ico,'purple')+'</span><b>'+safe(title)+'</b><span class="ref-link-arrow">→</span></button>').join('')+'</div>'+
      (window.ShopEasyPublicStore?'<section class="se-community"><a href="#/following-stores">გამოწერილი მაღაზიები</a>'+(state.publicFounder?'<a href="#/product-question-moderation">პროდუქტის კითხვების მოდერაცია</a>':'')+'</section>':'')+
      (state.publicFounder&&window.ShopEasyGrowth?'<section class="eg-panel"><a href="#/growth-founder">ვიტრინები და კამპანიები</a></section>':'')+
      (window.ShopEasyReadability?.preferences()||'')+
      (cloud?'':'<p class="ref-demo">ანგარიშისა და ადმინისტრირების ფუნქციები ამჟამად დემო რეჟიმშია.</p>')+'</main>';
  }
  function referenceCheckout(){
    if(cardOrders())return '<main class="screen ref-screen has-nav">'+referenceCompactHeading('შეკვეთის გაფორმება','cart')+
      '<p role="status">'+(window.ShopEasyStripeSandbox===true?'Stripe Checkout იტვირთება…':'ონლაინ გადახდა ჯერ არ არის ჩართული.')+'</p></main>';
    const options=[
       ['courier','delivery-truck.png','კურიერის მიწოდება','1–2 სამუშაო დღე',0],
       ['post','delivery-box.png','პაკეტის მიღება','პაკეტის სადგურში',0],
       ['express','delivery-bolt.png','სწრაფი მიწოდება','იმავე დღეს (თბილისის დემო)',10]];
    return '<main class="screen ref-screen ref-checkout">'+
      referenceTop('მარტივი პროცესი','შეკვეთის გაფორმება','გადახდა არ განხორციელდება','','cart')+
      '<div class="ref-checkout-steps"><span class="done">✓ მისამართი</span><span class="selected">2 მიწოდება</span><span>3 გადახდა</span></div>'+
      '<h2 class="ref-block-title">აირჩიე მიწოდება</h2>'+
      '<div class="ref-delivery-options">'+options.map(([id,img,label,desc,cost])=>
       '<button type="button" data-act="shipping:'+id+'" class="ref-delivery '+(state.shipping===id?'selected':'')+'">'+
       '<span class="ref-delivery-radio"></span><span class="ref-delivery-img">'+photo(img)+'</span>'+
       '<span class="ref-delivery-copy"><b>'+label+'</b><small>'+desc+'</small></span>'+
       '<strong>'+pound(cost)+'</strong></button>').join('')+'</div>'+
      '<section class="ref-checkout-address"><div><b>მიწოდების მისამართი</b><button data-act="address">შეცვლა →</button></div>'+
      '<p>'+icon('pin','purple')+safe(state.address)+'</p></section>'+
      '<button class="ref-payment-demo" type="button" data-act="route:payment-methods">'+icon('shield','purple')+
      '<span>გადახდის მეთოდი <small>(დემო)</small></span><b>→</b></button>'+
      '<div class="ref-checkout-total"><span>სულ გადასახდელი</span><strong>'+pound(total())+'</strong></div>'+
      '<button class="ref-primary" type="button" data-act="place-order">'+(state.loggedIn?'ლოკალური შეკვეთის შექმნა':'ანგარიშში შესვლა შეკვეთისთვის')+' →</button>'+
      '<p class="ref-demo">'+(state.loggedIn?'ლოკალური შეკვეთა — თანხა არ ჩამოგეჭრება და ნივთი არ გაიგზავნება.':'თანხა არ ჩამოგეჭრება — ეს მხოლოდ საიტის დემო პროცესია.')+'</p></main>';
  }

  const views={welcome,home:referenceHome,categories:referenceCategories,search:referenceSearch,results:referenceResults,detail:referenceDetail,cart:referenceCart,checkout:referenceCheckout,login,register,favorites:referenceFavorites,profile:referenceProfile,success,orders,'order-details':orderDetails,tracking,comparison,reviews,support,notifications,loyalty,subcategories:p3Subcategories,brands:p3BrandsPage,'brand-store':p3BrandStore,promotions:p3Promotions,collections:p3Collections,addresses:p3Addresses,'payment-methods':p3PaymentMethods,'edit-profile':p3EditProfile,'return-request':p3ReturnRequest,'return-status':p3ReturnStatus,'notification-settings':p4NotificationSettings,'account-security':p4AccountSecurity,'gift-cards':p4GiftCards,'help-center':p4HelpCenter,'delivery-pickup':p4DeliveryPickup,'legal-center':p4LegalCenter,'admin-dashboard':p4AdminDashboard,'admin-orders':p4AdminOrders,'admin-products':p4AdminProducts,'admin-inventory':p4AdminInventory,'admin-menu':p4AdminMenu,'admin-theme':p5CMS,'admin-roles':p5Roles,'admin-marketing':p5Marketing,'admin-customers':p5Customers,'admin-coupons':p5Coupons,'admin-refunds':p5Refunds,'admin-sellers':p5Sellers,'admin-analytics':p5Analytics,'admin-finance':p5Finance,'admin-customer':p5CustomerProfile,'admin-helpdesk':p6Helpdesk,'admin-suppliers':p6Suppliers,'admin-transfers':p6Transfers,'admin-logistics':p6Logistics,'admin-media':p6Media,'admin-automation':p6Automation,'admin-ai':p6Ai,'admin-seo':p6Seo,'admin-security':p6Security,'admin-backups':p6Backups,'admin-tax':p7Tax,'admin-b2b':p7B2B,'admin-subscriptions':p7Subscriptions,'admin-omnichannel':p7Omnichannel,'admin-pos':p7POS,'admin-team':p7Team,'admin-payouts':p7Payouts,'admin-audit':p7Audit,'admin-devops':p7Devops,'admin-qa':p7QA,'admin-localization':p8Localization,'admin-moderation':p8Moderation,'admin-pricing':p8Pricing,'admin-abandoned':p8Abandoned,'admin-loyalty':p8Loyalty,'admin-import-export':p8ImportExport,'admin-privacy':p8Privacy,'admin-integrations':p8Integrations,'seller-dashboard':p8SellerDashboard,'seller-products':p8SellerProducts,'seller-editor':p9Editor,'seller-orders':p9Orders,'seller-order-detail':p9OrderDetail,'seller-inventory':p9Inventory,'seller-finances':p9Finances,'seller-commissions':p9Commissions,'seller-returns':p9Returns,'seller-messages':p9Messages,'seller-analytics':p9Analytics,'seller-store':p9Store,'b2b-dashboard':p10Dashboard,'b2b-catalog':p10Catalog,'b2b-rfqs':p10Rfqs,'b2b-orders':p10Orders,'b2b-approvals':p10Approvals,'b2b-invoices':p10Invoices};

  // Change only the banner content; keep scroll position, inputs and other UI intact.
  let promoClock;

  // Accessible autoplay carousel: swipes + dots + arrows, pauses when hidden,
  // hovered, focused or when reduced-motion is requested.
  function showPromo(i){
    if(!promoSlides.length)return;
    state.promoIndex=((Number(i)||0)%promoSlides.length+promoSlides.length)%promoSlides.length;
    const banner=document.querySelector('[data-storefront-carousel]');
    if(!banner||!['home','categories'].includes(state.page))return;
    const slide=promoSlides[state.promoIndex];
    banner.classList.remove('hero-sale','hero-tech','hero-sport','hero-bags','promo-swap');
    banner.classList.add(slide.theme);
    banner.querySelector('.eyebrow').innerHTML='<span class="ref-flash">⚡</span>'+safe(slide.eyebrow);
    banner.querySelector('.discount').textContent=slide.discount;
    const note=banner.querySelector('.ref-hero-sub');
    if(note)note.textContent=slide.subline;
    const cta=banner.querySelector('.pill-cta');
    cta.textContent=slide.cta;
    cta.dataset.act=slide.action;
    banner.querySelector('.banner-headphones').src=sourceOf(publicBannerArtwork(slide.image));
    const badge=banner.querySelector('.sale-sign');badge.textContent=slide.badge;badge.hidden=!slide.badge;
    document.querySelectorAll('.home-promo-dots button').forEach((el,j)=>{
      el.classList.toggle('on',j===state.promoIndex);
      el.setAttribute('aria-pressed',String(j===state.promoIndex));
    });
    const progress=banner.querySelector('.ref-hero-progress > span');
    if(progress){progress.style.animation='none';void progress.offsetWidth;progress.style.animation='';}
    void banner.offsetWidth;
    if(!reduceStoreMotion())banner.classList.add('promo-swap');
  }
  const reduceStoreMotion=()=>document.documentElement.classList.contains('se-a11y-motion')||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function schedulePromo(){
    clearInterval(promoClock);
    if(!['home','categories'].includes(state.page)||state.promoPaused||promoSlides.length<2||reduceStoreMotion())return;
    promoClock=setInterval(()=>{
      const hero=document.querySelector('[data-storefront-carousel]');
      if(!hero||document.hidden||reduceStoreMotion()||hero.getBoundingClientRect().bottom<hero.closest('.screen').getBoundingClientRect().top||hero.contains(document.activeElement))return;
      if(window.matchMedia('(hover: hover) and (pointer: fine)').matches&&(hero.matches(':hover')||hero.contains(document.activeElement)))return;
      showPromo(state.promoIndex+1);
    },6000);
  }
  let sliderPointerStart=null;
  document.addEventListener('pointerdown',e=>{
    if(e.target.closest('.ref-hero'))sliderPointerStart={x:e.clientX,y:e.clientY};
  },{passive:true});
  document.addEventListener('pointerup',e=>{
    if(!sliderPointerStart)return;
    const dx=e.clientX-sliderPointerStart.x,dy=e.clientY-sliderPointerStart.y;
    sliderPointerStart=null;
    if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.3){
      showPromo(state.promoIndex+(dx<0?1:-1));schedulePromo();
    }
  },{passive:true});


  // In-place gallery changes: do not replace the screen, scroll position or product details.
  let detailClock=0;
  function refreshZoomPhoto(dialog,src,alt,slide,count){
    const image=dialog.querySelector('.shop-zoom-image');
    if(src&&image.getAttribute('src')!==src)image.setAttribute('src',src);
    const caption=(alt||'პროდუქტი')+' · ფოტო '+(slide+1)+' / '+count;
    if(image.alt!==caption)image.alt=caption;
    const counter=dialog.querySelector('[data-zoom-count]');
    const label=(slide+1)+' / '+count;
    if(counter&&counter.textContent!==label)counter.textContent=label;
    dialog.querySelectorAll('[data-zoom-index]').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===slide)));
  }
  function openDetailZoom(frame,opener){
    const dialog=frame?.querySelector('.shop-gallery-dialog'),current=frame?.querySelector('.ref-detail-main');
    if(!dialog||dialog.open||!current||typeof dialog.showModal!=='function')return;
    const count=dialog.querySelectorAll('[data-zoom-index]').length||1;
    refreshZoomPhoto(dialog,current.currentSrc||current.src,current.alt,Number(frame.dataset.slide)||0,count);
    dialog.addEventListener('close',()=>{if(opener?.isConnected){opener.focus({preventScroll:true});scheduleDetail();}},{once:true});
    dialog.showModal();
    scheduleDetail();
  }
  function setDetailSlide(value){
    const p=item(state.product);
    const gallery=p?productGallery(p):[];
    const count=gallery.length||3;
    state.detailSlide=((Number(value)||0)%count+count)%count;
    const frame=document.querySelector('.ref-detail-visual');
    if(!frame||state.page!=='detail')return;
    for(const cls of [...frame.classList])if(/^slide-\d+$/.test(cls))frame.classList.remove(cls);
    frame.classList.add('slide-'+state.detailSlide);
    frame.dataset.slide=String(state.detailSlide);
    frame.setAttribute('aria-label','პროდუქტის გალერეა — '+(state.detailSlide===0?'სრული ხედი':'დამატებითი ფოტო '+(state.detailSlide+1)));
    if(p){
      const img=frame.querySelector('img.ref-detail-main');
      if(img&&gallery[state.detailSlide])img.src=sourceOf(gallery[state.detailSlide]);
    }
    const counter=frame.querySelector('.ref-gallery-indicator');
    if(counter)counter.textContent=(state.detailSlide+1)+' / '+count;
    const viewer=frame.querySelector('.shop-gallery-dialog[open]');
    if(viewer&&p&&gallery[state.detailSlide])refreshZoomPhoto(viewer,sourceOf(gallery[state.detailSlide]),p.title,state.detailSlide,count);
    document.querySelectorAll('.ref-detail-thumbs button').forEach((el,i)=>{
      el.classList.toggle('selected',i===state.detailSlide);
      el.setAttribute('aria-pressed',String(i===state.detailSlide));
    });
    const progress=frame.querySelector('.ref-gallery-progress>span');
    if(progress){progress.style.animation='none';void progress.offsetWidth;progress.style.animation='';}
  }
  function applyDetailColor(tone){
    if(!['purple','black','pink'].includes(tone))return;
    const frame=document.querySelector('.ref-detail-visual');
    if(frame){frame.dataset.tone=tone;frame.classList.add('tone-changing');
      frame.addEventListener('animationend',()=>frame.classList.remove('tone-changing'),{once:true});}
    const thumbs=document.querySelector('.ref-detail-thumbs');
    if(thumbs)thumbs.dataset.tone=tone;
    document.querySelectorAll('.ref-color-list button').forEach(button=>{
      const chosen=button.dataset.act==='color:'+tone;
      button.classList.toggle('on',chosen);
      button.setAttribute('aria-pressed',String(chosen));
    });
    const label=document.querySelector('.ref-current-color');
    if(label)label.textContent=({purple:'იასამნისფერი',black:'შავი',pink:'ვარდისფერი'})[tone];
  }
  function scheduleDetail(){
    clearInterval(detailClock);
    if(state.page!=='detail'||state.galleryPaused||reduceStoreMotion()||document.querySelector('.shop-gallery-dialog[open]')||productGallery(baseItem(state.product)||{}).length<2)return;
    detailClock=setInterval(()=>{
      const image=document.querySelector('.ref-detail-visual');
      if(!image||document.hidden||reduceStoreMotion()||image.getBoundingClientRect().bottom<image.closest('.screen').getBoundingClientRect().top||image.contains(document.activeElement))return;
      if(window.matchMedia('(hover: hover) and (pointer: fine)').matches&&(image.matches(':hover')||image.contains(document.activeElement)))return;
      setDetailSlide(state.detailSlide+1);
    },4300);
  }
  let detailPointerStart=null;
  document.addEventListener('pointerdown',e=>{
    const stage=e.target.closest('[data-zoom-swipe]');
    if(!e.isPrimary||e.button!==0||e.target.closest('button'))return;
    const frame=e.target.closest('.ref-detail-visual');
    if(!frame||(!stage&&e.target.closest('dialog')))return;
    if(stage&&!stage.closest('dialog[open]')?.querySelector('[data-zoom-index]'))return;
    detailPointerStart={x:e.clientX,y:e.clientY,id:e.pointerId,frame};
  },{passive:true});
  document.addEventListener('pointercancel',e=>{if(detailPointerStart?.id===e.pointerId)detailPointerStart=null;},{passive:true});
  document.addEventListener('pointerup',e=>{
    if(detailPointerStart?.id!==e.pointerId)return;
    if(!detailPointerStart.frame.isConnected){detailPointerStart=null;return;}
    const dx=e.clientX-detailPointerStart.x,dy=e.clientY-detailPointerStart.y;
    detailPointerStart=null;
    if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)*1.25){
      setDetailSlide(state.detailSlide+(dx<0?1:-1));rememberDetail();scheduleDetail();
    }
  },{passive:true});

  // The home grid has one visibility observer and clock, not a timer per card.
  // Only decode a requested image, and keep the current photograph until it is ready.
  const homePhotoMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const homePhotoHover=window.matchMedia('(hover: hover) and (pointer: fine)');
  const homeCardMemory=new Map(),homePhotoCards=new Map(),visibleHomePhotos=new Set();
  const homeSlideTime=4300;
  let homePhotoObserver=null,homePhotoClock=null,homePhotoPointer=null,homePhotoWipe=null;
  function homePhotoRemember(entry){
    const id=entry.card.dataset.productId;
    homeCardMemory.delete(id);
    homeCardMemory.set(id,{photo:entry.images[entry.index],paused:entry.paused});
    if(homeCardMemory.size>1000)homeCardMemory.delete(homeCardMemory.keys().next().value);
  }
  function homePhotoBlocked(entry){
    return (homePhotoMotion.matches||document.documentElement.classList.contains('se-a11y-motion'))||document.hidden||!isProductFeedPage(state.page)||!visibleHomePhotos.has(entry)||entry.paused||
      entry.card.contains(document.activeElement)||homePhotoPointer?.entry===entry||
      (homePhotoHover.matches&&entry.card.matches(':hover'));
  }
  function scheduleHomePhotoClock(){
    if(homePhotoClock!==null){clearTimeout(homePhotoClock);homePhotoClock=null;}
    if(document.hidden||(homePhotoMotion.matches||document.documentElement.classList.contains('se-a11y-motion'))||!isProductFeedPage(state.page)||![...visibleHomePhotos].some(e=>!e.paused))return;
    homePhotoClock=setTimeout(()=>{
      homePhotoClock=null;
      const now=performance.now();
      for(const entry of visibleHomePhotos){
        if(homePhotoBlocked(entry)){entry.due=now+homeSlideTime;continue;}
        if(!entry.loading&&now>=entry.due)void changeHomePhoto(entry,1,false);
      }
      scheduleHomePhotoClock();
    },350);
  }
  async function changeHomePhoto(entry,direction,manual){
    if(entry.loading&&!manual)return;
    const total=entry.images.length;
    const origin=entry.target??entry.index;
    const serial=++entry.serial;
    entry.loading=true;
    entry.due=performance.now()+homeSlideTime;
    try{
      for(let offset=1;offset<total;offset++){
        const next=(origin+direction*offset+total)%total;
        if(entry.failed.has(next)||next===entry.index)continue;
        entry.target=next;
        const candidate=new Image();
        candidate.src=cardPath(entry.images[next]);
        try{await candidate.decode().catch(async error=>{const original=cardOriginal(entry.images[next]);if(original===cardPath(entry.images[next]))throw error;candidate.src=original;await candidate.decode();});}
        catch {
          if(serial!==entry.serial)return;
          entry.failed.add(next);continue;
        }
        if(serial!==entry.serial||!entry.card.isConnected||(!manual&&homePhotoBlocked(entry)))return;
        entry.animation?.cancel();
        entry.img.src=candidate.src;
        entry.index=next;
        entry.card.dataset.photoIndex=String(next);
        entry.counter.textContent=(next+1)+' / '+total;
        entry.card.querySelectorAll('.se-card-dots i').forEach((dot,i)=>dot.classList.toggle('current',i===next));
        if(manual)entry.status.textContent='ფოტო '+(next+1)+' / '+total;
        homePhotoRemember(entry);
        if(!(homePhotoMotion.matches||document.documentElement.classList.contains('se-a11y-motion'))&&entry.img.animate)entry.animation=entry.img.animate([{opacity:.55},{opacity:1}],{duration:225,easing:'ease-out'});
        return;
      }
    }finally{
      if(serial===entry.serial){entry.loading=false;entry.target=null;}
    }
  }
  function registerHomePhotos(container){
    if(!container)return;
    const isFeed=container.matches('.shop-feed-batch');
    const products=new Map((isFeed?homeFeedOrder.slice(Number(container.dataset.start),Number(container.dataset.start)+Number(container.dataset.count)):state.items).map(p=>[String(p.id),p]));
    for(const card of container.querySelectorAll('[data-home-photo-card]')){
      if(homePhotoCards.has(card))continue;
      const product=products.get(card.dataset.productId);
      if(!product)continue;
      const images=productCardView(product).images,index=Number(card.dataset.photoIndex)||0;
      const entry={card,images,index,paused:card.dataset.photoPaused==='true',due:performance.now()+homeSlideTime,
        img:card.querySelector('.ref-product-png'),counter:card.querySelector('.se-home-photo-count'),status:card.querySelector('.se-home-photo-status'),
        serial:0,target:null,loading:false,failed:new Set(),animation:null};
      homePhotoCards.set(card,entry);
      homePhotoObserver?.observe(card);
    }
  }
  function unregisterHomePhotos(container){
    for(const card of container.querySelectorAll('[data-home-photo-card]')){
      const entry=homePhotoCards.get(card);if(!entry)continue;
      entry.serial++;entry.animation?.cancel();homePhotoObserver?.unobserve(card);
      visibleHomePhotos.delete(entry);homePhotoCards.delete(card);
    }
    scheduleHomePhotoClock();
  }
  function resetHomePhotoVisibility(){
    for(const entry of visibleHomePhotos){
      entry.due=performance.now()+homeSlideTime;
      if((homePhotoMotion.matches||document.documentElement.classList.contains('se-a11y-motion')))entry.animation?.cancel();
    }
    scheduleHomePhotoClock();
  }
  homePhotoMotion.addEventListener?.('change',resetHomePhotoVisibility);
  document.addEventListener('visibilitychange',resetHomePhotoVisibility);
  document.addEventListener('pointerdown',e=>{
    homePhotoWipe=null;
    if(!e.isPrimary){homePhotoPointer=null;return;}
    if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
    const entry=homePhotoCards.get(e.target.closest('.se-home-product-photo')?.closest('[data-home-photo-card]'));
    if(entry)homePhotoPointer={id:e.pointerId,x:e.clientX,y:e.clientY,entry};
  },{passive:true});
  document.addEventListener('pointercancel',e=>{if(homePhotoPointer?.id===e.pointerId)homePhotoPointer=null;},{passive:true});
  document.addEventListener('pointerup',e=>{
    const start=homePhotoPointer;
    if(!start||start.id!==e.pointerId)return;
    homePhotoPointer=null;
    start.entry.due=performance.now()+homeSlideTime;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    if(Math.abs(dx)>=35&&Math.abs(dx)>Math.abs(dy)*1.3){
      homePhotoWipe={card:start.entry.card,until:performance.now()+400};
      void changeHomePhoto(start.entry,dx<0?1:-1,true);
    }
  },{passive:true});
  document.addEventListener('click',e=>{
    const photo=e.target.closest('.se-home-product-photo');
    const card=e.target.closest('.se-luxe-card[data-act]');
    if(!card)return;
    if(e.detail&&card===homePhotoWipe?.card&&performance.now()<homePhotoWipe.until){
      homePhotoWipe=null;e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(photo){
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)e.stopImmediatePropagation();
      else e.preventDefault(); // The existing app product action handles regular taps.
      return;
    }
    const button=e.target.closest('[data-home-photo-action]'),entry=homePhotoCards.get(card);
    if(!button||!entry)return;
    e.preventDefault();e.stopImmediatePropagation();
    const action=button.dataset.homePhotoAction;
    if(action==='pause'){
      entry.paused=!entry.paused;
      entry.card.dataset.photoPaused=String(entry.paused);
      button.setAttribute('aria-pressed',String(entry.paused));
      button.firstElementChild.textContent=entry.paused?'▶':'Ⅱ';
      entry.due=performance.now()+homeSlideTime;
      homePhotoRemember(entry);
      scheduleHomePhotoClock();
    }else void changeHomePhoto(entry,action==='next'?1:-1,true);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    const scope=e.target.closest('.se-home-product-photo,.se-home-photo-controls'),entry=homePhotoCards.get(scope?.closest('[data-home-photo-card]'));
    if(!entry)return;
    e.preventDefault();void changeHomePhoto(entry,e.key==='ArrowRight'?1:-1,true);
  });

  // Timed 50-item batches; off-screen batches reserve exact grid height without card DOM.
  let homeFeedTimer=null,homeFeedOrder=[],homeFeedObserver=null,homeFeedResize=null;
  function feedCards(start,count){return homeFeedOrder.slice(start,start+count).map((p,i)=>referenceProductCard(p,start+i,true)).join('');}
  function feedBatch(start,count,mount=false){return '<div class="shop-feed-batch" data-start="'+start+'" data-count="'+count+'" data-mounted="'+(mount?'1':'0')+'">'+(mount?feedCards(start,count):'')+'</div>';}
  function homeFeedMarkup(){const limit=Math.min(state.homeVisibleCount,homeFeedOrder.length);let result='';for(let i=0;i<limit;i+=50)result+=feedBatch(i,Math.min(50,limit-i),i===0);return result;}
  function sizeFeedBatch(node){
    const css=getComputedStyle(node),cols=Number(css.getPropertyValue('--shop-columns'))||2,gap=parseFloat(css.rowGap)||12;
    const width=node.clientWidth;
    if(node.lastElementChild){
      const base=node.getBoundingClientRect().top;
      const bottom=Math.max(...[...node.children].slice(-cols).map(card=>card.getBoundingClientRect().bottom));
      node.dataset.measuredWidth=String(width);node.dataset.measuredHeight=String(Math.ceil(bottom-base));
    }
    const known=width===Number(node.dataset.measuredWidth)&&Number(node.dataset.measuredHeight);
    if(known){node.style.minHeight=known+'px';return;}
    const start=Number(node.dataset.start),items=homeFeedOrder.slice(start,start+Number(node.dataset.count));
    const cardWidth=(width-(cols-1)*(parseFloat(css.columnGap)||gap))/cols;
    let height=0;
    for(let i=0;i<items.length;i+=cols){
      height+=(i?gap:0)+(cardWidth-14)/1.28+153;
    }
    node.style.minHeight=Math.ceil(height)+'px';
  }
  function mountFeedBatch(node,mount){
    if(mount&&node.dataset.mounted!=='1'){node.innerHTML=feedCards(Number(node.dataset.start),Number(node.dataset.count));node.dataset.mounted='1';registerHomePhotos(node);sizeFeedBatch(node);}
    else if(!mount&&node.dataset.mounted==='1'&&!node.contains(document.activeElement)){sizeFeedBatch(node);unregisterHomePhotos(node);node.replaceChildren();node.dataset.mounted='0';}
  }
  function disconnectHomeFeed(){clearTimeout(homeFeedTimer);homeFeedTimer=null;homeFeedObserver?.disconnect();homeFeedResize?.disconnect();homeFeedObserver=null;homeFeedResize=null;
    clearTimeout(homePhotoClock);homePhotoClock=null;homePhotoObserver?.disconnect();homePhotoObserver=null;
    for(const entry of homePhotoCards.values()){entry.serial++;entry.animation?.cancel();}
    homePhotoCards.clear();visibleHomePhotos.clear();homePhotoPointer=null;homePhotoWipe=null;
  }
  function showNextHomeProducts(){
    clearTimeout(homeFeedTimer);homeFeedTimer=null;
    if(!isProductFeedPage(state.page))return;
    const from=Math.min(state.homeVisibleCount,homeFeedOrder.length),to=Math.min(homeFeedOrder.length,from+50);
    const grid=document.getElementById('refHomeProductGrid');if(!grid||from>=to)return;
    grid.insertAdjacentHTML('beforeend',feedBatch(from,to-from,!homeFeedObserver));
    const batch=grid.lastElementChild;sizeFeedBatch(batch);homeFeedObserver?.observe(batch);if(!homeFeedObserver)registerHomePhotos(batch);
    state.homeVisibleCount=to;grid.dataset.loaded=String(to);
    const sentinel=document.getElementById('refFeedSentinel');
    if(sentinel){if(to>=homeFeedOrder.length)sentinel.remove();else sentinel.querySelector('small').textContent='ნაჩვენებია '+to+' / '+homeFeedOrder.length;}
    if(to<homeFeedOrder.length)homeFeedTimer=setTimeout(showNextHomeProducts,1500);
  }
  function observeHomeFeed(){
    disconnectHomeFeed();const grid=document.getElementById('refHomeProductGrid'),screen=grid?.closest('.screen');
    if(!isProductFeedPage(state.page)||!grid||!screen){registerHomePhotos(document.querySelector('.phone > .screen'));return;}
    const chunks=[...grid.querySelectorAll('.shop-feed-batch')];
    if('IntersectionObserver' in window){
      homeFeedObserver=new IntersectionObserver(entries=>{
        for(const entry of entries)mountFeedBatch(entry.target,entry.isIntersecting);
      },{root:screen,rootMargin:'1000px 0px'});
      homePhotoObserver=new IntersectionObserver(entries=>{
        for(const visibility of entries){
          const entry=homePhotoCards.get(visibility.target);if(!entry)continue;
          if(visibility.isIntersecting&&visibility.intersectionRatio>=.38){
            visibleHomePhotos.add(entry);entry.due=performance.now()+homeSlideTime+(entry.card.offsetLeft%380);
          }else visibleHomePhotos.delete(entry);
        }
        scheduleHomePhotoClock();
      },{root:screen,threshold:.38});
    }
    for(const node of chunks){
      sizeFeedBatch(node);registerHomePhotos(node);
      if(homeFeedObserver)homeFeedObserver.observe(node);else mountFeedBatch(node,true);
    }
    if('ResizeObserver' in window){let width=0;homeFeedResize=new ResizeObserver(()=>{if(grid.clientWidth===width)return;width=grid.clientWidth;grid.querySelectorAll('.shop-feed-batch').forEach(sizeFeedBatch);});homeFeedResize.observe(grid);}
    registerHomePhotos(screen.querySelector('#seHomeSearchResults'));
    if(document.getElementById('refFeedSentinel'))homeFeedTimer=setTimeout(showNextHomeProducts,1500);
  }
  const categoryVisitKey='se_category_visits_v1';
  const viewedCategories=new Set();
  try{
    const previous=JSON.parse(sessionStorage.getItem(categoryVisitKey)||'[]');
    if(Array.isArray(previous))for(const id of previous.slice(0,200))if(typeof id==='string')viewedCategories.add(id);
  }catch{}
  let categoryViewTimer=null,pendingCategoryView='';
  function realVisibleCategory(){
    if(!window.ShopEasyPublicStore||document.visibilityState!=='visible'||state.catalogStatus!=='ready'||
      renderedPage!=='browse-category'||!document.querySelector('.phone>.screen.tree-browse'))return '';
    const [page,query]=location.hash.replace(/^#\/?/,'').split('?');
    if(page!=='browse-category')return '';
    const id=new URLSearchParams(query||'').get('cat')||'';
    return categories.some(c=>c[0]===id&&c[3]!==false)?id:'';
  }
  function scheduleCategoryView(){
    const categoryId=realVisibleCategory();
    if(categoryId&&categoryId===pendingCategoryView)return;
    clearTimeout(categoryViewTimer);pendingCategoryView='';
    if(!categoryId||viewedCategories.has(categoryId))return;
    pendingCategoryView=categoryId;
    categoryViewTimer=setTimeout(()=>{
      pendingCategoryView='';
      if(realVisibleCategory()!==categoryId)return;
      viewedCategories.add(categoryId);
      try{sessionStorage.setItem(categoryVisitKey,JSON.stringify([...viewedCategories].slice(-200)));}catch{}
      fetch('/api/v1/catalog/view',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({categoryId}),keepalive:true,credentials:'omit'}).catch(()=>{});
    },2000);
  }
  document.addEventListener('visibilitychange',scheduleCategoryView);
  const funnelSeen=new Set();
  let productOpenTimer=0;
  function scheduleFunnelProductOpen(){
    clearTimeout(productOpenTimer);
    const actor=state.localUserId, id=state.product;
    if(!window.ShopEasyPublicStore||!actor||state.publicFounder||state.page!=='detail'||document.hidden||!baseItem(id))return;
    const mark=actor+'|'+id+'|'+new Date().toISOString().slice(0,10);
    if(funnelSeen.has(mark))return;
    productOpenTimer=setTimeout(()=>{
      if(state.localUserId!==actor||state.page!=='detail'||state.product!==id||document.hidden||funnelSeen.has(mark))return;
      funnelSeen.add(mark);
      if(funnelSeen.size>250)funnelSeen.delete(funnelSeen.values().next().value);
      fetch('/api/v1/catalog/product-open',{method:'POST',keepalive:true,credentials:'same-origin',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({productId:id})}).then(r=>{if(!r.ok)funnelSeen.delete(mark);},()=>funnelSeen.delete(mark));
    },650);
  }
  document.addEventListener('visibilitychange',scheduleFunnelProductOpen);

  let productDeliveryFocusKey='';
  function focusProductDelivery(page,entry){
    if(page!=='detail'||new URLSearchParams(location.hash.split('?')[1]||'').get('section')!=='delivery'){
      productDeliveryFocusKey='';return;
    }
    const panel=$('details.ref-delivery-info');
    const header=panel?.querySelector('summary')||$('.ref-delivery-info h2');
    if(!header||entry.key===productDeliveryFocusKey)return;
    productDeliveryFocusKey=entry.key;
    if(panel)panel.open=true;else header.tabIndex=-1;
    header.focus({preventScroll:true});
    header.scrollIntoView({block:'center',behavior:'instant'});
  }
  let renderedPage='', renderVersion=0, activeTransition=null;
  function render(){const version=++renderVersion;const previousRendered=renderedPage;const currentEntry=navigationEntry();const routeChanged=renderedEntry?.key!==currentEntry.key;const currentScreen=document.querySelector('.phone > .screen');const savedScroll=currentScreen?currentScreen.scrollTop:0;const savedRails=routeChanged?[]:[...(currentScreen?.querySelectorAll(navigationRails)||[])].map(el=>el.scrollLeft);const focused=document.activeElement;const zoomProduct=!routeChanged&&currentScreen?.querySelector('.shop-gallery-dialog[open]')?.dataset.zoomProduct;const focusedId=(focused&&/^(INPUT|TEXTAREA)$/.test(focused.tagName))?focused.id:'';const focusAction=focused?.dataset?.act;const focusArticle=focused?.closest('article[data-act]')?.dataset.act;const [routeSegment,routeQuery]=location.hash.replace(/^#\/?/,'').split('?',2);
    let page=routeSegment||'home';if(page==='hom')page='home';
    if(window.ShopEasyPublicStore&&Object.hasOwn(views,'admin-subcategories')){
     const params=new URLSearchParams(routeQuery||'');
     if(page==='admin-taxonomy'||(page==='admin-categories'&&(params.get('mode')==='subcategory'||params.has('parent'))))page='admin-subcategories';
    }
    const management=window.ShopEasyManagementLoader;
    const features=window.ShopEasyRouteFeatures;
    if(!Object.hasOwn(views,page)&&!management?.claims(page)&&!features?.claims(page))page='home';const returning=routeChanged?navigationSnapshots.get(currentEntry.key):null;
    if(routeChanged){
      saveEntrySnapshot(renderedEntry,previousRendered,currentScreen);
      clearTimeout(homeSearchTimer);
      if(page==='home'){
        const query=returning?.homeSearch;
        homeSearchDraft=query?.draft||'';homeSearchTerm=homeSearchDraft.trim();homeSearchLimit=query?.limit||HOME_SEARCH_LIMIT;
      }
    }
    if(returning?.page===page&&returning.list)Object.assign(state,returning.list);
    if(routeChanged&&isProductFeedPage(page))state.homeVisibleCount=returning?.page===page?returning.homeVisibleCount:50;
    if(page==='detail'){
      const query=new URLSearchParams(location.hash.split('?')[1]||''),id=query.get('id')||localStorage.getItem('se_last_detail_product')||state.product;
      if(id&&state.items.some(p=>p.id===id)&&(state.product!==id||!state.detailHydrated)){restoreDetail(id);state.detailHydrated=true;}
      if(window.ShopEasyPublicStore&&id)hydrateDetailLink(id,query,currentEntry.key);
    }else if(state.detailSharedScope){state.detailSharedScope=null;state.detailSharedOptions=null;state.detailSharedInvalid=false;}if(state.page!==page&&p5IsPage(page))state.p5Query='';if(state.page!==page&&p10IsPage(page)){state.p10Tab='all';state.p10Search='';}if(state.page!==page&&p9IsPage(page)){state.p9Tab='all';state.p9Query='';}
    state.page=page;let view;try{view=management?.view(page,state)??features?.view(page,state)??views[page]?.();if(typeof view!=='string')throw Error('View unavailable');}catch(error){console.error('ShopEasy view failed:',page,error?.name);view='<main class="screen phase-screen has-nav"><h1>გვერდი ვერ ჩაიტვირთა</h1><p role="alert">სცადე მოგვიანებით ან დაბრუნდი მთავარ გვერდზე.</p><button class="btn btn-purple" type="button" data-act="route:home">მთავარი გვერდი</button></main>';}const nextLayout=document.createElement('template');nextLayout.innerHTML=`<div class="phone">${referenceHeader()}${view}${footer(page)}${modal()}${p3Modal()}${p4Modal()}${p5Modal()}${p6Modal()}${p7Modal()}${p8Modal()}${p9Modal()}${p10Modal()}${window.ShopEasyStudio?.modal?.()||''}${window.ShopEasyCatalog?.modal?.()||''}${window.ShopEasyTree?.modal?.()||''}${window.ShopEasyBanners?.modal?.()||''}</div>`;const applyView=()=>{if(version!==renderVersion)return;const headerNode=document.querySelector('.phone > .ref-header');if(headerNode){const nextHeader=nextLayout.content.querySelector('.ref-header');if(nextHeader)nextHeader.replaceWith(headerNode);}$('#app').replaceChildren(nextLayout.content);const slot=document.querySelector('[data-storefront-carousel-slot]');if(slot&&Number(slot.dataset.carouselRevision)!==carouselRevision)updatePublicCarouselSlot(slot);renderedPage=page;renderedEntry=currentEntry;renderedListState=navigationListState(page);observeHomeFeed();const screen=document.querySelector('.phone > .screen');const heading=screen?.querySelector('h1')||screen?.querySelector('h2');document.title=heading?.textContent?.trim()?'ShopEasy — '+heading.textContent.trim():'ShopEasy';if(previousRendered&&routeChanged){const target=heading||screen;if(target){target.setAttribute('tabindex','-1');target.focus({preventScroll:true});}}if(routeChanged&&returning?.page===page&&screen){screen.scrollTo({top:returning.top,behavior:'instant'});screen.querySelectorAll(navigationRails).forEach((el,index)=>el.scrollTo({left:returning.rails[index]||0,behavior:'instant'}));}if(!routeChanged&&currentScreen){const nextScreen=document.querySelector('.phone > .screen');if(nextScreen){nextScreen.classList.add('shop-content-update');nextScreen.scrollTo({top:savedScroll,behavior:'instant'});nextScreen.querySelectorAll(navigationRails).forEach((el,index)=>el.scrollTo({left:savedRails[index]||0,behavior:'instant'}));}if(focusedId){const nextFocus=document.getElementById(focusedId);if(nextFocus){nextFocus.focus({preventScroll:true});if(focusedId==='seHomeSearch'&&focused.selectionStart!==null)nextFocus.setSelectionRange(focused.selectionStart,focused.selectionEnd);}}else if(focusAction){const candidates=[...document.querySelectorAll('[data-act]')];const nextFocus=candidates.find(el=>el.dataset.act===focusAction&&(!focusArticle||el.closest('article[data-act]')?.dataset.act===focusArticle));nextFocus?.focus({preventScroll:true});}}const hero=document.querySelector('.ref-hero');if(hero)hero.dataset.paused=String(!!state.promoPaused);const gallery=document.querySelector('.ref-detail-visual');if(gallery){gallery.dataset.paused=String(!!state.galleryPaused);if(zoomProduct&&gallery.querySelector('.shop-gallery-dialog')?.dataset.zoomProduct===zoomProduct){openDetailZoom(gallery,gallery.querySelector('.shop-gallery-expand'));}}schedulePromo();scheduleDetail();scheduleCategoryView();scheduleFunnelProductOpen();focusProductDelivery(page,currentEntry);};const changePage=!!previousRendered&&routeChanged;if(activeTransition){activeTransition.skipTransition();activeTransition=null;}if(changePage&&document.startViewTransition&&!reduceStoreMotion()){try{const next=document.startViewTransition(applyView);activeTransition=next;next.ready.catch(()=>{});next.updateCallbackDone.catch(()=>{});next.finished.catch(()=>{}).finally(()=>{if(activeTransition===next)activeTransition=null;});}catch{applyView();}}else applyView();}
  function cartPairs(p,id){return variantValues(id).length?variantValues(id):selectedOptions(p);}
  function cartCanAdd(id,n){const p=baseItem(id);return !!p&&Number.isInteger(n)&&n>0&&ShopVariants.remaining(p,cartPairs(p,id),state.cart)>=n;}
  function cartAdd(id,n){const p=baseItem(id);if(!p)return false;const key=variantKey(p,cartPairs(p,id));if(!cartCanAdd(key,n)){toast('არჩეული რაოდენობა მარაგს აღემატება');return false;}state.cart[key]=qty(key)+n;rememberCartPrice(key);return true;}
  function focusRestoredLine(id){
    [...document.querySelectorAll('.se-cart-compact [data-act]')].find(el=>el.dataset.act==='select:'+id)?.focus({preventScroll:true});
  }
  function refreshCartBadge(){const next=document.createElement('template');next.innerHTML=footer(state.page);const fresh=next.content.querySelector('.bottom-nav'),current=document.querySelector('.phone>.bottom-nav');if(fresh&&current){const old=current.querySelector('[data-act="route:cart"]'),updated=fresh.querySelector('[data-act="route:cart"]');if(old&&updated)old.innerHTML=updated.innerHTML;}}
  function addProductBundle(mainId,componentIds){
    const base=baseItem(mainId);
    if(!base||!base.sellerId||state.product!==mainId||!Array.isArray(componentIds)||componentIds.length>6||
      new Set(componentIds).size!==componentIds.length||componentIds.includes(mainId))return false;
    const ids=[mainId,...componentIds], keys=[];
    for(const id of ids){
      const p=baseItem(id);
      if(!p||p.status!=='active'||p.sellerId!==base.sellerId||p.currency!==base.currency||
        (id!==mainId&&(optionGroups(p).length||(Array.isArray(p.variants)&&p.variants.length)))){
        toast('კომპლექტის ზოგიერთი ნივთი შეიცვალა. გადაამოწმე არჩევანი.');return false;
      }
      const key=variantKey(p,cartPairs(p,id));
      if(!cartCanAdd(key,1)){toast('კომპლექტის ერთ-ერთი ნივთი არ არის ხელმისაწვდომი. კალათა უცვლელია.');return false;}
      keys.push(key);
    }
    for(const key of keys){state.cart[key]=qty(key)+1;rememberCartPrice(key);}
    save();refreshCartBadge();
    if(state.page==='detail')refreshDetailOptions();
    toast('არჩეული ნივთები კალათაში დაემატა ✓');return true;
  }
  function addToCart(id,n=1){if(!cartAdd(id,n))return;save();if(state.page==='cart'||state.page==='checkout')render();else{refreshCartBadge();if(state.page==='detail')refreshDetailOptions();}toast('პროდუქტი კალათაში დაემატა ✓');}
  function refreshDetailOptions(){const current=document.querySelector('.ref-detail-upgraded');if(!current)return render();const next=document.createElement('template');next.innerHTML=referenceDetail();for(const selector of ['.shop-detail-media','.ref-detail-cost','.ref-detail-rating','.ref-color-selection','.ref-variant-options','.ref-detail-qty','.shop-detail-specs','.ref-detail-bar']){const a=document.querySelector(selector),b=next.content.querySelector(selector);if(a&&b&&a.outerHTML!==b.outerHTML){const act=document.activeElement?.dataset?.act;a.replaceWith(b);if(act)[...b.querySelectorAll('[data-act]')].find(x=>x.dataset.act===act)?.focus({preventScroll:true});}}scheduleDetail();}
  function doSearch(q){window.ShopEasyStudio?.clearGlobalDiscovery?.();q=q.trim();state.query=q;state.category='all';state.discounted=false;if(q){state.history=[q,...state.history.filter(v=>v!==q)].slice(0,5);}save();go('results',{fresh:true});}
  document.addEventListener('submit',e=>{
    if(e.target.id!=='seHomeSearchForm')return;
    e.preventDefault();
    updateHomeSearch(e.target.elements.q.value,true);
  });
  document.addEventListener('compositionend',e=>{if(e.target.id==='seHomeSearch')updateHomeSearch(e.target.value);});
  let managementSearchTimer;
  document.addEventListener('input',e=>{
    if(e.target.id==='seHomeSearch'){if(!e.isComposing)updateHomeSearch(e.target.value);return;}
    const searchKeys={p10Search:'p10Search',p9Search:'p9Query',p8Search:'p8Query',p7Search:'p7Search',p6Search:'p6Search',p5Query:'p5Query',p4AdminQuery:'p4AdminQuery'};
    if(searchKeys[e.target.id]){const field=e.target,id=field.id,page=state.page;state[searchKeys[id]]=field.value;clearTimeout(managementSearchTimer);managementSearchTimer=setTimeout(()=>{if(state.page!==page)return;const pos=field.selectionStart;render();const next=document.getElementById(id);if(next&&document.activeElement===next&&pos!==null)next.setSelectionRange(pos,pos);},140);return;}
    if(e.target.id==='p4HelpQuery'){state.p4HelpSearch=e.target.value;document.querySelectorAll('.p4-faq').forEach((x,i)=>{const [q,a]=p4Faqs[i];x.hidden=!!state.p4HelpSearch && !(q+a).toLocaleLowerCase().includes(state.p4HelpSearch.toLocaleLowerCase());});return;}

    if(e.target.id==='p3BrandSearch'){
      state.p3BrandsQuery=e.target.value;const visible=p3Brands.filter(b=>state.p3BrandFilter==='all'||(state.p3BrandFilter==='tech'?['nova','pulse']:state.p3BrandFilter==='fashion'?['luna','motion']:['violet','form']).includes(b.id));
      let count=0;document.querySelectorAll('.p3-brand-card').forEach(el=>{const b=visible.find(b=>b.id===el.dataset.brand);const show=!!b&&(b.name+b.label).toLowerCase().includes(state.p3BrandsQuery.toLowerCase());el.hidden=!show;if(show)count++;});
      const target=$('#p3BrandCount');if(target)target.textContent='ნაპოვნია '+count;
    }
  });
  document.addEventListener('change',e=>{if(e.target.id==='p8ImportFile'){p8FileChange(e);return;}if(e.target.id==='p8ImportType'){state.p8.importType=e.target.value;p8Save();return;}if(['p6File','p6RestoreFile'].includes(e.target.id)){p6FileChange(e);return;}if(e.target.id==='p5Font'){state.p5.themeFont=e.target.value;p5Save();render();toast('შრიფტი განახლდა პრევიუში');}});
  document.addEventListener('keydown',e=>{
    if(e.target.closest('.ref-detail-visual')&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){e.preventDefault();setDetailSlide(state.detailSlide+(e.key==='ArrowRight'?1:-1));rememberDetail();scheduleDetail();return;}
    if(e.target.closest('.ref-hero')&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){e.preventDefault();showPromo(state.promoIndex+(e.key==='ArrowRight'?1:-1));schedulePromo();return;}
    if((e.key==='Enter'||e.key===' ')&&e.target.matches('.ref-product[role="link"]')){e.preventDefault();e.target.click();return;}

    if(e.key==='Enter'&&e.target.id==='p3CatSearch'){e.preventDefault();doSearch(e.target.value);return;}
    if(e.key==='Enter'&&e.target.id==='p3BrandSearch'){e.preventDefault();return;}if(e.key==='Enter'&&e.target.matches('[data-search]')){e.preventDefault();doSearch(e.target.value);}if(e.key==='Escape'&&state.modal){state.modal='';render();}});
  document.addEventListener('click',async e=>{
    const el=e.target.closest('[data-act]');if(!el)return;
    if(e.target.closest('[data-stop]')&&el.classList.contains('modal-backdrop'))return;
    const cmd=el.dataset.act;const [action,arg,arg2]=cmd.split(':');
    if(action.startsWith('p10-')){p10Action(action,arg,arg2);return;}
    if(action.startsWith('p9-')){p9Handle(action,arg,arg2);return;}
    if(action.startsWith('p8-')){p8Handle(action,arg,arg2,el);return;}
    if(action.startsWith('p7-')){p7Handle(action,arg,arg2);return;}
    if(action.startsWith('p6-')){p6Handle(action,arg,arg2);return;}
    if(action.startsWith('p5-')){p5Handle(action,arg,arg2);return;}
    if(action==='catalog-retry'){void loadCatalog();return;}
    if(action==='back'){goBack(arg||'home');return;}
    if(action==='route'){state.p10Menu=false;state.p10Dialog='';if(arg==='detail'){state.gallery=item(state.product)?.image;}go(arg);return;}
    if(action==='product'||action==='product-delivery'){const selected=baseItem(arg);if(!selected)return;noteCategory(selected.category,2);state.gallery=selected.image;const pairs=variantValues(arg);if(pairs.length){state.variantSelections[selected.id]=Object.fromEntries(pairs);try{localStorage.setItem('se_variant_selections_v4',JSON.stringify(state.variantSelections));}catch(_){}}restoreDetail(selected.id);go(detailRoute(selected,pairs.length?pairs:selectedOptions(selected))+(action==='product-delivery'?'&section=delivery':''));return;}
    if(action==='category'&&arg==='electronics'){noteCategory(arg,2);state.category=arg;state.query='';if(window.ShopEasyTree?.setBrowse)window.ShopEasyTree.setBrowse(arg);else go('browse-category');return;}
    if(action==='category'){noteCategory(arg,2);state.category=arg;state.query='';state.discounted=false;if(window.ShopEasyTree?.setBrowse)window.ShopEasyTree.setBrowse(arg);else go('browse-category');return;}
    if(action==='category-rail'){
      const rail=el.closest('.se-category-rail-shell')?.querySelector('.se-category-rail'),first=rail?.firstElementChild;
      if(first)rail.scrollBy({left:(arg==='prev'?-1:1)*(first.getBoundingClientRect().width+(parseFloat(getComputedStyle(rail).columnGap)||0)),behavior:reduceStoreMotion()?'instant':'smooth'});
      return;
    }
    if(action==='home-search-clear'){
      const input=$('#seHomeSearch');if(input){input.value='';updateHomeSearch('');input.focus();}return;
    }
    if(action==='home-search-more'){
      const start=homeSearchLimit;
      homeSearchLimit+=HOME_SEARCH_LIMIT;paintHomeSearch();
      document.querySelectorAll('#seHomeSearchResults .ref-product')[start]?.focus({preventScroll:true});return;
    }
    if(action==='query'){doSearch(arg);return;}
    if(action==='ref-next'){showPromo(state.promoIndex+1);schedulePromo();return;}
    if(action==='ref-prev'){showPromo(state.promoIndex-1);schedulePromo();return;}
    if(action==='promo'){showPromo(arg);schedulePromo();return;}
    if(action==='detail-reviews'){
      const dest=document.getElementById('se-product-reviews');
      if(dest){dest.focus({preventScroll:true});dest.scrollIntoView({block:'start',behavior:reduceStoreMotion()?'instant':'smooth'});}
      return;
    }
    if(action==='promo-pause'||action==='gallery-pause'){const promo=action==='promo-pause',key=promo?'promoPaused':'galleryPaused';state[key]=!state[key];el.textContent=state[key]?'▶':'Ⅱ';el.setAttribute('aria-pressed',String(state[key]));el.setAttribute('aria-label',state[key]?'ავტომატური მოძრაობის გაგრძელება':'ავტომატური მოძრაობის გაჩერება');const frame=el.closest(promo?'.ref-hero':'.ref-detail-visual');if(frame)frame.dataset.paused=String(state[key]);if(promo)schedulePromo();else scheduleDetail();return;}
    if(action==='more-products'){showNextHomeProducts();return;}
    if(action==='browse-all'){state.category='all';state.query='';state.discounted=false;state.order='default';go('results');return;}
    if(action==='sale'){state.category='all';state.query='';state.discounted=true;go('offers');return;}
    if(action==='toggle-discount'){state.discounted=!state.discounted;render();return;}
    if(action==='reset-filter'||action==='clear-search'){window.ShopEasyStudio?.clearGlobalDiscovery?.();state.category='all';state.query='';state.discounted=false;render();return;}
    if(action==='sort'){state.modal='sort';render();return;}
    if(action==='sortby'){state.order=arg;state.modal='';render();return;}
    if(action==='wish'){state.wishes.has(arg)?state.wishes.delete(arg):state.wishes.add(arg);save();const on=state.wishes.has(arg);if(state.page==='favorites')render();else document.querySelectorAll('[data-act]').forEach(btn=>{if(btn.dataset.act==='wish:'+arg){btn.setAttribute('aria-pressed',String(on));btn.setAttribute('aria-label',on?'რჩეულებიდან წაშლა':'რჩეულებში დამატება');btn.innerHTML=icon('heart',btn.closest('.se-card-media-buttons')?'white':(on?'purple':'dark'));btn.animate([{transform:'scale(.9)'},{transform:'scale(1)'}],{duration:180});}});toast(on?'დაემატა რჩეულებს ❤️':'წაიშალა რჩეულებიდან');return;}
    if(action==='card-color'){
      const p=baseItem(arg),g=optionGroups(p).find(group=>groupKind(group)==='color'),value=g?.values[Number(arg2)];
      if(!p||!g||value===undefined||optionUnavailable(p,g,value))return;
      const pairs={...Object.fromEntries(selectedOptions(p)),[g.id]:value},r=ShopVariants.resolve(p,pairs);
      if(r.stock<=0||(p.variants?.length&&!r.match))return;
      state.variantSelections[p.id]=pairs;homeCardMemory.delete(p.id);
      if(state.detailSharedOptions?.id===p.id)state.detailSharedOptions=null;
      try{localStorage.setItem('se_variant_selections_v4',JSON.stringify(state.variantSelections));}catch(_){}
      render();return;
    }
    if(action==='variant'){const p=baseItem(state.product),g=optionGroups(p)[Number(arg)],v=g?.values[Number(arg2)],pairs=p&&g?selectedOptions(p).map(([k,x])=>[k,k===g.id?v:x]):[];if(p&&g&&v!==undefined&&!optionUnavailable(p,g,v)&&(!p.variants?.length||ShopVariants.resolve(p,Object.fromEntries(pairs)).match)&&ShopVariants.remaining(p,pairs,state.cart)>0){state.variantSelections[p.id]={...Object.fromEntries(selectedOptions(p)),[g.id]:v};state.detailSharedOptions=null;state.detailSharedInvalid=false;state.detailSlide=0;state.detailQty=1;rememberDetail();if(groupKind(g)==='color'&&detailSupportsColors(p)){const tone=/შავ|black/i.test(v)?'black':/ვარდის|pink/i.test(v)?'pink':/იასამნის|იისფერ|purple|violet/i.test(v)?'purple':null;if(tone){state.selectedColors[p.id]=tone;state.color=tone;save();rememberDetail();}}try{localStorage.setItem('se_variant_selections_v4',JSON.stringify(state.variantSelections));}catch(_){}refreshDetailOptions();}return;}
    if(action==='add'){addToCart(arg,Math.max(1,Number(arg2)||1));return;}
    if(action==='inc'){if(cartCanAdd(arg,1)){state.cart[arg]=qty(arg)+1;save();render();}else toast('მარაგი ამოწურულია');return;}
    if(action==='dec'){state.cart[arg]=Math.max(1,qty(arg)-1);save();render();return;}
    if(action==='cart-accept-price'){acknowledgeCartPrice(arg,el.dataset.priceExpected);return;}
    if(action==='cart-clear-open'){showCartClearDialog();return;}
    if(action==='clear-cart'){
      if(state.page==='cart'&&cartClearDialog?.open&&el.closest('.se-cart-clear-dialog')===cartClearDialog){
        state.cart={};state.cartSelected={};save();render();finishCartClear();toast('კალათა გასუფთავდა');
      }
      return;
    }
    if(action==='remove'&&state.page==='cart'&&Object.hasOwn(state.cart,arg)){
      const n=qty(arg),selected=state.cartSelected[arg],title=item(arg)?.title||'ნივთი';
      delete state.cart[arg];delete state.cartSelected[arg];recordCartUndo(arg,n,selected,title);
      save();render();document.querySelector('[data-act="cart-undo"]')?.focus({preventScroll:true});return;
    }
    if(action==='cart-undo'&&state.page==='cart'){
      const undo=cartUndoCurrent();if(!undo)return;
      if(!currentCartLine(undo.id)||!cartCanAdd(undo.id,undo.n)){toast('ნივთი ვერ დაბრუნდა: ვარიანტი ან მარაგი შეიცვალა');return;}
      state.cart[undo.id]=undo.n;state.cartSelected[undo.id]=undo.selected;
      finishCartUndo(undo);rememberCartPrice(undo.id);save();render();focusRestoredLine(undo.id);return;
    }
    if(action==='select'){state.cartSelected[arg]=state.cartSelected[arg]===false?true:false;render();return;}
    if(action==='cart-toggle-all'&&state.page==='cart'){
      const keys=Object.keys(state.cart).filter(id=>qty(id)>0&&currentCartLine(id)),all=keys.every(id=>state.cartSelected[id]!==false);
      for(const id of keys)state.cartSelected[id]=!all;
      render();return;
    }
    if(action==='cart-groups'&&state.page==='cart'){
      const target=document.getElementById('cart-checkout-options');
      target?.scrollIntoView({block:'start'});target?.focus({preventScroll:true});return;
    }
    if(action==='detail-photo-open'){
      openDetailZoom(el.closest('.ref-detail-visual'),el);
      return;
    }
    if(action==='detail-photo-close'){el.closest('dialog')?.close();return;}
    if(action==='detail-slide-next'){setDetailSlide(state.detailSlide+1);rememberDetail();scheduleDetail();return;}
    if(action==='detail-slide-prev'){setDetailSlide(state.detailSlide-1);rememberDetail();scheduleDetail();return;}
    if(action==='detail-slide'){setDetailSlide(arg);rememberDetail();scheduleDetail();return;}
    if(action==='gallery'){state.gallery=arg;render();return;}
    if(action==='color'){
      if(detailSupportsColors(item(state.product))&&['purple','black','pink'].includes(arg)){
        state.color=arg;state.selectedColors[state.product]=arg;state.detailSlide=0;save();rememberDetail();
        refreshDetailOptions();
      }else if(arg2){state.color=arg;state.gallery=arg2;render();}
      return;
    }
    if(action==='tab'){state.tab=arg;rememberDetail();render();return;}
    if(action==='detail-inc'){const p=baseItem(state.product);const limit=p?ShopVariants.remaining(p,selectedOptions(p),state.cart):0;if((state.detailQty||1)>=limit){toast('მარაგი ამოწურულია');return;}state.detailQty=(state.detailQty||1)+1;rememberDetail();refreshDetailOptions();return;}
    if(action==='detail-dec'){state.detailQty=Math.max(1,(state.detailQty||1)-1);rememberDetail();refreshDetailOptions();return;}
    if(action==='shipping'){state.shipping=arg;state.p4Pickup=arg==='post'?'pickup':arg;p4Save();render();return;}
    if(action==='address'){state.p3AddressFromCheckout=true;go('addresses');return;}
    if(action==='save-address'){const input=$('#newAddress');if(input?.value.trim()){state.address=input.value.trim();state.modal='';render();toast('მისამართი შენახულია');}else toast('შეიყვანეთ მისამართი');return;}
    if(action==='close-modal'){state.modal='';render();return;}
    if(action==='place-order'){if(selectedIds().some(id=>{const p=baseItem(id);return !p||ShopVariants.remaining(p,cartPairs(p,id),state.cart,id)<qty(id);})){toast('შეამოწმე კალათის მარაგი');return;}if(count()===0){toast('მონიშნეთ მინიმუმ ერთი პროდუქტი');return;}state.lastTotal=total();const number='ES-D'+String(Date.now()).slice(-6);const lines=selectedIds().map(id=>({id,n:qty(id)}));state.orders.unshift({id:number,date:formatKaDate(new Date()),status:'processing',eta:'არ არის ცნობილი',price:state.lastTotal,lines});state.activeOrder=number;state.orderTab='all';for(const line of lines){delete state.cart[line.id];delete state.cartSelected[line.id];}state.shipping='courier';save();go('success');return;}
    if(action==='history-remove'){state.history=state.history.filter(x=>x!==arg);save();render();return;}
    if(action==='share'){
      const p=window.ShopEasyPublicStore&&state.page==='detail'?baseItem(state.product):null,url=p?detailShareUrl(p):location.href;
      try{await navigator.clipboard.writeText(url);toast('ბმული დაკოპირდა');}
      catch{window.prompt('დააკოპირე გასაზიარებელი ბმული:',url);}
      return;
    }
    if(action==='social'){toast('სოციალური ავტორიზაცია დემო რეჟიმშია');return;}
    if(action==='scan'){toast('კამერის/ხმოვანი ძებნის ინტეგრაცია ჯერ დემოა');return;}
    if(action==='forgot'){toast('პაროლის აღდგენას სჭირდება ავტორიზაციის სერვერი');return;}
    if(action==='notify'){toast('ახალი შეტყობინებები არ არის');return;}
    if(action==='orders'){go('orders');return;}
    if(action==='order-tab'){state.orderTab=arg;render();return;}
    if(action==='order-open'){state.activeOrder=arg;go('order-details');return;}
    if(action==='order-download'){const o=orderById();const summary=`შეკვეთა № ${o.id}\nთარიღი: ${o.date}\nჯამი: ${pound(o.price,o.currency||'GBP')}\n${o.lines.map(l=>(l.title||productName(l.id))+' ×'+l.n).join('\n')}`;try{await navigator.clipboard.writeText(summary);toast('შეკვეთის დეტალები დაკოპირებულია');}catch{toast('კოპირება ამ ბრაუზერში მიუწვდომელია');}return;}
    if(action==='tracking-copy'){try{await navigator.clipboard.writeText('DEMO-'+orderById().id);toast('დემო ნომერი დაკოპირებულია');}catch{toast('კოპირება მიუწვდომელია');}return;}
    if(action==='toggle-lists'){state.listsOpen=!state.listsOpen;render();return;}
    if(action==='compare-product'){if(!state.compare.includes(arg))state.compare=[...state.compare,arg].slice(-2);save();go('comparison');return;}
    if(action==='compare-remove'){state.compare=state.compare.filter(x=>x!==arg);save();render();return;}
    if(action==='compare-add'){state.modal='compare-add';render();return;}
    if(action==='compare-select'){if(!state.compare.includes(arg))state.compare.push(arg);state.compare=state.compare.slice(-3);state.modal='';save();go('comparison');return;}
    if(action==='compare-cart'){state.compare.forEach(id=>cartAdd(id,1));save();go('cart');return;}
    if(action==='reviews-tab'){state.reviewsTab=arg;render();return;}
    if(action==='review-write'){state.modal='review';render();return;}
    if(action==='review-helpful'){toast('მადლობა შეფასებისთვის! (დემო)');return;}
    if(action==='support-chat'||action==='support-email'||action==='support-faq'){state.supportMode=action.split('-')[1];render();return;}
    if(action==='support-phone'){toast('ტელეფონის რეალური ნომერი ჯერ მითითებული არ არის');return;}
    if(action==='faq'){state.faqOpen=state.faqOpen===Number(arg)?-1:Number(arg);render();return;}
    if(action==='notice-tab'){state.noticeTab=arg;render();return;}
    if(action==='notice-all-read'){state.readNotices=sampleNotices.map(n=>n.id);save();render();return;}
    if(action==='notice-open'){if(!state.readNotices.includes(arg))state.readNotices.push(arg);save();const n=sampleNotices.find(v=>v.id===arg);go(n?.type==='orders'?'orders':n?.type==='promos'?'results':'loyalty');return;}
    if(action==='loyalty-redeem'){if(state.couponRedeemed){toast('დემო კუპონი უკვე გააქტიურებულია');}else if(state.points>=500){state.points-=500;state.couponRedeemed=true;save();render();toast('დემო კუპონი გააქტიურებულია — რეალური ფასდაკლება არაა');}else toast('დემო ქულები არ არის საკმარისი');return;}
    if(action==='profile-edit'){go('edit-profile');return;}
    if(action==='save-profile'){const name=$('#phase2Name')?.value.trim(),email=$('#phase2Email')?.value.trim();if(!name||!email){toast('შეავსეთ სახელი და ელ.ფოსტა');return;}state.profileName=name;state.profileEmail=email;state.modal='';save();render();return;}
    if(action==='payment-settings'){go('payment-methods');return;}

    // Phase 4 - user-facing settings and demonstration admin operations.
    if(action==='p4-pref'){state.p4Prefs[arg]=!state.p4Prefs[arg];p4Save();render();return;}
    if(action==='p4-prefs-save'){p4Save();toast('შეტყობინებების არჩევანი ლოკალურად შენახულია ✓');return;}
    if(action==='p4-sec'){state.p4Security[arg]=!state.p4Security[arg];p4Save();render();toast('მხოლოდ დემო არჩევანი — ანგარიშის უსაფრთხოება არ შეცვლილა');return;}
    if(action==='p4-sec-save'){p4Save();toast('დემო პარამეტრები შენახულია; რეალური დაცვა არ გააქტიურებულა');return;}
    if(action==='p4-passinfo'){toast('პაროლის შეცვლა და სესიების მართვა საჭიროებს რეალურ ავტორიზაციას');return;}
    if(action==='p4-gift-amount'){state.p4GiftAmount=Number(arg);render();return;}
    if(action==='p4-faq'){const idx=Number(arg);state.p4SupportFAQ=state.p4SupportFAQ===idx?-1:idx;render();return;}
    if(action==='p4-help-open'){state.p4Modal='help';render();return;}
    if(action==='p4-pickup'){state.p4Pickup=arg;state.shipping=arg==='pickup'?'post':arg;p4Save();render();return;}
    if(action==='p4-pickup-save'){state.shipping=state.p4Pickup==='pickup'?'post':state.p4Pickup;p4Save();toast('დემო მიწოდების მეთოდი არჩეულია');go('checkout');return;}
    if(action==='p4-legal'){state.p4ActiveId=arg;state.p4Modal='legal';render();return;}
    if(action==='p4-admin-menu'){go('admin-menu');return;}
    if(action==='p4-period'){state.p4AdminPeriod=state.p4AdminPeriod==='30'?'7':state.p4AdminPeriod==='7'?'90':'30';render();return;}
    if(action==='p4-order-tab'){state.p4AdminTab=arg;render();return;}
    if(action==='p4-product-tab'){state.p4ProductTab=arg;render();return;}
    if(action==='p4-order-filter'){state.p4AdminTab=state.p4AdminTab==='all'?'new':'all';render();return;}
    if(action==='p4-product-filter'){state.p4ProductTab=state.p4ProductTab==='all'?'low':'all';render();return;}
    if(action==='p4-order-open'){state.p4ActiveId=arg;state.p4Modal='order';render();return;}
    if(action==='p4-product-edit'){state.p4ActiveId=arg;state.p4Modal='product';render();return;}
    if(action==='p4-product-new'){state.p4ActiveId='';state.p4Modal='product';render();return;}
    if(action==='p4-stock-edit'){state.p4ActiveId=arg;state.p4Modal='stock';render();return;}
    if(action==='p4-admin-order-new'){const i=state.p4AdminOrders.length+1;state.p4AdminOrders.unshift({id:'ES-NEW-'+Date.now().toString().slice(-5),customer:'დემო მომხმარებელი '+i,price:279,status:'new',product:'headphones'});p4Save();render();toast('საჩვენებელი შეკვეთა დაემატა');return;}
    if(action==='p4-export'){const data=JSON.stringify(state.p4Stocks,null,2);const blob=new Blob([data],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='shopeasy-demo-products.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);toast('საჩვენებელი JSON ექსპორტირებულია');return;}
    if(action==='p4-modal-close'){state.p4Modal='';render();return;}

    // Phase 3 interactions (all local demo operations).
    if(action==='p3-promo'){go('promotions');return;}
    if(action==='p3-sub'){state.p3Subcat=arg;render();return;}
    if(action==='p3-brand'){state.p3Brand=arg;state.p3BrandTab=0;go('brand-store');return;}
    if(action==='p3-brand-filter'){state.p3BrandFilter=arg;render();return;}
    if(action==='p3-brand-tab'){state.p3BrandTab=Number(arg);render();return;}
    if(action==='p3-promo-filter'){state.p3PromoFilter=arg;render();return;}
    if(action==='p3-address-select'){if(state.p3Addresses.some(a=>a.id===arg)){state.p3AddressId=arg;state.address=state.p3Addresses.find(a=>a.id===arg).city+', '+state.p3Addresses.find(a=>a.id===arg).street;p3Save();render();toast('მიწოდების მისამართი არჩეულია');}return;}
    if(action==='p3-address-new'){state.p3EditingAddress='';state.modal='p3-address';render();return;}
    if(action==='p3-address-edit'){state.p3EditingAddress=arg;state.modal='p3-address';render();return;}
    if(action==='p3-address-delete'){const addr=state.p3Addresses.find(a=>a.id===arg);if(!addr)return;state.p3EditingAddress=arg;state.modal='p3-address-confirm';render();return;}
    if(action==='p3-confirm-remove'){state.p3Addresses=state.p3Addresses.filter(a=>a.id!==state.p3EditingAddress);if(!state.p3Addresses.some(a=>a.id===state.p3AddressId))state.p3AddressId=state.p3Addresses[0]?.id||'';state.modal='';p3Save();render();toast('მისამართი წაშლილია (ლოკალურად)');return;}
    if(action==='p3-payment-select'){state.p3Payment=arg;p3Save();render();toast('დემო გადახდის მეთოდი არჩეულია');return;}
    if(action==='p3-payment-new'){state.modal='p3-payment';render();return;}
    if(action==='p3-payment-create'){if(!state.p3PaymentExtra.some(a=>a.id==='demo-new'))state.p3PaymentExtra.push({id:'demo-new',name:'საჩვენებელი ბარათი',last:'0000',expiry:'—',art:'DEMO',color:'purple'});state.p3Payment='demo-new';state.modal='';p3Save();render();toast('დამატებულია მხოლოდ დემო მეთოდი; ბარათის მონაცემები არ შეგვიგროვებია');return;}
    if(action==='p3-return-show'){const r=state.p3Returns.find(r=>r.id===arg);if(r){state.p3ActiveReturn=arg;p3Save();}go('return-status');return;}

    if(action==='security'){go('account-security');return;}
    if(action==='about'){toast('ShopEasy · დიზაინის დემო ვერსია');return;}
    if(action==='logout'){state.loggedIn=false;render();return;}
  });
  document.addEventListener('submit',e=>{
    if(p10Submit(e))return;
    if(p9Submit(e))return;
    if(p8Submit(e))return;
    if(p7Submit(e))return;
    if(p6Submit(e))return;
    if(p5Submit(e))return;
    if(e.target.id==='p4GiftForm'){e.preventDefault();if(!e.target.reportValidity())return;const fd=new FormData(e.target);const email=String(fd.get('email')||'').trim();if(!email)return;toast(`დემო სასაჩუქრე ბარათი £${state.p4GiftAmount} — გაგზავნა არ შესრულებულა`);e.target.reset();return;}
    if(e.target.id==='p4HelpForm'){e.preventDefault();if(!e.target.reportValidity())return;state.p4Modal='';render();toast('დემო შეტყობინება დაფიქსირდა მხოლოდ ამ ბრაუზერში');return;}
    if(e.target.id==='p4OrderForm'){e.preventDefault();const o=state.p4AdminOrders.find(x=>x.id===state.p4ActiveId);if(!o)return;o.status=String(new FormData(e.target).get('status')||o.status);p4Save();state.p4Modal='';render();toast('დემო შეკვეთის სტატუსი განახლებულია ✓');return;}
    if(e.target.id==='p4ProductForm'){e.preventDefault();if(!e.target.reportValidity())return;const fd=new FormData(e.target);const title=String(fd.get('title')||'').trim(),sku=String(fd.get('sku')||'').trim(),price=Number(fd.get('price')),stock=Number(fd.get('stock'));if(!title||!sku||!Number.isFinite(price)||!Number.isInteger(stock)||price<0||stock<0){toast('შეამოწმე მონაცემები');return;}let p=state.p4Stocks.find(x=>x.id===state.p4ActiveId);if(p){Object.assign(p,{title,sku,price,stock});}else{p={id:'custom-'+Date.now().toString().slice(-8),img:'shoppingbag',title,sku,price,stock,status:stock<15?'low':'active'};state.p4Stocks.push(p);}p4Save();state.p4Modal='';render();toast('დემო პროდუქტი შენახულია ✓');return;}
    if(e.target.id==='p4StockForm'){e.preventDefault();if(!e.target.reportValidity())return;const p=state.p4Stocks.find(x=>x.id===state.p4ActiveId);if(!p)return;const stock=Number(new FormData(e.target).get('stock'));if(!Number.isInteger(stock)||stock<0)return;p.stock=stock;p4Save();state.p4Modal='';render();toast('საჩვენებელი მარაგი განახლებულია ✓');return;}

    if(e.target.id==='p3ProfileForm'){
      e.preventDefault();if(!e.target.reportValidity())return;
      const fd=new FormData(e.target);state.profileName=String(fd.get('name')||'').trim();state.profileEmail=String(fd.get('email')||'').trim();state.p3Phone=String(fd.get('phone')||'').trim();
      try{localStorage.setItem('se_p3_birth',JSON.stringify(String(fd.get('birthday')||'')));}catch(_){}
      save();p3Save();render();toast('პროფილი შენახულია ამ მოწყობილობაზე ✓');return;
    }
    if(e.target.id==='p3AddressForm'){
      e.preventDefault();if(!e.target.reportValidity())return;
      const fd=new FormData(e.target);
      const address={id:state.p3EditingAddress||('a'+Date.now()),name:String(fd.get('name')||'').trim(),city:String(fd.get('city')||'').trim(),street:String(fd.get('street')||'').trim(),zip:String(fd.get('zip')||'').trim()};
      if(!address.name||!address.city||!address.street||!address.zip){toast('შეავსე ყველა ველი');return;}
      if(state.p3EditingAddress)state.p3Addresses=state.p3Addresses.map(a=>a.id===address.id?address:a);
      else state.p3Addresses.push(address);
      if(!state.p3AddressId)state.p3AddressId=address.id;
      state.modal='';p3Save();render();toast('მისამართი შენახულია ✓');return;
    }
    if(e.target.id==='p3ReturnForm'){
      e.preventDefault();if(!e.target.reportValidity())return;
      const fd=new FormData(e.target), reason=String(fd.get('reason')||'').trim();if(!reason)return;
      const id='RMA-D'+Date.now().toString().slice(-8);
      const demoOrder=state.orders.find(o=>o.status==='delivered')||state.orders[0];
      const returnedProduct=demoOrder?.lines.find(l=>item(l.id))?.id||state.items[0]?.id;
      state.p3Returns.unshift({id,orderId:demoOrder?.id||'ES-DEMO',product:returnedProduct,reason,date:new Date().toISOString().slice(0,10),status:'processing',comment:String(fd.get('comment')||'').trim()});
      state.p3ActiveReturn=id;p3Save();go('return-status');toast('დემო დაბრუნების მოთხოვნა შეიქმნა ✓');return;
    }

    if(e.target.id==='reviewForm'){e.preventDefault();const fd=new FormData(e.target);state.reviews.unshift({author:state.profileName,date:formatKaDate(new Date()),rating:Number(fd.get('rating')),text:String(fd.get('text')||'').trim(),product:state.product});state.modal='';save();render();toast('შეფასება შენახულია მხოლოდ ამ მოწყობილობაზე');return;}
    if(e.target.id==='supportForm'){e.preventDefault();const fd=new FormData(e.target);const message=String(fd.get('message')||'').trim();if(!message)return;state.supportMessages.push(message);render();toast('შეტყობინება შენახულია დემოში, რეალურად არ გაიგზავნა');return;}
    if(e.target.id==='loginForm'){e.preventDefault();if(!e.target.reportValidity())return;state.loggedIn=true;go('profile');toast('დემო შესვლა წარმატებულია ✓');}
    if(e.target.id==='registerForm'){e.preventDefault();if(!e.target.reportValidity())return;const fd=new FormData(e.target);if(fd.get('password')!==fd.get('repeat')){toast('პაროლები ერთმანეთს არ ემთხვევა');return;}toast('დემო ფორმა შემოწმებულია — რეალური ანგარიში არ შექმნილა');go('login');}
  });
  window.addEventListener('hashchange',render);
  function setCatalogMeta(json){
    state.catalogCurrency=json.currency==='GEL'?'GEL':'GBP';
    loadCategoryPopularity(json.categories);
    window.ShopEasyTree?.applyLocalTaxonomy?.(json.categories,json.categoryBrands);
    state.catalogCategoriesReady=true;
  }
  // The head starts this request early; only apply the public snapshot after
  // the deferred taxonomy and view modules have installed their handlers.
  const catalogModulesReady=document.readyState==='complete'?Promise.resolve():new Promise(resolve=>{
    document.addEventListener('DOMContentLoaded',resolve,{once:true});
  });
  let initialCatalogRequest=window.ShopEasyInitialCatalogRequest;
  delete window.ShopEasyInitialCatalogRequest;
  function takeInitialCatalogRequest(){
    const request=initialCatalogRequest;initialCatalogRequest=null;
    return request;
  }
  async function fetchCatalog(onFirstPage){
    const readCatalog=async path=>{
      const r=await (path==='data.json?catalogPage=1'&&initialCatalogRequest ? takeInitialCatalogRequest() : fetch(path,{cache:'no-store',signal:AbortSignal.timeout?.(12000)}));
      if(!r.ok)throw Error('catalog_unavailable');
      const json=await r.json();
      if(!Array.isArray(json.products)||json.products.some(p=>!p||typeof p.id!=='string'||!p.id)||
        new Set(json.products.map(p=>p.id)).size!==json.products.length)throw Error('invalid_catalog');
      return json;
    };
    const paged=window.ShopEasyPublicStore===true;
    const first=await readCatalog(paged?'data.json?catalogPage=1':'data.json');
    if(!first.version||cloud&&!first.localBackend)throw Error('invalid_catalog');
    if(paged)await catalogModulesReady;
    let after=first.nextCatalogAfter;
    if(!paged||after==null)return first;
    const items=new Map(first.products.map(p=>[p.id,p]));
    const cursors=new Set();
    onFirstPage?.(first);
    while(after!==null){
      if(typeof after!=='string'||!after||[...after].length>160||cursors.has(after))throw Error('invalid_catalog_cursor');
      cursors.add(after);
      const next=await readCatalog('data.json?'+new URLSearchParams({catalogPage:'1',catalogAfter:after}));
      if(!next.localBackend||!Object.hasOwn(next,'nextCatalogAfter'))throw Error('invalid_catalog_page');
      for(const row of next.products){if(items.has(row.id))throw Error('duplicate_catalog_product');items.set(row.id,row);}
      after=next.nextCatalogAfter;
    }
    return {...first,products:[...items.values()],productCount:items.size};
  }
  window.ShopEasyStudio={state,views,isTestListing,isHiddenTestListing,enabledCatalogProducts,renderPublicCarousel,referenceCategoryRail,referenceCategoryRailCard,addProductBundle,referenceSellerPreview:product=>referenceDetail(product),purchaseDetailSelection,purchaseCartSelection,selectedPurchaseCart,restorePurchaseDetail,checkoutFromCard,checkoutFromCart,checkoutCartGroups,reloadLocalCatalog:async()=>{const j=await fetchCatalog();if(!j.localBackend)throw Error('invalid_catalog');state.items=j.products;state.catalogStatus='ready';setCatalogMeta(j);render();},selectedOrderLines:()=>selectedIds().map(key=>({key,quantity:qty(key)})),finishCartClear,cartUndoCurrent,recordCartUndo,finishCartUndo,rememberCartPrice,focusRestoredLine,accountCartKey:id=>{const p=baseItem(id);return p?variantKey(p,cartPairs(p,id)):id;},p4Page,p8Page,p8Save,go,goBack,safe,pound,render,save,toast,rememberDetail,referenceProductCard,referenceCompactHeading,photo,categoryArtwork,productGallery,getCategories:()=>categories,setCategories:list=>{categories=list;},getBanners:()=>bannerRecords,setPublicBanners,setBanners:list=>{bannerRecords=normalizeBanners(Array.isArray(list)&&list.length?list:defaultPromoSlides);promoSlides=bannerRecords.filter(b=>b.enabled!==false);if(!promoSlides.length&&bannerRecords.length)promoSlides=[bannerRecords[0]];state.promoIndex=0;try{localStorage.setItem('se_hero_banners_v2',JSON.stringify(bannerRecords));}catch(_){ }}};
  // A retry shares one request and leaves the current route, search and cart intact.
  let catalogLoad=null;
  function loadCatalog(){
   if(catalogLoad)return catalogLoad;
   if(state.catalogStatus==='unavailable'){state.catalogStatus='loading';render();}
   catalogLoad=fetchCatalog(first=>{
    if(!first.localBackend)return;
    state.items=first.products;
    setCatalogMeta(first);
    render();
  }).then(json=>{
    state.catalogStatus='ready';
    const storedVersion=read('catalog_seed_version',null);
    const previousCatalog=read('admin_catalog_products',null);
    const sameVersion=storedVersion===json.version;
    const additiveFashionMigration=storedVersion==='2026-12-01-unified-50-v3'&&json.version==='2026-12-01-unified-250-fashion-v3'&&Array.isArray(previousCatalog);
    const optionsMigration=json.version==='2026-12-01-options-v4'&&Array.isArray(previousCatalog)&&['2026-12-01-unified-250-fashion-v3','2026-12-01-unified-50-v3'].includes(storedVersion);
    if(json.localBackend){window.ShopEasyLocalBackend=true;state.items=json.products;if(!state.catalogCategoriesReady)setCatalogMeta(json);}
    else if(optionsMigration){
      const seed=new Map(json.products.map(p=>[p.id,p]));
      state.items=previousCatalog.map(p=>({...seed.get(p.id),...p,optionGroups:p.optionGroups||seed.get(p.id)?.optionGroups||[],optionMode:p.optionMode||seed.get(p.id)?.optionMode||'custom'}));
      if(storedVersion==='2026-12-01-unified-50-v3'){const existing=new Set(state.items.map(p=>p.id));state.items.push(...json.products.filter(p=>p.id.startsWith('fashion-demo-')&&!existing.has(p.id)));}
    }else if(additiveFashionMigration){
      const existingIds=new Set(previousCatalog.map(p=>p.id));
      state.items=[...previousCatalog,...json.products.filter(p=>p.id.startsWith('fashion-demo-')&&!existingIds.has(p.id))];
    }else{
      state.items=(sameVersion&&Array.isArray(previousCatalog))?previousCatalog:json.products;
    }
    if(!sameVersion&&!json.localBackend){
      try{
        localStorage.setItem('se_catalog_seed_version',JSON.stringify(json.version));
        // Replace outdated seed product data, not the new schema's category tree or user orders.
        localStorage.setItem('se_admin_catalog_products',JSON.stringify(state.items));
      }catch(err){console.warn('Catalog version marker storage failed',err);}
    }
    const ids=new Set(state.items.map(p=>p.id));
    if(!ids.has(state.product))state.product=state.items[0]?.id||'';
    // Keep unavailable cart lines visible and removable instead of silently editing the basket.
    if(!json.localBackend)state.cart=Object.fromEntries(Object.entries(state.cart).filter(([id])=>ids.has(baseId(id))));
    state.wishes=new Set([...state.wishes].filter(id=>ids.has(id)));
    state.compare=(Array.isArray(state.compare)?state.compare:[]).filter(id=>ids.has(id));
    try{if(!ids.has(localStorage.getItem('se_last_detail_product')))localStorage.removeItem('se_last_detail_product');}catch(_){}
    save();
    if(!json.localBackend)window.ShopEasyCatalog?.hydrate?.();
    render();
  }).catch(err=>{
    state.catalogStatus='unavailable';
    console.error('ShopEasy catalog could not be loaded',err);
    if(!state.catalogCategoriesReady)state.items=[];
    render();
    if(!window.ShopEasyPublicStore)toast('კატალოგი ვერ ჩაიტვირთა. შეამოწმე კავშირი ან განაახლე გვერდი.');
   }).finally(()=>{catalogLoad=null;});
   return catalogLoad;
  }
  void loadCatalog();
  if(!window.ShopEasyCloudBackend&&'serviceWorker' in navigator&&location.protocol!=='file:')window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
})();
