import fs from 'node:fs';
import assert from 'node:assert/strict';
const app=fs.readFileSync('app.js','utf8');
const css=fs.readFileSync('reference.css','utf8');
const experience=fs.readFileSync('experience.css','utf8');
const html=fs.readFileSync('index.html','utf8');
const sw=fs.readFileSync('sw.js','utf8');
const data=JSON.parse(fs.readFileSync('data.json','utf8'));
assert.ok(app.includes('function referenceHome()'),'Homepage missing');
assert.ok(app.includes('function referenceCategories()'),'Categories missing');
assert.ok(app.includes('home:referenceHome,categories:referenceCategories'),'Routes not wired');
assert.ok(!app.includes('\${status()}\${view}'),'Artificial iPhone statusbar still visible');
assert.ok(html.includes('reference.css'),'Premium CSS missing from head');
assert.ok(sw.includes('reference.css'),'Offline cache excludes premium CSS');
assert.ok(css.includes('prefers-reduced-motion'),'Reduced motion support missing');
assert.ok(html.includes('experience.css')&&sw.includes('experience.css'),'New gallery CSS not installed or cached');
assert.ok(app.includes('function personalizedFeed()')&&app.includes('function setDetailSlide('),'Personalization/gallery missing');
assert.ok(experience.includes('view-transition-name'),'Route transitions missing');
assert.ok(app.includes('function referenceCheckout()') && app.includes('function referenceCart()'),'Commerce routes missing');
assert.ok(app.includes('referenceHeader()'),'Shared header missing');
assert.ok(Array.isArray(data.products)&&data.products.length===62,'Phase 11 catalog must contain 62 products');
const skuSet=new Set();
for(const p of data.products){
  assert.ok(p.id && !skuSet.has(p.id),'Duplicate or missing product ID: '+p.id);skuSet.add(p.id);
  assert.ok(p.description && p.sku && p.specifications && p.stock>=0,'Incomplete product details: '+p.id);
  assert.ok(Number.isFinite(p.price)&&p.price>=0,'Invalid product price: '+p.id);
  const pictures=Array.isArray(p.images)&&p.images.length>1?p.images:[p.image];
  assert.ok(pictures.length>=1&&pictures.length<=3,'Gallery size out of range: '+p.id);
  for(const image of pictures){
    assert.ok(image.endsWith('.png'),'PNG-only product illustrations: '+p.id);
    assert.ok(fs.existsSync('assets/img/'+image),'Missing product gallery PNG: '+image);
  }
}
assert.equal(data.products.filter(p=>p.image.startsWith('catalog/')).length,50,'Expected 50 new products');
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
const studioCss=fs.readFileSync('admin-studio.css','utf8');
const studioMedia=fs.readFileSync('studio-media.js','utf8');
assert.ok(html.includes('studio-media.js')&&sw.includes('studio-media.js'),'PNG library script must be installed and cached');
assert.ok(studioMedia.includes('openDB()')&&studioMedia.includes('function gallery('),'PNG upload and gallery implementation missing');
assert.ok(studio.includes("media.fileField(")&&studio.includes('async e=>'),'Admin form must accept uploaded PNGs');
assert.ok(studioCss.includes('.studio-gallery-img')&&studioCss.includes('object-fit:contain!important'),'Full-image admin gallery missing');
assert.ok(html.includes('admin-studio.js')&&html.includes('admin-studio.css'),'Admin Studio assets not loaded');
assert.ok(sw.includes('admin-studio.js')&&sw.includes('admin-studio.css'),'Offline cache excludes Admin Studio');
assert.ok(studio.includes('function adminCategories()')&&studio.includes('function adminProducts()'),'Admin category and product editors missing');
assert.ok(studio.includes('function sellerDashboard()')&&studio.includes('function sellerProducts()'),'Seller Studio missing');
assert.ok(app.includes("read('admin_categories'")&&app.includes("read('admin_catalog_products'"),'Local catalog persistence missing');
assert.ok(studioCss.includes('.studio-category-row')&&studioCss.includes('.studio-seller-cta'),'Admin styles missing');
console.log('ShopEasy Reference static validation passed:',data.products.length,'products, premium routes, cache, assets.');