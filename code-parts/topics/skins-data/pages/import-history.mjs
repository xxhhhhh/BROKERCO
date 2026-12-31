// Manual import. A single shared cap applies to all groups in this run.
import fs from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
const root='code-parts/topics/skins-data/';
const id=process.env.HISTORY_GROUP||'ak-47';
const limit=Number(process.env.HISTORY_LIMIT||10);
const key=process.env.SKINSTRACK_API_KEY;
const targets=fs.readdirSync(root+'history').filter(f=>f.endsWith('.json')&&!['stickers.json','sticker-slabs.json'].includes(f)).map(f=>f.slice(0,-5));
const rank=g=>g==='ak-47'?0:g.startsWith('group-')?2:1;
targets.sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b));
if((id!=='all'&&!targets.includes(id))||!Number.isInteger(limit)||limit<1||limit>1000)throw Error('Invalid group or limit');
if(!key)throw Error('Missing SKINSTRACK_API_KEY');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
let requests=0,saved=0,stopped=false;
for(const group of id==='all'?targets:[id]){
 if(stopped||requests>=limit)break;
 const file=root+'history/'+group+'.json';
 const history=read(file),current=read(root+'prices/'+group+'.json');
 const series=history.steam??={};
 const names=history.names.filter(n=>!Object.hasOwn(series,n)&&Object.hasOwn(current.prices,n))
  .filter(n=>! /Doppler (?:Ruby|Sapphire|Black Pearl|Phase [1-4]|Emerald) \(/.test(n))
  .sort((a,b)=>Number(a.includes('StatTrak™'))-Number(b.includes('StatTrak™')));
 let changed=0;
 for(const name of names){
  if(requests>=limit)break;
  if(requests++)await wait(1200);
  const url=new URL('https://api.skinstrack.com/v2/paid/item/'+encodeURIComponent(name)+'/history');
  url.search=new URLSearchParams({period:'max',provider:'steam',currency:'USD'});
  try{
   const res=await fetch(url,{headers:{'X-API-KEY':key},redirect:'error',signal:AbortSignal.timeout(25000)});
   if(res.status===404){series[name]=[];changed++;continue}
   if(!res.ok)throw Error('SkinsTrack HTTP '+res.status);
   const body=await res.json(),result=body.data||body;
   if(result.market_hash_name!==name||result.provider!=='steam'||result.currency!=='USD'||!Array.isArray(result.points))throw Error('Unexpected history response for '+name);
   const points=new Map();
   for(const {date,price} of result.points)
    if(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(price)&&price>0)points.set(date,price);
   series[name]=[...points].sort(([a],[b])=>a.localeCompare(b));changed++;
   if(points.size)saved++;
  }catch(error){
   if(!changed&&!saved)throw error;
   console.warn('Stopped, run again to resume:',error.message);stopped=true;break;
  }
 }
 if(changed){
  fs.writeFileSync(file,JSON.stringify(history)+'\n');
  console.log({group,changed,remaining:names.length-changed});
 }
}
console.log({requests,saved});
