import {createHash} from 'node:crypto';

const error=(status,message)=>Object.assign(new Error(message),{status});
const invalid=()=>error(400,'search_tools_invalid');
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const ge={ა:'a',ბ:'b',გ:'g',დ:'d',ე:'e',ვ:'v',ზ:'z',თ:'t',ი:'i',კ:'k',ლ:'l',მ:'m',ნ:'n',ო:'o',პ:'p',ჟ:'zh',რ:'r',ს:'s',ტ:'t',უ:'u',ფ:'p',ქ:'k',ღ:'gh',ყ:'q',შ:'sh',ჩ:'ch',ც:'ts',ძ:'dz',წ:'ts',ჭ:'ch',ხ:'kh',ჯ:'j',ჰ:'h'};
const fold=x=>(typeof x==='string'?x.trim():'').normalize('NFC').toLocaleLowerCase('ka');
const words=x=>fold(x).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[ა-ჰ]/g,c=>ge[c]||c).replace(/[’']/g,'').match(/[\p{L}\p{N}]+/gu)||[];
const catalogKeys=['title','name','brand','sku','model'];
export const searchTopics=Object.freeze({
 smartphone:'სმარტფონი',tablet:'ტაბლეტი',laptop:'ლეპტოპი',headphones:'ყურსასმენი',speaker:'დინამიკი',camera:'კამერა',monitor:'მონიტორი',
 shoes:'ფეხსაცმელი',dress:'კაბა',bag:'ჩანთა',perfume:'სუნამო',watch:'საათი',sofa:'დივანი',printer:'პრინტერი',console:'კონსოლი',washing_machine:'სარეცხი მანქანა'
});
const zeroCats=new Set(['all','electronics','fashion']);
const actionFields=Object.freeze({
 save:['query','category','discounted','alerts'],alerts:['id','enabled'],remove:['id'],seen:['id','productId'],zero:['topic','category','discounted']
});
const statusMap={unauthorized:401,unavailable:404,invalid:400,already_saved:409,limit:409};

function distance(a,b,limit){
 if(Math.abs(a.length-b.length)>limit)return limit+1;
 let previous=Array.from({length:b.length+1},(_,i)=>i),previous2=[];
 for(let i=1;i<=a.length;i++){
  const current=[i];
  for(let j=1;j<=b.length;j++){
   current[j]=Math.min(previous[j]+1,current[j-1]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));
   if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])current[j]=Math.min(current[j],previous2[j-2]+1);
  }
  previous2=previous;previous=current;
 }
 return previous[b.length];
}
const colloquial={...ge,ფ:'f',ქ:'q',ხ:'x',ც:'c',ძ:'dz',წ:'w',ჭ:'ch',ღ:'gh',ყ:'y'};
const shortGeo={...colloquial,შ:'s',ჩ:'c',ჭ:'c',ღ:'g',ძ:'z'};
const qGeo={...colloquial,ხ:'q'};
const token=x=>fold(x).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[’']/g,'').match(/[\p{L}\p{N}]+/gu)||[];
const transliterate=(t,map)=>t.replace(/[ა-ჰ]/g,c=>map[c]||c);
const aliases=t=>[...new Set([t,transliterate(t,ge),transliterate(t,colloquial),transliterate(t,shortGeo),transliterate(t,qGeo)])];
const lexical=Object.freeze({
 shoes:['ფეხსაცმელი','ფეხსაცმელები','shoe','shoes','sneaker','sneakers','trainer','trainers','boots','sandal','sandals'],
 smartphone:['სმარტფონი','სმარტფონები','smartphone','smartphones','ტელეფონი','ტელეფონები','iphone'],
 tablet:['ტაბლეტი','ტაბლეტები','tablet','tablets','ipad'],
 laptop:['ლეპტოპი','ლეპტოპები','laptop','laptops','ნოუთბუქი','notebook','notebooks'],
 headphones:['ყურსასმენი','ყურსასმენები','headphone','headphones','earbuds'],
 speaker:['დინამიკი','დინამიკები','speaker','speakers'],
 camera:['კამერა','კამერები','camera','cameras'],
 monitor:['მონიტორი','მონიტორები','monitor','monitors'],
 dress:['კაბა','კაბები','dress','dresses'],
 bag:['ჩანთა','ჩანთები','bag','bags','handbag','handbags'],
 perfume:['სუნამო','სუნამოები','perfume','perfumes'],
 watch:['საათი','საათები','watch','watches'],
 sofa:['დივანი','დივანები','sofa','sofas','couch'],
 printer:['პრინტერი','პრინტერები','printer','printers'],
 console:['კონსოლი','კონსოლები','console','consoles'],
 washing_machine:['სარეცხი მანქანა','სარეცხი მანქანები','washing machine','washing machines']
});
const indexTopic=new Map(Object.entries(lexical).flatMap(([key,labels])=>labels.flatMap(label=>{
 const columns=token(label).map(aliases);
 return columns.reduce((phrases,parts)=>phrases.flatMap(prefix=>parts.map(part=>prefix?prefix+' '+part:part)),['']).map(x=>[x,key]);
})));
function searchTopic(query){
 const all=token(query);
 return all.length&&all.length<=3&&!/[\d@+_:;=\/\\]/u.test(query)?indexTopic.get(all.join(' '))||null:null;
}
function fallbackScore(q,w){
 if(q===w) return 7;
 if(/\d/.test(q+w))return -1; // Existing SKU matching runs separately.
 const qa=aliases(q),wa=aliases(w);
 for(const a of qa)for(const b of wa){
  if(a===b)return 5;
 }
 if(q.length<4||q.length>32||w.length>32)return -1;
 for(const a of qa)for(const b of wa){
  if(a.length>=4&&b.startsWith(a))return 3;
  const n=a.length>=8?2:1;
  if(a.length<=32&&b.length<=32&&distance(a,b,n)<=n)return 0;
 }
 return -1;
}
function expandedRank(query,catalog){
 const inputs=token(query).slice(0,12);
 if(!inputs.length)return -1;
 const exactTopic=searchTopic(query);
 if(exactTopic){
  const values=lexical[exactTopic];
  if(catalog.slice(0,2).some(text=>{const w=token(text);return values.some(name=>{
   const term=token(name);
   return w.some((_,i)=>term.every((t,j)=>w[i+j]&&aliases(t).some(a=>aliases(w[i+j]).includes(a))));
  });}))return 1;
 }
 const words=[...new Set(catalog.flatMap(token))];
 let score=0;
 for(const q of inputs){
  let best=-1;
  for(const w of words)best=Math.max(best,fallbackScore(q,w));
  if(best<0)return -1;
  score+=best;
 }
 // Fallback scores stay below the weakest legacy match, so legacy order is unchanged.
 return Math.min(0.9,score/(inputs.length*8));
}
// Product identity and matching rules intentionally mirror ShopEasyCatalogUpgrades.rank.
// A bounded test compares this implementation against the browser search.
export function storefrontSearchMatches(p,query){
 const qs=words(query).slice(0,12);
 if(!qs.length)return !fold(query);
 const catalog=[...new Set(catalogKeys.flatMap(k=>words(p?.[k])))];
 return qs.every(q=>catalog.some(w=>{
  if(q===w||(q.length>=2&&w.startsWith(q))||(q.length>=3&&w.includes(q)))return true;
  if(/\d/.test(q+w)||q.length<4||q.length>32||w.length>32)return false;
  const n=q.length>=8?2:1;
  return distance(q,w,n)<=n;
 }))||expandedRank(query,catalogKeys.map(k=>p?.[k]))>=0;
}
function safeQuery(raw){
 if(typeof raw!=='string'||[...raw].length>80||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(raw))throw invalid();
 const q=raw.normalize('NFC').trim().replace(/\s+/gu,' ');
 if(q&&!words(q).length)throw invalid();
 return q;
}
export function searchToolsQuery(search,transport){
 const out=new URLSearchParams();
 for(const key of ['view','days']){
  const values=search.getAll(key);
  if(values.length>1)throw invalid();
  if(transport&&typeof transport==='object'&&Object.hasOwn(transport,key)){
   const v=transport[key];
   if(typeof v==='string')values.push(v);
   else if(Array.isArray(v)&&v.length===1&&typeof v[0]==='string')values.push(v[0]);
   else if(v!==undefined)throw invalid();
  }
  if(new Set(values).size>1)throw invalid();
  if(values.length)out.set(key,values[0]);
 }
 if(out.has('days')&&(out.get('view')!=='analytics'||!['7','14','30'].includes(out.get('days'))))throw invalid();
 return out;
}
async function txn(pool,a,fn){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.search_tools_actor',$1,true)",[a]);
  const result=await fn(c);
  await c.query('COMMIT');
  return result;
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
}
const val=async(c,sql,args=[])=> (await c.query(sql,args)).rows[0]?.value??null;
async function rate(pool,a,verb,cap,seconds=60){
 const bucket=createHash('sha256').update('eshop-saved-search-rate:v1:'+verb+':'+a).digest('hex');
 const hit=await pool.query(`INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
 VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/$3::integer)*$3::integer),1)
 ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=shop.public_auth_rate_limits.attempts+1
 WHERE shop.public_auth_rate_limits.attempts<$2 RETURNING attempts`,[bucket,cap,seconds]);
 return Boolean(hit.rowCount);
}
async function reconcile(c){
 const rows=await val(c,'SELECT shop.storefront_search_reconcile_candidates() AS value');
 if(!Array.isArray(rows))throw error(401,'search_tools_unauthorized');
 const found=[];
 // A criterion has to match both the original publication and the currently visible listing.
 for(const s of rows)for(const p of (s.candidates||[])){
  const matched=storefrontSearchMatches(p.snapshot,s.query)&&storefrontSearchMatches(p,s.query);
  found.push({search_id:s.id,product_id:p.id,matched});
 }
 if(found.length)await c.query('SELECT shop.storefront_search_reconcile_commit($1::jsonb)',[JSON.stringify(found)]);
}
function checkedStatus(result){
 if(result!=='ok')throw error(statusMap[result]??503,result?'search_tools_'+result:'search_tools_unavailable');
}
export async function storefrontSearchTools(pool,user,q,body=null){
 if(!uuid(user?.id))throw error(401,'search_tools_unauthorized');
 const a=user.id;
 if(body!==null){
  if(typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(actionFields,body.action)||[...q.keys()].length||
   Object.keys(body).some(k=>k!=='action'&&!actionFields[body.action].includes(k)))throw invalid();
  const action=body.action;
  if(action==='zero'){
   const {topic,category,discounted}=body;
   if(typeof topic!=='string'||!Object.hasOwn(searchTopics,topic)||!zeroCats.has(category)||typeof discounted!=='boolean')throw invalid();
   // This generic per-account throttle stores no search phrase/topic in its key; one accepted attempt daily.
   if(!await rate(pool,a,'zero',1,86400))return {ok:true};
   return txn(pool,a,async c=>{
    const candidates=await val(c,'SELECT shop.storefront_zero_match_input($1,$2) AS value',[category,discounted]);
    if(!Array.isArray(candidates)||candidates.length>1000)return {ok:true};
    const term=category==='all'?searchTopics[topic]:'';
    if(candidates.some(p=>storefrontSearchMatches(p,term)))return {ok:true};
    checkedStatus(await val(c,'SELECT shop.storefront_zero_add($1,$2,$3) AS value',[topic,category,discounted]));
    return {ok:true};
   });
  }
  let call,params;
  if(action==='save'){
   const term=safeQuery(body.query),{category,discounted,alerts}=body;
   if(!slug(category)||typeof discounted!=='boolean'||typeof alerts!=='boolean'||
    (term&&category!=='all')||(!term&&category==='all'&&!discounted))throw invalid();
   call='SELECT shop.storefront_search_save($1,$2,$3,$4,$5) AS value';
   params=[term,fold(term),category,discounted,alerts];
  }else{
   if(!uuid(body.id)||(action==='alerts'&&typeof body.enabled!=='boolean')||(action==='seen'&&!slug(body.productId)))throw invalid();
   call='SELECT shop.storefront_search_change($1,$2,$3,$4) AS value';
   params=[body.id,action,body.enabled??null,body.productId??null];
  }
  if(!await rate(pool,a,'mutate',20))throw error(429,'try_again_later');
  return txn(pool,a,async c=>{checkedStatus(await val(c,call,params));return {ok:true};});
 }
 const view=q.get('view');
 if(q.getAll('view').length!==1||[...q.keys()].some(k=>k!=='view'&&(view!=='analytics'||k!=='days'))||!['saved','summary','analytics'].includes(view))throw invalid();
 if(view==='analytics'){
  if(!user?.founder)throw error(403,'search_tools_founder_required');
  const days=q.get('days');
  if(q.getAll('days').length>1||days!==null&&!['7','14','30'].includes(days))throw invalid();
  return txn(pool,a,async c=>{
   const r=days===null?await val(c,'SELECT shop.storefront_zero_analytics() AS value'):
    await val(c,'SELECT shop.storefront_zero_report($1::integer) AS value',[Number(days)]);
   if(!r)throw error(403,'search_tools_founder_required');
   return r;
  });
 }
 // Briefly throttle expensive candidates and let the existing inbox state remain readable.
 const run=await rate(pool,a,'reconcile',4);
 return txn(pool,a,async c=>{
  if(run)await reconcile(c);
  const r=await val(c,'SELECT shop.storefront_search_saved($1) AS value',[view==='summary']);
  if(!r)throw error(401,'search_tools_unauthorized');
  return r;
 });
}
