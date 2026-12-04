const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const CURSOR_TIME=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const LIMIT=30;
const bad=(status,message)=>Object.assign(new Error(message),{status});
const validTimestamp=value=>{
 if(!CURSOR_TIME.test(value??'')||+value.slice(0,4)<2000||+value.slice(0,4)>2100)return false;
 const d=new Date(value);return Number.isFinite(d.getTime())&&d.toISOString().slice(0,23)===value.slice(0,23);
};

export function financeFilters(user,query){
 if(typeof user?.id!=='string'||!UUID.test(user.id))throw bad(401,'unauthorized');
 const view=query.get('view')??'buyer',days=query.get('days')??'30';
 const before=query.get('before'),cursor=query.get('cursor');
 const draft=query.get('draft');
 const keys=[...query.keys()];
 if(!['buyer','seller','founder'].includes(view)||!['7','30','90'].includes(days)||
    keys.some(k=>!['view','days','before','cursor','draft'].includes(k))||new Set(keys).size!==keys.length||
    (draft!==null&&(!UUID.test(draft)||query.has('days')||before!==null||cursor!==null))||
    ((before!==null||cursor!==null)&&
     !(validTimestamp(before)&&UUID.test(cursor??''))))throw bad(400,'finance_invalid_filter');
 if(view==='founder'&&user.founder!==true)throw bad(403,'founder_required');
 return {view,days:Number(days),before,cursor,...(draft?{draft}:{})};
}

const financeSql=String.raw`
WITH visible AS MATERIALIZED (
 SELECT t.id,t.updated_at,t.created_at,t.milestone,left(t.snapshot->>'title',180) AS title,
        c.quote,c.cancellation->>'status' AS cancellation,c.return_request->>'status' AS whole_return
 FROM shop.purchase_chat_threads t
 INNER JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
 WHERE t.updated_at>=statement_timestamp()-make_interval(days=>$3::int)
  AND CASE $2::text WHEN 'buyer' THEN t.buyer_id=$1 WHEN 'seller' THEN t.seller_id=$1 WHEN 'founder' THEN t.founder_id=$1 ELSE false END
  AND jsonb_typeof(c.quote)='object'
  AND c.quote->>'currency' IN ('GEL','EUR','USD','GBP')
  AND c.quote->>'total' ~ '^(0|[1-9][0-9]{0,12})(\.[0-9]{1,2})?$'
  AND c.quote->>'subtotal' ~ '^(0|[1-9][0-9]{0,12})(\.[0-9]{1,2})?$'
  AND c.quote->>'shippingFee' ~ '^(0|[1-9][0-9]{0,12})(\.[0-9]{1,2})?$'
), amounts AS MATERIALIZED (
 SELECT *,quote->>'currency' AS currency,
  ((quote->>'total')::numeric*100)::bigint AS total,
  ((quote->>'subtotal')::numeric*100)::bigint AS subtotal,
  ((quote->>'shippingFee')::numeric*100)::bigint AS delivery,
  milestone IN ('paid','preparing','shipped','delivered') AS manual_payment
 FROM visible
), page AS MATERIALIZED (
 SELECT * FROM amounts
 WHERE ($4::timestamptz IS NULL OR (updated_at,id)<($4::timestamptz,$5::uuid))
 ORDER BY updated_at DESC,id DESC LIMIT $6
), display AS (
 SELECT p.*,
   to_char(p.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp,
   (SELECT min(m.created_at) FROM shop.purchase_chat_messages m
    WHERE m.thread_id=p.id AND m.milestone='paid') AS confirmed_at,
   EXISTS (SELECT 1 FROM shop.purchase_chat_proposals p2
    WHERE p2.thread_id=p.id AND p2.buyer_confirmed_at IS NOT NULL AND p2.quote=p.quote
      AND CASE WHEN jsonb_typeof(p2.items)='array' THEN jsonb_array_length(p2.items) BETWEEN 1 AND 10 ELSE false END) AS invoice_draft,
   coalesce((SELECT jsonb_object_agg(status,n) FROM (
     SELECT r.status,count(*)::int AS n FROM shop.purchase_chat_line_returns r WHERE r.thread_id=p.id GROUP BY r.status
   ) counts),'{}'::jsonb) AS partial_returns
 FROM page p
), summary AS (
 SELECT currency,count(*)::int AS records,count(*) FILTER (WHERE manual_payment)::int AS confirmed,
   coalesce(sum(total) FILTER (WHERE manual_payment),0)::text AS gross,
   count(*) FILTER (WHERE milestone='awaiting_payment' AND cancellation IS DISTINCT FROM 'approved')::int AS awaiting
 FROM amounts GROUP BY currency
)
SELECT
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'title',title,'stage',milestone,'currency',currency,
 'totalMinor',total::text,'subtotalMinor',subtotal::text,'deliveryMinor',delivery::text,'paymentConfirmed',manual_payment,
 'confirmedAt',confirmed_at,'createdAt',created_at,'updatedAt',stamp,'invoiceDraftAvailable',invoice_draft,
 'cancellation',cancellation,'wholeReturn',whole_return,'partialReturns',partial_returns) ORDER BY updated_at DESC,id DESC)
 FROM display),'[]'::jsonb) AS rows,
 coalesce((SELECT jsonb_agg(jsonb_build_object('currency',currency,'confirmed',confirmed,'records',records,'grossMinor',gross,'awaiting',awaiting)
 ORDER BY currency) FROM summary),'[]'::jsonb) AS currencies
`;


