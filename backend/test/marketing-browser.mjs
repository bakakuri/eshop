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
 const email='marketing-browser@example.test',password='test-password-1234';
 await page.goto(base+'/#/register');
 await page.waitForFunction(()=>window.ShopEasyStudio?.state.items.length>0&&!window.ShopEasyAccountLoading);
 const r=await page.evaluate(async({email,password})=>fetch('/api/v1/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,name:'Marketing Browser'})}).then(r=>r.status),{email,password});assert.equal(r,201);
 await page.evaluate(()=>location.hash='/login');
 await page.locator('#loginForm [name=email]').fill(email);await page.locator('#loginForm [name=password]').fill(password);await page.locator('#loginForm button[type=submit]').click();
 await page.waitForFunction(()=>window.ShopEasyStudio.state.loggedIn&&window.ShopEasyStudio.state.page==='profile'&&!window.ShopEasyAccountLoading);
 await page.evaluate(async()=>{const uid=window.ShopEasyStudio.state.localUserId;const r=await fetch('/api/v1/account/commerce',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:uid,action:'add',key:'marketing-qa-product',quantity:1})});if(!r.ok)throw Error(await r.text());});
 await page.goto(base+'/#/checkout');const loaded=page.waitForResponse(r=>r.url().includes('/api/v1/account/marketing'));await page.reload();await loaded;
 await page.waitForFunction(()=>window.ShopEasyStudio.state.loggedIn&&!window.ShopEasyAccountLoading&&Object.keys(window.ShopEasyStudio.state.cart).length===1);
 // Both async checkout panels must be loaded before typing.
 await page.locator('[name=localCoupon]').fill('QAONCE');
 await page.locator('[data-act="shipping:courier"]').click();
 await page.locator('[data-act="place-order"]').click();await page.waitForFunction(()=>window.ShopEasyStudio.state.page==='success');
 const {rows:[o]}=await pool.query("SELECT o.total_pence,m.campaign_pence FROM shop.local_orders o JOIN shop.order_marketing m ON m.order_id=o.id JOIN shop.local_users u ON u.id=o.user_id WHERE u.email=$1",[email]);assert.equal(o.total_pence,'9000');assert.equal(o.campaign_pence,'1000');
 await page.evaluate(()=>location.hash='/loyalty');await page.getByText('ჩემი ბალანსი',{exact:true}).waitFor();await page.getByText('0 ქულა',{exact:true}).waitFor();
 console.log('Marketing checkout coupon and loyalty browser flow passed');
}finally{await browser?.close();await new Promise(r=>server.close(r));await pool.end();}
