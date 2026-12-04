import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';

const owner = 'bakakuri';
const repository = 'eshop';
const workflow = 438795858; // .github/workflows/public-release.yml

export async function assertGithubReleaseCheck(env, {fetchImpl=fetch, pause=wait, attempts=8, logger=console}={}) {
  if (env.VERCEL !== '1' || env.VERCEL_ENV !== 'production') return { required:false };
  const sha=(env.VERCEL_GIT_COMMIT_SHA||'').trim();
  if (!/^[a-f0-9]{40}$/.test(sha)||env.VERCEL_GIT_REPO_OWNER!==owner||env.VERCEL_GIT_REPO_SLUG!==repository||
      !(env.VERCEL_GIT_COMMIT_REF||'').startsWith('cloud/')) {
    throw Error('Public release blocked: a git-backed cloud branch from the EasyShop repository is required.');
  }
  const url=new URL(`https://api.github.com/repos/${owner}/${repository}/actions/workflows/${workflow}/runs`);
  url.search=new URLSearchParams({head_sha:sha,event:'push',per_page:'5'});
  for(let i=0;i<attempts;i++){
    let response;
    try {
      response=await fetchImpl(url,{headers:{
        'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'easyshop-public-release-check',
      },redirect:'error',signal:AbortSignal.timeout(6000)});
    } catch {
      throw Error('Public release blocked: could not reach GitHub to verify the required checks.');
    }
    if(!response.ok) throw Error(`Public release blocked: GitHub check could not be verified (HTTP ${response.status}).`);
    const value=await response.json();
    if(!Array.isArray(value.workflow_runs)) throw Error('Public release blocked: unexpected GitHub check response.');
    const latest=value.workflow_runs.filter(r=>r.head_sha===sha&&r.event==='push'&&r.workflow_id===workflow&&
      r.repository?.full_name===`${owner}/${repository}`&&r.head_branch===env.VERCEL_GIT_COMMIT_REF)
      .sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt)[0];
    if(latest?.status==='completed'){
      if(latest.conclusion!=='success') throw Error(`Public release blocked: required checks concluded ${latest.conclusion || 'without success'}.`);
      logger.info(`Public release approved: GitHub checks passed for ${sha.slice(0,7)} (run ${latest.id}).`);
      return {required:true,runId:latest.id};
    }
    if(i+1<attempts) await pause(5000);
  }
  throw Error('Public release blocked: no successful matching GitHub checks have completed for this commit.');
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{await assertGithubReleaseCheck(process.env);}
  catch(error){console.error(error.message);process.exitCode=1;}
}
