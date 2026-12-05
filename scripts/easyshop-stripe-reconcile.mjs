import {setTimeout as wait} from 'node:timers/promises';
import {createPool} from '../backend/src/db.mjs';
import {createStripeCheckout} from '../backend/cloud/stripe-checkout.mjs';
import {createStripeReconciler} from '../backend/cloud/stripe-reconciler.mjs';

const env=process.env;
if(env.ESHOP_STRIPE_MODE!=='sandbox'||env.ESHOP_DISPOSABLE_DB!=='yes'||env.VERCEL||env.NODE_ENV==='production')
 throw Error('Run reconciliation only against the isolated EasyShop sandbox.');
const address=new URL(env.ESHOP_STRIPE_PROVIDER_DATABASE_URL);
if(!['postgres:','postgresql:'].includes(address.protocol)||!['127.0.0.1','localhost'].includes(address.hostname)||
 address.username!=='eshop_owner_runtime'||!/^\/[a-z][a-z0-9_]*_sandbox$/.test(address.pathname)||address.search||address.hash)
 throw Error('A restricted local _sandbox database is required.');
const provider=createStripeCheckout(env),providerPool=createPool(address.href);
const worker=createStripeReconciler({provider,providerPool});
const ctl=new AbortController(),stop=()=>ctl.abort();
process.once('SIGINT',stop);process.once('SIGTERM',stop);
try{
 do {
  try {
   const summary=await worker.once();
   if(Object.values(summary).some(Boolean))console.log('Stripe Sandbox reconciliation',summary);
  }catch{
   console.error('Stripe Sandbox reconciliation unavailable.');
   if(process.argv.includes('--once')){process.exitCode=1;break;}
  }
  if(process.argv.includes('--once')||ctl.signal.aborted)break;
  await wait(60_000,null,{signal:ctl.signal}).catch(()=>{});
 }while(!ctl.signal.aborted);
}finally{await providerPool.end();}
