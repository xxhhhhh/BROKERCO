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
  const opts={root,selected:[p],record:()=>info,nick:p=>p.nickname,safeSlug:s=>s.toLowerCase(),nameCount:()=>1,
    get:async route=>route.startsWith('bo3/player?')?{nickname:'star',id:222,birthday,links:{twitch:'https://twitch.tv/player'}}:null};
  await syncPhotos(opts);
  assert.equal(info.bo3Id,undefined);
  birthday='1995-02-01';
  await syncPhotos(opts);
  assert.equal(info.bo3Id,222);
  assert.equal(p.twitch,'player');
});

async function fixture(t, players, responses) {
  const root=await sandbox(t);
  const base=path.join(root,'code-parts/topics/players-data');
  const list=path.join(base,'players-list');
  await fs.mkdir(list,{recursive:true});
  await fs.mkdir(path.join(base,'players-inventories'));
  await fs.writeFile(path.join(list,'fetch-players.json'),JSON.stringify({players}));
  await fs.writeFile(path.join(list,'players.json'),JSON.stringify({players:players.map(p=>({
    slug:p.nickname.toLowerCase(),team:p.team,updatedAt:'steam'
  }))}));
  const read=async name=>JSON.parse(await fs.readFile(path.join(base,name),'utf8'));
  const opts={root, safeSlug:s=>s.toLowerCase(), photos:async()=>{},
    get:async r=>responses[r]};
  return {base,opts,read};
}
test('Search resolves quoted nickname in a full name. Retry after a failed profile without rebinding by nickname alone',async t=>{
  const player={nickname:'Nick',team:'Previous',name:'First Last',steamid64:'100'};
  const responses={
    'hltv/rankings':{entries:[{players:[]}]},
    'hltv/search?query=Nick':{groups:[{items:[
      {type:'team',id:111,slug:'nick',name:'Nick'},
      {type:'player',id:112,name:"First 'Nick' Last",slug:'nick',url:'https://www.hltv.org/player/112/nick'}
    ]}]}
  };
  const {opts,base,read}=await fixture(t,[player],responses);
  const inv='players-inventories/nick.json';
  await fs.writeFile(path.join(base,inv),JSON.stringify({...player,updatedAt:'steam',items:[1]}));
  const first=await sync(opts);
  assert.equal(first.profiles,0);
  const before=(await read('crawlora-state.json')).players.nick;
  assert.equal(before.id,undefined);
  assert.equal(before.checked,undefined);
  assert.equal(before.candidateId,112);
  delete responses['hltv/search?query=Nick'];
  responses['hltv/player?id=112']={id:112,nickname:'Nick',real_name:'First Last',team:{id:5,name:'New'}};
  const second=await sync(opts);
  assert.equal(second.moves,1);
  assert.equal(second.linked,1);
  assert.equal((await read('players-list/fetch-players.json')).players[0].team,'New');
  assert.deepEqual((await read('players-list/players.json')).players[0],{slug:'nick',updatedAt:'steam',team:'New'});
  assert.deepEqual(await read(inv),{...player,team:'New',updatedAt:'steam',items:[1]});
});
test('Reject duplicate search results, wrong names and unconfirmed lookups',async t=>{
  const players=['Twin','Other','Fail'].map(nickname=>({nickname,team:'Current',name:'One Player'}));
  const responses={
    'hltv/rankings':{entries:[{players:[]}]},
    'hltv/search?query=Twin':{groups:[{items:[1,2].map(id=>({id,slug:'twin',type:'player'}))}]},
    'hltv/search?query=Other':{groups:[{items:[{id:3,name:"One 'Other' Name",type:'player'}]}]},
    'hltv/player?id=3':{id:3,nickname:'Other',real_name:'One Name',team:{id:7,name:'Wrong'}}
  };
  const {opts,read}=await fixture(t,players,responses);
  const summary=await sync(opts);
  assert.equal(summary.candidates,1);
  assert.equal(summary.rejected,1);
  assert.equal(summary.linked,0);
  assert.equal((await read('crawlora-state.json')).players.fail.searched,undefined);
  assert.deepEqual((await read('players-list/fetch-players.json')).players,players);
});
test('A confirmed roster can identify an unranked player. Failed rosters do not advance the success timestamp',async t=>{
  const players=[{nickname:'New',team:'Old',name:'One Player'},{nickname:'Known',team:'Club',hltvId:33}];
  const responses={'hltv/rankings':{entries:[{team:{name:'Club',id:77},players:[{id:33,nickname:'Known'}]}]}};
  const {opts,read}=await fixture(t,players,responses);
  await sync(opts);
  assert.equal((await read('crawlora-state.json')).teams[77],undefined);
  responses['hltv/team?id=77']={id:77,name:'Club',roster:[{id:99,nickname:'New',real_name:'One Player'}]};
  await sync(opts);
  assert.equal((await read('crawlora-state.json')).players.new.id,99);
  assert.equal((await read('players-list/fetch-players.json')).players[0].team,'Club');
});
test('The profile queue leaves credits for BO3, even with full browser pricing',async t=>{
  const players=Array.from({length:10},(_,i)=>({nickname:'P'+i,hltvId:i+1}));
  const {opts}=await fixture(t,players,{});
  let profiles=0;
  opts.get=makeClient('fixture',{limit:18,pause:async()=>{},fetcher:async url=>{
    const route=new URL(url);
    const profile=route.pathname.endsWith('/player');
    const data=profile ? {id:Number(route.searchParams.get('id'))} : {entries:[{players:[]}]};
    if(profile) profiles++;
    return Response.json({data},{headers:{'x-credit-cost':profile?'5':'1'}});
  }});
  await sync(opts);
  assert.equal(profiles,2);
  assert.equal(opts.get.remaining(),6);
});

