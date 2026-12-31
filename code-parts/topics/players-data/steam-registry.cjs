// Public, versioned data only. Review DATA_LICENSE.md and the matching rules
// before changing the upstream commit or checksum.
const {createHash} = require('node:crypto');
const dataset = 'https://raw.githubusercontent.com/unicbm/CS2-pro-steamid-lib/' +
  '359add8af6129b2407296077e1076acc2caf04d0/src/cs2_pro_steamid_lib/data/players/liquipedia.jsonl';
const digest = '6aa9a57d5512319164d37100f504fae8c833e522b6ed6c957643ab5d41739754';
const maxBytes = 5 * 1024 * 1024;
const lower = value => typeof value === 'string' ? value.trim().toLowerCase() : '';

function nameKey(value) {
  const parts = lower(value).normalize('NFD').replace(/\p{M}/gu,'').split(/\s+/);
  if (parts.length < 2 || ![parts[0],parts.at(-1)].every(s => /\p{L}/u.test(s))) return null;
  return parts[0] + ' ' + parts.at(-1);
}

function dateOK(date) {
  return typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
}

// Some profiles omit part of a compound surname. In that case also require
// a verified HLTV ID, a matching full birthday and all name parts in order.
function matchesName(player, identity) {
  const name = nameKey(player.name);
  const full = lower(identity.name_latin) || identity.name_native;
  if (!name) return false;
  const birthday = player.born && identity.birth_date;
  if (birthday) {
    const born = String(player.born).split('.').reverse().join('-');
    if (!dateOK(born) || born !== identity.birth_date) return false;
  }
  if (name === nameKey(full)) return true;
  if (!birthday || !Number.isSafeInteger(player.hltvId) || player.hltvId<=0) return false;
  const tokens = value => lower(value).normalize('NFD').replace(/\p{M}/gu,'').split(/\s+/);
  const short = tokens(player.name), long = tokens(full);
  if (short.length >= long.length || short[0] !== long[0] || short.at(-1).length<3) return false;
  let i=0;
  for (const part of long) if (part === short[i]) i++;
  return i === short.length;
}

function sourceOf(row) {
  const src = row.sources?.[0];
  if (!src || row.sources.length !== 1 || src.kind !== 'liquipedia-mediawiki-revision' ||
      src.identity_evidence !== 'curated' || !dateOK(row.mapping_verified_at) ||
      !/^Infobox player Steam field;/.test(src.notes)) return null;
  const revisionId = /^liquipedia-revision-(\d+)$/.exec(src.source_id)?.[1];
  const revisionTimestamp = /Revision timestamp: (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)$/.exec(src.notes)?.[1];
  if (!revisionId || !Number.isFinite(Date.parse(revisionTimestamp)) ||
      row.mapping_source_ids?.length !== 1 || row.mapping_source_ids[0] !== src.source_id ||
      !Array.isArray(row.identity.source_ids) || !row.identity.source_ids.includes(src.source_id) ||
      !/^https:\/\/liquipedia\.net\/counterstrike\/index\.php\?title=[^&#]+&oldid=\d+$/.test(src.url) ||
      !src.url.endsWith('&oldid=' + revisionId)) return null;
  return {
    url:src.url, revisionId, revisionTimestamp, attribution:'Liquipedia contributors',
    license:'CC BY-SA 3.0', licenseUrl:'https://creativecommons.org/licenses/by-sa/3.0/', dataset
  };
}

function createLookup(rows) {
  // Index before filtering so a second record cannot silently lose a collision.
  const handles = new Map(), owners = new Map();
  for (const row of rows) {
    const handle = lower(row?.identity?.handle);
    if (handle) handles.set(handle, handles.has(handle) ? null : row);
    if (row?.steamid64) owners.set(row.steamid64, owners.has(row.steamid64) ? null : row);
  }
  return player => {
    if (!player || player.isContentCreator || player.isStreamer) return null;
    const row = handles.get(lower(player.real_nickname) || lower(player.nickname));
    if (!row || row.schema_version !== 1 || owners.get(row.steamid64) !== row) return null;
    const {steamid64,identity} = row;
    if (typeof steamid64 !== 'string' || !/^\d{17}$/.test(steamid64)) return null;
    // Public, individual Steam accounts are SteamID64 base + a positive 32-bit ID.
    const account = BigInt(steamid64) - 76561197960265728n;
    if (account <= 0n || account >= 2n ** 32n) return null;
    if (!['active','inactive'].includes(identity.status) || !Array.isArray(row.roles) || !row.roles.some(role =>
      lower(role?.name).split(/\s*,\s*/).some(r => /^(?:rifler?|awp(?:er)?|entry(?:fragger)?|igl|support|lurk(?:er)?)$/.test(r))
    )) return null;
    if (!matchesName(player,identity)) return null;
    const provenance = sourceOf(row);
    return provenance ? {steamid64,provenance} : null;
  };
}

async function loadRegistry(fetcher = fetch) {
  const r = await fetcher(dataset,{signal:AbortSignal.timeout(20000),redirect:'error'});
  if (!r.ok || !r.body) throw Error('Steam registry HTTP ' + r.status);
  if (Number(r.headers.get('content-length')) > maxBytes) {
    await r.body.cancel();
    throw Error('Steam registry exceeds size limit');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of r.body) {
    size += chunk.length;
    if (size > maxBytes) throw Error('Steam registry exceeds size limit');
    chunks.push(chunk);
  }
  const data = Buffer.concat(chunks,size);
  if (createHash('sha256').update(data).digest('hex') !== digest) throw Error('Steam registry checksum mismatch');
  return createLookup(data.toString('utf8').trim().split(/\r?\n/).map(line => JSON.parse(line)));
}
module.exports = {loadRegistry,createLookup};
