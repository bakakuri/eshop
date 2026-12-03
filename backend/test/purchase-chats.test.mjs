import assert from 'node:assert/strict';
import test from 'node:test';
import {buildInquirySnapshot,normalizeInquiryOptions,purchaseChats} from '../cloud/purchase-chats.mjs';

const fixture={available_stock:9,payload:{id:'coat',title:'Coat',description:'Outerwear',currency:'GBP',price:25,
 image:'coat.png',images:['coat.png'],weightGrams:670,specifications:{fabric:'cotton'},
 optionGroups:[{id:'size',label:'ზომა',values:['M','L']},{id:'color',label:'ფერი',values:['იასამნისფერი','ყვითელი']}]}};
const variants=[
 {id:'14',enabled:true,options:{size:'M',color:'იასამნისფერი'},price:'31.00',old_price:'33',stock:4,image_paths:['coat-m-purple.png']},
 {id:'15',enabled:true,options:{size:'L',color:'ყვითელი'},price:'38.00',old_price:'39',stock:0,image_paths:['coat-l.png']},
 {id:'16',enabled:false,options:{size:'M',color:'ყვითელი'},price:'30.00',old_price:'32',stock:3,image_paths:['old.png']}
];
test('normalizes options and preserves authoritative variant, quantity, dimensions and gallery',()=>{
 const requested=normalizeInquiryOptions([{groupId:'color',valueId:'იასამნისფერი'},['size','M']]);
 const p=buildInquirySnapshot('coat',fixture,variants,requested,12);
 assert.equal(p.price,31);
 assert.equal(p.variantId,'14');
 assert.equal(p.itemId,'coat~variant~'+encodeURIComponent(JSON.stringify([['size','M'],['color','იასამნისფერი']])));
 assert.deepEqual(p.images,['coat-m-purple.png','coat.png']);
 assert.equal(p.quantity,12);
 assert.equal(p.availableStock,4);
 assert.equal(p.weightGrams,670);
 assert.deepEqual(p.details,{size:'M',color:'იასამნისფერი',weight:null,weightGrams:670,specs:{fabric:'cotton'}});
 assert.deepEqual(p.variants.map(x=>x.id),['14']);
 assert.deepEqual(p.selected.map(x=>x.valueId),['M','იასამნისფერი']);
});
test('rejects invalid option and disabled combination; base product has stable item identity',()=>{
 assert.throws(()=>normalizeInquiryOptions([['size','L'],['size','M']]),{status:400});
 assert.throws(()=>normalizeInquiryOptions([{groupId:'color',valueId:'red',price:0}]),{status:400});
 assert.throws(()=>buildInquirySnapshot('coat',fixture,variants,[['size','M'],['color','ყვითელი']],1),{status:400});
 const base=buildInquirySnapshot('shoelace',{available_stock:6,payload:{title:'Laces',price:3,currency:'GBP',image:'javascript:bad.png',weightGrams:-1}},[],[],1);
 assert.equal(base.itemId,'shoelace');
 assert.equal(base.variantId,null);
 assert.equal(base.image,null);
 assert.equal(base.weightGrams,null);
});
test('rejects unrecognized identity or forged snapshot before database calls',async()=>{
 const pool={query:()=>assert.fail('unexpected SQL')};
 const actor='00000000-0000-4000-8000-000000000001',query={id:null,before:null};
 await assert.rejects(purchaseChats(pool,'not-a-session',query),{status:401});
 await assert.rejects(purchaseChats(pool,actor,query,{action:'open',productId:'coat',quantity:1,sellerId:actor}),{status:400});
 await assert.rejects(purchaseChats(pool,actor,query,{action:'open',productId:'coat',quantity:1,price:0}),{status:400});
 await assert.rejects(purchaseChats(pool,actor,query,{action:'message',id:actor,text:'\x00'}),{status:400});
 await assert.rejects(purchaseChats(pool,actor,{id:null,before:'5'}),{status:400});
});
