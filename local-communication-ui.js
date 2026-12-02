(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const s=api.safe,pages=new Set(['notifications','support','help-center','admin-helpdesk','seller-messages','communication-chat','notification-settings']);
 const titles={message:'ახალი შეტყობინება',ticket:'მხარდაჭერის ბილეთი',order:'შეკვეთა',shipment:'ამანათი'},states={open:'ღია',closed:'დახურული',processing:'მზადდება',prepared:'გამზადებულია',shipped:'გაგზავნილია',delivered:'მიწოდებულია',cancelled:'გაუქმებული'},authors={admin:'ადმინისტრაცია',seller:'გამყიდველი',customer:'მომხმარებელი'};
 let account=null,data=null,chat=null,selected=null,busy=false,dirty=false,error='',socket=null,reconnect=null,generation=0,archived=false,threadArchive=false,olderMessages=[],olderCursor=null,draft='',subjectDraft='',ticketDraft='',pending=null,connected=false,queued=null;
 const button=(t,a)=>'<button type="button" class="btn btn-white" style="min-height:44px" data-act="'+s(a)+'">'+s(t)+'</button>';
 const row=(t,d,b='')=>'<div class="p4-setting-row"><div style="min-width:0;overflow-wrap:anywhere"><b>'+s(t)+'</b><small>'+s(d)+'</small></div><div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end">'+b+'</div></div>';
 const section=(t,b)=>'<div class="p4-section"><h2>'+s(t)+'</h2></div><div class="p4-white-list">'+(b||'<p style="padding:12px">ჩანაწერები არ არის.</p>')+'</div>';
 const date=v=>new Date(v).toLocaleString('ka-GE');
 function shell(t,b,admin=false){return api.p4Page(t,'ლოკალური კომუნიკაცია','COMMUNICATION / LOCAL','<p role="status">'+(connected?'● რეალურ დროში დაკავშირებულია':'○ ლოკალური კავშირის რეჟიმი')+'</p><div style="display:flex;flex-wrap:wrap;gap:6px">'+button('შეტყობინებები','route:notifications')+button('მხარდაჭერა','route:support')+(admin?button('ადმინისტრაცია','route:admin-dashboard'):'')+button('განახლება','local-comm-refresh')+'</div>'+b,{admin});}
 function badge(){for(const el of document.querySelectorAll('[data-act="route:notifications"]')){el.setAttribute('aria-label','შეტყობინებები: '+(data?.unread||0)+' წაუკითხავი');let mark=el.querySelector('[data-local-notice-count]');if(!mark){mark=el.querySelector('small')||document.createElement('small');mark.dataset.localNoticeCount='1';if(!mark.parentNode)el.append(mark);}mark.textContent=data?.unread?String(data.unread):'';}}
 function render(){if(pages.has(api.state.page))api.render();badge();}
 async function request(body,thread,before){
  const uid=account,url='/api/v1/account/communication'+(body?'':'?'+new URLSearchParams({userId:uid,...(thread?{thread}:{}),...(before?{before}:{})}));
  const r=await fetch(url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:body?JSON.stringify({...body,userId:uid}):undefined});
  const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');if(account!==uid)throw Error('account_changed');return d;
 }
 async function refresh(body){
  if(!account)return;if(busy){if(body)queued=body;else dirty=true;return;}busy=true;const epoch=generation,previous=JSON.stringify([data,chat,error]);
  try{
   const next=await request(body);if(epoch!==generation)return;
   data=next;error='';
   if(next.opened){if(selected!==next.opened){olderMessages=[];olderCursor=null;draft='';}selected=next.opened;if(api.state.page!=='communication-chat')api.go('communication-chat');}
   if(selected&&api.state.page==='communication-chat'){
    const result=await request(null,selected);if(epoch!==generation)return;chat=result;
   }
   if(body){pending=null;if(body.action==='send'&&draft===body.body)draft='';if(body.action==='support_create'){if(subjectDraft===body.subject)subjectDraft='';if(ticketDraft===body.body)ticketDraft='';}}
  }catch(e){if(epoch===generation){error=e.message;if(body)api.toast('ოპერაცია ვერ შესრულდა: '+e.message);}}
  finally{if(epoch===generation){busy=false;if(body||previous!==JSON.stringify([data,chat,error]))render();else badge();if(queued){const next=queued;queued=null;queueMicrotask(()=>refresh(next));}else if(dirty){dirty=false;queueMicrotask(()=>refresh());}}}
 }
 function stop(){clearTimeout(reconnect);reconnect=null;const old=socket;socket=null;connected=false;if(old)old.close();}
 function connect(){
  if(window.ShopEasyCloudBackend){if(!account||reconnect)return;const epoch=generation;reconnect=setTimeout(()=>{reconnect=null;if(epoch===generation&&account){if(!document.hidden)refresh();connect();}},5000);return;}
  if(!account||!window.ShopEasyLocalBackend||socket)return;
  const epoch=generation,ws=new WebSocket('ws://'+location.host+'/api/v1/communication/live?userId='+encodeURIComponent(account));socket=ws;
  ws.onopen=()=>{if(epoch!==generation)return;connected=true;render();};
  ws.onmessage=e=>{if(epoch!==generation)return;try{const m=JSON.parse(e.data);if(m.type==='changed'||m.type==='ready')refresh();}catch{}};
  ws.onerror=()=>{};
  ws.onclose=()=>{if(socket!==ws)return;socket=null;connected=false;if(epoch===generation&&account){render();reconnect=setTimeout(connect,2500);}};
 }
 function reset(){
  if(window.ShopEasyPublicStore)return;
  generation++;stop();account=api.state.localUserId||null;data=null;chat=null;selected=null;busy=false;dirty=false;error='';archived=false;threadArchive=false;olderMessages=[];olderCursor=null;draft='';subjectDraft='';ticketDraft='';pending=null;queued=null;
  if(account){connect();refresh();}else render();
 }
 function listThreads(kind){
  return section(threadArchive?'არქივირებული საუბრები':'საუბრები',(data.threads||[]).filter(t=>t.kind===kind&&t.archived===threadArchive).map(t=>row(t.subject,(t.seller_name?t.seller_name+' · ':'')+states[t.status]+' · '+t.unread+' წაუკითხავი',button('გახსნა','local-comm-open:'+t.id)+button(t.archived?'აღდგენა':'არქივი','local-comm-thread-archive:'+t.id+':'+(!t.archived)))).join(''))+button(threadArchive?'აქტიური საუბრები':'საუბრების არქივი','local-comm-toggle-threads');
 }
 function form(id,body,caption){return '<form id="'+id+'" class="p4-white-list" style="padding:12px;display:grid;gap:8px">'+body+'<button type="submit" class="btn btn-purple btn-full" style="min-height:44px">'+caption+'</button></form>';}
 function textArea(name,value,label){return '<label class="phase-label">'+s(label)+'<textarea id="'+name+'" name="'+name+'" class="phase-input" style="width:100%;min-height:90px" maxlength="1500" required>'+s(value)+'</textarea></label>';}
 function view(page){
  if(!account)return shell('ანგარიში','<p>შედი ანგარიშში.</p>'+button('შესვლა','route:login'));
  if(page==='admin-helpdesk'&&api.state.localRole!=='admin')return '<main class="screen"><p>წვდომა შეზღუდულია</p></main>';
  if(!data)return shell('იტვირთება','<p>'+s(error||'მონაცემების ჩატვირთვა…')+'</p>');
  if(page==='notifications'||page==='notification-settings'){
   const list=archived?data.archive:data.notifications;
   return shell('შეტყობინებები',row('წაუკითხავი',String(data.unread))+button(archived?'აქტიური შეტყობინებები':'არქივი','local-comm-toggle-notices')+button('ყველას წაკითხვა','local-comm-read-all')+section(archived?'არქივი':'შეტყობინებები',list.map(n=>row((n.read_at?'':'● ')+titles[n.kind],(states[n.state]||'')+' · '+date(n.created_at),(n.kind==='message'||n.kind==='ticket'?button('საუბარი','local-comm-open:'+n.object_id):button('ნახვა','route:'+(n.kind==='shipment'?'tracking':'orders')))+button(n.read_at?'წაუკითხავი':'წაკითხული','local-comm-notice-read:'+n.id+':'+(!n.read_at))+button(n.archived_at?'აღდგენა':'არქივი','local-comm-notice-archive:'+n.id+':'+(!n.archived_at)))).join('')));
  }
  if(page==='communication-chat'){
   if(!selected)return shell('მიმოწერა',button('მხარდაჭერა','route:support')+button('გამყიდველთან მიმოწერა','route:seller-messages'));
   if(!chat||chat.thread.id!==selected)return shell('მიმოწერა','<p>'+s(error||'იტვირთება…')+'</p>');
   const t=chat.thread,all=[...olderMessages,...chat.messages].filter((m,i,a)=>a.findIndex(x=>x.id===m.id)===i),last=chat.messages.at(-1);
   return shell(t.subject,row(t.seller_name||'მხარდაჭერის ბილეთი',states[t.status],t.kind==='support'?button(t.status==='open'?'დახურვა':'გახსნა','local-comm-ticket:'+t.id+':'+(t.status==='open'?'closed':'open')):'')+
    ((olderMessages.length?olderCursor:chat.older)?button('ძველი შეტყობინებები','local-comm-older'):'')+
    '<div class="p4-white-list" style="padding:12px;display:grid;gap:10px">'+all.map(m=>'<div style="max-width:90%;overflow-wrap:anywhere;white-space:pre-wrap;padding:10px;border-radius:14px;background:'+(m.mine?'#f0e2ff':'#fff0bd')+';color:#261b32;justify-self:'+(m.mine?'end':'start')+'"><small>'+s(m.mine?'მე':authors[m.author])+' · '+s(date(m.created_at))+'</small><p style="margin:5px 0">'+s(m.body)+'</p></div>').join('')+'</div>'+
    (last?button('მონიშნე წაკითხულად','local-comm-thread-read:'+last.id):'')+
    (t.status==='open'?form('localChatForm',textArea('localChatBody',draft,'შეტყობინება'),'გაგზავნა'):'<p>ბილეთი დახურულია.</p>')+(error?'<p>'+s(error)+'</p>':''));
  }
  if(page==='seller-messages')return shell('შეკვეთების მიმოწერა',section('მიმოწერის დაწყება',data.contexts.map(c=>row(c.seller_name,c.order_id,button('საუბარი','local-comm-seller:'+c.order_id+':'+c.seller_id))).join(''))+listThreads('seller'));
  if(page==='admin-helpdesk')return shell('Helpdesk',listThreads('support'),true);
  return shell('მხარდაჭერის ცენტრი',form('localTicketForm','<label class="phase-label">თემა<input id="localTicketSubject" name="subject" class="phase-input" maxlength="120" required value="'+s(subjectDraft)+'"></label>'+textArea('localTicketBody',ticketDraft,'აღწერა'),'ბილეთის შექმნა')+button('გამყიდველთან მიმოწერა','route:seller-messages')+listThreads('support'));
 }
 for(const p of pages){const old=api.views[p];api.views[p]=()=>window.ShopEasyLocalBackend?view(p):old?old():'';}
 document.addEventListener('input',e=>{if(e.target.id==='localChatBody')draft=e.target.value;if(e.target.id==='localTicketSubject')subjectDraft=e.target.value;if(e.target.id==='localTicketBody')ticketDraft=e.target.value;});
 document.addEventListener('submit',e=>{
  const id=e.target.getAttribute('id');if(!window.ShopEasyLocalBackend||!['localChatForm','localTicketForm'].includes(id))return;
  e.preventDefault();e.stopImmediatePropagation();if(!account)return;
  const d=Object.fromEntries(new FormData(e.target));const b=id==='localTicketForm'?{action:'support_create',subject:d.subject,body:d.localTicketBody}:{action:'send',threadId:selected,body:d.localChatBody};
  const key=JSON.stringify(b);if(!pending||pending.key!==key)pending={key,request:{...b,requestId:crypto.randomUUID()}};refresh(pending.request);
 },true);
 document.addEventListener('click',async e=>{
  const act=e.target.closest('[data-act]')?.dataset.act||'';if(!window.ShopEasyLocalBackend||!act.startsWith('local-comm-'))return;
  e.preventDefault();e.stopImmediatePropagation();if(!account)return;const [a,b,c]=act.split(':');
  if(a==='local-comm-refresh'){error='';refresh();}
  if(a==='local-comm-toggle-notices'){archived=!archived;render();}
  if(a==='local-comm-toggle-threads'){threadArchive=!threadArchive;render();}
  if(a==='local-comm-open'){if(selected!==b){selected=b;chat=null;olderMessages=[];olderCursor=null;draft='';pending=null;}api.go('communication-chat');refresh();}
  if(a==='local-comm-seller')refresh({action:'seller_open',orderId:b,sellerId:c});
  if(a==='local-comm-ticket')refresh({action:'ticket_status',threadId:b,status:c});
  if(a==='local-comm-thread-read')refresh({action:'thread_read',threadId:selected,lastRead:b});
  if(a==='local-comm-thread-archive')refresh({action:'thread_archive',threadId:b,archived:c==='true'});
  if(a==='local-comm-notice-read'||a==='local-comm-notice-archive')refresh({action:a==='local-comm-notice-read'?'notification_read':'notification_archive',notificationId:b,value:c==='true'});
  if(a==='local-comm-read-all')refresh({action:'notifications_read_all'});
  if(a==='local-comm-older'&&chat&&!busy){busy=true;const epoch=generation,tid=selected;try{const d=await request(null,tid,olderMessages.length?olderCursor:chat.older);if(epoch===generation&&selected===tid){olderMessages=[...d.messages,...olderMessages];olderCursor=d.older;}}catch(e){api.toast(e.message);}finally{if(epoch===generation){busy=false;render();if(dirty){dirty=false;refresh();}}}}
 },true);
 window.addEventListener('eshop-account-changed',reset);
 window.addEventListener('hashchange',()=>{if(pages.has(location.hash.replace(/^#\/?/,'').split('?')[0])&&account)refresh();});
 window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',()=>{if(account)connect();});
 if(api.state.localUserId)reset();
})();
