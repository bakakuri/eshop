import test from 'node:test';
import assert from 'node:assert/strict';
import {businessReporting} from '../cloud/business-reporting.mjs';
const actor={id:'ab000000-0000-4000-8000-000000000001',founder:true};
const params=s=>new URLSearchParams(s);
const reject=status=>e=>e.status===status;

test('founder reporting passes a canonical period by parameter and keeps currency totals unchanged',async()=>{
 const expected={daily:[],amounts:[{currency:'GEL',amount:'125.50'}]};
 const pool={query:async(sql,values)=>{
  assert.match(sql,/SELECT shop\.business_reporting\(\$1::uuid,\$2::integer\) AS result/);
  assert.deepEqual(values,[actor.id,14]);return {rows:[{result:expected}]};
 }};
 assert.equal(await businessReporting(pool,actor,params('days=14')),expected);
});

test('founder reporting rejects anonymous and non-founder callers before querying',async()=>{
 const pool={query:async()=>assert.fail('unauthorized query')};
 for(const user of [null,{id:actor.id},{id:actor.id,founder:false}])
  await assert.rejects(businessReporting(pool,user,params('days=30')),reject(403));
});

test('founder reports only support bounded canonical periods',async()=>{
 const pool={query:async()=>assert.fail('invalid period queried')};
 for(const q of ['days=','days=-1','days=365','days=07','days=30&days=30','days=30&userId=x'])
  await assert.rejects(businessReporting(pool,actor,params(q)),reject(400));
});

test('database re-checks founder status and missing server config fails closed',async()=>{
 await assert.rejects(businessReporting({query:async()=>({rows:[{result:null}]})},actor,params('')),reject(403));
 await assert.rejects(businessReporting(null,actor,params('')),reject(503));
});