const draftSql=`
SELECT t.id, c.quote, p.items, p.buyer_confirmed_at AS agreed_at,
 milestone IN ('paid','preparing','shipped','delivered') AS payment_confirmed
FROM shop.purchase_chat_threads t
JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
JOIN shop.purchase_chat_proposals p ON p.thread_id=t.id
WHERE t.id=$3 AND p.buyer_confirmed_at IS NOT NULL
 AND p.quote=c.quote
 AND CASE $2::text WHEN 'buyer' THEN t.buyer_id=$1 WHEN 'seller' THEN t.seller_id=$1 WHEN 'founder' THEN t.founder_id=$1 ELSE false END
`;
const currencyValid=currency=>['GEL','EUR','USD','GBP'].includes(currency);
const minor=value=>{
 const str=typeof value==='number'||typeof value==='string'?String(value):'';
 if(!/^(0|[1-9][0-9]{0,12})(\.[0-9]{1,2})?$/.test(str))return null;
 const [whole,cents='']=str.split('.');
 return BigInt(whole)*100n+BigInt(cents.padEnd(2,'0'));
};
const short=(value,size)=>typeof value==='string'?value.trim().slice(0,size):'';
export function invoiceDraftFromAgreement(row){
 if(!row||!UUID.test(row.id)||!row.agreed_at||!Number.isFinite(Date.parse(row.agreed_at)))return null;
 const {currency,subtotal,shippingFee,total,couponDiscount,storeCreditDiscount}=row.quote||{};
 if(!currencyValid(currency)||!Array.isArray(row.items)||row.items.length<1||row.items.length>10)return null;
 const [sub,ship,sum,discount,credit]=[subtotal,shippingFee,total,couponDiscount??0,storeCreditDiscount??0].map(minor);
 if([sub,ship,sum,discount,credit].includes(null)||discount+credit>sub||sub+ship-discount-credit!==sum)return null;
 let lineSum=0n;
 const items=[];
 for(const raw of row.items){
  const n=raw?.quantity,unit=minor(raw?.price),title=short(raw?.title,180);
  if(!title||!Number.isSafeInteger(n)||n<1||n>1000000||unit===null||raw.currency!==currency)return null;
  const lineTotal=unit*BigInt(n);lineSum+=lineTotal;
  const options=Array.isArray(raw.selected)?raw.selected.slice(0,20).flatMap(x=>{
   const label=short(x?.label,80),value=short(x?.valueId,80);return label&&value?[{label,value}]:[];
  }):[];
  items.push({title,sku:short(raw.sku,100),quantity:n,unitMinor:String(unit),totalMinor:String(lineTotal),options});
 }
 if(lineSum!==sub)return null;
 return {kind:'non_fiscal_invoice_draft',taxInvoice:false,moneyMovedBySite:false,orderId:row.id,
  agreedAt:new Date(row.agreed_at).toISOString(),manuallyConfirmedPayment:row.payment_confirmed===true,
  currency,items,subtotalMinor:String(sub),deliveryMinor:String(ship),totalMinor:String(sum),
  ...(discount>0n?{couponDiscountMinor:String(discount)}:{}),...(credit>0n?{storeCreditDiscountMinor:String(credit)}:{})};
}

export async function businessFinance(pool,user,query){
 const f=financeFilters(user,query);
 const c=await pool.connect();
 try{
  await c.query('BEGIN READ ONLY');
  await c.query("SELECT set_config('eshop.purchase_chat_actor',$1,true),set_config('eshop.profile_actor',$1,true),set_config('eshop.public_founder_v1','on',true),set_config('statement_timeout','4000',true)",[user.id]);
  if(f.draft){
   const {rows:[row]}=await c.query(draftSql,[user.id,f.view,f.draft]);
   const document=invoiceDraftFromAgreement(row);
   if(!document)throw bad(404,'finance_invoice_draft_unavailable');
   await c.query('COMMIT');
   return {view:f.view,document};
  }
  const {rows:[result]}=await c.query(financeSql,[user.id,f.view,f.days,f.before,f.cursor,LIMIT+1]);
  const all=result?.rows??[],rows=all.slice(0,LIMIT),last=rows.at(-1);
  await c.query('COMMIT');
  return {view:f.view,days:f.days,rows,currencies:result?.currencies??[],
   ...(all.length>LIMIT&&last?{next:{before:last.updatedAt,cursor:last.id}}:{}),
   mode:'manual_ledger',canCharge:false,canRefund:false,canPayout:false,taxInvoice:false};
 }catch(error){try{await c.query('ROLLBACK');}catch{}throw error;}finally{c.release();}
}
