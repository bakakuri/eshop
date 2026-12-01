(function(root){
'use strict';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const number=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const stock=n=>number(n)&&Number.isInteger(n)?n:Infinity;
const groups=p=>Array.isArray(p?.optionGroups)?p.optionGroups:[];
const baseId=id=>String(id||'').split('~variant~')[0];
function decode(id){try{const p=JSON.parse(decodeURIComponent(String(id).split('~variant~')[1]||'%5B%5D'));return Array.isArray(p)?p.filter(x=>Array.isArray(x)&&x.length===2&&x.every(y=>typeof y==='string')):[];}catch{return [];}}
function exact(p,choices){return (Array.isArray(p.variants)?p.variants:[]).find(v=>v&&v.options&&Object.keys(v.options).length>0&&Object.entries(v.options).every(([k,x])=>choices[k]===x)&&groups(p).every(g=>own(v.options,g.id)));}
function valueStock(p,g,v){if(g.unavailableValues?.includes(v))return 0;return stock((g.stockByValue||g.stock||p.variantStock?.[g.id]||{})[v]);}
function valid(p,choices){return groups(p).every(g=>g.values.includes(choices[g.id]));}
const realHeadphoneImages={purple:'headphones-purple.png',black:'headphones-black.png',pink:'headphones-pink.png'};
function headphoneTone(v){return /შავ|black/i.test(v||'')?'black':/ვარდის|pink/i.test(v||'')?'pink':/იასამნის|იისფერ|purple|violet/i.test(v||'')?'purple':null;}
function resolve(p,choices){
 const match=exact(p,choices);let price=Number(p.price),oldPrice=Number(p.oldPrice||p.price),images=null;
 for(const g of groups(p)){const v=choices[g.id],delta=g.priceDeltaByValue?.[v],imgs=g.imagesByValue?.[v];if(typeof delta==='number'&&Number.isFinite(delta)){price+=delta;oldPrice+=delta;}if(Array.isArray(imgs)&&imgs.length)images=imgs;}
 if(match){if(number(match.price)){price=match.price;oldPrice=number(match.oldPrice)?match.oldPrice:price;}else if(number(match.oldPrice))oldPrice=match.oldPrice;if(Array.isArray(match.images)&&match.images.length)images=match.images;}
 if(!images&&['headphones','black','pink'].includes(p.id)){const g=groups(p).find(g=>/^(colors?|colours?|tone|ფერი|ფერები)$/i.test(g.id)||/^(ფერი|ფერები|color|colour)$/i.test(g.label||''));const tone=headphoneTone(g?choices[g.id]:choices.__legacyColor);if(tone)images=[realHeadphoneImages[tone]];}
 price=Math.max(0,Math.round(price*100)/100);oldPrice=Math.max(price,Math.round(oldPrice*100)/100);
 images=(images||p.images||[p.image]).filter(x=>typeof x==='string'&&(x.endsWith('.png')||x.startsWith('local:')||x.startsWith('idb:')));
 if(!images.length&&p.image)images=[p.image];
 return {price,oldPrice,images,stock:Math.min(stock(p.stock),...groups(p).map(g=>valueStock(p,g,choices[g.id])),stock(match?.stock)),match};
}
function remaining(p,pairs,cart,exclude=''){
 const choices=Object.fromEntries(pairs),r=resolve(p,choices);if(!valid(p,choices))return 0;
 const lines=Object.entries(cart).filter(([id,n])=>id!==exclude&&baseId(id)===p.id&&Number.isFinite(Number(n))&&Number(n)>0).map(([id,n])=>({n:Number(n),choices:Object.fromEntries(decode(id))}));
 const sum=xs=>xs.reduce((a,x)=>a+x.n,0);let left=stock(p.stock)-sum(lines);
 for(const g of groups(p)){const cap=valueStock(p,g,choices[g.id]);left=Math.min(left,cap-sum(lines.filter(x=>x.choices[g.id]===choices[g.id]||!own(x.choices,g.id))));}
 if(r.match)left=Math.min(left,stock(r.match.stock)-sum(lines.filter(x=>Object.entries(r.match.options).every(([k,v])=>x.choices[k]===v||!own(x.choices,k)))));
 return Math.max(0,left);
}
const api={resolve,remaining,valid,decode,baseId,valueStock};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ShopVariants=api;
})(typeof globalThis!=='undefined'?globalThis:this);
