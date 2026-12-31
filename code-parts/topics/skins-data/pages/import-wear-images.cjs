// From repo root: node code-parts/topics/skins-data/pages/import-wear-images.cjs items.json
// Input: SkinsTrack /v2/paid/items array (only market_hash_name and icon_url needed).
// Requires sharp for new images. Never calls SkinsTrack or reads an API key.
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { wears } = require('./skin-wear.cjs');

function indexIcons(items) {
  const skins = new Map();
  for (const { market_hash_name: raw, icon_url: id, slug } of items) {
    if (!/^[\w-]{16,512}$/.test(id || '') || typeof raw !== 'string') continue;
    // A generic Steam icon cannot establish which Doppler phase an item shows.
    if (/-(phase-[1-4]|black-pearl|ruby|sapphire|emerald)$/.test(slug || '')) continue;
    const name = raw.replace(/^★\s*/, '');
    const m = /^(.*?) \(([^()]+)\)$/.exec(name);
    if (!m || /Doppler (?:Phase [1-4]|Black Pearl|Emerald|Ruby|Sapphire)$/.test(m[1]) || !wears.has(m[2]) || /^(StatTrak™?|Souvenir) /.test(name)) continue;
    if (!skins.has(m[1])) skins.set(m[1], new Map());
    skins.get(m[1]).set(m[2], id);
  }
  return skins;
}

async function download(id) {
  const sharp = require('sharp');
  for (let attempt = 0; ; attempt++) {
    // No resolution suffix: 1024fx768f pads the original with transparent margins.
    const res = await fetch('https://community.steamstatic.com/economy/image/' + id,
      { signal: AbortSignal.timeout(20000), redirect: 'error' });
    if (res.ok) {
      const png = Buffer.from(await res.arrayBuffer());
      return sharp(png, { limitInputPixels: 4096 * 4096 }).webp({ quality: 93 }).toBuffer();
    }
    if (attempt >= 2 || (res.status !== 429 && res.status < 500)) throw Error('Steam HTTP ' + res.status);
    await sleep(Math.max(Number(res.headers.get('retry-after')) || 0, 2 ** attempt) * 1000);
  }
}

async function run(items, root = '.', load = download) {
  const index = indexIcons(items);
  if (!index.size) throw Error('No wearable items with Steam icons');
  const list = path.join(root, 'code-parts/topics/skins-list');
  const exists = url => typeof url === 'string' && /^\/img\/skins\/[^\\]+\.webp$/i.test(url)
    && !url.includes('..') && fs.existsSync(path.join(root, url));
  const jobs = new Map(), files = [], paths = new Map();
  let added = 0, saved = 0, failed = 0;
  for (const file of fs.readdirSync(list).filter(f => f.endsWith('.json'))) {
    const dest = path.join(list, file);
    const original = fs.readFileSync(dest, 'utf8');
    const data = JSON.parse(original.replace(/^\uFEFF/, ''));
    const changes = new Map();
    for (const skin of Object.values(data)) {
      const variants = index.get(skin?.name?.replace(/^★\s*/, ''));
      if (!variants || !exists(skin.image)) continue;
      const fields = {};
      changes.set(skin, fields);
      // One Steam ID can cover several exteriors, e.g. FT and WW.
      for (const [wear, key] of wears) {
        const id = variants.get(wear);
        if (!id) continue;
        const url = skin.image.replace(/\.webp$/i, '-' + wear.toLowerCase().replaceAll(' ', '-') + '.webp');
        if (paths.has(url) && paths.get(url) !== id) throw Error('Ambiguous image path ' + url);
        paths.set(url, id);
        if (!jobs.has(id)) jobs.set(id, { url, targets: [] });
        const job = jobs.get(id);
        if (exists(skin[key])) job.url = skin[key];
        else {
          if (!exists(job.url) && exists(url)) job.url = url;
          job.targets.push({ fields, key });
        }
      }
    }
    if (changes.size) files.push({ dest, original, data, changes });
  }
  if (!files.length) throw Error('No matching local skins');
  const queue = [...jobs.entries()];
  async function worker() {
    while (queue.length) {
      const [id, job] = queue.shift();
      if (!job.targets.length) continue;
      if (!exists(job.url)) {
        const dest = path.join(root, job.url);
        try {
          const webp = await load(id);
          fs.writeFileSync(dest + '.tmp', webp);
          fs.renameSync(dest + '.tmp', dest);
          saved++;
        } catch (e) {
          fs.rmSync(dest + '.tmp', { force: true });
          console.warn(job.url, e.message);
          if (++failed >= 12) queue.length = 0;
          continue;
        }
      }
      for (const { fields, key } of job.targets) {
        fields[key] = job.url;
        added++;
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  for (const { dest, original, data, changes } of files) {
    let changed = false;
    for (const [skin, fields] of changes) {
      if (!Object.keys(fields).length) continue;
      const entries = Object.entries(skin).filter(([k]) => !(k in fields));
      entries.splice(entries.findIndex(([k]) => k === 'image') + 1, 0,
        ...[...wears.values()].filter(k => fields[k]).map(k => [k, fields[k]]));
      for (const k of Object.keys(skin)) delete skin[k];
      Object.assign(skin, Object.fromEntries(entries));
      changed = true;
    }
    if (!changed) continue;
    const nl = original.includes('\r\n') ? '\r\n' : '\n';
    const out = JSON.stringify(data, null, 2).replaceAll('\n', nl) + (original.endsWith('\n') ? nl : '');
    fs.writeFileSync(dest + '.tmp', out);
    fs.renameSync(dest + '.tmp', dest);
  }
  return { matchedFiles: files.length, saved, added, failed };
}

if (require.main === module) {
  run(JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))).then(stats => {
    console.log(stats);
    if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(stats, null, 2) + '\n');
    if (stats.failed) process.exitCode = 1;
  }).catch(err => { console.error(err); process.exitCode = 1; });
}
module.exports = { run, indexIcons };
