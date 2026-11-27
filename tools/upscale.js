// Пересборка холста для сумок, которые сильно растягиваются.
// Разовый лanczos на 3-5 крат даёт кашу. Поднимаем ступенями примерно по 1.6x,
// между ступенями лёгкая нерезкая маска — так край держится заметно лучше.
const sharp=require('sharp');sharp.cache(false);const fs=require('fs'),path=require('path');
const A=p=>path.join(__dirname,'..','assets',p);
const W=2400,H=1600,BOX_W=2040,BOX_H=1340,FLOOR=1500;
const IDS=process.argv.slice(2);
async function bbox(buf){const{data,info}=await sharp(buf).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 let x0=info.width,y0=info.height,x1=0,y1=0;
 for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++)if(data[(y*info.width+x)*4+3]>40){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
 return{left:x0,top:y0,width:x1-x0+1,height:y1-y0+1};}
(async()=>{
 for(const id of IDS){
  const src=A('clean-cut/'+id+'.png');
  if(!fs.existsSync(src)){console.log(id,'— нет clean-cut, пропуск');continue;}
  const cleaned=fs.readFileSync(src);
  const b=await bbox(cleaned);
  const s=Math.min(BOX_W/b.width,BOX_H/b.height);
  const w=Math.round(b.width*s),h=Math.round(b.height*s);
  let img=await sharp(cleaned).extract(b).png().toBuffer();
  let cw=b.width,ch=b.height,steps=0;
  while(cw*1.65<w){
   cw=Math.round(cw*1.6);ch=Math.round(ch*1.6);steps++;
   img=await sharp(img).resize(cw,ch,{kernel:'lanczos3'}).sharpen({sigma:0.7,m1:0.2,m2:0.55}).png().toBuffer();
  }
  img=await sharp(img).resize(w,h,{kernel:'lanczos3'}).png().toBuffer();
  const out=await sharp({create:{width:W,height:H,channels:4,background:{r:0,g:0,b:0,alpha:0}}})
   .composite([{input:img,left:Math.round((W-w)/2),top:FLOOR-h}])
   .webp({quality:88,alphaQuality:100,effort:5}).toBuffer();
  fs.writeFileSync(A('cutouts/'+id+'.webp'),out);
  console.log(id.padEnd(18),'сумка '+b.width+'x'+b.height,'-> '+w+'x'+h,'растяжение '+s.toFixed(2)+'x','ступеней '+steps,Math.round(out.length/1024)+'KB');
 }
})();
