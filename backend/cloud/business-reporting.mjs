const periods=new Set(['7','14','30','90']);
const fail=(status,message)=>Object.assign(Error(message),{status});

export async function businessReporting(pool,user,query){
 if(!user?.id||user.founder!==true)throw fail(403,'founder_required');
 if(!pool)throw fail(503,'business_reporting_unavailable');
 const days=query.get('days')??'30';
 if(!periods.has(days)||query.getAll('days').length>1||Array.from(query.keys()).some(k=>k!=='days'))
  throw fail(400,'business_reporting_invalid_period');
 const {rows:[row]}=await pool.query('SELECT shop.business_reporting($1::uuid,$2::integer) AS result',[user.id,Number(days)]);
 if(!row?.result)throw fail(403,'founder_required');
 return row.result;
}
