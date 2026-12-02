(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api||window.ShopEasyPublicStore)return;
 const s=api.safe, cash=v=>{const n=BigInt(v||0),a=n<0n?-n:n;return (n<0n?'-':'')+'£'+(a/100n).toString()+'.'+String(a%100n).padStart(2,'0');};
 const labels={unpaid:'გადასახდელი',paid:'სატესტოდ გადახდილი',refunded:'სატესტოდ დაბრუნებული',pending:'განხილვაში',approved:'დამტკიცებული',rejected:'უარყოფილი',capture:'სატესტო გადახდა',refund:'სატესტო დაბრუნება',success:'წარმატებული',declined:'უარყოფილი'};
 const adminPages=['admin-finance','admin-refunds','admin-tax','admin-payouts'];
 const accountPages=['payment-methods','payment-history','return-request','return-status','local-invoices'];
 let data=null,key='',busy=false,error='',invoiceId=null,pendingPayment=null;
 const button=(t,a)=>'<button type="button" class="btn btn-white" data-act="'+s(a)+'">'+s(t)+'</button>';
 const row=(t,d,b='')=>'<div class="p4-setting-row"><div style="min-width:0;overflow-wrap:anywhere"><b>'+s(t)+'</b><small>'+s(d)+'</small></div><div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end">'+b+'</div></div>';
 const section=(t,b)=>'<div class="p4-section"><h2>'+s(t)+'</h2></div><div class="p4-white-list">'+(b||'<p>ჩანაწერები არ არის.</p>')+'</div>';
 const notice='<p>მხოლოდ ლოკალური სატესტო რეჟიმი. რეალური თანხა, ბარათი, საბანკო მონაცემები და გადარიცხვა არ გამოიყენება.</p>';
 function shell(t,b,admin){return api.p4Page(t,'სატესტო ფინანსური აღრიცხვა','FINANCE / TEST',notice+'<div style="display:flex;flex-wrap:wrap;gap:6px">'+(admin?button('ადმინისტრაცია','route:admin-dashboard')+button('ფინანსები','route:admin-finance')+button('დაბრუნებები','route:admin-refunds')+button('ინვოისები','route:admin-tax')+button('ბალანსები','route:admin-payouts'):button('შეკვეთები','route:orders')+button('გადახდები','route:payment-methods')+button('ინვოისები','route:local-invoices')+button('დაბრუნებები','route:return-status'))+button('განახლება','local-finance-refresh')+'</div>'+b,{admin}).replace('დემო პანელი: ყველა ციფრი და მონაცემი საჩვენებელია. ოპერაციები მხოლოდ ამ ბრაუზერში სრულდება.','ლოკალური PostgreSQL · სატესტო ფინანსები.');}
 const isAdmin=()=>adminPages.includes(api.state.page);
 const context=admin=>String(api.state.localUserId||'')+':'+admin;
 async function refresh(admin,body){
  if(busy||!api.state.localUserId)return;
  busy=true;const id=api.state.localUserId,k=context(admin);
  try{
   const r=await fetch('/api/v1/'+(admin?'admin':'account')+'/finance'+(body?'':'?userId='+encodeURIComponent(id)),{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:body?JSON.stringify({...body,userId:id}):undefined});
   const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');
   if(context(admin)!==k)return;data=d;key=k;error='';if(body?.action==='pay')pendingPayment=null;if(body)api.toast('სატესტო ოპერაცია შენახულია');
  }catch(e){if(context(admin)===k){error=e.message;api.toast('ოპერაცია ვერ შესრულდა: '+e.message);}}
  finally{busy=false;api.render();}
 }
 function ready(admin){
  if(!api.state.localUserId)return shell('ანგარიში','<p>შედი ანგარიშში.</p>'+button('შესვლა','route:login'),false);
  if(admin&&api.state.localRole!=='admin')return shell('წვდომა შეზღუდულია','<p>საჭიროა ადმინისტრატორის უფლება.</p>',false);
  if(key!==context(admin)||!data){if(!busy&&!error)queueMicrotask(()=>refresh(admin));return shell('იტვირთება','<p>'+s(error||'მონაცემების ჩატვირთვა…')+'</p>',admin);}
  return null;
 }
 function customer(page){
  const wait=ready(false);if(wait)return wait;
  const orders=data.orders||[],invoice=orders.find(o=>o.id===invoiceId&&o.invoice_no);
  if(page==='local-invoices'){
   return shell('სატესტო ინვოისები',(invoice?section('TEST-INV-'+invoice.invoice_no,row('შეკვეთა',invoice.id)+row('გამოცემის თარიღი',new Date(invoice.issued_at).toLocaleString('ka-GE'))+invoice.lines.map(l=>row(l.title,l.quantity+' × '+cash(l.unit_pence)+' · '+Object.values(l.options||{}).join(' / '))).join('')+row('პროდუქტები',cash(invoice.subtotal_pence))+row('ფასდაკლება',cash(invoice.discount_pence))+row('მიწოდება',cash(invoice.shipping_pence))+row('ჯამი',cash(invoice.total_pence))+row('სტატუსი',labels[invoice.payment_status])+button('JSON ჩამოტვირთვა','local-finance-invoice-download:'+invoice.id)):'')+section('ინვოისები',orders.filter(o=>o.invoice_no).map(o=>row('TEST-INV-'+o.invoice_no,cash(o.total_pence)+' · '+labels[o.payment_status],button('ნახვა','local-finance-invoice:'+o.id))).join(''))+'<p>სატესტო დოკუმენტი — არ არის საგადასახადო ინვოისი.</p>',false);
  }
  if(page==='return-request'||page==='return-status')return shell('სატესტო დაბრუნებები',section('შეკვეთები',orders.filter(o=>o.refund_status||o.payment_status==='refunded'||(o.status==='delivered'&&o.payment_status==='paid')).map(o=>row(o.id,cash(o.total_pence)+' · '+(labels[o.refund_status]||labels[o.payment_status]),o.status==='delivered'&&o.payment_status==='paid'&&!o.refund_status?button('სრული დაბრუნების მოთხოვნა','local-finance-refund:'+o.id):'')).join(''))+'<p>გაუქმებულ გადახდილ შეკვეთაზე დაბრუნება ავტომატურია. მიწოდებულ ნივთზე საჭიროა ადმინისტრატორის დასტური.</p>',false);
  return shell('სატესტო გადახდები',section('ჩემი შეკვეთები',orders.map(o=>row(o.id,cash(o.total_pence)+' · '+labels[o.payment_status],o.payment_status==='unpaid'&&o.status!=='cancelled'?button('წარმატებული გადახდა','local-finance-pay:'+o.id+':success')+button('უარყოფის სიმულაცია','local-finance-pay:'+o.id+':declined'):o.invoice_no?button('ინვოისი','local-finance-invoice:'+o.id):'')).join(''))+section('ფინანსური ჟურნალი',(data.journal||[]).map(e=>row(labels[e.kind],cash(e.amount_pence)+' · '+e.order_id)).join(''))+section('გადახდის მცდელობები',(data.attempts||[]).map(a=>row(labels[a.outcome],a.order_id+' · '+new Date(a.created_at).toLocaleString('ka-GE'))).join('')),false);
 }
 function adminView(page){
  const wait=ready(true);if(wait)return wait;
  if(page==='admin-refunds')return shell('Refund მოთხოვნები',section('სრული დაბრუნებები',data.refunds.map(r=>row(r.order_id,cash(r.total_pence)+' · '+labels[r.status]+' · '+r.reason,r.status==='pending'?button('დამტკიცება','local-finance-review:'+r.id+':approved')+button('უარყოფა','local-finance-review:'+r.id+':rejected'):'')).join('')),true);
  if(page==='admin-tax')return shell('სატესტო ინვოისები',section('ინვოისების ჟურნალი',data.invoices.map(i=>row('TEST-INV-'+i.invoice_no,i.order_id+' · '+cash(i.total_pence)+' · '+(i.refunded?'დაბრუნებული':'გადახდილი'))).join(''))+button('JSON ანგარიში','local-finance-export')+'<p>საგადასახადო დოკუმენტი არ არის.</p>',true);
  if(page==='admin-payouts')return shell('გამყიდველების სატესტო ბალანსები',section('მაღაზიები',data.sellers.map(x=>row(x.name,'მოლოდინში '+cash(x.pending_balance)+' · მიწოდებული '+cash(x.delivered_balance))).join(''))+'<p>გატანა და გადარიცხვა გამორთულია.</p>',true);
  const a=data.totals;
  return shell('ფინანსური ანგარიშგება',section('GBP — სატესტო ჯამები',row('გადახდები',cash(a.captured))+row('დაბრუნებები',cash(a.refunded))+row('წმინდა ჯამი',cash(a.net))+row('გამყიდველების წილი',cash(a.sellers))+row('პლატფორმის წილი',cash(a.platform))+row('საკომისიო',cash(a.commission)))+button('JSON ანგარიში','local-finance-export')+section('უცვლელი ფინანსური ჟურნალი',data.journal.map(e=>row(labels[e.kind],cash(e.amount_pence)+' · '+e.order_id+' · საკომისიო '+cash(e.commission_pence))).join('')),true);
 }
 for(const p of [...accountPages,...adminPages]){const old=api.views[p];api.views[p]=()=>window.ShopEasyLocalBackend?(adminPages.includes(p)?adminView(p):customer(p)):old?old():'';}
 for(const p of ['order-details','success']){const old=api.views[p];api.views[p]=()=>{const html=old();return window.ShopEasyLocalBackend&&api.state.loggedIn?html.replace('</main>','<div style="padding:12px">'+button('სატესტო გადახდები / ინვოისი','route:payment-methods')+'</div></main>'):html;};}
 function download(filename,obj){const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 document.addEventListener('click',e=>{
  const act=e.target.closest('[data-act]')?.dataset.act||'';if(!window.ShopEasyLocalBackend||!act.startsWith('local-finance-'))return;
  e.preventDefault();e.stopImmediatePropagation();if(busy)return;
  const [a,id,status]=act.split(':');
  if(a==='local-finance-refresh'){error='';refresh(isAdmin());return;}
  if(!data||key!==context(isAdmin()))return;
  if(a==='local-finance-pay'){if(confirm('მხოლოდ სატესტო გადახდა — რეალური თანხა არ ჩამოიჭრება.')){if(!pendingPayment||pendingPayment.orderId!==id||pendingPayment.outcome!==status)pendingPayment={action:'pay',orderId:id,outcome:status,requestId:crypto.randomUUID()};refresh(false,pendingPayment);}}
  if(a==='local-finance-refund'){const reason=prompt('დაბრუნების მიზეზი (არ მიუთითო პირადი მონაცემები)');if(reason?.trim())refresh(false,{action:'refund_request',orderId:id,reason:reason.trim()});}
  if(a==='local-finance-review'&&confirm('დავადასტუროთ სატესტო დაბრუნების გადაწყვეტილება?'))refresh(true,{action:'review',requestId:id,status});
  if(a==='local-finance-invoice'){invoiceId=id;api.go('local-invoices');api.render();}
  if(a==='local-finance-invoice-download'){const o=data.orders?.find(x=>x.id===id&&x.invoice_no);if(o)download('TEST-INV-'+o.invoice_no+'.json',{mode:'test',notTaxInvoice:true,currency:'GBP',...o});}
  if(a==='local-finance-export'&&isAdmin())download('eshop-test-finance.json',data);
 },true);
 window.addEventListener('eshop-account-changed',()=>{data=null;key='';error='';invoiceId=null;pendingPayment=null;});
 window.addEventListener('hashchange',()=>{const p=location.hash.replace(/^#\/?/,'').split('?')[0];if([...accountPages,...adminPages].includes(p)){data=null;key='';error='';if(!busy&&api.state.localUserId)refresh(adminPages.includes(p));}});
})();