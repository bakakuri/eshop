/* ShopEasy Admin Studio media: local transparent PNG storage and complete-image galleries. */
(() => {
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const urlMap=new Map();
 let databasePromise;
 function openDB(){
   if(!('indexedDB' in window))return Promise.reject(new Error('ლოკალური PNG საცავი მიუწვდომელია'));
   if(!databasePromise)databasePromise=new Promise((resolve,reject)=>{
     const req=indexedDB.open('shopeasy-png-library-v1',1);
     req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('photos'))req.result.createObjectStore('photos',{keyPath:'key'});};
     req.onsuccess=()=>resolve(req.result);
     req.onerror=()=>reject(req.error||new Error('IndexedDB error'));
   });
   return databasePromise;
 }
 const source=name=>urlMap.get(name)||(String(name||'').startsWith('uploads/')?'assets/img/shopping-bags.png':'assets/img/'+name);
 async function restore(){
   try{
     const db=await openDB();
     const rows=await new Promise((resolve,reject)=>{
       const req=db.transaction('photos','readonly').objectStore('photos').getAll();
       req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error);
     });
     for(const row of rows)if(row?.key&&row.blob instanceof Blob){
       if(urlMap.has(row.key))URL.revokeObjectURL(urlMap.get(row.key));
       urlMap.set(row.key,URL.createObjectURL(row.blob));
     }
     if(window.ShopEasyStudio?.state?.items?.length)window.ShopEasyStudio.render();
   }catch(error){console.warn('ShopEasy local image storage unavailable',error);}
 }
 async function validatePNG(file){
   if(!(file instanceof File)||file.type!=='image/png'||!/\.png$/i.test(file.name)||file.size<45||file.size>5*1024*1024){
     throw new Error('აირჩიე გამჭვირვალე PNG (მაქს. 5 MB)');
   }
   const head=new Uint8Array(await file.slice(0,8).arrayBuffer());
   if(head.join(',')!=='137,80,78,71,13,10,26,10')throw new Error('ეს ფაილი ნამდვილი PNG არ არის');
   const bitmap=await createImageBitmap(file);
   try{
     if(bitmap.width>4096||bitmap.height>4096)throw new Error('PNG მაქსიმუმ 4096×4096 უნდა იყოს');
     const canvas=document.createElement('canvas'),s=128;
     canvas.width=s;canvas.height=s;const ctx=canvas.getContext('2d',{willReadFrequently:true});
     if(!ctx)throw new Error('სურათის გადამოწმება ვერ მოხერხდა');
     ctx.clearRect(0,0,s,s);ctx.drawImage(bitmap,0,0,s,s);
     const pixels=ctx.getImageData(0,0,s,s).data;
     let hasAlpha=false;
     for(let i=3;i<pixels.length;i+=4){if(pixels[i]<250){hasAlpha=true;break;}}
     if(!hasAlpha)throw new Error('PNG-ის ფონი არ არის გამჭვირვალე');
   }finally{bitmap.close();}
 }
 async function store(file){
   await validatePNG(file);
   let stored=file;
   const bitmap=await createImageBitmap(file);
   try{const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));if(ratio<1){const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));const ctx=canvas.getContext('2d');if(ctx){ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const optimized=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(optimized&&optimized.size<file.size)stored=optimized;}}}finally{bitmap.close();}
   const db=await openDB();
   const uuid=crypto.randomUUID?.().replaceAll('-','')||Date.now().toString(36)+Math.random().toString(36).slice(2);
   const key='uploads/'+uuid+'.png';
   await new Promise((resolve,reject)=>{
     const tx=db.transaction('photos','readwrite');
     tx.objectStore('photos').put({key,blob:stored});
     tx.oncomplete=resolve;
     tx.onerror=()=>reject(tx.error||new Error('ფოტოს შენახვა ვერ მოხერხდა'));
     tx.onabort=()=>reject(tx.error||new Error('ფოტოს შენახვა შეწყდა'));
   });
   urlMap.set(key,URL.createObjectURL(stored));return key;
 }
 const tag=(src,cls='',alt='')=>'<img class="'+esc(cls)+'" src="'+esc(source(src))+'" alt="'+esc(alt)+'" loading="lazy" decoding="async">';
 const fileField=(title,name,old='',required=false)=>'<label class="studio-file-field"><span>'+esc(title)+'</span>'+
   '<span class="studio-upload-preview">'+(old?tag(old,'studio-upload-picture','არჩეული ფოტო'):'<span class="studio-upload-empty">＋ PNG</span>')+'</span>'+
   '<input type="file" name="'+esc(name)+'" accept=".png,image/png" '+(required?'required':'')+'>'+
   '<small>გამჭვირვალე PNG • მაქსიმუმ 5 MB</small></label>';
 const imagesOf=p=>[...new Set((Array.isArray(p?.images)&&p.images.length?p.images:[p?.image])
   .filter(src=>typeof src==='string'&&src.endsWith('.png')))].slice(0,3);
 function gallery(p,id){
   const files=imagesOf(p);if(!files.length)return tag('shopping-bags.png','studio-product-image');
   return '<div class="studio-gallery" data-gallery-id="'+esc(id)+'" data-index="0" aria-label="'+esc((p.title||p.name||'პროდუქტი')+' — ფოტოები')+'">'+
     '<div class="studio-gallery-stage">'+files.map((src,i)=>tag(src,'studio-gallery-img '+(i===0?'active':''),(p.title||p.name||'პროდუქტი')+' — ფოტო '+(i+1))).join('')+'</div>'+
     (files.length>1?'<button type="button" class="studio-gallery-arrow prev" data-act="studio-gallery-prev" aria-label="წინა ფოტო">‹</button>'+
       '<button type="button" class="studio-gallery-arrow next" data-act="studio-gallery-next" aria-label="შემდეგი ფოტო">›</button>'+
       '<div class="studio-gallery-dots" aria-hidden="true">'+files.map((_,i)=>'<i class="'+(i===0?'active':'')+'"></i>').join('')+'</div>':'')+'</div>';
 }
 function move(node,delta,manual=true){
   const images=[...(node?.querySelectorAll('.studio-gallery-img')||[])];if(images.length<2)return;
   const next=((Number(node.dataset.index)||0)+delta+images.length)%images.length;
   node.dataset.index=String(next);if(manual)node.dataset.manualUntil=String(Date.now()+6500);
   images.forEach((img,i)=>img.classList.toggle('active',i===next));
   node.querySelectorAll('.studio-gallery-dots i').forEach((el,i)=>el.classList.toggle('active',i===next));
 }
 document.addEventListener('click',e=>{
   const button=e.target.closest('button[data-act^="studio-gallery-"]');
   if(button){e.preventDefault();move(button.closest('.studio-gallery'),button.dataset.act==='studio-gallery-next'?1:-1);return;}
   // Large tap zones work even on phones where decorated arrow buttons have tiny hit areas.
   const node=e.target.closest('.studio-gallery');
   if(!node||Date.now()-Number(node.dataset.lastSwipeAt||0)<550)return;
   const box=node.getBoundingClientRect(),x=(e.clientX-box.left)/box.width;
   if(x>0.67)move(node,1);else if(x<0.33)move(node,-1);
 });
 let swipe=null;
 document.addEventListener('pointerdown',e=>{
   const node=e.target.closest('.studio-gallery');
   if(node&&e.pointerType==='touch')swipe={node,x:e.clientX,y:e.clientY};
 },{passive:true});
 document.addEventListener('pointerup',e=>{
   if(!swipe||e.pointerType!=='touch')return;
   const {node,x,y}=swipe;swipe=null;const dx=e.clientX-x;
   if(Math.abs(dx)>30&&Math.abs(dx)>Math.abs(e.clientY-y)*1.25){node.dataset.lastSwipeAt=String(Date.now());move(node,dx<0?1:-1);}
 },{passive:true});
 window.setInterval(()=>{
   if(document.hidden||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   for(const node of document.querySelectorAll('.studio-gallery')){
     if(node.querySelectorAll('.studio-gallery-img').length<2||Date.now()<Number(node.dataset.manualUntil||0))continue;
     const rect=node.getBoundingClientRect(),scroll=node.closest('main.screen')?.getBoundingClientRect();
     if(rect.bottom<0||rect.top>innerHeight||scroll&&(rect.bottom<scroll.top||rect.top>scroll.bottom))continue;
     move(node,1,false);
   }
 },4200);
 document.addEventListener('change',async e=>{
   if(!(e.target instanceof HTMLInputElement)||!e.target.matches('.studio-file-field input[type="file"]'))return;
   const file=e.target.files?.[0];if(!file)return;
   try{await validatePNG(file);}
   catch(error){e.target.value='';window.ShopEasyStudio?.toast?.(error.message);return;}
   const host=e.target.closest('.studio-file-field'),old=host?.querySelector('.studio-upload-picture'),preview=host?.querySelector('.studio-upload-preview');
   if(!preview)return;
   const prev=e.target.dataset.previewUrl;if(prev)URL.revokeObjectURL(prev);
   const url=URL.createObjectURL(file);e.target.dataset.previewUrl=url;
   preview.innerHTML='<img class="studio-upload-picture" src="'+esc(url)+'" alt="PNG წინასწარი ნახვა">';
 });
 window.ShopEasyMedia={source,tag,fileField,gallery,imagesOf,validatePNG,store,restore};
})();
