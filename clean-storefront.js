(()=>{
'use strict';
// This branch starts with a clean catalog. Remove obsolete browser-only demo records once.
try{
 if(localStorage.getItem('se_clean_catalog_v1')!=='yes'){
  for(const key of Object.keys(localStorage))if(key.startsWith('se_'))localStorage.removeItem(key);
  localStorage.setItem('se_clean_catalog_v1','yes');
 }
}catch(_){}
function route(){
 const page=location.hash.replace(/^#\/?/,'').split('?')[0];
 const api=window.ShopEasyStudio;
 const staff=['admin','catalog_manager','order_manager'].includes(api?.state.localRole);
 if(['categories','browse-category'].includes(page))return;
 if(window.ShopEasyLocalBackend&&(['login','register'].includes(page)||page.startsWith('admin-')))return;
 location.replace('#/'+(page==='profile'&&staff?'admin-dashboard':'categories'));
}
route();
window.addEventListener('hashchange',route,true);
window.addEventListener('DOMContentLoaded',()=>{
 const api=window.ShopEasyStudio;if(!api)return;
 const state=api.state;
 if(!state.loggedIn){state.orders=[];state.points=0;state.history=[];state.profileName='';state.profileEmail='';state.activeOrder='';state.address='';}
 state.p4Stocks=[];state.p4AdminOrders=[];
 state.product=state.items[0]?.id||'';
 const original=api.views.categories;
 api.views.categories=()=>{
  const t=document.createElement('template');t.innerHTML=original();
  for(const node of t.content.querySelectorAll('.ref-category-promo,.ref-searchbox,.ref-search-box,.ref-search'))node.remove();
  // Remove search forms without relying on a particular historical search class.
  for(const node of t.content.querySelectorAll('form'))if(node.querySelector('input[type="search"],input[name="q"],input[name="query"]'))node.remove();
  return t.innerHTML;
 };
 const oldBrowse=api.views['browse-category'];
 api.views['browse-category']=()=>{
  const t=document.createElement('template');t.innerHTML=oldBrowse();
  if(!state.items.some(p=>p.category===state.category)){
   const h=t.content.querySelector('.tree-current-hero p');if(h)h.textContent='პროდუქცია ჯერ არ არის';
  }
  return t.innerHTML;
 };
 const update=()=>{document.body.classList.toggle('clean-public-categories',['categories','browse-category'].includes(location.hash.replace(/^#\/?/,'').split('?')[0]));};
 window.addEventListener('hashchange',update);update();api.render();
});
})();
