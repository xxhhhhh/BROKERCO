// node import-catalog.mjs <ByMykel skins.json> <cs2-lib dist/translations folder>
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const root='code-parts/topics/',base=root+'skins-list/',dst=root+'skins-data/pages/';
const translation=async l=>(await import(pathToFileURL(resolve(process.argv[3],l+'.mjs'))))[l];
const en=await translation('english'),ru=await translation('russian');
const clean=n=>n.replace(/^★ |^Agent \| /,'').replace(/[™®]/g,'').replace(/\s+/g,' ').trim();
const byName=new Map(Object.entries(en).filter(([,v])=>v.name).map(([k,v])=>[clean(v.name),k]));
const all=read(process.argv[2]),skins=new Map();
for(const x of all){
 const n=clean(x.name);skins.set(n,x);
 if(x.phase)skins.set(n+' '+x.phase,x);
}
const seed=read(dst+'skin-pages.json'),pilot=seed.find(p=>p.kind==='sticker');
const used=new Set(seed.map(p=>p.slug)),seen=new Map(seed.map(p=>[p.en.name,p]));
const aliases={},pages=[],skipped=[],unknown=[];
const slug=n=>n.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const text=s=>String(s||'').replace(/<[^>]+>/g,'').replace(/\\n/g,'\n').trim();
const lookup=n=>byName.get(clean(n));
const charms=new Set(read(root+'charms.json').items.map(x=>x.id));
const files=fs.readdirSync(base).filter(f=>f.endsWith('.json')).sort((a,b)=>Number(/capsule/.test(a))-Number(/capsule/.test(b))||a.localeCompare(b));
for(const file of files){
 const weapon=file.slice(0,-5),agent=weapon.startsWith('agents-');
 const charm=charms.has(weapon);
 const gun=fs.existsSync(root+'skins-data/prices/'+file);
 for(const [id,item] of Object.entries(read(base+file))){
 const sticker=item.image?.includes('/skins/stickers/');
 if(!(agent||gun||sticker||charm)||item.class==='notexist'||id==='Rust Coat BS')continue;
 const row=skins.get(clean(item.name));
 const name=sticker?'Sticker | '+item.name.replace(/^Sticker \| /,'').replace(/ \| Sticker$/,'').trim():(row?.name.startsWith('★ ')?'★ ':'')+item.name;
 if(seen.has(name)){(aliases[weapon]??={})[id]=seen.get(name).slug;continue}
 if(!fs.existsSync('.'+item.image)||(!agent&&!sticker&&!charm&&!row)){skipped.push([weapon,id]);continue}
 const key=lookup(row?.name||name),loc=ru[key]||{};
 if(!key)unknown.push(name);
 let path=slug((charm?'charm ':agent?'agent ':sticker?'sticker ':weapon+' ')+(sticker?name.slice(10):agent?name:id));
 if(used.has(path)||path==='sticker')path+='-'+createHash('sha256').update(name).digest('hex').slice(0,8);
 if(used.has(path))throw Error(path);
 const p={weapon,id,slug:path,kind:charm?'charm':sticker?'sticker':agent?'agent':'skin',float:!row||id==='Vanilla'?null:[row.min_float,row.max_float],catalog:true};
 for(const lang of ['en','ru']){
 const r=lang==='ru',entry=r?loc:en[key],dict=r?ru:en;
 let label=r&&loc.name?loc.name.replace(/^Агент \| /,''):name;
 if(charm){
  p[lang]={name:r&&!loc.name?name.replace(/^Charm /,'Брелок '):label,description:r?'Этот брелок можно прикрепить к любому оружию. Чтобы снять его и вернуть в инвентарь, используйте отделитель брелоков.':'Attach this charm to any weapon. Use a Charm Detachment to remove it and return it to your inventory.'};
 }else if(sticker){
 if(!label.startsWith('Наклейка | ')&&r)label='Наклейка | '+name.slice(10);
 p[lang]={name:label,slabName:(r?'Слэб | ':'Sticker Slab | ')+label.split(' | ').slice(1).join(' | ')};
 }else{
 if(r&&row?.phase&&name.endsWith(row.phase)&&!label.endsWith(row.phase)&&!label.includes('Фаза'))label+=' '+row.phase;
 const desc=text(entry?.description||(!r&&row?.description)||'');
 const parts=desc.split(/\n\s*\n/);
 const intro=row?.pattern?text(dict[lookup(row.weapon.name)]?.description):'';
 p[lang]={name:label,description:[intro,parts[0]].filter(Boolean).join(' ')||(r?'Предмет Counter-Strike 2.':'Counter-Strike 2 item.'),flavor:parts.slice(1).join(' ')};
 }
 }
 used.add(path);seen.set(name,p);pages.push(p);
 }
}
console.log({added:pages.length,skipped,unknown:unknown.length,sample:unknown.slice(0,10)});
console.log(pages.filter(p=>p.kind!=='sticker'&&p.ru.description==='Предмет Counter-Strike 2.').map(p=>p.en.name).slice(0,15));
fs.writeFileSync(dst+'catalog-pages.json',JSON.stringify({pages,aliases})+'\n');
