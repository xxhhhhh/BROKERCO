const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {sync} = require('./sync-crawlora.cjs');
const {safeSlug} = require('./team-logos.cjs');
const data = 'code-parts/topics/players-data';
const list = 'players-list/fetch-players.json';
const script=path.join(__dirname,'fetch-players-inventories.js');
const known={nickname:'Known',team:'Existing',name:'Existing One',hltvId:101,steamid64:'76561198000000001'};
const player=(id,nickname)=>({id,nickname,real_name:'First Last'});
const team=(id,name,roster)=>({id,name,roster});
async function fixture(t,entries,extra={},players=[known]) {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'csb-recruit-'));
  t.after(()=>fs.rm(root,{force:true,recursive:true}));
  const base=path.join(root,data);
  const write=async(f,obj)=>{
    await fs.mkdir(path.dirname(path.join(base,f)),{recursive:true});
    await fs.writeFile(path.join(base,f),JSON.stringify(obj));
  };
  await write(list,{players});
  const read=async f=>JSON.parse(await fs.readFile(path.join(base,f)));
  const calls=[];
  const opts={root,safeSlug,photos:async()=>{},loadRegistry:async()=>()=>null,
    get:async route=>{
      calls.push(route);
      if (route==='hltv/rankings') return {entries};
      if (route==='hltv/transfers?page=0') return {transfers:[]};
      if (route==='hltv/player?id=101') return {id:101};
      return extra[route];
    }};
  return {root,opts,read,write,calls};
}

test('Add confirmed top-40 and existing lower-ranked team members once, never a rank-only candidate',async t=>{
  const existing=team(1,'Existing',[player(101,'Known'),player(102,'Teammate')]);
  const incoming=team(2,'New Club',[player(103,'NewFace'),{...player(104,'Coach'),role:'Head coach'}]);
  const entries=[
    {rank:44,team:existing,players:[player(101,'Known')]},
    {rank:40,team:incoming,players:[player(105,'Stale')]},
    {rank:41,team:{id:3,name:'Outside'},players:[player(106,'Ignored')]}
  ];
  const {opts,read,calls,root}=await fixture(t,entries,{'hltv/team?id=1':existing,'hltv/team?id=2':incoming});
  const provenance={url:'https://example.org/revision'};
  opts.loadRegistry=async()=>p=>p.nickname==='NewFace'?{steamid64:'76561198000000002',provenance}:null;
  const stats=await sync(opts);
  assert.equal(stats.moves,0);
  assert.equal(stats.newTeams,1);
  assert.equal(stats.newPlayers,2);
  assert.equal(stats.awaitingSteamId,1);
  assert.equal(stats.steamIdsAdded,1);
  assert.ok(!calls.includes('hltv/team?id=3'));
  const src=await read(list);
  assert.equal(src.count,3);
  assert.deepEqual(src.players.map(x=>x.nickname).sort(),['Known','NewFace','Teammate']);
  const found=src.players.find(p=>p.nickname==='NewFace');
  assert.equal(found.steamid64,'76561198000000002');
  assert.equal(found.hltvId,103);
  assert.equal(found.awaitingSteamId,undefined);
  assert.equal(src.players.find(p=>p.nickname==='Teammate').awaitingSteamId,true);
  assert.deepEqual((await read('crawlora-state.json')).players.newface.steamSource,provenance);
  execFileSync(process.execPath,[script,'--root',root,'--teams-only']);
  const teams=await read('players-list/teams.json');
  assert.equal(teams.teams.find(x=>x.team==='New Club').logoPath,'/img/skins/teams/new-club.webp');
  const again=await sync(opts);
  assert.equal(again.newPlayers,0);
  assert.equal((await read(list)).players.length,3);
});

test('Do not expand selected-only runs, disabled discovery or failed rosters',async t=>{
  const existing=team(1,'Existing',[player(101,'Known'),player(102,'Newbie')]);
  const entries=[{rank:1,team:existing,players:[player(101,'Known')]},
    {rank:2,team:{name:'Unconfirmed',id:55},players:[player(99,'FalsePlayer')]}];
  const {opts,read,calls}=await fixture(t,entries,{'hltv/team?id=1':existing});
  await sync({...opts,only:['Known']});
  await sync({...opts,topTeams:0});
  assert.equal(calls.includes('hltv/team?id=55'),false);
  assert.equal((await read(list)).players.length,1);
  const stats=await sync(opts);
  assert.equal(stats.newPlayers,1);
  assert.ok(!JSON.stringify(await read(list)).includes('FalsePlayer'));
});

