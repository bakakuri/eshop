(()=>{
'use strict';
const api=window.ShopEasyStudio;if(!api||window.ShopEasyPublicStore)return;
const s=api.safe, cash=v=>{const n=BigInt(v||0),a=n<0n?-n:n;return (n<0n?'-':'')+'£'+String(a/100n)+'.'+String(a%100n).padStart(2,'0');};
const today=()=>new Date().toISOString().slice(0,10),past=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
let from=past(29),to=today(),data=null,busy=false,error='',epoch=0;
const btn=(t,a)=>'<button type="button" class="btn btn-white" style="min-height:44px" data-act="'+s(a)+'">'+s(t)+'</button>';
const row=(t,d)=>'<div class="p4-setting-row"><div style="min-width:0;overflow-wrap:anywhere"><b>'+s(t)+'</b><small>'+s(d)+'</small></div></div>';
const section=(t,b)=>'<div class="p4-section"><h2>'+s(t)+'</h2></div><div class="p4-white-list">'+(b||'<p style="padding:12px">ჩანაწერები არ არის.</p>')+'</div>';
const labelMap={placed:'შექმნილი შეკვეთები',cancelled:'გაუქმებული',delivered:'მიწოდებული',buyers:'მყიდველები',order_value:'შეკვეთების ღირებულება',discounts:'ფასდაკლებები',captured:'სატესტო გადახდები',refunded:'სატესტო დაბრუნებები',net:'წმინდა სატესტო თანხა',platform:'პლატფორმის წილი',sellers:'გამყიდველების წილი',commission:'საკომისიო',products:'პროდუქტები',on_hand:'სრული მარაგი',reserved:'დაჯავშნილი',available:'ხელმისაწვდომი',out_of_stock:'ამოწურული',low_stock:'მცირე მარაგი (1–5)',unverified:'დაუდასტურებელი მარაგი',active_accounts:'აქტიური ანგარიშები',login_accounts:'შესული ანგარიშები',quote_accounts:'Checkout ანგარიშები',converted_accounts:'შეკვეთამდე მისული',registrations:'რეგისტრაციები'};
function metrics(obj,money=[]){return Object.entries(obj).filter(([k])=>k!=='conversion_percent').map(([k,v])=>row(labelMap[k]||k,money.includes(k)?cash(v):String(v))).join('');}
function chart(rows,keys,title,money=false){
 const max=Math.max(1,...rows.flatMap(r=>keys.map(k=>Math.abs(Number(r[k])||0))));
 const colors={placed:'#8050b5',captured:'#8050b5',refunded:'#b45c18',commission:'#8050b5',net:'#8050b5'};
 const legend=keys.map(k=>'<span style="display:inline-block;margin:4px;color:#33213f">'+s(labelMap[k])+'</span>').join(' · ');
 return section(title,'<div style="padding:12px;background:#fff9ed;color:#33213f"><p>'+legend+'</p><div style="max-height:300px;overflow:auto">'+rows.map(r=>'<div style="margin:8px 0"><small>'+s(r.day)+'</small>'+keys.map(k=>{const n=Number(r[k])||0,w=Math.min(100,Math.abs(n)*100/max);return '<div style="display:flex;align-items:center;gap:6px"><div style="flex:1;background:#e9dfed;height:12px;border-radius:4px;overflow:hidden"><div style="width:'+w+'%;height:100%;background:'+ (n<0?'#b45c18':colors[k]||'#8050b5')+'"></div></div><small style="min-width:75px;text-align:right" title="'+s(labelMap[k])+'">'+s(money?cash(r[k]):r[k])+'</small></div>';}).join('')+'</div>').join('')+'</div></div>');
}
async function load(){
 if(busy||!api.state.localUserId||api.state.localRole!=='admin')return;busy=true;const e=epoch,uid=api.state.localUserId;
 try{const r=await fetch('/api/v1/admin/analytics?'+new URLSearchParams({userId:uid,from,to}),{cache:'no-store',credentials:'same-origin'});const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');if(e!==epoch||uid!==api.state.localUserId)return;data=d;error='';}
 catch(err){if(e===epoch){error=err.message;data=null;api.toast('ანგარიში ვერ ჩაიტვირთა: '+error);}}
 finally{if(e===epoch){busy=false;if(api.state.page==='admin-analytics')api.render();}}
}
function shell(b){return api.p4Page('ანალიტიკა და ანგარიშები','PostgreSQL · ლოკალური მონაცემები','ANALYTICS / LOCAL',b,{admin:true});}
function view(){
 if(!api.state.localUserId)return shell('<p>შედი ადმინისტრატორის ანგარიშში.</p>'+btn('შესვლა','route:login'));
 if(api.state.localRole!=='admin')return '<main class="screen"><p>წვდომა შეზღუდულია</p></main>';
 if(!data&&!busy&&!error)queueMicrotask(load);
 const filters='<form id="localAnalyticsFilter" class="p4-white-list" style="padding:12px;display:grid;gap:8px"><label class="phase-label">დაწყება (UTC)<input type="date" name="from" class="phase-input" value="'+s(from)+'" required></label><label class="phase-label">დასრულება (UTC)<input type="date" name="to" class="phase-input" value="'+s(to)+'" required></label><button class="btn btn-purple btn-full" type="submit" style="min-height:44px">ფილტრაცია</button></form><div style="display:flex;flex-wrap:wrap;gap:6px">'+btn('7 დღე','local-analytics-period:7')+btn('30 დღე','local-analytics-period:30')+btn('90 დღე','local-analytics-period:90')+btn('განახლება','local-analytics-refresh')+btn('ადმინისტრაცია','route:admin-dashboard')+'</div>';
 if(!data)return shell(filters+'<p role="status">'+s(error||'იტვირთება…')+'</p>');
 const d=data,conversion=d.activity.conversion_percent;
 return shell(filters+'<p>'+s(d.period.from)+' — '+s(d.period.to)+' (UTC) · სატესტო ფინანსები, არა რეალური შემოსავალი.</p>'+
 section('შეკვეთები',metrics(d.orders,['order_value','discounts']))+
 section('ფინანსები',metrics(d.finance,Object.keys(d.finance)))+
 chart(d.daily,['placed'],'შეკვეთების დინამიკა')+chart(d.daily,['captured','refunded'],'გადახდები და დაბრუნებები',true)+chart(d.daily,['commission'],'წმინდა საკომისიო',true)+
 section('მომხმარებელთა აქტივობა და კონვერსია',metrics(d.activity)+row('Checkout კონვერსია',conversion===null?'მონაცემები არ არის':conversion+'%')+'<p>ავტორიზებული ანგარიშები, რომლებმაც მიიღეს ფასი და შემდეგ შექმნეს შეკვეთა ამავე პერიოდში. სტუმრები არ ითვლება. აქტივობის აღრიცხვა დაიწყო '+s(new Date(d.coverage_started_at).toLocaleString('ka-GE'))+'.</p>')+
 chart(d.activityDaily,['active_accounts','quote_accounts'],'აქტივობის ყოველდღიური დინამიკა')+
 section('პოპულარული პროდუქტები (Top 100)',d.products.map(p=>row(p.title,p.units+' ცალი · '+p.orders+' შეკვეთა · '+cash(p.gross_pence))).join(''))+
 section('მარაგი — მიმდინარე მდგომარეობა',metrics(d.inventorySummary)+d.inventory.slice(0,100).map(p=>row(p.title,'სრული '+p.on_hand+' · დაჯავშნილი '+p.reserved+' · თავისუფალი '+p.available+' · '+p.status+(p.verified?'':' · დაუდასტურებელი'))).join('')+'<p>პირველი 100 პროდუქტი; სრული მარაგი ექსპორტშია. ისტორიული მარაგი არ აღირიცხება.</p>')+
 section('გამყიდველები',d.sellerPerformance.map(p=>row(p.name,p.orders+' შეკვეთა · '+p.delivered+' მიწოდებული · წმინდა '+cash(p.net)+' · საკომისიო '+cash(p.commission))).join(''))+
 section('ექსპორტი',btn('სრული JSON','local-analytics-export:json')+['daily','products','inventory','sellerPerformance','summary','activityDaily'].map((k,i)=>btn(['დღიური CSV','პროდუქტების CSV','მარაგის CSV','გამყიდველების CSV','ჯამების CSV','აქტივობის CSV'][i],'local-analytics-export:'+k)).join(''))+
 '<p>შეკვეთები დათვლილია შექმნის თარიღით და მიმდინარე სტატუსით; ფინანსები — ტრანზაქციის თარიღით. პროდუქტების რაოდენობაში სრული Refund არ აკლებს ისტორიულ შეკვეთილ ერთეულებს.</p>');
}
const old=api.views['admin-analytics'];api.views['admin-analytics']=()=>window.ShopEasyLocalBackend?view():old();
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.style.display='none';document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},2000);}
function csv(rows){
 if(!rows.length)return '';
 const columns=Object.keys(rows[0]),quote=v=>{let t=String(v??'');if(typeof v==='string'&&/^[\s]*[=+\-@\t\r\n]/.test(t)&&! /^-?\d+(\.\d+)?$/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"';};
 return '\ufeff'+columns.map(quote).join(',')+'\r\n'+rows.map(r=>columns.map(k=>quote(r[k])).join(',')).join('\r\n');
}
document.addEventListener('submit',e=>{if(!window.ShopEasyLocalBackend||e.target.id!=='localAnalyticsFilter')return;e.preventDefault();e.stopImmediatePropagation();if(busy)return;const d=Object.fromEntries(new FormData(e.target));from=d.from;to=d.to;data=null;load();},true);
document.addEventListener('click',e=>{
 const act=e.target.closest('[data-act]')?.dataset.act||'';if(!window.ShopEasyLocalBackend||!act.startsWith('local-analytics-'))return;e.preventDefault();e.stopImmediatePropagation();const [a,k]=act.split(':');if(busy&&a!=='local-analytics-export')return;
 if(a==='local-analytics-period'){from=past(Number(k)-1);to=today();data=null;load();}
 if(a==='local-analytics-refresh')load();
 if(a==='local-analytics-export'&&data){const name='eshop-analytics-'+data.period.from+'_'+data.period.to;if(k==='json')download(name+'.json',JSON.stringify(data,null,2),'application/json');else if(['daily','products','inventory','sellerPerformance','summary','activityDaily'].includes(k)){const rows=k==='summary'?['orders','finance','activity','inventorySummary'].flatMap(group=>Object.entries(data[group]).map(([metric,value])=>({group,metric,value}))):data[k];download(name+'-'+k+'.csv',csv(rows),'text/csv;charset=utf-8');}}
},true);
window.addEventListener('eshop-account-changed',()=>{epoch++;data=null;busy=false;error='';});
window.addEventListener('hashchange',()=>{if(location.hash.replace(/^#\/?/,'').split('?')[0]==='admin-analytics'&&!busy){data=null;error='';load();}});
})();