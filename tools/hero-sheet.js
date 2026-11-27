// Контактный лист ленты на главной: все кадры HERO на своих подложках.
const sharp=require('sharp');sharp.cache(false);const fs=require('fs'),path=require('path');
const out=process.argv[2]||path.join(require('os').tmpdir(),'hero.jpg');
const d=fs.readFileSync(path.join(__dirname,'..','concept','data.js'),'utf8');
const HERO=/const HERO = \[([^\]]+)\]/.exec(d)[1].split(',').map(s=>s.trim().replace(/'/g,''));
const tint={};[...d.matchAll(/'([a-z0-9-]+)':\s*\{[^}]*tint: '(#[0-9A-Fa-f]{6})'/g)].forEach(m=>tint[m[1]]=m[2]);
(async()=>{const W=600,H=400,cols=5,t=[];
 for(let i=0;i<HERO.length;i++)t.push({input:await sharp(path.join(__dirname,'..','concept','img',HERO[i]+'.webp')).flatten({background:tint[HERO[i]]||'#eee'}).resize(W,H).jpeg({quality:86}).toBuffer(),left:(i%cols)*W,top:((i/cols)|0)*H});
 await sharp({create:{width:cols*W,height:Math.ceil(HERO.length/cols)*H,channels:3,background:'#fff'}}).composite(t).jpeg({quality:85}).toFile(out);
 console.log(out);console.log(HERO.map((h,i)=>(i+1)+'.'+h).join('  '));})();
