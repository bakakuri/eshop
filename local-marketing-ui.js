(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api||window.ShopEasyPublicStore)return;
 const s=api.safe,cash=p=>api.pound(Number(p)/100),kinds={coupon:'კუპონი',automatic:'ავტომატური',flash:'Flash Sale',personal:'ინდივიდუალური'},eventNames={earn:'დარიცხვა',spend:'გამოყენება',restore:'აღდგენა',reverse:'უკუჩანაწერი'};
 const pages={'admin-marketing':true,'admin-coupons':true,'admin-loyalty':true,'admin-gift-cards':true,loyalty:false,'gift-cards':false,promotions:false};
 let data={},busy=false,error='',selection={coupon:'',points:0,giftId:''};
 const btn=(t,a)=>'<button type="button" class="btn btn-white" data-act="'+s(a)+'">'+s(t)+'</button>';
 const row=(t,d,b='')=>'<div class="p4-setting-row"><div style="min-width:0;overflow-wrap:anywhere"><b>'+s(t)+'</b><small>'+s(d)+'</small></div><div style="display:flex;flex-wrap:wrap;gap:6px">'+b+'</div></div>';
 const section=(t,b)=>'<div class="p4-section"><h2>'+s(t)+'</h2></div><div class="p4-white-list">'+(b||'<p>ჩანაწერები არ არის.</p>')+'</div>';
 const field=(n,t,v='',type='text',extra='')=>'<label class="phase-label">'+s(t)+'<input class="phase-input" name="'+n+'" type="'+type+'" value="'+s(v)+'" '+extra+'></label>';
 const select=(n,t,opts,v)=>'<label class="phase-label">'+s(t)+'<select class="phase-input" name="'+n+'">'+opts.map(([k,l])=>'<option value="'+s(k)+'" '+(String(k)===String(v)?'selected':'')+'>'+s(l)+'</option>').join('')+'</select></label>';
 const form=(action,body)=>'<form id="localMarketingForm" data-operation="'+action+'" class="p4-white-list" style="padding:12px;display:grid;gap:8px">'+body+'<button class="btn btn-purple btn-full" type="submit">შენახვა</button></form>';
 const utcDay=days=>new Date(Date.now()+days*86400000).toISOString();
 const discount=r=>r.discount_type==='percent'?(r.amount/100)+'%':cash(r.amount);
 function shell(t,b,admin){const menu=admin?[['admin-dashboard','ადმინისტრაცია'],['admin-marketing','სტატისტიკა'],['admin-coupons','კამპანიები'],['admin-gift-cards','სასაჩუქრე კრედიტი'],['admin-loyalty','ლოიალობა']]:[['profile','პროფილი'],['loyalty','ქულები'],['gift-cards','სასაჩუქრე კრედიტი'],['promotions','აქციები'],['checkout','Checkout']];return api.p4Page(t,'ლოკალური მარკეტინგი','MARKETING / LOCAL','<p>მხოლოდ სატესტო ფასდაკლებები. რეალური ფული არ გამოიყენება.</p><div style="display:flex;flex-wrap:wrap;gap:6px">'+menu.map(([p,n])=>btn(n,'route:'+p)).join('')+btn('განახლება','local-marketing-refresh')+'</div>'+b,{admin});}
 async function load(admin,body){
  if(busy||!api.state.localUserId)return;busy=true;const uid=api.state.localUserId;
  try{
   const r=await fetch('/api/v1/'+(admin?'admin':'account')+'/marketing'+(body?'':'?userId='+encodeURIComponent(uid)),{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:body?JSON.stringify({...body,userId:uid}):undefined});
   const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');if(uid!==api.state.localUserId)return;
   data[admin]=d;error='';if(!admin){if(selection.points>Math.max(0,d.points))selection.points=0;if(selection.giftId&&!d.cards.some(c=>c.id===selection.giftId&&c.active&&c.balance_pence>0&&Date.parse(c.expires_at)>Date.now()))selection.giftId='';}
   if(body)api.toast('ცვლილება შენახულია PostgreSQL-ში');
  }catch(e){if(uid===api.state.localUserId){error=e.message;api.toast('ოპერაცია ვერ შესრულდა: '+e.message);}}
  finally{busy=false;api.render();}
 }
 function ready(admin){
  if(!api.state.localUserId)return shell('ანგარიში','<p>შედი ანგარიშში.</p>'+btn('შესვლა','route:login'),false);
  if(admin&&api.state.localRole!=='admin')return '<main class="screen"><p>წვდომა შეზღუდულია</p></main>';
  if(!data[admin]){if(!busy&&!error)queueMicrotask(()=>load(admin));return shell('იტვირთება','<p>'+s(error||'მონაცემების ჩატვირთვა…')+'</p>',admin);}return null;
 }
 function view(page){const admin=pages[page],wait=ready(admin);if(wait)return wait;const d=data[admin];
  if(!admin){
   if(page==='loyalty')return shell('ლოიალობის ქულები',section('ჩემი ბალანსი',row(String(d.points)+' ქულა','1 ქულა = £0.01 სატესტო ფასდაკლება')+row('დარიცხვა','1 ქულა თითო სრულ £1-ზე, სატესტო გადახდის შემდეგ'))+section('ქულების ისტორია',d.journal.map(j=>row(eventNames[j.kind],String(j.points)+' · '+j.order_id)).join('')),false);
   if(page==='gift-cards')return shell('სასაჩუქრე კრედიტი',section('ჩემი სატესტო ბარათები',d.cards.map(c=>row(c.label,cash(c.balance_pence)+' / '+cash(c.value_pence)+' · '+new Date(c.expires_at).toLocaleDateString('ka-GE')+' · '+(c.active?'აქტიური':'გამორთული'))).join(''))+'<p>ბარათის შეძენა, გადარიცხვა და განაღდება შეუძლებელია. გამოიყენე Checkout-ში.</p>',false);
   return shell('აქციები და შეთავაზებები',section('მოქმედი შეთავაზებები',d.offers.map(r=>row(r.name,kinds[r.kind]+' · '+discount(r)+' · მინ. '+cash(r.min_pence)+' · '+new Date(r.ends_at).toLocaleString('ka-GE'))).join(''))+'<p>£500-დან მოქმედებს არსებული £60 შეთავაზებაც. საუკეთესო მოქმედი ავტომატური აქცია აირჩევა შეკვეთისას.</p>',false);
  }
  if(page==='admin-coupons'){
   const fields=field('name','კამპანიის სახელი','','text','required')+select('kind','ტიპი',Object.entries(kinds),'coupon')+field('code','კუპონის კოდი (A-Z, 0-9)','')+select('target_user','ინდივიდუალური შეთავაზების ადრესატი',[['','არ არის'],...d.users.map(u=>[u.id,u.email])],'')+select('discount_type','ფასდაკლების ტიპი',[['fixed','ფიქსირებული პენსები'],['percent','პროცენტი: 1000 = 10%']],'percent')+field('amount','ფასდაკლება',1000,'number','min="1" step="1" required')+field('min_pence','მინ. შეკვეთა (პენსები)',0,'number','min="0" step="1"')+field('starts_at','დაწყება (ISO UTC)',utcDay(0),'text','required')+field('ends_at','დასრულება (ISO UTC)',utcDay(7),'text','required')+field('max_uses','საერთო გამოყენების ლიმიტი',100,'number','min="1" step="1" required')+field('per_user','ერთ ანგარიშზე ლიმიტი',1,'number','min="1" step="1" required');
   return shell('კამპანიები და კუპონები',form('campaign_create',fields)+section('არსებული კამპანიები',d.campaigns.map(r=>row(r.name,kinds[r.kind]+' · '+(r.code||'')+' · '+discount(r)+' · '+r.used+'/'+r.max_uses+' · '+new Date(r.ends_at).toLocaleString('ka-GE'),btn(r.active?'გამორთვა':'ჩართვა','local-marketing-campaign:'+r.id+':'+(!r.active)))).join('')),true);
  }
  if(page==='admin-gift-cards')return shell('სატესტო სასაჩუქრე კრედიტი',form('gift_issue',select('userId','მომხმარებელი',d.users.map(u=>[u.id,u.email]),'')+field('label','დასახელება','','text','required')+field('value_pence','კრედიტი (პენსები)',1000,'number','min="1" step="1" required')+field('expires_at','ვადა (ISO UTC)',utcDay(30),'text','required'))+section('გაცემული კრედიტები',d.cards.map(c=>row(c.label,(d.users.find(u=>u.id===c.user_id)?.email||c.user_id)+' · '+cash(c.balance_pence)+' / '+cash(c.value_pence),btn(c.active?'გამორთვა':'ჩართვა','local-marketing-gift:'+c.id+':'+(!c.active)))).join('')),true);
  if(page==='admin-loyalty')return shell('ლოიალობის აღრიცხვა',section('ქულები',row('გამოყენებული ქულები',String(d.stats.points_spent))+row('დარიცხვის წესი','1 ქულა / £1; 1 ქულა = 1 პენსი'))+'<p>გაუქმება და სრული Refund აღადგენს გამოყენებულ და აბრუნებს დარიცხულ ქულებს.</p>',true);
  return shell('მარკეტინგის სტატისტიკა',section('აქტიური შეკვეთები',row('შეკვეთები',String(d.stats.active_orders))+row('კამპანიების ფასდაკლება',cash(d.stats.discounts))+row('ქულების გამოყენება',String(d.stats.points_spent))+row('სასაჩუქრე კრედიტის გამოყენება',cash(d.stats.gift_spent)))+section('კამპანიების შედეგები',d.campaigns.map(r=>row(r.name,r.used+' გამოყენება · '+cash(r.discount_pence))).join('')),true);
 }
 for(const p of Object.keys(pages)){const old=api.views[p];api.views[p]=()=>window.ShopEasyLocalBackend?view(p):old?old():'';}
 const oldCheckout=api.views.checkout;api.views.checkout=()=>{
  const html=oldCheckout();if(!window.ShopEasyLocalBackend||!api.state.loggedIn)return html;
  const d=data.false;if(!d&&!busy&&!error)queueMicrotask(()=>load(false));
  const controls='<section class="ref-checkout-address"><b>კუპონი და ბონუსები</b>'+field('localCoupon','პრომოკოდი',selection.coupon,'text','maxlength="32"')+field('localPoints','ქულები (ბალანსი: '+Math.max(0,d?.points||0)+')',selection.points,'number','min="0" step="1"')+select('localGift','სატესტო სასაჩუქრე კრედიტი',[['','არ გამოიყენო'],...(d?.cards||[]).filter(c=>c.active&&c.balance_pence>0&&Date.parse(c.expires_at)>Date.now()).map(c=>[c.id,c.label+' · '+cash(c.balance_pence)])],selection.giftId)+ '<p>საბოლოო ფასდაკლება გამოითვლება სერვერზე.</p></section>';
  return html.replace('<div class="ref-checkout-total">',controls+'<div class="ref-checkout-total">');
 };
 window.ShopEasyMarketingSelection=()=>({... (selection.coupon?{coupon:selection.coupon}:{}),...(selection.points?{points:selection.points}:{}),...(selection.giftId?{giftId:selection.giftId}:{})});
 document.addEventListener('input',e=>{if(e.target.name==='localCoupon')selection.coupon=e.target.value.trim().toUpperCase();if(e.target.name==='localPoints')selection.points=Number(e.target.value)||0;});
 document.addEventListener('change',e=>{if(e.target.name==='localGift')selection.giftId=e.target.value;});
 document.addEventListener('click',e=>{
  const act=e.target.closest('[data-act]')?.dataset.act||'';if(!window.ShopEasyLocalBackend||!act.startsWith('local-marketing-'))return;
  e.preventDefault();e.stopImmediatePropagation();if(busy)return;
  const [a,id,status]=act.split(':');
  if(a==='local-marketing-refresh'){error='';load(pages[api.state.page]===true);return;}
  if(a==='local-marketing-campaign'||a==='local-marketing-gift')load(true,{action:a==='local-marketing-campaign'?'campaign_active':'gift_active',data:{id,active:status==='true'}});
 },true);
 document.addEventListener('submit',e=>{
  if(!window.ShopEasyLocalBackend||e.target.getAttribute('id')!=='localMarketingForm')return;e.preventDefault();e.stopImmediatePropagation();if(busy)return;
  const d=Object.fromEntries(new FormData(e.target));for(const k of ['amount','min_pence','max_uses','per_user','value_pence'])if(k in d)d[k]=Number(d[k]);if(d.code)d.code=d.code.trim().toUpperCase();load(true,{action:e.target.dataset.operation,data:d});
 },true);
 window.addEventListener('eshop-account-changed',()=>{data={};selection={coupon:'',points:0,giftId:''};error='';});
 window.addEventListener('eshop-order-created',()=>{delete data.false;selection={coupon:'',points:0,giftId:''};});
 window.addEventListener('hashchange',()=>{error='';const p=location.hash.replace(/^#\/?/,'').split('?')[0];if((Object.hasOwn(pages,p)||p==='checkout')&&api.state.localUserId){const admin=pages[p]===true;delete data[admin];if(!busy)load(admin);}});
})();