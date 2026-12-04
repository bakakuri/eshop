(() => {
 'use strict';
 const key='se_readability_prefs_v1';
 const controls={large:'დიდი ტექსტი და ღილაკები',contrast:'მაღალი კონტრასტი',motion:'ნაკლები მოძრაობა'};
 const read=()=>{try{const saved=JSON.parse(localStorage.getItem(key));return Object.fromEntries(Object.keys(controls).map(k=>[k,saved?.[k]===true]));}catch{return {};}};
 const apply=()=>{const settings=read();for(const k of Object.keys(controls))document.documentElement.classList.toggle('se-a11y-'+k,settings[k]===true);};
 apply();
 document.addEventListener('change',e=>{
  const k=e.target.dataset?.seA11y;
  if(!Object.hasOwn(controls,k)||!e.target.closest('[data-readability]'))return;
  const settings=read();settings[k]=e.target.checked;
  try{localStorage.setItem(key,JSON.stringify(settings));}catch{
   document.documentElement.classList.toggle('se-a11y-'+k,e.target.checked);
   return;
  }
  apply();
 });
 addEventListener('storage',e=>{if(e.key===key||e.key===null)apply();});
 const preferences=()=>{
  return '<section class="se-readability" data-readability aria-labelledby="se-readability-title">'+
   '<h2 id="se-readability-title">ეკრანის ხელმისაწვდომობა</h2><p>პარამეტრები ამ ბრაუზერში ინახება.</p>'+
   Object.entries(controls).map(([k,label])=>'<label class="se-readability-choice"><span>'+label+'</span>'+
    '<input type="checkbox" data-se-a11y="'+k+'" '+(document.documentElement.classList.contains('se-a11y-'+k)?'checked':'')+'></label>').join('')+'</section>';
 };
 window.ShopEasyReadability=Object.freeze({preferences});
})();