test('Discover IDs via a representative without trusting a transfer to another team',async t=>{
  const p1=player(501,'Rookie'),p2=player(502,'Transfer');
  const entries=[{rank:1,team:{name:'SAW'},players:[p1]},{rank:2,team:{name:'Club'},players:[p2]}];
  const {opts,read,calls}=await fixture(t,entries,{
    'hltv/player?id=501':{...p1,team:{id:123,name:'SAW'}},
    'hltv/player?id=502':{...p2,team:{id:444,name:'Another'}},
    'hltv/team?id=123':team(123,'SAW',[p1])
  });
  const stats=await sync(opts);
  assert.equal(stats.discoveryProfiles,2);
  assert.equal(stats.newPlayers,1);
  assert.equal((await read('crawlora-state.json')).teamIds.saw,123);
  assert.ok(!calls.includes('hltv/team?id=444'));
  assert.equal((await read(list)).players[1].team,'SAW');
});

test('A duplicate identity, occupied slug or Steam account must never replace a player',async t=>{
  const roster=[player(1,'kNoWn'),player(101,'Renamed'),player(2,'A.B'),player(3,'Stale'),
    player(4,'Other'),player(5,'Reserved'),player(6,'OldAsset')];
  const {opts,read,write,root}=await fixture(t,[{rank:1,team:{id:77,name:'Other'},players:[]}],
    {'hltv/team?id=77':team(77,'Other',roster)},[known,{nickname:'A_B',hltvId:'none'}]);
  await write('players-inventories/stale.json',{items:[1]});
  await write('players-list/players.json',{players:[{slug:'reserved'}]});
  await fs.mkdir(path.join(root,'topic/players/inventories'),{recursive:true});
  await fs.writeFile(path.join(root,'topic/players/inventories/oldasset.html'),'old');
  opts.loadRegistry=async()=>()=>({steamid64:known.steamid64,provenance:{}});
  const stats=await sync(opts);
  assert.equal(stats.newPlayers,1);
  assert.equal(stats.steamIdsAdded,0);
  const players=(await read(list)).players;
  assert.equal(players[2].nickname,'Other');
  assert.equal(players[2].steamid64,'');
  assert.deepEqual(await read('players-inventories/stale.json'),{items:[1]});
});

test('Missing Steam mappings do not generate inventory failures, and are retried',async t=>{
  const roster=team(88,'Fresh',[player(801,'Waiting')]);
  const {root,opts,read}=await fixture(t,[{rank:5,team:roster,players:[]}],{'hltv/team?id=88':roster});
  opts.loadRegistry=async()=>{throw Error('offline');};
  assert.equal((await sync(opts)).registryErrors,1);
  execFileSync(process.execPath,[script,'--root',root,'--shard-index','0','--shard-total','1','--only','Waiting']);
  const manifest=JSON.parse(await fs.readFile(path.join(root,'_workflow/shards/players-shard-0-of-1.json')));
  assert.deepEqual(manifest.players,[]);
  await assert.rejects(fs.access(path.join(root,data,'players-inventories/waiting.json')),{code:'ENOENT'});
  opts.loadRegistry=async()=>()=>({steamid64:'76561198000000111',provenance:{revisionId:'100'}});
  const retry=await sync(opts);
  assert.equal(retry.newPlayers,0);
  assert.equal(retry.steamIdsAdded,1);
  assert.equal((await read(list)).players[1].steamid64,'76561198000000111');
});

test('The 12-roster rotation advances even after failures, without exceeding the ranking boundary',async t=>{
  const entries=Array.from({length:41},(_,i)=>({rank:i+1,team:{name:'Club '+(i+1),id:i+1},players:[]}));
  const {opts,calls}=await fixture(t,entries);
  for(let n=0;n<4;n++) await sync(opts);
  const checked=calls.filter(r=>r.startsWith('hltv/team?'));
  assert.equal(checked.length,48);
  assert.equal(new Set(checked).size,40);
  assert.equal(checked.includes('hltv/team?id=41'),false);
});

