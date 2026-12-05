import {actorTxn} from './purchase-chats.mjs';

const fail=(status,code)=>Object.assign(Error(code),{status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const keys=['orderCount','capturedMinor','refundedMinor','pendingRefundMinor','refundCount','netMinor'];
const decimal=v=>typeof v==='string'&&/^(?:0|[1-9][0-9]{0,29})$/.test(v);

export async function stripeOrderFinance(pool,user,query,{providerMode=null}={}){
 if(!uuid(user?.id))throw fail(401,'stripe_finance_unauthorized');
 const view=query.get('view')??'buyer';
 if(!['buyer','seller','admin'].includes(view)||query.getAll('view').length>1||[...query.keys()].some(k=>k!=='view'))
  throw fail(400,'stripe_finance_invalid');
 if(view==='admin'&&user.founder!==true)throw fail(403,'stripe_finance_forbidden');
 if(providerMode===null)return {provider:'stripe',mode:'off',view,report:null};
 if(!['sandbox','live'].includes(providerMode))throw fail(503,'stripe_finance_unavailable');
 return actorTxn(pool,user.id,async c=>{
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true),set_config('statement_timeout','4000',true)",[user.id]);
  const {rows:[row]}=await c.query('SELECT shop.stripe_order_finance($1,$2) AS report',[providerMode,view]);
  const result=row?.report;
  if(result?.error==='unauthorized')throw fail(401,'stripe_finance_unauthorized');
  if(result?.error==='forbidden')throw fail(403,'stripe_finance_forbidden');
  const expected=view==='buyer'?keys:[...keys,'sellerDueMinor','unknownCommissionCount'];
  if(result?.currency!=='GEL'||expected.some(k=>!decimal(result[k])))throw fail(503,'stripe_finance_unavailable');
  const report={currency:'GEL',...Object.fromEntries(expected.map(k=>[k,result[k]]))};
  return {provider:'stripe',mode:providerMode,view,report};
 });
}
