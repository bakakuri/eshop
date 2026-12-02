import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
export async function readTaxonomy(){
 const source=await readFile(new URL('../../commerce-taxonomy-seed.js',import.meta.url),'utf8');
 const app=await readFile(new URL('../../app.js',import.meta.url),'utf8');
 const match=app.match(/const defaultCategories\s*=\s*(\[[\s\S]*?\]);/);
 if(!match)throw Error('Missing default category declaration');
 // Execute only trusted checked-in seed source, never user input.
 const context=vm.createContext({window:{}});
 vm.runInContext(source,context,{timeout:1000});
 const defaults=vm.runInContext(match[1],context,{timeout:1000});
 const seed=context.window.ShopEasyTreeSeed;
 const roots=[...defaults.map(([id,title,image])=>({id,title,image})),...seed.roots];
 if(roots.length!==39||new Set(roots.map(r=>r.id)).size!==roots.length)throw Error('Unexpected root taxonomy');
 const known=new Map(roots.map(r=>[r.id,r.id]));
 for(const n of seed.nodes){
  if(known.has(n.id)||known.get(n.parentId)!==n.rootId)throw Error('Invalid taxonomy: '+n.id);
  known.set(n.id,n.rootId);
 }
 return {roots,nodes:seed.nodes,known};
}