test('An alternative surname requires the same confirmed Steam ID, never a nickname alone',async t=>{
  const playerA={nickname:'A',name:'First Secondary',born:'01.01.1990',team:'Previous',steamid64:'76561198000000005'};
  const playerB={...playerA,nickname:'B',steamid64:'76561198000000006'};
  const club=team(111,'Fresh',[player(901,'A'),player(902,'B'),player(903,'C')]);
  const {opts,read}=await fixture(t,[{rank:3,team:club,players:club.roster}],{'hltv/team?id=111':club},[playerA,playerB]);
  let downloads=0;
  opts.loadRegistry=async()=>{
    downloads++;
    return p=>p.name==='First Last'?{steamid64:playerA.steamid64,provenance:{revisionId:'50'}}:null;
  };
  const stats=await sync(opts);
  const players=(await read(list)).players;
  assert.equal(downloads,1);
  assert.equal(stats.moves,1);
  assert.equal(stats.newPlayers,1);
  assert.equal(players[0].team,'Fresh');
  assert.equal(players[0].steamid64,playerA.steamid64);
  assert.deepEqual(players[1],playerB);
  assert.equal(players[2].steamid64,'');
});

test('HLTV owns the spelling after confirmation by club, date of birth or a pinned ID',async t=>{
  const players=[
    {nickname:'Alpha',name:'Old Name',team:'Club'},
    {nickname:'Bravo',name:'Incorrect Data',team:'Previous',born:'07.03.2001'},
    {nickname:'Charlie',name:'Old Name',team:'Club',hltvId:33},
    {nickname:'Delta',name:'Keep This',team:'Club',hltvId:44},
    {nickname:'Echo',name:'Unverified Name',team:'Previous',born:'01.01.1990'}
  ];
  const club=team(88,'Club',[
    {id:11,nickname:'Alpha',real_name:'First Correct'},
    {id:33,nickname:'Charlie',real_name:'Charles Family'},
    {id:44,nickname:'Delta',real_name:'N/A'}
  ]);
  const responses={
    'hltv/team?id=88':club,
    'hltv/player?id=22':{id:22,nickname:'Bravo',real_name:'Second Correct',date_of_birth:'7 March 2001',team:{name:'Fresh',id:89}},
    'hltv/player?id=55':{id:55,nickname:'Echo',real_name:'Other Person',date_of_birth:'7 March 2001',team:{name:'Fresh',id:89}},
  };
  const {opts,read,write}=await fixture(t,[
    {rank:1,team:club,players:[player(33,'Charlie')]},
    {rank:2,team:{id:89,name:'Fresh'},players:[player(22,'Bravo'),player(55,'Echo')]}
  ],responses,players);
  await write('players-inventories/bravo.json',{name:'Incorrect Data',items:[1],updatedAt:'steam'});
  const stats=await sync(opts);
  assert.equal(stats.namesUpdated,3);
  assert.deepEqual((await read(list)).players.map(p=>p.name),
    ['First Correct','Second Correct','Charles Family','Keep This','Unverified Name']);
  const inv=await read('players-inventories/bravo.json');
  assert.equal(inv.name,'Second Correct');
  assert.equal(inv.updatedAt,'steam');
  assert.deepEqual(inv.items,[1]);
});

test('Do not pick between two namesakes if neither has any matching identity evidence',async t=>{
  const players=[{nickname:'Same',team:'Club',name:'Wrong Name'},
    {nickname:'Same_DE',real_nickname:'Same',team:'Club',name:'Wrong Too'}];
  const club=team(88,'Club',[player(99,'Same')]);
  const {opts,read}=await fixture(t,[{rank:1,team:club,players:club.roster}],{'hltv/team?id=88':club},players);
  const stats=await sync(opts);
  assert.equal(stats.newPlayers,0);
  assert.equal(stats.namesUpdated,0);
  assert.deepEqual((await read(list)).players,players);
});

test('The team representative is fetched once even if they are in the regular profile queue',async t=>{
  const member=player(101,'Known');
  const current=team(18,'Existing',[member]);
  const {opts,read,calls}=await fixture(t,[{rank:1,team:{name:'Existing'},players:[member]}]);
  opts.get=async route=>{
    calls.push(route);
    if(route==='hltv/rankings') return {entries:[{rank:1,team:{name:'Existing'},players:[member]}]};
    if(route==='hltv/transfers?page=0') return {transfers:[]};
    if(route==='hltv/team?id=18') return current;
    if(route==='hltv/player?id=101') return {...member,real_name:'Official Spelling',team:current};
  };
  await sync(opts);
  assert.equal(calls.filter(r=>r==='hltv/player?id=101').length,1);
  assert.equal((await read(list)).players[0].name,'Official Spelling');
});
