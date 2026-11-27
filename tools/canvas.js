// Нормализация готовой clean-cut в холст 2400x1600 (та же геометрия, что add-cuts.js fin).
const sharp=require('sharp');sharp.cache(false);const fs=require('fs'),path=require('path');
const A=p=>path.join(__dirname,'..','assets',p);
const W=2400,H=1600,BOX_W=2040,BOX_H=1340,FLOOR=1500;
async function bbox(buf){const{data,info}=await sharp(buf).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 let x0=info.width,y0=info.height,x1=0,y1=0;
 for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){if(data[(y*info.width+x)*4+3]>40){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
 return{left:x0,top:y0,width:x1-x0+1,height:y1-y0+1};}
module.exports=async function norm(id,cleanedBuf){
 fs.writeFileSync(A('clean-cut/'+id+'.png'),cleanedBuf);
 const b=await bbox(cleanedBuf);
 const s=Math.min(BOX_W/b.width,BOX_H/b.height),w=Math.round(b.width*s),h=Math.round(b.height*s);
 const bag=await sharp(cleanedBuf).extract(b).resize(w,h,{kernel:'lanczos3'}).png().toBuffer();
 const out=await sharp({create:{width:W,height:H,channels:4,background:{r:0,g:0,b:0,alpha:0}}})
  .composite([{input:bag,left:Math.round((W-w)/2),top:FLOOR-h}])
  .webp({quality:88,alphaQuality:100,effort:5}).toBuffer();
 fs.writeFileSync(A('cutouts/'+id+'.webp'),out);
 return{b,kb:Math.round(out.length/1024)};
};
