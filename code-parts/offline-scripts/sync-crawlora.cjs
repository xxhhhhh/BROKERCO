// One pass per day, after all Steam shards. Only confirmed HLTV profiles/rosters
// can change a team. Ranking snapshots and transfer headlines are discovery hints.
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout: wait} = require('node:timers/promises');
const {syncPhotos} = require('./sync-player-photos.cjs');
const lower = v => String(v ?? '').trim().toLowerCase();
const nick = p => lower(p.real_nickname || p.nickname);
const fold = v => lower(v).normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]/g,'');
const aliases = {natusvincere:'navi', ninjasinpyjamas:'nip', themongolz:'mongolz', fazeclan:'faze'};
function teamKey(name) {
  const key = fold(name).replace(/^team/,'').replace(/(esports|gaming|team)$/,'');
  return aliases[key] || key;
}
const unique = a => a.length === 1 ? a[0] : null;
const eligible = p => !p.isContentCreator && !p.isStreamer && lower(p.liquipedia) !== 'none'
  && p.hltvId !== 'none' && !/^(content creator|retired)$/i.test(p.team);
function sameName(a,b) {
  const parts = v => lower(v).split(/\s+/).map(fold).filter(Boolean);
  const x = parts(a), y = parts(b);
  return x.length >= 2 && y.length >= 2 && x[0] === y[0] && x.at(-1) === y.at(-1);
}
function born(value) {
  const raw = String(value || '').trim();
  if (!/^(\d{1,2} [a-z]+ \d{4}|\d{4}-\d\d-\d\d)$/i.test(raw)) return '';
  const d = new Date(raw.includes(' ') ? raw+' UTC' : raw);
  return d.getUTCFullYear() >= 1950 && d < new Date() ? d.toISOString().slice(0,10).split('-').reverse().join('.') : '';
}
function makeClient(key, {fetcher=fetch, pause=wait, limit=52}={}) {
  if (!key) throw Error('Missing CRAWLORA_API_KEY');
  let spent=0, next=0, stopped=false;
  return async route => {
    const reserve = route.startsWith('hltv/player?') ? 5 : 1;
    if (stopped || spent+reserve > limit) return null;
    if (next>Date.now()) await pause(next-Date.now());
    next=Date.now()+13000;
    spent+=reserve;
    try {
      const r=await fetcher('https://api.crawlora.net/api/v1/'+route,{
        headers:{'x-api-key':key},redirect:'error',signal:AbortSignal.timeout(45000)
      });
      if ([401,402,403,429].includes(r.status)) stopped=true;
      if (!r.ok) throw Error('HTTP '+r.status);
      const cost=Number(r.headers.get('x-credit-cost'));
      if (Number.isFinite(cost) && cost>0) spent+=cost-reserve;
      const body=await r.json();
      if (!body.data || body.code && Number(body.code)!==200) throw Error('Invalid response');
      console.log('[Crawlora]',route.split('?')[0],'budget used:',spent);
      return body.data;
    } catch (e) {
      console.warn('[Crawlora]',route.split('?')[0],e.message);
      return null;
    }
  };
}
async function read(file, fallback) {
  try {return JSON.parse(await fs.readFile(file,'utf8'));}
  catch(e) {if(e.code==='ENOENT' && fallback!==undefined) return fallback; throw e;}
}
async function write(file, data) {
  await fs.writeFile(file+'.tmp',JSON.stringify(data,null,2)+'\n');
  await fs.rename(file+'.tmp',file);
}
async function sync({root,only=[],safeSlug,get=makeClient(process.env.CRAWLORA_API_KEY),photos=syncPhotos}) {
  const base=path.join(root,'code-parts/topics/players-data');
  const source=path.join(base,'players-list/fetch-players.json');
  const list=path.join(base,'players-list/players.json');
  const cache=path.join(base,'crawlora-state.json');
  const doc=await read(source), index=await read(list,{players:[]});
  const state=await read(cache,{players:{},teams:{}});
  const before=JSON.stringify(doc.players);
  const names=new Set(only.map(lower));
  const selected=doc.players.filter(p=>eligible(p) && (!only.length ||
    [lower(p.nickname),nick(p),safeSlug(p.nickname)].some(n=>names.has(n))));
  if (!selected.length) return;
  const ranked=await get('hltv/rankings');
  if (!ranked?.entries?.length) throw Error('HLTV rankings unavailable, keeping previous data');
  const feed=await get('hltv/transfers?page=0');
  const rows=ranked.entries.flatMap(e=>(e.players||[]).map(p=>({...p,team:e.team})));
  const knownTeams=new Map(doc.players.filter(p=>p.team).map(p=>[teamKey(p.team),p.team]));
  state.players=Object.assign(Object.create(null),state.players);
  const record=p=>state.players[safeSlug(p.nickname)] ??= {};
  const code=p=>Number(p.hltvId || record(p).id);
  const validId=id=>Number.isSafeInteger(id) && id>0;
  const nameCount=p=>doc.players.filter(q=>nick(p)===nick(q)).length;
  const pinned=new Map();
  for(const p of doc.players) {
    const id=Number(p.hltvId || state.players[safeSlug(p.nickname)]?.id);
    if(validId(id)) {
      if(pinned.has(id)) throw Error('Duplicate HLTV ID '+id);
      pinned.set(id,p);
    }
  }
  function bind(p,id) {
    if (!validId(id) || pinned.has(id) && pinned.get(id)!==p) return false;
    pinned.set(id,p);record(p).id=id;
    return true;
  }
  const candidates=new Map(), active=new Set(), hot=new Set();
  const rankingTeams=new Map();
  state.teamIds ??= {};
  for(const p of selected) {
    const match=unique(rows.filter(r=>code(p)?r.id===code(p):lower(r.nickname)===nick(p)));
    if(validId(match?.id) && match.team?.name) {
      candidates.set(p,match.id);
      // HLTV often omits team.id from the ranking. Learn it from a player.
      const key=teamKey(match.team.name);
      rankingTeams.set(p,key);
      const teamId=match.team.id || state.teamIds[key];
      if(validId(teamId)) active.add(teamId);
      if(nameCount(p)===1 && !code(p) && teamKey(p.team)===teamKey(match.team.name)) bind(p,match.id);
    }
    const move=feed?.transfers?.find(m=>m.player?.id===code(p) || (!code(p)&&lower(m.player?.nickname)===nick(p)));
    if(move && move.date && move.date!==record(p).transfer && Date.parse(move.date)>Date.now()-14*86400000) {
      if(!code(p)) candidates.set(p,move.player.id);
      hot.add(p);
      record(p).pending=move.date;
    }
    if(record(p).pending && Date.parse(record(p).pending)>Date.now()-14*86400000) hot.add(p);
    else delete record(p).pending;
  }
  function update(p,member,team) {
    if (!member || !validId(member.id)) return false;
    if (code(p)) {
      if(code(p)!==member.id) return false;
    } else {
      if(lower(member.nickname)!==nick(p) || !sameName(p.name,member.real_name)) return false;
      if(nameCount(p)>1 && doc.players.filter(q=>nick(q)===nick(p)&&sameName(q.name,member.real_name)).length!==1) return false;
    }
    if(!bind(p,member.id)) return false;
    if(typeof member.real_name==='string' && member.real_name.trim().includes(' ')) p.name=member.real_name.trim();
    if(typeof team?.name==='string' && team.name.trim() && !/^(unknown|n\/a|-)$/i.test(team.name)) {
      p.team=knownTeams.get(teamKey(team.name)) || team.name.trim();
      if(validId(team.id)) {
        record(p).teamId=team.id;
        state.teamIds[teamKey(team.name)]=team.id;
      }
    }
    return true;
  }
  const teamIds=[...active].filter(validId).sort((a,b)=>(state.teams[a]||0)-(state.teams[b]||0));
  for (const id of teamIds.slice(0,12)) {
    const team=await get('hltv/team?id='+id);
    state.teams[id]=Date.now();
    if(team?.id!==id || !Array.isArray(team.roster)) continue;
    for(const p of selected) {
      const member=team.roster.find(r=>r.id===(code(p)||candidates.get(p)));
      if(member && !hot.has(p)) update(p,member,team);
    }
  }
  const unknown=selected.filter(p=>!code(p)&&!candidates.has(p))
    .sort((a,b)=>(record(a).searched||0)-(record(b).searched||0));
  for(const p of unknown.slice(0,2)) {
    const result=await get('hltv/search?query='+encodeURIComponent(p.real_nickname||p.nickname));
    record(p).searched=Date.now();
    const found=unique((result?.groups||[]).flatMap(g=>g.items||[]).filter(i=>
      /\/player\/\d+\//.test(i.url) && lower(i.name)===nick(p)));
    if(found) {candidates.set(p,found.id);hot.add(p);}
  }
  // Sample one representative per unmapped team before filling regular slots.
  const first=new Set(), seen=new Set();
  for(const [p,key] of rankingTeams) {
    if(!state.teamIds[key] && !seen.has(key) && !record(p).checked && code(p)) {
      first.add(p);seen.add(key);
    }
  }
  const queue=selected.filter(p=>validId(code(p)||candidates.get(p)))
    .sort((a,b)=>Number(hot.has(b))-Number(hot.has(a)) || Number(first.has(b))-Number(first.has(a)) || (record(a).checked||0)-(record(b).checked||0));
  for(const p of queue.slice(0,6)) {
    const id=code(p)||candidates.get(p);
    const profile=await get('hltv/player?id='+id);
    const info=record(p);
    info.checked=Date.now();
    if(profile?.id!==id || !update(p,profile,profile.team)) continue;
    if(info.pending) {
      const move=feed?.transfers?.find(m=>m.player?.id===id && m.date===info.pending);
      if(move?.to?.no_team && !profile.team && !move.to.status) {
        p.team='Free Agent';delete info.teamId;
      }
      info.transfer=info.pending;delete info.pending;
    }
    if(profile.country && typeof profile.country==='string') p.nationality=profile.country;
    p.born=born(profile.date_of_birth)||p.born;
  }
  await photos({root,selected,get,record,safeSlug,nick,teamKey,nameCount});
  let changed=false;
  for(const p of selected) {
    const slug=safeSlug(p.nickname);
    const row=index.players.find(r=>r.slug===slug);
    if(row && row.team!==p.team) { row.team=p.team;changed=true; }
    const file=path.join(base,'players-inventories',slug+'.json');
    const inv=await read(file,null);
    if(!inv || inv.steamid64 && inv.steamid64!==p.steamid64) continue;
    const patch=Object.fromEntries(['team','name','nationality','born','twitch','faceit'].filter(k=>p[k] && inv[k]!==p[k]).map(k=>[k,p[k]]));
    if(Object.keys(patch).length) await write(file,{...inv,...patch});
  }
  if(changed) await write(list,index);
  if(before!==JSON.stringify(doc.players)) await write(source,{...doc,updatedAt:new Date().toISOString()});
  await write(cache,state);
  console.log('[Crawlora] selected:',selected.length,'linked:',selected.filter(p=>code(p)).length);
}
module.exports={sync,makeClient,teamKey,born};
