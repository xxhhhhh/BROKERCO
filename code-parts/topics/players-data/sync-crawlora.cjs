// One pass per day, after all Steam shards. Only confirmed HLTV profiles/rosters
// can change a team. Ranking snapshots and transfer headlines are discovery hints.
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout: wait} = require('node:timers/promises');
const {syncPhotos} = require('./sync-player-photos.cjs');
const {planTeams,addPlayers,attachSteamIds,hltvName} = require('./discover-players.cjs');
const {syncTeamLogos} = require('./team-logos.cjs');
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
// Search labels commonly contain First 'Nick' Last. An ID is only a
// candidate until the player's full profile or team roster confirms it.
function searchPlayer(groups, nickname) {
  const matches=new Set();
  for(const group of groups) for(const item of group.items || []) {
    if(!Number.isSafeInteger(item.id) || item.id<=0) continue;
    const urlId=item.url?.match(/\/player\/(\d+)(?:\/|$)/)?.[1];
    if(item.type && lower(item.type)!=='player' || urlId && Number(urlId)!==item.id) continue;
    if(!urlId && lower(item.type)!=='player') continue;
    const quoted=String(item.name || '').match(/['‘’"]([^'‘’"]+)['‘’"]/)?.[1];
    if([item.nickname, quoted, item.slug, item.name].some(v=>lower(v)===nickname)) matches.add(item.id);
  }
  return unique([...matches]);
}
function born(value) {
  const raw = String(value || '').trim();
  if (!/^(\d{1,2} [a-z]+ \d{4}|\d{4}-\d\d-\d\d)$/i.test(raw)) return '';
  const d = new Date(raw.includes(' ') ? raw+' UTC' : raw);
  return d.getUTCFullYear() >= 1950 && d < new Date() ? d.toISOString().slice(0,10).split('-').reverse().join('.') : '';
}
// Keep external messages on one line and never print headers or raw request URLs.
function logText(value, key) {
  return String(value ?? '').replaceAll(key,'[redacted]')
    .replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g,' ')
    .replace(/((?:x-api-key|api_key|authorization)\s*[:=]\s*(?:bearer\s+)?)[^\s,;]+/gi,'$1[redacted]')
    .replace(/::/g,': :').replace(/##\[/g,'# #[').trim().slice(0,320);
}
function requestLabel(route, player, key) {
  const [endpoint,query]=route.split('?');
  const params=new URLSearchParams(query);
  const fields=[endpoint];
  if(player) {
    fields.push('nickname='+player.nickname,'slug='+(params.get('slug') || player.slug));
    if(params.has('slug') && params.get('slug')!==player.slug) fields.push('localSlug='+player.slug);
  }
  for(const name of ['id','query','page']) if(params.has(name)) fields.push(name+'='+params.get(name));
  return logText(fields.join(' '),key);
}
function apiError(body) {
  const detail=[body?.msg,body?.message,body?.error?.message,body?.error?.msg,body?.error,
    body?.detail,body?.detail?.[0]?.msg,body?.errors?.[0]?.message,body].find(v=>typeof v==='string' && v.trim());
  const code=body?.error_code || (body?.code && 'code='+body.code);
  return [code,detail?.trim()].filter(Boolean).join(' ') || 'Invalid response';
}
function makeClient(key, {fetcher=fetch, pause=wait, limit=52}={}) {
  if (!key) throw Error('Missing CRAWLORA_API_KEY');
  let spent=0, next=0, stopped=false;
  const request = async (route,player) => {
    const reserve = route.startsWith('hltv/player?') ? 5 : 1;
    if (stopped || spent+reserve > limit) return null;
    if (next>Date.now()) await pause(next-Date.now());
    next=Date.now()+13000;
    spent+=reserve;
    const label=requestLabel(route,player,key);
    let status='';
    try {
      const r=await fetcher('https://api.crawlora.net/api/v1/'+route,{
        headers:{'x-api-key':key},redirect:'error',signal:AbortSignal.timeout(45000)
      });
      if ([401,402,403,429].includes(r.status)) stopped=true;
      status='HTTP '+r.status;
      if (!r.ok) {
        const text=await r.text();
        let body;
        try { body=JSON.parse(text); }
        catch { body=/^\s*(?:<|\{|\[)/.test(text) ? null : text; }
        throw Error(apiError(body));
      }
      const cost=Number(r.headers.get('x-credit-cost'));
      if (Number.isFinite(cost) && cost>0) spent+=cost-reserve;
      const body=await r.json().catch(()=>null);
      if (!body?.data || body.code && Number(body.code)!==200) throw Error(apiError(body));
      console.log('[Crawlora]',label,'budget used:',spent);
      return body.data;
    } catch (e) {
      console.warn('[Crawlora]',label,status,logText(e.message,key));
      return null;
    }
  };
  request.remaining = () => stopped ? 0 : limit-spent;
  return request;
}
async function read(file, fallback) {
  try {return JSON.parse(await fs.readFile(file,'utf8'));}
  catch(e) {if(e.code==='ENOENT' && fallback!==undefined) return fallback; throw e;}
}
async function write(file, data) {
  await fs.writeFile(file+'.tmp',JSON.stringify(data,null,2)+'\n');
  await fs.rename(file+'.tmp',file);
}
async function sync({root,only=[],safeSlug,summaryFile,get=makeClient(process.env.CRAWLORA_API_KEY),photos=syncPhotos,logoFetcher=fetch,
  topTeams=40,loadRegistry=()=>require("./steam-registry.cjs").loadRegistry()}) {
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
  const discover=!only.length && topTeams>0;
  if (!selected.length && !discover) return;
  const ranked=await get('hltv/rankings');
  if (!ranked?.entries?.length) throw Error('HLTV rankings unavailable, keeping previous data');
  const feed=await get('hltv/transfers?page=0');
  const logoTeams=ranked.entries.map(e=>e.team);
  const rows=ranked.entries.flatMap(e=>(e.players||[]).map(p=>({...p,team:e.team})));
  const knownTeams=new Map(doc.players.filter(p=>p.team).map(p=>[teamKey(p.team),p.team]));
  state.players=Object.assign(Object.create(null),state.players);
  const record=p=>state.players[safeSlug(p.nickname)] ??= {};
  const code=p=>Number(p.hltvId || record(p).id);
  const context=p=>({nickname:p.nickname,slug:safeSlug(p.nickname)});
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
    delete record(p).candidateId;
    return true;
  }
  const candidates=new Map(), active=new Set(), hot=new Set();
  const stats={rosters:0, searches:0, candidates:0, profiles:0, errors:feed ? 0 : 1, rejected:0, moves:0};
  const rankingTeams=new Map();
  const rosters=[];
  Object.assign(stats,{discoveryProfiles:0,newPlayers:0,newTeams:0,steamIdsAdded:0,
    awaitingSteamId:0,discoverySkipped:0,registryErrors:0});
  state.teamIds ??= {};
  for(const p of selected) {
    const info=record(p);
    if(!code(p) && validId(info.candidateId)) candidates.set(p,info.candidateId);
    else delete info.candidateId;
    const match=unique(rows.filter(r=>code(p)?r.id===code(p):lower(r.nickname)===nick(p)));
    if(validId(match?.id) && match.team?.name) {
      candidates.set(p,match.id);
      // HLTV often omits team.id from the ranking. Learn it from a player.
      const key=teamKey(match.team.name);
      rankingTeams.set(p,key);
      const teamId=match.team.id || state.teamIds[key];
      if(validId(teamId)) active.add(teamId);
      if(nameCount(p)===1 && !code(p) && teamKey(p.team)===key) bind(p,match.id);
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
  // Reuse a single download for roster identity checks and new Steam accounts.
  let registryPromise;
  function registry() {
    return registryPromise ??= Promise.resolve().then(loadRegistry).catch(err=>{
      console.warn("[Crawlora] Steam registry unavailable, retrying on next sync:",String(err.message).split("\n")[0].slice(0,120));
      stats.registryErrors++;
      return ()=>null;
    });
  }
  // A local name may be out of date or transliterated differently. It is
  // supporting evidence, never a veto on an independently verified HLTV ID.
  async function identify(p,member,team) {
    if(code(p)) return code(p)===member.id;
    if(lower(member.nickname)!==nick(p)) return false;
    const birthday=born(member.date_of_birth);
    const peers=doc.players.filter(q=>nick(q)===nick(p));
    if(birthday && p.born) {
      if(birthday!==p.born) return false;
      if(peers.filter(q=>q.born===birthday).length===1) return true;
    }
    if(sameName(p.name,member.real_name) &&
       peers.filter(q=>sameName(q.name,member.real_name)).length===1) return true;
    if(peers.length!==1) return false;
    if(teamKey(team?.name) && teamKey(team.name)===teamKey(p.team) &&
       !/^(?:free agent|unknown|retired|content creator)$/i.test(p.team)) return true;
    if(!/^765\d{14}$/.test(p.steamid64) || !member.real_name) return false;
    const lookup=await registry();
    const evidence=lookup({...p,name:member.real_name});
    if(evidence?.steamid64!==p.steamid64) return false;
    record(p).steamSource=evidence.provenance;
    return true;
  }
  async function update(p,member,team) {
    if (!member || !validId(member.id) || pinned.has(member.id) && pinned.get(member.id)!==p) return false;
    if (!(await identify(p,member,team)) || !bind(p,member.id)) return false;
    const fullName=hltvName(member);
    if(fullName) p.name=fullName;
    if(typeof team?.name==='string' && team.name.trim() && !/^(unknown|n\/a|-)$/i.test(team.name)) {
      const name=knownTeams.get(teamKey(team.name)) || team.name.trim();
      if(p.team!==name) console.log('[Crawlora] team',p.nickname,p.team,'->',name);
      p.team=name;
      record(p).teamChecked=Date.now();
      if(validId(team.id)) {
        record(p).teamId=team.id;
        state.teamIds[teamKey(team.name)]=team.id;
      }
    }
    return true;
  }
  const sampled=new Map();
  const targets=discover ? await planTeams({entries:ranked.entries,limit:topTeams,players:selected,
    state,teamKey,active,get,stats,logoTeams,sampled}) : new Map();
  const lastTeamCheck=id=>state.teamFailures?.[id] || state.teams[id] || 0;
  const teamIds=[...active].filter(validId).sort((a,b)=>lastTeamCheck(a)-lastTeamCheck(b));
  for (const id of teamIds.slice(0,12)) {
    if(get.remaining && get.remaining()<1) break;
    const team=await get('hltv/team?id='+id);
    if(team?.id!==id || !Array.isArray(team.roster) || !team.roster.length ||
       targets.has(id) && teamKey(team.name)!==targets.get(id)) {
      (state.teamFailures ??= {})[id]=Date.now();
      stats.errors++;
      continue;
    }
    if(state.teamFailures) delete state.teamFailures[id];
    if(discover) rosters.push(team);
    logoTeams.push(team);
    state.teams[id]=Date.now();
    stats.rosters++;
    for(const p of selected) {
      if(hot.has(p)) continue;
      const key=rankingTeams.get(p);
      if(key && key!==teamKey(team.name)) continue;
      const target=code(p)||candidates.get(p);
      const member=target ? team.roster.find(r=>r.id===target) :
        unique(team.roster.filter(r=>lower(r.nickname)===nick(p)));
      if(member) await update(p,member,team);
    }
  }
  // Revisit old lookups made before full-name search labels were supported.
  const searchOrder=p=>record(p).searchAttempt ?? (record(p).searched ? -1 : 0);
  const unknown=selected.filter(p=>!code(p)&&!candidates.has(p))
    .sort((a,b)=>searchOrder(a)-searchOrder(b));
  for(const p of unknown.slice(0,8)) {
    if(get.remaining && get.remaining()<1) break;
    const result=await get('hltv/search?query='+encodeURIComponent(p.real_nickname||p.nickname),context(p));
    record(p).searchAttempt=Date.now();
    if(!Array.isArray(result?.groups)) {stats.errors++;continue;}
    stats.searches++;
    record(p).searched=Date.now();
    const id=searchPlayer(result.groups,nick(p));
    if(id && !pinned.has(id)) {
      record(p).candidateId=id;
      candidates.set(p,id);
      stats.candidates++;
    }
  }
  // Sample one representative per unmapped team before filling regular slots.
  const first=new Set(), seen=new Set();
  for(const [p,key] of rankingTeams) {
    if(!state.teamIds[key] && !seen.has(key) && !record(p).profileAttempt && !record(p).checked && code(p)) {
      first.add(p);seen.add(key);
    }
  }
  // Keep a few regular slots even while new search candidates are coming in.
  const oldest=(a,b)=>(record(a).profileAttempt||record(a).checked||0)-(record(b).profileAttempt||record(b).checked||0);
  const known=selected.filter(p=>validId(code(p)||candidates.get(p)));
  const urgent=known.filter(p=>hot.has(p)).sort(oldest);
  const unlinked=known.filter(p=>!hot.has(p) && !code(p)).sort(oldest);
  const linked=known.filter(p=>!hot.has(p) && code(p)).sort((a,b)=>
    Number(first.has(b))-Number(first.has(a)) || oldest(a,b));
  const queue=[...urgent];
  for(let i=0;i<Math.max(unlinked.length,linked.length);i++) {
    if(unlinked[i]) queue.push(unlinked[i]);
    if(linked[i]) queue.push(linked[i]);
  }
  // A representative can also be one of our regular players. Reuse that request.
  const profiles=new Map(sampled);
  for(const p of queue) {
    const id=code(p)||candidates.get(p);
    if(!profiles.has(id)) {
      // Five credits worst case for a profile, six reserved for BO3.
      if(profiles.size>=18 || get.remaining && get.remaining()<11) continue;
      profiles.set(id,await get('hltv/player?id='+id,context(p)));
    }
    const profile=profiles.get(id);
    const info=record(p);
    info.profileAttempt=Date.now();
    if(profile?.id!==id) {if(!sampled.has(id)) stats.errors++;continue;}
    if(!(await update(p,profile,profile.team))) {
      delete info.candidateId;
      stats.rejected++;
      continue;
    }
    info.checked=Date.now();
    if(profile.team) logoTeams.push(profile.team);
    stats.profiles++;
    if(info.pending) {
      const move=feed?.transfers?.find(m=>m.player?.id===id && m.date===info.pending);
      if(move?.to?.no_team && !profile.team && !move.to.status) {
        p.team='Free Agent';delete info.teamId;info.teamChecked=Date.now();
      }
      info.transfer=info.pending;delete info.pending;
    }
    if(profile.country && typeof profile.country==='string') p.nationality=profile.country;
    p.born=born(profile.date_of_birth)||p.born;
  }
  if(discover) {
    await addPlayers({root,players:doc.players,index,selected,rosters,state,knownTeams,teamKey,stats,sampled,born});
    await attachSteamIds({players:doc.players,selected,index,state,loadRegistry:registry,stats});
  }
  const photoStats=await photos({root,selected,get,record,safeSlug,nick,teamKey,nameCount,logoTeams});
  stats.bo3Errors=photoStats?.bo3Errors || 0;
  stats.errors+=stats.bo3Errors;
  Object.assign(stats,await syncTeamLogos({root,players:selected,teams:logoTeams,teamKey,
    teamIds:state.teamIds,fetcher:logoFetcher}));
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
  const previous=JSON.parse(before);
  stats.namesUpdated=previous.filter((p,i)=>p.name!==doc.players[i].name).length;
  stats.moves=previous.filter((p,i)=>p.team!==doc.players[i].team).length;
  if(changed) await write(list,index);
  if(before!==JSON.stringify(doc.players)) await write(source,{...doc,count:doc.players.length,updatedAt:new Date().toISOString()});
  await write(cache,state);
  const linkedCount=selected.filter(p=>validId(code(p))).length;
  const summary={selected:selected.length, linked:linkedCount, unlinked:selected.length-linkedCount, ...stats};
  console.log('[Crawlora]',JSON.stringify(summary));
  if(summaryFile) {
    await fs.appendFile(summaryFile,
      '### Crawlora\n\n'+Object.entries(summary).map(([k,v])=>'- '+k+' '+v).join('\n')+'\n');
  }
  return summary;
}
module.exports={sync,makeClient,teamKey,born};
