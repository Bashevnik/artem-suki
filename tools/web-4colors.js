// Веб-версии для четырёх новых цветов (фото Артёма без рук) + пересборка bbox.js.
const sharp=require('sharp');sharp.cache(false);const fs=require('fs'),path=require('path');
const A=p=>path.join(__dirname,'..','assets',p), C=p=>path.join(__dirname,'..','concept',p);
const CUTS=['buffett-chocolate','cambridge-chocolate','ds-green','stylemen-chocolate'];
(async()=>{
 for(const id of CUTS){const src=A('cutouts/'+id+'.webp');
  await sharp(src).resize(1600,1067).webp({quality:84,alphaQuality:90,effort:6}).toFile(C('img/'+id+'.webp'));
  await sharp(src).resize(800,534).webp({quality:80,alphaQuality:88,effort:6}).toFile(C('img/m/'+id+'.webp'));
  console.log('cut',id,Math.round(fs.statSync(C('img/'+id+'.webp')).size/1024)+'KB');}
 const box={};
 for(const f of fs.readdirSync(A('cutouts')).sort()){
  const id=f.replace(/\.webp$/,'');
  const{data,info}=await sharp(A('cutouts/'+f)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let x0=info.width,y0=info.height,x1=0,y1=0;
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++)if(data[(y*info.width+x)*4+3]>40){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  box[id]=[+(x0/info.width).toFixed(4),+(y0/info.height).toFixed(4),+((x1+1)/info.width).toFixed(4),+((y1+1)/info.height).toFixed(4)];}
 fs.writeFileSync(C('bbox.js'),'// Доли кадра, занятые сумкой: left, top, right, bottom. Генерируется tools/.\nconst BBOX = '+JSON.stringify(box,null,0).replace(/],"/g,'],\n  "').replace(/^{/,'{\n  ').replace(/}$/,'\n}')+';\n');
 console.log('bbox.js:',Object.keys(box).length,'кадров');
})();
