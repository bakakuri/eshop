(() => {
 'use strict';
 const ge={ა:'a',ბ:'b',გ:'g',დ:'d',ე:'e',ვ:'v',ზ:'z',თ:'t',ი:'i',კ:'k',ლ:'l',მ:'m',ნ:'n',ო:'o',პ:'p',ჟ:'zh',რ:'r',ს:'s',ტ:'t',უ:'u',ფ:'p',ქ:'k',ღ:'gh',ყ:'q',შ:'sh',ჩ:'ch',ც:'ts',ძ:'dz',წ:'ts',ჭ:'ch',ხ:'kh',ჯ:'j',ჰ:'h'};
 const text=x=>typeof x==='string'?x.trim():'';
 const fold=x=>text(x).normalize('NFC').toLocaleLowerCase('ka');
 const catalogText=x=>fold(x).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[ა-ჰ]/g,c=>ge[c]||c).replace(/[’']/g,'').match(/[\p{L}\p{N}]+/gu)||[];
 function distance(a,b,limit){
  if(Math.abs(a.length-b.length)>limit)return limit+1;
  let previous=Array.from({length:b.length+1},(_,i)=>i),previous2=[];
  for(let i=1;i<=a.length;i++){
   const current=[i];
   for(let j=1;j<=b.length;j++){
    current[j]=Math.min(previous[j]+1,current[j-1]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));
    if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])current[j]=Math.min(current[j],previous2[j-2]+1);
   }
   previous2=previous;previous=current;
  }
  return previous[b.length];
 }
 const wordCache=new WeakMap();
 function wordsFor(p){
  let words=wordCache.get(p);
  if(!words){words=[...new Set([p.title,p.name,p.brand,p.sku,p.model].flatMap(catalogText))];wordCache.set(p,words);}
  return words;
 }
 function rank(p,query){
  const words=catalogText(query).slice(0,12);if(!words.length)return fold(query)?-1:0;
  let result=0;
  for(const q of words){
   let best=-1;
   for(const w of wordsFor(p)){
    if(q===w)best=Math.max(best,8);
    else if(q.length>=2&&w.startsWith(q))best=Math.max(best,6);
    else if(q.length>=3&&w.includes(q))best=Math.max(best,4);
    else if(!/\d/.test(q+w)&&q.length>=4&&q.length<=32&&w.length<=32){
     const n=q.length>=8?2:1,d=distance(q,w,n);if(d<=n)best=Math.max(best,3-d);
    }
   }
   if(best<0)return -1;
   result+=best;
  }
  return result;
 }
 const specs=p=>p?.specifications&&typeof p.specifications==='object'&&!Array.isArray(p.specifications)?Object.entries(p.specifications):[];
 const spec=(p,keys)=>specs(p).find(([key])=>keys.includes(fold(key)))?.[1];
 function readChart(raw){
  const value=text(raw);if(!value)return null;
  const rows=value.split(';').map(r=>r.split('|').map(v=>v.trim())).filter(r=>r.some(Boolean));
  if(rows.length<2||rows.length>21||rows[0].length<2||rows[0].length>7||
   rows.some(row=>row.length!==rows[0].length||row.some(v=>!v||v.length>42)))return null;
  const seen=new Set();
  for(const row of rows.slice(1)){
   const size=fold(row[0]);if(seen.has(size)||row.slice(1).some(v=>!/^\d{1,3}(?:[.,]\d{1,2})?(?:\s*[-–]\s*\d{1,3}(?:[.,]\d{1,2})?)?$/.test(v)))return null;
   seen.add(size);
  }
  return rows;
 }
 const leaf=p=>text(p.taxonomyNodeId||p.subcategoryId||p.categoryId);
 const brand=p=>p.brandId!==null&&p.brandId!==undefined?String(p.brandId):fold(p.brand);
 function chartFor(p,products){
  const own=readChart(spec(p,['size chart (cm)','ზომების ცხრილი (სმ)']));
  if(own)return{rows:own,shared:false};
  const claims=products.filter(row=>leaf(p)&&leaf(p)===leaf(row)&&brand(p)&&brand(p)===brand(row)&&p.sellerId===row.sellerId)
   .map(row=>readChart(spec(row,['brand/category size chart (cm)','ბრენდისა და კატეგორიის ზომები (სმ)'])))
   .filter(Boolean);
  return claims.length&&new Set(claims.map(x=>JSON.stringify(x))).size===1?{rows:claims[0],shared:true}:null;
 }
 const tokens=v=>Array.isArray(v)?v.filter(x=>typeof x==='string').map(fold).filter(Boolean):text(v).split(/[,;\n]/).map(fold).filter(Boolean);
 function relatedTo(p,products){
  const wantedId=fold(p.id);
  const ownModel=fold(p.model||spec(p,['model','model number','მოდელი','მოდელის ნომერი']));
  const qualified=fold(p.brand)&&ownModel?fold(p.brand)+'|'+ownModel:'';
  const qualifiedMatch=qualified&&products.filter(x=>fold(x.brand)+'|'+fold(x.model||spec(x,['model','model number','მოდელი','მოდელის ნომერი']))===qualified).length===1;
  return products.filter(x=>x.id!==p.id&&(tokens(spec(x,['compatible product ids','თავსებადი პროდუქტის id'])).includes(wantedId)||
   (qualifiedMatch&&tokens(spec(x,['compatible models','თავსებადი მოდელები'])).some(claim=>claim.split('|').map(fold).join('|')===qualified)))).slice(0,12);
 }
 const engine={rank,matches:(p,q)=>rank(p,q)>=0,readChart,chartFor,relatedTo};
 window.ShopEasyCatalogUpgrades=engine;
 const api=window.ShopEasyStudio,host=document.getElementById('app');
 if(!api||!host||!window.ShopEasyPublicStore)return;
 const s=api.safe,products=()=>api.state.items.filter(p=>p&&p.status==='active'&&p.demo!==true&&api.getCategories().some(c=>c[0]===p.category&&c[3]!==false));
 const picked=()=>products().filter(p=>Array.isArray(api.state.compare)&&api.state.compare.includes(p.id)).sort((a,b)=>api.state.compare.indexOf(a.id)-api.state.compare.indexOf(b.id)).slice(0,3);
 const url=p=>'#/detail?id='+encodeURIComponent(p.id);
 const openCompare='<a class="se-extra-link" href="#/comparison">შედარების ნახვა</a>';
 const trigger=(p,isCard=false)=>'<button type="button" class="se-extra-action'+(isCard?' se-extra-card-action':'')+'" data-se-compare="'+s(p.id)+'" aria-label="'+s('შედარება: '+(p.title||p.name||'პროდუქტი'))+'" aria-pressed="false">შედარება</button>';
 const factsValue=x=>typeof x==='string'||typeof x==='number'||typeof x==='boolean'?String(x):'';
 const chosenSpecs=p=>specs(p).filter(([k,v])=>factsValue(v)!==''&&!/^(?:size chart|brand\/category size chart|compatible product ids|compatible models|ზომების ცხრილი|ბრენდისა და კატეგორიის ზომები|თავსებადი პროდუქტის|თავსებადი მოდელები)/i.test(fold(k)));
 const no='არ არის მითითებული';
 function actualPrice(p){
  const offers=(Array.isArray(p.variants)&&p.variants.length?p.variants.map(v=>v?.price??p.price):[p.price]).filter(v=>v!==null&&v!==''&&Number.isFinite(Number(v))).map(Number);
  if(!offers.length||!/^[A-Z]{3}$/.test(p.currency||''))return no;
  const format=new Intl.NumberFormat('ka',{style:'currency',currency:p.currency}),min=Math.min(...offers),max=Math.max(...offers);
  return format.format(min)+(max>min?' – '+format.format(max):'');
 }
 const warranty=p=>factsValue(p.warranty??spec(p,['warranty','გარანტია','manufacturer warranty','მწარმოებლის გარანტია']))||no;
 function matrix(items){
  const keys=new Map();
  for(const p of items)for(const [k] of chosenSpecs(p))if(!keys.has(fold(k))&&!['warranty','გარანტია','manufacturer warranty','მწარმოებლის გარანტია'].includes(fold(k)))keys.set(fold(k),k);
  const row=(name,read)=>'<tr><th scope="row">'+s(name)+'</th>'+items.map(x=>'<td>'+s(read(x))+'</td>').join('')+'</tr>';
  return '<div class="se-extra-table" role="region" tabindex="0" aria-label="პროდუქტების შედარების ცხრილი"><table><caption class="se-extra-sr">პროდუქტების ფასების, გარანტიისა და მახასიათებლების შედარება</caption>'+
   '<thead><tr><th scope="col">მახასიათებელი</th>'+items.map(p=>'<th scope="col"><a href="'+s(url(p))+'">'+api.photo(p.image||'shopping-bags.png')+'<span>'+s(p.title||p.name)+'</span></a>'+trigger(p)+'</th>').join('')+'</tr></thead>'+
   '<tbody>'+row('ფასი',actualPrice)+row('ბრენდი',p=>factsValue(p.brand)||no)+row('გარანტია',warranty)+
   [...keys].slice(0,30).map(([key,title])=>row(title,p=>factsValue(chosenSpecs(p).find(([k])=>fold(k)===key)?.[1])||no)).join('')+'</tbody></table></div>';
 }
 api.views.comparison=()=>{
  const list=picked();
  return '<main class="screen ref-screen has-nav se-extra-page">'+api.referenceCompactHeading('პროდუქტების შედარება','categories')+
   '<p>აირჩიე 2 ან 3 კატალოგის ნივთი. უცნობი მონაცემები არ გამოითვლება.</p>'+
   '<p role="status" data-se-compare-count>'+list.length+' / 3</p>'+
   (list.length?matrix(list):'<p>ჯერ არ აგირჩევია პროდუქტი.</p>')+
   (list.length<3?'<form id="se-extra-compare-form"><label>პროდუქტის დამატება<select name="product" required><option value="">აირჩიე პროდუქტი</option>'+
    products().filter(p=>!list.includes(p)).map(p=>'<option value="'+s(p.id)+'">'+s(p.title||p.name)+'</option>').join('')+'</select></label><button type="submit" class="se-extra-action">დამატება</button></form>':'')+
   '<a class="se-extra-link" href="#/categories">კატალოგში დაბრუნება</a></main>';
 };
 function currentId(){return new URLSearchParams(location.hash.split('?')[1]||'').get('id');}
 function chartMarkup(chart){
  const [head,...rows]=chart.rows;
  return '<details class="se-extra-section"><summary>ზომების ცხრილი (სმ)</summary><p>'+(chart.shared?'ამ ბრენდისა და ქვეკატეგორიისთვის მითითებული მონაცემები.':'ამ ნივთისთვის მითითებული მონაცემები.')+'</p>'+
   '<div class="se-extra-table" role="region" aria-label="ზომების ცხრილი" tabindex="0"><table><thead><tr>'+head.map(h=>'<th scope="col">'+s(h)+'</th>').join('')+
   '</tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+s(r[0])+'</th>'+r.slice(1).map(v=>'<td>'+s(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>';
 }
 function refresh(){
  const main=host.querySelector('main');if(!main)return;
  const all=products(),list=picked();
  for(const card of main.querySelectorAll('.ref-product[data-act^="product:"]')){
   if(card.querySelector('[data-se-compare]'))continue;
   const p=all.find(p=>p.id===card.dataset.act.slice(8));
   if(p)(card.querySelector('.ref-product-meta')||card).insertAdjacentHTML('beforeend',trigger(p,true));
  }
  if(api.state.page==='detail'&&!main.querySelector('[data-se-detail-extras]')){
   const p=all.find(x=>x.id===currentId()),anchor=main.querySelector('.shop-detail-summary');
   if(p&&anchor){
    const c=chartFor(p,all),links=relatedTo(p,all);
    anchor.insertAdjacentHTML('beforeend','<section data-se-detail-extras class="se-extra-detail">'+trigger(p)+openCompare+
     (c?chartMarkup(c):'')+(links.length?'<section class="se-extra-section"><h2>მითითებული თავსებადი აქსესუარები</h2><ul>'+
      links.map(x=>'<li><a href="'+s(url(x))+'">'+s(x.title||x.name)+'</a></li>').join('')+'</ul></section>':'')+'</section>');
   }
  }
  if((api.state.page==='profile'||main.querySelector('.ref-product[data-act^="product:"]'))&&!main.querySelector('[data-se-compare-entry]')&&!main.querySelector('[data-se-detail-extras]')){
   const anchor=main.querySelector('.ref-profile-links,.ref-product-grid');
   if(anchor)anchor.insertAdjacentHTML('beforebegin','<div class="se-extra-compare-entry" data-se-compare-entry>'+openCompare+'<span data-se-compare-count></span></div>');
  }
  const editing=main.querySelector('#seSellerCatalogForm textarea[name="specText"], #localAdminForm textarea[name="specText"]');
  if(editing&&!main.querySelector('[data-se-author-help]')){
   editing.closest('label')?.insertAdjacentHTML('afterend','<details class="se-extra-author" data-se-author-help><summary>ზომები და ზუსტი თავსებადობა</summary>'+
    '<p>მახასიათებლების ველში ჩაწერე მხოლოდ გადამოწმებული მონაცემები. ერთი ჩანაწერი ერთ ხაზზე.</p>'+
    '<code>Size chart (cm): ზომა | მკერდი | წელი; S | 84 | 66; M | 90 | 72</code>'+
    '<p>თუ ცხრილი მთელ ამ ბრენდსა და ქვეკატეგორიას ნამდვილად ეკუთვნის, გამოიყენე გასაღები <code>Brand/category size chart (cm)</code>.</p>'+
    '<code>Compatible product IDs: ზუსტი-პროდუქტის-ID</code><br><code>Compatible models: ბრენდი | ზუსტი მოდელი</code>'+
    '<p>რამდენიმე პროდუქტი ან მოდელი დააცალკევე მძიმით. მოდელის მითითებას სჭირდება პროდუქტის რეალური მახასიათებელი <code>Model</code>.</p></details>');
  }
  for(const b of main.querySelectorAll('[data-se-compare]')){
   const on=list.some(x=>x.id===b.dataset.seCompare),caption=on?'ამოღება შედარებიდან':'შედარება';
   if(b.getAttribute('aria-pressed')!==String(on))b.setAttribute('aria-pressed',String(on));
   if(b.textContent!==caption)b.textContent=caption;
  }
  for(const el of main.querySelectorAll('[data-se-compare-count]'))if(el.textContent!==list.length+' / 3')el.textContent=list.length+' / 3';
 }
 function toggle(id,source){
  if(!products().some(p=>p.id===id))return;
  const list=picked().map(p=>p.id);
  if(list.includes(id))api.state.compare=list.filter(x=>x!==id);
  else if(list.length<3)api.state.compare=[...list,id];
  else{api.toast('შედარებისთვის მაქსიმუმ 3 ნივთი აირჩიე. ჯერ ერთი ამოიღე.');return;}
  api.save();
  if(api.state.page==='comparison'){
   api.render();
   requestAnimationFrame(()=>host.querySelector('#se-extra-compare-form select,.se-extra-page h1')?.focus({preventScroll:true}));
  }else if(source?.isConnected){refresh();api.toast(api.state.compare.includes(id)?'დაემატა შედარებას':'ამოღებულია შედარებიდან');}
 }
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-se-compare]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();toggle(b.dataset.seCompare,b);},true);
 document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('[data-se-compare]'))e.stopPropagation();},true);
 document.addEventListener('submit',e=>{if(e.target.id!=='se-extra-compare-form')return;e.preventDefault();e.stopImmediatePropagation();toggle(new FormData(e.target).get('product'));},true);
 new MutationObserver(refresh).observe(host,{childList:true,subtree:true});
 refresh();
})();
