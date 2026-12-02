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
 const buyer=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'}),admin=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 async function login(page,email,role){
  await page.goto(base+'/#/login');
  await page.waitForFunction(()=>window.ShopEasyStudio&&!window.ShopEasyAccountLoading);
  const credentials={email,password:'test-password-1234',name:email};
  assert.equal(await page.evaluate(async c=>(await fetch('/api/v1/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(c)})).status,credentials),201);
  if(role==='admin')await pool.query("UPDATE shop.local_users SET role='admin' WHERE email=$1",[email]);
  assert.equal(await page.evaluate(async c=>(await fetch('/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(c)})).status,credentials),200);
  await page.reload();await page.waitForFunction(()=>window.ShopEasyStudio?.state.loggedIn&&!window.ShopEasyAccountLoading);
 }
 await login(buyer,'comm-browser-buyer@example.test','customer');
 await login(admin,'comm-browser-admin@example.test','admin');
 await buyer.evaluate(()=>location.hash='/support');await admin.evaluate(()=>location.hash='/admin-helpdesk');
 await buyer.getByText('● რეალურ დროში დაკავშირებულია',{exact:true}).waitFor();await admin.getByText('● რეალურ დროში დაკავშირებულია',{exact:true}).waitFor();
 await buyer.locator('#localTicketSubject').fill('Browser support QA');await buyer.locator('#localTicketBody').fill('Initial support request');
 await buyer.locator('#localTicketForm button[type=submit]').click();
 await buyer.getByText('Initial support request',{exact:true}).waitFor();
 const thread=(await pool.query("SELECT id FROM shop.communication_threads WHERE subject='Browser support QA'")).rows[0].id;
 await admin.locator('[data-act="local-comm-open:'+thread+'"]').click();await admin.getByText('Initial support request',{exact:true}).waitFor();
 await buyer.locator('#localChatBody').fill('Unsent draft');
 await admin.locator('#localChatBody').fill('Reply <script>alert(1)</script>');
 await admin.locator('#localChatForm button[type=submit]').click();
 await buyer.getByText('Reply <script>alert(1)</script>',{exact:true}).waitFor();assert.equal(await buyer.locator('#localChatBody').inputValue(),'Unsent draft');
 assert.equal(await buyer.locator('.p4-white-list script').count(),0);
 await buyer.evaluate(()=>location.hash='/notifications');await buyer.getByText('● ახალი შეტყობინება',{exact:true}).first().waitFor();
 console.log('Two-session support, WebSocket refresh, draft and escaped text browser flow passed');
}finally{await browser?.close();await new Promise(r=>server.close(r));await pool.end();}
