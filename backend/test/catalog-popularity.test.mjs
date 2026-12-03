import assert from 'node:assert/strict';
import test from 'node:test';
import {categoriesWithPopularity,recordCatalogView} from '../cloud/catalog-popularity.mjs';

const root1={id:'a-root',parent_id:null,position:1},root2={id:'b-root',parent_id:null,position:2},child={id:'child',parent_id:'a-root',position:3};
test('real scores attach only to roots, preserving position/id order and zero fallback',async()=>{
 const rows=[{root_id:'b-root',popularity:'12'},{root_id:'a-root',popularity:'-1'},{root_id:'child',popularity:'42'}];
 assert.deepEqual(await categoriesWithPopularity({query:async()=>({rows})},[root1,root2,child]),[{...root1,popularity:0},{...root2,popularity:12},child]);
 const noMigration={query:async()=>{throw Object.assign(Error(),{code:'42883'});}};
 assert.deepEqual(await categoriesWithPopularity(noMigration,[root1,root2]),[{...root1,popularity:0},{...root2,popularity:0}]);
});
test('records only normalized dated HMAC and category; validates shape and trusted forwarding',async()=>{
 const calls=[],pool={query:async(...a)=>{calls.push(a);}},env={ESHOP_PUBLIC_AUTH_RATE_KEY:'x'.repeat(48)};
 const today=()=>new Date('2026-01-02T18:00:00Z'),tomorrow=()=>new Date('2026-01-03T00:00:00Z');
 const h=ip=>({'x-vercel-forwarded-for':ip});
 await recordCatalogView(pool,h('2001:0db8:0:0:0:0:0:1'),{categoryId:'a-root'},env,today);
 await recordCatalogView(pool,h('2001:db8::1'),{categoryId:'b-root'},env,today);
 await recordCatalogView(pool,h('2001:db8::1'),{categoryId:'a-root'},env,tomorrow);
 await recordCatalogView(pool,h('192.0.2.1, 198.51.100.1'),{categoryId:'a-root'},env,today);
 await recordCatalogView(pool,{'x-forwarded-for':'192.0.2.1'},{categoryId:'a-root'},env,today);
 await recordCatalogView(pool,h('192.0.2.1'),{categoryId:'a-root'},{},today);
 await assert.rejects(recordCatalogView(pool,h('192.0.2.1'),{categoryId:'a-root',clientId:'must-reject'},env,today),{status:400});
 await assert.rejects(recordCatalogView(pool,h('192.0.2.1'),{categoryId:'!bad'},env,today),{status:400});
 assert.equal(calls.length,3);
 assert.deepEqual(calls.map(x=>x[1][0]),['a-root','b-root','a-root']);
 assert.match(calls[0][1][1],/^[0-9a-f]{64}$/);
 assert.equal(calls[0][1][1],calls[1][1][1]);
 assert.notEqual(calls[0][1][1],calls[2][1][1]);
});
