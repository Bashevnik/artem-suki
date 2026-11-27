// Финальная чистка холстов: снимаем отдельные мелкие пятна (остатки фона),
// которые не связаны с корпусом сумки, и по желанию стираем заданные прямоугольники.
const sharp=require('sharp');sharp.cache(false);const fs=require('fs'),path=require('path');
const A=p=>path.join(__dirname,'..','assets',p);
const rects=fs.existsSync(path.join(__dirname,'polish.json'))?require('./polish.json'):{};
const MIN=0.004;   // доля от площади самой крупной области
(async()=>{
 for(const f of fs.readdirSync(A('cutouts')).sort()){
  const id=f.replace(/\.webp$/,'');
  const {data,info}=await sharp(A('cutouts/'+f)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const W=info.width,H=info.height,N=W*H;let changed=0;
  for(const R of (rects[id]||[])){
   for(let y=R[1];y<R[3];y++)for(let x=R[0];x<R[2];x++){const i=(y*W+x)*4;if(data[i+3]){data[i+3]=0;changed++;}}
  }
  const lab=new Int32Array(N),q=new Int32Array(N),areas=[0];let next=1;
  for(let p=0;p<N;p++){if(lab[p]||data[p*4+3]<=60)continue;let h=0,t=0;q[t++]=p;lab[p]=next;let a=0;
   while(h<t){const pp=q[h++];a++;const px=pp%W,py=(pp/W)|0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=px+dx,ny=py+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const nn=ny*W+nx;if(!lab[nn]&&data[nn*4+3]>60){lab[nn]=next;q[t++]=nn;}}}
   areas.push(a);next++;}
  const mx=Math.max(...areas);let spots=0;
  for(let p=0;p<N;p++){const L=lab[p];if(L&&areas[L]<mx*MIN){data[p*4+3]=0;spots++;}
}
  if(!changed&&!spots){console.log(id.padEnd(22),'чисто');continue;}
  const out=await sharp(data,{raw:{width:W,height:H,channels:4}}).webp({quality:88,alphaQuality:100,effort:5}).toBuffer();
  fs.writeFileSync(A('cutouts/'+f),out);
  console.log(id.padEnd(22),'прямоугольники '+changed,'пятна '+spots,'частей '+(areas.length-1));
 }
})();
