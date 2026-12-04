(() => {
 'use strict';
 const headers=['reference','title','category_id','brand_id','price_gel','stock','description','photos'];
 const limits=[128,320,320,38,64,64,4000,1848];
 const maxRows=25,maxFile=2*1024*1024,maxParts=192,maxInflated=8*1024*1024,maxXml=2*1024*1024;
 const utf8=new TextDecoder('utf-8',{fatal:true}),encoder=new TextEncoder();
 const mainNs='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const pkgNs='http://schemas.openxmlformats.org/package/2006/relationships';
 const relNs='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const contentNs='http://schemas.openxmlformats.org/package/2006/content-types';
 const kind=n=>Object.assign(Error(n),{key:n});
 function expect(ok,key='bad_sheet'){if(!ok)throw kind(key);}
 function cellSize(value,i){expect(value.length<=limits[i]&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value),'field_limit');return value;}
 function toRows(data){
  expect(data.length>0&&data[0].line===1,'missing_header');
  const map=data[0].cells.map(v=>v.trim().toLowerCase());
  expect(map.every(v=>headers.includes(v))&&new Set(map).size===map.length&&['reference','title','category_id','price_gel','stock'].every(v=>map.includes(v)),'missing_header');
  const rows=[];
  for(const {line,cells} of data.slice(1)){
   if(!cells.some(v=>v.trim()))continue;
   expect(cells.slice(map.length).every(v=>!v.trim()),'missing_header');
   const row={line};
   for(const [i,key] of headers.entries())row[key]=cellSize(cells[map.indexOf(key)]??'',i);
   rows.push(row);
  }
  expect(rows.length>0&&rows.length<=maxRows,'row_limit');
  return rows;
 }
 function csv(bytes){
  const source=utf8.decode(bytes);expect(source.length<=250000,'file_limit');
  let field='',row=[],data=[],quoted=false,escaped=false,line=1,start=1;
  const push=()=>{row.push(field);field='';escaped=false;expect(row.length<=headers.length,'missing_header');};
  const end=()=>{push();data.push({line:start,cells:row});row=[];expect(data.length<=500,'row_limit');};
  for(let i=0;i<source.length;i++){
   const char=source[i];
   if(quoted){
    if(char==='"'){if(source[i+1]==='"'){field+='"';i++;}else{quoted=false;escaped=true;}}
    else{field+=char;if(char==='\n')line++;}
   }else if(char==='\r'||char==='\n'){
    if(char==='\r'&&source[i+1]==='\n')i++;
    end();start=++line;
   }else if(char===',')push();
   else if(char==='"'){expect(!escaped&&!field,'bad_sheet');quoted=true;}
   else{expect(!escaped,'bad_sheet');field+=char;}
   expect(field.length<=4000&&line<=500,'field_limit');
  }
  expect(!quoted);
  if(field||row.length||escaped)end();
  // Excel formulas have no role here; even CSV cells are treated as plain data.
  if(data.some(r=>r.cells.some(v=>/^[\t\r\n ]*=/.test(v))))throw kind('formulas');
  return toRows(data);
 }
 const crcTable=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
 function crc32(bytes){let crc=0xffffffff;for(const byte of bytes)crc=(crc>>>8)^crcTable[(crc^byte)&255];return (~crc)>>>0;}
 function zipEntries(bytes){
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=n=>dv.getUint16(n,true),u32=n=>dv.getUint32(n,true);
  expect(bytes.length>=22);
  let e=bytes.length-22;
  const floor=Math.max(0,e-65535);
  for(;e>=floor;e--)if(u32(e)===0x06054b50&&e+22+u16(e+20)===bytes.length)break;
  expect(e>=floor&&u16(e+4)===0&&u16(e+6)===0);
  const count=u16(e+10),size=u32(e+12),offset=u32(e+16);
  expect(count>0&&count<=maxParts&&u16(e+8)===count&&offset+size===e);
  let p=offset,total=0;
  const parts=new Map(),ranges=[];
  for(let i=0;i<count;i++){
   expect(p+46<=e&&u32(p)===0x02014b50);
   const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),packed=u32(p+20),decoded=u32(p+24),nameLength=u16(p+28),extra=u16(p+30),comment=u16(p+32),local=u32(p+42);
   expect((flags&~0x080e)===0&&(method===0||method===8)&&u16(p+34)===0&&p+46+nameLength+extra+comment<=e&&nameLength<=220&&local+30<=offset);
   const name=utf8.decode(bytes.subarray(p+46,p+46+nameLength));
   expect(/^[A-Za-z0-9_\[\] .\/-]+$/.test(name)&&!name.startsWith('/')&&name.split('/').every(x=>x!=='.'&&x!=='..')&&!parts.has(name));
   expect(!/(vba|activex|macrosheets|externallinks|embeddings|oleobject)/i.test(name),'active_content');
   total+=decoded;expect(decoded<=maxXml&&total<=maxInflated,'file_limit');
   expect(u32(local)===0x04034b50&&u16(local+6)===flags&&u16(local+8)===method&&u16(local+26)===nameLength);
   const payload=local+30+nameLength+u16(local+28);
   expect(payload+packed<=offset&&utf8.decode(bytes.subarray(local+30,local+30+nameLength))===name);
   if(!(flags&8))expect(u32(local+14)===crc&&u32(local+18)===packed&&u32(local+22)===decoded);
   parts.set(name,{data:bytes.subarray(payload,payload+packed),method,decoded,crc});
   ranges.push([local,payload+packed]);
   p+=46+nameLength+extra+comment;
  }
  expect(p===e);
  const ordered=ranges.sort((a,b)=>a[0]-b[0]);expect(!ordered.some((r,i)=>i>0&&ordered[i-1][1]>r[0]));
  return parts;
 }
 async function inflate(part){
  expect(part);
  let data=part.data;
  if(part.method===8){
   if(typeof DecompressionStream!=='function')throw kind('xlsx_unavailable');
   let stream;try{stream=new DecompressionStream('deflate-raw');}catch{throw kind('xlsx_unavailable');}
   const reader=new Blob([data]).stream().pipeThrough(stream).getReader(),output=new Uint8Array(part.decoded);
   let pos=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;expect(pos+value.length<=output.length,'file_limit');output.set(value,pos);pos+=value.length;}}catch(e){await reader.cancel().catch(()=>{});throw e;}
   expect(pos===output.length);
   data=output;
  }
  expect(data.length===part.decoded&&crc32(data)===part.crc);
  return data;
 }
 async function xml(parts,name,base,ns){
  const body=utf8.decode(await inflate(parts.get(name)));
  expect(!/<!\s*(?:doctype|entity)\b/i.test(body),'active_content');
  const doc=new DOMParser().parseFromString(body,'application/xml');
  expect(!doc.getElementsByTagNameNS('*','parsererror').length&&doc.documentElement?.localName===base&&doc.documentElement?.namespaceURI===ns);
  return doc.documentElement;
 }
 function inside(node,name,ns){return [...node.getElementsByTagNameNS(ns,name)];}
 function direct(node,name,ns){return [...node.children].filter(x=>x.localName===name&&x.namespaceURI===ns);}
 function resolveRel(value){
  expect(typeof value==='string'&&/^(?:\/xl\/)?[a-zA-Z0-9_.\/-]+$/.test(value)&&value.split('/').filter(Boolean).every(x=>x!=='.'&&x!=='..'));
  return value.startsWith('/xl/')?value.slice(1):'xl/'+value;
 }
 function contentText(x){
  const values=direct(x,'t',mainNs),rich=direct(x,'r',mainNs).flatMap(r=>direct(r,'t',mainNs));
  return [...values,...rich].map(t=>t.textContent).join('');
 }
 async function xlsx(bytes){
  const parts=zipEntries(bytes);
  const content=await xml(parts,'[Content_Types].xml','Types',contentNs);
  const mime=inside(content,'Override',contentNs);
  expect(!mime.some(n=>/macro|activeX|oleObject/i.test(n.getAttribute('ContentType')||'')),'active_content');
  expect(mime.some(n=>n.getAttribute('PartName')==='/xl/workbook.xml'&&n.getAttribute('ContentType')==='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'),'bad_sheet');
  const book=await xml(parts,'xl/workbook.xml','workbook',mainNs),sheets=inside(book,'sheet',mainNs);
  expect(sheets.length===1&&(!sheets[0].hasAttribute('state')||sheets[0].getAttribute('state')==='visible'),'single_sheet');
  let edges;
  for(const name of parts.keys())if(name.endsWith('.rels')){
   const relationships=inside(await xml(parts,name,'Relationships',pkgNs),'Relationship',pkgNs);
   expect(relationships.every(r=>!r.hasAttribute('TargetMode')||r.getAttribute('TargetMode')==='Internal'),'active_content');
   if(name==='xl/_rels/workbook.xml.rels')edges=relationships;
  }
  expect(edges);
  const id=sheets[0].getAttributeNS(relNs,'id'),selected=edges.filter(r=>r.getAttribute('Id')===id&&r.getAttribute('Type')===relNs+'/worksheet');
  expect(selected.length===1);
  const sheetPath=resolveRel(selected[0].getAttribute('Target'));
  expect(/^xl\/worksheets\/[a-zA-Z0-9_.-]+\.xml$/.test(sheetPath));
  const sheet=await xml(parts,sheetPath,'worksheet',mainNs);
  expect(!inside(sheet,'f',mainNs).length,'formulas');
  expect(!inside(sheet,'mergeCell',mainNs).length,'merged');
  const sharedEdge=edges.filter(r=>r.getAttribute('Type')===relNs+'/sharedStrings');
  expect(sharedEdge.length<=1);
  const strings=sharedEdge.length?inside(await xml(parts,resolveRel(sharedEdge[0].getAttribute('Target')),'sst',mainNs),'si',mainNs).map(contentText):[];
  expect(strings.length<=5000,'row_limit');
  const body=direct(sheet,'sheetData',mainNs);expect(body.length===1);
  const rows=direct(body[0],'row',mainNs),data=[];
  expect(rows.length<=500,'row_limit');
  let previous=0;
  for(const node of rows){
   const line=Number(node.getAttribute('r'));expect(Number.isSafeInteger(line)&&line>previous&&line<=500,'row_limit');previous=line;
   const cells=[],seen=new Set();
   for(const cell of direct(node,'c',mainNs)){
    const cellRef=/^([A-Z]{1,3})([1-9]\d{0,2})$/.exec(cell.getAttribute('r')||'');
    expect(cellRef&&Number(cellRef[2])===line);
    const col=[...cellRef[1]].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1;
    expect(!seen.has(col));seen.add(col);
    const type=cell.getAttribute('t')||'n',raw=direct(cell,'v',mainNs)[0]?.textContent??'';
    let value;
    if(type==='inlineStr'){const n=direct(cell,'is',mainNs)[0];value=n?contentText(n):'';}
    else if(type==='s'){expect(/^\d+$/.test(raw)&&Number(raw)<strings.length);value=strings[Number(raw)];}
    else if(['n','str'].includes(type))value=raw;
    else if(!raw)value='';
    else throw kind('unsupported_cells');
    if(col>=headers.length){expect(!value.trim(),'missing_header');continue;}
    cells[col]=value;
   }
   if(cells.some(v=>v.trim())||line===1)data.push({line,cells:Array.from({length:cells.length},(_,i)=>cells[i]??'')});
  }
  return toRows(data);
 }
 async function read(file){
  expect(file?.size>0&&file.size<=maxFile,'file_limit');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(/\.xlsx$/i.test(file.name))return xlsx(bytes);
  if(/\.csv$/i.test(file.name))return csv(bytes);
  throw kind('file_type');
 }
 // A template with a single worksheet and a blank product row (no demo listing).
 function template(){
  const o='<Relationships xmlns="'+pkgNs+'">';
  const parts={
   '[Content_Types].xml':'<Types xmlns="'+contentNs+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
   '_rels/.rels':o+'<Relationship Id="rId1" Type="'+relNs+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
   'xl/workbook.xml':'<workbook xmlns="'+mainNs+'" xmlns:r="'+relNs+'"><sheets><sheet name="Products" sheetId="1" r:id="rId1"/></sheets></workbook>',
   'xl/_rels/workbook.xml.rels':o+'<Relationship Id="rId1" Type="'+relNs+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
   'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+mainNs+'"><cols><col min="1" max="8" width="21" customWidth="1"/></cols><sheetData><row r="1">'+headers.map((h,i)=>'<c r="'+String.fromCharCode(65+i)+'1" t="inlineStr"><is><t>'+h+'</t></is></c>').join('')+'</row></sheetData></worksheet>'
  };
  const local=[],central=[];
  let offset=0,len=0;
  function header(size,entries){const bytes=new Uint8Array(size),dv=new DataView(bytes.buffer);for(const [n,v,s] of entries)s===2?dv.setUint16(n,v,true):dv.setUint32(n,v,true);return bytes;}
  for(const [n,v] of Object.entries(parts)){
   const name=encoder.encode(n),bytes=encoder.encode(v),crc=crc32(bytes);
   local.push(header(30,[[0,0x04034b50],[4,20,2],[12,33,2],[14,crc],[18,bytes.length],[22,bytes.length],[26,name.length,2]]),name,bytes);
   central.push(header(46,[[0,0x02014b50],[4,20,2],[6,20,2],[14,33,2],[16,crc],[20,bytes.length],[24,bytes.length],[28,name.length,2],[42,offset]]),name);
   offset+=30+name.length+bytes.length;
   len+=46+name.length;
  }
  const count=Object.keys(parts).length;
  return new Blob([...local,...central,header(22,[[0,0x06054b50],[8,count,2],[10,count,2],[12,len],[16,offset]])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 }
 const copy={
  file_limit:'ფაილი ზედმეტად დიდია (მაქსიმუმ 2 მბ).',file_type:'აირჩიე Excel (.xlsx) ან მძიმით გამოყოფილი CSV (.csv).',
  row_limit:'ფაილში უნდა იყოს 1–25 პროდუქტი. გამოიყენე შაბლონი და დიდი სია დაყავი ნაწილებად.',
  missing_header:'დატოვე შაბლონის სათაურები პირველ სტრიქონში და მონაცემები ჩაწერე მათ ქვემოთ.',
  single_sheet:'ატვირთე Excel ერთი ხილული ფურცლით.',bad_sheet:'ეს ფაილი ვერ წავიკითხე. გადაიტანე მონაცემები ჩამოტვირთულ შაბლონში.',
  field_limit:'ერთ-ერთი ველი ზედმეტად გრძელია. შეამოკლე ტექსტი და სცადე თავიდან.',
  active_content:'ფაილში აქტიური ან გარე შიგთავსია. ჩასვი მხოლოდ მნიშვნელობები სუფთა შაბლონში.',
  formulas:'ფორმულები არ მიიღება. Excel-ში ჩასვი მხოლოდ მნიშვნელობები (Paste Values).',
  merged:'გაერთიანებული უჯრები არ მიიღება. თითო პროდუქტი ცალკე სტრიქონზე შეიყვანე.',
  unsupported_cells:'გამოიყენე მხოლოდ ტექსტი და რიცხვები.',xlsx_unavailable:'ამ ბრაუზერში შეკუმშული Excel არ იხსნება. შეინახე ფაილი CSV UTF-8 ფორმატში ან გამოიყენე განახლებული ბრაუზერი.',
  seller_import_shop_changed:'მაღაზია შეიცვალა. დახურე ფანჯარა და თავიდან სცადე.',
  seller_catalog_quota:'მაღაზიის 250 პროდუქტის ლიმიტი შევსებულია.',
  unauthorized:'ხელახლა შედი შენს ანგარიშში.',seller_not_approved:'იმპორტი დამტკიცებული მაღაზიისთვისაა.',
  try_again_later:'ახლა ბევრი მოთხოვნა გავიდა. ცოტა ხანში სცადე ხელახლა.',
  request_failed:'მოთხოვნის შედეგი ვერ დადასტურდა. შეგიძლია ხელახლა სცადო: იგივე კოდი დუბლიკატს არ შექმნის.',
  reference_missing:'აკლია იმპორტის კოდი.',reference_invalid:'კოდისთვის გამოიყენე 1–64 ლათინური ასო, ციფრი, ტირე ან ქვედა ტირე.',reference_duplicate:'ეს კოდი ფაილში მეორდება.',
  title_missing:'აკლია დასახელება.',title_invalid:'დასახელება მაქსიმუმ 160 სიმბოლო უნდა იყოს.',
  category_missing:'აკლია კატეგორიის კოდი.',category_invalid:'კატეგორია ვერ მოიძებნა ან გამორთულია.',category_not_terminal:'აირჩიე კატეგორიის ბოლო დონე.',
  brand_invalid:'ბრენდი ვერ მოიძებნა.',brand_category_mismatch:'ბრენდი ამ კატეგორიას არ ეკუთვნის.',
  price_missing:'აკლია ფასი.',price_invalid:'ჩაწერე ფასი ლარში 0-დან 1 000 000-მდე, მძიმის შემდეგ მაქსიმუმ 2 ციფრით.',
  stock_missing:'აკლია მარაგი (თუ არ არის, ჩაწერე 0).',stock_invalid:'მარაგი უნდა იყოს მთელი რიცხვი 0-დან 1 000 000-მდე.',
  description_invalid:'აღწერა მაქსიმუმ 2000 სიმბოლო უნდა იყოს.',
  photo_invalid:'შეიყვანე მაქსიმუმ 5 ფოტო; გამოიყენე ბიბლიოთეკის ფაილის სახელი ან კოდი.',
  photo_unavailable:'ფოტო შენს აქტიურ ბიბლიოთეკაში ვერ მოიძებნა.',photo_ambiguous:'ამ სახელით რამდენიმე ფოტოა. გამოიყენე კონკრეტული ფოტოს კოდი.',
  photo_duplicate:'ერთი ფოტო ორჯერ არის მითითებული.',photo_missing:'აკლია ფოტო. შეგიძლია მონახაზი შექმნა, მაგრამ გამოქვეყნებამდე ფოტო დაამატე.'
 };
 const statusLabel={ready:'მონახაზისთვის მზადაა',invalid:'შესასწორებელია',existing:'კოდი უკვე გამოყენებულია',created:'მონახაზი შეიქმნა'};
 const esc=value=>String(value??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
 let live;
 function close(){if(live?.dialog.open)live.dialog.close();}
 function open(api){
  if(live?.dialog.open||!api.current())return;
  const dialog=document.createElement('dialog');
  dialog.className='se-seller-review se-seller-import';dialog.setAttribute('aria-labelledby','seSellerImportTitle');
  dialog.innerHTML='<header><div><h2 id="seSellerImportTitle">პროდუქტების იმპორტი Excel-იდან</h2><p>დაამატე ერთდროულად 25 მონახაზამდე. საჯარო საიტზე არაფერი გამოქვეყნდება.</p></div><button type="button" class="se-seller-button soft" data-import-close>დახურვა</button></header>'+
   '<div class="se-seller-import-body"><div class="se-seller-actions"><button type="button" class="se-seller-button soft" data-import-template>Excel-ის შაბლონის ჩამოტვირთვა</button></div>'+
   '<details><summary>ველები და კოდები</summary><p><code>reference</code>: თითო პროდუქტისთვის შენი უნიკალური კოდი, მაგ. ABC-123. იგივე კოდით ხელახლა ატვირთვა ძველ პროდუქტს არ შეცვლის.</p>'+
   '<p><code>title</code>: დასახელება. <code>category_id</code>: ბოლო დონის კატეგორიის კოდი. <code>brand_id</code>: ბრენდის კოდი (სურვილისამებრ). <code>price_gel</code>: ფასი ლარში. <code>stock</code>: მარაგი ცალებში. <code>description</code>: აღწერა (სურვილისამებრ).</p>'+
   '<p><code>photos</code>: შენი ბიბლიოთეკის ფაილების ზუსტი სახელები ან კოდები, გამოყავი წერტილ-მძიმით (;). შეგიძლია ცარიელი დატოვო და ფოტოები მოგვიანებით პროდუქტის რედაქტორიდან ატვირთო.</p>'+
   '<div class="se-seller-import-codes"><label>ბოლო დონის კატეგორიები<select data-import-code><option value="">აირჩიე</option></select></label>'+
   '<label>ბრენდები ამ კატეგორიაში<select data-import-brand><option value="">აირჩიე</option></select></label>'+
   '<label>ჩემი ფოტოები<select data-import-photo><option value="">აირჩიე</option></select></label>'+
   '<label>ასაკოპირებელი კოდი<input data-import-copier type="text" readonly></label></div></details>'+
   '<label class="se-seller-import-file">Excel ან CSV ფაილი<input data-import-file type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"></label>'+
   '<p data-import-message role="status" aria-live="polite"></p><div data-import-results></div></div>';
  const file=dialog.querySelector('[data-import-file]'),message=dialog.querySelector('[data-import-message]'),output=dialog.querySelector('[data-import-results]');
  const category=dialog.querySelector('[data-import-code]'),brand=dialog.querySelector('[data-import-brand]'),photo=dialog.querySelector('[data-import-photo]'),copier=dialog.querySelector('[data-import-copier]');
  const catalogs=new Map(api.catalog.categories.map(x=>[x.id,x]));
  function labelOf(leaf){
   const path=[];let n=leaf;
   while(n&&!path.includes(n)&&path.length<30){path.push(n);n=catalogs.get(n.parent_id);}
   return path.reverse().map(x=>x.title).join(' → ');
  }
  for(const item of api.catalog.categories.filter(x=>x.terminal))category.add(new Option(labelOf(item)+' ('+item.id+')',item.id));
  for(const item of api.catalog.media.filter(x=>!x.archived))photo.add(new Option(item.filename,item.path));
  let rows=[],result=[],selectedLines=new Set(),working=false,controller=null,created=false;
  const state={dialog};live=state;
  const active=()=>live===state&&dialog.open&&api.current();
  function note(text,error=false){message.textContent=text;message.className=error?'se-seller-warning':'';}
  function busy(value){working=value;file.disabled=value;dialog.querySelector('[data-import-close]').disabled=value;const button=dialog.querySelector('[data-import-create]');if(button)button.disabled=value||!dialog.querySelector('[data-import-select]:checked');}
  function paint(){
   const byLine=new Map(rows.map(x=>[x.line,x])),ready=result.filter(x=>x.status==='ready').length;
   if(!result.length){output.replaceChildren();return;}
   const counts=status=>result.filter(x=>x.status===status).length;
   output.innerHTML='<p class="se-seller-import-count" role="status">'+[ready?ready+' მზადაა':null,counts('invalid')?counts('invalid')+' შესასწორებელია':null,counts('existing')?counts('existing')+' უკვე არსებობს':null,counts('created')?counts('created')+' შეიქმნა':null].filter(Boolean).join(' · ')+'</p>'+
    '<ul class="se-seller-import-results">'+result.map(r=>{
     const src=byLine.get(r.line),details=[...r.issues,...r.warnings];
     return '<li><div><strong>სტრიქონი '+r.line+' · '+esc(src?.title||'უსათაურო')+'</strong><span class="se-seller-import-chip" data-state="'+esc(r.status)+'">'+esc(statusLabel[r.status])+'</span></div>'+
      (src?'<small>კოდი: '+esc(src.reference||'—')+' · ფასი: '+(src.price_gel?esc(src.price_gel)+' ₾':'—')+' · მარაგი: '+esc(src.stock||'—')+'</small>':'')+
      (details.length?'<ul>'+details.map(code=>'<li>'+esc(copy[code]||copy.request_failed)+'</li>').join('')+'</ul>':'')+
      (r.status==='ready'?'<label><input type="checkbox" data-import-select value="'+r.line+'"'+(selectedLines.has(r.line)?' checked':'')+'> შევქმნა მონახაზი</label>':'')+'</li>';
    }).join('')+'</ul>'+
    (ready?'<button type="button" class="se-seller-button primary" data-import-create>არჩეული მონახაზების შექმნა</button>':'');
  }
  async function send(action,selected){
   const control=new AbortController();controller=control;
   const timeout=setTimeout(()=>control.abort(),15000);
   try{
    const reply=await fetch('/api/v1/seller/catalog?userId='+encodeURIComponent(api.actor),{method:'POST',credentials:'same-origin',cache:'no-store',signal:control.signal,
     headers:{'Content-Type':'application/json'},body:JSON.stringify({entity:'seller-import',action,data:{storeId:api.storeId,rows:selected}})});
    const data=await reply.json();
    if(!reply.ok)throw kind(data.error||'request_failed');
    const lines=new Set(selected.map(r=>r.line));
    expect(Array.isArray(data.rows)&&data.rows.length===selected.length&&new Set(data.rows.map(r=>r?.line)).size===lines.size&&data.rows.every(r=>lines.has(r.line)&&Object.hasOwn(statusLabel,r.status)&&Array.isArray(r.issues)&&Array.isArray(r.warnings)),'request_failed');
    return data.rows;
   }catch(error){throw error.key?error:kind('request_failed');}
   finally{clearTimeout(timeout);if(controller===control)controller=null;}
  }
  file.addEventListener('change',async()=>{
   if(working||!active()||!file.files.length)return;
   busy(true);rows=[];result=[];selectedLines.clear();paint();note('ფაილი მოწმდება…');
   try{
    const next=await read(file.files[0]);if(!active())return;
    rows=next;result=await send('preview',rows);if(!active())return;
    selectedLines=new Set(result.filter(r=>r.status==='ready').map(r=>r.line));
    paint();note('გადაამოწმე შედეგი. შეცდომიანი სტრიქონები არ შეინახება.');
    if(result.some(r=>r.status==='existing'))created=true;
   }catch(error){if(active())note(copy[error.key]||copy.bad_sheet,true);}
   finally{if(active()){file.value='';busy(false);}}
  });
  category.addEventListener('change',()=>{
   brand.replaceChildren(new Option('აირჩიე',''));
   for(const item of api.catalog.categoryBrands.filter(x=>x.categoryId===category.value))brand.add(new Option(item.name+' ('+item.id+')',item.id));
   copier.value=category.value;
  });
  brand.addEventListener('change',()=>{copier.value=brand.value;});
  photo.addEventListener('change',()=>{copier.value=photo.value;});
  copier.addEventListener('focus',()=>copier.select());
  dialog.addEventListener('change',event=>{
   if(event.target.matches('[data-import-select]')){
    const line=Number(event.target.value);
    if(event.target.checked)selectedLines.add(line);else selectedLines.delete(line);
    dialog.querySelector('[data-import-create]').disabled=!dialog.querySelector('[data-import-select]:checked');
   }
  });
  dialog.addEventListener('click',async event=>{
   if(event.target.closest('[data-import-close]')){if(!working)close();return;}
   if(event.target.closest('[data-import-template]')){
    const link=document.createElement('a'),url=URL.createObjectURL(template());link.href=url;link.download='easyshop-products-template.xlsx';
    dialog.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30_000);return;
   }
   if(!event.target.closest('[data-import-create]')||working||!active())return;
   const checked=new Set([...dialog.querySelectorAll('[data-import-select]:checked')].map(x=>Number(x.value))),selected=rows.filter(x=>checked.has(x.line));
   if(!selected.length)return;
   busy(true);note('მონახაზები ინახება…');
   try{
    const saved=await send('create',selected);if(!active())return;
    const updated=new Map(saved.map(x=>[x.line,x]));
    result=result.map(x=>updated.get(x.line)||x);
    created||=saved.some(x=>x.status==='created'||x.status==='existing');
    paint();note('დასრულდა. შექმნილი მონახაზები შეგიძლია გახსნა პროდუქტების სიიდან.');
   }catch(error){if(active())note(copy[error.key]||copy.request_failed,true);}
   finally{if(active())busy(false);}
  });
  dialog.addEventListener('cancel',e=>{if(working)e.preventDefault();});
  dialog.addEventListener('close',()=>{
   controller?.abort();dialog.remove();if(live===state)live=undefined;
   if(created&&api.current())void api.refresh();
  },{once:true});
  document.body.append(dialog);dialog.showModal();file.focus();
 }
 window.ShopEasySellerImport={open,close,read,template};
})();