test('BO3 invalid slug logs the requested and local identifiers and counts the API error',async t=>{
  const {opts,read}=await fixture(t,[{nickname:'ryu',team:'Astralis',hltvId:33}],{});
  const warnings=[];
  t.mock.method(console,'warn',(...parts)=>warnings.push(parts.join(' ')));
  opts.photos=require('./sync-player-photos.cjs').syncPhotos;
  opts.get=makeClient('hidden-key',{pause:async()=>{},fetcher:async url=>{
    const route=new URL(url).pathname.split('/').slice(-2).join('/');
    if(route==='bo3/player') return Response.json({
      error_code:'invalid_params',msg:'Invalid player slug\n::error::hidden-key',debug:'private'
    },{status:400});
    const data={
      'hltv/rankings':{entries:[{players:[]}]},'hltv/transfers':{transfers:[]},'hltv/player':{id:33},
      'bo3/team-rankings':{teams:[{name:'Astralis',roster:[{nickname:'ryu',id:55,slug:'ryu_g'}]}],total_pages:1}
    }[route];
    return Response.json({data});
  }});
  const summary=await sync(opts);
  assert.equal(summary.bo3Errors,1);
  assert.equal(summary.errors,1);
  assert.equal(warnings.length,1);
  assert.match(warnings[0],/bo3\/player nickname=ryu slug=ryu_g localSlug=ryu HTTP 400 invalid_params Invalid player slug/);
  assert.doesNotMatch(warnings[0],/hidden-key|private|[\r\n]|::/);
  assert.equal((await read('crawlora-state.json')).players.ryu.socialCheck,undefined);
});

test('HLTV warnings identify player or team, limit plain text and avoid raw URLs and headers',async t=>{
  const warnings=[];
  t.mock.method(console,'warn',(...parts)=>warnings.push(parts.join(' ')));
  const get=makeClient('secret-key',{pause:async()=>{},fetcher:async url=>{
    if(url.includes('player?')) return new Response('Temporary failure '+'x'.repeat(1000),{status:503});
    if(url.includes('team?')) return new Response('<html>internal error</html>',{status:502});
    return Response.json({code:400,message:'Invalid query',headers:{token:'not-for-logs'}});
  }});
  const player={nickname:'Test',slug:'test'};
  await get('hltv/player?id=42',player);
  await get('hltv/search?query=Test&unused=ignore-me',player);
  await get('hltv/team?id=12');
  assert.match(warnings[0],/hltv\/player nickname=Test slug=test id=42 HTTP 503 Temporary failure/);
  assert.ok(warnings[0].length<420);
  assert.match(warnings[1],/hltv\/search nickname=Test slug=test query=Test HTTP 200 code=400 Invalid query/);
  assert.match(warnings[2],/hltv\/team id=12 HTTP 502/);
  assert.doesNotMatch(warnings.join(' '),/ignore-me|not-for-logs|internal error|https:/);
});

const {playerStatus,squareLogo,syncTeamLogos}=require('./team-logos.cjs');
const {teamKey}=require('./sync-crawlora.cjs');
test('A missing image only hides its wrapper; real team names are never CSS classes',async t=>{
  const root=await sandbox(t);
  const old=await playerStatus(root,'GenOne');
  assert.equal(old.wrapperClassName,'player-status unknown');
  assert.equal(old.className,'');
  await fs.mkdir(path.join(root,'img/skins/teams'),{recursive:true});
  await fs.writeFile(path.join(root,old.src),'local');
  assert.deepEqual(await playerStatus(root,'GenOne'),{
    wrapperClassName:'player-status',className:'',alt:'GenOne',src:'/img/skins/teams/genone.webp'
  });
  assert.equal((await playerStatus(root,'M80')).className,'');
  assert.equal((await playerStatus(root,'Content Creator')).className,'content-creator');
  assert.equal((await playerStatus(root,'Free Agent')).className,'free-agent');
  assert.equal(await playerStatus(root,''),null);
});

