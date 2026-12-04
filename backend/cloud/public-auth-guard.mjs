import {createHash,createHmac} from 'node:crypto';
import {isIP} from 'node:net';

const fail=(status,message)=>Object.assign(new Error(message),{status});
const windowSeconds=600;
const query=`
 INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
 VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/$2)*$2),1)
 ON CONFLICT(bucket,window_start) DO UPDATE
 SET attempts=shop.public_auth_rate_limits.attempts+1
 WHERE shop.public_auth_rate_limits.attempts<$3
 RETURNING attempts
`;

export function publicAuthGuard(pool,env){
 return async (kind,headers,email)=>{
  const secret=env.ESHOP_PUBLIC_AUTH_RATE_KEY;
  if(env.ESHOP_PUBLIC_AUTH_ENABLED!=='true'||typeof secret!=='string'||Buffer.byteLength(secret)<32){
   throw fail(503,'public_auth_not_open');
  }
  if(!['register','login','store-apply','growth-open'].includes(kind))throw fail(400,'invalid_request');
  // Vercel sets this independently of forwarded headers from an upstream proxy.
  const ip=headers['x-vercel-forwarded-for'];
  if(typeof ip!=='string'||!isIP(ip.trim()))throw fail(403,'trusted_client_address_required');
  const account=typeof email==='string'?email.trim().toLowerCase().slice(0,254):'';
  const bucket=(scope,value)=>createHmac('sha256',secret).update(kind+':'+scope+':'+value).digest('hex');
  const buckets=kind==='growth-open'?[[bucket('ip',ip.trim()),60]]:
   [[bucket('ip',ip.trim()),kind==='store-apply'?20:kind==='register'?10:40],[bucket('account',account),kind==='store-apply'?6:kind==='register'?4:12]];
  for(const [key,limit] of buckets){
   const {rowCount}=await pool.query(query,[key,windowSeconds,limit]);
   if(!rowCount)throw fail(429,'try_again_later');
  }
 };
}

export async function signedInWriteGuard(pool,kind,actor){
 const limits={question:8};
 if(!Object.hasOwn(limits,kind)||typeof actor!=='string')throw fail(400,'invalid_request');
 const key=createHash('sha256').update('eshop:signed-write:'+kind+':'+actor).digest('hex');
 if(!(await pool.query(query,[key,windowSeconds,limits[kind]])).rowCount)throw fail(429,'try_again_later');
}
