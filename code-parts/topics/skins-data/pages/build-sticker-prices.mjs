// Split the large sticker feed by catalog. Keep the original pilot archive.
import fs from 'node:fs';
import { appendDay } from '../build-skins-prices.mjs';
const root='code-parts/topics/skins-data/';
const read=f=>JSON.parse(fs.readFileSync(root+f+'.json','utf8'));
const save=(f,data)=>{
 const file=root+f+'.json',text=JSON.stringify(data)+'\n';
 if(fs.existsSync(file)&&fs.readFileSync(file,'utf8')===text)return;
 fs.writeFileSync(file,text);
};
const ordinary=read('prices/stickers'),slabs=read('prices/sticker-slabs'),images=read('sticker-slabs');
const groups=new Map();
for(const p of [...read('pages/skin-pages'),...read('pages/catalog-pages').pages]){
 if(p.kind!=='sticker')continue;
 const key=p.catalog?'group-'+p.weapon:p.slug.slice(8);
 if(!groups.has(key))groups.set(key,[]);
 groups.get(key).push(p);
}
const archives=['stickers','sticker-slabs'].map(k=>fs.existsSync(root+'history/'+k+'.json')?read('history/'+k):{names:[],rows:[]});
const columns=new Map(),days=new Set();
for(const a of archives){
 a.names.forEach((n,i)=>columns.set(n,[a,i+1]));
 a.byDate=new Map(a.rows.map(r=>[r[0],r]));
 for(const r of a.rows)days.add(r[0]);
}
const sorted=[...days].sort();
for(const [key,pages] of groups){
 const data={currency:'USD',generated_at:ordinary.generated_at,slab_at:slabs.generated_at,prices:{},counts:{},stats:{},images:{}};
 const names=new Set();
 const catalog=JSON.parse(fs.readFileSync('code-parts/topics/skins-list/'+pages[0].weapon+'.json','utf8'));
 for(const item of Object.values(catalog)){
  const name='Sticker | '+item.name.replace(/ \| Sticker$/,'').replace(/^Sticker \| /,'');
  if(ordinary.prices[name])data.prices[name]=ordinary.prices[name];
 }
 for(const p of pages){
  for(const [name,source] of [[p.en.name,ordinary],[p.en.slabName,slabs]]){
   names.add(name);
   for(const field of ['prices','stats','counts'])if(source[field]?.[name])data[field][name]=source[field][name];
   if(images[name])data.images[name]=images[name];
  }
 }
 save('prices/'+key,data);
 const file='history/'+key;
 const old=fs.existsSync(root+file+'.json')?read(file):{};
 const selected=Object.fromEntries([...names].filter(n=>data.prices[n]).map(n=>[n,data.prices[n]]));
 const today=ordinary.generated_at.slice(0,10);
 if(key==='partyboy-lenticular'){
   if(slabs.generated_at?.slice(0,10)!==today)delete selected[pages[0].en.slabName];
   save(file,appendDay(old,selected,today));continue;
 }
 const list=[...names].filter(n=>columns.has(n)||selected[n]||old.steam?.[n]);
 const indices=list.map(n=>columns.get(n));
 const rows=[];
 for(const day of sorted){
   const values=indices.map(c=>c?.[0].byDate.get(day)?.[c[1]]??null);
   if(values.some(v=>v!==null))rows.push([day,...values]);
 }
 const h={currency:'USD',names:list,rows};
 if(old.steam)h.steam=appendDay({steam:old.steam},selected,today).steam;
 save(file,h);
}
console.log('Sticker groups:',groups.size);
