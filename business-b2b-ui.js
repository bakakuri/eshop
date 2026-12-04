(()=>{
'use strict';
const api=window.ShopEasyStudio;if(!api||!window.ShopEasyPublicStore)return;
const endpoint='/api/v1/account/business-b2b', route='business-b2b', h=api.safe;
const roles={owner:'მფლობელი',buyer:'შემსყიდველი',approver:'დამმტკიცებელი',viewer:'მნახველი'};
const states={pending:'განხილვაშია',approved:'დამტკიცებულია',rejected:'უარყოფილია',suspended:'შეჩერებულია',quoted:'ფასი შემოთავაზებულია',declined:'გამყიდველმა უარყო',cancelled:'გაუქმებულია'};
const errors={business_b2b_budget:'ბიუჯეტი არასაკმარისია, ან უკვე დამტკიცებულ თანხაზე დაბალია.',business_b2b_forbidden:'ამ მოქმედებისთვის წვდომა არ გაქვს.',business_b2b_conflict:'ჩანაწერის მდგომარეობა შეიცვალა ან ასეთი მოთხოვნა უკვე გაქვს.',business_b2b_invalid:'შეამოწმე მონაცემები და სცადე თავიდან.',business_b2b_unavailable:'ჩანაწერი მიუწვდომელია ან ვადა ამოიწურა.',business_b2b_limit:'დროებით მიღწეულია მოთხოვნების ლიმიტი.'};
const fdate=v=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat('ka',{dateStyle:'medium'}).format(new Date(v)):'';
const cash=minor=>api.pound(Number(minor)/100,'GEL');
const moneyInput=(name='minor',value='')=>'<label>თანხა ლარში<input name="'+name+'" type="number" step=".01" min="0" required value="'+h(value)+'"></label>';
const numMinor=v=>{
 if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(v))return NaN;
 const [unit,cents='']=v.split('.');return Number(unit)*100+Number(cents.padEnd(2,'0'));
};
const btn=(label,cls='soft')=>'<button type="submit" class="se-chat-button '+cls+'">'+h(label)+'</button>';
const form=(action,body,label='შენახვა',cls='soft')=>'<form class="se-chat-order-form" data-business-b2b="'+h(action)+'">'+body+btn(label,cls)+'</form>';
const hidden=(key,val)=>'<input type="hidden" name="'+h(key)+'" value="'+h(val)+'">';
const transition=(action,id,key,val,label)=>form(action,hidden('id',id)+(key?hidden(key,val):''),label);
const rolesSelect=val=>'<label>როლი<select name="role" required>'+Object.entries(roles).filter(([k])=>k!=='owner')
 .map(([k,label])=>'<option value="'+k+'"'+(val===k?' selected':'')+'>'+h(label)+'</option>').join('')+'</select></label>';
const sec=(title,body)=>'<section class="se-chat-milestones"><h2>'+h(title)+'</h2>'+body+'</section>';
const record=(title,summary,body='')=>'<div class="se-chat-record"><h3>'+h(title)+'</h3><p>'+h(summary)+'</p>'+body+'</div>';
const shell=body=>'<main class="screen has-nav se-purchase-chat se-chat-room">'+api.referenceCompactHeading('კორპორაციული შესყიდვები','profile')+
'<p class="se-chat-intro">მოითხოვე საბითუმო ფასი, მართე გუნდი და დაამტკიცე შესყიდვა ბიუჯეტის ფარგლებში. აქ თანხა არ ჩამოგეჭრება და შეკვეთა ავტომატურად არ იქმნება.</p>'+body+'</main>';
let session='',data=null,busy=false,error='',attempt=0;
const actor=()=>api.state.localUserId||'';
function assemble(d){
 const m=d.company,approved=m?.status==='approved',owner=m?.role==='owner',
  canBuy=approved&&['owner','buyer'].includes(m.role),canApprove=approved&&['owner','approver'].includes(m.role);
 let out='';
 if(!m)out+=sec('შეუერთდი კომპანიას ან შექმენი ანგარიში',
  form('company_create','<label>კომპანიის სახელი<input name="name" required minlength="2" maxlength="120" autocomplete="organization"></label>','კომპანიის რეგისტრაცია','main')+
  form('invite_accept','<label>მოწვევის კოდი<input name="id" required maxlength="36" autocomplete="off"></label>','გუნდში შესვლა'));
 else{
  out+=sec(m.name,'<p><b>'+h(states[m.status]||m.status)+'</b> · '+h(roles[m.role]||m.role)+'</p>'+
   (approved?'<dl><div><dt>ბიუჯეტი</dt><dd>'+h(cash(m.budget))+'</dd></div><div><dt>დამტკიცებული შესყიდვები</dt><dd>'+h(cash(m.committed))+
   '</dd></div><div><dt>დარჩენილი</dt><dd>'+h(cash(m.budget-m.committed))+'</dd></div></dl>':'<p>შესყიდვისთვის ჯერ საჭიროა კომპანიის დამტკიცება.</p>')+
   (owner&&approved?form('budget_set',moneyInput('minor',(m.budget/100).toFixed(2)),'ბიუჯეტის შეცვლა'):''));
  if(approved)out+=sec('კომპანიის გუნდი',
   d.members.map(x=>record(x.name||'მონაწილე',roles[x.role],owner&&x.role!=='owner'?
    form('member_update',hidden('id',x.id)+rolesSelect(x.role),'როლის შენახვა')+
    transition('member_update',x.id,'role','revoked','წვდომის მოხსნა'):'' )).join('')+
   (owner?'<p>მოწვევა ერთჯერადია. კოდი მხოლოდ იმ ადამიანს გაუზიარე, ვისაც გუნდის წვდომას აძლევ.</p>'+
    form('invite_create',rolesSelect('buyer'),'მოწვევის კოდის შექმნა')+d.invites.map(x=>record(roles[x.role],fdate(x.expires_at)+'-მდე',
    '<code>'+h(x.id)+'</code>'+transition('invite_revoke',x.id,'','','მოწვევის გაუქმება'))).join(''):''));
  if(approved)out+=sec('საბითუმო ფასის მოთხოვნები',
   (canBuy?(d.catalog.length?form('rfq_create','<label>პროდუქტი<select name="product" required>'+d.catalog.map(p=>'<option value="'+h(p.id)+'">'+h(p.title)+'</option>').join('')+
    '</select></label><label>რაოდენობა<input name="quantity" type="number" min="1" max="100000" required></label>'+
    '<label>დამატებითი ინფორმაცია<textarea name="note" maxlength="500" rows="2"></textarea></label>','ფასის მოთხოვნა','main'):'<p>ამჟამად საბითუმო მოთხოვნებისთვის ხელმისაწვდომი განცხადებები არ არის.</p>'):'')+
   (d.rfqs.map(x=>record(x.product_title,states[x.status]+' · '+x.quantity+' ერთეული'+(x.unit_minor?' · '+cash(x.unit_minor)+' / ერთეული · '+fdate(x.expires_at)+'-მდე':''),
    (x.note?'<p>'+h(x.note)+'</p>':'')+(canBuy&&x.status==='quoted'&&!x.converted&&Date.parse(x.expires_at)>Date.now()?transition('request_create',x.id,'','','შიდა დამტკიცებაზე გაგზავნა'):''))).join('')||'<p>მოთხოვნები ჯერ არ არის.</p>'));
  if(approved)out+=sec('შესყიდვების დამტკიცება',
   d.requests.map(x=>record(x.product_title,states[x.status]+' · '+x.quantity+' ერთეული · '+cash(x.total_minor),
    (canApprove&&!x.mine&&x.status==='pending'?transition('request_review',x.id,'status','approved','დამტკიცება')+
     transition('request_review',x.id,'status','rejected','უარყოფა'):'')+
    ((owner&&['pending','approved'].includes(x.status)||x.mine&&x.status==='pending')?transition('request_cancel',x.id,'','','გაუქმება'):''))).join('')||'<p>დასამტკიცებელი შესყიდვები ჯერ არ არის.</p>');
 }
 if(d.sellerRfqs.length)out+=sec('მაღაზიის კორპორაციული მოთხოვნები',
  d.sellerRfqs.map(x=>record(x.product_title,x.company+' · '+x.quantity+' ერთეული · '+states[x.status],
   (x.note?'<p>'+h(x.note)+'</p>':'')+(x.status==='pending'?form('rfq_quote',hidden('id',x.id)+moneyInput(),'ერთეულის ფასის შეთავაზება')+
   transition('rfq_decline',x.id,'','','უარყოფა'):'<p>'+h(x.unit_minor?cash(x.unit_minor)+' / ერთეული · '+fdate(x.expires_at)+'-მდე':'')+'</p>'))).join(''));
 if(Array.isArray(d.companies))out+=sec('დამფუძნებელი · კომპანიები',
  d.companies.map(x=>record(x.name,states[x.status],x.id===m?.id?'':(x.status==='pending'?transition('company_review',x.id,'status','approved','დამტკიცება')+
   transition('company_review',x.id,'status','rejected','უარყოფა'):x.status==='approved'?transition('company_review',x.id,'status','suspended','შეჩერება'):
   x.status==='suspended'?transition('company_review',x.id,'status','approved','გააქტიურება'):''))).join('')||'<p>კომპანიის განაცხადები ჯერ არ არის.</p>');
 return out;
}
async function request(body){
 const id=actor();if(busy||!id)return;busy=true;const ticket=++attempt;error='';
 const control=new AbortController(),timeout=setTimeout(()=>control.abort(),12000);
 const fetchData=async b=>{
  const r=await fetch(endpoint,{credentials:'same-origin',cache:'no-store',signal:control.signal,
   ...(b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{})});
  const result=await r.json();if(!r.ok)throw Error(result.error||'business_b2b_unavailable');return result;
 };
 try{
  if(body)await fetchData(body);
  const next=await fetchData();
  if(actor()===id&&attempt===ticket)data=next;
 }catch(e){if(actor()===id&&attempt===ticket)error=errors[e.message]||'მონაცემების მიღება ვერ მოხერხდა. სცადე კვლავ.';}
 finally{clearTimeout(timeout);if(attempt===ticket){busy=false;if(actor()===id&&api.state.page===route)api.render();}}
}
api.views[route]=()=>{
 const id=actor();
 if(!id)return shell('<p>კომპანიის სივრცისთვის შედი ანგარიშში.</p><button class="se-chat-button main" data-act="route:login">შესვლა</button>');
 if(session!==id){session=id;data=null;busy=false;error='';++attempt;}
 if(!data&&!busy&&!error)queueMicrotask(()=>{if(actor()===id)void request();});
 return shell((error?'<p role="alert">'+h(error)+'</p>':'')+(data?assemble(data):busy||!error?'<p role="status">იტვირთება…</p>':'')+
  '<button class="se-chat-button soft" type="button" data-business-b2b-refresh>განახლება</button>');
};
document.addEventListener('click',e=>{if(e.target.closest('[data-business-b2b-refresh]'))void request();});
document.addEventListener('submit',e=>{
 const action=e.target.dataset.businessB2b;if(!action||api.state.page!==route)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(busy||!e.target.reportValidity())return;
 const body={action,...Object.fromEntries(new FormData(e.target))};
 if(Object.hasOwn(body,'minor'))body.minor=numMinor(body.minor);
 if(Object.hasOwn(body,'quantity'))body.quantity=Number(body.quantity);
 if((body.minor!==undefined&&!Number.isSafeInteger(body.minor))||(action==='rfq_quote'&&body.minor===0)){error=errors.business_b2b_invalid;api.render();return;}
 if(['company_review','request_review','request_cancel','invite_revoke','rfq_decline'].includes(action)||
  action==='member_update'&&body.role==='revoked'){if(!confirm('დავადასტუროთ ეს მოქმედება?'))return;}
 const submit=e.submitter;if(submit)submit.disabled=true;
 void request(body).finally(()=>{if(submit?.isConnected)submit.disabled=false;});
},true);
window.addEventListener('eshop-account-changed',()=>{session='';data=null;busy=false;error='';++attempt;});
})();
