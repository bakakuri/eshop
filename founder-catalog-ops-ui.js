(()=>{'use strict';
 const api=window.ShopEasyStudio,host=document.getElementById('app');
 if(!api||!host||window.ShopEasyPublicStore!==true)return;
 const root='[data-founder-catalog-ops]',states=new WeakMap(),s=api.safe,
  titles={media:'მედიის მართვა',duplicates:'მსგავსი განცხადებები',batch:'მასობრივი რედაქტირება',health:'კატალოგის შემოწმება',readiness:'გასაყიდად მზადყოფნა'},
  types={product:'პროდუქტი',category:'კატეგორია',brand:'ბრენდი',banner:'ბანერი',offer:'შეთავაზება',draft:'გამყიდველის მონახაზი',chat:'შეკვეთის ჩატი',order:'შეკვეთა',name:'სახელი',code:'SKU',model:'მოდელის კოდი',evidence:'მარაგის გადამოწმება',image:'ფოტო',empty:'ცარიელი კატეგორია'};
 const messages={catalog_ops_stale:'მონაცემები შეიცვალა. არაფერი შენახულა. თავიდან გადახედე.',catalog_ops_row_missing:'ერთი ან მეტი ID ვერ მოიძებნა.',catalog_ops_batch_too_large:'ცვლილება ზედმეტად ბევრ პროდუქტს ეხება. დაყავი მცირე ჯგუფებად.',catalog_ops_duplicate_rows:'თითო ID მხოლოდ ერთხელ ჩაწერე.',catalog_ops_no_changes:'ახალი მნიშვნელობები არსებულს ემთხვევა.',catalog_ops_variant_price:'ვარიანტებიანი პროდუქტის ფასი მის რედაქტორში შეცვალე.',catalog_ops_report_limit:'ანგარიშის მოცულობა აღემატება დამუშავების ლიმიტს.',catalog_ops_invalid_batch:'შეამოწმე ID და ახალი მნიშვნელობა. მაქსიმუმ 20 სტრიქონი; ფასი დადებითი უნდა იყოს და მაქსიმუმ ორი ათწილადი ჰქონდეს.'};
 const actor=()=>api.state.localUserId;
 const founder=()=>!!actor()&&api.state.publicFounder===true&&api.state.localRole==='admin';
 const active=(node,st)=>node.isConnected&&states.get(node)===st&&founder()&&st.actor===actor();
 const number=v=>Number(v||0).toLocaleString('ka-GE');
 const size=v=>v<1048576?(v/1024).toLocaleString('ka-GE',{maximumFractionDigits:1})+' KiB':(v/1048576).toLocaleString('ka-GE',{maximumFractionDigits:1})+' MiB';
 const button=(key,value,label,selected=false)=>'<button type="button" class="btn '+(selected?'btn-purple':'btn-white')+'" data-catalog-'+key+'="'+s(value)+'"'+(['view','filter'].includes(key)?' aria-pressed="'+selected+'"':'')+'>'+s(label)+'</button>';
 function nav(st){return '<nav class="se-ops-buttons" aria-label="კატალოგის ხელსაწყოები">'+Object.entries({...titles,...safety}).map(([v,n])=>button('view',v,n,v===st.view)).join('')+'</nav>';}
 const note=(v)=>'<p class="se-ops-note" role="status">'+s(v||'')+'</p>';
 function showReport(node,st){
  const f={media:{all:'ყველა ფოტო',unused:'მიბმის გარეშე'},duplicates:{all:'ყველა სიგნალი',name:'სახელი',code:'SKU',model:'მოდელის კოდი',image:'ფოტო'},health:{all:'ყველა შემოწმება',image:'ფოტოები',empty:'ცარიელი კატეგორიები',brand:'ბრენდები',evidence:'გადასამოწმებელი მარაგი'},readiness:{all:'ყველა პროდუქტი',issues:'აკლია მონაცემები',clean:'ტექნიკურად შევსებული'}}[st.view];
  const result=st.result, rows=result?.rows||[];
  const filters='<div class="se-ops-buttons" role="group" aria-label="ანგარიშის ფილტრი">'+Object.entries(f).map(([k,v])=>button('filter',k,v,k===st.filter)).join('')+'</div>';
  const list=rows.map(r=>{
   if(st.view==='media')return '<article class="se-ops-row"><strong>'+s(r.filename)+'</strong><p>'+s(size(r.bytes))+' · '+(r.scope==='seller'?'გამყიდველი':'ადმინისტრაცია')+(r.archived?' · არქივი':'')+' · '+number(r.count)+' მიბმა</p><code>'+s(r.hash)+'</code>'+
      (r.count?'<details><summary>სად გამოიყენება</summary><ul>'+r.references.map(x=>'<li>'+s(types[x.kind]||x.kind)+': '+s(x.title||number(x.count))+(x.id?' <code>'+s(x.id)+'</code>':'')+'</li>').join('')+'</ul></details>':'')+'</article>';
   if(st.view==='duplicates')return '<article class="se-ops-row"><strong>'+s(types[r.type])+': '+s(r.value)+'</strong><p>'+number(r.total)+' შესაძლო დამთხვევა</p><ul>'+r.items.map(x=>'<li>'+s(x.title)+' <code>'+s(x.sku||x.id)+'</code> <small>'+s(x.id)+'</small></li>').join('')+'</ul>'+(r.total>r.items.length?'<p>ნაჩვენებია ამ ჯგუფის პირველი '+number(r.items.length)+' ჩანაწერი.</p>':'')+'</article>';
   if(st.view==='readiness'){
    const gaps={description:'აღწერა აკლია ან ძალიან მოკლეა',sku:'SKU აკლია',price:'დადებითი ფასი არ აქვს',
     currency:'ფასი ლარში არ არის',stock:'ხელმისაწვდომი მარაგი არ ჩანს',store:'დამტკიცებული მაღაზია არ აქვს',
     category:'კატეგორია საჯაროდ არ ჩანს',photo:'შესაფერისი მთავარი ფოტო არ ჩანს',warranty:'მაღაზიას გარანტიის პირობები არ მიუთითებია',stock_evidence:'მარაგის მოქმედი დასტური აკლია ან მარაგი მის შემდეგ შეიცვალა'};
    const labels=(Array.isArray(r.issues)?r.issues:[]).filter(k=>Object.hasOwn(gaps,k));
    return '<article class="se-ops-row"><strong>'+s(r.title||r.id)+'</strong><p>'+s([r.store,r.category].filter(Boolean).join(' · '))+'</p>'+
      '<p><code>'+s(r.sku||r.id)+'</code> · '+s(r.price)+' '+s(r.currency)+' · '+(Number.isInteger(r.stock)?number(r.stock)+' ცალი ბაზაში':'მარაგი უცნობია')+'</p>'+
      (labels.length?'<ul>'+labels.map(k=>'<li>'+s(gaps[k])+'</li>').join('')+'</ul>':'<p>ჩამოთვლილ შემოწმებებში ხარვეზი არ ჩანს. ეს ავტომატურად არ ნიშნავს რეალური გაყიდვის ნებართვას.</p>')+
      (r.verifiedAt?'<p>მარაგის ბოლო დასტური: '+s(new Date(r.verifiedAt).toLocaleString('ka-GE'))+'</p>':'')+
      '<p><a href="#/detail?id='+encodeURIComponent(r.id)+'">პროდუქტის ნახვა</a></p>'+
      '<details class="se-ops-stock"><summary>ფიზიკური მარაგის დადასტურება</summary><p>შეადარე რაოდენობა საწყობის ჩანაწერს ან მომწოდებლის დასტურს. ეს მოქმედება რაოდენობას არ ცვლის.</p>'+
      '<button class="btn btn-white" type="button" data-stock-check="'+s(r.id)+'">მიმდინარე მარაგის ნახვა</button><div data-stock-evidence role="status"></div></details></article>';
   }
   if(r.type==='evidence'){
    const reason={missing:'ფიზიკური მარაგის დასტური არ არის',aged:'მარაგის დასტური მოძველდა',changed:'მარაგი ან ვარიანტი შეიცვალა და ხელახლა შესამოწმებელია'};
    return '<article class="se-ops-row"><strong>'+s(r.title||r.id)+'</strong><p>'+s(reason[r.reason]||'მარაგი გადაამოწმე')+'</p>'+
      '<code>'+s(r.id)+'</code>'+(r.verifiedAt?'<p>ბოლო გადამოწმება: '+s(new Date(r.verifiedAt).toLocaleString('ka-GE'))+'</p>':'')+
      '<details class="se-ops-stock"><summary>ფიზიკური მარაგის გადამოწმება</summary><p>ახალი დასტური შეიტანე მარაგის გადათვლის შემდეგ. რაოდენობა არ იცვლება.</p>'+
      '<button class="btn btn-white" type="button" data-stock-check="'+s(r.id)+'">მიმდინარე მარაგის ნახვა</button><div data-stock-evidence role="status"></div></details></article>';
   }
   return '<article class="se-ops-row"><strong>'+s(r.title||r.id)+'</strong><p>'+s(r.type==='brand'?'ბრენდი კატეგორიას არ ემთხვევა':r.type==='empty'?'აქტიური პროდუქტი არ არის':'ფოტო აკლია ან არ იტვირთება')+' · '+s(types[r.kind]||r.kind)+'</p><code>'+s(r.id)+'</code>'+(r.value?'<p>'+s(r.value)+'</p>':'')+'</article>';
  }).join('');
  const summary=st.view==='media'&&result?(typeof result.externalWrites==='boolean'?'<p><strong>ახალი ფოტოების საცავი:</strong> '+(result.externalWrites?'დაცული ცალკე საცავი აქტიურია.':'ამ ეტაპზე მონაცემთა ბაზაა აქტიური.')+'</p>':'')+'<p>'+number(result.stats.count)+' ფოტო · '+s(size(result.stats.totalBytes))+' PNG</p><p>ადმინისტრაცია: '+s(size(result.stats.staffBytes))+' · გამყიდველები: '+s(size(result.stats.sellerBytes))+' · მონაცემთა ბაზის ზომა: '+s(size(result.stats.dbBytes))+'</p><p>მიბმის გარეშე: '+number(result.stats.unusedCount)+' · '+s(size(result.stats.unusedBytes))+'</p>':
   st.view==='health'&&result?'<p>ფოტოები: '+number(result.stats.images)+' · ცარიელი კატეგორიები: '+number(result.stats.empty)+' · ბრენდები: '+number(result.stats.brands)+'</p>'+
   (result.evidenceAvailable===true?'<p>გადასამოწმებელი მარაგი: '+number(result.stats.evidence)+' · დასტურის ასაკის ზღვარი: '+number(result.evidenceMaxAgeDays)+' დღე. ეს მხოლოდ შემოწმებაა.</p>':
    result.evidenceAvailable===false?'<p>დადასტურების ისტორია ამჟამად ვერ მოწმდება.</p>':''):st.view==='readiness'&&result?'<p>'+number(result.stats.listed)+' არასატესტო პროდუქტი · '+number(result.stats.issues)+' შესავსები · '+number(result.stats.demoExcluded)+' სატესტო გამორიცხულია</p>':'';
  const description={media:'ნაჩვენებია გაზომილი ზომა და კატალოგში, მონახაზებსა თუ შეკვეთებში აღმოჩენილი მიბმები. არაფერი იშლება.',duplicates:'ჯგუფები სანახავია: ერთი და იგივე ნორმალიზებული სახელი, SKU, მოდელის კოდი ან გამოსახულება არ ნიშნავს, რომ განცხადება ნამდვილად დუბლიკატია.',health:'მოწმდება კატალოგის PNG მისამართები, ჩართული კატეგორიების შიგთავსი და აქტიური პროდუქტების ბრენდები. გარე საიტებიდან მონაცემებს არ ვტვირთავთ.',readiness:'ეს დაფა ამოწმებს ტექნიკურ მონაცემებს. მომწოდებლის ფასი, ფიზიკური მარაგი, ფოტოზე უფლებები და გარანტია ცალკე დაადასტურე. დაფა არაფერს აქვეყნებს და არ ცვლის.'}[st.view];
  node.innerHTML=nav(st)+'<h2>'+s(titles[st.view])+'</h2><p>'+s(description)+'</p>'+filters+summary+note(st.status)+(list||(!st.busy&&result?'<p>ჩანაწერი არ არის.</p>':''))+
   '<div class="se-ops-buttons">'+(st.offset?button('offset',Math.max(0,st.offset-35),'წინა გვერდი'):'')+(Number.isInteger(result?.next)?button('offset',result.next,'შემდეგი გვერდი'):'')+button('reload',1,'განახლება')+'</div>';
 }
 function showBatch(node,st){
  const preview=st.preview;
  const paths=v=>Array.isArray(v)?v.join(' → '):'';
  const priceValue=(v,c)=>Number.isFinite(v)&&typeof c==='string'?api.pound(v,c):String(v??'');
  const price=st.entity==='price';
  const display=(v,x)=>s(price?priceValue(v,x.currency):v);
  const changed=preview?'<section class="se-ops-preview" aria-label="ცვლილებების გადახედვა"><h3>რა შეიცვლება</h3><ul>'+preview.changes.map(x=>'<li>'+(x.title?'<strong>'+s(x.title)+'</strong> ':'')+'<code>'+s(x.id)+'</code><p>'+display(x.before,x)+' → <b>'+display(x.after,x)+'</b></p>'+
   (price&&x.beforeOldPrice!==x.afterOldPrice?'<small>შედარების ფასი: '+display(x.beforeOldPrice,x)+' → '+display(x.afterOldPrice,x)+'</small>':'')+
   (x.beforeName&&x.beforeName!==x.before?'<small>'+s(x.beforeName)+' → '+s(x.afterName)+'</small>':'')+'</li>').join('')+'</ul>'+
   (preview.impacts.length?'<details><summary>შეიცვლება ასევე '+number(preview.impacts.length)+' პროდუქტის კატეგორიის წარწერა</summary><ul>'+preview.impacts.map(x=>'<li>'+s(x.title)+' <code>'+s(x.id)+'</code><p>'+s(paths(x.beforePath)||x.beforeLabel)+' → '+s(paths(x.afterPath)||x.afterLabel)+'</p></li>').join('')+'</ul></details>':'')+
   button('apply',1,'დაადასტურე შენახვა')+button('cancel',1,'გაუქმება')+'</section>':'';
  const candidates=st.candidates||[];
  const finder='<form class="se-ops-search" data-catalog-search><label>მოძებნე ID ან დასახელება<input type="search" name="term" maxlength="80" value="'+s(st.term||'')+'"></label><button class="btn btn-white" type="submit">მოძებნე ჩანაწერი</button></form>'+
   (st.candidates?(candidates.length?'<ul class="se-ops-candidates">'+candidates.map(x=>'<li><span>'+s(x.title)+(price?' · '+s(priceValue(x.price,x.currency)):'')+' <code>'+s(x.id)+'</code></span>'+button('add',x.id,'სიაში ჩასმა')+'</li>').join('')+'</ul>':'<p>ჩანაწერი ვერ მოიძებნა.</p>'):'');
  const choices={product:'პროდუქტის დასახელება',category:'კატეგორიის დასახელება',price:'პროდუქტის ფასი',banner:'ბანერის სათაური'};
  node.innerHTML=nav(st)+'<h2>'+titles.batch+'</h2><p>ერთ ჯერზე მაქსიმუმ 20 ჩანაწერი. ჯერ ნახე ცვლილებები, მერე დაადასტურე შენახვა. ბანერის განრიგი და მარაგი უცვლელია. ვარიანტებიანი პროდუქტის ფასი ცალკე რედაქტირდება.</p>'+note(st.status)+
   (preview?changed:'<form data-catalog-batch><label>ჩანაწერის ტიპი <select name="entity">'+Object.entries(choices).map(([v,n])=>'<option value="'+s(v)+'"'+(st.entity===v?' selected':'')+'>'+s(n)+'</option>').join('')+
   '</select></label><label>თითო ხაზზე: ID | ახალი მნიშვნელობა<textarea required maxlength="5900" name="rows" rows="7" placeholder="'+(price?'პროდუქტის-ID | 45.50':'ჩანაწერის-ID | ახალი სახელი')+'">'+s(st.input)+'</textarea></label><button type="submit" class="btn btn-purple">ცვლილებების გადახედვა</button></form>'+finder);
  if(st.busy)node.querySelectorAll('button:not([data-catalog-view]),input,textarea,select').forEach(el=>{el.disabled=true;});
 }
 const safety={diagnostics:'შეცდომები',storage:'საცავის ლიმიტები','media-plan':'ფოტოს ჩანაცვლების გეგმა','homepage-preview':'მობილური გადახედვა','publication-review':'განცხადებების შემოწმება',rollback:'ცვლილების დაბრუნება'};
 const area={upload:'ატვირთვა',order:'შეკვეთა',service:'სერვისი',stale:'მოძველებული მონაცემები',limited:'ლიმიტი',conflict:'კონფლიქტი'};
 function showSafety(node,st){
  const r=st.result||{};
  const row=content=>'<article class="se-ops-row">'+content+'</article>';
  const list=(items,render)=>(items?.length?items.map(render).join(''):'<p>ჩანაწერი არ არის.</p>');
  const form=(label,placeholder,length)=>'<form class="se-ops-search" data-catalog-safety-form><label>'+label+'<input name="term" maxlength="'+length+'" placeholder="'+placeholder+'" value="'+s(st.term||'')+'"></label><button class="btn btn-white" type="submit">შემოწმება</button></form>';
  let content='';
  if(st.view==='diagnostics')content=form('შეცდომის 12-სიმბოლოიანი კოდი','მაგ. A0B1C2D3E4F5',12)+
   (st.term?(r.event?row(s(area[r.event.area])+' · '+s(area[r.event.classification])+' · '+s(r.event.day)):'<p>კოდი ვერ მოიძებნა.</p>'):
    '<p>ბოლო 14 დღე (UTC). მხოლოდ კატეგორია და რაოდენობა, პირადი მონაცემების გარეშე.</p>'+list(r.trends,x=>row(s(x.day)+' · '+s(area[x.area])+' · '+s(area[x.classification])+' · <strong>'+number(x.count)+'</strong>')));
  if(st.view==='storage')content='<p>ობიექტების გაზომვა მხოლოდ საიტზე აღრიცხულ ფაილებს მოიცავს. სამუშაო ზღვარი პროვაიდერის კვოტა არ არის.</p>'+list(r.rows,x=>row('<strong>'+s(x.provider)+'</strong><p>გაზომილია '+s(size(x.bytes))+'</p>'+(x.limit?'<p>'+(x.limitSource==='operating'?'სამუშაო ზღვრამდე დარჩა ':'სავარაუდოდ დარჩა ')+s(size(x.remaining))+' / '+s(size(x.limit))+'</p>':'<p>კვოტა მითითებული არ არის.</p>')+(x.warning?'<p role="alert">საცავის შევსება 80%-ს გადასცდა.</p>':'')));
  if(st.view==='media-plan')content=form('ძველი და ახალი ფაილის კოდები, გამოტოვებით','ძველი კოდი ახალი კოდი',130)+(r.readOnly?
   '<p>გეგმა მხოლოდ სანახავია. არსებული ფოტოები არ შეცვლილა.</p>'+(r.scopeMismatch?'<p role="alert">გადაამოწმე მაღაზიის კუთვნილება და წვდომები.</p>':'')+(r.truncated?'<p>სია შეზღუდულია; გამოიყენე დამატებითი შემოწმება.</p>':'')+
   list(r.items,x=>row(s(types[x.kind]||x.kind)+' · <code>'+s(x.id)+'</code> · '+s(x.field)))+
   (r.privateUses.length?'<p>პირადი მიბმები (არ შეცვალო): '+r.privateUses.map(x=>s(types[x.kind]||x.kind)+' '+number(x.count)).join(' · ')+'</p>':''):'');
  if(st.view==='homepage-preview'){
   const banners=r.items||[],i=Math.min(st.slide||0,Math.max(0,banners.length-1)),x=banners[i],image=x&&/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.png$/.test(x.image)?'/assets/img/'+x.image:'';
   content='<p>მთავარი გვერდის მობილური გადახედვა. გამორთული ბანერებიც ჩანს. აქედან არაფერი ქვეყნდება.</p>'+
    (x?'<section class="se-ops-phone"><div class="se-ops-phone-head">ShopEasy <small>მთავარი</small></div><article class="se-ops-preview-banner '+s(x.theme)+'">'+
     (image?'<img src="'+s(image)+'" alt="">':'')+'<p>'+s(x.eyebrow)+' '+s(x.badge)+'</p><h3>'+s(x.title)+'</h3><p>'+s(x.description)+'</p><span>'+s(x.cta)+'</span></article><p>'+number(i+1)+' / '+number(banners.length)+' · '+(x.enabled?'ჩართულია':'გამორთულია')+'</p>'+
      '<div class="se-ops-buttons">'+(i?button('slide',i-1,'წინა'):'')+(i+1<banners.length?button('slide',i+1,'შემდეგი'):'')+'</div></section>':'<p>ბანერი არ არის.</p>');
  }
  if(st.view==='publication-review')content='<p>საეჭვო ტექსტით მონიშნული განცხადებები საჯაროდ არ ჩანს. დამტკიცების შემდეგ გამყიდველმა იგივე ვერსია ხელახლა უნდა გამოაქვეყნოს.</p>'+
   list(r.items,x=>row('<strong>'+s(x.title)+'</strong><p><code>'+s(x.id)+'</code> · '+s(x.category)+'</p><details><summary>აღწერა</summary><p>'+s(x.description||'აღწერა არ არის.')+'</p></details><div class="se-ops-buttons">'+
    (st.review?.id===x.id?'<p>დაადასტურე გადაწყვეტილება: '+(st.review.decision==='approved'?'დამტკიცება':'უარყოფა')+'</p>'+button('review-confirm',1,'დადასტურება')+button('safety-clear',1,'გაუქმება'):
     button('review',x.id,'დამტკიცების არჩევა')+button('reject',x.id,'უარყოფის არჩევა'))+'</div>'));
  if(st.view==='rollback'){
   const fields={title:'დასახელება',name:'სახელი',description:'აღწერა',eyebrow:'ზედა ტექსტი',badge:'ნიშანი',cta:'ღილაკის ტექსტი'};
   content='<p>ბოლო 30 დღის ცვლილებები. ბრუნდება მხოლოდ ტექსტი, არა ფასები, მარაგი, შეკვეთები, განრიგი ან ბანერის გამოქვეყნების სტატუსი.</p>'+
    (r.id?row('<strong>'+s(types[r.kind])+' <code>'+s(r.target)+'</code></strong>'+
     Object.keys(r.restore||{}).map(k=>'<p><b>'+s(fields[k]||k)+'</b>: '+s(r.current?.[k]??'არ არის')+' → '+s(r.restore[k]??'არ არის')+'</p>').join('')+
      (r.eligible?button('restore',r.id,'დაბრუნების დადასტურება'):'<p>მიმდინარე ვერსია განსხვავდება. დაბრუნება დაბლოკილია.</p>')+' '+button('safety-clear',1,'სიაზე დაბრუნება')):
     list(r.items,x=>row(s(types[x.kind]||x.kind)+' · <code>'+s(x.target)+'</code> · '+s(x.changedAt?.slice(0,10))+' '+button('rollback',x.id,'შედარება'))));
  }
  node.innerHTML=nav(st)+'<h2>'+s(safety[st.view])+'</h2>'+note(st.status)+(st.busy?'':content)+button('reload',1,'განახლება');
 }
 let warningActor=null,warningAt=0,warningBusy=false,storageWarning=false;
 function storageNotice(admin,active){
  const current=admin.querySelector('[data-se-storage-notice]');
  if(!active){current?.remove();return;}
  if(current)return;
  const msg=document.createElement('p');msg.dataset.seStorageNotice='1';msg.className='se-ops-storage-warning';msg.setAttribute('role','status');
  msg.textContent='საცავის გამოყენებამ 80%-ს გადააჭარბა. იხილე „საცავის ლიმიტები“.';
  admin.prepend(msg);
 }
 async function checkStorage(){
  const admin=host.querySelector('main.se-admin');
  if(!admin||!founder()||document.visibilityState==='hidden')return;
  const account=actor();
  storageNotice(admin,warningActor===account&&storageWarning);
  if(warningBusy||warningActor===account&&Date.now()-warningAt<120000)return;
  warningBusy=true;
  try{
   const r=await request({actor:account,view:'storage',filter:'all',offset:0});
   if(!founder()||account!==actor())return;
   warningActor=account;warningAt=Date.now();storageWarning=r.rows.some(x=>x.warning);
   const live=host.querySelector('main.se-admin');if(live)storageNotice(live,storageWarning);
  }catch{warningActor=account;warningAt=Date.now();storageWarning=false;}finally{warningBusy=false;}
 }
 const show=(node,st)=>Object.hasOwn(safety,st.view)?showSafety(node,st):st.view==='batch'?showBatch(node,st):showReport(node,st);
 async function request(st,body){
  const query={userId:st.actor,...(!body||Object.hasOwn(safety,st.view)?{view:st.view,filter:st.filter,offset:st.offset,...(st.view==='batch'?{entity:st.entity,term:st.term||''}:st.term?{term:st.term}:{})}:{})};
  const r=await fetch('/api/v1/admin/catalog-ops?'+new URLSearchParams(query),{
   credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  });
  const result=await r.json();if(!r.ok)throw Error(result.error||'catalog_ops_error');return result;
 }
 function stateFor(node,view='media',filter='all',offset=0){
  const next={actor:actor(),view,filter,offset,input:'',entity:'product'};states.set(node,next);return next;
 }
 async function load(node,st){
  if(st.view==='batch'||st.view==='media-plan'&&!st.term)return show(node,st);
  st.busy=true;st.status='იტვირთება…';show(node,st);
  try{st.result=await request(st);st.status='';}catch(error){st.status=messages[error.message]||'ანგარიში ვერ ჩაიტვირთა. სცადე ხელახლა.';}
  st.busy=false;if(active(node,st))show(node,st);
 }
 function mount(){
  for(const node of host.querySelectorAll(root)){
   if(!founder()){if(states.has(node)){states.delete(node);node.replaceChildren();}}
   else if(states.get(node)?.actor!==actor())void load(node,stateFor(node));
  }
  void checkStorage();
 }
 new MutationObserver(mount).observe(host,{childList:true,subtree:true});mount();
 setInterval(checkStorage,120000);
 document.addEventListener('visibilitychange',checkStorage);
 host.addEventListener('click',async e=>{
  const target=e.target.closest?.('[data-catalog-view],[data-catalog-filter],[data-catalog-offset],[data-catalog-reload],[data-catalog-apply],[data-catalog-cancel],[data-catalog-add],[data-catalog-slide],[data-catalog-review],[data-catalog-reject],[data-catalog-review-confirm],[data-catalog-safety-clear],[data-catalog-rollback],[data-catalog-restore]'),node=target?.closest(root),st=node&&states.get(node);
  if(!st||!active(node,st))return;
  const a=target.dataset;
  if(a.catalogView&&(Object.hasOwn(titles,a.catalogView)||Object.hasOwn(safety,a.catalogView)))return void load(node,stateFor(node,a.catalogView));
  if(a.catalogFilter)return void load(node,stateFor(node,st.view,a.catalogFilter));
  if(a.catalogReload&&Object.hasOwn(safety,st.view))return void load(node,st);
  if(a.catalogOffset||a.catalogReload)return void load(node,stateFor(node,st.view,st.filter,a.catalogOffset===undefined?st.offset:Number(a.catalogOffset)));
  if(st.busy)return;
  if(a.catalogSlide!==undefined){st.slide=Number(a.catalogSlide);show(node,st);return;}
  if(a.catalogRollback){st.term=a.catalogRollback;return void load(node,st);}
  if(a.catalogSafetyClear){st.review=null;st.term='';return void load(node,st);}
  if(a.catalogReview||a.catalogReject){
   const item=st.result?.items?.find(x=>x.id===(a.catalogReview||a.catalogReject));
   if(item){st.review={id:item.id,fingerprint:item.fingerprint,decision:a.catalogReview?'approved':'rejected'};show(node,st);}return;
  }
  if(a.catalogRestore||a.catalogReviewConfirm){
   if(a.catalogRestore&&!st.result?.eligible||a.catalogReviewConfirm&&!st.review)return;
   const update=a.catalogRestore?{id:a.catalogRestore,expected:st.result.current}:st.review;
   st.busy=true;st.status='ინახება…';show(node,st);
   try{await request(st,update);st.review=null;st.term='';st.result=await request(st);st.status='შენახულია.';}
   catch(error){st.status=messages[error.message]||'შენახვა ვერ დადასტურდა.';}
   finally{st.busy=false;if(active(node,st))show(node,st);}return;
  }
  if(a.catalogAdd){
   const f=node.querySelector('[data-catalog-batch]'),row=st.candidates?.find(x=>x.id===a.catalogAdd);
   if(!f||!row)return;
   const field=f.elements.rows;
   if(!field.value.split(/\r?\n/).some(line=>line.split('|')[0].trim()===row.id)){
    field.value=(field.value.trim()?field.value.trim()+'\n':'')+row.id+' | '+(st.entity==='price'?row.price:row.title);
   }
   field.focus();return;
  }
  if(a.catalogCancel){st.preview=null;show(node,st);return;}
  if(!a.catalogApply||!st.preview)return;
  const token=st.preview.token;
  st.busy=true;st.status='გადამოწმება და შენახვა…';show(node,st);
  try{
   const result=await request(st,{action:'apply',entity:st.entity,edits:st.edits,confirm:true,token});
   st.status='შენახულია '+number(result.changed)+' ჩანაწერი.';st.input='';
  }catch(error){st.status=messages[error.message]||'შენახვა ვერ დადასტურდა. გადაამოწმე ჩანაწერები და ხელახლა სცადე.';}
  st.busy=false;st.preview=null;if(active(node,st))show(node,st);
 });
 const stockSnapshots=new WeakMap();
 const stockError=e=>e==='account_changed'?'ანგარიში შეიცვალა. ხელახლა გახსენი პანელი.':
   /stale|conflict/i.test(e)?'მარაგი შეიცვალა. თავიდან გადახედე რაოდენობას.':'მარაგის გადამოწმება ვერ დასრულდა.';
 const stockPath=(account,id)=>'/api/v1/admin/stock-verification?'+new URLSearchParams({userId:account,...(id?{productId:id}:{})});
 host.addEventListener('click',async e=>{
  const button=e.target.closest?.('[data-stock-check]'),card=button?.closest('.se-ops-stock');
  if(!card||!founder())return;
  const slot=card.querySelector('[data-stock-evidence]'),account=actor(),id=button.dataset.stockCheck;
  if(!slot)return;
  button.disabled=true;slot.textContent='იტვირთება…';stockSnapshots.delete(card);
  try{
   const r=await fetch(stockPath(account,id),{credentials:'same-origin',cache:'no-store'});
   const reply=await r.json();if(!r.ok)throw Error(reply.error||'unavailable');
   if(!card.isConnected||actor()!==account||!founder())return;
   const data=reply.expected||reply.stock||reply.snapshot||reply;
   if(!Number.isInteger(data.onHand)||!Number.isInteger(data.reserved)||!Array.isArray(data.variants))throw Error('invalid_snapshot');
   const expected={revision:data.revision,onHand:data.onHand,reserved:data.reserved,variants:data.variants.map(x=>({id:x.id,onHand:x.onHand,reserved:x.reserved}))};
   stockSnapshots.set(card,{account,productId:id,expected});
   slot.innerHTML='<p>სულ: <strong>'+number(expected.onHand)+'</strong> · დაჯავშნილია: '+number(expected.reserved)+'</p>'+
    (expected.variants.length?'<ul>'+expected.variants.map(x=>'<li>ვარიანტი <code>'+s(x.id)+'</code>: '+number(x.onHand)+' ცალი · დაჯავშნილია '+number(x.reserved)+'</li>').join('')+'</ul>':'')+
    '<form data-stock-verify><label>დადასტურების წყარო<textarea name="evidence" required minlength="12" maxlength="300" rows="2" placeholder="მაგ. საწყობის გადათვლის ჩანაწერის ნომერი და თარიღი"></textarea></label>'+
    '<button class="btn btn-purple" type="submit">მარაგის დადასტურება</button><p data-stock-result role="status"></p></form>';
  }catch(error){if(card.isConnected&&actor()===account)slot.textContent=stockError(error.message);}
  finally{button.disabled=false;}
 });
 host.addEventListener('submit',async e=>{
  const form=e.target.closest?.('[data-stock-verify]'),card=form?.closest('.se-ops-stock');
  if(!card)return;
  e.preventDefault();
  const cached=stockSnapshots.get(card);if(!founder()||!cached||cached.account!==actor()||form.dataset.busy)return;
  const status=form.querySelector('[data-stock-result]'),evidence=form.elements.evidence.value.trim().replace(/\s+/gu,' ');
  if(evidence.length<12){status.textContent='მიუთითე კონკრეტული დადასტურების წყარო.';return;}
  form.dataset.busy='1';form.querySelector('button').disabled=true;status.textContent='ინახება…';
  try{
   const {account,productId,expected}=cached;
   const r=await fetch(stockPath(account),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({productId,expected,evidence})});
   const result=await r.json();if(!r.ok||result.ok!==true)throw Error(result.error||'not_saved');
   if(!card.isConnected||actor()!==account||!founder())return;
   stockSnapshots.delete(card);form.replaceChildren();
   form.closest('[data-stock-evidence]').textContent='მარაგი დადასტურებულია. რაოდენობა არ შეცვლილა.';
  }catch(error){
   if(card.isConnected&&cached.account===actor())status.textContent=stockError(error.message);
  }finally{delete form.dataset.busy;const button=form.querySelector('button');if(button)button.disabled=false;}
 });
 host.addEventListener('change',e=>{
  const field=e.target.closest?.('[data-catalog-batch] select[name="entity"]'),node=field?.closest(root),st=node&&states.get(node);
  if(!st||!active(node,st))return;
  st.input=field.form.elements.rows.value;st.entity=field.value;st.candidates=null;show(node,st);node.querySelector('[data-catalog-batch] select[name=entity]')?.focus();
 });
 host.addEventListener('submit',async e=>{
  const safetyForm=e.target.closest?.('[data-catalog-safety-form]'),sn=safetyForm?.closest(root),ss=sn&&states.get(sn);
  if(ss&&active(sn,ss)){
   e.preventDefault();ss.term=safetyForm.elements.term.value.trim();ss.result=null;return void load(sn,ss);
  }
  const search=e.target.closest?.('[data-catalog-search]'),searchNode=search?.closest(root),searchState=searchNode&&states.get(searchNode);
  if(searchState&&active(searchNode,searchState)){
   e.preventDefault();if(searchState.busy)return;
   const batchForm=searchNode.querySelector('[data-catalog-batch]');
   searchState.input=batchForm.elements.rows.value;searchState.entity=batchForm.elements.entity.value;searchState.term=search.elements.term.value;
   searchState.busy=true;searchState.status='იძებნება…';show(searchNode,searchState);
   try{searchState.candidates=(await request(searchState)).items;searchState.status='';}
   catch{searchState.status='ძიება ვერ შესრულდა.';}
   searchState.busy=false;if(active(searchNode,searchState))show(searchNode,searchState);
   return;
  }
  const form=e.target.closest?.('[data-catalog-batch]'),node=form?.closest(root),st=node&&states.get(node);
  if(!st||!active(node,st))return;
  e.preventDefault();
  if(st.busy)return;
  st.input=form.elements.rows.value;st.entity=form.elements.entity.value;
  const lines=st.input.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  st.edits=lines.map(line=>{
   const sep=line.indexOf('|'),id=sep<0?'':line.slice(0,sep).trim(),v=sep<0?'':line.slice(sep+1).trim();
   return st.entity==='price'?{id,price:/^\d{1,7}(?:[.,]\d{1,2})?$/.test(v)?Number(v.replace(',','.')):null}:{id,title:v};
  });
  st.busy=true;st.status='გადამოწმება…';show(node,st);
  try{st.preview=await request(st,{action:'preview',entity:st.entity,edits:st.edits});st.status='';}
  catch(error){st.status=messages[error.message]||'გადახედვა ვერ მომზადდა.';}
  st.busy=false;if(active(node,st)){show(node,st);node.querySelector('[data-catalog-apply]')?.focus();}
 });
})();
