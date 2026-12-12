// Как _bag.js, но мелкие «дырки», выеденные цветовым правилом внутри сумки, возвращаем обратно.
const sharp=require('sharp');sharp.cache(false);const fs=require('fs');
const norm=require('./canvas.js');
const cfg=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
// точка внутри многоугольника (луч вправо)
function inPoly(x,y,P){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){
 const xi=P[i][0],yi=P[i][1],xj=P[j][0],yj=P[j][1];
 if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))c=!c;}return c;}
function comps(mask,W,H){const N=W*H,lab=new Int32Array(N),q=new Int32Array(N),areas=[0];let next=1;
 for(let i=0;i<N;i++){if(lab[i]||!mask[i])continue;let h=0,t=0;q[t++]=i;lab[i]=next;let a=0;
  while(h<t){const p=q[h++];a++;const px=p%W,py=(p/W)|0;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=px+dx,ny=py+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const nn=ny*W+nx;if(!lab[nn]&&mask[nn]){lab[nn]=next;q[t++]=nn;}}}
  areas.push(a);next++;}
 return{lab,areas};}
(async()=>{
 for(const c of cfg){
  const {data,info}=await sharp('../assets/raw-cut/'+c.id+'.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const W=info.width,H=info.height,N=W*H,d=c.d||6;
  const rawA=new Uint8Array(N);for(let p=0;p<N;p++)rawA[p]=data[p*4+3];
  if(c.fill){ // замкнутые прозрачные дыры внутри силуэта, если их цвет похож на кожу, возвращаем
   const hole=new Uint8Array(N);for(let p2=0;p2<N;p2++)hole[p2]=data[p2*4+3]<=60?1:0;
   const lab=new Int32Array(N),q=new Int32Array(N);let next=1;const info2=[null];
   for(let p2=0;p2<N;p2++){if(lab[p2]||!hole[p2])continue;let h=0,t=0;q[t++]=p2;lab[p2]=next;let a=0,sy=0,edge=false;
    while(h<t){const pp=q[h++];a++;const px=pp%W,py=(pp/W)|0;if(px===0||py===0||px===W-1||py===H-1)edge=true;
     const i2=pp*4;sy+=0.299*data[i2]+0.587*data[i2+1]+0.114*data[i2+2];
     for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=px+dx,ny=py+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const nn=ny*W+nx;if(!lab[nn]&&hole[nn]){lab[nn]=next;q[t++]=nn;}}}
    info2.push({a,my:sy/a,edge});next++;}
   const FR=c.fillRect;
   let f=0;for(let p2=0;p2<N;p2++){const L=lab[p2];if(!L)continue;const o=info2[L];if(o.edge)continue;if(o.my>(c.fillY||190))continue;
    if(FR){const px=p2%W,py=(p2/W)|0;let ok=false;for(const R of FR)if(px>=R[0]&&px<R[2]&&py>=R[1]&&py<R[3]){ok=true;break;}if(!ok)continue;}
    data[p2*4+3]=255;f++;}
   console.log("  дыр залито:",f);}
  const was=new Uint8Array(N),killed=new Uint8Array(N);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const p=y*W+x,i=p*4;if(!data[i+3])continue;was[p]=data[i+3]>60?1:0;
   let kill=false;
   if(y<c.band[0]||y>c.band[1])kill=true;
   else{const r=data[i],g=data[i+1],b=data[i+2];const Y=0.299*r+0.587*g+0.114*b;if(!(r>b+d||g>b+d))kill=true;if(c.maxY&&Y>c.maxY)kill=true;}
   if(!kill&&c.cut)for(const R of c.cut)if(x>=R[0]&&x<R[2]&&y>=R[1]&&y<R[3]){kill=true;break;}
   if(!kill&&c.cutPoly)for(const P of c.cutPoly)if(inPoly(x,y,P)){kill=true;break;}
   if(!kill&&c.warm)for(const R of c.warm)if(x>=R[0]&&x<R[2]&&y>=R[1]&&y<R[3]&&!(data[i]-data[i+2]>R[4])){kill=true;break;}
   if(!kill&&c.blue)for(const R of c.blue)if(x>=R[0]&&x<R[2]&&y>=R[1]&&y<R[3]&&(data[i+2]-data[i])>R[4]){kill=true;break;}
   if(!kill&&c.skin)for(const R of c.skin)if(x>=R[0]&&x<R[2]&&y>=R[1]&&y<R[3]&&(data[i]-data[i+2])>R[4]){kill=true;break;}
   if(kill){killed[p]=1;data[i+3]=0;}
  }
  // мелкие выеденные островки внутри полосы возвращаем
  const inBand=new Uint8Array(N);
  for(let y=c.band[0];y<=c.band[1]&&y<H;y++)for(let x=0;x<W;x++){const p=y*W+x;if(killed[p]&&was[p])inBand[p]=1;}
  const K=comps(inBand,W,H);let back=0;
  const lim=c.hole||1800;
  for(let p=0;p<N;p++)if(inBand[p]&&K.areas[K.lab[p]]<lim){data[p*4+3]=255;back++;}
  // крупнейшая связная область
  const keepMask=new Uint8Array(N);for(let p=0;p<N;p++)keepMask[p]=data[p*4+3]>60?1:0;
  const C=comps(keepMask,W,H);const mx=Math.max(...C.areas);
  for(let p=0;p<N;p++){if(data[p*4+3]<25){data[p*4+3]=0;continue;}if(C.lab[p]&&C.areas[C.lab[p]]<mx*(c.keep||0.05))data[p*4+3]=0;}
  if(c.erode){ // сжать маску внутрь: убирает смешанную кромку на границе с тёмной одеждой
   for(const R of c.erode){const n=R[4]||1;
    for(let k=0;k<n;k++){const snap=new Uint8Array(N);for(let p2=0;p2<N;p2++)snap[p2]=data[p2*4+3]>60?1:0;
     for(let y=R[1];y<R[3];y++)for(let x=R[0];x<R[2];x++){if(!snap[y*W+x])continue;let edge=false;
      for(let dy=-1;dy<=1&&!edge;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;if(!snap[ny*W+nx]){edge=true;break;}}
      if(edge)data[(y*W+x)*4+3]=0;}}}}
  if(c.solid){ // полупрозрачные места внутри силуэта делаем плотными: иначе сквозь сумку просвечивает подложка
   const R=3,op=new Uint8Array(N);for(let p2=0;p2<N;p2++)op[p2]=data[p2*4+3]>40?1:0;
   let n=0;
   for(let y=R;y<H-R;y++)for(let x=R;x<W-R;x++){const i=(y*W+x)*4;const a=data[i+3];if(a<=40||a>=250)continue;
    let inner=true;
    for(let dy=-R;dy<=R&&inner;dy++)for(let dx=-R;dx<=R;dx++){if(!op[(y+dy)*W+(x+dx)]){inner=false;break;}}
    if(inner){data[i+3]=255;n++;}}
   console.log("  уплотнено:",n);}
  if(c.haze){const R=2;const kl=[];
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;const a=data[i+3];if(!a||a>235)continue;let near=false;
    for(let dy=-R;dy<=R&&!near;dy++)for(let dx=-R;dx<=R;dx++){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;if(data[(ny*W+nx)*4+3]>242){near=true;break;}}
    if(!near)kl.push(i);}
   kl.forEach(i=>data[i+3]=0);console.log("  дымка снята:",kl.length);}
  if(c.smooth){const sx0=c.smooth[0],sy0=c.smooth[1],sx1=c.smooth[2],sy1=c.smooth[3],R=c.smooth[4]||2,TH=c.smooth[5]||13;const src=new Uint8Array(N);
   for(let p=0;p<N;p++)src[p]=data[p*4+3]>120?1:0;
   for(let y=sy0;y<sy1;y++)for(let x=sx0;x<sx1;x++){let cnt=0;
    for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;cnt+=src[ny*W+nx];}
    data[(y*W+x)*4+3]=cnt>=TH?255:0;}}
  if(c.srcRGB){ // пиксели, которым вернули плотность, берут цвет из исходного кадра: в raw-cut он смешан с фоном
   const o=await sharp('../assets/src-png/'+c.id+'.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
   let n=0;for(let p=0;p<N;p++){if(data[p*4+3]<250||rawA[p]>=250)continue;const i=p*4;data[i]=o.data[i];data[i+1]=o.data[i+1];data[i+2]=o.data[i+2];n++;}
   console.log("  цвет из исходника:",n);}
  const cleaned=await sharp(data,{raw:{width:W,height:H,channels:4}}).png().toBuffer();
  const r=await norm(c.id,cleaned);
  console.log(c.id,'возвращено дырок',back,'частей',C.areas.length-1,r.b,r.kb+'KB');
  const O=(process.env.SP||require('os').tmpdir())+'/';
  await sharp('../assets/cutouts/'+c.id+'.webp').flatten({background:'#f2ece3'}).resize({width:820,fit:'inside'}).jpeg({quality:85}).toFile(O+'bag2-'+c.id+'.jpg');
 }
})();
