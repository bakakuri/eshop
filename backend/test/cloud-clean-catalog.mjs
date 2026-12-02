import assert from 'node:assert/strict';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
let browser;
try{
 const base='http://127.0.0.1:'+server.address().port;
 const r=await fetch(base+'/data.json');assert.equal(r.status,200);const catalog=await r.json();assert.equal(catalog.products.length,0);assert.equal(catalog.categories.length,39);assert.ok(catalog.categories.every(c=>c.parent_id===null));
 const cr=await fetch(base+'/api/v1/categories');assert.equal(cr.status,200);assert.equal((await cr.json()).categories.length,39);
 for(const table of ['catalog_products','brands','option_groups','option_values','product_inventory'])assert.equal((await pool.query('SELECT count(*) FROM shop.'+table)).rows[0].count,'0');
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await page.goto(base+'/');
 await page.waitForFunction(()=>window.ShopEasyStudio?.state.catalogStatus==='ready');
 await page.locator('.ref-home').waitFor();
 assert.equal(await page.locator('.ref-home-category-rail button').count(),39);
 assert.equal(await page.locator('.ref-hero').count(),0);
 assert.equal(await page.locator('.ref-product-grid article').count(),0);
 for(const [route,heading] of [['cart','კალათა'],['favorites','რჩეულები'],['profile','პროფილი']]){
  await page.locator('.bottom-nav [data-act="route:'+route+'"]').click();
  await page.getByRole('heading',{name:heading,exact:true}).waitFor();
 }
 await page.locator('.ref-profile-login').click();
 await page.locator('#loginForm').waitFor();
 await page.goto(base+'/#/categories');
 await page.waitForFunction(()=>window.ShopEasyStudio?.getCategories().length===39&&document.querySelectorAll('.ref-bigcategory').length===39);
 await page.locator('.bottom-nav').waitFor();
 assert.equal(await page.locator('.ref-product-grid article').count(),0);
 assert.equal(await page.locator('.ref-category-promo').count(),0);
 await page.locator('[data-act="category:electronics"]').click();
 await page.getByText('ამ განყოფილებაში პროდუქცია ჯერ არ არის',{exact:true}).waitFor();
 assert.equal(await page.locator('.tree-image-card').count(),0);
 console.log('Clean catalog seed, root categories and empty category browser passed');
}finally{await browser?.close();await new Promise(r=>server.close(r));await pool.end();}
