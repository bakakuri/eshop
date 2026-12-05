const assert=require('node:assert/strict');
const engine=require('../variant-engine.js');
const p={id:'fixture',price:40,stock:2,image:'main.png',images:['main.png','front.png'],
 optionGroups:[{id:'color',label:'ფერი',values:['წითელი','ლურჯი','მწვანე'],imagesByValue:{'ლურჯი':['blue.png']}},{id:'size',label:'ზომა',values:['M','XL']}],
 variants:[{options:{color:'წითელი',size:'M'},images:['red.png','red-back.png','red.png'],stock:1},{options:{color:'ლურჯი',size:'XL'},stock:0}]};
assert.deepEqual(engine.resolve(p,{color:'წითელი',size:'M'}).images,['red.png','red-back.png']);
assert.deepEqual(engine.resolve(p,{color:'ლურჯი',size:'XL'}).images,['blue.png']);
assert.deepEqual(engine.resolve(p,{color:'მწვანე',size:'M'}).images,['main.png','front.png']);
assert.equal(engine.resolve(p,{color:'წითელი',size:'M'}).colorPhotoMissing,false);
assert.equal(engine.resolve(p,{color:'ლურჯი',size:'XL'}).colorPhotoMissing,false);
assert.equal(engine.resolve(p,{color:'მწვანე',size:'M'}).colorPhotoMissing,true);
assert.equal(engine.resolve({...p,optionGroups:[{id:'color',label:'ფერი',values:['ლურჯი']}]},{color:'ლურჯი'}).colorPhotoMissing,false);
const token=x=>JSON.stringify(x);
assert.deepEqual(engine.sharedOptions(p,token([['size','XL'],['color','ლურჯი']])),[['color','ლურჯი'],['size','XL']]);
for(const raw of ['z'.repeat(4100),'<html>',token([['color','წითელი'],['color','ლურჯი']]),token([['color','წითელი']]),
 token([['__proto__','M'],['color','წითელი']]),token([['color','მწვანე'],['size','M']]),token([['color',8],['size','M']])])assert.equal(engine.sharedOptions(p,raw),null);
console.log('Gallery precedence, exact marketed options, sold-out link inspection, and malformed shared links PASS');
