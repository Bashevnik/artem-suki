const sharp=require('sharp');sharp.cache(false);
const id=process.argv[2];const O='C:/Users/ALEXBA~1/AppData/Local/Temp/claude/3cbd6531112fd0df/5f41baa2-5e05-4145-86ba-2ac348c6759d/scratchpad/';
(async()=>{
 const {data,info}=await sharp('../assets/raw-cut/'+id+'.png').flatten({background:'#f2ece3'}).raw().toBuffer({resolveWithObject:true});
 const W=info.width,H=info.height,C=info.channels;
 const put=(x,y,r,g,b)=>{if(x<0||y<0||x>=W||y>=H)return;const i=(y*W+x)*C;data[i]=r;data[i+1]=g;data[i+2]=b;};
 for(let x=0;x<W;x+=100){const bold=(x%500===0);for(let y=0;y<H;y++){put(x,y,255,0,255);if(bold)put(x+1,y,255,0,255);}}
 for(let y=0;y<H;y+=100){const bold=(y%500===0);for(let x=0;x<W;x++){put(x,y,0,210,255);if(bold)put(x,y+1,0,210,255);}}
 await sharp(data,{raw:{width:W,height:H,channels:C}}).resize({width:860,fit:'inside'}).jpeg({quality:86}).toFile(O+'grid-'+id+'.jpg');
 console.log(id,W+'x'+H,'сетка 100px, жирные линии каждые 500');
})();
