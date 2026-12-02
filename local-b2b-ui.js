(()=>{
'use strict';
const api=window.ShopEasyStudio;if(!api||window.ShopEasyPublicStore)return;
const s=api.safe,cash=v=>api.pound(Number(v||0)/100),pages=['b2b-dashboard','b2b-catalog','b2b-rfqs','b2b-orders','b2b-approvals','b2b-invoices','admin-b2b'];
const statuses={pending:'განხილვაში',approved:'დამტკიცებული',rejected:'უარყოფილი',suspended:'შეჩერებული',invited:'მოწვეული',active:'აქტიური',revoked:'გაუქმებული',quoted:'შეთავაზება მიღებულია',converted:'მოთხოვნად გარდაქმნილი',cancelled:'გაუქმებული'},roles={owner:'მფლობელი',buyer:'შემსყიდველი',approver:'დამმტკიცებელი',viewer:'დამკვირვებელი'};
let data={},busy=false,error='',uid=null,draftQuote=null;
const btn=(t,a)=>'<button type="button" class="btn btn-white" style="min-height:44px" data-act="'+s(a)+'">'+s(t)+'</button>';
const row=(t,d,b='')=>'<div class="p4-setting-row"><div style="min-width:0;overflow-wrap:anywhere"><b>'+s(t)+'</b><small>'+s(d)+'</small></div><div style="display:flex;flex-wrap:wrap;gap:6px">'+b+'</div></div>';
const section=(t,b)=>'<div class="p4-section"><h2>'+s(t)+'</h2></div><div class="p4-white-list">'+(b||'<p>ჩანაწერები არ არის.</p>')+'</div>';
const field=(n,t,v='',type='text',extra='')=>'<label class="phase-label">'+s(t)+'<input class="phase-input" name="'+n+'" type="'+type+'" value="'+s(v)+'" '+extra+'></label>';
const select=(n,t,opts)=>'<label class="phase-label">'+s(t)+'<select class="phase-input" name="'+n+'">'+opts.map(([k,l])=>'<option value="'+s(k)+'">'+s(l)+'</option>').join('')+'</select></label>';
const form=(a,b,label='შენახვა')=>'<form data-b2b-form="'+a+'" class="p4-white-list" style="padding:12px;display:grid;gap:8px">'+b+'<button type="submit" class="btn btn-purple btn-full" style="min-height:44px">'+label+'</button></form>';
const shell=(t,b,admin=false)=>api.p4Page(t,'ლოკალური კორპორაციული შესყიდვები','B2B / LOCAL','<p>შესყიდვის მოთხოვნები და ბიუჯეტი — რეალური გადახდისა და საქონლის დაჯავშნის გარეშე.</p><div style="display:flex;flex-wrap:wrap;gap:6px">'+(admin?btn('ადმინისტრაცია','route:admin-dashboard'):[['b2b-dashboard','კომპანია'],['b2b-catalog','კატალოგი'],['b2b-rfqs','RFQ'],['b2b-orders','მოთხოვნები'],['b2b-approvals','გუნდი'],['b2b-invoices','ბიუჯეტი']].map(([p,n])=>btn(n,'route:'+p)).join(''))+btn('განახლება','local-b2b-refresh')+'</div>'+b,{admin});
async function req(admin,body,quote=false){
 const id=api.state.localUserId;
 const r=await fetch('/api/v1/'+(admin?'admin':'account')+'/b2b'+(quote?'/quote':'')+(body?'':'?userId='+encodeURIComponent(id)),{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:body?JSON.stringify({...body,userId:id}):undefined});
 const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');if(api.state.localUserId!==id)throw Error('account_changed');return d;
}
async function load(admin,body,quote=false){
 if(busy||!api.state.localUserId)return;busy=true;const actor=api.state.localUserId;
 try{const d=await req(admin,body,quote);if(actor!==api.state.localUserId)return;if(quote)draftQuote=d;else{data[admin]=d;if(body)draftQuote=null;}error='';if(body&&!quote)api.toast('ცვლილება შენახულია PostgreSQL-ში');}
 catch(e){if(actor===api.state.localUserId){error=e.message;api.toast('ოპერაცია ვერ შესრულდა: '+e.message);}}
 finally{busy=false;if(actor===api.state.localUserId)api.render();}
}
function ready(admin){
 if(!api.state.localUserId)return shell('ანგარიში','<p>შედი ანგარიშში.</p>'+btn('შესვლა','route:login'));
 if(admin&&api.state.localRole!=='admin')return '<main class="screen"><p>წვდომა შეზღუდულია</p></main>';
 if(!data[admin]){if(!busy&&!error)queueMicrotask(()=>load(admin));return shell('იტვირთება','<p>'+s(error||'მონაცემების ჩატვირთვა…')+'</p>',admin);}return null;
}
function adminView(d){
 const products=d.products.map(p=>[p.id,p.title+' · '+p.id]);
 return shell('B2B ადმინისტრაცია',section('კომპანიები',d.companies.map(c=>row(c.name,c.owner_email+' · '+statuses[c.status]+' · '+cash(c.committed_pence)+' / '+cash(c.budget_pence),({pending:['approved','rejected'],approved:['suspended'],suspended:['approved']}[c.status]||[]).map(t=>btn(statuses[t],'local-b2b-company:'+c.id+':'+t)).join('')+btn('ბიუჯეტი','local-b2b-budget:'+c.id))).join(''))+
 section('საბითუმო ფასები',form('tier_save',select('productId','პროდუქტი',products)+field('minQty','მინიმალური რაოდენობა',10,'number','min="1" required')+field('unitPence','ერთეულის ფასი პენსებში',1000,'number','min="0" required')+select('active','სტატუსი',[['true','აქტიური'],['false','გამორთული']]))+d.tiers.map(t=>row(t.title,t.min_qty+'+ · '+cash(t.unit_pence)+' · '+(t.active?'აქტიური':'გამორთული'))).join(''))+
 section('კომერციული შეთავაზებები',d.rfqs.map(r=>row(r.title,r.company_name+' · '+r.quantity+' ცალი · '+statuses[r.status]+(r.unit_pence!==null?' · '+cash(r.unit_pence):'')+' · '+r.note,r.status==='pending'?btn('შეთავაზება','local-b2b-rfq-review:'+r.id+':quoted')+btn('უარყოფა','local-b2b-rfq-review:'+r.id+':rejected'):'')).join(''))+
 section('შესყიდვის მოთხოვნები',d.purchases.map(p=>row(p.title,p.company_name+' · '+p.quantity+' · '+cash(p.total_pence)+' · '+statuses[p.status])).join('')),true);
}
function view(page){
 const admin=page==='admin-b2b',wait=ready(admin);if(wait)return wait;const d=data[admin];if(admin)return adminView(d);
 const c=d.company;
 if(!c)return shell('კომპანიის რეგისტრაცია',form('company_create',field('name','კომპანიის სახელი','','text','required maxlength="120"'),'განაცხადის შექმნა'));
 if(c.membership_status==='invited')return shell('მოწვევა',row(c.name,roles[c.role],btn('მიღება','local-b2b-invite:accept')+btn('უარყოფა','local-b2b-invite:decline')));
 if(c.status!=='approved')return shell('კომპანიის ანგარიში',row(c.name,statuses[c.status])+'<p>საჭიროა ადმინისტრატორის დამტკიცება.</p>');
 const owner=c.role==='owner',buyer=owner||c.role==='buyer',approver=owner||c.role==='approver';
 const products=[...new Map(d.catalog.map(p=>[p.id,p.title])).entries()];
 const budget=section('ბიუჯეტი',row('სრული ბიუჯეტი',cash(c.budget_pence))+row('დაჯავშნილი',cash(c.committed_pence))+row('დარჩენილი',cash(Number(c.budget_pence)-Number(c.committed_pence))));
 const purchaseRows=d.purchases.map(p=>row(p.title,p.quantity+' × '+cash(p.unit_pence)+' = '+cash(p.total_pence)+' · '+statuses[p.status],
 (approver&&p.requester_id!==api.state.localUserId&&p.status==='pending'?btn('დამტკიცება','local-b2b-purchase:'+p.id+':approved')+btn('უარყოფა','local-b2b-purchase:'+p.id+':rejected'):'')+((owner&&['pending','approved'].includes(p.status)||p.requester_id===api.state.localUserId&&p.status==='pending')?btn('გაუქმება','local-b2b-cancel:'+p.id):''))).join('');
 if(page==='b2b-catalog')return shell('საბითუმო კატალოგი',section('რაოდენობრივი ფასები',d.catalog.map(p=>row(p.title,p.min_qty+'+ ცალი · '+cash(p.unit_pence))).join(''))+(buyer&&products.length?form('quote',select('productId','პროდუქტი',products)+field('quantity','რაოდენობა',10,'number','min="1" max="1000000" required'),'ფასის გამოთვლა'):'')+(draftQuote?section('სერვერული ფასი',row(String(draftQuote.quantity)+' ცალი',cash(draftQuote.unit_pence)+' / ცალი · '+cash(draftQuote.total_pence),btn('შესყიდვის მოთხოვნა','local-b2b-create-quoted'))):''));
 if(page==='b2b-rfqs')return shell('კომერციული შეთავაზებები',(buyer&&products.length?form('rfq_create',select('productId','პროდუქტი',products)+field('quantity','რაოდენობა',10,'number','min="1" required')+field('note','შენიშვნა','','text','maxlength="1000"'),'RFQ გაგზავნა'):'')+section('მოთხოვნები',d.rfqs.map(r=>row(r.title,r.quantity+' ცალი · '+statuses[r.status]+(r.unit_pence!==null?' · '+cash(r.unit_pence)+' / ცალი · '+new Date(r.expires_at).toLocaleString('ka-GE'):'')+' · '+r.note,buyer&&r.status==='quoted'&&Date.parse(r.expires_at)>Date.now()?btn('შესყიდვის მოთხოვნა','local-b2b-rfq-convert:'+r.id):'')).join('')));
 if(page==='b2b-orders')return shell('შესყიდვის მოთხოვნები',budget+section('მოთხოვნები',purchaseRows));
 if(page==='b2b-approvals')return shell('გუნდი და დამტკიცებები',(owner?form('member_invite',field('email','თანამშრომლის არსებული ანგარიშის ელფოსტა','','email','required')+select('role','როლი',Object.entries(roles).filter(([k])=>k!=='owner')),'მოწვევა'):'')+section('წევრები',d.members.map(m=>row(m.name,roles[m.role]+' · '+statuses[m.status],owner&&m.role!=='owner'&&m.status!=='revoked'?btn('როლის შეცვლა','local-b2b-role:'+m.user_id)+btn('წვდომის გაუქმება','local-b2b-revoke:'+m.user_id):'')).join(''))+section('დამტკიცებები',purchaseRows));
 if(page==='b2b-invoices')return shell('კორპორაციული ბიუჯეტი',budget+'<p>ინვოისები და რეალური გადახდები ამ მოდულში არ შექმნილა.</p>'+section('მოქმედებების ისტორია',d.events.map(e=>row(e.action,e.target+' · '+new Date(e.created_at).toLocaleString('ka-GE'))).join('')));
 return shell(c.name,row('როლი',roles[c.role])+budget+section('ბოლო მოთხოვნები',purchaseRows));
}
for(const p of pages){const old=api.views[p];api.views[p]=()=>window.ShopEasyLocalBackend?view(p):old?old():'';}
const mutate=(admin,action,data)=>load(admin,{action,data});
document.addEventListener('submit',e=>{
 const action=e.target.dataset.b2bForm;if(!window.ShopEasyLocalBackend||!action)return;e.preventDefault();e.stopImmediatePropagation();if(busy)return;
 const d=Object.fromEntries(new FormData(e.target));for(const k of ['quantity','minQty','unitPence'])if(k in d)d[k]=Number(d[k]);if('active'in d)d.active=d.active==='true';
 if(action==='quote')load(false,d,true);else mutate(api.state.page==='admin-b2b',action,d);
},true);
document.addEventListener('click',e=>{
 const act=e.target.closest('[data-act]')?.dataset.act||'';if(!window.ShopEasyLocalBackend||!act.startsWith('local-b2b-'))return;e.preventDefault();e.stopImmediatePropagation();if(busy)return;
 const [a,b,c]=act.split(':'),admin=api.state.page==='admin-b2b';
 if(a==='local-b2b-refresh'){error='';load(admin);return;}
 if(a==='local-b2b-company')mutate(true,'company_review',{companyId:b,status:c});
 if(a==='local-b2b-budget'){const v=prompt('სრული ბიუჯეტი GBP-ში');if(v!==null&&v.trim()&&Number.isFinite(Number(v)))mutate(true,'budget_save',{companyId:b,budgetPence:Math.round(Number(v)*100)});}
 if(a==='local-b2b-rfq-review'){if(c==='rejected')mutate(true,'rfq_review',{rfqId:b,status:c});else{const v=prompt('ერთეულის ფასი GBP-ში'),days=v!==null?prompt('შეთავაზების ვადა დღეებში','7'):null;if(v!==null&&days!==null&&v.trim()&&Number.isFinite(Number(v))&&Number(days)>0&&Number(days)<=365)mutate(true,'rfq_review',{rfqId:b,status:c,unitPence:Math.round(Number(v)*100),expiresAt:new Date(Date.now()+Number(days)*86400000).toISOString()});}}
 if(a==='local-b2b-invite')mutate(false,'invite_'+b,{});
 if(a==='local-b2b-role'||a==='local-b2b-revoke'){const m=data.false.members.find(x=>x.user_id===b);if(!m)return;const role=a==='local-b2b-role'?prompt('buyer / approver / viewer',m.role):m.role;if(role&&['buyer','approver','viewer'].includes(role))mutate(false,'member_update',{userId:b,role,status:a==='local-b2b-revoke'?'revoked':m.status});}
 if(a==='local-b2b-create-quoted'&&draftQuote&&confirm('შეიქმნას შესყიდვის მოთხოვნა?'))mutate(false,'purchase_create',{productId:draftQuote.productId,quantity:draftQuote.quantity,expectedTotal:draftQuote.total_pence,requestId:crypto.randomUUID()});
 if(a==='local-b2b-rfq-convert'){const r=data.false.rfqs.find(x=>x.id===b);if(r&&confirm('შეიქმნას მოთხოვნა შეთავაზების მიხედვით?'))mutate(false,'purchase_create',{rfqId:b,expectedTotal:String(BigInt(r.unit_pence)*BigInt(r.quantity)),requestId:crypto.randomUUID()});}
 if(a==='local-b2b-purchase'&&confirm('დავადასტუროთ გადაწყვეტილება?'))mutate(false,'purchase_review',{purchaseId:b,status:c});
 if(a==='local-b2b-cancel'&&confirm('გაუქმდეს მოთხოვნა?'))mutate(false,'purchase_cancel',{purchaseId:b});
},true);
window.addEventListener('eshop-account-changed',()=>{data={};draftQuote=null;error='';uid=api.state.localUserId;});
window.addEventListener('hashchange',()=>{const p=location.hash.replace(/^#\/?/,'').split('?')[0];if(pages.includes(p)&&api.state.localUserId){error='';draftQuote=null;delete data[p==='admin-b2b'];if(!busy)load(p==='admin-b2b');}});
})();