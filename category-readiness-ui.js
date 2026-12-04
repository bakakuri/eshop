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
 function closeInline(state,restoreFocus=false){
  if(!state?.inline)return;
  const {slot,trigger}=state.inline;
  slot.hidden=true;slot.replaceChildren();trigger.setAttribute('aria-expanded','false');
  if(restoreFocus&&trigger.isConnected)trigger.focus();
  state.inline=null;state.preview=null;
 }
 function showInline(state,status='',focus=false){
  const entry=state?.inline;if(!entry?.slot.isConnected)return;
  const {slot,trigger,id}=entry,chosen=state.categories?.find(row=>row.id===id);
  slot.hidden=false;trigger.setAttribute('aria-expanded','true');
  state.preview=chosen&&!chosen.enabled&&chosen.count>0?id:null;
  const note=state.failed?'კატეგორიის მდგომარეობა ვერ შემოწმდა. ხელახლა სცადე.':
   !state.categories?'კატეგორია მოწმდება…':
   !chosen?'კატეგორია ვერ მოიძებნა. განაახლე სია.':
   chosen.enabled?'კატეგორია უკვე ჩართულია.':
   chosen.count<1?'ჩართვისთვის საჭიროა მინიმუმ ერთი ყიდვადი პროდუქტი მარაგში, დამტკიცებული მაღაზიიდან.':
   'ჩართვის შემდეგ კატეგორია საჯარო გახდება. ახლა ყიდვადია '+chosen.count+' პროდუქტი.';
  const actions=(state.preview?button('publish','დაადასტურე ჩართვა',id):state.failed?button('inline-retry','ხელახლა ცდა',id):'')+
   button('inline-close',state.preview?'გაუქმება':'დახურვა');
  slot.innerHTML=(chosen?'<h3>'+esc(chosen.title)+'</h3>':'')+'<p role="status">'+esc(status?status+' '+note:note)+'</p><div class="se-readiness-steps">'+actions+'</div>';
  if(focus)slot.querySelector('[data-readiness-action=publish],[data-readiness-action=inline-retry],[data-readiness-action=inline-close]')?.focus();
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
  const reviewing=!state.inline&&state.preview&&rows.find(r=>r.id===state.preview);
  el.innerHTML='<section class="se-chat-record" aria-label="კატეგორიების მზაობა"><h2>კატეგორიების მზაობა</h2>'+
   '<p>დათვლილია რეალური, მარაგში არსებული პროდუქტები დამტკიცებული მაღაზიებიდან. გამორთულ მთავარ კატეგორიაზე ჩანს, რამდენი პროდუქტი გამოჩნდება მისი გახსნის შემდეგ. გამორთული ქვეკატეგორიები არ ითვლება.</p>'+
   '<p role="status">'+esc(status)+'</p>'+
   (reviewing?'<section class="se-chat-record" aria-label="გამოქვეყნების გადახედვა"><h3>'+esc(reviewing.title)+'</h3>'+
    '<p>გამოქვეყნების შემდეგ ეს კატეგორია საჯარო გახდება. ახლა ყიდვადია '+esc(reviewing.count)+' პროდუქტი. მარაგი კიდევ ერთხელ გადამოწმდება.</p>'+
    button('publish','დაადასტურე გამოქვეყნება',reviewing.id)+button('cancel','გაუქმება')+'</section>':'')+
   (rows.length?'<details'+(state.open?' open':'')+'><summary>ყველა ძირითადი კატეგორია · '+esc(rows.length)+' · ცარიელი: '+esc(rows.filter(row=>row.count===0).length)+'</summary>'+rows.map(line).join('')+'</details>':'<p>ძირითადი კატეგორიები არ მოიძებნა.</p>')+
   button('refresh','განახლება')+'</section>';
 }
 async function load(el,status='',open=false,entry=null){
  if(!isFounder())return;
  const account=actor(),state={open,account,inline:entry};seen.set(el,state);
  el.innerHTML='<p role="status">კატეგორიების მზაობა იტვირთება…</p>';
  if(entry)showInline(state);
  try{
   const result=await request(account);
   if(!Array.isArray(result.categories))throw Error('category_readiness_unavailable');
   state.categories=result.categories;
   if(active(el,account,state)){show(el,state,status);showInline(state,status,true);}
  }catch{
   if(active(el,account,state)){
    state.failed=true;
    el.innerHTML='<p role="status">'+esc(status||'კატეგორიების მზაობა ვერ ჩაიტვირთა.')+'</p>'+button('refresh','ხელახლა ცდა');
    showInline(state,status,true);
   }
  }
 }
 function mount(){
  for(const el of host.querySelectorAll(root)){
   if(!isFounder()){if(seen.has(el)){closeInline(seen.get(el));seen.delete(el);el.replaceChildren();}}
   else if(seen.get(el)?.account!==actor())void load(el);
  }
 }
 new MutationObserver(mount).observe(host,{childList:true,subtree:true});mount();
 host.addEventListener('click',async event=>{
  const external=event.target.closest?.('[data-readiness-entry]');
  const btn=event.target.closest?.('[data-readiness-action]');
  const inline=btn?.closest('[data-readiness-inline]');
  const el=external||inline?host.querySelector(root):btn?.closest(root);
  if(!el||!isFounder())return;
  const state=seen.get(el),account=actor();
  if(!state||!active(el,account,state)||state.busy)return;
  if(external){
   const slot=external.closest('[data-readiness-row]')?.querySelector('[data-readiness-inline]');
   const id=external.dataset.readinessEntry;
   if(!slot||!id)return;
   if(state.inline?.slot===slot){closeInline(state);return;}
   closeInline(state);
   state.inline={id,slot,trigger:external};
   if(state.categories){state.open=Boolean(el.querySelector('details')?.open);show(el,state);}
   showInline(state,'',!!state.categories||state.failed);
   return;
  }
  if(inline&&state.inline?.slot!==inline)return;
  const action=btn.dataset.readinessAction,id=btn.dataset.category;
  if(action==='inline-close'){closeInline(state,true);return;}
  if(action==='inline-retry')return void load(el,'',state.open,state.inline);
  if(action==='refresh')return void load(el,'',Boolean(el.querySelector('details')?.open),state.inline);
  if(action==='cancel'){state.preview=null;show(el,state);return;}
  const chosen=state.categories?.find(row=>row.id===id);
  if(!chosen||chosen.enabled||chosen.count<1)return;
  if(action==='preview'){closeInline(state);state.open=true;state.preview=id;show(el,state);el.querySelector('[data-readiness-action="publish"]')?.focus();return;}
  if(action!=='publish'||state.preview!==id||(!inline&&state.inline))return;
  state.busy=true;
  el.querySelectorAll('button').forEach(button=>{button.disabled=true;});
  inline?.querySelectorAll('button').forEach(button=>{button.disabled=true;});
  let response;
  try{
   response=await request(account,{categoryId:id,confirm:true,previewToken:chosen.previewToken});
   if(response.category?.id!==id||response.category.enabled!==true)throw Error('category_readiness_unavailable');
  }
  catch(error){
   if(active(el,account,state))await load(el,messages[error.message]||'ვერ დადასტურდა, გამოქვეყნდა თუ არა კატეგორია. გადაამოწმე სტატუსი.',true,state.inline);
   return;
  }
  if(!isFounder()||actor()!==account)return;
  const status=response.category.title+' გამოქვეყნდა.';
  api.toast(status);
  if(active(el,account,state)){closeInline(state);await load(el,status,true);}
  if(isFounder()&&actor()===account)window.dispatchEvent(new CustomEvent('shopeasy:category-published',{detail:{id}}));
 });
})();
