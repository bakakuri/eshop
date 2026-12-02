import assert from 'node:assert/strict';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:true});
 page.on('dialog',d=>d.accept());
 const email='finance-browser@example.test',password='test-password-1234';
 await page.goto(base+'/#/register');
 await page.waitForFunction(()=>window.ShopEasyStudio?.state.items.length>0&&!window.ShopEasyAccountLoading);
 const r=await page.evaluate(async({email,password})=>fetch('/api/v1/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,name:'Finance Browser'})}).then(r=>r.status),{email,password});assert.equal(r,201);
 await page.evaluate(()=>location.hash='/login');
 await page.locator('#loginForm [name=email]').fill(email);await page.locator('#loginForm [name=password]').fill(password);await page.locator('#loginForm button[type=submit]').click();
 await page.waitForFunction(()=>window.ShopEasyStudio.state.loggedIn&&window.ShopEasyStudio.state.page==='profile'&&!window.ShopEasyAccountLoading);
 const order=await page.evaluate(async()=>{
  const uid=window.ShopEasyStudio.state.localUserId,key='finance-qa-product';
  const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:uid,...body})});if(!r.ok)throw Error(await r.text());return r.json();};
  await post('/api/v1/account/commerce',{action:'add',key,quantity:1});
  return (await post('/api/v1/account/orders',{requestId:crypto.randomUUID(),lines:[{key,quantity:1}],shipping:'courier',expectedTotal:10000})).id;
 });
 await page.evaluate(()=>location.hash='/payment-methods');
 const pay=page.locator('[data-act="local-finance-pay:'+order+':success"]');
 const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/account/finance')&&r.request().method()==='POST');
 await pay.click();const saved=await response;assert.equal(saved.status(),200,await saved.text());
 await page.locator('[data-act="local-finance-invoice:'+order+'"]').click();
 const download=page.waitForEvent('download');await page.locator('[data-act="local-finance-invoice-download:'+order+'"]').click();const file=await download;assert.match(file.suggestedFilename(),/^TEST-INV-\d+\.json$/);
 await page.reload();await page.getByText('სატესტო ინვოისები',{exact:true}).waitFor();await page.locator('[data-act="local-finance-invoice:'+order+'"]').click();
 const {rows:[invoice]}=await pool.query('SELECT invoice_no FROM shop.test_invoices WHERE order_id=$1',[order]);assert.ok(invoice.invoice_no);
 await page.evaluate(()=>location.hash='/admin-finance');await page.getByText('წვდომა შეზღუდულია',{exact:true}).waitFor();
 console.log('Customer test payment and invoice download browser flow passed');
}finally{await browser?.close();await new Promise(r=>server.close(r));await pool.end();}
