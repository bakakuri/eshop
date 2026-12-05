import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const server=fileURLToPath(new URL('../src/local-server.mjs',import.meta.url));

test('local checkout refuses live or mistyped Stripe modes instead of starting legacy checkout',()=>{
 for(const mode of ['live','sandobx']){
  assert.throws(()=>execFileSync(process.execPath,[server],{
   // Deliberately pass no DB credentials or payment secrets.
   env:{PATH:process.env.PATH,ESHOP_STRIPE_MODE:mode},encoding:'utf8',timeout:5000,stdio:'pipe',
  }),err=>err.status===1&&err.stdout===''&&/only off or isolated Stripe Sandbox/.test(err.stderr));
 }
});
