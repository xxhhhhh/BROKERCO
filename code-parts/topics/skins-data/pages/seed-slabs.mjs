// Optional bulk seed from ByMykel/CSGO-API. Images are Valve's slab renders only.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as wait } from 'node:timers/promises';
const sharp=createRequire(import.meta.url)('sharp');
const root='code-parts/topics/', dest=root+'skins-data/sticker-slabs.json';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const index=read(dest);
const wanted=new Set();
for(const f of fs.readdirSync(root+'skins-list').filter(f=>f.endsWith('.json')))
 for(const row of Object.values(read(root+'skins-list/'+f)))
  if(row.image?.includes('/stickers/'))wanted.add('Sticker Slab | '+row.name.replace(/^Sticker \| /,'').replace(/ \| Sticker$/,''));
const items=process.argv[2]?read(process.argv[2]):await (await fetch('https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/sticker_slabs.json')).json();
const normalize = n=>n.replace(/\s+/g,' ').trim();
const jobs=items.filter(x=>wanted.has(normalize(x.market_hash_name||x.name))&&x.image);
let next=0,added=0,failed=0,stop=false;
function save(){
 const latest=read(dest);
 fs.writeFileSync(dest+'.tmp',JSON.stringify({...latest,...index},null,2)+'\n');
 fs.renameSync(dest+'.tmp',dest);
 console.log({next,added,failed,total:jobs.length});
}
async function run(){
 while(next<jobs.length&&!stop){
 const x=jobs[next++],name=normalize(x.market_hash_name||x.name);
 if(index[name]&&fs.existsSync('.'+index[name]))continue;
 const tracked=x.image.startsWith('https://raw.githubusercontent.com/ByMykel/counter-strike-image-tracker/main/static/panorama/images/econ/stickers/')&&x.image.endsWith('_1355_37_png.png');
 if((!tracked&&!/^https:\/\/[\w.-]+\.steamstatic\.com\//.test(x.image))||!/^\d+$/.test(x.def_index))continue;
 const path='/img/skins/stickers/slabs/slab-'+x.def_index+'.webp';
 try{
 let r=await fetch(x.image,{signal:AbortSignal.timeout(15000)});
 if(r.status===404&&x.image.startsWith('https://community.akamai.'))r=await fetch(x.image.replace('community.akamai.','community.'),{signal:AbortSignal.timeout(15000)});
 if(r.status===429){stop=true;console.warn('Rate limited');break}
 if(!r.ok)throw Error(String(r.status));
 const im=sharp(Buffer.from(await r.arrayBuffer()),{limitInputPixels:4096*4096});
 const {data,info}=await im.trim({threshold:6}).webp({quality:86}).toBuffer({resolveWithObject:true});
 if(info.width/info.height>0.83||info.width/info.height<0.5)throw Error('Not a slab');
 fs.writeFileSync('.'+path,data);index[name]=path;
 if(++added%250===0)save();
 }catch(e){if(++failed<10)console.warn(name,e.message)}
 await wait(120);
 }
}
await Promise.all(Array.from({length:6},run));
for(const name of wanted){
 if(!name.endsWith(' | Cologne 2026')||index[name])continue;
 const canonical=name.replace(' | Sinners',' | SINNERS').replace(' | THUNDER dOWNUNDER',' | THUNDERdOWNUNDER');
 if(index[canonical])index[name]=index[canonical];
}
save();
await import('./import-slabs.mjs');
await import('./build-sticker-prices.mjs');
