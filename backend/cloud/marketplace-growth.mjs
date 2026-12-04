const fail=(status,message)=>Object.assign(Error(message),{status});
const key=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
export const growthUuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const trimmed=(x,max)=>typeof x==='string'&&x.trim().length>0&&[...x.trim()].length<=max&&!/[\x00-\x1f\x7f]/.test(x);
const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const status=x=>['all','active','draft','archived','inactive'].includes(x);
const actionShape={
 track_open:{product:key,campaign:growthUuid},
 submit:{product:key,kind:x=>['negotiate','wholesale'].includes(x),quantity:x=>integer(x,1,1e6),offerMinor:x=>x===null||integer(x,1,1e8)},
 settings:{product:key,negotiate:x=>typeof x==='boolean',wholesale:x=>typeof x==='boolean',titleEn:x=>x===null||trimmed(x,160),
  tierQty:x=>x===null||integer(x,2,1e6),tierMinor:x=>x===null||integer(x,1,1e8)},
 showcase:{theme:x=>trimmed(x,100),enabled:x=>typeof x==='boolean'},
 sponsor:{store:growthUuid,sponsored:x=>typeof x==='boolean'},
 threshold_set:{city:x=>trimmed(x,100),currency:x=>['GEL','GBP','EUR','USD'].includes(x),minimumMinor:x=>integer(x,0,1e8)},
 decide:{id:growthUuid,decision:x=>['consider','decline'].includes(x)}
};
const queryShape={product:['product'],threshold:['product'],showcases:[],seller:[],founder:[],export:['status','after']};
export function spreadsheetCell(value){
 const str=String(value??'');
 // Protect Excel/Sheets when they strip leading Unicode spaces, or treat a
 // leading control as a new evaluating cell; always quote and double quotes.
 const safe=/^[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(str)?"'"+str:str;
 return '"'+safe.replaceAll('"','""')+'"';
}
export function csv(rows){
 const fields=['id','title','titleEn','status','price','currency'];
 return '\ufeff'+[fields.join(','),...rows.map(r=>fields.map(k=>spreadsheetCell(r[k])).join(','))].join('\r\n')+'\r\n';
}
async function run(pool,actor,action,params){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[actor||'']);
  const {rows:[row]}=await c.query('SELECT shop.marketplace_growth($1,$2::jsonb) AS result',[action,JSON.stringify(params)]);
  await c.query('COMMIT');return row.result;
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
}
export async function marketplaceGrowth(pool,user,q,body){
 const actor=growthUuid(user?.id)?user.id:null;
 let act,params;
 if(body){
  act=body.action;
  if(!Object.hasOwn(actionShape,act)||q.size)throw fail(400,'growth_invalid');
  const spec=actionShape[act],names=Object.keys(spec);
  if(names.length+1!==Object.keys(body).length||!names.every(k=>Object.hasOwn(body,k)&&spec[k](body[k])))throw fail(400,'growth_invalid');
  if(act==='submit'&&(body.kind==='negotiate')!==(body.offerMinor!==null)||
     act==='settings'&&(body.tierQty===null)!==(body.tierMinor===null))throw fail(400,'growth_invalid');
  params=Object.fromEntries(names.map(k=>[k,typeof body[k]==='string'?body[k].trim():body[k]]));
 }else{
  act=q.get('view');
  if(!Object.hasOwn(queryShape,act)||[...q.keys()].some(k=>k!=='view'&&!queryShape[act].includes(k)))throw fail(400,'growth_invalid');
  params=Object.fromEntries(queryShape[act].filter(k=>q.has(k)).map(k=>[k,q.get(k)]));
  if(['product','threshold'].includes(act)&&!key(params.product)||act==='export'&&
    (params.status!==undefined&&!status(params.status)||params.after!==undefined&&!key(params.after)))throw fail(400,'growth_invalid');
 }
 if(!['product','threshold','showcases','track_open'].includes(act)&&!actor)throw fail(401,'growth_unauthorized');
 const result=await run(pool,act==='track_open'?null:actor,act,params);
 if(result?.error)throw fail(({invalid:400,forbidden:403,unauthorized:401,unavailable:404,duplicate:409,rate_limit:429})[result.error]||503,'growth_'+result.error);
 if(!result)throw fail(503,'growth_unavailable');
 if(act!=='export')return result;
 return {content:csv(result.rows.slice(0,1000)),next:result.rows.length>1000?result.rows[999].id:null};
}
export async function applyGrowthTitles(pool,products){
 if(!products.length)return products;
 try{
  const titles=new Map();
  for(let i=0;i<products.length;i+=250){
   const result=await pool.query('SELECT id,title FROM shop.growth_public_titles($1::text[])',[products.slice(i,i+250).map(p=>p.id)]);
   for(const row of result.rows)titles.set(row.id,row.title);
  }
  return products.map(p=>titles.has(p.id)?{...p,titleEn:titles.get(p.id)}:p);
 }catch(e){if(e.code==='42883')return products;throw e;} // rolling compatibility before applying this migration
}
