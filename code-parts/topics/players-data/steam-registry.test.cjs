const test = require('node:test');
const assert = require('node:assert/strict');
const {loadRegistry,createLookup} = require('./steam-registry.cjs');

const source = {
  source_id:'liquipedia-revision-123', kind:'liquipedia-mediawiki-revision',
  url:'https://liquipedia.net/counterstrike/index.php?title=Star&oldid=123',
  identity_evidence:'curated',
  notes:'Infobox player Steam field; Liquipedia contributors, CC BY-SA 3.0. Revision timestamp: 2026-07-16T00:07:02Z'
};
const row = {
  schema_version:1, steamid64:'76561197960268122', mapping_verified_at:'2026-07-26',
  mapping_source_ids:[source.source_id], sources:[source], roles:[{name:'support'}],
  identity:{handle:'Star', source_ids:[source.source_id], name_native:'Raúl Jordán Nieto',
    birth_date:'1996-01-31', status:'active'}
};
const player = {nickname:'star', name:'Raul Nieto', born:'31.01.1996'};

test('unique player with matching name and date retains attribution and revision', () => {
  const lookup = createLookup([row]);
  const {steamid64,provenance} = lookup(player);
  assert.equal(steamid64,row.steamid64);
  assert.equal(provenance.url,source.url);
  assert.equal(provenance.revisionId,'123');
  assert.equal(provenance.revisionTimestamp,'2026-07-16T00:07:02Z');
  assert.equal(provenance.attribution,'Liquipedia contributors');
  assert.equal(provenance.license,'CC BY-SA 3.0');
  assert.equal(provenance.licenseUrl,'https://creativecommons.org/licenses/by-sa/3.0/');
  assert.match(provenance.dataset,/\/[a-f0-9]{40}\/.*liquipedia\.jsonl$/);
  assert.equal(lookup({nickname:'Star_es',real_nickname:'STAR',name:'Raul Jordan Nieto'}).steamid64,steamid64);
});

test('rejects nickname alone, partial matches, conflicting date, and nonplayers', () => {
  const lookup = createLookup([row]);
  for (const change of [{name:''},{name:'Raúl'},{name:'Raul Jordan'},{name:'Roberto Nieto'},
    {nickname:'Star_'},{real_nickname:'Other'},{born:'30.01.1996'},{born:'31.13.1996'},
    {isStreamer:true},{isContentCreator:true}]) {
    assert.equal(lookup({...player,...change}),null);
  }
  for (const change of [{roles:[]},{roles:[{name:'caster'}]},
    {identity:{...row.identity,name_latin:'Other Person'}},{identity:{...row.identity,status:'unknown'}}]) {
    assert.equal(createLookup([{...row,...change}])(player),null);
  }
});

test('compound surnames require an HLTV ID, matching birth date and all displayed name parts',()=>{
  const lookup=createLookup([row]);
  const short={...player,name:'Raul Jordan',hltvId:101};
  assert.equal(lookup(short).steamid64,row.steamid64);
  assert.equal(lookup({...short,born:''}),null);
  assert.equal(lookup({...short,born:'31.01.1995'}),null);
  assert.equal(lookup({...short,name:'Raul Juarez'}),null);
  assert.equal(lookup({...short,hltvId:0}),null);
});

test('duplicate handle or account is ambiguous even if one row would be filtered', () => {
  const sameHandle = {...row,steamid64:'76561197960268123',identity:{handle:'STAR'}};
  const sameAccount = {...row,identity:{handle:'Other'}};
  for (const other of [sameHandle,sameAccount]) {
    assert.equal(createLookup([row,other])(player),null);
    assert.equal(createLookup([other,row])(player),null);
  }
});

test('rejects unsafe Steam IDs and unverified or inconsistent evidence', () => {
  for (const steamid64 of [Number(row.steamid64),'76561197960265728','76561202255233024','1','invalid']) {
    assert.equal(createLookup([{...row,steamid64}])(player),null);
  }
  for (const change of [{mapping_source_ids:[]},{mapping_verified_at:null},{sources:[]},
    {sources:[{...source,url:source.url+'4'}]},{sources:[{...source,identity_evidence:'unknown'}]},
    {sources:[{...source,notes:'Infobox player Steam field; no revision timestamp'}]}]) {
    assert.equal(createLookup([{...row,...change}])(player),null);
  }
});

test('download enforces pinned source, status, size and digest without network access', async () => {
  const {provenance} = createLookup([row])(player);
  await assert.rejects(loadRegistry(async (url,options) => {
    assert.equal(url,provenance.dataset);
    assert.equal(options.redirect,'error');
    assert.ok(options.signal instanceof AbortSignal);
    return new Response(null,{status:503});
  }),/HTTP 503/);
  await assert.rejects(loadRegistry(async () => new Response('x',{headers:{'content-length':'6000000'}})),/size limit/);
  await assert.rejects(loadRegistry(async () => new Response(Buffer.alloc(6000000))),/size limit/);
  await assert.rejects(loadRegistry(async () => new Response(JSON.stringify(row))),/checksum mismatch/);
});
