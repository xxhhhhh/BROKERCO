// Supplement missing local relations with the game's crate membership.
import fs from 'node:fs';
import {sources} from './sticker-sources.mjs';
const root='code-parts/topics/',list=root+'skins-list/';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const items=read(process.argv[2]);
const key=n=>n.replace(/^Sticker \| /,'').replace(/ \| Sticker$/,'').replace(/\s+/g,' ').replace('THUNDER dOWNUNDER','THUNDERdOWNUNDER').replace(/^Sinners\b/,'SINNERS');
const crates=new Map(items.map(x=>[key(x.market_hash_name||x.name),x.crates]));
const local=new Map(['autograph-capsule','sticker-capsules'].flatMap(f=>Object.values(read(list+f+'.json')).map(x=>[x.name.replace('Holo-Foil','Holo/Foil'),x.image])));
const groups={},links={};
for(const {id} of read(root+'tournament-stickers.json').items){
 for(const [skin,row] of Object.entries(read(list+id+'.json'))){
  if(id==='2026-pgl-singapore'||sources(id,skin,row,false).length>1)continue;
  const choices=crates.get(key(row.name))||[];
  const result=choices.filter(x=>!x.name.match(/2026 Sticker Capsule$/));
  for(const x of result){
   const kind=x.name.includes('Autograph')?'autograph':'sticker';
   const title=x.name.replace(/^Autograph Capsule \| /,'').replace(/ (?:Team Sticker|Autograph) Capsule$/,'');
   const img=local.get(x.name);
   if(!img||x.image?.includes('/major_credits.'))continue;
   groups[x.id]={id:x.id,title,kind,img};
   (links[id+':'+skin]??=[]).push(x.id);
  }
 }
}
fs.writeFileSync(root+'skins-data/pages/sticker-crates.json',JSON.stringify({groups,links})+'\n');
console.log(Object.keys(links).length,Object.keys(groups).length,Object.values(groups).filter(x=>!x.img).map(x=>x.title).slice(0,20));