test('Reject placeholder links, foreign hosts, wrong IDs, portraits and invalid responses',async t=>{
  const root=await sandbox(t);
  const teams=[
    {logo_url:'https://www.hltv.org/dynamic-svg/teamplaceholder?letter=T'},
    {logo_url:'https://img-cdn.hltv.org.evil.invalid/teamlogo/a.svg'},
    {logo_url:'https://files.bo3.gg/uploads/player/1/image/test.webp'},
    {logo_url:'https://files.bo3.gg/uploads/team/1/logo/test.webp',team_id:22},
    {logo_url:'https://img-cdn.hltv.org/teamlogo/wrong.svg',id:55},
    {logo_url:'https://img-cdn.hltv.org/teamlogo/valid.svg',id:11},
  ].map(item=>({...item,name:'TBO'}));
  const calls=[];
  const result=await syncTeamLogos({root,players:[{team:'TBO'}],teams,teamKey,teamIds:{tbo:11},
    fetcher:async url=>{calls.push(url);return new Response('<html>error</html>');}});
  assert.deepEqual(calls,['https://img-cdn.hltv.org/teamlogo/valid.svg']);
  assert.equal(result.teamLogoErrors,1);
  assert.equal(result.teamLogosMissing,1);
  await assert.rejects(fs.access(path.join(root,'img/skins/teams/tbo.webp')), {code:'ENOENT'});
});

test('A confirmed transfer installs a square transparent logo from BO3 when HLTV fails; do not overwrite',async t=>{
  const sharp=require('sharp');
  const hltv='https://img-cdn.hltv.org/teamlogo/mark.png';
  const bo3='https://files.bo3.gg/uploads/team/44/logo/mark.webp';
  const responses={
    'hltv/rankings':{entries:[{players:[]}]},
    'hltv/transfers?page=0':{transfers:[]},
    'hltv/player?id=630':{id:630,team:{id:10567,name:'SAW',logo_url:hltv}},
    'bo3/team-rankings?game=cs2&per_page=100&page=1':{teams:[
      {name:'SAW',team_id:44,logo_url:bo3,roster:[]}
    ],total_pages:1},
  };
  const {opts,read}=await fixture(t,[{nickname:'MUTiRiS',team:'BC.Game Esports',hltvId:630,lockPhoto:true}],responses);
  const requests=[];
  opts.photos=require('./sync-player-photos.cjs').syncPhotos;
  opts.logoFetcher=async (url,options)=>{
    requests.push([url,options.redirect,options.headers]);
    if(url===hltv) return new Response('blocked',{status:403});
    const bytes=await sharp({create:{width:120,height:80,channels:4,background:'#00000000'}})
      .composite([{input:{create:{width:60,height:30,channels:4,background:'red'}},left:5,top:15}])
      .webp({lossless:true}).toBuffer();
    return new Response(bytes,{headers:{'content-type':'image/webp'}});
  };
  const result=await sync(opts);
  assert.equal(result.teamLogos,1);
  assert.equal(result.teamLogoErrors,0);
  assert.equal((await read('players-list/players.json')).players[0].team,'SAW');
  const file=path.join(opts.root,'img/skins/teams/saw.webp');
  const {data,info}=await sharp(await fs.readFile(file)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height],[100,100]);
  const alpha=(x,y)=>data[(y*info.width+x)*4+3];
  assert.deepEqual([alpha(0,24),alpha(0,25),alpha(99,74),alpha(99,75)],[0,255,255,0]);
  await fs.writeFile(file,'manual');
  await sync(opts);
  assert.equal(await fs.readFile(file,'utf8'),'manual');
  assert.deepEqual(requests,[[hltv,'error',undefined],[bo3,'error',undefined]]);
});

test('SVG trim removes edge background but retains enclosed white shapes and aspect ratio',async()=>{
  const sharp=require('sharp');
  const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">'+
    '<rect width="100" height="100" fill="white"/><rect x="25" y="5" width="40" height="80" fill="red"/>'+
    '<rect x="38" y="30" width="16" height="30" fill="white"/></svg>');
  const data=await sharp(await squareLogo(svg)).ensureAlpha().raw().toBuffer();
  const rgba=(x,y)=>[...data.subarray((100*y+x)*4,(100*y+x)*4+4)];
  assert.deepEqual(rgba(50,50),[255,255,255,255]);
  assert.deepEqual(rgba(30,50),[255,0,0,255]);
  assert.equal(rgba(20,50)[3],0);
  assert.equal(rgba(78,50)[3],0);
  await assert.rejects(squareLogo(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30"/>')),/Empty logo/);
});
