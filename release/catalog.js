'use strict';
const byId=id=>document.getElementById(id);
const detail=byId('category-detail'),grid=byId('catalog-grid'),notice=byId('catalog-status'),search=byId('category-query');
const path=location.pathname.replace(/\/$/,'')||'/';
const home=path==='/',listing=path==='/categories',selected=path.match(/^\/category\/([a-z0-9-]+)$/)?.[1];
const art={electronics:'se-phone-purple.webp',fashion:'se-tshirt.webp',home:'se-sofa.webp',beauty:'se-cosmetics.webp',toys:'se-teddy.webp',fitness:'se-dumbbell.webp',grocery:'se-groceries.webp',tools:'se-tools.webp',gifts:'se-promo-gift.webp',jewelry:'se-watch-yellow.webp',gaming:'se-headphones-purple.webp'};
const text=(tag,value,cls)=>{let element=document.createElement(tag);element.textContent=value;if(cls)element.className=cls;return element;};
const makeLink=(value,href,cls)=>{const a=text('a',value,cls);a.href=href;return a;};
const card=record=>{
 const a=makeLink('', '/category/'+record.id,'category-tile');
 if(art[record.id]){
  const img=document.createElement('img');img.src='/img/'+art[record.id];img.alt='';img.loading='lazy';img.width=88;img.height=88;a.append(img);
 }else a.append(text('span',record.title.slice(0,1),'letter'));
 a.append(text('strong',record.title));return a;
};
byId('home-hero').hidden=!home;
byId('all-link').hidden=!home;
if(home||listing)document.querySelector('[data-page="'+(home?'home':'categories')+'"]').setAttribute('aria-current','page');
if(!home&&!listing){
 document.querySelector('.catalog-section').hidden=true;
 detail.hidden=false;
 detail.append(makeLink('← ყველა კატეგორია','/categories','catalog-back'));
}
async function boot(){
 const r=await fetch('/catalog/categories.json');if(!r.ok)throw Error('catalog');
 const records=await r.json();if(!Array.isArray(records)||!records.every(x=>typeof x.title==='string'&&/^[a-z0-9-]+$/.test(x.id)))throw Error('catalog');
 if(!home&&!listing){
  const found=records.find(c=>c.id===selected);
  const title=found?.title||'კატეგორია ვერ მოიძებნა';
  document.title=title+' · E-Shop';
  detail.append(text('h1',title),text('p',found?'ამ კატეგორიაში გამოქვეყნებული პროდუქტი ჯერ არ არის.':'აირჩიე სხვა კატეგორია სრული ჩამონათვალიდან.'));
  return;
 }
 if(listing){const h=document.createElement('h1');h.id='category-title';h.textContent='ყველა კატეგორია';byId('category-title').replaceWith(h);}
 function render(){
  const q=search.value.normalize('NFC').trim().toLocaleLowerCase('ka');
  const matches=q?records.filter(x=>x.title.normalize('NFC').toLocaleLowerCase('ka').includes(q)):records;
  grid.classList.toggle('catalog-row',home&&!q);
  grid.replaceChildren(...matches.map(card));
  notice.textContent=matches.length?q?'ნაპოვნია: '+matches.length:matches.length+' კატეგორია':'კატეგორია ვერ მოიძებნა.';
 }
 render();search.addEventListener('input',render);
}
boot().catch(()=>{const target=detail.hidden?notice:detail;target.append(text('span','კატალოგი ვერ ჩაიტვირთა. განაახლე გვერდი.'));if(target===notice&&target.firstChild?.nodeType===Node.TEXT_NODE)target.firstChild.remove();});
