import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {localAuth} from '../src/local-auth.mjs';
test('public founder session uses separate hash and never grants public admin',async()=>{
 const token='a'.repeat(64), H=s=>createHash('sha256').update(s).digest('hex');
 const owner={id:'owner',email:'owner@example.invalid',name:'Owner',role:'admin',is_founder:true};
 const publicAuth=localAuth({async connect(){return {release(){},async query(q,p){if(!p)return {};assert.match(q,/u.role='customer'/);assert.match(q,/u.role='admin' AND u.is_founder/);assert.deepEqual(p,[H(token),H('eshop-public-founder-v1:'+token)]);return {rows:[owner]};}};}},{publicCloud:true});
 assert.deepEqual(await publicAuth.me(token),{id:'owner',email:'owner@example.invalid',name:'Owner',role:'customer',founder:true});
 const privateAuth=localAuth({async query(q,p){assert.deepEqual(p,[H(token)]);return {rows:[]};}});
 assert.equal(await privateAuth.me(token),null);
});
