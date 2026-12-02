import test from 'node:test';
import assert from 'node:assert/strict';
import {publicAuthGuard} from '../cloud/public-auth-guard.mjs';
const cfg={ESHOP_PUBLIC_AUTH_ENABLED:'true',ESHOP_PUBLIC_AUTH_RATE_KEY:'x'.repeat(32)};
const headers={'x-vercel-forwarded-for':'192.0.2.7'};
test('public registration stays closed without explicit configuration',async()=>{
 const run=publicAuthGuard({query(){assert.fail('no public writes');}},{});
 await assert.rejects(run('register',headers,'person@example.invalid'),{status:503});
});
test('refuses missing, ambiguous or non-Vercel IP input',async()=>{
 const run=publicAuthGuard({query(){assert.fail('no bucket write');}},cfg);
 await assert.rejects(run('login',{'x-forwarded-for':'192.0.2.7'},'person@example.invalid'),{status:403});
 await assert.rejects(run('login',{'x-vercel-forwarded-for':'192.0.2.7, 192.0.2.8'},'person@example.invalid'),{status:403});
});
test('uses hashed, stable shared buckets and separate per-route limits',async()=>{
 const seen=[];const run=publicAuthGuard({async query(q,args){seen.push({q,args});return {rowCount:1};}},cfg);
 await run('login',headers,' User@Example.Invalid ');await run('login',headers,'user@example.invalid');await run('register',headers,'user@example.invalid');
 assert.deepEqual(seen.slice(0,2).map(x=>x.args),seen.slice(2,4).map(x=>x.args));
 assert.deepEqual(seen.map(x=>x.args[2]),[40,12,40,12,10,4]);
 assert.ok(seen.every(x=>x.q.includes('ON CONFLICT')&&/^[a-f0-9]{64}$/.test(x.args[0])));
 assert.notEqual(seen[0].args[0],seen[1].args[0]);assert.notEqual(seen[1].args[0],seen[5].args[0]);
});
test('429 stops authentication when an atomic cap is hit',async()=>{
 let count=0;const run=publicAuthGuard({async query(){count++;return {rowCount:0};}},cfg);
 await assert.rejects(run('register',headers,'person@example.invalid'),{status:429});assert.equal(count,1);
});
