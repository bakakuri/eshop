(()=>{'use strict';
 const api=window.ShopEasyStudio,host=document.getElementById('app');
 if(!api||!host||window.ShopEasyPublicStore!==true)return;
 const root='[data-founder-catalog-ops]',states=new WeakMap(),s=api.safe,
  titles={media:'მედიის მართვა',duplicates:'მსგავსი განცხადებები',batch:'მასობრივი რედაქტირება',health:'კატალოგის შემოწმება'},
  types={product:'პროდუქტი',category:'კატეგორია',brand:'ბრენდი',banner:'ბანერი',offer:'შეთავაზება',draft:'გამყიდველის მონახაზი',chat:'შეკვეთის ჩატი',order:'შეკვეთა',name:'სახელი',code:'კოდი',image:'ფოტო',empty:'ცარიელი კატეგორია'};
 const messages={catalog_ops_stale:'მონაცემები შეიცვალა. არაფერი შენახულა. თავიდან გადახედე.',catalog_ops_row_missing:'ერთი ან მეტი ID ვერ მოიძებნა.',catalog_ops_batch_too_large:'ცვლილება ზედმეტად ბევრ პროდუქტს ეხება. დაყავი მცირე ჯგუფებად.',catalog_ops_duplicate_rows:'თითო ID მხოლოდ ერთხელ ჩაწერე.',catalog_ops_no_changes:'ახალი სახელები არსებულს ემთხვევა.',catalog_ops_report_limit:'ანგარიშის მოცულობა აღემატება დამუშავების ლიმიტს.',catalog_ops_invalid_batch:'შეამოწმე ID და დასახელება: მაქსიმუმ 20 სტრიქონი და 120 სიმბოლო თითო სახელზე.'};
 const actor=()=>api.state.localUserId;
 const founder=()=>!!actor()&&api.state.publicFounder===true&&api.state.localRole==='admin';
 const active=(node,st)=>node.isConnected&&states.get(node)===st&&founder()&&st.actor===actor();
 const number=v=>Number(v||0).toLocaleString('ka-GE');
 const size=v=>v<1048576?(v/1024).toLocaleString('ka-GE',{maximumFractionDigits:1})+' KiB':(v/1048576).toLocaleString('ka-GE',{maximumFractionDigits:1})+' MiB';
 const button=(key,value,label,selected=false)=>'<button type="button" class="btn '+(selected?'btn-purple':'btn-white')+'" data-catalog-'+key+'="'+s(value)+'"'+(['view','filter'].includes(key)?' aria-pressed="'+selected+'"':'')+'>'+s(label)+'</button>';
 function nav(st){return '<nav class="se-ops-buttons" aria-label="კატალოგის ხელსაწყოები">'+Object.entries(titles).map(([v,n])=>button('view',v,n,v===st.view)).join('')+'</nav>';}
 const note=(v)=>'<p class="se-ops-note" role="status">'+s(v||'')+'</p>';
 function showReport(node,st){
  const f={media:{all:'ყველა ფოტო',unused:'მიბმის გარეშე'},duplicates:{all:'ყველა სიგნალი',name:'სახელი',code:'კოდი',image:'ფოტო'},health:{all:'ყველა შემოწმება',image:'ფოტოები',empty:'ცარიელი კატეგორიები',brand:'ბრენდები'}}[st.view];
  const result=st.result, rows=result?.rows||[];
  const filters='<div class="se-ops-buttons" role="group" aria-label="ანგარიშის ფილტრი">'+Object.entries(f).map(([k,v])=>button('filter',k,v,k===st.filter)).join('')+'</div>';
  const list=rows.map(r=>{
   if(st.view==='media')return '<article class="se-ops-row"><strong>'+s(r.filename)+'</strong><p>'+s(size(r.bytes))+' · '+(r.scope==='seller'?'გამყიდველი':'ადმინისტრაცია')+(r.archived?' · არქივი':'')+' · '+number(r.count)+' მიბმა</p><code>'+s(r.hash)+'</code>'+
      (r.count?'<details><summary>სად გამოიყენება</summary><ul>'+r.references.map(x=>'<li>'+s(types[x.kind]||x.kind)+': '+s(x.title||number(x.count))+(x.id?' <code>'+s(x.id)+'</code>':'')+'</li>').join('')+'</ul></details>':'')+'</article>';
   if(st.view==='duplicates')return '<article class="se-ops-row"><strong>'+s(types[r.type])+': '+s(r.value)+'</strong><p>'+number(r.total)+' შესაძლო დამთხვევა</p><ul>'+r.items.map(x=>'<li>'+s(x.title)+' <code>'+s(x.sku||x.id)+'</code> <small>'+s(x.id)+'</small></li>').join('')+'</ul>'+(r.total>r.items.length?'<p>ნაჩვენებია ამ ჯგუფის პირველი '+number(r.items.length)+' ჩანაწერი.</p>':'')+'</article>';
   return '<article class="se-ops-row"><strong>'+s(r.title||r.id)+'</strong><p>'+s(r.type==='brand'?'ბრენდი კატეგორიას არ ემთხვევა':r.type==='empty'?'აქტიური პროდუქტი არ არის':'ფოტო აკლია ან არ იტვირთება')+' · '+s(types[r.kind]||r.kind)+'</p><code>'+s(r.id)+'</code>'+(r.value?'<p>'+s(r.value)+'</p>':'')+'</article>';
  }).join('');
  const summary=st.view==='media'&&result?(typeof result.externalWrites==='boolean'?'<p><strong>ახალი ფოტოების საცავი:</strong> '+(result.externalWrites?'დაცული ცალკე საცავი აქტიურია.':'ამ ეტაპზე მონაცემთა ბაზაა აქტიური.')+'</p>':'')+'<p>'+number(result.stats.count)+' ფოტო · '+s(size(result.stats.totalBytes))+' PNG</p><p>ადმინისტრაცია: '+s(size(result.stats.staffBytes))+' · გამყიდველები: '+s(size(result.stats.sellerBytes))+' · მონაცემთა ბაზის ზომა: '+s(size(result.stats.dbBytes))+'</p><p>მიბმის გარეშე: '+number(result.stats.unusedCount)+' · '+s(size(result.stats.unusedBytes))+'</p>':
   st.view==='health'&&result?'<p>ფოტოები: '+number(result.stats.images)+' · ცარიელი კატეგორიები: '+number(result.stats.empty)+' · ბრენდები: '+number(result.stats.brands)+'</p>':'';
  const description={media:'ნაჩვენებია გაზომილი ზომა და კატალოგში, მონახაზებსა თუ შეკვეთებში აღმოჩენილი მიბმები. არაფერი იშლება.',duplicates:'ჯგუფები სანახავია: ერთი და იგივე ნორმალიზებული სახელი, კოდი ან გამოსახულება არ ნიშნავს, რომ განცხადება ნამდვილად დუბლიკატია.',health:'მოწმდება კატალოგის PNG მისამართები, ჩართული კატეგორიების შიგთავსი და აქტიური პროდუქტების ბრენდები. გარე საიტებიდან მონაცემებს არ ვტვირთავთ.'}[st.view];
  node.innerHTML=nav(st)+'<h2>'+s(titles[st.view])+'</h2><p>'+s(description)+'</p>'+filters+summary+note(st.status)+(list||(!st.busy&&result?'<p>ჩანაწერი არ არის.</p>':''))+
   '<div class="se-ops-buttons">'+(st.offset?button('offset',Math.max(0,st.offset-35),'წინა გვერდი'):'')+(Number.isInteger(result?.next)?button('offset',result.next,'შემდეგი გვერდი'):'')+button('reload',1,'განახლება')+'</div>';
 }
 function showBatch(node,st){
  const preview=st.preview;
  const paths=v=>Array.isArray(v)?v.join(' → '):'';
  const changed=preview?'<section class="se-ops-preview" aria-label="ცვლილებების გადახედვა"><h3>რა შეიცვლება</h3><ul>'+preview.changes.map(x=>'<li><code>'+s(x.id)+'</code><p>'+s(x.before)+' → <b>'+s(x.after)+'</b></p>'+(x.beforeName&&x.beforeName!==x.before?'<small>'+s(x.beforeName)+' → '+s(x.afterName)+'</small>':'')+'</li>').join('')+'</ul>'+
   (preview.impacts.length?'<details><summary>შეიცვლება ასევე '+number(preview.impacts.length)+' პროდუქტის კატეგორიის წარწერა</summary><ul>'+preview.impacts.map(x=>'<li>'+s(x.title)+' <code>'+s(x.id)+'</code><p>'+s(paths(x.beforePath)||x.beforeLabel)+' → '+s(paths(x.afterPath)||x.afterLabel)+'</p></li>').join('')+'</ul></details>':'')+
   button('apply',1,'დაადასტურე შენახვა')+button('cancel',1,'გაუქმება')+'</section>':'';
  const candidates=st.candidates||[];
  const finder='<form class="se-ops-search" data-catalog-search><label>მოძებნე ID ან დასახელება<input type="search" name="term" maxlength="80" value="'+s(st.term||'')+'"></label><button class="btn btn-white" type="submit">მოძებნე ჩანაწერი</button></form>'+
   (st.candidates?(candidates.length?'<ul class="se-ops-candidates">'+candidates.map(x=>'<li><span>'+s(x.title)+' <code>'+s(x.id)+'</code></span>'+button('add',x.id,'სიაში ჩასმა')+'</li>').join('')+'</ul>':'<p>ჩანაწერი ვერ მოიძებნა.</p>'):'');
  node.innerHTML=nav(st)+'<h2>'+titles.batch+'</h2><p>ერთ ჯერზე მაქსიმუმ 20 პროდუქტის ან კატეგორიის დასახელება შეიცვლება. ფასი, მარაგი და გამოქვეყნების სტატუსი უცვლელია.</p>'+note(st.status)+
   (preview?changed:'<form data-catalog-batch><label>ჩანაწერის ტიპი <select name="entity"><option value="product"'+(st.entity==='product'?' selected':'')+'>პროდუქტი</option><option value="category"'+(st.entity==='category'?' selected':'')+'>კატეგორია</option></select></label><label>თითო ხაზზე: ID | ახალი დასახელება<textarea required maxlength="5900" name="rows" rows="7" placeholder="პროდუქტის-ID | ახალი სახელი">'+s(st.input)+'</textarea></label><button type="submit" class="btn btn-purple">ცვლილებების გადახედვა</button></form>'+finder);
  if(st.busy)node.querySelectorAll('button:not([data-catalog-view]),input,textarea,select').forEach(el=>{el.disabled=true;});
 }
 const show=(node,st)=>st.view==='batch'?showBatch(node,st):showReport(node,st);
 async function request(st,body){
  const query={userId:st.actor,...(!body?{view:st.view,filter:st.filter,offset:st.offset,...(st.view==='batch'?{entity:st.entity,term:st.term||''}:{})}:{})};
  const r=await fetch('/api/v1/admin/catalog-ops?'+new URLSearchParams(query),{
   credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  });
  const result=await r.json();if(!r.ok)throw Error(result.error||'catalog_ops_error');return result;
 }
 function stateFor(node,view='media',filter='all',offset=0){
  const next={actor:actor(),view,filter,offset,input:'',entity:'product'};states.set(node,next);return next;
 }
 async function load(node,st){
  if(st.view==='batch')return show(node,st);
  st.busy=true;st.status='იტვირთება…';show(node,st);
  try{st.result=await request(st);st.status='';}catch(error){st.status=messages[error.message]||'ანგარიში ვერ ჩაიტვირთა. სცადე ხელახლა.';}
  st.busy=false;if(active(node,st))show(node,st);
 }
 function mount(){
  for(const node of host.querySelectorAll(root)){
   if(!founder()){if(states.has(node)){states.delete(node);node.replaceChildren();}}
   else if(states.get(node)?.actor!==actor())void load(node,stateFor(node));
  }
 }
 new MutationObserver(mount).observe(host,{childList:true,subtree:true});mount();
 host.addEventListener('click',async e=>{
  const target=e.target.closest?.('[data-catalog-view],[data-catalog-filter],[data-catalog-offset],[data-catalog-reload],[data-catalog-apply],[data-catalog-cancel],[data-catalog-add]'),node=target?.closest(root),st=node&&states.get(node);
  if(!st||!active(node,st))return;
  const a=target.dataset;
  if(a.catalogView&&titles[a.catalogView])return void load(node,stateFor(node,a.catalogView));
  if(a.catalogFilter)return void load(node,stateFor(node,st.view,a.catalogFilter));
  if(a.catalogOffset||a.catalogReload)return void load(node,stateFor(node,st.view,st.filter,a.catalogOffset===undefined?st.offset:Number(a.catalogOffset)));
  if(st.busy)return;
  if(a.catalogAdd){
   const f=node.querySelector('[data-catalog-batch]'),row=st.candidates?.find(x=>x.id===a.catalogAdd);
   if(!f||!row)return;
   const field=f.elements.rows;
   if(!field.value.split(/\r?\n/).some(line=>line.split('|')[0].trim()===row.id)){
    field.value=(field.value.trim()?field.value.trim()+'\n':'')+row.id+' | '+row.title;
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
 host.addEventListener('change',e=>{
  const field=e.target.closest?.('[data-catalog-batch] select[name="entity"]'),node=field?.closest(root),st=node&&states.get(node);
  if(!st||!active(node,st))return;
  st.entity=field.value;st.candidates=null;node.querySelector('.se-ops-candidates')?.remove();
 });
 host.addEventListener('submit',async e=>{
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
  st.edits=lines.map(line=>{const sep=line.indexOf('|');return {id:sep<0?'':line.slice(0,sep).trim(),title:sep<0?'':line.slice(sep+1).trim()};});
  st.busy=true;st.status='გადამოწმება…';show(node,st);
  try{st.preview=await request(st,{action:'preview',entity:st.entity,edits:st.edits});st.status='';}
  catch(error){st.status=messages[error.message]||'გადახედვა ვერ მომზადდა.';}
  st.busy=false;if(active(node,st)){show(node,st);node.querySelector('[data-catalog-apply]')?.focus();}
 });
})();
