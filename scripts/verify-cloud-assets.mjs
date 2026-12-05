import assert from 'node:assert/strict';
import {access, readFile, stat} from 'node:fs/promises';

const out=new URL('../public/',import.meta.url);
const html=await readFile(new URL('index.html',out),'utf8');
assert.match(html,/ShopEasyPublicStore=true/,'requires isolated production build');
const json=html.match(/ShopEasyManagementAssets=(\{"scripts":\[[^\]]*\],"styles":\[[^\]]*\]\});/)?.[1];
assert.ok(json,'management asset bootstrap missing');
const management=JSON.parse(json);
assert.ok(management.scripts.length>0&&management.styles.length>0,'empty management asset groups');
const tags=[...html.matchAll(/<(?:script\b[^>]*\bsrc|link\b[^>]*\bhref)="([^"]+)"[^>]*>/g)].map(([,value])=>value);
const local=tags.filter(value=>!/^https?:\/\//.test(value));
const featureJSON=html.match(/ShopEasyFeatureAssets=(\{[^;]+\});/)?.[1];
assert.ok(featureJSON,'missing route feature manifest');
const features=Object.values(JSON.parse(featureJSON));
assert.ok(features.length>0&&features.every(group=>(group.scripts.length||group.styles.length)&&(group.routes.length||group.alsoOn?.length||group.requiredOn?.length)),'missing route groups');
assert.equal(new Set(features.flatMap(group=>group.routes)).size,features.flatMap(group=>group.routes).length,'ambiguous route ownership');
for(const group of features)for(const route of [...group.routes,...(group.alsoOn||[]),...(group.requiredOn||[])])assert.match(route,/^[a-z][a-z0-9-]*$/,'invalid lazy asset route');
const sources=[...local,...management.scripts,...management.styles,...features.flatMap(group=>[...group.scripts,...group.styles])];
const assetPaths=sources.map(href=>href.split(/[?#]/,1)[0].replace(/^\//,''));
assert.equal(new Set(assetPaths).size,assetPaths.length,'same asset referenced twice');
for(const name of assetPaths){
 assert.match(name,/^(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+$/,'invalid relative asset');
 assert.ok(!name.split('/').includes('..'),'invalid relative asset');
 assert.ok((await stat(new URL(name,out))).isFile(),'asset missing: '+name);
}
for(const name of ['data.json','backend','node_modules','supabase','.env']){
 await assert.rejects(access(new URL(name,out)),{code:'ENOENT'},'private asset accidentally exposed: '+name);
}
console.log('PASS production asset wiring: '+assetPaths.length+' local entry files; database/config and demo payload excluded.');
