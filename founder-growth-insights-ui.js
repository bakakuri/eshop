(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const s=api.safe, url='/api/v1/admin/growth-insights';
 const kinds={all:'ყველა',price:'ფასი',category:'კატეგორია',product_category:'პროდუქტის კატეგორია',banner:'ბანერი',access:'წვდომა'};
 const verbs={insert:'დამატება',update:'ცვლილება',delete:'წაშლა',rollback:'დაბრუნება'};
 const labels={role:'როლი',blocked:'დაბლოკილია',founder:'დამაარსებელი',price:'ფასი',currency:'ვალუტა',compareAt:'შედარების ფასი',title:'სათაური',enabled:'ჩართულია',position:'რიგი',parentId:'მშობელი',rootId:'მთავარი კატეგორია',categoryId:'კატეგორია',eyebrow:'ზედა ტექსტი',description:'აღწერა',body:'აღწერა',placement:'განთავსება',image_hash:'ფოტოს კოდი',starts_at:'დაწყება',ends_at:'დასრულება',cta:'ღილაკის ტექსტი',badge:'ნიშანი',theme:'დიზაინი',actionType:'მოქმედების ტიპი',startsAt:'დაწყება',endsAt:'დასრულება'};
 const names={admin:'ადმინისტრატორი',catalog_manager:'კატალოგის მმართველი',order_manager:'შეკვეთების მმართველი',customer:'მომხმარებელი'};
 const count=new Intl.NumberFormat('ka-GE');
 const when=v=>{const d=new Date(v);return v&&Number.isFinite(d.getTime())?d.toLocaleString('ka-GE'):'';};
 const esc=v=>s(String(v??''));
 let active=null;
 const stateKey=()=>window.ShopEasyPublicStore&&api.state.publicFounder===true&&api.state.localUserId&&['admin-audit','admin-dashboard'].includes(api.state.page)?api.state.localUserId+':'+api.state.page:'';
 function formatted(value,key){
  if(value===undefined||value===null||value==='')return 'არ იყო';
  if(typeof value==='boolean')return value?'კი':'არა';
  if(key==='role')return names[value]||value;
  if(key==='placement')return value==='seller'?'გამყიდველის გვერდი':value;
  if(['startsAt','endsAt','starts_at','ends_at'].includes(key))return when(value)||'—';
  return String(value);
 }
 function stageList(d){
  const stages=[['open','ნახა პროდუქტი'],['cart','შემდეგ დაამატა კალათაში'],['chat','შემდეგ გახსნა ყიდვის ჩატი'],['confirmed','ორივე მხარემ დაადასტურა პირობები']];
  return '<ol class="se-sales-steps">'+stages.map(([k,L],i)=>{
   const v=Number(d[k])||0,prev=i?Number(d[stages[i-1][0]])||0:v;
   return '<li><span>'+L+'</span><strong>'+count.format(v)+'</strong>'+(i&&prev?'<small>'+esc(Math.round(100*v/prev))+'% წინა საფეხურიდან</small>':'')+'</li>';
  }).join('')+'</ol><p>აღრიცხვის დასაწყისი: '+esc(when(d.since))+'</p>';
 }
 function journal(d){
  if(!d.entries.length)return '<p>ამ ფილტრით ცვლილებები არ მოიძებნა.</p>';
  return '<ol class="se-admin-change-items">'+d.entries.map(x=>{
   const a=x.before||{},b=x.after||{},keys=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>a[k]!==b[k]);
   return '<li><strong>'+esc(kinds[x.entity])+' · '+esc(verbs[x.operation])+'</strong><time>'+esc(when(x.changedAt))+'</time>'+
   '<p>'+esc(x.actorName||'ყოფილი ანგარიში')+' · '+esc(names[x.actorRole]||x.actorRole)+' · '+esc(x.target)+'</p>'+
   (keys.length?'<dl>'+keys.map(k=>'<div><dt>'+esc(labels[k]||k)+'</dt><dd><del>'+esc(formatted(a[k],k))+'</del> → <ins>'+esc(formatted(b[k],k))+'</ins></dd></div>').join('')+'</dl>':'<p>დამატებითი ცვლილების დეტალები შენახული არ არის.</p>')+'</li>';
  }).join('')+'</ol>'+(d.next?'<button type="button" class="btn btn-white" data-growth-older>წინა ცვლილებები</button>':'');
 }
 function draw(ctx){
  const node=document.querySelector('[data-founder-growth]');
  if(!node||ctx!==active||stateKey()!==ctx.key)return;
  const view=ctx.view,funnel=view==='funnel';
  node.innerHTML='<h2>'+(funnel?'გაყიდვების გზა':'ცვლილებების ჟურნალი')+'</h2>'+
   (funnel?'<p>დათვლილია სისტემაში შესული მყიდველისა და პროდუქტის უნიკალური წყვილები. შემდეგი საფეხური ითვლება მხოლოდ იმავე პროდუქტზე თანმიმდევრული მოქმედებისას. სტუმრების ქცევა არ ითვლება.</p>'+
    '<label>პერიოდი <select data-growth-filter aria-label="გაყიდვების პერიოდი">'+[7,14,30].map(n=>'<option value="'+n+'"'+(n===ctx.days?' selected':'')+'>'+n+' დღე</option>').join('')+'</select></label>':
    '<p>აქ ჩანს ფასის, კატეგორიის, ბანერებისა და წვდომის ცვლილებები. ადრინდელი ცვლილებების დეტალები ხელმისაწვდომია მხოლოდ იქ, სადაც უკვე ინახებოდა.</p>'+
    '<label>ცვლილების ტიპი <select data-growth-filter aria-label="ცვლილების ტიპი">'+Object.entries(kinds).map(([v,n])=>'<option value="'+v+'"'+(v===ctx.kind?' selected':'')+'>'+n+'</option>').join('')+'</select></label>')+
   (ctx.error?'<p role="alert">მონაცემები ვერ ჩაიტვირთა. <button class="btn btn-white" type="button" data-growth-retry>ხელახლა ცდა</button></p>':
    !ctx.data?'<p role="status">იტვირთება…</p>':funnel?stageList(ctx.data):journal(ctx.data));
 }
 async function load(ctx,next){
  if(ctx.request)ctx.request.abort();
  const controller=ctx.request=new AbortController();
  const q=new URLSearchParams({view:ctx.view});
  if(ctx.view==='funnel')q.set('days',ctx.days);
  else {q.set('kind',ctx.kind);if(next){q.set('before',next.at);q.set('key',next.key);}}
  ctx.error=false;
  try{
   const r=await fetch(url+'?'+q,{cache:'no-store',credentials:'same-origin',signal:controller.signal});
   if(!r.ok)throw Error('load');
   const d=await r.json();if(ctx!==active||ctx.request!==controller||stateKey()!==ctx.key)return;
   ctx.data=next?{...d,entries:[...ctx.data.entries,...d.entries]}:d;
  }catch{if(ctx!==active||ctx.request!==controller||controller.signal.aborted)return;ctx.error=true;}
  finally{if(ctx.request===controller){ctx.request=null;draw(ctx);}}
 }
 function render(){
  const key=stateKey(),node=document.querySelector('[data-founder-growth]');
  if(active?.key!==key){active?.request?.abort();active=null;}
  if(!key||!node||node.dataset.growthReady===key)return;
  node.dataset.growthReady=key;
  if(!active){active={key,view:node.dataset.founderGrowth,days:14,kind:'all',data:null};void load(active);}
  draw(active);
 }
 let queued=false;
 const schedule=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;render();});};
 const app=document.getElementById('app');if(app)new MutationObserver(schedule).observe(app,{childList:true,subtree:true});
 document.addEventListener('change',e=>{
  if(!e.target.matches?.('[data-growth-filter]')||active?.key!==stateKey())return;
  if(active.view==='funnel')active.days=Number(e.target.value);
  else active.kind=e.target.value;
  active.data=null;void load(active);draw(active);
 });
 document.addEventListener('click',e=>{
  if(!active||active.key!==stateKey())return;
  if(e.target.closest?.('[data-growth-older]')&&active.data?.next&&!active.request)void load(active,active.data.next);
  if(e.target.closest?.('[data-growth-retry]'))void load(active);
 });
 schedule();
})();
