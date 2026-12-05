(function(root){
'use strict';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const number=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const stock=n=>number(n)&&Number.isInteger(n)?n:Infinity;
const groups=p=>Array.isArray(p?.optionGroups)?p.optionGroups:[];
const baseId=id=>String(id||'').split('~variant~')[0];
function decode(id){try{const p=JSON.parse(decodeURIComponent(String(id).split('~variant~')[1]||'%5B%5D'));return Array.isArray(p)?p.filter(x=>Array.isArray(x)&&x.length===2&&x.every(y=>typeof y==='string')):[];}catch{return [];}}
function exact(p,choices){return (Array.isArray(p.variants)?p.variants:[]).find(v=>v&&v.enabled!==false&&v.options&&Object.keys(v.options).length>0&&Object.entries(v.options).every(([k,x])=>choices[k]===x)&&groups(p).every(g=>own(v.options,g.id)));}
function valueStock(p,g,v){if(g.unavailableValues?.includes(v))return 0;return stock((g.stockByValue||g.stock||p.variantStock?.[g.id]||{})[v]);}
function valid(p,choices){return groups(p).every(g=>g.values.includes(choices[g.id]));}
const realHeadphoneImages={purple:'headphones-purple.png',black:'headphones-black.png',pink:'headphones-pink.png'};
function headphoneTone(v){return /შავ|black/i.test(v||'')?'black':/ვარდის|pink/i.test(v||'')?'pink':/იასამნის|იისფერ|purple|violet/i.test(v||'')?'purple':null;}
const photoList=paths=>Array.isArray(paths)?[...new Set(paths.filter(x=>typeof x==='string'&&(/\.png$/i.test(x)||x.startsWith('local:')||x.startsWith('idb:'))))]:[];
const colorGroup=g=>/^(colors?|colours?|tone|ფერი|ფერები)$/i.test(g.id)||/^(ფერი|ფერები|color|colour)$/i.test(g.label||'');
function sharedOptions(p,input){
 if(typeof input!=='string'||input.length>4096)return null;
 try{
  const candidates=JSON.parse(input),gs=groups(p);
  if(!Array.isArray(candidates)||!gs.length||candidates.length!==gs.length||candidates.length>20)return null;
  const byGroup=new Map(gs.map(g=>[g.id,g])),choices=new Map();
  for(const entry of candidates){
   if(!Array.isArray(entry)||entry.length!==2||entry.some(x=>typeof x!=='string')||choices.has(entry[0])||!byGroup.get(entry[0])?.values.includes(entry[1]))return null;
   choices.set(...entry);
  }
  const pairs=gs.map(g=>[g.id,choices.get(g.id)]);
  if(Array.isArray(p.variants)&&p.variants.length&&!exact(p,Object.fromEntries(pairs)))return null;
  return pairs;
 }catch{return null;}
}
function resolve(p,choices){
 const match=exact(p,choices);let price=Number(p.price),oldPrice=Number(p.oldPrice||p.price),colorImages=[],optionImages=[];
 for(const g of groups(p)){
  const v=choices[g.id],delta=g.priceDeltaByValue?.[v],imgs=photoList(g.imagesByValue?.[v]);
  if(typeof delta==='number'&&Number.isFinite(delta)){price+=delta;oldPrice+=delta;}
  if(imgs.length){if(colorGroup(g)&&!colorImages.length)colorImages=imgs;else if(!optionImages.length)optionImages=imgs;}
 }
 if(match){if(number(match.price)){price=match.price;oldPrice=number(match.oldPrice)?match.oldPrice:price;}else if(number(match.oldPrice))oldPrice=match.oldPrice;}
 // Public galleries must not present an unassigned product image as the selected color.
 const hasMultipleColors=groups(p).some(g=>colorGroup(g)&&g.values.length>1&&g.values.includes(choices[g.id]));
 // Use only the most specific configured set, never mix in another color or base gallery.
 let images=photoList(match?.images);
 const colorPhotoAvailable=images.length>0||colorImages.length>0;
 if(!images.length)images=colorImages.length?colorImages:optionImages;
 if(!images.length&&['headphones','black','pink'].includes(p.id)){
  const g=groups(p).find(colorGroup),tone=headphoneTone(g?choices[g.id]:choices.__legacyColor);if(tone)images=[realHeadphoneImages[tone]];
 }
 if(!images.length)images=photoList(p.images);
 if(!images.length&&typeof p.image==='string'&&p.image)images=[p.image];
 price=Math.max(0,Math.round(price*100)/100);oldPrice=Math.max(price,Math.round(oldPrice*100)/100);
 return {price,oldPrice,images,colorPhotoMissing:hasMultipleColors&&!colorPhotoAvailable,stock:Math.min(stock(p.stock),...groups(p).map(g=>valueStock(p,g,choices[g.id])),stock(match?.stock)),match};
}
function remaining(p,pairs,cart,exclude=''){
 const choices=Object.fromEntries(pairs),r=resolve(p,choices);if(!valid(p,choices))return 0;
 const lines=Object.entries(cart).filter(([id,n])=>id!==exclude&&baseId(id)===p.id&&Number.isFinite(Number(n))&&Number(n)>0).map(([id,n])=>({n:Number(n),choices:Object.fromEntries(decode(id))}));
 const sum=xs=>xs.reduce((a,x)=>a+x.n,0);let left=stock(p.stock)-sum(lines);
 for(const g of groups(p)){const cap=valueStock(p,g,choices[g.id]);left=Math.min(left,cap-sum(lines.filter(x=>x.choices[g.id]===choices[g.id]||!own(x.choices,g.id))));}
 if(r.match)left=Math.min(left,stock(r.match.stock)-sum(lines.filter(x=>Object.entries(r.match.options).every(([k,v])=>x.choices[k]===v||!own(x.choices,k)))));
 return Math.max(0,left);
}
const api={resolve,remaining,valid,decode,baseId,valueStock,sharedOptions};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ShopVariants=api;
})(typeof globalThis!=='undefined'?globalThis:this);
