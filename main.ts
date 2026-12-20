'use strict';
// Bulk IBAN validation: byte-table head check, transition-table body.
// Class codes: 0..9 digit, 10..35 letter value, 36 space, 37 LF,
// 38 anything else. Spaces are skipped anywhere; a bad head or body
// byte settles the line at once and the rest is scanned to its LF.
// The head expands to six digits and 10^6 mod 97 = 27, so the line
// is valid exactly when (bodyMod * 27 + head) % 97 === 1 and the
// total length is 15..34 characters.
const fs=require('fs');
const dirIn=process.env.MAKEFUN_INPUT_DIR||'/input';
const dirOut=process.env.MAKEFUN_OUTPUT_DIR||'/output';
const name=fs.readdirSync(dirIn)[0];
let raw=fs.readFileSync(dirIn+'/'+name);
if(raw.length&&raw[raw.length-1]!==10)raw=Buffer.concat([raw,Buffer.from([10])]);// LF sentinel
const len=raw.length;
const bytes=new Uint8Array(raw.buffer,raw.byteOffset,len);
const cls=new Uint8Array(256).fill(38);
for(let d=0;d<10;d++)cls[48+d]=d;
for(let c=0;c<26;c++){cls[65+c]=10+c;cls[97+c]=10+c;}
cls[32]=36;cls[10]=37;
const trans=new Uint16Array(97*36);
for(let m=0;m<97;m++)for(let v=0;v<36;v++)
  trans[m*36+v]=((v<10?m*10+v:m*100+v)%97)*36;
let room=len>2097152?len:2097152;
let sink=Buffer.allocUnsafe(room);
let pos=0,at=0;
while(at<len){
  let c0=88,c1=88,ok=false,head=0,v;
  do v=cls[bytes[at++]];while(v===36);
  if(v>=10&&v<36){
    c0=55+v;head=v;
    do v=cls[bytes[at++]];while(v===36);
    if(v>=10&&v<36){
      c1=55+v;head=head*100+v;
      do v=cls[bytes[at++]];while(v===36);
      if(v<10){
        head=head*10+v;
        do v=cls[bytes[at++]];while(v===36);
        if(v<10){
          head=head*10+v;
          let base=0,cnt=0;
          for(;;){
            v=cls[bytes[at++]];
            if(v<36){
              base=trans[base+v];
              if(++cnt>30){while(bytes[at++]!==10);break;}
            }else if(v===36)continue;
            else if(v===37){ok=cnt>=11&&((base/36)*27+head)%97===1;break;}
            else{while(bytes[at++]!==10);break;}
          }
        }else if(v!==37)while(bytes[at++]!==10);
      }else if(v!==37)while(bytes[at++]!==10);
    }else{c0=88;if(v!==37)while(bytes[at++]!==10);}
  }else if(v!==37)while(bytes[at++]!==10);
  if(pos+11>room){const big=Buffer.allocUnsafe(room*2);sink.copy(big,0,0,pos);sink=big;room*=2;}
  sink[pos]=c0;sink[pos+1]=c1;sink[pos+2]=32;
  if(ok){
    sink[pos+3]=86;sink[pos+4]=65;sink[pos+5]=76;
    sink[pos+6]=73;sink[pos+7]=68;sink[pos+8]=10;pos+=9;
  }else{
    sink[pos+3]=73;sink[pos+4]=78;sink[pos+5]=86;sink[pos+6]=65;
    sink[pos+7]=76;sink[pos+8]=73;sink[pos+9]=68;sink[pos+10]=10;pos+=11;
  }
}
fs.writeFileSync(dirOut+'/'+name.slice(0,-3)+'.out',sink.subarray(0,pos));
