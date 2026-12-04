import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../../purchase-shipping-lifecycle-ui.js',import.meta.url),'utf8');
const uuid='ad101111-2222-4333-8444-555555555555';
function load(){
 const events={},files=[],links=[];
 const window={ShopEasyStudio:{state:{localUserId:uuid},safe:String},addEventListener(){},setInterval(){}};
 const node={append(){},click(){links.push(this.download);},remove(){}};
 const document={body:node,querySelector(){},getElementById(){},addEventListener(n,fn){events[n]=fn;},createElement(){return {...node};}};
 const box={window,document,URL:{createObjectURL(blob){files.push(blob);return 'blob:test';},revokeObjectURL(){}},Blob,URLSearchParams,location:{hash:''},setTimeout(){},Intl,Date};
 vm.runInNewContext(source.replace(/\n\}\)\(\);\s*$/,'\n globalThis.test={manifestRows,csvCell,downloadManifest,set(c){ctx=c;}};\n})();'),box);
 return {...box.test,files,links,setActor(v){window.ShopEasyStudio.state.localUserId=v;}};
}
test('only seller panel exposes bounded complete parcel rows and confirmed address',()=>{
 const x=load(), parcel={id:uuid,label:'Box',tracking:'ABC',carrier:'Test',state:'planned'};
 assert.equal(x.manifestRows({id:uuid,data:{canManageParcels:false,parcels:[parcel]}}).length,0);
 assert.equal(x.manifestRows({id:uuid,data:{canManageParcels:true,parcels:[{...parcel,tracking:''}]}}).length,0);
 const rows=x.manifestRows({id:uuid,data:{canManageParcels:true,parcels:Array(21).fill(parcel),acceptedAddress:'Tbilisi'}});
 assert.equal(rows.length,20);
 assert.equal(rows[0][6],'Tbilisi');
});
test('private courier CSV uses escaped cells, prevents spreadsheet formulas, and does not send anything',async()=>{
 const x=load(),parcel={id:uuid,label:'\t=HYPERLINK("https://example.invalid")',tracking:'+123',carrier:'Shipment, Inc',state:'planned'};
 const c={id:uuid,actor:uuid,data:{canManageParcels:true,parcels:[parcel],acceptedAddress:'12 Test, Tbilisi'}};
 x.set(c);
 assert.equal(x.downloadManifest({...c}),false);
 assert.equal(x.downloadManifest(c),true);
 assert.equal(x.links[0],'easyshop-courier-'+uuid+'.csv');
 const content=await x.files[0].text();
 assert.match(content,/"'=HYPERLINK\(""https:\/\/example\.invalid""\)"/);
 assert.match(content,/"'\+123"/);
 assert.match(content,/"Shipment, Inc".*"12 Test, Tbilisi"/);
 x.setActor('other');assert.equal(x.downloadManifest(c),false);
});
