// Run from the repository root after generating player pages.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const data = 'code-parts/topics/players-data';
const read = file => readFileSync(file, 'utf8');
const decode = name => name.replaceAll('&amp;','&').replaceAll('&quot;',String.fromCharCode(34)).replaceAll('&lt;','<').replaceAll('&gt;','>');
const pages = [];
const owners = new Map();
const marker = /(<script type="application\/json" data-skin-owners="([^"]+)">)[^<]*(<\/script>)/g;
for (const root of ['', 'ru/']) {
  const dir = root + 'topic/skin/';
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir).filter(name => name.endsWith('.html'))) {
    const html = read(dir + file);
    const matches = [...html.matchAll(marker)];
    if (!matches.length) continue;
    pages.push(dir + file);
    for (const match of matches) owners.set(decode(match[2]), []);
  }
}

const { players } = JSON.parse(read(data + '/players-list/players.json'));
for (const { slug, nickname, popularity = 0 } of players) {
  const file = data + '/players-inventories/' + slug + '.json';
  if (!existsSync(file) || !existsSync('img/skins/players/crop/' + slug + '.webp') ||
      !existsSync('ru/topic/players/inventories/' + slug + '.html')) continue;
  const inv = JSON.parse(read(file));
  if (!inv.fetchOk || !inv.inventoryVisible) continue;
  const seen = new Set();
  for (const item of inv.items) {
    let skin = (item.name || '').replace(/^(StatTrak™|Souvenir)\s+/, '');
    skin = skin.replace(/^★\s*StatTrak™\s+/, '★ ');
    if (item.phase && skin.endsWith('Doppler')) skin += ' ' + item.phase;
    if (!owners.has(skin) || seen.has(skin)) continue;
    seen.add(skin);
    const player = { slug, nickname };
    if (Number.isFinite(popularity) && popularity > 0) player.popularity = popularity;
    owners.get(skin).push(player);
  }
}

for (const file of pages) {
  const html = read(file);
  const updated = html.replace(marker, (_, start, name, end) =>
    start + JSON.stringify(owners.get(decode(name))).replace(/</g,'\\u003c') + end);
  if (updated !== html) writeFileSync(file, updated);
}
