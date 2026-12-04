import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertGithubReleaseCheck as gate} from './verify-production-checks.mjs';
const sha='a'.repeat(40);
const env={VERCEL:'1',VERCEL_ENV:'production',VERCEL_GIT_COMMIT_SHA:sha,VERCEL_GIT_REPO_OWNER:'bakakuri',
  VERCEL_GIT_REPO_SLUG:'eshop',VERCEL_GIT_COMMIT_REF:'cloud/easyshop-release'};
const base={head_sha:sha,event:'push',workflow_id:438795858,head_branch:env.VERCEL_GIT_COMMIT_REF,
  repository:{full_name:'bakakuri/eshop'},run_number:13,run_attempt:1,id:31337,status:'completed',conclusion:'success'};
function fixtures(records,status=200){
  return {logger:{info:()=>{}},pause:async()=>{},attempts:2,fetchImpl:async(url,params)=>{
    assert.equal(url.origin,'https://api.github.com');
    assert.equal(url.searchParams.get('head_sha'),sha);
    assert.equal(url.searchParams.get('event'),'push');
    assert.equal(params.redirect,'error');
    return Response.json({workflow_runs:records},{status});
  }};
}
test('checks exactly the Vercel Git commit and skips isolated local builds and preview builds',async()=>{
  assert.deepEqual(await gate(env,fixtures([base])),{required:true,runId:31337});
  for(const partial of [{VERCEL_ENV:'preview'},{VERCEL:'',VERCEL_ENV:'production'}]){
    assert.deepEqual(await gate({...env,...partial},{fetchImpl:()=>assert.fail()}),{required:false});
  }
});
test('a later failed run, no result, unrelated commit or Github unavailability blocks rollout',async()=>{
  await assert.rejects(gate(env,fixtures([base,{...base,run_number:14,conclusion:'failure'}])),/concluded failure/);
  await assert.rejects(gate(env,fixtures([{...base,head_sha:'b'.repeat(40)}])),/no successful matching/);
  await assert.rejects(gate(env,fixtures([{...base,head_branch:'cloud/other'}])),/no successful matching/);
  await assert.rejects(gate(env,fixtures([],403)),/HTTP 403/);
  await assert.rejects(gate(env,fixtures([{...base,status:'in_progress'}])),/no successful matching/);
});
test('a production build with no Git metadata or unrelated branch is refused before requesting GitHub',async()=>{
  for(const partial of [{VERCEL_GIT_COMMIT_SHA:''},{VERCEL_GIT_REPO_OWNER:'outside'},{VERCEL_GIT_COMMIT_REF:'main'}])
    await assert.rejects(gate({...env,...partial},{fetchImpl:()=>assert.fail()}),/git-backed cloud branch/);
});
