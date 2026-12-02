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
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 page.on('dialog',d=>d.accept());
 const email='logistics-browser@example.test',password='test-password-1234';
 await page.goto(base+'/#/register');
 await page.waitForFunction(()=>window.ShopEasyStudio?.state.items.length>0&&!window.ShopEasyAccountLoading);
 const r=await page.evaluate(async({email,password})=>fetch('/api/v1/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,name:'Logistics Browser'})}).then(r=>r.status),{email,password});assert.equal(r,201);
 await page.evaluate(()=>location.hash='/login');
 await page.locator('#loginForm [name=email]').fill(email);await page.locator('#loginForm [name=password]').fill(password);await page.locator('#loginForm button[type=submit]').click();
 await page.waitForFunction(()=>window.ShopEasyStudio.state.loggedIn&&window.ShopEasyStudio.state.page==='profile'&&!window.ShopEasyAccountLoading);
 await page.evaluate(()=>location.hash='/addresses');
 await page.locator('[data-act="local-logistics-edit:address"]').click();
 for(const [k,v] of Object.entries({recipient:'Browser Recipient',street:'Example Street 2',city:'Test City',postal_code:'00000',country:'DE'}))await page.locator('#localLogisticsForm [name='+k+']').fill(v);
 const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/account/logistics')&&r.request().method()==='POST');
 await page.locator('#localLogisticsForm button[type=submit]').click();const saved=await response;assert.equal(saved.status(),200,await saved.text());
 await page.locator('[data-act^="local-logistics-select:"]').click();
 await page.waitForFunction(()=>window.ShopEasyStudio.state.page==='checkout');
 await page.locator('[name=deliveryAddressId]').waitFor();
 await page.waitForFunction(()=>!!document.querySelector('[name=deliveryAddressId]')?.value);
 await page.locator('[data-act="shipping:courier"] strong').getByText('£7.50',{exact:true}).waitFor();
 await page.evaluate(async()=>{const uid=window.ShopEasyStudio.state.localUserId;const r=await fetch('/api/v1/account/commerce',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:uid,action:'add',key:'logistics-qa-platform',quantity:1})});if(!r.ok)throw Error(await r.text());});
 // Login again to refresh the real cart, then select the saved address in checkout.
 await page.reload();await page.waitForFunction(()=>window.ShopEasyStudio.state.loggedIn&&!window.ShopEasyAccountLoading&&Object.keys(window.ShopEasyStudio.state.cart).length===1);
 await page.locator('[name=deliveryAddressId]').selectOption({label:'Browser Recipient · Example Street 2 · 00000 · Test City · DE'});
 await page.locator('[data-act="shipping:courier"]').click();
 await page.locator('[data-act="place-order"]').click();await page.waitForFunction(()=>window.ShopEasyStudio.state.page==='success');
 await page.locator('[data-act="route:tracking"]').last().click();await page.getByText(/^LOCAL-/).first().waitFor();
 const {rows:[o]}=await pool.query("SELECT d.rate_pence,d.address_snapshot FROM shop.order_delivery d JOIN shop.local_orders o ON o.id=d.order_id JOIN shop.local_users u ON u.id=o.user_id WHERE u.email=$1",[email]);assert.equal(o.rate_pence,750);assert.equal(o.address_snapshot.street,'Example Street 2');
 console.log('Logistics browser address, checkout and tracking passed');
}finally{await browser?.close();await new Promise(r=>server.close(r));await pool.end();}
