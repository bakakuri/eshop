import {createPool} from '../backend/src/db.mjs';
import {readStripeHealth} from '../backend/cloud/stripe-health.mjs';

const {ESHOP_STRIPE_MONITOR_DATABASE_URL:url,ESHOP_STRIPE_MONITOR_MODE:mode}=process.env;
if(!url||!['sandbox','live'].includes(mode)){
 console.error('Use an explicit Stripe monitoring mode and a private read-only operator connection.');
 process.exit(1);
}
const pool=createPool(url);
let client;
try{
 client=await pool.connect();
 await client.query('BEGIN READ ONLY');
 const counts=await readStripeHealth(client,mode);
 await client.query('COMMIT');
 console.log(JSON.stringify({mode,...counts}));
 if(Object.values(counts).some(n=>n>0))process.exitCode=2;
}catch{
 await client?.query('ROLLBACK').catch(()=>{});
 console.error('Stripe monitoring is unavailable. Check the operator connection and migrations.');
 process.exitCode=1;
}finally{
 client?.release();await pool.end();
}
