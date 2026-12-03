const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const decimal=(v,zero=false)=>typeof v==='string'&&/^(?:0|[1-9][0-9]{0,18})$/.test(v)&&BigInt(v)<=9223372036854775807n&&(zero||v!=='0');
async function call(pool,sql,args){if(!uuid(args[0]))throw fail(403,'founder_required');const {rows:[r]}=await pool.query(sql,args);if(r?.answer==null)throw fail(403,'founder_required');return r.answer;}
export function founderToday(pool,actor){return call(pool,'SELECT shop.admin_today($1) AS answer',[actor]);}
export function founderChangeHistory(pool,actor,query){const before=query.get('before');if(before!==null&&!decimal(before))throw fail(400,'history_invalid_cursor');return call(pool,'SELECT shop.admin_catalog_history($1,$2) AS answer',[actor,before]);}
export async function founderRollbackBanner(pool,actor,body){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['action','historyId','bannerVersion'].includes(k))||body.action!=='rollback_banner_text'||!decimal(body.historyId)||!decimal(body.bannerVersion,true))throw fail(400,'history_invalid_request');
 const result=await call(pool,'SELECT shop.admin_banner_text_rollback($1,$2,$3) AS answer',[actor,body.historyId,body.bannerVersion]);
 if(result!=='ok')throw fail(...({not_found:[404,'history_not_found'],stale:[409,'history_stale_banner'],unsafe:[409,'history_unsafe_restore'],forbidden:[403,'founder_required']}[result]||[503,'history_unavailable']));
 return {ok:true};
}
