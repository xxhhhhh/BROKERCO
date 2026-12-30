import fs from 'node:fs';
import {readSteamDescription} from './steam-skin-description.mjs';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const manifest=new URL('skin-pages.json',import.meta.url),pages=read(manifest);
const weapon='ak-47', catalog=read('code-parts/topics/skins-list/'+weapon+'.json');
// Run from the repository root before build-skin-pages.mjs ak-47.
// Optional argument: local copy of ByMykel/CSGO-API public/api/en/skins.json.
const missing = Object.entries(catalog).filter(([id]) => !pages.some(p => p.weapon === weapon && p.id === id));
if (!missing.length) process.exit(0);
async function loadFloats() {
  const response = await fetch('https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/skins.json',
    {signal: AbortSignal.timeout(60000)});
  if (!response.ok) throw Error('Skin metadata HTTP ' + response.status);
  return response.json();
}
const floats = process.argv[2] ? read(process.argv[2]) : await loadFloats();
const failed = [];
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let count=0;
for(const [id,item] of missing){
  const skin=floats.find(x=>x.name===item.name);
  if (!skin?.wears?.length || !Number.isFinite(skin.min_float) || !Number.isFinite(skin.max_float))
    throw Error('Missing float data: ' + item.name);
  const slug='ak47-'+item.image.split('/').pop().replace(/\.webp$/,'');
  if (!/^ak47-[a-z0-9-]+$/.test(slug) || pages.some(x=>x.slug===slug)) throw Error('Invalid or duplicate slug: ' + slug);
  const wear=skin.wears.find(w=>w.name==='Field-Tested')||skin.wears[0];
  const listing='https://steamcommunity.com/market/listings/730/'+encodeURIComponent(item.name+' ('+wear.name+')');
  const page={weapon,id,slug,float:[skin.min_float,skin.max_float]};
  for(const lang of ['en','ru']){
    for(let i=0;i<4;i++){
      if(count++)await wait(1600);
      try{
        const {name,source,...data}=await readSteamDescription(page.source||listing,lang,lang==='en'?item.name:null);
        if(!name.startsWith('AK-47 | ')||!source)throw Error('Invalid name '+name);
        page.source=source;
        page[lang]={name,...data,steamSource:source};
        break;
      }catch(e){
        console.warn(slug,lang,e.message);
        if(!/429|50\d|fetch failed|timeout/i.test(e.message))break;
        if(i===3)throw e;
        const delay = Math.max(e.retryMs || 0, /429/.test(e.message) ? 300000 * (i+1) : 30000 * (i+1));
        console.log('Retrying after ' + delay / 1000 + 's');
        await wait(delay);
      }
    }
    if(!page[lang])break;
  }
  if(!page.ru){failed.push(id);continue;}
  pages.push(page);
  const tmp = new URL('skin-pages.json.tmp', import.meta.url);
  fs.writeFileSync(tmp, JSON.stringify(pages,null,2)+'\n');
  fs.renameSync(tmp, manifest);
  console.log(pages.length,slug,page.ru.name);
}
if (failed.length) throw Error('Missing Steam descriptions: ' + failed.join(', '));
