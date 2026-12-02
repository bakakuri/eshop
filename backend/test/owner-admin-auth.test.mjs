import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerAdminAuth} from '../cloud/owner-admin-auth.mjs';
const seed='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // RFC 6238 test key only
const env={ESHOP_OWNER_ADMIN_TOTP_SECRET:seed,ESHOP_OWNER_ADMIN_SIGNING_KEY:'q'.repeat(48)};
const current=1700000010000;
test('stays disabled without both secrets',()=>assert.equal(ownerAdminAuth({env:{},pool:null}),null));
test('ordinary customers cannot unlock or use an owner session',async()=>{
 const auth=ownerAdminAuth({env,pool:null,clock:()=>current});
 await assert.rejects(auth.unlock({id:'c'},'t','123456'),{status:403});
 assert.equal(auth.valid({id:'c'},'t','anything'),false);
});
test('a standard TOTP unlock is isolated to the founder and session, rejects replay and expires',async()=>{
 let time=1111111109000,used=false;
 const auth=ownerAdminAuth({env,clock:()=>time,pool:{async query(){if(used)return{rowCount:0};used=true;return{rowCount:1};}}});
 const founder={id:'owner',founder:true};
 const value=await auth.unlock(founder,'ordinary-session','081804');
 assert.equal(auth.valid(founder,'ordinary-session',value),true);
 assert.equal(auth.valid(founder,'other-session',value),false);
 assert.equal(auth.valid(founder,'ordinary-session',value.slice(0,-1)),false);
 await assert.rejects(auth.unlock(founder,'ordinary-session','081804'),{status:401,message:'owner_code_used'});
 time+=901000;assert.equal(auth.valid(founder,'ordinary-session',value),false);
 assert.match(auth.cookie(value),/Secure; HttpOnly; SameSite=Strict/);
});
