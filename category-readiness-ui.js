(()=>{'use strict';
 const api=window.ShopEasyStudio,host=document.getElementById('app');
 if(!api||!host||window.ShopEasyPublicStore!==true)return;
 const root='[data-founder-category-readiness]',endpoint='/api/v1/admin/category-readiness';
 const seen=new WeakMap(),esc=api.safe,actor=()=>api.state.localUserId;
 const isFounder=()=>api.state.publicFounder===true&&api.state.localRole==='admin'&&!!actor();
 const active=(node,account,state)=>node.isConnected&&isFounder()&&actor()===account&&seen.get(node)===state;
 const messages={
  category_readiness_changed:'სია შეიცვალა. გადაამოწმე ახალი მონაცემები და შემდეგ დაადასტურე.',
  category_readiness_empty:'ყიდვადი პროდუქტი აღარ არის. კატეგორია არ გამოქვეყნებულა.',
  category_readiness_already_enabled:'კატეგორია უკვე გამოქვეყნებულია.',
  category_readiness_not_found:'კატეგორია აღარ არსებობს.',
  founder_required:'გამოქვეყნება მხოლოდ დამაარსებელს შეუძლია.'
 };
 const button=(action,label,id='')=>'<button type="button" class="se-chat-button soft" data-readiness-action="'+action+'"'+(id?' data-category="'+esc(id)+'"':'')+'>'+label+'</button>';
 async function request(account,body){
  const res=await fetch(endpoint+'?'+new URLSearchParams({userId:account}),{
   credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  });
  const result=await res.json();
  if(!res.ok)throw Error(result.error||'category_readiness_unavailable');
  return result;
 }
 function show(el,state,status=''){
  const rows=state.categories||[];
  const line=row=>{
   const note=row.count===0?(row.enabled?'ცარიელია · გამოქვეყნებული':'ცარიელია · გამოუქვეყნებელი'):
    (row.enabled?'გამოქვეყნებული':'გამოსაქვეყნებლად მზადაა');
   return '<div class="p4-setting-row"><div><strong>'+esc(row.title)+'</strong><br><span>'+esc(note)+
    ' · ყიდვადი პროდუქტები: '+esc(row.count)+'</span></div>'+
    (!row.enabled&&row.count>0?button('preview','გადახედვა',row.id):'')+'</div>';
  };
  const reviewing=state.preview&&rows.find(r=>r.id===state.preview);
  el.innerHTML='<section class="se-chat-record" aria-label="კატეგორიების მზაობა"><h2>კატეგორიების მზაობა</h2>'+
   '<p>დათვლილია რეალური, მარაგში არსებული პროდუქტები დამტკიცებული მაღაზიებიდან. გამორთულ მთავარ კატეგორიაზე ჩანს, რამდენი პროდუქტი გამოჩნდება მისი გახსნის შემდეგ. გამორთული ქვეკატეგორიები არ ითვლება.</p>'+
   '<p role="status">'+esc(status)+'</p>'+
   (reviewing?'<section class="se-chat-record" aria-label="გამოქვეყნების გადახედვა"><h3>'+esc(reviewing.title)+'</h3>'+
    '<p>გამოქვეყნების შემდეგ ეს კატეგორია საჯარო გახდება. ახლა ყიდვადია '+esc(reviewing.count)+' პროდუქტი. მარაგი კიდევ ერთხელ გადამოწმდება.</p>'+
    button('publish','დაადასტურე გამოქვეყნება',reviewing.id)+button('cancel','გაუქმება')+'</section>':'')+
   (rows.length?'<details'+(state.open?' open':'')+'><summary>ყველა ძირითადი კატეგორია · '+esc(rows.length)+' · ცარიელი: '+esc(rows.filter(row=>row.count===0).length)+'</summary>'+rows.map(line).join('')+'</details>':'<p>ძირითადი კატეგორიები არ მოიძებნა.</p>')+
   button('refresh','განახლება')+'</section>';
 }
 async function load(el,status='',open=false){
  if(!isFounder())return;
  const account=actor(),state={open,account};seen.set(el,state);
  el.innerHTML='<p role="status">კატეგორიების მზაობა იტვირთება…</p>';
  try{
   state.categories=(await request(account)).categories;
   if(active(el,account,state))show(el,state,status);
  }catch{
   if(active(el,account,state))el.innerHTML='<p role="status">'+esc(status||'კატეგორიების მზაობა ვერ ჩაიტვირთა.')+'</p>'+button('refresh','ხელახლა ცდა');
  }
 }
 function mount(){
  for(const el of host.querySelectorAll(root)){
   if(!isFounder()){if(seen.has(el)){seen.delete(el);el.replaceChildren();}}
   else if(seen.get(el)?.account!==actor())void load(el);
  }
 }
 new MutationObserver(mount).observe(host,{childList:true,subtree:true});mount();
 host.addEventListener('click',async event=>{
  const btn=event.target.closest?.('[data-readiness-action]'),el=btn?.closest(root);
  if(!el||!isFounder())return;
  const state=seen.get(el),account=actor();
  if(!state||!active(el,account,state)||state.busy)return;
  const action=btn.dataset.readinessAction,id=btn.dataset.category;
  if(action==='refresh')return void load(el,'',Boolean(el.querySelector('details')?.open));
  if(action==='cancel'){state.preview=null;show(el,state);return;}
  const chosen=state.categories?.find(row=>row.id===id);
  if(!chosen||chosen.enabled||chosen.count<1)return;
  if(action==='preview'){state.open=true;state.preview=id;show(el,state);el.querySelector('[data-readiness-action="publish"]')?.focus();return;}
  if(action!=='publish'||state.preview!==id)return;
  state.busy=true;
  el.querySelectorAll('button').forEach(button=>{button.disabled=true;});
  let response;
  try{response=await request(account,{categoryId:id,confirm:true,previewToken:chosen.previewToken});}
  catch(error){
   if(active(el,account,state))await load(el,messages[error.message]||'ვერ დადასტურდა, გამოქვეყნდა თუ არა კატეგორია. გადაამოწმე სტატუსი.',true);
   return;
  }
  if(active(el,account,state)){
   const status=response.category.title+' გამოქვეყნდა.';
   api.toast(status);
   await load(el,status,true);
   window.dispatchEvent(new CustomEvent('shopeasy:category-published',{detail:{id}}));
  }
 });
})();
