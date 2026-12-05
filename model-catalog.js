'use strict';

const input=document.querySelector('input');
const select=document.querySelector('select');
const status=document.querySelector('#status');
const items=document.querySelector('.items');
const refs=new Set(['support.apple.com','support.google.com','www.samsung.com','news.samsung.com','www.sony.com','www.logitech.com']);
const node=(tag,text,className)=>Object.assign(document.createElement(tag),{textContent:text,className});
const normalize=value=>value.trim().normalize('NFKC').toLowerCase();
let rows=[];
function sourceUrl(link){
  try{
    const url=new URL(link);
    if(url.protocol==='https:'&&refs.has(url.hostname)&&!url.username&&!url.password&&!url.port)return url.href;
  }catch{}
  return '';
}
function show(){
  const q=normalize(input.value);
  const selected=rows.filter(row=>(!select.value||row.subcategory===select.value)&&
    normalize(row.brand+' '+row.model+' '+row.subcategory).includes(q));
  items.replaceChildren(...selected.map(row=>{
    const item=node('li','','item');
    const link=node('a','მწარმოებლის ინფორმაცია','source');
    link.href=sourceUrl(row.source);
    link.setAttribute('aria-label',row.model+' · მწარმოებლის ინფორმაცია');
    item.append(node('p',row.subcategory+' · '+row.brand,'type'),node('h2',row.model,'title'),
      node('p','ჯერ არ იყიდება','availability'),link);
    return item;
  }));
  status.textContent=selected.length?selected.length+' მოდელი':'მოდელი ვერ მოიძებნა.';
}
async function load(){
  const response=await fetch('/model-catalog-electronics.json');
  if(!response.ok)throw Error('Unavailable');
  const data=await response.json();
  if(data.purpose!=='manufacturer-reference-only'||!Array.isArray(data.records)||data.records.length!==50||
    new Set(data.records.map(r=>r.id)).size!==50||data.records.some(r=>r.purchasable!==false||
      r.price!==null||r.stock!==null||r.availability!=='unconfirmed'||!sourceUrl(r.source)||
      !['id','brand','model','subcategory'].every(k=>typeof r[k]==='string'&&r[k].trim())))throw Error('Invalid catalog');
  rows=data.records;
  for(const name of new Set(rows.map(r=>r.subcategory)))select.add(new Option(name,name));
  input.addEventListener('input',show);
  select.addEventListener('change',show);
  document.querySelector('form').addEventListener('submit',event=>{event.preventDefault();show();});
  show();
}
load().catch(()=>{status.textContent='მოდელები ვერ ჩაიტვირთა. განაახლე გვერდი.';});
