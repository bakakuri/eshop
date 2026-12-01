import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const app=fs.readFileSync('app.js','utf8');
const css=fs.readFileSync('styles.css','utf8');
const experience=fs.readFileSync('styles.css','utf8');
const html=fs.readFileSync('index.html','utf8');
const sw=fs.readFileSync('sw.js','utf8');
const data=JSON.parse(fs.readFileSync('data.json','utf8'));
assert.ok(app.includes('function referenceHome()'),'Homepage missing');
assert.ok(app.includes('function referenceCategories()'),'Categories missing');
assert.ok(app.includes('home:referenceHome,categories:referenceCategories'),'Routes not wired');
assert.ok(!app.includes('\${status()}\${view}'),'Artificial iPhone statusbar still visible');
assert.ok(html.includes('styles.css'),'Premium CSS missing from head');
assert.ok(sw.includes('styles.css'),'Offline cache excludes premium CSS');
assert.ok(css.includes('prefers-reduced-motion')&&css.includes('--shop-text-shadow')&&css.includes('shop-content-update'),'Compact typography and short-motion support missing');
assert.ok(html.includes('styles.css')&&sw.includes('styles.css'),'New gallery CSS not installed or cached');
assert.ok(app.includes('function personalizedFeed()')&&app.includes('function setDetailSlide('),'Personalization/gallery missing');
assert.ok(experience.includes('view-transition-name'),'Route transitions missing');
assert.ok(app.includes('function referenceCheckout()') && app.includes('function referenceCart()'),'Commerce routes missing');
assert.ok(app.includes('referenceHeader()'),'Shared header missing');
assert.equal(data.version,'2026-12-01-options-v4','Unexpected catalog seed version');
assert.ok(Array.isArray(data.products)&&data.products.length===data.productCount,'JSON productCount must match actual products');
assert.equal(data.currency,'GBP','Storefront currency mismatch');
const sandbox={window:{}};vm.runInNewContext(fs.readFileSync('commerce-taxonomy-seed.js','utf8'),sandbox);
const nodes=sandbox.window.ShopEasyTreeSeed.nodes;
const byNode=new Map(nodes.map(n=>[n.id,n]));
const roots=new Set(['electronics','fashion','home','beauty','toys','fitness','grocery','tools',...sandbox.window.ShopEasyTreeSeed.roots.map(r=>r.id)]);
const paths=new Set();
const skuSet=new Set(),skuCodes=new Set();
for(const p of data.products){
  assert.ok(p.id && !skuSet.has(p.id),'Duplicate or missing product ID: '+p.id);skuSet.add(p.id);
  assert.ok(p.description.length>100 && p.sku && p.specifications && p.stock>=0,'Incomplete product details: '+p.id);
  assert.ok(!skuCodes.has(p.sku),'Duplicate SKU: '+p.sku);skuCodes.add(p.sku);
  assert.equal(p.status,'active');
  assert.equal(p.demo,true,'All unverified catalog records must declare demo=true');
  assert.equal(p.currency,'GBP');
  assert.ok(roots.has(p.category),'Invalid top-level category: '+p.id);
  const leaf=byNode.get(p.taxonomyNodeId);
  assert.ok(leaf&&leaf.rootId===p.category,'Invalid taxonomy leaf: '+p.id);
  assert.ok(Array.isArray(p.taxonomyPathIds)&&p.taxonomyPathIds[0]===p.category&&p.taxonomyPathIds.at(-1)===leaf.id,
    'Unlinked category hierarchy for: '+p.id);
  assert.equal(p.subcategoryId,leaf.id,'Product must use the canonical leaf ID');
  assert.ok(p.taxonomyPath.every(Boolean) && p.taxonomyPath.length===p.taxonomyPathIds.length,'Missing Georgian breadcrumb: '+p.id);
  assert.ok(Array.isArray(p.features)&&p.features.length>=3,'Incomplete feature list: '+p.id);
  assert.equal(p.rating,0,'Do not invent customer reviews');
  assert.equal(p.reviews,0,'Do not invent customer reviews');
  paths.add(p.taxonomyPathIds.join('/'));
  assert.ok(Number.isFinite(p.price)&&p.price>=0,'Invalid product price: '+p.id);
  const pictures=Array.isArray(p.images)&&p.images.length>1?p.images:[p.image];
  assert.ok(pictures.length>=1&&pictures.length<=3,'Gallery size out of range: '+p.id);
  for(const image of pictures){
    assert.ok(image.endsWith('.png'),'PNG-only product illustrations: '+p.id);
    assert.ok(fs.existsSync('assets/img/'+image),'Missing product gallery PNG: '+image);
  }
}
assert.ok(data.products.filter(p=>!p.imagePlaceholder&&p.image.startsWith('catalog/')).length>=50,'At least 50 original product illustrations required');
const fashionAdditions=data.products.filter(p=>p.id.startsWith('fashion-demo-'));
assert.ok(fashionAdditions.length>=200);
assert.ok(fashionAdditions.every(p=>p.category==='fashion'&&p.brand&&p.imagePlaceholder===true));
assert.equal(new Set(fashionAdditions.map(p=>p.audience)).size,6);
for(const p of data.products){assert.ok(Array.isArray(p.optionGroups)&&p.optionGroups.length>0,p.id+' missing options');for(const g of p.optionGroups)assert.ok(g.id&&g.label&&Array.isArray(g.values)&&g.values.length>=2,p.id+' invalid option group');}
assert.ok(paths.size>=30,'Product hierarchy is insufficiently differentiated');
assert.ok(new Set(data.products.map(p=>p.category)).size>=12,'The demo assortment should span 12+ category roots');
assert.ok(data.products.filter(p=>p.oldPrice>p.price).length>=15,'Offers page needs realistic demo discounts');
assert.ok(app.includes("read('catalog_seed_version'"),'Old local demo catalogs must not override this JSON seed');
assert.ok(app.includes('function productGallery(')&&app.includes('gallery.map('),'Per-product gallery code missing');
for(const p of data.products)assert.ok(fs.existsSync('assets/img/'+p.image),'Missing product PNG: '+p.image);
for(const img of ['brand-bags.png','headphones-purple.png','phone-purple.png','watch-yellow.png','shopping-bags.png'])assert.ok(fs.existsSync('assets/img/'+img),'Missing hero PNG: '+img);
assert.ok(app.includes('class="ref-category-visual"')&&!app.includes('<small>მოიძიე სასურველი</small>'),'Category cards/header regression');
assert.ok(app.includes("photo(img,'ref-category-art'"),'Home and category cards must share editable PNG assets');
assert.ok(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))'),'2-column category grid missing');
assert.ok(css.includes('.ref-categories .ref-bigcategory .ref-category-art')&&css.includes('object-fit:contain'),'Large category art layout missing');
for(const cat of ['electronics','fashion','home','beauty','fitness','toys','grocery','tools']){
  assert.ok(fs.existsSync('assets/img/categories/'+cat+'.png'),'Missing full-bleed category PNG: '+cat);
}
for(const route of ['orders','order-details','tracking','notifications']){
  assert.ok(app.includes("'"+route+"'"),'Navigation route missing: '+route);
}
const studio=fs.readFileSync('admin-studio.js','utf8');
const studioCss=fs.readFileSync('styles.css','utf8');
const studioMedia=fs.readFileSync('studio-media.js','utf8');
assert.ok(html.includes('studio-media.js')&&sw.includes('studio-media.js'),'PNG library script must be installed and cached');
assert.ok(studioMedia.includes('openDB()')&&studioMedia.includes('function gallery('),'PNG upload and gallery implementation missing');
assert.ok(studio.includes("media.fileField(")&&studio.includes('async e=>'),'Admin form must accept uploaded PNGs');
assert.ok(studioCss.includes('.studio-gallery-img')&&studioCss.includes('object-fit:contain!important'),'Full-image admin gallery missing');
assert.ok(html.includes('admin-studio.js')&&html.includes('styles.css'),'Admin Studio assets not loaded');
assert.ok(sw.includes('admin-studio.js')&&sw.includes('styles.css'),'Offline cache excludes Admin Studio');
assert.ok(studio.includes('function adminCategories()')&&studio.includes('function adminProducts()'),'Admin category and product editors missing');
assert.ok(studio.includes('function sellerDashboard()')&&studio.includes('function sellerProducts()'),'Seller Studio missing');
assert.ok(app.includes("read('admin_categories'")&&app.includes("read('admin_catalog_products'"),'Local catalog persistence missing');
assert.ok(studioCss.includes('.studio-category-row')&&studioCss.includes('.studio-seller-cta'),'Admin styles missing');
console.log('ShopEasy Reference static validation passed:',data.products.length,'products, premium routes, cache, assets.');
assert.equal((html.match(/rel="stylesheet"/g)||[]).length,1,'Expected a single stylesheet');

// V38 original user-supplied category PNGs: all 39 must exist and retain their alpha channel.
for(const id of ["appliances","art","automotive","baby","beauty","bicycles","books","construction","crafts","electronics","eyewear","fashion","fitness","gaming","garden","gifts","grocery","health","hobbies","home","household","industry","jewelry","kitchen","music","office","outdoor","party","pets","photo-video","school","seasonal","security","smart-home","textiles","tools","toys","travel","wellness"]){const path='assets/img/categories/v38/'+id+'.png';const png=fs.readFileSync(path);assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a','Invalid PNG '+id);assert.ok([4,6].includes(png[25])||png.includes(Buffer.from('tRNS')),'Missing alpha channel '+id);assert.ok(app.includes('categories/v38/'+id+'.png')||fs.readFileSync('commerce-taxonomy-seed.js','utf8').includes('categories/v38/'+id+'.png'),'Unmapped category '+id);}
console.log('V38: 39 original category PNGs verified');
