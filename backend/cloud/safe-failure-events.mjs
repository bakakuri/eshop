import {randomBytes} from 'node:crypto';
export async function safeFailureEvent(pool,area,error){
 const status=Number(error.status)||(/^40001$|^40P01$/.test(error.code)?409:503);
 if(![409,429].includes(status)&&status<500)return null;
 const classification=status>=500?'service':status===429?'limited':/stale|changed/i.test(error.message)?'stale':'conflict';
 const code=randomBytes(6).toString('hex').toUpperCase();
 try{const {rows:[row]}=await pool.query('SELECT shop.insert_safe_failure($1,$2,$3) AS recorded',[code,area,classification]);return row?.recorded?code:null;}catch{return null;}
}
