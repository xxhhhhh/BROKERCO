// Join by exact tournament + sticker ID or by full market name, preserving finish and case.
import fs from 'node:fs';
const root='code-parts/topics/',list=root+'skins-list/';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const clean=s=>s.replace(/^Sticker \| /,'').replace(/ \| Sticker$/,'').replace(/\s+/g,' ').trim();
const byItem=new Map(),byName=new Map(),byTitle=new Map(),byId=new Map();
const add=(m,key,row)=>{if(!m.has(key))m.set(key,new Map());m.get(key).set(row.id,row)};
const tournament=new Map(read(root+'tournament-stickers.json').items.map(x=>[x.id,x]));
for(const kind of ['sticker','autograph']){
 const source=read(root+kind+'-capsules.json');
 for(const item of source.items){
  const row={...item,kind,href:source.customPath+'/'+item.id};
  byId.set(row.id,row);
  byTitle.set(kind+':'+item.title,row);
  const preset=[item.id,item.id.replace(/-sticker-capsule$/,'')].map(id=>list+'presets/'+id+'.json').find(f=>fs.existsSync(f));
  if(preset)for(const link of read(preset))add(byItem,link.weapon+':'+link['skin-id'],row);
  if(fs.existsSync(list+item.id+'.json')){
   for(const sticker of Object.values(read(list+item.id+'.json')))if(sticker.name)add(byName,clean(sticker.name),row);
  }
 }
}
// Older team autograph presets may have an inventory entry but no individual capsule page.
const old=new Map(Object.values(read(list+'autograph-capsule.json')).map(x=>[x.image.split('/').pop().split('.')[0],x]));
for(const file of fs.readdirSync(list+'presets').filter(f=>f.startsWith('autograph-capsule-')&&f.endsWith('.json'))){
 const id=file.slice(0,-5),item=old.get(id);
 if(!item||byId.has(id))continue;
 const row={id,title:item.name.replace(/^Autograph Capsule \| /,''),img:item.image,kind:'autograph',href:null};
 for(const link of read(list+'presets/'+file))add(byItem,link.weapon+':'+link['skin-id'],row);
}
const file=root+'skins-data/pages/sticker-crates.json';
const extra=fs.existsSync(file)?read(file):{links:{}};
export function sources(weapon,id,item,includeExtra=true){
 const event=tournament.get(weapon);
 if(!event)return byId.has(weapon)?[byId.get(weapon)]:[];
 if(weapon==='2026-pgl-singapore')return [{...event,kind:'event',href:'tournament-stickers/'+weapon}];
 const matches=new Map([...byItem.get(weapon+':'+id)||[],...byName.get(clean(item.name))||[]]);
 if(!matches.size)for(const kind of ['autograph','sticker']){
  const row=byTitle.get(kind+':'+item[kind+'-capsule']);
  if(row)matches.set(row.id,row);
 }
 if(includeExtra&&!matches.size)for(const ref of extra.links[weapon+':'+id]||[])matches.set(ref,extra.groups[ref]);
 return [{...event,kind:'event',href:'tournament-stickers/'+weapon},...matches.values()];
}
