(()=>{
'use strict';
const api=window.ShopEasyStudio;if(!api||!window.ShopEasyPublicStore)return;
const {state,views,safe:s,render}=api;
const active=()=>!!state.localUserId;
const isFounder=()=>active()&&state.publicFounder===true&&state.localRole==='admin';
const states={pending:'განხილვაში',approved:'დამტკიცებულია',rejected:'უარყოფილია'};
const button=(text,action,primary=false)=>'<button type="button" class="btn '+(primary?'btn-purple':'btn-white')+'" data-act="'+s(action)+'">'+s(text)+'</button>';
const blank=()=>({parentId:'',segments:[''],brand:'',note:'',open:false});
let draft=blank(),seller=null,founder=null,review=null,flash={seller:'',admin:''},errors={},activeReq={},filters='pending',countCheck=0,countTimer=null,queueOffset=0,adminScopeKey='',knownPending=null;
const route=()=>state.page;
const queueParams=()=>{
 const [page,params]=location.hash.replace(/^#\/?/,'').split('?');if(page!=='admin-requests')return null;
 const q=new URLSearchParams(params),kind=q.get('kind')||'all',value=q.get('filter')||'pending';
 if(kind==='store'||kind==='all'&&value==='suspended')return null;
 return {status:['all','pending','approved','rejected'].includes(value)?value:'pending',kind:['category','brand'].includes(kind)?kind:'all',offset:queueOffset};
};
const onFounderRoute=()=>route()==='admin-taxonomy-requests'||(route()==='admin-requests'&&!!queueParams());
function syncAdminScope(){
 const q=queueParams(), key=q?q.status+':'+q.kind:'legacy';
 if(key===adminScopeKey)return;
 adminScopeKey=key;queueOffset=0;founder=null;review=null;flash.admin='';errors.admin='';
 activeReq.admin?.abort();delete activeReq.admin;
}
const onFounderNotice=()=>['notifications','notification-settings'].includes(route())&&isFounder();
const sellerPage=()=>['seller-products','seller-taxonomy-requests'].includes(route());
const statusLabel=x=>states[x]||'უცნობი';
function refreshUI(kind){if(kind==='admin'?(onFounderRoute()||onFounderNotice()):sellerPage())render();}
function status(name,role='status'){return '<p class="se-tax-status" role="'+role+'">'+s(name)+'</p>';}
const msg=e=>({application_rejection_reason_required:'მიუთითე უარის მიზეზი. მას განმცხადებელი დაინახავს.',invalid_taxonomy_filter:'მოთხოვნის ფილტრი არასწორია.',taxonomy_fulfillment_required:'დასამტკიცებლად აირჩიე მოთხოვნის შესაბამისი რეალური ჩანაწერები.',taxonomy_category_mismatch:'არჩეული კატეგორია არ ემთხვევა მოთხოვნილ ქვეკატეგორიების გზას.',taxonomy_category_png_required:'ქვეკატეგორიას მიამაგრე PNG ფოტო და ხელახლა სცადე.',taxonomy_brand_mismatch:'არჩეული ბრენდის სახელი არ ემთხვევა მოთხოვნას.',taxonomy_parent_unavailable:'არჩეული მშობელი კატეგორია აღარ არის აქტიური. სხვა კატეგორია აირჩიე.',taxonomy_request_already_reviewed:'მოთხოვნა უკვე განხილულია. განაახლე სია.',taxonomy_request_limit:'მოთხოვნების რაოდენობას ლიმიტი აქვს. სცადე მოგვიანებით.',forbidden:'მოქმედებაზე წვდომა არ გაქვს.',seller_not_approved:'მოთხოვნის გაგზავნა შეუძლია მხოლოდ დამტკიცებულ მაღაზიას.',taxonomy_request_pending:'ასეთი მოთხოვნა უკვე განიხილება.',taxonomy_request_exists:'ასეთი მოთხოვნა უკვე განიხილება.',invalid_request:'შეამოწმე ველები.',invalid_taxonomy_request:'შეამოწმე ველები და მიუთითე სწორი მშობელი კატეგორია.',taxonomy_request_not_pending:'მოთხოვნა უკვე განხილულია. განაახლე სია.',taxonomy_target_mismatch:'აირჩიე მოთხოვნის შესაბამისი რეალური კატეგორია და ბრენდი.',invalid_taxonomy_target:'აირჩიე მოთხოვნის შესაბამისი რეალური კატეგორია და ბრენდი.',request_timeout:'კავშირს პასუხი არ აქვს. სცადე ხელახლა.'})[e]||'მოთხოვნა ვერ შესრულდა. სცადე ხელახლა.';
async function request(kind,body=null,{quiet=false}={}){
 if(kind==='admin')syncAdminScope();
 if(!active()||(kind==='admin'&&!isFounder())||activeReq[kind]||(quiet&&(document.hidden||review)))return false;
 const actor=state.localUserId,ctl=new AbortController(),q=kind==='admin'?queueParams():null;activeReq[kind]=ctl;
 if(!quiet)errors[kind]='';
 const timer=setTimeout(()=>ctl.abort(),10000);
 try{
  const path='/api/v1/'+kind+'/taxonomy-requests';
  const fetchData=async payload=>{
   const query=new URLSearchParams({fresh:String(Date.now()),...(q?{queueStatus:q.status,queueKind:q.kind,queueOffset:String(q.offset)}:{})});
   const uri=payload?path:path+'?'+query;
   const res=await fetch(uri,{credentials:'same-origin',cache:'no-store',signal:ctl.signal,...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})});
   const data=await res.json();if(!res.ok)throw Error(data.error||'request_failed');return data;
  };
  let data=await fetchData(body);

  if(activeReq[kind]!==ctl||actor!==state.localUserId)return false;
  if(body){if(kind==='seller'){draft=blank();draft.open=true;flash.seller='მოთხოვნა გაგზავნილია. სტატუსი ისტორიაში გამოჩნდება.';}
   else{review=null;flash.admin='გადაწყვეტილება შენახულია.';}}
  if((!Array.isArray(data.requests)||q)&&body)data=await fetchData(null);
  if(activeReq[kind]!==ctl||actor!==state.localUserId)return false;
  if(!Array.isArray(data.requests)||!Number.isSafeInteger(data.pending)||data.pending<0||data.requests.some(x=>x?.status==='pending')&&data.pending===0||q&&(!Number.isSafeInteger(data.total)||data.total<0))throw Error('request_failed');
  if(kind==='seller'){seller=data;if(body&&isFounder())queueMicrotask(()=>void request('admin'));}else {founder=data;knownPending=data.pending;paintShortcut();}
  errors[kind]='';
  return true;
 }catch(e){if(activeReq[kind]===ctl&&actor===state.localUserId)errors[kind]=msg(e.name==='AbortError'?'request_timeout':e.message);return false;}
 finally{clearTimeout(timer);if(activeReq[kind]===ctl){delete activeReq[kind];if(!quiet||!review)refreshUI(kind);if(kind==='admin')scheduleFounderPoll();}}
}
function catName(x){return x?.title||x?.name||'';}
const normalizeName=x=>String(x||'').normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
function catPath(cats,id){const keyed=new Map((cats||[]).map(x=>[String(x.id),x])),out=[];let cursor=keyed.get(String(id));
 while(cursor&&out.length<12){out.unshift(catName(cursor));cursor=keyed.get(String(cursor.parent_id??cursor.parentId));}
 return out.filter(Boolean).join(' → ');
}
function widget({categoryId,categories=[],brands=[]}={}){
 if(!active())return '';
 const parent=draft.parentId||String(categoryId||''),path=catPath(categories,parent),next=draft.segments.map(x=>x.trim()).filter(Boolean);
 const selects=categories.map(x=>'<option value="'+s(x.id)+'" '+(String(x.id)===parent?'selected':'')+'>'+s(catPath(categories,x.id))+'</option>').join('');
 const rows=draft.segments.map((value,i)=>'<div class="se-tax-step"><label>ქვეკატეგორია '+(i+1)+'<input type="text" class="phase-input" data-tax-segment="'+i+'" maxlength="100" value="'+s(value)+'"></label>'+(i?button('ამ ველის მოცილება','seller-tax-remove:'+i):'')+'</div>').join('');
 return '<details class="se-tax-box" data-seller-taxonomy'+(draft.open?' open':'')+'><summary>ახალი ქვეკატეგორია ან ბრენდი მოითხოვე</summary><p>აირჩიე არსებული კატეგორია. შეგიძლია მოითხოვო მხოლოდ ბრენდი, მხოლოდ ქვეკატეგორია ან ორივე.</p>'+
  '<label>არსებული კატეგორია<select class="phase-input" aria-label="არსებული კატეგორია" data-tax-parent><option value="">აირჩიე კატეგორია</option>'+selects+'</select></label>'+
  '<p class="se-tax-breadcrumb" data-tax-crumb data-root-path="'+s(path)+'">'+s([path||'კატეგორია',...(next.length?next:['ქვეკატეგორია'])].join(' → '))+'</p>'+
  '<div class="se-tax-entry-grid"><div>'+rows+(draft.segments.length<5?button('შემდეგი ქვეკატეგორიის დამატება','seller-tax-add'):'')+'</div><label>ბრენდი (არასავალდებულო)<input class="phase-input" type="text" data-tax-brand maxlength="100" value="'+s(draft.brand)+'"></label></div>'+
  '<label>კომენტარი (არასავალდებულო)<textarea class="phase-input" data-tax-note maxlength="500" rows="2">'+s(draft.note)+'</textarea></label>'+
  (errors.seller?status(errors.seller,'alert'):'')+(flash.seller?'<p class="se-tax-sent" role="status"><b>მოთხოვნა გაგზავნილია</b><span>დამაარსებელი განიხილავს. პასუხი გამოჩნდება ისტორიაში.</span></p>':'')+
  '<button type="button" class="btn btn-purple btn-full" data-act="seller-tax-send"'+(activeReq.seller?' disabled':'')+'>'+(activeReq.seller?'იგზავნება…':'მოთხოვნის გაგზავნა')+'</button>'+button('ჩემი მოთხოვნების ისტორია','route:seller-taxonomy-requests')+'</details>';
}
api.sellerTaxonomyWidget=widget;
function reqPath(x,isAdmin){
 const segments=Array.isArray(x.segments)?x.segments:Array.isArray(x.requested_segments)?x.requested_segments:[];
 return [x.parentPath||x.parent_path||x.parentTitle||x.parent_title||catPath(isAdmin?founder?.categories:seller?.categories,x.parentId)||'არსებული კატეგორია',...segments].filter(Boolean).join(' → ');
}
function reqBrand(x){return x.brand??x.requested_brand??x.brand_name??'';}
function cards(rows,isAdmin=false){
 return rows.map(x=>'<article class="se-tax-card"><header><div><p class="se-tax-type">'+(reqBrand(x)?(x.segments?.length?'ქვეკატეგორია და ბრენდი':'ბრენდის მოთხოვნა'):'ქვეკატეგორიის მოთხოვნა')+'</p><h2>'+s(reqPath(x,isAdmin)||'კატალოგის მოთხოვნა')+'</h2></div><span class="se-tax-pill" data-status="'+s(x.status)+'">'+s(statusLabel(x.status))+'</span></header>'+
  (reqBrand(x)?'<p><b>მოთხოვნილი ბრენდი:</b> '+s(reqBrand(x))+'</p>':'')+
  (isAdmin&&(x.store_name||x.storeName)?'<p><b>მაღაზია:</b> '+s(x.store_name||x.storeName)+'</p>':'')+
  ((x.created_at||x.createdAt)&&Number.isFinite(Date.parse(x.created_at||x.createdAt))?'<p><b>მიღებულია:</b> '+s(new Date(x.created_at||x.createdAt).toLocaleString('ka-GE'))+'</p>':'')+
  (x.note?'<p><b>კომენტარი:</b> '+s(x.note)+'</p>':'')+
  (x.review_note||x.reviewNote?'<p><b>გადაწყვეტილების კომენტარი:</b> '+s(x.review_note||x.reviewNote)+'</p>':'')+
  (x.categoryId?'<p><b>არჩეული კატეგორია:</b> '+s(catPath(isAdmin?founder?.categories:seller?.categories,x.categoryId)||'მითითებულია')+'</p>':'')+
  (x.brandId?'<p><b>არჩეული ბრენდი:</b> '+s((isAdmin?founder?.brands:seller?.brands)?.find(b=>String(b.id)===String(x.brandId))?.name||reqBrand(x)||'მითითებულია')+'</p>':'')+
  (isAdmin&&x.status==='pending'?(review?.id===x.id?reviewFields(x):button('განხილვა','seller-tax-review:'+x.id,true)):'')+'</article>').join('');
}
function reviewFields(item){
 const categories=founder?.categories||[],brands=founder?.brands||[];
 const choices=(xs,value,fn)=>'<option value="">აირჩიე</option>'+xs.map(x=>'<option value="'+s(x.id)+'" '+(String(x.id)===String(value)?'selected':'')+'>'+s(fn(x))+'</option>').join('');
 const segments=item.segments||[];let parent=item.parentId,title='';
 for(const segment of segments){const child=categories.find(x=>String(x.parentId??x.parent_id)===String(parent)&&normalizeName(catName(x))===normalizeName(segment));if(!child){title=segment;break;}parent=child.id;}
 const categoryLink=title?'route:admin-subcategories?new=1&mode=subcategory&parent='+encodeURIComponent(parent||'')+'&title='+encodeURIComponent(title):'route:admin-subcategories'+(parent?'?node='+encodeURIComponent(parent):'');
 const terminal=parent&&!title&&!categories.some(x=>String(x.parentId??x.parent_id)===String(parent));
 const brandLink=reqBrand(item)?'route:admin-brands?new=1&title='+encodeURIComponent(reqBrand(item))+(terminal?'&leaf='+encodeURIComponent(parent):''):'route:admin-brands';
 return '<form id="se-taxonomy-review"><p>თუ ჩანაწერი არ არსებობს, ჯერ შექმენი კატალოგში, შემდეგ დაბრუნდი და მიაბი მოთხოვნას.</p>'+
  '<div class="se-tax-controls">'+button(title?'ქვეკატეგორიის შექმნა':'კატეგორიების მართვა',categoryLink)+button(reqBrand(item)?'ბრენდის შექმნა':'ბრენდების მართვა',brandLink)+'</div>'+
  (item.segments?.length?'<label>არსებული კატეგორია<select class="phase-input" aria-label="არსებული კატეგორია" name="categoryId">'+choices(categories,review.categoryId,x=>catPath(categories,x.id)||catName(x))+'</select></label>':'')+
  (reqBrand(item)?'<label>არსებული ბრენდი<select class="phase-input" aria-label="არსებული ბრენდი" name="brandId">'+choices(brands,review.brandId,catName)+'</select></label>':'')+
  '<label>გადაწყვეტილების კომენტარი (განმცხადებელი დაინახავს; უარისას აუცილებელია)<textarea class="phase-input" name="note" rows="2" maxlength="500">'+s(review.note||'')+'</textarea></label>'+
  '<div class="se-tax-controls"><button type="submit" class="btn btn-purple" value="approved">დამტკიცება</button><button type="submit" class="btn btn-white" value="rejected">უარყოფა</button>'+button('გაუქმება','seller-tax-review-cancel')+'</div></form>';
}
function shell(title,body,admin=false){
 return '<main class="screen p4-screen se-account-page has-nav se-taxonomy-page'+(admin?' se-admin p4-admin-screen':'')+'"><div class="se-account-toolbar">'+button(admin?'პანელი':'ჩემი მაღაზია',admin?'route:admin-dashboard':'route:seller-dashboard')+'<span>ShopEasy</span></div><header class="se-account-intro"><div><p>'+(admin?'დამაარსებლის სივრცე':'გამყიდველის სივრცე')+'</p><h1>'+s(title)+'</h1></div></header>'+body+'</main>';
}
function history(){
 if(window.ShopEasyAccountLoading)return status('ანგარიში მოწმდება…');
 if(!active())return status('მოთხოვნების სანახავად შედი ანგარიშში.')+button('შესვლა','route:login');
 if(!seller&&!activeReq.seller&&!errors.seller)queueMicrotask(()=>void request('seller'));
 return '<div class="se-tax-controls">'+button('განახლება','seller-tax-history-refresh')+button('პროდუქტები','route:seller-products')+'</div>'+
  (errors.seller?status(errors.seller,'alert'):'')+(seller?(seller.requests.length?cards(seller.requests):status('კატალოგის მოთხოვნები არ არის.')):!errors.seller?status('ისტორია იტვირთება…'):'');
}
api.sellerTaxonomyHistory=()=>route()==='seller-taxonomy-requests'?history():
 '<div class="se-tax-controls">'+button('კატალოგის მოთხოვნების ისტორია','route:seller-taxonomy-requests')+'</div>';
views['seller-taxonomy-requests']=()=>shell('კატალოგის მოთხოვნების ისტორია',history());
function adminView(){
 if(window.ShopEasyAccountLoading)return shell('კატალოგის მოთხოვნები',status('ანგარიში მოწმდება…'),true);
 if(!isFounder())return shell('კატალოგის მოთხოვნები',status('წვდომა აქვს მხოლოდ დამაარსებელს.','alert'),true);
 syncAdminScope();
 if(!founder&&!activeReq.admin&&!errors.admin)queueMicrotask(()=>void request('admin'));
 const tabs=[['pending','განსახილველი'],['all','ყველა'],['approved','დამტკიცებული'],['rejected','უარყოფილი']].map(([key,title])=>'<button type="button" class="btn '+(filters===key?'btn-purple':'btn-white')+'" aria-pressed="'+(filters===key)+'" data-act="seller-tax-filter:'+key+'">'+s(title+(key==='pending'&&founder?' · '+pendingCount():'') )+'</button>').join('');
 const records=founder?.requests?.filter(x=>filters==='all'||x.status===filters)||[];
 return shell('კატალოგის მოთხოვნები',button('განაცხადების ერთიანი რიგი','route:admin-requests?filter=pending')+'<section class="se-tax-inbox-hero"><div><p>მაღაზიებისგან მიღებული მოთხოვნები</p><h2>'+s(founder?pendingCount()+' განსახილველი მოთხოვნა':'განაცხადების რიგი')+'</h2></div>'+button('განახლება','seller-tax-admin-refresh')+'</section><div class="se-tax-controls" role="group" aria-label="მოთხოვნის სტატუსი">'+tabs+'</div>'+
  (errors.admin?status(errors.admin,'alert'):'')+(flash.admin?status(flash.admin):'')+
  (founder?(records.length?'<div class="se-tax-queue">'+cards(records,true)+'</div>':status('ამ სტატუსით მოთხოვნები არ არის.')):!errors.admin?status('მოთხოვნები იტვირთება…'):''),true);
}
views['admin-taxonomy-requests']=adminView;
api.founderTaxonomyQueue=()=>{
 if(!isFounder()||!queueParams())return '';
 syncAdminScope();
 if(!founder&&!activeReq.admin&&!errors.admin)queueMicrotask(()=>void request('admin'));
 const records=founder?.requests||[];
 const paging=founder&&(queueOffset>0||queueOffset+30<founder.total);
 return '<section class="se-unified-queue-section" aria-labelledby="se-catalog-queue-title"><div class="se-founder-inbox-head"><div><h2 id="se-catalog-queue-title">ქვეკატეგორიებისა და ბრენდების მოთხოვნები'+(founder?' · '+s(founder.total):'')+'</h2><p>დამტკიცებამდე მიუთითე კატალოგში უკვე შექმნილი შესაბამისი ჩანაწერები.</p></div>'+button('განახლება','seller-tax-admin-refresh')+'</div>'+
  (errors.admin?status(errors.admin,'alert'):'')+(flash.admin?status(flash.admin):'')+
  (founder?(records.length?'<div class="se-tax-queue">'+cards(records,true)+'</div>':status('ამ ფილტრით მოთხოვნები არ არის.')):!errors.admin?status('კატალოგის მოთხოვნები იტვირთება…'):'')+
  (paging?'<div class="se-tax-controls">'+(queueOffset>0?button('წინა კატალოგის გვერდი','seller-tax-admin-page:prev'):'')+(queueOffset+30<founder.total?button('შემდეგი კატალოგის გვერდი','seller-tax-admin-page:next'):'')+'</div>':'')+'</section>';
};
const pendingCount=()=>knownPending??0;
api.founderTaxonomyPending=()=>isFounder()?pendingCount():0;
function paintShortcut(){
 for(const el of document.querySelectorAll('[data-taxonomy-pending]'))el.textContent=founder?pendingCount()+' განსახილველი':'შემოწმება…';
 window.dispatchEvent(new CustomEvent('eshop-taxonomy-pending',{detail:{pending:api.founderTaxonomyPending()}}));
}
function scheduleFounderPoll(delay=40000){
 clearTimeout(countTimer);
 if(isFounder()&&!document.hidden)countTimer=setTimeout(founderPoll,delay);
}
function founderPoll(){
 if(!isFounder()||document.hidden)return;
 if(!review&&!activeReq.admin){countCheck=Date.now();void request('admin',null,{quiet:true});}
 scheduleFounderPoll();
}
api.refreshFounderTaxonomy=()=>{if(isFounder()&&!review){countCheck=Date.now();void request('admin');}};
api.founderTaxonomyNotice=()=>{
 if(!isFounder())return '';
 if(!activeReq.admin&&(!founder||Date.now()-countCheck>40000)&&Date.now()-countCheck>4000){countCheck=Date.now();queueMicrotask(()=>void request('admin',null,{quiet:true}));}
 const records=founder?.requests?.filter(x=>x.status==='pending').slice(0,3)||[];
 const details=records.length?'<ul class="se-tax-inbox-preview">'+records.map(x=>'<li><b>'+s(reqPath(x,true)||reqBrand(x)||'კატალოგის მოთხოვნა')+'</b>'+(x.storeName?'<span>მაღაზია: '+s(x.storeName)+'</span>':'')+'</li>').join('')+'</ul>':'';
 const summary=founder?pendingCount()+' განსახილველი მოთხოვნა':errors.admin?'რაოდენობა ვერ შემოწმდა':'მოთხოვნები მოწმდება…';
 return '<article class="se-tax-inbox-notice"><p>ახალი ქვეკატეგორიები და ბრენდები</p><h3>'+s(summary)+'</h3>'+details+
 (errors.admin?status(founder?'ნაჩვენებია ბოლო ცნობილი შედეგი. განახლება ვერ მოხერხდა.':errors.admin,'alert'):'')+
 '<div class="se-tax-controls">'+button('კატალოგის მოთხოვნების ნახვა','route:admin-taxonomy-requests',true)+(errors.admin?button('ხელახლა ცდა','seller-tax-admin-refresh'):'')+'</div></article>';
};
api.founderTaxonomyShortcut=()=>{
 if(!isFounder())return '';
 if(!founder&&!activeReq.admin&&Date.now()-countCheck>30000){countCheck=Date.now();queueMicrotask(()=>void request('admin',null,{quiet:true}));}
 return '<button type="button" class="se-admin-shortcut" data-act="route:admin-taxonomy-requests"><img src="/assets/icons/grid-purple.png" alt=""><span><b>კატალოგის მოთხოვნები</b><small data-taxonomy-pending aria-live="polite">'+(founder?pendingCount()+' განსახილველი':'შემოწმება…')+'</small></span><i aria-hidden="true">→</i></button>';
};
document.addEventListener('toggle',e=>{if(e.target.matches?.('[data-seller-taxonomy]'))draft.open=e.target.open;},true);
function capture(e){
 const el=e.target,box=el.closest?.('[data-seller-taxonomy]');if(!box){if(review&&el.form?.id==='se-taxonomy-review'&&['categoryId','brandId','note'].includes(el.name))review[el.name]=el.value;return;}
 if(el.hasAttribute('data-tax-parent'))draft.parentId=el.value;
 if(el.hasAttribute('data-tax-segment'))draft.segments[Number(el.dataset.taxSegment)]=el.value;
 if(el.hasAttribute('data-tax-brand'))draft.brand=el.value;
 if(el.hasAttribute('data-tax-note'))draft.note=el.value;
 const crumb=box.querySelector('[data-tax-crumb]'),sel=box.querySelector('[data-tax-parent]');
 if(crumb&&sel){const names=draft.segments.map(x=>x.trim()).filter(Boolean);crumb.textContent=[sel.value?sel.selectedOptions[0]?.textContent:'კატეგორია',...(names.length?names:['ქვეკატეგორია'])].join(' → ');}
}
document.addEventListener('input',capture,true);document.addEventListener('change',capture,true);
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.isComposing&&e.target.matches?.('[data-tax-segment],[data-tax-brand]')&&e.target.closest('[data-seller-taxonomy]')){
  e.preventDefault();e.stopImmediatePropagation();
 }
},true);
document.addEventListener('click',e=>{
 const hit=e.target.closest?.('[data-act^="seller-tax-"]');if(!hit)return;
 const [action,arg]=hit.dataset.act.split(':');e.preventDefault();e.stopImmediatePropagation();
 if(action==='seller-tax-add'&&!activeReq.seller&&draft.segments.length<5){draft.segments.push('');draft.open=true;render();queueMicrotask(()=>document.querySelector('[data-tax-segment="'+(draft.segments.length-1)+'"]')?.focus());}
 if(action==='seller-tax-remove'&&!activeReq.seller&&Number(arg)>0){draft.segments.splice(Number(arg),1);draft.open=true;render();}
 if(action==='seller-tax-send'&&!activeReq.seller){
  flash.seller='';draft.open=true;
  const parentId=hit.closest('[data-seller-taxonomy]')?.querySelector('[data-tax-parent]')?.value||'',parts=draft.segments.map(x=>x.trim()),segments=parts.filter(Boolean),brand=draft.brand.trim(),note=draft.note.trim().replace(/\s+/gu,' ');
  if(!parentId||(!segments.length&&!brand)||parts.slice(0,parts.findLastIndex(Boolean)).includes('')){errors.seller='აირჩიე კატეგორია და მიუთითე ერთი ქვეკატეგორია ან ბრენდი. ქვეკატეგორიების რიგში ცარიელი ველი არ დატოვო.';render();return;}
  hit.disabled=true;void request('seller',{action:'create',parentId,segments,brand,...(note?{note}:{})});
 }
 if(action==='seller-tax-history-refresh')void request('seller');
 if(action==='seller-tax-admin-refresh'&&isFounder())void request('admin');
 if(action==='seller-tax-admin-page'&&isFounder()&&queueParams()&&!activeReq.admin){queueOffset=Math.max(0,queueOffset+(arg==='next'?30:-30));founder=null;review=null;flash.admin='';render();void request('admin');}
 if(action==='seller-tax-filter'&&isFounder()){filters=arg;review=null;render();}
 if(action==='seller-tax-review'&&isFounder()){const entry=founder?.requests.find(x=>x.id===arg);if(!entry)return;review={id:arg};flash.admin='';errors.admin='';render();queueMicrotask(()=>document.querySelector('#se-taxonomy-review select')?.focus());}
 if(action==='seller-tax-review-cancel'&&isFounder()){review=null;render();}
},true);
document.addEventListener('submit',e=>{
 if(e.target.id!=='se-taxonomy-review')return;e.preventDefault();e.stopImmediatePropagation();
 if(!review||!isFounder()||activeReq.admin)return;
 const d=new FormData(e.target),x=founder?.requests.find(x=>x.id===review.id),status=e.submitter?.value;
 if(!x||!['approved','rejected'].includes(status))return;
 const categoryId=d.get('categoryId')||'',brandId=d.get('brandId')||'',note=String(d.get('note')||'').trim().replace(/\s+/gu,' ');
 Object.assign(review,{categoryId,brandId,note});
 if(status==='rejected'&&!note){errors.admin='მიუთითე უარის მიზეზი. მას განმცხადებელი დაინახავს.';render();queueMicrotask(()=>document.querySelector('#se-taxonomy-review textarea')?.focus());return;}
 if(status==='approved'&&((x.segments?.length&&!categoryId)||(reqBrand(x)&&!brandId))){errors.admin='დამტკიცებისთვის აირჩიე არსებული მოთხოვნილი ჩანაწერები.';render();return;}
 if(!confirm(status==='approved'?'დავადასტუროთ მოთხოვნის დამტკიცება?':'უარვყოთ მოთხოვნა?'))return;
 if(e.submitter)e.submitter.disabled=true;
 void request('admin',{action:'review',id:review.id,status,...(status==='approved'?{...(categoryId?{categoryId}:{}),...(brandId?{brandId}:{})}:{}),...(note?{note}:{})});
},true);
window.addEventListener('eshop-account-changed',()=>{for(const ctl of Object.values(activeReq))ctl.abort();activeReq={};draft=blank();seller=null;founder=null;review=null;errors={};flash={seller:'',admin:''};countCheck=0;knownPending=null;adminScopeKey='';queueOffset=0;clearTimeout(countTimer);paintShortcut();scheduleFounderPoll(0);});
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(countTimer);else scheduleFounderPoll(0);});
window.addEventListener('focus',()=>{if(Date.now()-countCheck>10000)scheduleFounderPoll(0);});
scheduleFounderPoll(0);
window.addEventListener('hashchange',()=>{syncAdminScope();if(!onFounderRoute())review=null;if(onFounderRoute()&&isFounder())void request('admin');else if(onFounderNotice()){countCheck=Date.now();void request('admin',null,{quiet:true});}else if(route()==='seller-taxonomy-requests'&&active())void request('seller');});
})();
