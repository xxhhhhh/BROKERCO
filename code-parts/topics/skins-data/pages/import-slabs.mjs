// Fetch images only for slabs actually seen in inventories or on the pilot page.
// Requires sharp. Existing images are reused on subsequent runs.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as wait } from 'node:timers/promises';
const require = createRequire(import.meta.url);
const root = 'code-parts/topics/';
const folder = root + 'players-data/players-inventories/';
const read = f => JSON.parse(fs.readFileSync(f,'utf8'));
const dest = root + 'skins-data/sticker-slabs.json';
const index = fs.existsSync(dest) ? read(dest) : {};
const names = new Set(['Sticker Slab | Partyboy (Lenticular)']);
const classes = new Map();
for (const f of fs.readdirSync(folder).filter(x=>x.endsWith('.json'))) {
  for (const item of read(folder+f).items || []) {
    const n = item.market_hash_name || item.name;
    if (n === 'Sticker Slab' || n?.startsWith('Sticker Slab | ')) {
      names.add(n);
      if (/^\d+$/.test(item.classid) && /^\d+$/.test(item.instanceid)) classes.set(n,item.classid+'/'+item.instanceid);
    }
  }
}
fs.mkdirSync('img/skins/stickers/slabs',{recursive:true});
const missing = [...names].some(name => !index[name] || !fs.existsSync('.'+index[name]));
if (process.argv.includes('--check')) { console.log(missing ? 'yes' : 'no'); process.exit(0); }
const sharp = missing ? require('sharp') : null;
let asked=0, added=0;
for (const name of names) {
  if(index[name] && fs.existsSync('.'+index[name]))continue;
  if(asked++)await wait(1600);
  try{
    const url = classes.has(name) ? 'https://steamcommunity.com/economy/itemclasshover/730/'+classes.get(name)+'?content_only=1&l=english' : 'https://steamcommunity.com/market/listings/730/'+encodeURIComponent(name)+'?l=english';
    const res = await fetch(url,{signal:AbortSignal.timeout(24000)});
    if(res.status===429) { console.warn('Steam rate limit. Resume later.');break; }
    if(!res.ok) throw Error('HTTP '+res.status);
    const html = (await res.text()).replaceAll('\\"','"');
    const entry = html.split('"icon_url":"').slice(1).find(part=>part.match(/"market_hash_name":"([^"]+)"/)?.[1]===name);
    const icon = entry?.match(/^([\w-]{16,512})"/)?.[1];
    if(!icon)throw Error('Missing matching icon');
    const image=await fetch('https://community.steamstatic.com/economy/image/'+icon,{signal:AbortSignal.timeout(20000)});
    if(!image.ok)throw Error('Image HTTP '+image.status);
    const path='/img/skins/stickers/slabs/'+icon.slice(-24)+'.webp';
    const bytes=await sharp(Buffer.from(await image.arrayBuffer()),{limitInputPixels:4096*4096}).webp({quality:93}).toBuffer();
    fs.writeFileSync('.'+path,bytes);
    index[name]=path;
    fs.writeFileSync(dest,JSON.stringify(index,null,2)+'\n');
    added++;
  }catch(e){console.warn(name,e.message)}
}
console.log({asked,added,total:Object.keys(index).length});
// One sticker may appear in both a tournament and a capsule.
// Match the full market name with finish, case and event preserved.
function syncCatalogs() {
  let files = 0, fields = 0;
  const matched = new Set();
  const base = root+'skins-list/';
  for (const file of fs.readdirSync(base).filter(f => f.endsWith('.json'))) {
    const path = base + file;
    const source = fs.readFileSync(path,'utf8');
    if (!source.includes('/skins/stickers/')) continue;
    const rows = JSON.parse(source);
    let output = source;
    for (const [id,row] of Object.entries(rows)) {
      if (!row?.image?.includes('/skins/stickers/') || !row.name) continue;
      const name = 'Sticker Slab | '+row.name.trim().replace(/^Sticker\s*\|\s*/i,'').replace(/\s*\|\s*Sticker$/i,'').replace(/\s*\|\s*/g,' | ');
      const image = index[name];
      if (!image || !fs.existsSync('.'+image)) continue;
      matched.add(name);
      if (row['image-slab'] === image) continue;
      if (row['image-slab'] && fs.existsSync('.'+row['image-slab'])) continue;
      const key = JSON.stringify(id);
      const start = output.indexOf(key + ':');
      if (start < 0) throw Error('Missing row '+file+' '+id);
      const block = output.slice(start);
      const match = block.match(/\n([ \t]*)"image"\s*:\s*("(?:\\.|[^"\\])*"),/);
      if (!match || JSON.parse(match[2]) !== row.image) throw Error('Missing image '+file+' '+id);
      const pos = start+match.index+match[0].length;
      const nl = source.includes('\r\n')?'\r\n':'\n';
      if (Object.hasOwn(row,'image-slab')) {
        output = output.slice(0,start)+block.replace(/"image-slab"\s*:\s*(?:"[^"]*"|null)/,'"image-slab": '+JSON.stringify(image));
      } else {
        output = output.slice(0,pos)+nl+match[1]+'"image-slab": '+JSON.stringify(image)+','+output.slice(pos);
      }
      row['image-slab']=image;
      fields++;
    }
    if (source !== output) {
      const actual = JSON.parse(output);
      for (const [id,row] of Object.entries(rows)) {
        if (row['image-slab'] !== actual[id]['image-slab']) throw Error('Invalid mapping '+file+' '+id);
      }
      fs.writeFileSync(path,output);
      files++;
    }
  }
  console.log({files,fields,matched:matched.size,unmatched:Object.keys(index).filter(n=>!matched.has(n))});
}
syncCatalogs();
