// Run from the repository root with a full Git checkout. Never interpolate missing quotes.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const root = 'code-parts/topics/skins-data/';
const source = root + 'skins-prices.json';
const git = (...args) => execFileSync('git', args, {encoding:'utf8', maxBuffer:64*1024*1024});
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const only=process.argv.slice(2);
const targets = fs.readdirSync(root+'history').filter(f=>f.endsWith('.json') && f!=='partyboy-lenticular.json' && !f.startsWith('group-')).map(f=>f.slice(0,-5)).filter(id=>!only.length||only.includes(id)).map(id => {
  const file = root + 'history/' + id + '.json';
  return {file, ...read(file)};
});
// Standalone prehistory keeps the large current sticker matrix out of the backfill.
const stickerFile = root + 'history/partyboy-lenticular.json';
if(!only.length||only.includes("partyboy-lenticular"))targets.push({file: stickerFile, ...(fs.existsSync(stickerFile) ? read(stickerFile) : {currency:'USD',names:['Sticker | Partyboy (Lenticular)','Sticker Slab | Partyboy (Lenticular)'],rows:[]})});
const dates = new Map();
for (const line of git('log','--format=%ct %H','--',source).trim().split('\n')) {
  const [stamp,hash] = line.split(' ');
  const day = new Date(Number(stamp)*1000).toISOString().slice(0,10);
  if (!dates.has(day)) dates.set(day, hash);
}
const wanted = new Set(targets.flatMap(t=>t.names));
for (const [day,hash] of dates) {
  const open = targets.filter(t=>{
    const row=t.rows.find(r=>r[0]===day);
    return !row || row.length <= t.names.length || row.some((value,i)=>i>0 && value==null);
  });
  if (!open.length) continue;
  const prices = new Map();
  for (const row of JSON.parse(git('show',hash+':'+source).replace(/^\uFEFF/,''))) {
    const name = row.name?.replace(/\s+/g,' ');
    if (!wanted.has(name) || (row.price_status && row.price_status !== 'live')) continue;
    const value = Number(row.min_price);
    if (Number.isFinite(value) && value>0) prices.set(name,value);
  }
  for(const t of open){
    const row=t.rows.find(r=>r[0]===day);
    const values=t.names.map((n,i)=>row?.[i+1]??prices.get(n)??null);
    if(row) { for(let i=0;i<values.length;i++) if(values[i]!=null)row[i+1]=values[i]; }
    else if(values.some(v=>v!==null))t.rows.push([day,...values]);
  }
}
for(const {file,rows,names,currency,...rest} of targets){
  rows.sort((a,b)=>a[0].localeCompare(b[0]));
  console.log(file,rows.length,rows[0]?.[0],rows.at(-1)?.[0],names.length===2?names.map((n,i)=>rows.filter(r=>r[i+1]).length):'');
  if(rows.length)fs.writeFileSync(file,JSON.stringify({currency,names,rows,...rest})+'\n');
}
