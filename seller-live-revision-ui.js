(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const s=api.safe, url='/api/v1/seller/catalog';
 const labels={seller_revision_stale:'საჯარო განცხადება შეიცვალა. მონახაზი აღარ შეესაბამება მას. საჭირო ტექსტი გადაიტანე უსაფრთხო ადგილას, შემდეგ გააუქმე მონახაზი და ხელახლა დაიწყე.',seller_revision_changed:'მონახაზი სხვა ფანჯარაში შეიცვალა. დახურე და ხელახლა გახსენი.',seller_image_unavailable:'ერთ-ერთი ფოტო მიუწვდომელია. აირჩიე საკუთარი ბიბლიოთეკის ფოტო.',seller_photo_limit:'შეამოწმე ძირითადი და ვარიანტების ფოტოები. საერთო რაოდენობა ხუთზე მეტი არ უნდა იყოს.',not_found:'ეს განცხადება აღარ არის საჯარო ან შენს მაღაზიას აღარ ეკუთვნის.'};
 let context;
 const still=x=>context===x&&x.config.current();
 async function call(x,action,data={}){
  const r=await fetch(url+'?userId='+encodeURIComponent(x.config.actor),{method:'POST',credentials:'same-origin',cache:'no-store',signal:x.controller.signal,
   headers:{'content-type':'application/json'},body:JSON.stringify({entity:'revision',action,data:{id:x.config.product.id,...data}})});
  const d=await r.json();if(!r.ok||!d.liveRevision)throw Error(d.error||'request_failed');return d.liveRevision;
 }
 function close(){
  if(!context)return;const x=context;context=null;x.controller.abort();if(x.dialog?.open)x.dialog.close();x.dialog?.remove();
 }
 function report(x,error=''){
  if(!still(x)||!x.dialog)return;
  x.dialog.querySelector('[data-rev-error]').textContent=labels[error]||'მოქმედება ვერ შესრულდა. სცადე ხელახლა.';
 }
 function render(x){
  if(!still(x)||!x.dialog)return;
  const {record,description,images}=x;
  const opts=x.config.files.filter(f=>!images.includes(f.path));
  const body=x.dialog.querySelector('[data-rev-body]');
  const choices=opts.map(f=>'<option value="'+s(f.path)+'">'+s(f.filename)+'</option>').join('');
  body.innerHTML='<p>აქ ჩასწორებული აღწერა და ფოტოები მყიდველისთვის მხოლოდ გამოქვეყნების შემდეგ გამოჩნდება. ფასი და მარაგი არ იცვლება. ახალი ფოტო ჯერ ბიბლიოთეკაში ატვირთე, მერე ამ მონახაზში აირჩიე.</p>'+
    (record.stale?'<p role="alert">'+s(labels.seller_revision_stale)+'</p>':'')+
    '<label><span>აღწერა</span><textarea rows="5" maxlength="2000" data-rev-description'+(record.stale?' readonly':'')+'>'+s(description)+'</textarea></label>'+
    '<ol class="se-live-revision-images">'+images.map((p,i)=>{
      const asset=x.config.files.find(f=>f.path===p);
      const thumb=asset?.previewUrl||'/assets/img/'+p;
      return '<li><img src="'+s(thumb)+'" loading="lazy" decoding="async" alt="ფოტო '+(i+1)+'">'+
       '<span>'+s(asset?.filename||('არსებული ფოტო '+(i+1)))+(i===0?' · მთავარი':'')+'</span>'+
       (!record.stale?'<div><button type="button" class="btn btn-white" data-rev-action="first" data-i="'+i+'"'+(i===0?' disabled':'')+'>მთავარი</button> <button type="button" class="btn btn-white" data-rev-action="remove" data-i="'+i+'">მოხსნა</button></div>':'')+'</li>';
    }).join('')+'</ol>'+
    (!record.stale&&images.length<5&&opts.length?
      '<label>ფოტო ბიბლიოთეკიდან<select data-rev-photo><option value="">აირჩიე ფოტო</option>'+choices+'</select></label>'+
      '<button class="btn btn-white" type="button" data-rev-action="add">ფოტოს დამატება</button>':'')+
    '<p data-rev-status role="status">'+s(x.notice||'')+'</p>'+
    '<div class="se-live-revision-buttons">'+(!record.stale?'<button class="btn btn-white" type="button" data-rev-action="save">მონახაზის შენახვა</button>':'')+
    (record.draft&&!record.stale?'<button class="btn btn-purple" type="button" data-rev-action="publish">ახალი ვერსიის გამოქვეყნება</button>':'')+
    (record.draft?'<button class="btn btn-white" type="button" data-rev-action="discard">მონახაზის გაუქმება</button>':'')+'</div>';
 }
 function set(x,record){
  x.record=record;
  const data=record.draft||record.current;
  x.description=data.description;x.images=[...data.images];render(x);
 }
 async function operate(x,kind){
  if(!still(x)||x.busy)return;
  const record=x.record, live=record.draft||record.current;
  x.dialog.querySelector('[data-rev-error]').textContent='';
  x.notice='';
  if(kind==='publish'){
   if(!record.draft||x.description.trim()!==live.description||JSON.stringify(x.images)!==JSON.stringify(live.images)){
    x.notice='გამოქვეყნებამდე შეინახე ბოლო ცვლილებები.';render(x);return;
   }
   if(!window.confirm('გამოვაქვეყნოთ მონახაზი და შევცვალოთ საჯარო აღწერა და ფოტოები?'))return;
  }
  if(kind==='discard'&&!window.confirm('გავაუქმოთ ეს მონახაზი? საჯარო პროდუქტი დარჩება უცვლელი.'))return;
  if(kind==='save'&&!x.images.length){x.notice='დაამატე მინიმუმ ერთი ფოტო.';render(x);return;}
  x.busy=true;
  const buttons=[...x.dialog.querySelectorAll('[data-rev-body] button:not([disabled]),[data-rev-body] select:not([disabled]),[data-rev-body] textarea:not([readonly])')];
  for(const b of buttons)b.disabled=true;
  try{
   const next=await call(x,kind,kind==='save'?
    {base:live.base,revision:record.draft?.revision||null,description:x.description,images:x.images}:{revision:record.draft?.revision});
   if(!still(x))return;
   if(kind==='publish'){const config=x.config;close();api.toast('ახალი ვერსია გამოქვეყნდა.');await api.reloadLocalCatalog?.();if(config.current())await config.refresh();return;}
   x.notice=kind==='discard'?'მონახაზი გაუქმდა.':'მონახაზი შენახულია. საჯარო პროდუქტი უცვლელია.';set(x,next);
  }catch(e){if(still(x))report(x,e.message);}
  finally{for(const b of buttons)b.disabled=false;x.busy=false;}
 }
 async function open(configuration){
  close();const x={config:configuration,controller:new AbortController()};
  context=x;
  const d=document.createElement('dialog');x.dialog=d;
  d.className='se-live-revision';d.setAttribute('aria-labelledby','seRevisionHeading');
  d.innerHTML='<header><h2 id="seRevisionHeading">საჯარო პროდუქტის ახალი ვერსია</h2><button class="btn btn-white" type="button" data-rev-action="close" aria-label="დახურვა">×</button></header>'+
   '<p><strong>'+s(configuration.product.title)+'</strong></p><p data-rev-error role="alert"></p><div data-rev-body><p role="status">იტვირთება…</p></div>';
  document.body.append(d);d.showModal();d.addEventListener('close',()=>{if(context===x)close();});
  d.addEventListener('input',e=>{if(e.target.matches('[data-rev-description]'))x.description=e.target.value;});
  d.addEventListener('click',e=>{
   const b=e.target.closest('button[data-rev-action]'),action=b?.dataset.revAction;
   if(!action||!still(x)||x.busy)return;
   if(action==='close'){close();return;}
   if(['save','publish','discard'].includes(action)){void operate(x,action);return;}
   const i=Number(b.dataset.i),photo=d.querySelector('[data-rev-photo]')?.value;
   if(action==='remove'&&Number.isInteger(i))x.images.splice(i,1);
   if(action==='first'&&i>0&&i<x.images.length)x.images.unshift(...x.images.splice(i,1));
   if(action==='add'&&photo&&x.images.length<5&&!x.images.includes(photo)&&configuration.files.some(f=>f.path===photo))x.images.push(photo);
   render(x);
  });
  try{const source=await call(x,'read');if(still(x))set(x,source);}
  catch(e){if(still(x)){d.querySelector('[data-rev-body]').replaceChildren();report(x,e.message);}}
 }
 async function qr(config){
  if(!config.current())return;
  const x={config,controller:new AbortController()};
  try{
   const {url:canonical}=await call(x,'qr');
   if(!config.current()||canonical!=='https://eshop-five-puce.vercel.app/#/detail?id='+encodeURIComponent(config.product.id))throw Error('invalid_link');
   const {default:qrcode}=await import('/assets/vendor/qrcode-generator-2.0.4.js');
   if(!config.current())return;
   const code=qrcode(0,'M');code.addData(canonical,'Byte');code.make();
   const n=code.getModuleCount(),cell=13,quiet=4;
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=(n+2*quiet)*cell;
   const brush=canvas.getContext('2d',{alpha:false});
   brush.fillStyle='#fff';brush.fillRect(0,0,canvas.width,canvas.height);brush.fillStyle='#000';
   for(let y=0;y<n;y++)for(let i=0;i<n;i++)if(code.isDark(y,i))brush.fillRect((quiet+i)*cell,(quiet+y)*cell,cell,cell);
   canvas.toBlob(png=>{
    if(!png||!config.current())return;
    const link=document.createElement('a'),objectURL=URL.createObjectURL(png);
    link.href=objectURL;link.download='easyshop-'+config.product.id+'-qr.png';
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectURL),5000);
    api.toast('დასაბეჭდი QR ჩამოიტვირთა.');
   },'image/png');
  }catch(e){if(config.current())api.toast(labels[e.message]||'QR კოდის ჩამოტვირთვა ვერ მოხერხდა.');}
 }
 window.addEventListener('eshop-account-changed',close);
 window.addEventListener('hashchange',close);
 window.ShopEasySellerRevision={open,qr};
})();
