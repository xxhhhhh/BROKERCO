const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const {sync,makeClient}=require('./sync-crawlora.cjs');
const {refresh}=require('./sync-player-photos.cjs');
async function sandbox(t) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'csgo-test-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  return dir;
}
test('Budget reserves 5 for player; 429 stops further requests',async()=>{
  let calls=0;
  const get=makeClient('fixture',{limit:5,pause:async()=>{},fetcher:async()=>{
    calls++;
    if(calls===2) return new Response('',{status:429});
    return Response.json({data:{id:5}},{headers:{'x-credit-cost':'1'}});
  }});
  assert.equal((await get('hltv/player?id=5')).id,5);
  assert.equal(await get('hltv/player?id=6'),null);
  await get('hltv/rankings');
  await get('hltv/team?id=1');
  assert.equal(calls,2);
});
test('Confirm moves by ID, protect linked accounts, ignore stale and ambiguous names',async t=>{
  const root=await sandbox(t);
  const base=path.join(root,'code-parts/topics/players-data');
  const src=path.join(base,'players-list/fetch-players.json');
  const inv=path.join(base,'players-inventories/star.json');
  for(const file of [src,inv]) await fs.mkdir(path.dirname(file),{recursive:true});
  const player={nickname:'Star',name:'A B',team:'Team Spirit',steamid64:'76561197989744167',twitch:'link',faceit:'url'};
  const players=[player,{nickname:'Lucky',name:'One Player'},{nickname:'Lucky_de',real_nickname:'Lucky',name:'Two Player'},
    {nickname:'Creator',isContentCreator:true},{nickname:'Skip',liquipedia:'none'},{nickname:'Gone',team:'Free Agent'}];
  await fs.writeFile(src,JSON.stringify({players}));
  await fs.writeFile(inv,JSON.stringify({...player,updatedAt:'old',items:[1]}));
  const team={name:'Spirit',id:10};
  const member={id:1,nickname:'Star',real_name:'A B'};
  const responses={
    'hltv/rankings':{entries:[{team,players:[member,{nickname:'Lucky',id:2},{nickname:'Lucky',id:3}]}]},
    'hltv/transfers?page=0':{transfers:[{player:member,date:new Date().toISOString(),to:{id:20}}]},
    'hltv/team?id=10':{...team,roster:[member]},
    'hltv/player?id=1':{...member,real_name:'A New',team:{name:'FURIA',id:20},date_of_birth:'30 May 1991'}
  };
  const opts={root,safeSlug:s=>s.toLowerCase(),photos:async()=>{},get:async r=>responses[r]};
  await sync(opts);
  const actual=JSON.parse(await fs.readFile(src)).players;
  assert.deepEqual(actual[0],{...player,name:'A New',team:'FURIA',born:'30.05.1991'});
  assert.deepEqual(actual.slice(1),players.slice(1));
  assert.deepEqual(JSON.parse(await fs.readFile(inv)),{...actual[0],updatedAt:'old',items:[1]});
  await assert.rejects(sync({...opts,get:async()=>null}),/unavailable/);
  assert.deepEqual(JSON.parse(await fs.readFile(src)).players,actual);
});
test('Preserve first local shot, detect same URL change, verify sizes, reject bad data',async t=>{
  const dir=await sandbox(t);
  await fs.mkdir(path.join(dir,'crop'));
  const full=path.join(dir,'star.webp'),small=path.join(dir,'crop/star.webp');
  const url='https://files.bo3.gg/uploads/player/1/image/test.webp';
  const info={};
  const pic=color=>execFileSync('python3',['-c',`from PIL import Image
import sys
a=Image.new("RGBA",(352,459))
a.paste("${color}",(90,10,250,450))
a.save(sys.stdout.buffer,"WEBP")`]);
  const send=data=>refresh(dir,'star',url,info,async()=>new Response(data,{headers:{'content-type':'image/webp'}}));
  await fs.writeFile(full,'local'); await fs.writeFile(small,'crop');
  await send(pic('red'));
  assert.equal(await fs.readFile(full,'utf8'),'local');
  await send(pic('blue'));
  execFileSync('python3',['-c','from PIL import Image; import sys; assert [Image.open(p).size for p in sys.argv[1:]]==[(400,417),(200,200)]',full,small]);
  const originals=await Promise.all([fs.readFile(full),fs.readFile(small)]);
  await assert.rejects(send('invalid'));
  assert.deepEqual(await Promise.all([fs.readFile(full),fs.readFile(small)]),originals);
});
test('Ranking without a team ID learns the ID from the profile, then refreshes the roster',async t=>{
  const root=await sandbox(t);
  const base=path.join(root,'code-parts/topics/players-data');
  await fs.mkdir(path.join(base,'players-list'),{recursive:true});
  const player={nickname:'FalleN',team:'FURIA',name:'Gabriel Alcântara'};
  const file=path.join(base,'players-list/fetch-players.json');
  await fs.writeFile(file,JSON.stringify({players:[player]}));
  const member={id:2023,nickname:'FalleN'};
  const calls=[];
  const opts={root,safeSlug:s=>s.toLowerCase(),photos:async()=>{},get:async route=>{
    calls.push(route);
    if(route==='hltv/rankings') return {entries:[{team:{name:'FURIA'},players:[member]}]};
    if(route==='hltv/player?id=2023') return {...member,real_name:'Gabriel Toledo',team:{name:'FURIA',id:8297}};
    if(route==='hltv/team?id=8297') return {name:'FURIA',id:8297,roster:[member]};
  }};
  await sync(opts);
  assert.equal(JSON.parse(await fs.readFile(file)).players[0].name,'Gabriel Toledo');
  await sync(opts);
  assert.ok(calls.includes('hltv/team?id=8297'));
});
test('Unranked player needs a matching birthday before linking BO3', async t=>{
  const {syncPhotos}=require('./sync-player-photos.cjs');
  const root=await sandbox(t);
  const info={};
  const p={nickname:'star',born:'01.02.1995'};
  let birthday='1995-02-02';
  const opts={root,selected:[p],record:()=>info,nick:p=>p.nickname,nameCount:()=>1,
    get:async route=>route.startsWith('bo3/player?')?{nickname:'star',id:222,birthday,links:{twitch:'https://twitch.tv/player'}}:null};
  await syncPhotos(opts);
  assert.equal(info.bo3Id,undefined);
  birthday='1995-02-01';
  await syncPhotos(opts);
  assert.equal(info.bo3Id,222);
  assert.equal(p.twitch,'player');
});
