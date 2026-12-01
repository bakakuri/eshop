(() => {
  'use strict';
  const api=window.ShopEasyStudio;
  if(!api)return;
  const {state,views}=api;
  const media=window.ShopEasyMedia;
  if(!media)return;
  api.resolveImage=media.source;
  media.restore();
  const esc=api.safe, money=api.pound;
  const cats=()=>api.getCategories();
  const activeCats=()=>cats().filter(c=>c[3]!==false);
  const image=(name,cls='')=>media.tag(name,cls);
  const btn=(name,route,emoji='◈')=>'<button type="button" class="studio-action" data-act="route:'+esc(route)+'"><span class="studio-action-icon">'+emoji+'</span><span>'+esc(name)+'</span><b>›</b></button>';
  const modules=[
    ['კატალოგი',[['კატეგორიები','admin-categories','▦'],['ქვეკატეგორიები და ბრენდები','admin-taxonomy','☷'],['პროდუქტები','admin-products','▣'],['მარაგი','admin-inventory','▥'],['მედიათეკა','admin-media','▧'],['იმპორტი / ექსპორტი','admin-import-export','⇅'],['ფასები','admin-pricing','₾']]],
    ['გაყიდვები',[['შეკვეთები','admin-orders','▤'],['გამყიდველები','admin-sellers','♧'],['დაბრუნებები','admin-refunds','↺'],['გადახდები / ფინანსები','admin-finance','₾'],['ლოგისტიკა','admin-logistics','⇢'],['B2B','admin-b2b','▣']]],
    ['მომხმარებლები',[['CRM','admin-customers','♙'],['როლები','admin-roles','⚙'],['შეფასებები','admin-moderation','☆'],['დახმარება','admin-helpdesk','☏'],['კონფიდენციალურობა','admin-privacy','♧'],['ლოიალობა','admin-loyalty','♛']]],
    ['მარკეტინგი და დიზაინი',[['ბანერების რედაქტორი','admin-banners','▣'],['საიტის დიზაინი / CMS','admin-theme','◈'],['კამპანიები','admin-marketing','◉'],['კუპონები','admin-coupons','%'],['SEO','admin-seo','⌕'],['ენები / ვალუტა','admin-localization','🌐'],['მიტოვებული კალათები','admin-abandoned','▤']]],
    ['სისტემა',[['ინტეგრაციები','admin-integrations','⚙'],['სარეზერვო ასლები','admin-backups','▤'],['უსაფრთხოება','admin-security','♢'],['სისტემის მდგომარეობა','admin-devops','◷'],['QA / ტესტირება','admin-qa','⚗'],['აუდიტის ჟურნალი','admin-audit','◎'],['ავტომატიზაცია','admin-automation','⚡'],['გუნდი','admin-team','♧'],['გადასახადები','admin-tax','₾'],['მომწოდებლები','admin-suppliers','▥'],['მარაგის გადატანა','admin-transfers','⇄'],['გამოწერები','admin-subscriptions','♛'],['POS','admin-pos','▤'],['ომნიჩენელი','admin-omnichannel','◈'],['ანალიტიკა','admin-analytics','▥'],['AI ასისტენტი','admin-ai','✦'],['გამყიდველთა ანაზღაურება','admin-payouts','₾'],['გამყიდველის პანელი','seller-dashboard','▣']]]
  ];
  let overlay=null;
  const wrap=(title,desc,body)=>api.p4Page(title,desc,'მმართველი / ლოკალური დემო',body,{admin:true});
  const summary=(name,value,note)=>'<div class="studio-metric"><small>'+esc(name)+'</small><strong>'+esc(String(value))+'</strong><span>'+esc(note)+'</span></div>';
  const cards=(entries)=>'<div class="studio-action-grid">'+entries.map(([name,route,ico])=>btn(name,route,ico)).join('')+'</div>';
  function adminDashboard(){
    const total=state.items.length, low=state.items.filter(p=>Number(p.stock||0)<10).length;
    return wrap('მართვის ცენტრი','ყველა მნიშვნელოვანი მოქმედება ერთ მარტივ გვერდზე',
      '<section class="studio-hero"><span class="studio-kicker">SHOP EASY · CONTROL CENTER</span><h2>მართე მაღაზია მარტივად</h2><p>კატეგორიები, პროდუქტები, შეკვეთები და სისტემის პარამეტრები ერთ სივრცეში.</p>'+
      '<button class="studio-hero-button" data-act="route:admin-categories">კატეგორიების მართვა →</button></section>'+
      '<div class="studio-metrics">'+summary('კატეგორიები',cats().length,'მმართველი სია')+summary('პროდუქტები',total,'საიტის კატალოგი')+summary('დაბალი მარაგი',low,'საჩვენებელი ნაშთი')+summary('დემო შეკვეთები',state.p4AdminOrders.length,'ლოკალური ჩანაწერები')+'</div>'+
      '<h2 class="studio-title">სწრაფი მოქმედებები</h2>'+cards([['კატეგორიები','admin-categories','▦'],['ქვეკატეგორიები და ბრენდები','admin-taxonomy','☷'],['პროდუქტები','admin-products','▣'],['შეკვეთები','admin-orders','▤'],['გამყიდველები','admin-sellers','♧'],['ბანერები','admin-banners','◈'],['მარაგი','admin-inventory','▥']])+
      '<h2 class="studio-title">ყველა მოდული</h2>'+modules.map(([title,list])=>'<details class="studio-group"><summary>'+esc(title)+'<small>'+list.length+' მოდული</small></summary>'+cards(list)+'</details>').join('')+
      '<p class="studio-note">ინფორმაცია ინახება მხოლოდ მიმდინარე ბრაუზერში. რეალური ადმინისტრატორის უფლებები, სხვა მომხმარებლების მონაცემები და გადახდები დაკავშირებული არ არის.</p>');
  }
  function adminMenu(){
    return wrap('ყველა მართვის მოდული','მოძებნე სასურველი განყოფილება',
      '<div class="studio-search">⌕ <input id="studioMenuSearch" type="search" placeholder="მოძებნე მოდული..." aria-label="მოდულების ძებნა"></div>'+
      modules.map(([title,list])=>'<section class="studio-group studio-module-group"><h2>'+esc(title)+'</h2>'+cards(list)+'</section>').join('')+
      '<p class="studio-note">ზოგი მოდული დემოა და დამოუკიდებელ მონაცემებთან მუშაობს. ყველა ჩანაწერი რეალურ ბექენდთან ჯერ არ არის სინქრონიზებული.</p>');
  }
  function adminCategories(){
    return wrap('კატეგორიები','შექმენი, შეცვალე, დამალე ან წაშალე კატეგორია',
      '<section class="studio-hero small"><span class="studio-kicker">კატალოგის სტრუქტურა</span><h2>'+cats().length+' კატეგორია</h2><p>ცვლილებები აისახება მთავარ გვერდსა და კატეგორიების სიაში.</p>'+
      '<button class="studio-hero-button" data-act="studio-cat-create">＋ ახალი კატეგორია</button></section>'+
      '<div class="commerce-admin-shortcuts"><button data-act="route:admin-taxonomy">☷ ქვეკატეგორიები და ბრენდები →</button><button data-act="route:admin-products">▣ პროდუქტები →</button></div>'+
      '<div class="studio-list">'+cats().map(cat=>{
        const [id,title,pic,enabled]=cat, linked=state.items.filter(p=>p.category===id).length;
        const alternatives=cats().filter(c=>c[0]!==id);
        return '<article class="studio-category-row">'+image(pic,'studio-cat-image')+
          '<div class="studio-row-copy"><b>'+esc(title)+'</b><small>'+esc(id)+' · '+linked+' პროდუქტი</small>'+
          '<span class="studio-status '+(enabled===false?'off':'')+'">'+(enabled===false?'დამალულია':'ჩანს საიტზე')+'</span></div>'+
          '<div class="studio-row-actions"><button data-act="studio-cat-edit:'+esc(id)+'">შეცვლა</button>'+
          '<button class="studio-remove" data-act="studio-cat-delete:'+esc(id)+'">წაშლა</button></div>'+
          (linked&&alternatives.length?'<label class="studio-transfer">წაშლამდე გადატანა<select data-studio-transfer="'+esc(id)+'" aria-label="პროდუქტების გადასატანი კატეგორია">'+
            alternatives.map(c=>'<option value="'+esc(c[0])+'">'+esc(c[1])+'</option>').join('')+'</select></label>':'')+
          '</article>';
      }).join('')+'</div><p class="studio-note">კატეგორიის წაშლისას დაკავშირებული პროდუქტები ჯერ არჩეულ კატეგორიაში გადადის. მოქმედება მხოლოდ ბრაუზერის დემო მონაცემებს ეხება.</p>');
  }
  function adminProducts(){
    const all=state.items, alive=all.filter(p=>p.status!=='draft').length;
    return wrap('პროდუქტების მართვა','რედაქტირება პირდაპირ მაღაზიის საერთო კატალოგში',
      '<section class="studio-hero small"><span class="studio-kicker">პროდუქტების კატალოგი</span><h2>'+all.length+' პროდუქტი</h2><p>'+alive+' გამოქვეყნებული · '+(all.length-alive)+' დრაფტი</p>'+
      '<button class="studio-hero-button" data-act="studio-product-create">＋ ახალი პროდუქტი</button></section>'+
      '<div class="studio-toolbar"><label class="studio-search">⌕ <input id="studioProductSearch" type="search" placeholder="სახელი, ბრენდი ან კატეგორია" aria-label="პროდუქტის ძებნა"></label>'+
      '<button data-act="studio-backup" class="studio-outline">JSON ექსპორტი</button></div>'+
      '<div class="studio-list">'+all.map(p=>'<article class="studio-product-row" data-studio-search="'+esc([p.title,p.brand,p.category,p.id].join(' ').toLowerCase())+'">'+media.gallery(p,p.id)+
      '<div class="studio-row-copy"><b>'+esc(p.title)+'</b><small>'+esc(cats().find(c=>c[0]===p.category)?.[1]||p.category)+' · '+esc(p.brand||'')+'</small>'+
      '<strong>'+money(p.price)+'</strong><small>მარაგი: '+Number(p.stock||0)+' · '+(p.status==='draft'?'დრაფტი':'გამოქვეყნებული')+'</small></div>'+
      '<div class="studio-row-actions"><button data-act="studio-product-edit:'+esc(p.id)+'">შეცვლა</button><button class="studio-remove" data-act="studio-product-delete:'+esc(p.id)+'">წაშლა</button></div></article>').join('')+'</div>');
  }
  function sellerDashboard(){
    const d=state.p8.sellerProducts, active=d.filter(x=>x.status==='active').length, low=d.filter(x=>x.stock<10).length;
    return api.p8Page('გამყიდველის ცენტრი','OVERVIEW','ყველა საჭირო მოქმედება მარტივად','მართე შენი მაღაზია','პროდუქტები, შეკვეთები და მარაგი — ერთ სივრცეში.','79',
      [['პროდუქტები',String(d.length),'დემო'],['აქტიური',String(active),'გამოქვეყნებული'],['დაბალი მარაგი',String(low),'შესამოწმებელი']],
      '<div class="studio-seller-cta"><button data-act="p9-new-editor">＋ პროდუქტის დამატება</button><button data-act="route:seller-orders">შეკვეთები →</button></div>'+
      '<h2 class="studio-title">გამყიდველის სამუშაო სივრცე</h2>'+cards([['ჩემი პროდუქტები','seller-products','▣'],['შეკვეთები','seller-orders','▤'],['მარაგი','seller-inventory','▥'],['ფინანსები','seller-finances','₾'],['დაბრუნებები','seller-returns','↺'],['მიმოწერა','seller-messages','✉'],['ანალიტიკა','seller-analytics','▥'],['მაღაზიის პარამეტრები','seller-store','⚙']])+
      '<p class="studio-note">აქტიური დემო პროდუქტი ინახება მიმდინარე მოწყობილობის საიტის კატალოგშიც. რეალური მომხმარებელი, მიწოდება და გადახდა არ არის ჩართული.</p>',true);
  }
  function sellerProducts(){
    const d=state.p8.sellerProducts;
    return api.p8Page('ჩემი პროდუქტები','PRODUCTS','შექმენი და მართე შენი პროდუქტები','მარტივი კატალოგი','შეარჩიე პროდუქტი რედაქტირებისთვის.','80',
      [['სულ',String(d.length),'ჩანაწერი'],['აქტიური',String(d.filter(x=>x.status==='active').length),'დემო'],['დრაფტი',String(d.filter(x=>x.status==='draft').length),'დემო']],
      '<div class="studio-seller-cta"><button data-act="p9-new-editor">＋ ახალი პროდუქტი</button><button data-act="route:seller-inventory">მარაგი →</button></div>'+
      '<div class="studio-list">'+d.map(p=>'<div class="studio-product-row">'+media.gallery(p,'seller-'+p.id)+
      '<div class="studio-row-copy"><b>'+esc(p.name)+'</b><small>'+esc(p.sku)+' · '+esc(cats().find(c=>c[0]===p.category)?.[1]||'სხვა')+'</small>'+
      '<strong>'+money(p.price)+'</strong><small>მარაგი: '+Number(p.stock||0)+' · '+(p.status==='active'?'აქტიური':'დრაფტი')+'</small></div>'+
      '<div class="studio-row-actions"><button data-act="p9-edit-editor:'+esc(p.id)+'">რედაქტირება</button></div></div>').join('')+'</div>',true);
  }
  const imageOptions=()=>[...new Set([...cats().map(c=>c[2]),...state.items.map(p=>p.image)])].filter(x=>typeof x==='string'&&/^[a-z0-9/_-]+\.png$/i.test(x)).sort();
  const opts=(pairs,current)=>pairs.map(([value,label])=>'<option value="'+esc(value)+'" '+(value===current?'selected':'')+'>'+esc(label)+'</option>').join('');
  function modal(){
    if(!overlay)return '';
    const p=overlay.kind==='product'?state.items.find(x=>x.id===overlay.id):null;
    const c=overlay.kind==='category'?cats().find(x=>x[0]===overlay.id):null;
    let inner='';
    if(overlay.kind==='category'){
      inner='<h2>'+(c?'კატეგორიის რედაქტირება':'ახალი კატეგორია')+'</h2><p>სახელი, ილუსტრაცია და ხილვადობა.</p><form id="studioCategoryForm">'+
        '<label>დასახელება<input name="title" required maxlength="45" value="'+esc(c?.[1]||'')+'" placeholder="მაგ. შინაური ცხოველები"></label>'+
        (c?'<p class="studio-readonly">იდენტიფიკატორი: '+esc(c[0])+'</p>':'<label>კოდი (ინგლისურად)<input name="slug" maxlength="40" pattern="[a-z][a-z0-9-]{1,39}" placeholder="მაგ. pets"></label>')+
        media.fileField('გამჭვირვალე PNG-ის ატვირთვა','photo',c?.[2]||'',!c)+
        '<label>გამოჩენა<select name="enabled">'+opts([['true','ჩანს'],['false','დამალულია']],String(c?.[3]!==false))+'</select></label>'+
        '<button class="studio-save" type="submit">შენახვა</button></form>';
    }else{
      const n=p?.image||imageOptions()[0];
      inner='<h2>'+(p?'პროდუქტის რედაქტირება':'ახალი პროდუქტი')+'</h2><p>ცვლილებები აისახება მომხმარებლის ლოკალურ კატალოგში.</p><form id="studioProductForm">'+
      '<label>პროდუქტის დასახელება<input name="title" required maxlength="110" value="'+esc(p?.title||'')+'"></label>'+
      (window.ShopEasyTree?.formFields?.(p,p?.category||cats()[0]?.[0])||
       '<label>კატეგორია<select name="category">'+opts(cats().map(c=>[c[0],c[1]]),p?.category||cats()[0]?.[0])+'</select></label>')+
      '<div class="studio-form-cols"><label>ფასი (£)<input type="number" name="price" required min="0.01" max="1000000" step="0.01" value="'+(p?.price||'')+'"></label>'+
      '<label>ძველი ფასი (£)<input type="number" name="oldPrice" min="0" max="1000000" step="0.01" value="'+(p?.oldPrice||'')+'"></label></div>'+
      '<div class="studio-form-cols"><label>მარაგი<input type="number" name="stock" min="0" max="100000" step="1" value="'+Number(p?.stock??10)+'"></label>'+
      '<label>სტატუსი<select name="status">'+opts([['active','გამოქვეყნებული'],['draft','დრაფტი']],p?.status||'active')+'</select></label></div>'+
      '<label>მოკლე აღწერა<textarea name="description" rows="3" maxlength="1500">'+esc(p?.description||'')+'</textarea></label>'+
      '<label>არჩევითი პარამეტრები (JSON: id, label, values; stockByValue — ზომების მარაგი; swatches — ფერის HEX)<textarea name="optionGroups" rows="8" placeholder="[]">'+esc(JSON.stringify(p?.optionGroups||[],null,2))+'</textarea></label>'+
      groupEditor(p)+variantEditor(p)+combinationEditor(p)+
      media.fileField('მთავარი PNG ფოტო','image1',p?.image||'',!p)+
      media.fileField('მეორე PNG ფოტო','image2',p?.images?.[1]||'')+
      media.fileField('მესამე PNG ფოტო','image3',p?.images?.[2]||'')+
      '<button type="submit" class="studio-save">პროდუქტის შენახვა</button></form>';
    }
    return '<div class="modal-backdrop studio-modal-mask" data-act="studio-modal-close"><div class="modal-sheet studio-modal" data-stop="true" role="dialog" aria-modal="true" aria-label="რედაქტირება">'+inner+
      '<button type="button" data-act="studio-modal-close" class="studio-cancel">დახურვა</button></div></div>';
  }
  function variantEditor(p){
    const groups=p?.optionGroups||[],images=[...new Set([p?.image,...(p?.images||[])].filter(Boolean))];
    return '<details class="shop-variant-editor"><summary>ვარიანტების ვიზუალური რედაქტორი</summary>'+groups.map((g,gi)=>'<fieldset><legend>'+esc(g.label)+'</legend>'+g.values.map((v,vi)=>'<div class="shop-variant-row" data-gi="'+gi+'" data-vi="'+vi+'"><b>'+esc(v)+'</b><label>მარაგი<input type="number" min="0" step="1" data-variant-stock value="'+esc(g.stockByValue?.[v]??'')+'" placeholder="უცნობი"></label><label>ფასის სხვაობა (£)<input type="number" step=".01" data-variant-price value="'+esc(g.priceDeltaByValue?.[v]??'')+'" placeholder="0"></label><label>ფოტო<select data-variant-image><option value="">საერთო ფოტო</option>'+images.map(img=>'<option value="'+esc(img)+'"'+(g.imagesByValue?.[v]?.[0]===img?' selected':'')+'>'+esc(img)+'</option>').join('')+'</select></label><label>ფერის HEX<input data-variant-color pattern="#[0-9a-fA-F]{6}" value="'+esc(g.swatches?.[v]||'')+'" placeholder="#8036ca"></label></div>').join('')+'</fieldset>').join('')+(groups.length?'':'<p>ახალი პარამეტრები დაამატე JSON ველში, შეინახე და ხელახლა გახსენი რედაქტორი.</p>')+'</details>';
  }
  function applyVariantEditor(form,groups){
    for(const row of form.querySelectorAll('.shop-variant-row')){const g=groups[Number(row.dataset.gi)],v=g?.values[Number(row.dataset.vi)];if(!g||v===undefined)continue;for(const [field,selector] of [['stockByValue','stock'],['priceDeltaByValue','price'],['imagesByValue','image'],['swatches','color']]){const input=row.querySelector('[data-variant-'+selector+']');if(!input||!input.dataset.edited)continue;g[field]={...(g[field]||{})};if(input.value==='')delete g[field][v];else g[field][v]=selector==='stock'||selector==='price'?Number(input.value):selector==='image'?[input.value]:input.value;}}
    return groups;
  }
  document.addEventListener('input',e=>{if(e.target.matches('[data-variant-stock],[data-variant-price],[data-variant-image],[data-variant-color]'))e.target.dataset.edited='1';});
  document.addEventListener('change',e=>{if(e.target.matches('[data-variant-image]'))e.target.dataset.edited='1';});


  function groupRow(g={}){
    return '<fieldset class="shop-definition-row"><legend>პარამეტრი</legend><label>კოდი<input data-group-id pattern="[a-zA-Z0-9_-]+" value="'+esc(g.id||'')+'" placeholder="size"></label><label>სახელი<input data-group-label value="'+esc(g.label||'')+'" placeholder="ზომა"></label><label>არჩევანი (თითო ხაზზე)<textarea data-group-values rows="3">'+esc((g.values||[]).join('\n'))+'</textarea></label><button type="button" data-group-remove>პარამეტრის წაშლა</button></fieldset>';
  }
  function groupEditor(p){
    return '<details class="shop-variant-editor shop-definition-editor"><summary>პარამეტრების შექმნა და რედაქტირება</summary><div data-group-rows>'+((p?.optionGroups||[]).map(groupRow).join(''))+'</div><button type="button" data-group-add>ახალი პარამეტრი</button><button type="button" data-group-apply>პარამეტრების გამოყენება</button><p>შეცვალე კოდი, სახელი და არჩევანი, შემდეგ გამოიყენე. პროდუქტის საბოლოო შენახვა ცალკეა.</p></details>';
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-group-add],[data-group-remove],[data-group-apply]');if(!button)return;
    const form=button.closest('form'),host=button.closest('.shop-definition-editor');
    if(button.hasAttribute('data-group-add')){host.querySelector('[data-group-rows]').insertAdjacentHTML('beforeend',groupRow());return;}
    if(button.hasAttribute('data-group-remove')){button.closest('.shop-definition-row').remove();return;}
    try{
      const previous=applyVariantEditor(form,JSON.parse(form.elements.optionGroups.value||'[]'));
      const variants=collectCombinations(form,previous);
      const groups=[...host.querySelectorAll('.shop-definition-row')].map(row=>{
        const id=row.querySelector('[data-group-id]').value.trim(),label=row.querySelector('[data-group-label]').value.trim(),values=[...new Set(row.querySelector('[data-group-values]').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];
        if(!/^[a-zA-Z0-9_-]+$/.test(id)||!label||!values.length)throw Error('შეავსე კოდი, სახელი და არჩევანი');
        const g={...(previous.find(x=>x.id===id)||{}),id,label,values};
        for(const field of ['stockByValue','priceDeltaByValue','imagesByValue','swatches'])if(g[field])g[field]=Object.fromEntries(Object.entries(g[field]).filter(([k])=>values.includes(k)));
        if(Array.isArray(g.unavailableValues))g.unavailableValues=g.unavailableValues.filter(x=>values.includes(x));
        return g;
      });
      if(new Set(groups.map(g=>g.id)).size!==groups.length)throw Error('პარამეტრის კოდი მეორდება');
      const retained=variants.filter(v=>Object.keys(v.options).length===groups.length&&groups.every(g=>g.values.includes(v.options[g.id])));
      if(retained.length!==variants.length){api.toast('ჯერ წაშალე შეუთავსებელი კომბინაციები');return;}
      const p=state.items.find(x=>x.id===overlay?.id)||{};
      form.elements.optionGroups.value=JSON.stringify(groups,null,2);
      const old=form.querySelector('.shop-variant-editor:not(.shop-definition-editor):not(.shop-combination-editor)');
      old.outerHTML=variantEditor({...p,optionGroups:groups});form.querySelector('.shop-combination-editor').outerHTML=combinationEditor({...p,optionGroups:groups,variants:retained});
      api.toast('პარამეტრები განახლდა — შეინახე პროდუქტი');
    }catch(error){api.toast(error.message||'პარამეტრები არასწორია');}
  });
  function combinationRow(groups,images,v={}){
    return '<fieldset class="shop-combination-row"><legend>ვარიანტის კომბინაცია</legend>'+groups.map(g=>'<label>'+esc(g.label)+'<select data-combo-group="'+esc(g.id)+'">'+opts(g.values.map(x=>[x,x]),v.options?.[g.id]||g.values[0])+'</select></label>').join('')+
      '<label>მარაგი<input data-combo-stock type="number" min="0" step="1" value="'+esc(v.stock??'')+'" placeholder="უცნობი"></label>'+
      '<label>ფასი (£)<input data-combo-price type="number" min="0" step=".01" value="'+esc(v.price??'')+'"></label>'+
      '<label>ძველი ფასი (£)<input data-combo-old type="number" min="0" step=".01" value="'+esc(v.oldPrice??'')+'"></label>'+
      '<label>ფოტო<select data-combo-image>'+opts([['','საერთო ფოტო'],...images.map(x=>[x,x])],v.images?.[0]||'')+'</select></label>'+
      '<button type="button" data-combo-remove>კომბინაციის წაშლა</button></fieldset>';
  }
  function combinationEditor(p){
    const groups=p?.optionGroups||[],images=[...new Set([p?.image,...(p?.images||[]),...(p?.variants||[]).flatMap(v=>v.images||[])].filter(Boolean))];
    return '<details class="shop-variant-editor shop-combination-editor"><summary>ფერი–ზომა და სხვა სრული კომბინაციები</summary><div data-combo-rows>'+((p?.variants||[]).map(v=>combinationRow(groups,images,v)).join(''))+'</div><button type="button" data-combo-add data-images="'+esc(JSON.stringify(images))+'">კომბინაციის დამატება</button><p>ცარიელი ველი იყენებს საერთო პარამეტრს. ახალი ფოტო ჯერ შეინახე პროდუქტის გალერეაში.</p></details>';
  }
  document.addEventListener('click',e=>{
    const add=e.target.closest('[data-combo-add]'),remove=e.target.closest('[data-combo-remove]');
    if(remove){remove.closest('.shop-combination-row')?.remove();return;}
    if(add){const form=add.closest('form');try{const groups=JSON.parse(form.elements.optionGroups.value);if(!Array.isArray(groups)||!groups.length||!groups.every(g=>Array.isArray(g.values)&&g.values.length&&g.id))throw Error('groups');add.previousElementSibling.insertAdjacentHTML('beforeend',combinationRow(groups,JSON.parse(add.dataset.images)));}catch{api.toast('ჯერ დაამატე არჩევითი პარამეტრები');}}
  });
  function collectCombinations(form,groups){
    const rows=[...form.querySelectorAll('.shop-combination-row')],seen=new Set();
    return rows.map(row=>{
      const options=Object.fromEntries([...row.querySelectorAll('[data-combo-group]')].map(x=>[x.dataset.comboGroup,x.value]));
      if(Object.keys(options).length!==groups.length||!groups.every(g=>g.values.includes(options[g.id])))throw Error('კომბინაცია არ შეესაბამება პარამეტრებს');
      const key=JSON.stringify(groups.map(g=>options[g.id]));if(seen.has(key))throw Error('კომბინაცია მეორდება');seen.add(key);
      const v={options};for(const [field,selector] of [['stock','stock'],['price','price'],['oldPrice','old']]){const value=row.querySelector('[data-combo-'+selector+']').value;if(value!==''){const n=Number(value);if(!Number.isFinite(n)||n<0||(field==='stock'&&!Number.isInteger(n)))throw Error('არასწორი რაოდენობა ან ფასი');v[field]=n;}}
      const img=row.querySelector('[data-combo-image]').value;if(img)v.images=[img];return v;
    });
  }
  const show=(kind,id='')=>{overlay={kind,id};api.render();};
  const hide=()=>{overlay=null;api.render();};
  const persistCategories=()=>{localStorage.setItem('se_admin_categories',JSON.stringify(cats()));};
  const persistProducts=()=>{if(window.ShopEasyCatalog?.syncProducts)window.ShopEasyCatalog.syncProducts();else localStorage.setItem('se_admin_catalog_products',JSON.stringify(state.items));};
  function exportBackup(){
    const json=JSON.stringify({format:'shopeasy-local-admin-backup',version:2,exportedAt:new Date().toISOString(),categories:cats(),subcategories:api.getTaxonomy?.()?.subs||[],brands:api.getTaxonomy?.()?.brands||[],banners:api.getBanners?.()||[],products:state.items,note:'PNG uploaded binaries live in device IndexedDB and are not included in this JSON backup'},null,2);
    const url=URL.createObjectURL(new Blob([json],{type:'application/json;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='shopeasy-catalog-backup.json';document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function syncSellerProduct(p){
    if(window.ShopEasyCatalog){window.ShopEasyCatalog.linkProduct(p);persistProducts();return;}
    if(!p||!p.id)return;
    const id='seller-'+String(p.id).replace(/[^a-zA-Z0-9-]/g,'').slice(0,40);
    const index=state.items.findIndex(x=>x.id===id);
    if(p.status!=='active'){if(index!==-1){state.items.splice(index,1);persistProducts();}return;}
    if(!cats().some(c=>c[0]===p.category))return;
    const record={id,title:p.name,brand:p.brand||'გამყიდველი',category:p.category,price:Number(p.price),oldPrice:Number(p.price),
      image:p.image||'headphones-purple.png',images:(Array.isArray(p.images)&&p.images.length?p.images:[p.image||'headphones-purple.png']).slice(0,3),description:p.description||'',stock:Number(p.stock||0),
      rating:0,reviews:0,status:'active',sellerId:p.id};
    if(index>=0)state.items[index]={...state.items[index],...record};
    else state.items.push(record);
    persistProducts();
  }
  // Seller form uses the same local-only PNG library as Admin Studio.
  async function saveSellerProduct(form){
    const button=form.querySelector('button[type="submit"]');if(button)button.disabled=true;
    const fd=new FormData(form),value=(k,max=120)=>String(fd.get(k)||'').trim().slice(0,max);
    const prev=state.p8.sellerProducts.find(x=>x.id===state.p9Edit);
    const name=value('name',90),sku=value('sku',40),price=Number(fd.get('price')),stock=Number(fd.get('stock'));
    try{
      if(!name||!sku||!Number.isFinite(price)||price<=0||price>1000000||!Number.isInteger(stock)||stock<0||stock>100000){
        api.toast('პროდუქტის მონაცემები არასწორია');return;
      }
      if(state.p8.sellerProducts.some(x=>x.sku===sku&&x.id!==state.p9Edit)){api.toast('SKU უკვე არსებობს');return;}
      const uploaded=async(k,previous='')=>{
        const file=fd.get(k);return file instanceof File&&file.size>0?await media.store(file):previous;
      };
      const main=await uploaded('image1',prev?.image||'');
      if(!main){api.toast('მთავარი გამჭვირვალე PNG ატვირთე');return;}
      const second=await uploaded('image2',prev?.images?.[1]||'');
      const third=await uploaded('image3',prev?.images?.[2]||'');
      const images=[main,second,third].filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i);
      const category=value('category',40),subcategoryId=value('subcategory',120),brandId=value('brandId',160);
      const brandEntry=window.ShopEasyCatalog?.getBrands(subcategoryId)?.find(x=>x.id===brandId);
      if(!brandEntry||brandEntry.categoryId!==category){api.toast('აირჩიე ქვეკატეგორია და ბრენდი');return;}
      const record={name,title:name,sku,price,oldPrice:prev?.oldPrice||price,stock,status:value('status',20)==='active'?'active':'draft',
        brand:brandEntry.title,brandId,subcategoryId,category,description:value('description',600),image:main,images,
        rating:prev?.rating||0,reviews:prev?.reviews||0};
      if(prev)Object.assign(prev,record);
      else state.p8.sellerProducts.unshift({id:'SP-DEMO-'+Date.now().toString().slice(-8),...record});
      window.ShopEasyCatalog?.persistProductChanges?.();
      api.p8Save();
      state.p9Edit='';state.p8Filters.seller='all';state.p8Query='';
      api.go('seller-products');
      api.toast('გამყიდველის პროდუქტი და PNG გალერეა შენახულია ამ მოწყობილობაზე ✓');
    }catch(error){
      console.warn('Seller PNG upload failed',error);api.toast(error?.message||'PNG შენახვის შეცდომა');
    }finally{if(button?.isConnected)button.disabled=false;}
  }
  api.saveSellerProduct=saveSellerProduct;
  api.syncSellerProduct=syncSellerProduct;
  api.modal=modal;
  views['admin-dashboard']=adminDashboard;
  views['admin-categories']=adminCategories;
  views['admin-products']=adminProducts;
  views['admin-menu']=adminMenu;
  views['seller-dashboard']=sellerDashboard;
  views['seller-products']=sellerProducts;

  document.addEventListener('click',e=>{
    if(e.target.matches('.studio-modal-mask')){hide();return;}
    const button=e.target.closest('button[data-act^="studio-"]');if(!button)return;
    e.preventDefault();
    const [act,id]=button.dataset.act.split(':');
    if(act==='studio-modal-close'){hide();return;}
    if(act==='studio-cat-create'){show('category');return;}
    if(act==='studio-cat-edit'){show('category',id);return;}
    if(act==='studio-product-create'){show('product');return;}
    if(act==='studio-product-edit'){show('product',id);return;}
    if(act==='studio-backup'){exportBackup();api.toast('კატალოგის JSON ჩამოიტვირთა');return;}
    if(act==='studio-cat-delete'){
      const cat=cats().find(c=>c[0]===id);if(!cat||cats().length<2){api.toast('მინიმუმ ერთი კატეგორია უნდა დარჩეს');return;}
      const linked=state.items.filter(p=>p.category===id);
      let target='';
      if(linked.length){const sel=button.closest('.studio-category-row')?.querySelector('[data-studio-transfer]');target=sel?.value||'';
        if(!cats().some(c=>c[0]===target)||target===id){api.toast('აირჩიე გადასატანი კატეგორია');return;}}
      if(!window.confirm('წაიშალოს კატეგორია „'+cat[1]+'“? '+(linked.length?linked.length+' პროდუქტი სხვა კატეგორიაში გადავა.':'')))return;
      if(linked.length){linked.forEach(p=>{p.category=target;p.subcategoryId='';p.brandId='';});persistProducts();}
      api.setCategories(cats().filter(c=>c[0]!==id));persistCategories();window.ShopEasyCatalog?.taxonomyChange?.();api.render();api.toast('კატეგორია წაიშალა');return;
    }
    if(act==='studio-product-delete'){
      const p=state.items.find(p=>p.id===id);if(!p||!window.confirm('წაიშალოს პროდუქტი „'+p.title+'“?'))return;
      const index=state.items.findIndex(p=>p.id===id);if(index>=0)state.items.splice(index,1);delete state.cart[id];state.wishes.delete(id);api.save();persistProducts();api.render();api.toast('პროდუქტი წაიშალა');return;
    }
  });
  function updateSelectors(form,mode){
    const selectCat=form.querySelector('select[name="category"]');
    const selectSub=form.querySelector('select[name="subcategory"]');
    const selectBrand=form.querySelector('select[name="brandId"]');
    const tax=window.ShopEasyCatalog;
    if(!tax||!selectCat||!selectSub||!selectBrand)return;
    const subs=tax.getSubcategories(selectCat.value);
    const prevSub=mode==='category'?'':selectSub.value;
    selectSub.innerHTML=opts(subs.map(s=>[s.id,s.title]),subs.some(s=>s.id===prevSub)?prevSub:subs[0]?.id);
    const brands=tax.getBrands(selectSub.value);
    selectBrand.innerHTML=opts(brands.map(b=>[b.id,b.title]),brands[0]?.id);
  }
  document.addEventListener('change',e=>{
    if(e.target.matches('#studioProductForm select[name="category"]'))updateSelectors(e.target.closest('form'),'category');
    if(e.target.matches('#studioProductForm select[name="subcategory"]'))updateSelectors(e.target.closest('form'),'subcategory');
    if(!e.target.matches('#p9ProductForm select[name="category"],#p9ProductForm select[name="subcategory"]'))return;
    const form=e.target.closest('form'),tax=window.ShopEasyCatalog;if(!tax)return;
    const category=form.querySelector('select[name="category"]')?.value;
    const sub=form.querySelector('select[name="subcategory"]');
    const brand=form.querySelector('select[name="brandId"]');
    if(!sub||!brand)return;
    if(e.target.name==='category'){
      const subs=tax.getSubcategories(category);
      sub.innerHTML=opts(subs.map(s=>[s.id,s.title]),subs[0]?.id);
    }
    const brands=tax.getBrands(sub.value);
    brand.innerHTML=opts(brands.map(b=>[b.id,b.title]),brands[0]?.id);
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='studioProductSearch'||e.target.id==='studioMenuSearch'){
      const q=e.target.value.trim().toLocaleLowerCase();
      const scope=e.target.id==='studioMenuSearch'?'.studio-module-group .studio-action':'.studio-product-row';
      document.querySelectorAll(scope).forEach(el=>{el.hidden=!(el.textContent.toLocaleLowerCase().includes(q)||el.getAttribute('data-studio-search')?.includes(q));});
    }
  });
  document.addEventListener('submit',async e=>{
    const form=e.target;if(!['studioCategoryForm','studioProductForm'].includes(form.id))return;
    e.preventDefault();if(!form.reportValidity())return;
    const fd=new FormData(form),value=(key,max)=>String(fd.get(key)||'').trim().slice(0,max);
    const button=form.querySelector('button[type="submit"]');
    if(button)button.disabled=true;
    const uploaded=async(name,previous='')=>{
      const file=fd.get(name);
      return file instanceof File&&file.size>0 ? await media.store(file) : previous;
    };
    try{
      if(form.id==='studioCategoryForm'){
        const title=value('title',45),enabled=value('enabled',5)==='true';
        const prev=overlay.id?cats().find(x=>x[0]===overlay.id):null;
        const slug=prev?.[0]||value('slug',40).toLowerCase()||'cat-'+Date.now().toString(36);
        if(!title||!/^[a-z][a-z0-9-]{1,39}$/.test(slug)){api.toast('შეამოწმე სახელი ან კოდი');return;}
        if(!prev&&cats().some(x=>x[0]===slug)){api.toast('ეს კოდი უკვე არსებობს');return;}
        const image=await uploaded('photo',prev?.[2]||'');
        if(!image){api.toast('ატვირთე გამჭვირვალე PNG');return;}
        if(prev){prev[1]=title;prev[2]=image;prev[3]=enabled;}
        else cats().push([slug,title,image,enabled]);
        persistCategories();window.ShopEasyCatalog?.taxonomyChange?.();hide();api.toast('კატეგორია შენახულია');return;
      }
      if(!cats().length){api.toast('პირველ რიგში დაამატე კატეგორია');return;}
      const title=value('title',110),price=Number(fd.get('price')),oldPrice=Number(fd.get('oldPrice'))||price,stock=Number(fd.get('stock'));
      const category=value('category',40),subcategoryId=value('subcategory',130),brandId=value('brandId',180),prev=state.items.find(x=>x.id===overlay.id);
      const brandEntry=window.ShopEasyCatalog?.getBrands(subcategoryId)?.find(x=>x.id===brandId);
      if(!title||!Number.isFinite(price)||price<=0||price>1000000||!Number.isInteger(stock)||stock<0||stock>100000||
         !cats().some(x=>x[0]===category)||!brandEntry||brandEntry.categoryId!==category){
        api.toast('პროდუქტის მონაცემები არასწორია');return;
      }
      const main=await uploaded('image1',prev?.image||'');
      if(!main){api.toast('ატვირთე პროდუქტის მთავარი PNG');return;}
      const second=await uploaded('image2',prev?.images?.[1]||'');
      const third=await uploaded('image3',prev?.images?.[2]||'');
      const images=[main,second,third].filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i);
      let optionGroups;
      try{optionGroups=JSON.parse(String(fd.get('optionGroups')||'[]'));if(!Array.isArray(optionGroups)||new Set(optionGroups.map(g=>g.id)).size!==optionGroups.length||!optionGroups.every(g=>g&&typeof g.id==='string'&&/^[a-zA-Z0-9_-]+$/.test(g.id)&&typeof g.label==='string'&&g.label.trim()&&Array.isArray(g.values)&&g.values.length&&g.values.every(v=>typeof v==='string'&&v.trim())&&new Set(g.values).size===g.values.length))throw Error('invalid');}
      catch(_){api.toast('არჩევითი პარამეტრების JSON არასწორია');return;}
      optionGroups=applyVariantEditor(form,optionGroups);
      let variants;try{variants=collectCombinations(form,optionGroups);}catch(error){api.toast(error.message);return;}
      const record={id:prev?.id||'custom-'+Date.now().toString(36),title,name:title,sku:prev?.sku||'SKU-'+Date.now().toString(36),brand:brandEntry.title,brandId,subcategoryId,category,
        price,oldPrice:Math.max(price,oldPrice),stock,image:main,images,optionGroups,variants,optionMode:'custom',description:value('description',1500),
        rating:prev?.rating||0,reviews:prev?.reviews||0,status:value('status',10)==='draft'?'draft':'active'};
      if(prev)Object.assign(prev,record);else state.items.unshift(record);
      window.ShopEasyCatalog?.linkProduct?.(record);persistProducts();hide();api.toast('პროდუქტი და ფოტოები შენახულია ამ მოწყობილობაზე ✓');
    }catch(error){
      console.warn('Local PNG upload failed',error);api.toast(error?.message||'PNG-ის შენახვა ვერ მოხერხდა');
    }finally{if(button?.isConnected)button.disabled=false;}
  });
})();