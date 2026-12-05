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
const colloquial={...ge,ფ:'f',ქ:'q',ხ:'x',ც:'c',ძ:'dz',წ:'w',ჭ:'ch',ღ:'gh',ყ:'y'};
const shortGeo={...colloquial,შ:'s',ჩ:'c',ჭ:'c',ღ:'g',ძ:'z'};
const qGeo={...colloquial,ხ:'q'};
const token=x=>fold(x).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[’']/g,'').match(/[\p{L}\p{N}]+/gu)||[];
const transliterate=(t,map)=>t.replace(/[ა-ჰ]/g,c=>map[c]||c);
// Product-family spellings are not generic category synonyms (აიფონი must not match Android).
const familyAliases=Object.freeze({
 'აიფონი':'iphone','აიფონ':'iphone','aifoni':'iphone','aifon':'iphone','ayfoni':'iphone',
 'აიპადი':'ipad','აიპად':'ipad','aipadi':'ipad','aipad':'ipad',
 'მაკბუქი':'macbook','მაკბუქ':'macbook','makbuqi':'macbook','makbuki':'macbook'
});
const aliases=t=>[...new Set([t,...(Object.hasOwn(familyAliases,t)?[familyAliases[t]]:[]),transliterate(t,ge),transliterate(t,colloquial),transliterate(t,shortGeo),transliterate(t,qGeo)])];
const lexical=Object.freeze({
 shoes:['ფეხსაცმელი','ფეხსაცმელები','shoe','shoes','sneaker','sneakers','trainer','trainers','boots','sandal','sandals'],
 smartphone:['სმარტფონი','სმარტფონები','smartphone','smartphones','ტელეფონი','ტელეფონები','iphone'],
 tablet:['ტაბლეტი','ტაბლეტები','tablet','tablets','ipad'],
 laptop:['ლეპტოპი','ლეპტოპები','laptop','laptops','ნოუთბუქი','notebook','notebooks'],
 headphones:['ყურსასმენი','ყურსასმენები','headphone','headphones','earbuds'],
 speaker:['დინამიკი','დინამიკები','speaker','speakers'],
 camera:['კამერა','კამერები','camera','cameras'],
 monitor:['მონიტორი','მონიტორები','monitor','monitors'],
 dress:['კაბა','კაბები','dress','dresses'],
 bag:['ჩანთა','ჩანთები','bag','bags','handbag','handbags'],
 perfume:['სუნამო','სუნამოები','perfume','perfumes'],
 watch:['საათი','საათები','watch','watches'],
 sofa:['დივანი','დივანები','sofa','sofas','couch'],
 printer:['პრინტერი','პრინტერები','printer','printers'],
 console:['კონსოლი','კონსოლები','console','consoles'],
 washing_machine:['სარეცხი მანქანა','სარეცხი მანქანები','washing machine','washing machines']
});
const indexTopic=new Map(Object.entries(lexical).flatMap(([key,labels])=>labels.flatMap(label=>{
 const columns=token(label).map(aliases);
 return columns.reduce((phrases,parts)=>phrases.flatMap(prefix=>parts.map(part=>prefix?prefix+' '+part:part)),['']).map(x=>[x,key]);
})));
function searchTopic(query){
 const all=token(query);
 return all.length&&all.length<=3&&!/[\d@+_:;=\/\\]/u.test(query)?indexTopic.get(all.join(' '))||null:null;
}
function fallbackScore(q,w){
 if(q===w) return 7;
 if(/\d/.test(q+w))return -1; // Existing SKU matching runs separately.
 const qa=aliases(q),wa=aliases(w);
 for(const a of qa)for(const b of wa){
  if(a===b)return 5;
 }
 if(q.length<4||q.length>32||w.length>32)return -1;
 for(const a of qa)for(const b of wa){
  if(a.length>=4&&b.startsWith(a))return 3;
  const n=a.length>=8?2:1;
  if(a.length<=32&&b.length<=32&&distance(a,b,n)<=n)return 0;
 }
 return -1;
}
function expandedRank(query,catalog){
 const inputs=token(query).slice(0,12);
 if(!inputs.length)return -1;
 const exactTopic=searchTopic(query);
 if(exactTopic){
  const values=lexical[exactTopic];
  if(catalog.slice(0,2).some(text=>{const w=token(text);return values.some(name=>{
   const term=token(name);
   return w.some((_,i)=>term.every((t,j)=>w[i+j]&&aliases(t).some(a=>aliases(w[i+j]).includes(a))));
  });}))return 1;
 }
 const words=[...new Set(catalog.flatMap(token))];
 let score=0;
 for(const q of inputs){
  let best=-1;
  for(const w of words)best=Math.max(best,fallbackScore(q,w));
  if(best<0)return -1;
  score+=best;
 }
 // Fallback scores stay below the weakest legacy match, so legacy order is unchanged.
 return Math.min(0.9,score/(inputs.length*8));
}
 const wordCache=new WeakMap();
 function wordsFor(p){
  let words=wordCache.get(p);
  if(!words){words=[...new Set([p.title,p.name,p.brand,p.sku,p.model].flatMap(catalogText))];wordCache.set(p,words);}
  return words;
 }
 function baselineRank(p,query){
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
 const code=x=>fold(typeof x==='number'?String(x):x).normalize('NFKC').replace(/[‐‑‒–—−]/g,'-');
 function exactIdentifier(p,query){
  const q=code(query);if(!q)return false;
  return [p.sku,p.model,p.modelNumber,p.id,...(Array.isArray(p.variants)?p.variants.map(v=>v?.sku):[]),
   ...specs(p).filter(([k])=>['model','model number','model no','model no.','მოდელი','მოდელის ნომერი','მოდელის კოდი'].includes(fold(k))).map(([,v])=>v)]
   .some(v=>code(v)===q);
 }
 function rank(p,query){
  if(exactIdentifier(p,query))return 1000;

  const old=baselineRank(p,query);
  return old>=0?old:expandedRank(query,[p.title,p.name,p.brand,p.sku,p.model]);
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
 const conditionLabels={new:'ახალი',openbox:'გახსნილი შეფუთვა',refurbished:'განახლებული',used:'მეორადი',parts:'ნაწილებისთვის'};
 const conditionKeys={new:'new',ახალი:'new',sealed:'new',openbox:'openbox',გახსნილიშეფუთვა:'openbox',refurbished:'refurbished',განახლებული:'refurbished',used:'used',მეორადი:'used',preowned:'used',parts:'parts',forparts:'parts',ნაწილებისთვის:'parts'};
 const condition=x=>conditionLabels[Object.hasOwn(conditionKeys,code(x).replace(/[\s_-]+/g,''))?conditionKeys[code(x).replace(/[\s_-]+/g,'')]:null]||'';
 const conditionFor=p=>condition(p.condition??spec(p,['condition','მდგომარეობა']));
 const boxKeys=['box contents','in the box','package contents','კომპლექტაცია','რა მოყვება','ყუთის შიგთავსი'];
 const boxContents=p=>[...new Set(text(spec(p,boxKeys)).split(/[;；\r\n]+/).map(x=>text(x.replace(/^\s*[-•–]\s*/u,''))).filter(Boolean))].slice(0,20);
 const engine={rank,exactIdentifier,condition,conditionFor,boxContents,searchTopic,matches:(p,q)=>rank(p,q)>=0,readChart,chartFor,relatedTo};
 window.ShopEasyCatalogUpgrades=engine;
 const api=window.ShopEasyStudio,host=document.getElementById('app');
 if(!api||!host||!window.ShopEasyPublicStore)return;
 const s=api.safe,products=()=>api.enabledCatalogProducts();
 const picked=()=>products().filter(p=>Array.isArray(api.state.compare)&&api.state.compare.includes(p.id)).sort((a,b)=>api.state.compare.indexOf(a.id)-api.state.compare.indexOf(b.id)).slice(0,3);
 const url=p=>'#/detail?id='+encodeURIComponent(p.id);
 let diffOnly=false;
 const openCompare='<a class="se-extra-link" href="#/comparison">შედარების ნახვა</a>';
 const trigger=p=>'<button type="button" class="se-extra-action" data-se-compare="'+s(p.id)+'" aria-label="'+s('შედარება: '+(p.title||p.name||'პროდუქტი'))+'" aria-pressed="false">შედარება</button>';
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
  for(const p of items)for(const [k] of chosenSpecs(p))if(!keys.has(fold(k))&&!['warranty','გარანტია','manufacturer warranty','მწარმოებლის გარანტია','condition','მდგომარეობა'].includes(fold(k)))keys.set(fold(k),k);
  const row=(name,read)=>{const vals=items.map(read);return diffOnly&&items.length>1&&new Set(vals.map(fold)).size===1?'':'<tr><th scope="row">'+s(name)+'</th>'+vals.map(v=>'<td>'+s(v)+'</td>').join('')+'</tr>';};
  const rows=row('ფასი',actualPrice)+row('ბრენდი',p=>factsValue(p.brand)||no)+row('გარანტია',warranty)+row('მდგომარეობა',p=>conditionFor(p)||no)+
   [...keys].slice(0,30).map(([key,title])=>row(title,p=>factsValue(chosenSpecs(p).find(([k])=>fold(k)===key)?.[1])||no)).join('');

  return '<div class="se-extra-table se-compare-table" role="region" tabindex="0" aria-label="პროდუქტების შედარების ცხრილი"><table><caption class="se-extra-sr">პროდუქტების ფასების, გარანტიისა და მახასიათებლების შედარება</caption>'+
   '<thead><tr><th scope="col">მახასიათებელი</th>'+items.map(p=>'<th scope="col"><a href="'+s(url(p))+'"><div class="se-compare-thumb">'+api.photo(p.image||'shopping-bags.png')+'</div><span>'+s(p.title||p.name)+'</span></a>'+trigger(p)+'</th>').join('')+'</tr></thead>'+
   '<tbody>'+(rows||'<tr><td class="se-compare-no-diff" colspan="'+(items.length+1)+'">მითითებულ მონაცემებს შორის განსხვავება არ ჩანს.</td></tr>')+'</tbody></table></div>';
 }
 api.views.comparison=()=>{
  const list=picked(),available=products().filter(p=>!list.includes(p));
  const add=available.length&&list.length<3?'<form id="se-extra-compare-form"><label>პროდუქტის დამატება<select name="product" required><option value="">აირჩიე პროდუქტი</option>'+
    available.map(p=>'<option value="'+s(p.id)+'">'+s(p.title||p.name)+'</option>').join('')+'</select></label><button type="submit" class="se-extra-action"><span aria-hidden="true">+</span> დამატება</button></form>':'';
  return '<main class="screen ref-screen has-nav se-extra-page se-compare-studio">'+api.referenceCompactHeading('პროდუქტების შედარება','categories')+
   '<div class="se-compare-content"><section class="se-compare-hero" aria-label="შედარების სია"><div><p class="se-compare-kicker">არჩევანის გასამარტივებლად</p><h2>შეადარე გვერდიგვერდ</h2><p>ნახე ფასი და მახასიათებლები ერთ ცხრილში.</p></div>'+
   '<div class="se-compare-meter"><div class="se-compare-dots" aria-hidden="true">'+[0,1,2].map(n=>'<i'+(n<list.length?' class="is-filled"':'')+'></i>').join('')+'</div><strong role="status" data-se-compare-count>'+list.length+' / 3</strong><small>არჩეულია</small></div></section>'+
   (add?'<section class="se-compare-picker" aria-label="პროდუქტის არჩევა">'+add+'</section>':'')+
   (list.length?'<section class="se-compare-results" aria-labelledby="se-compare-results-heading"><header><div><h2 id="se-compare-results-heading">შედარების ცხრილი</h2><p>'+ (list.length===1?'დაამატე კიდევ ერთი პროდუქტი შესადარებლად.':'ვიწრო ეკრანზე ცხრილი გვერდზე გადაფურცლე.')+'</p></div>'+
    (list.length>1?'<label class="se-extra-diff"><input type="checkbox" data-se-compare-diff'+(diffOnly?' checked':'')+'> მხოლოდ განსხვავებები</label>':'')+'</header>'+matrix(list)+'</section>':
    '<section class="se-compare-empty"><span aria-hidden="true">⇄</span><h2>სია ჯერ ცარიელია</h2><p>'+ (available.length?'დასაწყებად ზემოთ აირჩიე პროდუქტი. შედარება შეგიძლია მაქსიმუმ სამ ნივთზე.':'შესადარებელი პროდუქტები ჯერ არ არის.')+'</p></section>')+
   '<a class="se-extra-link se-compare-back" href="#/categories"><span aria-hidden="true">←</span> კატალოგში დაბრუნება</a></div></main>';
 };
 function currentId(){return new URLSearchParams(location.hash.split('?')[1]||'').get('id');}
 function chartMarkup(chart){
  const [head,...rows]=chart.rows;
  return '<details class="se-extra-section"><summary>ზომების ცხრილი (სმ)</summary><p>'+(chart.shared?'ამ ბრენდისა და ქვეკატეგორიისთვის მითითებული მონაცემები.':'ამ ნივთისთვის მითითებული მონაცემები.')+'</p>'+
   '<div class="se-extra-table" role="region" aria-label="ზომების ცხრილი" tabindex="0"><table><thead><tr>'+head.map(h=>'<th scope="col">'+s(h)+'</th>').join('')+
   '</tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+s(r[0])+'</th>'+r.slice(1).map(v=>'<td>'+s(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>';
 }
 window.addEventListener('eshop-account-changed',()=>refresh());
 function refresh(){
  const main=host.querySelector('main');if(!main)return;
  const all=products(),list=picked();
  if(api.state.page==='detail'&&!main.querySelector('[data-se-detail-extras]')){
   const p=all.find(x=>x.id===currentId()),anchor=main.querySelector('[data-se-detail-tools]')||main.querySelector('.shop-detail-summary');
   if(p&&anchor){
    const c=chartFor(p,all),links=relatedTo(p,all);
    const showCompare=location.hostname!=='eshop-five-puce.vercel.app';
    if(showCompare||c||links.length)anchor.insertAdjacentHTML('beforeend','<section data-se-detail-extras class="se-extra-detail">'+
     (showCompare?'<nav class="se-detail-compare-row" aria-label="პროდუქტების შედარება">'+trigger(p)+openCompare+'</nav>':'')+
     (c?chartMarkup(c):'')+
     (links.length?'<section class="se-extra-section"><h2>თავსებადი აქსესუარები</h2><ul>'+
      links.map(x=>'<li><a href="'+s(url(x))+'">'+s(x.title||x.name)+'</a></li>').join('')+'</ul></section>':'')+'</section>');
   }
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
 document.addEventListener('change',e=>{if(!e.target.matches?.('[data-se-compare-diff]'))return;diffOnly=e.target.checked;api.render();host.querySelector('[data-se-compare-diff]')?.focus({preventScroll:true});});
 document.addEventListener('submit',e=>{if(e.target.id!=='se-extra-compare-form')return;e.preventDefault();e.stopImmediatePropagation();toggle(new FormData(e.target).get('product'));},true);
 new MutationObserver(refresh).observe(host,{childList:true,subtree:true});
 refresh();
})();
