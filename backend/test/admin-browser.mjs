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
 await page.goto(base+'/#/admin-dashboard');await page.getByText('წვდომა შეზღუდულია').waitFor();
 const email='admin-browser@example.test',password='test-password-1234';
 const r=await page.evaluate(async({email,password})=>fetch('/api/v1/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,name:'Admin Browser'})}).then(r=>r.status),{email,password});
 assert.equal(r,201);await pool.query("UPDATE shop.local_users SET role='admin' WHERE email=$1",[email]);
 await page.evaluate(()=>location.hash='/login');
 await page.locator('#loginForm [name=email]').fill(email);await page.locator('#loginForm [name=password]').fill(password);await page.locator('#loginForm button[type=submit]').click();
 await page.waitForFunction(()=>window.ShopEasyStudio.state.localRole==='admin'&&window.ShopEasyStudio.state.page==='profile');
 await page.evaluate(()=>location.hash='/admin-brands');
 await page.locator('[data-act="local-admin-edit:brand"]').click();
 await page.locator('#localAdminForm [name=name]').fill('Browser QA Brand');
 const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/admin')&&r.request().method()==='POST');
 await page.locator('#localAdminForm button[type=submit]').click();const saved=await response;assert.equal(saved.status(),200,await saved.text());
 await page.getByText('Browser QA Brand',{exact:true}).waitFor();
 assert.equal((await pool.query("SELECT count(*) FROM shop.brands WHERE name='Browser QA Brand'")).rows[0].count,'1');
 console.log('Admin browser flow passed');
}finally{await browser?.close();await new Promise(r=>server.close(r));await pool.end();}
