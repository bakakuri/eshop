export const maxEvidenceBytes=192000;
const invalid=()=>Object.assign(Error('stripe_return_evidence_invalid'),{status:400});

// Accept a single browser-produced JPEG, not arbitrary binaries or EXIF-bearing originals.
// It is displayed only as an image on an authenticated order, never as a public file.
export function readReturnEvidence(value){
 if(typeof value!=='string'||value.length>maxEvidenceBytes*4/3||value.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw invalid();
 const bytes=Buffer.from(value,'base64');
 if(bytes.length<24||bytes.toString('base64')!==value||bytes.readUInt16BE()!==0xffd8||bytes.readUInt16BE(bytes.length-2)!==0xffd9)throw invalid();
 let offset=2,frame=false,scan=false;
 while(offset+1<bytes.length){
  if(bytes[offset++]!==0xff)throw invalid();
  const marker=bytes[offset++];
  if(marker===0xd9&&offset===bytes.length&&frame&&scan)return bytes;
  if(![0xc0,0xc2,0xc4,0xda,0xdb,0xdd,0xe0].includes(marker)||offset+2>bytes.length)throw invalid();
  const size=bytes.readUInt16BE(offset);
  if(size<2||offset+size>=bytes.length)throw invalid();
  if(marker===0xe0&&(scan||size!==16||bytes.toString('ascii',offset+2,offset+7)!=='JFIF\0'||bytes.readUInt16BE(offset+14)!==0))throw invalid();
  if(marker===0xc0||marker===0xc2){
   if(frame||size<8||bytes[offset+2]!==8)throw invalid();
   const h=bytes.readUInt16BE(offset+3),w=bytes.readUInt16BE(offset+5);
   if(w<1||h<1||w>1280||h>1280)throw invalid();
   frame=true;
  }
  offset+=size;
  if(marker===0xda){
   if(!frame)throw invalid();
   scan=true;
   while(offset+1<bytes.length){
    if(bytes[offset]!==0xff){offset++;continue;}
    const next=bytes[offset+1];
    if(next===0||next>=0xd0&&next<=0xd7){offset+=2;continue;}
    if(next===0xff){offset++;continue;}
    break;
   }
  }
 }
 throw invalid();
}
