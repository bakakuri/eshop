import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const actor='12345678-1000-1000-1000-123456789012',store='12345678-2000-1000-1000-123456789012';
const product={id:'fixture-product',sku:'SHOE',title:'ბოტასი',status:'active',on_hand:8,reserved:2,threshold:6,
 barcode:'404000000001',target:null,variants:[{id:'14',options:{size:'42',color:'purple'},stock:9,reserved:2,available:7,verified:true,lastVerifiedAt:'2026-12-01T10:00:00Z'}]};
const state={workspace:{products:[product],templates:[{id:store,label:'გაგზავნა',body:'შეკვეთა მზად არის.'}],hours:{zone:'Asia/Tbilisi',days:[['09:30','16:00'],null,null,null,null,null,null]},staff:[],movements:[]},
 manifest:{stores:[{id:store}],orders:[{id:actor,storeName:'EasyShop',status:'paid',updatedAt:'2026-12-01T12:00:00Z',items:[{sku:'SHOE',title:'ბოტასი',quantity:1,options:[{label:'ზომა',value:'42'}]}]}]}};
const html=`<!doctype html><html lang="ka"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/seller-operations.css"><body><div id="app"></div><script>
window.ShopEasyPublicStore=true;window.ShopEasyAccountLoading=false;
window.ShopEasyStudio={state:{page:'profile',localUserId:'${actor}'},views:{},render() {
 const page=this.state.page;
 document.querySelector('#app').innerHTML='<div class="phone">'+(this.views[page]?.()??'<main class="screen">პროფილი</main>')+'</div>';
}};
window.addEventListener('hashchange',()=>{window.ShopEasyStudio.state.page=location.hash.slice(2)||'profile';window.ShopEasyStudio.render();});
document.addEventListener('click',e=>{const a=e.target.closest('[data-act]')?.dataset.act;if(a?.startsWith('route:'))location.hash='/'+a.slice(6);});
window.BarcodeDetector=undefined;
window.print=()=>window.printed=true;</script><script src="/seller-operations-ui.js"></script><script>window.ShopEasyStudio.render();</script>`;
const writes=[];
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname==='/seller-operations-ui.js'||url.pathname==='/seller-operations.css'){
  res.setHeader('content-type',url.pathname.endsWith('.js')?'application/javascript':'text/css');return res.end(await readFile(new URL('../..'+url.pathname,import.meta.url)));
 }
 if(url.pathname==='/')return res.end(html);
 res.setHeader('content-type','application/json');
 if(url.pathname==='/api/v1/seller/operations'){
  if(req.method==='POST'){
   let buf='';for await(const chunk of req)buf+=chunk;
   const body=JSON.parse(buf);writes.push(body);
   if(body.action==='variant_matrix'){product.variants[0].stock=body.rows[0].stock;product.variants[0].available=body.rows[0].stock-product.variants[0].reserved;}
   if(body.action==='queue')product.target=body.target;
   if(body.action==='mark_packed')state.manifest.orders[0].packed=body.packed;
  }
  return res.end(JSON.stringify(state));
 }
 if(url.pathname==='/api/v1/seller/reply-templates')return res.end(JSON.stringify({templates:state.workspace.templates}));
 if(url.pathname==='/api/v1/storefront/seller-hours')return res.end(JSON.stringify({hours:state.workspace.hours}));
 res.writeHead(404);res.end('{}');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
await page.clock.setFixedTime(new Date('2027-01-02T10:00:00Z'));
try{
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByRole('button',{name:'მაღაზიის ოპერაციები'}).click();
 await page.getByRole('button',{name:'შეფუთულად მონიშვნა'}).click();
 await page.getByRole('button',{name:'შეფუთვის ნიშნულის მოხსნა'}).waitFor();
 assert.equal(writes.at(-1).action,'mark_packed');
 await page.getByRole('button',{name:'შეფუთვის ფურცელი'}).click();
 const dialog=page.getByRole('dialog');
 assert.match(await dialog.innerText(),/EasyShop/);
 assert.match(await dialog.innerText(),/42/);
 await page.emulateMedia({media:'print'});
 assert.equal(await dialog.locator('footer').isVisible(),false);
 await page.emulateMedia({media:'screen'});
 await dialog.getByRole('button',{name:'დაბეჭდვა'}).click();
 assert.equal(await page.evaluate(()=>window.printed),true);
 await dialog.getByRole('button',{name:'დახურვა'}).click();
 await page.getByRole('button',{name:'მარაგი',exact:true}).click();
 await page.getByRole('button',{name:'კამერით სკანირება'}).click();
 await page.getByRole('status').getByText('კამერით სკანირება აქ არ მუშაობს. გამოიყენე ძებნის ველი.').waitFor();
 await page.getByLabel('შტრიხკოდი, SKU ან დასახელება').fill(product.barcode);
 await page.getByRole('button',{name:'ძებნა',exact:true}).click();
 await page.getByRole('columnheader',{name:'თავისუფალია',exact:true}).waitFor();
 await page.getByRole('columnheader',{name:'სრული მარაგი',exact:true}).waitFor();
 await page.getByText(/32 დღის წინ.*30 დღე ან მეტი/).waitFor();
 await page.getByRole('cell',{name:'7',exact:true}).waitFor();
 await page.getByRole('cell',{name:/ბოლო გადამოწმება:/}).waitFor();
 await page.getByLabel('მარაგი: 42, purple').fill('10');
 await page.getByRole('button',{name:'შეცვლილი რაოდენობების შენახვა'}).click();
 await page.getByText('შენახულია.',{exact:true}).waitFor();
 assert.equal(writes.at(-1).rows[0].beforeReserved,2);assert.equal(writes.at(-1).rows[0].stock,10);
 await page.getByRole('button',{name:'შესავსებ რიგში დამატება'}).click();
 await page.waitForFunction(()=>document.querySelector('[data-sops-status]')?.textContent==='შენახულია.');
 await page.getByRole('button',{name:'შესავსები მარაგი',exact:true}).click();
 await page.getByRole('button',{name:'რიგიდან ამოღება'}).waitFor();
 // Browser-level template injection intentionally must not submit or clear a draft.
 await page.evaluate(id=>{window.ShopEasyStudio.state.page='purchase-chat';document.querySelector('#app').innerHTML=
  '<form><textarea id="sePurchaseChatText">წინა ტექსტი.</textarea><div data-shop-seller-replies></div></form>'+window.ShopEasySellerOperations.hours(id);},store);
 await page.getByLabel('შენახული პასუხი').selectOption(store);
 assert.equal(await page.locator('#sePurchaseChatText').inputValue(),'წინა ტექსტი.\nშეკვეთა მზად არის.');
 await page.getByText('Asia/Tbilisi',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 console.log('Seller operations: 390px mobile smoke passed (printing, manual scan fallback, exact matrix, private template, public hours)');
}finally{
 await browser.close();await new Promise(resolve=>server.close(resolve));
}
