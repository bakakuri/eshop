(() => {
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe,route='business-reporting',endpoint='/api/v1/admin/business-reporting';
 const periods=[7,14,30,90],fields=[['opened','გახსნილი განხილვა'],['confirmed','შეთანხმებული'],['paid','ხელით დადასტურებული გადახდა'],['shipped','გაგზავნილი'],['delivered','ჩაბარებული']];
 const number=new Intl.NumberFormat('ka-GE',{maximumFractionDigits:0});
 const money=new Map(['GEL','EUR','GBP','USD'].map(c=>[c,new Intl.NumberFormat('ka-GE',{style:'currency',currency:c})]));
 const date=/^\d{4}-\d{2}-\d{2}$/;
 let model=null,scheduled=false;
 const founder=()=>api.state.publicFounder===true&&api.state.localRole==='admin'&&api.state.localUserId;
 const routeActive=()=>location.hash.replace(/^#\/?/,'').split('?')[0]===route;
 const live=c=>c===model&&routeActive()&&c.actor===founder();
 const integer=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:0;
 const display=v=>number.format(integer(v));
 function monetary(row){
  const n=money.get(row.currency);
  return n&&/^\d+(?:\.\d{1,2})?$/.test(String(row.amount))?n.format(String(row.amount)):'—';
 }
 function shell(body){
  return '<main class="screen has-nav se-business-page se-business-report">'+api.referenceCompactHeading('ბიზნესის ანალიტიკა','admin-dashboard')+body+'</main>';
 }
 function page(){
  if(window.ShopEasyAccountLoading)return shell('<p role="status">ანგარიში მოწმდება…</p>');
  const actor=founder();
  if(!actor)return shell('<section class="se-business-card"><h2>წვდომა შეზღუდულია</h2><p>ანგარიშგებას მხოლოდ დამფუძნებელი ნახავს.</p></section>');
  if(model?.actor!==actor){model?.abort?.abort();model={actor,days:30,data:null,loading:false,error:false};}
  if(!model.requested&&!scheduled){
   scheduled=true;queueMicrotask(()=>{scheduled=false;if(model&&live(model)&&!model.requested)void load(model);});
  }
  return shell('<section class="se-business-card"><h2>შეკვეთები, კამპანიები და მარაგი</h2>'+
   '<p>დათვლა ეფუძნება საიტზე დაფიქსირებულ მოვლენებს. თანხები ონლაინ გადარიცხვას ან გასატან ბალანსს არ ნიშნავს.</p>'+
   '<div class="se-business-actions"><label>საანგარიშო პერიოდი <select data-business-report-period>'+
   periods.map(n=>'<option value="'+n+'"'+(n===model.days?' selected':'')+'>ბოლო '+n+' დღე</option>').join('')+
   '</select></label><button class="btn btn-white" type="button" data-business-report-refresh>განახლება</button></div></section>'+
   '<div data-business-report-content>'+content(model)+'</div>');
 }
 function table(headers,rows,label){
  return '<div class="se-business-table" tabindex="0" role="region" aria-label="'+s(label)+'"><table><thead><tr>'+
   headers.map(h=>'<th scope="col">'+s(h)+'</th>').join('')+'</tr></thead><tbody>'+
   rows.map(row=>'<tr>'+row.map((v,i)=>i===0?'<th scope="row">'+s(v)+'</th>':'<td>'+s(v)+'</td>').join('')+'</tr>').join('')+
   '</tbody></table></div>';
 }
 function content(c){
  if(c.loading)return '<p role="status" class="se-business-card">ანგარიშგება იტვირთება…</p>';
  if(c.error)return '<p role="alert" class="se-business-card">ანგარიშგება ვერ ჩაიტვირთა. სცადე განახლება.</p>';
  const d=c.data;
  if(!d)return '<p role="status" class="se-business-card">ანგარიშგება მზადდება…</p>';
  const daily=d.daily;
  const amountRows=d.amounts.map(r=>[r.currency,display(r.orders),monetary(r)]);
  const catalogRows=d.catalog.map(r=>[r.title,display(r.listings),display(r.outOfStock)]);
  const stats=fields.map(([id,label])=>[label,daily.reduce((total,row)=>total+integer(row[id]),0)]);
  return '<p class="se-business-date">'+s(d.from)+' – '+s(d.through)+' · UTC</p>'+
   '<dl class="se-business-kpis">'+stats.map(([label,value])=>'<div><dt>'+s(label)+'</dt><dd>'+display(value)+'</dd></div>').join('')+'</dl>'+
   '<div class="se-business-grid"><section class="se-business-card"><h2>დაფიქსირებული გადახდები</h2>'+
   '<p>ჯამში შედის შეთანხმებული მიწოდება. ვალუტები ცალ-ცალკე ჩანს, დაბრუნებები არ გამოიქვითება. ეს არ არის ბანკის ამონაწერი.</p>'+
   (amountRows.length?table(['ვალუტა','შეკვეთა','დაფიქსირებული ჯამი'],amountRows,'დაფიქსირებული გადახდები'):'<p>ამ პერიოდში ჯამიანი ჩანაწერი არ არის.</p>')+
   (integer(d.paymentsWithoutTotal)?'<p>თანხის გარეშე დადასტურებული: '+display(d.paymentsWithoutTotal)+'</p>':'')+'</section>'+
   '<section class="se-business-card"><h2>ვიტრინის კამპანიები</h2><dl class="se-business-kpis">'+
   '<div><dt>პროდუქტის გახსნა</dt><dd>'+display(d.campaign.opens)+'</dd></div>'+
   '<div><dt>ახალი განხილვები</dt><dd>'+display(d.campaign.chats)+'</dd></div></dl>'+
   '<p>ეს მოვლენების რაოდენობაა და არა უნიკალური მომხმარებლების რიცხვი.</p></section></div>'+
   '<section class="se-business-card"><h2>საჯარო კატალოგი დღეს</h2><p>მარაგი პროდუქტის დონეზეა ნაჩვენები; სატესტო საქონელი გამოტოვებულია.</p>'+
   (catalogRows.length?table(['კატეგორია','განცხადება','მარაგის გარეშე'],catalogRows,'კატალოგისა და მარაგის ჩანაწერები'):'<p>საჯარო კატალოგში შესაბამისი ჩანაწერი არ არის.</p>')+'</section>'+
   '<section class="se-business-card"><h2>დღიური ანგარიში</h2><p>თითოეული ეტაპი ითვლება იმ დღეს, როდესაც დაფიქსირდა. ცხრილი ერთი და იმავე შეკვეთების ჯგუფს არ მიუყვება.</p>'+
   '<div class="se-business-actions"><button class="btn btn-white" type="button" data-business-report-csv>CSV ჩამოტვირთვა</button></div>'+
   table(['თარიღი',...fields.map(row=>row[1])],[...daily].reverse().map(r=>[r.day,...fields.map(([k])=>display(r[k]))]),'შეკვეთების დღიური ანგარიში')+'</section>';
 }
 function paint(c){
  if(!live(c))return;
  const node=document.querySelector('[data-business-report-content]');
  if(node)node.innerHTML=content(c);
 }
 async function load(c){
  if(!live(c))return;
  c.abort?.abort();
  const controller=new AbortController();c.abort=controller;
  c.requested=true;c.loading=true;c.error=false;paint(c);
  const timeout=setTimeout(()=>controller.abort(),12000),days=c.days;
  try{
   const r=await fetch(endpoint+'?days='+days,{credentials:'same-origin',cache:'no-store',signal:controller.signal});
   if(!r.ok)throw Error('report_unavailable');
   const d=await r.json();
   if(!d||!date.test(d.from)||!date.test(d.through)||!Array.isArray(d.daily)||d.daily.length!==days||
    d.daily.some(row=>!date.test(row?.day))||!Array.isArray(d.amounts)||!Array.isArray(d.catalog)||!d.campaign)throw Error('report_invalid');
   if(live(c)&&c.abort===controller)c.data=d;
  }catch{if(live(c)&&c.abort===controller){c.error=true;c.data=null;}}
  finally{clearTimeout(timeout);if(live(c)&&c.abort===controller){c.abort=null;c.loading=false;paint(c);}}
 }
 function download(c){
  if(!live(c)||!c.data||c.loading)return;
  const csv=['date,'+fields.map(([key])=>key).join(','),...c.data.daily.map(r=>[r.day,...fields.map(([key])=>integer(r[key]))].join(','))].join('\r\n')+'\r\n';
  const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='easyshop-order-events-'+c.data.from+'-'+c.data.through+'.csv';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 api.views[route]=page;
 document.addEventListener('change',e=>{
  if(!e.target.matches?.('[data-business-report-period]')||!model||!live(model))return;
  const days=Number(e.target.value);if(!periods.includes(days))return;
  model.days=days;model.data=null;void load(model);
 });
 document.addEventListener('click',e=>{
  if(!model||!live(model))return;
  if(e.target.closest?.('[data-business-report-refresh]'))void load(model);
  if(e.target.closest?.('[data-business-report-csv]'))download(model);
 });
 function reset(){model?.abort?.abort();model=null;}
 window.addEventListener('hashchange',()=>{if(!routeActive())reset();});
 window.addEventListener('eshop-account-changed',reset);
})();
