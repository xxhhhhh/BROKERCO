// A ranking nominates teams. Only the current HLTV roster creates players.
const fs = require('node:fs/promises');
const path = require('node:path');
const {safeSlug} = require('./team-logos.cjs');
const validId = id => Number.isSafeInteger(id) && id > 0;
const lower = value => String(value || '').trim().toLowerCase();
const usableName = name => typeof name === 'string' && name.trim() && name.length <= 90 &&
  !/[\u0000-\u001f<>]|::|##\[/.test(name) && !/^(?:unknown|n\/a|none|free agent|retired|content creator|-)$/i.test(name.trim());

function hltvName(member) {
  const name=typeof member?.real_name==='string' ? member.real_name.trim().replace(/\s+/g,' ') : '';
  return usableName(name) && /\p{L}/u.test(name) && lower(name)!==lower(member.nickname) &&
    !/^(?:not available|no name|null|undefined)$/i.test(name) ? name : '';
}

async function planTeams({entries,limit,players,state,teamKey,active,get,stats,logoTeams,sampled}) {
  const targets = new Map(), unresolved = new Map();
  const track = (key,id) => {
    if (!key || !validId(id)) return;
    if (targets.has(id) && targets.get(id)!==key) return;
    targets.set(id,key);
    active.add(id);
  };
  // Also rotate tracked teams outside the top, even if a ranking omits them.
  for (const p of players) {
    const key = teamKey(p.team);
    if (key) track(key,state.teamIds[key]);
  }
  for (const [i,entry] of entries.entries()) {
    const rank = Number(entry.rank ?? i+1);
    if (!validId(rank) || rank>limit || !usableName(entry.team?.name)) continue;
    const key = teamKey(entry.team.name);
    if (!key) continue;
    const id = entry.team.id || state.teamIds[key];
    if (validId(id)) track(key,id);
    else if (Array.isArray(entry.players) && entry.players.length) unresolved.set(key,entry.players);
  }
  // Some snapshots omit team IDs. Rotate representatives on failure. These
  // requests count towards the existing 18 profiles and 52-credit ceiling.
  const retries = state.discoveryAttempts || {};
  const pending = [...unresolved].sort(([a],[b])=>(retries[a]?.time||0)-(retries[b]?.time||0));
  for (const [key,members] of pending.slice(0,2)) {
    if (get.remaining && get.remaining()<35) break;
    const choices = members.filter(p=>validId(p?.id) && usableName(p.nickname));
    if (!choices.length) continue;
    const attempt = retries[key]?.count || 0;
    const member = choices[attempt % choices.length];
    if (sampled.has(member.id)) continue;
    const profile = await get('hltv/player?id='+member.id,{nickname:member.nickname,slug:safeSlug(member.nickname)});
    sampled.set(member.id,profile);
    stats.discoveryProfiles++;
    if (profile?.id!==member.id || !validId(profile.team?.id) || teamKey(profile.team.name)!==key) {
      if (!profile) stats.errors++;
      retries[key] = {time:Date.now(),count:attempt+1};
      continue;
    }
    state.teamIds[key]=profile.team.id;
    logoTeams.push(profile.team);
    track(key,profile.team.id);
    delete retries[key];
  }
  for (const key of Object.keys(retries)) if (!unresolved.has(key)) delete retries[key];
  if (Object.keys(retries).length) state.discoveryAttempts=retries;
  else delete state.discoveryAttempts;
  return targets;
}

async function occupiedSlugs(root,index,state,players) {
  const used = new Set([...Object.keys(state.players), ...index.players.map(p=>p.slug),
    ...players.map(p=>safeSlug(p.nickname))]);
  // Old inventories can still exist after a player has been removed from the list.
  for (const dir of ['code-parts/topics/players-data/players-inventories','topic/players/inventories',
                     'ru/topic/players/inventories','img/skins/players','img/skins/players/crop']) {
    let files;
    try { files=await fs.readdir(path.join(root,dir)); }
    catch (e) { if (e.code==='ENOENT') continue; throw e; }
    for (const file of files) if (/\.(json|html|webp)$/i.test(file)) used.add(lower(path.parse(file).name));
  }
  return used;
}

