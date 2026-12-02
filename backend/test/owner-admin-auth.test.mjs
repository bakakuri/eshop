import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerAdminAuth} from '../cloud/owner-admin-auth.mjs';
test('only the founder can unlock; lock immediately revokes the elevated token without touching sign-in',async()=>{
 const state=new Map();
 const client={release(){},async query(sql,p){if(!/^(INSERT|DELETE|SELECT 1)/.test(sql))return {};const key=p[0]+p[1];if(sql.startsWith('INSERT'))state.set(key,p[2]);if(sql.startsWith('DELETE'))state.delete(key);return {rowCount:state.get(key)===p[2]&&state.has(key)?1:0};}};
 const pool={async connect(){return client;}};
 const a=ownerAdminAuth({pool}), u={id:'owner',founder:true}, session='a'.repeat(64);
 await assert.rejects(a.unlock({id:'c'},session),{status:403});
 const token=await a.unlock(u,session);
 assert.ok(await a.valid(u,session,token));
 assert.equal(await a.valid(u,'b'.repeat(64),token),false);
 await a.lock(u,session);assert.equal(await a.valid(u,session,token),false);
 const next=await a.unlock(u,session);assert.ok(await a.valid(u,session,next));assert.equal(await a.valid(u,session,token),false);
 assert.match(a.cookie(token),/Secure; HttpOnly; SameSite=Strict/);
});
