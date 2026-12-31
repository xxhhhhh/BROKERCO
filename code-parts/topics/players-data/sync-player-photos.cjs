const fs = require('node:fs/promises');
const path = require('node:path');
const {execFile} = require('node:child_process');
const run = require('node:util').promisify(execFile);
const {setTimeout: wait} = require('node:timers/promises');
const {createHash} = require('node:crypto');
const hash = data => createHash('sha256').update(data).digest('hex');
async function existing(file) {
  try {return await fs.readFile(file);}
  catch(e) {if(e.code==='ENOENT') return null; throw e;}
}
async function refresh(dir,slug,url,info,fetcher=fetch) {
  const src = new URL(url);
  if(src.origin!=='https://files.bo3.gg' || !/^\/uploads\/player\/\d+\/image\//.test(src.pathname)) return;
  const r=await fetcher(src,{signal:AbortSignal.timeout(12000),redirect:'error'});
  if(!r.ok || !/^image\/(webp|png|jpeg)\b/i.test(r.headers.get('content-type')) || Number(r.headers.get('content-length'))>4000000) throw Error('Invalid image response');
  const chunks=[];
  let size=0;
  for await (const chunk of r.body) {
    size+=chunk.length;
    if(size>4000000) throw Error('Image too large');
    chunks.push(chunk);
  }
  const bytes=Buffer.concat(chunks);
  const digest=hash(bytes);
  const full=path.join(dir,slug+'.webp'), crop=path.join(dir,'crop',slug+'.webp');
  const old=await existing(full), small=await existing(crop);
  if(info.photo?.hash===digest && old && small) {
    info.photo.url=url;
    return;
  }
  const tmp=await fs.mkdtemp(path.join(dir,'.portrait-'));
  try {
    await fs.writeFile(path.join(tmp,'source'),bytes);
    await run('python3',[path.join(__dirname,'player-portrait.py'),tmp],{timeout:15000});
    // Baseline the first remote photo without overwriting existing artwork.
    const changed=info.photo?.hash && info.photo.hash!==digest;
    if(changed || !old || !small) {
      if(!changed && old) {
        await fs.writeFile(path.join(tmp,'source'),old);
        await run('python3',[path.join(__dirname,'player-portrait.py'),tmp],{timeout:15000});
      }
      try {
        if(changed || !old) await fs.rename(path.join(tmp,'full.webp'),full);
        await fs.rename(path.join(tmp,'crop.webp'),crop);
      } catch(e) {
        if(old) await fs.writeFile(full,old); else await fs.rm(full,{force:true});
        throw e;
      }
      console.log('[portrait] updated',slug);
    }
    info.photo={url,hash:digest};
  } finally {await fs.rm(tmp,{recursive:true,force:true});}
}
async function syncPhotos({root,selected,get,record,safeSlug,nick,teamKey,nameCount,logoTeams=[]}) {
  const dir=path.join(root,'img/skins/players');
  await fs.mkdir(path.join(dir,'crop'),{recursive:true});
  const rows=[];
  let bo3Errors=0;
  for(let page=1;page<=3;page++) {
    if(get.remaining && get.remaining()<1) break;
    const data=await get('bo3/team-rankings?game=cs2&per_page=100&page='+page);
    if(!Array.isArray(data?.teams)) {bo3Errors++; break;}
    if(!data.teams.length) break;
    logoTeams.push(...data.teams);
    for(const team of data.teams) for(const member of team.roster||[]) rows.push({...member,club:team.name});
    if(page>=data.total_pages) break;
  }
  const targets=[], lookup=[];
  for(const p of selected) {
    if(p.lockPhoto) continue;
    const info=record(p);
    const matches=rows.filter(r=>info.bo3Id ? r.id===info.bo3Id :
      nameCount(p)===1 && nick(p)===String(r.nickname).toLowerCase() &&
      p.team && teamKey(r.club)===teamKey(p.team));
    const member=matches.length===1 ? matches[0] : null;
    if(Number.isSafeInteger(member?.id)) {
      info.bo3Id=member.id;
      info.bo3Slug=member.slug;
      if(member.image_url) targets.push({p,info,member});
    }
    // Free agents and players outside the top 300 may still have a profile.
    if(!member?.image_url || !p.twitch) lookup.push({p,info,member});
  }
  const lastLookup=info=>info.socialAttempt||info.socialCheck||0;
  lookup.sort((a,b)=>lastLookup(a.info)-lastLookup(b.info));
  for(const {p,info,member} of lookup.slice(0,3)) {
    if(get.remaining && get.remaining()<1) break;
    const slug=info.bo3Slug || nick(p);
    const profile=await get('bo3/player?game=cs2&slug='+encodeURIComponent(slug),
      {nickname:p.nickname,slug:safeSlug(p.nickname)});
    info.socialAttempt=Date.now();
    if(!Number.isSafeInteger(profile?.id)) {bo3Errors++; continue;}
    if(!info.bo3Id) {
      const birthday=String(profile.birthday||'').split('-').reverse().join('.');
      if(!p.born || birthday!==p.born || nameCount(p)!==1 ||
         String(profile.nickname).toLowerCase()!==nick(p)) continue;
      info.bo3Id=profile.id;
      info.bo3Slug=profile.slug;
    }
    if(profile.id!==info.bo3Id) continue;
    info.socialCheck=info.socialAttempt;
    if(!member?.image_url && profile.image_url) targets.push({p,info,member:profile});
    const handle=String(profile?.links?.twitch||'').match(/^(?:https?:\/\/(?:www\.)?twitch\.tv\/)?([\w]{2,30})\/?$/i);
    if(!p.twitch && handle) p.twitch=handle[1];
  }
  // Poll changed URLs first. Also revisit unchanged URLs to detect replacements in place.
  const priority=t=>t.info.photo?.url!==t.member.image_url && !t.info.photoError ? 0 : t.info.photoCheck||0;
  targets.sort((a,b)=>priority(a)-priority(b) || (a.info.photoCheck||0)-(b.info.photoCheck||0));
  let errors=0;
  for(const {p,info,member} of targets.slice(0,80)) {
    try {await refresh(dir,safeSlug(p.nickname),member.image_url,info); delete info.photoError;}
    catch(e) {
      console.warn('[portrait]',p.nickname,e.message.slice(0,160));
      info.photoCheck=Date.now();
      info.photoError=true;
      if(++errors>=5) break;
    }
    info.photoCheck=Date.now();
    await wait(300);
  }
  console.log('[portrait] matched',targets.length,'errors',errors);
  return {bo3Errors};
}
module.exports={syncPhotos,refresh};
