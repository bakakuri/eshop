import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=resolve(new URL('../public/',import.meta.url).pathname),host='https://terms.shop.test';
const actor='11111111-1111-4111-8111-111111111111',buyer='22222222-2222-4222-8222-222222222222',founder='66666666-6666-4666-8666-666666666666',
 threadId='33333333-3333-4333-8333-333333333333',revision='44444444-4444-4444-8444-444444444444';
let user={id:actor,role:'seller',name:'Fixture seller',email:'seller@example.invalid'};
const product={id:'fixture-terms',title:'Fixture terms item',category:'fashion',image:'brand-bags.png',quantity:1,price:12.15,currency:'GEL'},
 items=[{...product,quantity:2},{...product,id:'fixture-second',title:'Fixture second',quantity:1}];
let stage='requested',proposal,complaint,returns=[];
const capture=[],errors=[],stamp='2026-03-01T10:00:00Z';
const thread=()=>({id:threadId,milestone:stage,nextMilestone:stage==='requested'?'awaiting_payment':null,product,items,orderTools:true,canReply:true,
 proposal,partialReturns:returns,complaint,canOfferTerms:user.id===actor&&stage==='requested',canConfirmTerms:user.id===buyer&&stage==='requested'&&Boolean(proposal),
 canCreatePartialReturn:user.id===buyer&&stage==='delivered',canCreateComplaint:user.id===buyer&&stage==='delivered'&&!complaint,canReviewComplaint:user.id===founder&&Boolean(complaint),participants:[]});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(7500);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
 await page.route(host+'/**',async route=>{
  try{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'terms-test',products:[product],categories:[]}});
   if(path==='/api/v1/categories')return route.fulfill({json:{categories:[]}});
   if(path==='/api/v1/auth/me')return route.fulfill({json:{user}});
   if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{},wishes:[]}});
   if(path==='/api/v1/account/purchase-chats'){
    if(req.method()==='POST'){
     const body=req.postDataJSON();
     if(body.action==='read')return route.fulfill({json:{unread:0}});
     capture.push(body);
     if(body.action==='offer_terms')proposal={revision,items,quote:{currency:'GEL',subtotal:36.45,shippingFee:3,total:39.45},terms:body.terms,sellerConfirmedAt:stamp};
     if(body.action==='confirm_terms'){stage='awaiting_payment';proposal.buyerConfirmedAt=stamp;}
     if(body.action==='return_line')returns=[{id:body.requestId,line:body.line,quantity:body.quantity,reason:body.reason,status:'pending'}];
     if(body.action==='complaint')complaint={id:body.requestId,reason:body.reason,hasPhoto:Boolean(body.photo),createdAt:stamp};
     if(body.action==='review_complaint')complaint={...complaint,resolution:body.resolution,reviewedAt:stamp};
     return route.fulfill({json:{thread:thread(),messages:[]}});
    }
    if(u.searchParams.has('summary'))return route.fulfill({json:{unread:0}});
    if(u.searchParams.has('id'))return route.fulfill({json:{thread:thread(),messages:[]}});
    if(u.searchParams.get('complaints')==='1'&&user.founder)return route.fulfill({json:{threads:[thread()]}});
    return route.fulfill({json:{threads:[]}});
   }
   if(path==='/api/v1/account/purchase-aftercare'){
    const mode=u.searchParams.get('mode');
    if(mode==='reorder')return route.fulfill({json:{lines:[{title:product.title,productId:product.id,quantity:1,priorUnitPrice:12.15,priorCurrency:'GEL',currentUnitPrice:13.95,currentCurrency:'GEL',status:'available',options:[]}]}});
    if(mode==='complaints')return route.fulfill({json:{items:[{threadId,title:'Fixture review queue',status:'reviewing',overdue:true}],hasMore:false}});
    return route.fulfill({json:{stage,progress:stage==='delivered'?[{kind:'warranty_terms',slot:revision,note:'Fixture confirmed warranty'}]:[],
      returns:[],parcels:[],proposal:proposal?.revision,agreed:stage!=='requested',buyer:user.id===buyer,seller:user.id===actor,staff:user.id===founder}});
   }
   if(path==='/api/v1/account/purchase-chats/media')return route.fulfill({contentType:'image/png',body:await readFile(new URL('../assets/img/brand-bags.png',import.meta.url))});
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+'/'))return route.abort();
   const body=await readFile(file),contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({body,contentType});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 const room=host+'/#/purchase-chat?id='+threadId,button=name=>page.getByRole('button',{name,exact:true});
 await page.goto(room);
 await button('პირობების გაგზავნა').click();
 const form=page.locator('#seChatOrderForm');
 for(const [key,val] of Object.entries({shippingFee:'3',city:'თბილისი',country:'ge',conditions:'დილით',etaEarliest:'2027-01-02',etaLatest:'2027-01-03',paymentTerms:'მიწოდებისას'}))await form.locator('[name="'+key+'"]').fill(val);
 await form.locator('[name="method"]').selectOption('courier');
 await form.getByRole('button',{name:'დადასტურება',exact:true}).click();
 await page.getByRole('heading',{name:'შეკვეთის საბოლოო პირობები'}).waitFor();
 assert.equal(capture[0].terms.country,'GE');assert.equal(capture[0].terms.paymentTerms,'მიწოდებისას');
 user={id:buyer,role:'customer',name:'Fixture buyer',email:'buyer@example.invalid'};await page.reload();
 await button('ვეთანხმები ამ პირობებს').click();
 await page.getByText('დაადასტურა:',{exact:false}).first().waitFor();
 assert.equal(capture[1].revision,revision);
 stage='delivered';await page.reload();
 await page.getByRole('heading',{name:'შეკვეთის შემდგომი მომსახურება'}).waitFor();
 await page.getByText('Fixture confirmed warranty',{exact:true}).waitFor();
 await page.locator('[data-ea-preview]').click();
 await page.getByText(/ძველი ერთეულის ფასი: 12.15 GEL.*13.95/).waitFor();
 await button('ზოგი ნივთის დაბრუნება').click();
 await form.locator('[name="line"]').selectOption('1');await form.locator('[name="reason"]').fill('შეფუთვა');
 await form.getByRole('button',{name:'დადასტურება',exact:true}).click();
 await page.getByRole('heading',{name:/ნაწილობრივი დაბრუნება/}).waitFor();
 assert.deepEqual([capture[2].line,capture[2].quantity],[1,1]);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await button('შეკვეთაზე საჩივარი').click();
 await form.locator('[name="reason"]').fill('შემოწმებული პრობლემა');
 await form.locator('input[type=file]').setInputFiles(new URL('../assets/img/brand-bags.png',import.meta.url).pathname);
 await form.getByRole('button',{name:'დადასტურება',exact:true}).click();
 await page.getByAltText('საჩივარზე თანდართული ფოტო').waitFor();
 assert.match(capture[3].photo,/^iVBOR/);
 user={id:founder,founder:true,role:'customer',name:'Fixture founder',email:'founder@example.invalid'};
 await page.goto(host+'/#/purchase-chats?complaints=1');await page.reload();
 await page.getByRole('heading',{name:'საჩივრების მართვა'}).waitFor();
 await page.getByText('შიდა ვადა გასულია',{exact:true}).waitFor();
 await page.getByRole('link',{name:/Fixture terms item/}).click();
 await button('საჩივარზე პასუხი').click();
 await form.locator('[name="resolution"]').fill('განხილულია');
 await form.getByRole('button',{name:'დადასტურება',exact:true}).click();
 await page.getByText('პასუხი:',{exact:false}).waitFor();
 assert.equal(capture[4].resolution,'განხილულია');
 assert.deepEqual(errors,[]);
 console.log('360px seller/buyer terms, partial return selection and private complaint attachment/review PASS');
}finally{await browser.close();}
