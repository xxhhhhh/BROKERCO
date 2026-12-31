// From repo root: node code-parts/topics/skins-data/pages/import-knife-pages.mjs [local skins.json]
import fs from 'node:fs';
import { readSteamDescription } from './steam-skin-description.mjs';
import { setTimeout as wait } from 'node:timers/promises';
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const manifest = new URL('skin-pages.json', import.meta.url);
const pages = read(manifest);
const jobs = [];
for (const weapon of ['bayonet', 'bowie-knife', 'butterfly-knife']) {
  const catalog = read('code-parts/topics/skins-list/' + weapon + '.json');
  for (const [id, item] of Object.entries(catalog)) {
    if (item.class === 'notexist' || id === 'Rust Coat BS' || pages.some(p => p.weapon === weapon && p.id === id)) continue;
    jobs.push({ weapon, id, item });
  }
}
if (!jobs.length) process.exit(0);
async function metadata() {
  const res = await fetch('https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/skins.json');
  if (!res.ok) throw Error('Metadata HTTP ' + res.status);
  return res.json();
}
const skins = process.argv[2] ? read(process.argv[2]) : await metadata();
const cache = new Map(pages.filter(p => p.steamName).map(p => [p.steamName,p]));
let requests = 0;
for (const { weapon, id, item } of jobs) {
  const name = '★ ' + item.name;
  const skin = skins.find(s => s.name + (s.phase ? ' ' + s.phase : '') === name);
  if (!skin) throw Error(name);
  const slug = weapon + '-' + id.toLowerCase().replace(/[^a-z0-9]+/g,'-');
  if (pages.some(p => p.slug === slug)) throw Error('Duplicate ' + slug);
  const page = { weapon, id, slug, steamName: skin.name, float: id === 'Vanilla' ? null : [skin.min_float, skin.max_float] };
  const existing = cache.get(skin.name);
  const wear = skin.wears?.[0]?.name;
  const url = 'https://steamcommunity.com/market/listings/730/' + encodeURIComponent(skin.name + (wear ? ' (' + wear + ')' : ''));
  for (const lang of ['en','ru']) {
    let data = existing?.[lang];
    if (!data) {
      for (let i=0; ; i++) {
        if (requests++) await wait(1800);
        try {
          data = await readSteamDescription(page.source || url, lang, lang === 'en' ? skin.name : null);
          break;
        } catch (e) {
          console.warn(name, lang, e.message);
          if (i >= 3 || !/429|50\d|fetch failed|timeout/i.test(e.message)) throw e;
          await wait(Math.max(e.retryMs || 0, /429/.test(e.message) ? 300000 : 30000));
        }
      }
    }
    page.source = existing?.source || data.source;
    const baseName = data.baseName || data.name;
    const phase = lang === 'ru' ? ({Ruby:'Рубин',Sapphire:'Сапфир',Emerald:'Изумруд','Black Pearl':'Чёрная жемчужина'}[skin.phase] || skin.phase?.replace('Phase','Фаза')) : skin.phase;
    page[lang] = { name: baseName + (phase ? ' ' + phase : ''), baseName, description:data.description, flavor:data.flavor, steamSource:page.source };
  }
  cache.set(skin.name,page);
  pages.push(page);
  const tmp = new URL('skin-pages.json.tmp',import.meta.url);
  fs.writeFileSync(tmp,JSON.stringify(pages,null,2)+'\n');
  fs.renameSync(tmp,manifest);
  console.log(slug,page.ru.name);
}