async function addPlayers({root,players,index,selected,rosters,state,knownTeams,teamKey,stats,sampled,born}) {
  if (!rosters.length) return;
  const ids = new Set(Object.values(state.players).flatMap(r=>[r.id,r.candidateId]));
  const names = new Set();
  for (const p of players) {
    ids.add(Number(p.hltvId));
    names.add(lower(p.nickname));
    names.add(lower(p.real_nickname));
  }
  const slugs = await occupiedSlugs(root,index,state,players);
  const candidates = new Map();
  for (const team of rosters) {
    if (!usableName(team.name)) continue;
    for (const member of team.roster) {
      if (!validId(member?.id) || ids.has(member.id) || !usableName(member.nickname)) continue;
      if (member.is_coach || member.is_benched || /coach|bench|substitute|inactive|manager|analyst|stand[- ]?in/i.test(member.role)) continue;
      const previous = candidates.get(member.id);
      if (previous?.team.id===team.id) continue;
      // Conflicting clubs for one ID in one pass must be resolved by a later roster.
      candidates.set(member.id, candidates.has(member.id) ? null : {team,member});
    }
  }
  for (const candidate of candidates.values()) {
    if (!candidate) { stats.discoverySkipped++; continue; }
    const {team,member} = candidate;
    const nickname=member.nickname.trim(), slug=safeSlug(nickname);
    const key=teamKey(team.name);
    const club=knownTeams.get(key) || team.name.trim();
    if (!key || /^(player|unknown|con|prn|aux|nul|com\d|lpt\d)$/.test(slug) ||
        names.has(lower(nickname)) || slugs.has(slug) ||
        state.teamIds[key] && state.teamIds[key]!==team.id ||
        [...knownTeams].some(([k,name])=>k!==key && safeSlug(name)===safeSlug(club))) {
      stats.discoverySkipped++;
      console.log('[Crawlora] skipped conflicting player',slug,'id='+member.id);
      continue;
    }
    if (!knownTeams.has(key)) { knownTeams.set(key,club); stats.newTeams++; }
    const sample=sampled.get(member.id);
    const profile=sample?.id===member.id && sample.team?.id===team.id ? sample : null;
    const player={nickname,slug,steamid64:'',team:club,isContentCreator:false,
      name:hltvName(profile) || hltvName(member),
      nationality:usableName(profile?.country) ? profile.country.trim() : '',
      born:born(profile?.date_of_birth),twitch:'',faceit:'',hltvId:member.id,awaitingSteamId:true};
    players.push(player);
    selected.push(player);
    state.players[slug]={id:member.id,teamId:team.id,teamChecked:Date.now()};
    if (profile) state.players[slug].checked=Date.now();
    state.teamIds[key]=team.id;
    slugs.add(slug);
    names.add(lower(nickname));
    stats.newPlayers++;
    console.log('[Crawlora] added',nickname,'id='+member.id,'team='+club);
  }
}

async function attachSteamIds({players,selected,index,state,loadRegistry,stats}) {
  const waiting = selected.filter(p=>p.awaitingSteamId && !p.steamid64 && p.name);
  if (waiting.length) {
    const lookup=await loadRegistry();
    const owned=new Set([...players,...index.players].map(p=>p.steamid64).filter(Boolean));
    for (const player of waiting) {
      const match=lookup(player);
      if (!match || owned.has(match.steamid64)) continue;
      player.steamid64=match.steamid64;
      delete player.awaitingSteamId;
      state.players[safeSlug(player.nickname)].steamSource=match.provenance;
      owned.add(match.steamid64);
      stats.steamIdsAdded++;
      console.log('[Crawlora] Steam account matched',player.nickname);
    }
  }
  stats.awaitingSteamId=selected.filter(p=>p.awaitingSteamId && !p.steamid64).length;
}

module.exports={planTeams,addPlayers,attachSteamIds,hltvName};
