import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const script=new URL('../../seller-import-ui.js',import.meta.url),host='https://shop.fixture.invalid';
const header='reference,title,category_id,brand_id,price_gel,stock,description,photos';
try{
 const page=await browser.newPage({viewport:{width:375,height:720},acceptDownloads:true});
 const failures=[],sent=[];page.on('pageerror',e=>failures.push(e.message));
 await page.route(host+'/**',async route=>{
  if(route.request().url()===host+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="ka"><body></body></html>'});
  const body=route.request().postDataJSON();sent.push(body);
  const errors=body.data.rows.map(r=>({line:r.line,status:body.action==='create'?'created':r.price_gel?'ready':'invalid',
   issues:r.price_gel?[]:['price_missing','stock_missing'],warnings:['photo_missing']}));
  return route.fulfill({status:200,json:{rows:errors}});
 });
 await page.goto(host);
 await page.addScriptTag({path:script.pathname});
 await page.evaluate(()=>{
  window.refreshed=0;
  window.ShopEasySellerImport.open({actor:'seller-fixture',storeId:'shop-fixture',current:()=>true,refresh:async()=>window.refreshed++,catalog:{
   categories:[{id:'home',title:'სახლი',terminal:false},{id:'table',title:'მაგიდა',parent_id:'home',terminal:true}],
   categoryBrands:[{categoryId:'table',id:'1',name:'Example'}],media:[{filename:'my-photo.png',path:'media/example.png',archived:false}]
  }});
 });
 await page.getByText('პროდუქტების იმპორტი Excel-იდან').waitFor();
 await page.locator('summary').click();
 await page.locator('[data-import-code]').selectOption('table');
 assert.equal(await page.locator('[data-import-copier]').inputValue(),'table');
 await page.locator('[data-import-brand]').selectOption('1');
 assert.equal(await page.locator('[data-import-copier]').inputValue(),'1');
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-import-template]').click()]);
 assert.equal(download.suggestedFilename(),'easyshop-products-template.xlsx');
 assert.equal((await readFile(await download.path())).subarray(0,4).toString('hex'),'504b0304');
 if(process.env.ESHOP_IMPORT_SAVE_TEMPLATE)await download.saveAs(process.env.ESHOP_IMPORT_SAVE_TEMPLATE);
 if(process.env.ESHOP_IMPORT_XLSX){
  await page.locator('[data-import-file]').setInputFiles(process.env.ESHOP_IMPORT_XLSX);
  await page.getByText('სტრიქონი 2 · ტესტი XLSX').waitFor();
  assert.equal(sent.at(-1).data.rows[0].title,'ტესტი XLSX');
 }
 if(process.env.ESHOP_IMPORT_FORMULAS){
  const n=sent.length;
  await page.locator('[data-import-file]').setInputFiles(process.env.ESHOP_IMPORT_FORMULAS);
  await page.getByText('ფორმულები არ მიიღება.',{exact:false}).waitFor();
  assert.equal(sent.length,n);
 }
 await page.locator('[data-import-file]').setInputFiles({name:'seller.csv',mimeType:'text/csv',buffer:Buffer.from(header+'\r\nR-1,"ქართული, <strong>ტექსტი</strong>",table,,18.99,0,,\r\nR-2,სხვადასხვა,table,,,,,\r\nR-3,სკამი,table,,25,1,,')});
 await page.getByText('აკლია ფასი.',{exact:true}).waitFor();
 assert.equal(sent.at(-1).action,'preview');
 assert.equal(sent.at(-1).data.rows[0].stock,'0');
 await page.getByText('<strong>ტექსტი</strong>',{exact:false}).waitFor();
 assert.equal(await page.locator('.se-seller-import-results strong strong').count(),0);
 await page.locator('[data-import-select][value="4"]').uncheck();
 await page.locator('[data-import-create]').click();
 await page.getByText('მონახაზი შეიქმნა',{exact:true}).waitFor();
 assert.equal(sent.at(-1).action,'create');
 assert.deepEqual(sent.at(-1).data.rows.map(x=>x.line),[2]);
 await page.locator('[data-import-close]').click();
 await page.waitForFunction(()=>window.refreshed===1);
 assert.deepEqual(failures,[]);
 console.log('Seller import browser: Excel template, codes, row checks, plain-text rendering, selected drafts, and refresh verified.');
}finally{await browser.close();}
