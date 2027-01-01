import {sources} from './sticker-sources.mjs';
import { caseCatalog, caseDescription } from './case-pages.mjs';
import topics from '../../../offline-scripts/static-topics-fill.js';
// Run from the repository root: node code-parts/topics/skins-data/pages/build-skin-pages.mjs [slug or weapon]
import fs from 'node:fs';
import navigation from './skin-navigation.cjs';
import meta from '../../../offline-scripts/meta-and-sitemap.js';
import schema from '../../../offline-scripts/schema-inject.js';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r/g, '');
const json = (file) => JSON.parse(read(file));
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const base = 'code-parts/topics/';
const template = read(here + 'skin-page.template.html');
const manifest = here + 'skin-pages.json';
const seed=json(manifest), imported=json(here+'catalog-pages.json');
const knifeModels = new Set(json(base + 'topics-nav-items.json').find(group => group.name === 'Knives')
  .items.map(item => item.link.split('/').pop()));
const charmSets=new Map(json(base+'charms.json').items.map(x=>[x.id,x]));
const pilot=seed.find(p=>p.kind==='sticker');
const originals = [...seed, ...imported.pages];
const cases = caseCatalog(json(base + 'cases.json').items, originals);
const allPages = [...originals, ...cases.pages];
for(const p of imported.pages) if(p.kind==='sticker')
 for(const lang of ['en','ru']) Object.assign(p[lang],{description:pilot[lang].description,slabDescription:pilot[lang].slabDescription});
const slug = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const pages = allPages.filter(p => !slug || p.slug === slug || p.weapon === slug || (slug === 'agents' && p.kind === 'agent') || (slug === 'charms' && p.kind === 'charm'));
if (!pages.length) throw Error('Unknown skin');
if (new Set(pages.map(p => p.slug)).size !== pages.length) throw Error('Duplicate skin slug');
if (['ak-47', 'bayonet', 'bowie-knife', 'butterfly-knife'].includes(slug)) {
  const ids = new Set(pages.map(p => p.id));
  const catalog = json(base + 'skins-list/' + slug + '.json');
  const missing = Object.keys(catalog).filter(id => catalog[id].class !== 'notexist' && id !== 'Rust Coat BS' && !ids.has(id));
  if (missing.length) throw Error('Run the corresponding skin importer first. Missing: ' + missing.join(', '));
}
const refresh = process.argv.includes('--refresh-steam');
if (refresh && pages.some(p=>p.kind==='sticker')) throw Error('Refresh both sticker descriptions together');
if (refresh && (!slug || pages.length !== 1)) throw Error('Specify one slug to refresh Steam descriptions');
const casePages = pages.filter(p => p.kind === 'case');
if (casePages.length) {
  const skins = new Map(originals.map(p => [p.weapon + '/' + p.id, p]));
  for (const page of casePages) {
    for (const prefix of ['', 'ru/']) {
      const file = prefix + 'topic/skin/' + page.slug + '.html';
      if (fs.existsSync(file) && !read(file).includes('data-weapon="cases" data-case="1"'))
        throw Error('Case route already in use: ' + file);
      if (!fs.existsSync(prefix + 'topic/cases/' + page.slug + '.html'))
        throw Error('Missing case contents: ' + page.slug);
    }
    const contents = await topics.collectSkinsForTopic(process.cwd(), {
      mode: 2, section: 'cases', topicId: page.slug,
    });
    page.examples = contents.map(({weapon, skinId}) => skins.get(weapon + '/' + skinId))
      .filter(s => s && fs.existsSync('topic/skin/' + s.slug + '.html') && fs.existsSync('ru/topic/skin/' + s.slug + '.html'))
      .slice(0, 2);
  }
  const file = base + 'skins-list/cases.json';
  const data = JSON.stringify(cases.items, null, 2) + '\n';
  if (!fs.existsSync(file) || read(file) !== data) fs.writeFileSync(file, data);
}
const before = JSON.stringify(allPages);
let requests = 0;
for (const page of pages) {
  for (const lang of ['ru', 'en']) {
    const loc = page[lang];
    if(page.catalog)continue;
    if (!refresh && loc.description && loc.steamSource === page.source && loc.steamSource) continue;
    if (requests++) await new Promise(resolve => setTimeout(resolve, 1500));
    const { readSteamDescription } = await import('./steam-skin-description.mjs');
    const { description, flavor } = await readSteamDescription(page.source, lang, loc.baseName || loc.name);
    Object.assign(loc, { description, flavor, steamSource: page.source });
  }
}
if (JSON.stringify(allPages) !== before) fs.writeFileSync(manifest, JSON.stringify(seed, null, 2) + '\n');
const crafts = json(base + 'sticker-crafts.json');
const totals = json(base + 'skins-data/craft-totals.json');
const owners = new Map(),
  catalogs = new Map();
for (const p of pages) {
  if (!catalogs.has(p.weapon)) catalogs.set(p.weapon, json(base + 'skins-list/' + p.weapon + '.json'));
  const item = catalogs.get(p.weapon)[p.id];
  owners.set(item.name, []);
  if (p.kind === 'sticker') { owners.set(p.en.name, []); owners.set(p.en.slabName, []); }
}
const playerRoot = base + 'players-data/';
for (const { slug, nickname, popularity = 0 } of json(playerRoot + 'players-list/players.json').players) {
  const path = playerRoot + 'players-inventories/' + slug + '.json';
  if (
    !fs.existsSync(path) ||
    !fs.existsSync('img/skins/players/crop/' + slug + '.webp') ||
    !fs.existsSync('ru/topic/players/inventories/' + slug + '.html')
  )
    continue;
  const inv = json(path);
  if (!inv.fetchOk || !inv.inventoryVisible) continue;
  const owned = new Set(inv.items.map(item => {
    const name = (item.name || '').replace(/^(?:★\s*)?(?:StatTrak™\s+|Souvenir\s+)?/, '');
    return item.phase && name.endsWith('Doppler') ? name + ' ' + item.phase : name;
  }));
  for (const key of owned) {
    if (owners.has(key))
      owners.get(key).push({ slug, nickname, ...(popularity > 0 ? { popularity } : {}) });
  }
}
const translations = {
  'Цены по износу': 'Prices by wear',
  'Где купить': 'Where to buy',
  'Скопировать название': 'Copy name',
  Редкость: 'Rarity',
  'Диапазон Float': 'Float range',
  Ликвидность: 'Liquidity',
  Владельцы: 'Owners',
  'История цен': 'Price history',
  '7 дней': '7 days',
  '14 дней': '14 days',
  '30 дней': '30 days',
  '90 дней': '90 days',
  'Всё время': 'All time',
  'Изменение минимальной цены относительно первой точки графика':
    'Change from the first price in this period',
  'История минимальных цен в USD': 'Lowest prices in USD',
  'Float выбранного состояния': 'Float range for selected wear',
  Описание: 'Description',
  'Похожие скины': 'Similar skins',
  'Сортировка и отображение': 'Sort and display',
  'Сорт по Редкости': 'Sort by rarity',
  'Показать Редкость': 'Show rarity',
  'Показать Цены': 'Show prices',
  'Сорт по Цене': 'Sort by price',
  'Все скины {{GUN}}': 'All {{GUN}} skins',
};
const wears = [
  ['FN', 'Прямо с завода', 'Factory New', 0, 7],
  ['MW', 'Немного поношенное', 'Minimal Wear', 7, 15],
  ['FT', 'После полевых испытаний', 'Field-Tested', 15, 38],
  ['WW', 'Поношенное', 'Well-Worn', 38, 45],
  ['BS', 'Закалённое в боях', 'Battle-Scarred', 45, 100],
];
const rarity = {
  white: ['Ширпотреб', 'Consumer Grade'],
  lblue: ['Промышленное качество', 'Industrial Grade'],
  blue: ['Армейское качество', 'Mil-Spec'],
  purple: ['Запрещённое', 'Restricted'],
  pink: ['Засекреченное', 'Classified'],
  red: ['Тайное', 'Covert'],
  gold: ['Контрабанда','Contraband'],
};
const palette = {
  black: 'Чёрный',
  red: 'Красный',
  white: 'Белый',
  blue: 'Синий',
  purple: 'Фиолетовый',
  green: 'Зелёный',
  yellow: 'Жёлтый',
  orange: 'Оранжевый',
  pink: 'Розовый',
  gray: 'Серый',
  brown: 'Коричневый',
  gold: 'Золотой',
  golden: 'Золотой',
  silver: 'Серебряный',
  cyan: 'Голубой',
};

function similarSkins(catalog, current, limit = 10) {
  const colors = (item) => new Set((item.color || []).map((c) => c.trim().toLowerCase()).filter(Boolean));
  const target = colors(catalog[current]);
  return Object.entries(catalog)
    .filter(
      ([id, item]) =>
        id !== current && id !== 'Rust Coat BS' &&
        item.name !== catalog[current].name &&
        item.image &&
        item.name &&
        !excluded.has(item.image) &&
        item.class !== 'notexist',
    )
    .map(([id, item]) => {
      const palette = colors(item);
      const matches = [...palette].filter((c) => target.has(c)).length;
      const extra = palette.size - matches;
      const rank = !matches ? 3 : extra ? 2 : matches === target.size ? 0 : 1;
      return { id, item, rank, matches, extra };
    })
    .sort((a, b) => a.rank - b.rank || b.matches - a.matches || a.extra - b.extra)
    .slice(0, limit);
}

function craftSection(list, ru, name, gun) {
  if (!list.length) return '';
  const prefix = ru ? '/ru' : '';
  const cards = [],
    photos = [];
  for (const { id, img } of list) {
    const href = prefix + '/topic/sticker-crafts/' + id;
    const guide = read(href.slice(1) + '.html').replaceAll('/cs20/sticker-fire-in-the-hole-holo.png','/cs20/fire-in-the-hole-holo.png');
    const title = guide.match(/<h1[^>]*>([^<]+)<\/h1>/)[1];
    const craft = title.replace(/^(Как создать|How to Craft)\s+/i, '');
    const stickers = guide.match(
      /<div class="skin [^"]+" skin-id=[\s\S]*?class="skin-price-info[^"]*"><\/div>\s*<\/div>/g,
    );
    if (!stickers?.length || stickers.length > 5) throw Error('Check sticker slots: ' + id);
    const lines = stickers.map((_, i) => {
      const x = 20 + i * 50,
        end = 120 + (i - (stickers.length - 1) / 2) * 10,
        bottom = 40 - 8 * Math.abs(i - 2);
      return `<path d="M${end} 0 C${end + (x - end) * 0.18} 10 ${x + (end - x) * 0.18} ${bottom - 12} ${x} ${bottom}"/>`;
    });
    const price = totals[id];
    cards.push(`<div class="topic-grandbox rd-craft-card" data-craft="${id}">
 <a class="rd-craft-guide" href="${href}" title="${title}"><img src="${img}" alt="" draggable="false"></a>
 <h3>${craft}</h3><small>${ru ? 'Необходимые стикеры' : 'Required stickers'}</small>
 <div class="section fourth"><strong${price ? '' : ' hidden'}>${price ? '$' + price.toFixed(2) : ''}</strong><svg viewBox="0 0 240 40" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg></div>
 <div class="section third">${stickers.map((slot, i) => slot.replace('<div ', `<div style="--wave:${16 - 8 * Math.abs(i - 2)}px" `)).join('\n')}</div>
</div>`);
    const previews = [...guide.matchAll(/src="([^"]+\/preview_(\d+)\.[a-z]+)"/gi)];
    for (const [, src, num] of list.length === 1
      ? previews
      : list.length === 2
        ? [previews[1] || previews[0]]
        : []) {
      photos.push(
        `<button type="button" class="preview-craft-unit"><img src="${src}" alt="${craft} · ${num} / ${previews.length}" loading="lazy" draggable="false"></button>`,
      );
    }
  }
  const all = prefix + '/topic/sticker-crafts';
  const extra = photos.length
    ? `<div class="rd-craft-photos preview-craft">${photos.join('\n')}</div>`
    : `<div role="navigation" class="rd-craft-links" aria-label="${ru ? 'Другие крафты' : 'More crafts'}"><a href="${all}?search=${encodeURIComponent(gun)}">${gun}</a><a href="${all}">${ru ? 'Все крафты' : 'All crafts'}</a></div>`;
  return `<section class="rd-box rd-crafts" aria-labelledby="rd-crafts-title">
 <h2 id="rd-crafts-title" class="visually-hidden">${ru ? 'Стикер Крафты с' : 'Sticker crafts for'} ${esc(name)}</h2>
 <article class="rd-craft" data-count="${list.length}">${cards.join('\n')}${extra}</article>
</section>`;
}

const referenceHeads = {};
for (const lang of ['en','ru']) {
  const ref=read((lang==='ru'?'ru/':'')+'topic/skins/red-skins.html');
  referenceHeads[lang]=ref.split('</head>')[0].replace(/<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi,'');
}
function skinHead(lang, title, desc, alt, image) {
  const ref = referenceHeads[lang];
  const bytes = fs.readFileSync(image.slice(1));
  const type = bytes.toString('ascii', 12, 16);
  const png=type==='IHDR';
  const sizes = { IHDR:[bytes.readUInt32BE(16),bytes.readUInt32BE(20)],
    VP8X: [bytes.readUIntLE(24,3)+1, bytes.readUIntLE(27,3)+1],
    'VP8 ': [bytes.readUInt16LE(26)&16383, bytes.readUInt16LE(28)&16383],
    VP8L: [(bytes.readUInt32LE(21)&16383)+1, ((bytes.readUInt32LE(21)>>>14)&16383)+1],
  };
  if(!sizes[type])throw Error('Unknown WebP header: '+image);
  const [width,height]=sizes[type];
  const url=meta.BASE_ORIGIN+image;
  const tags={
    description:desc,'og:title':title,'og:description':desc,'og:image':url,
    'og:image:secure_url':url,'og:image:width':width,'og:image:height':height,
    'og:image:type':png?'image/png':'image/webp','og:image:alt':alt,
    'twitter:image':url,'twitter:title':title,'twitter:description':desc
  };
  // Only common head elements come from the reference. Rebuild all page-specific fields.
  const fallback=ref.match(/<noscript>[\s\S]*?<\/noscript>/i)?.[0]||'';
  const head=ref.replace(fallback,'').replace(/<title>.*?<\/title>/,()=>'<title>'+title+'</title>')
    .replace(/<meta\b[^>]+>/gi,tag=>{
      const key=tag.match(/(?:name|property)="([^"]+)"/i)?.[1];
      if(!Object.hasOwn(tags,key))return tag;
      return tag.replace(/content="[^"]*"/,()=>`content="${tags[key]}"`);
    }).trimEnd();
  return head+'\n</head>\n<body class="rd-page">\n'+fallback;
}

const origins = new Map();
for (const kind of ['cases', 'collections']) {
  for (const entry of json(base + kind + '.json').items)
    origins.set(entry.title, { ...entry, kind });
}
function originCard(item, loc, ru) {
  const title = item.case || item.collection;
  if (!title) return '';
  if (title === 'Limited Edition Item')
    return '<div class="rd-line">' + (ru ? 'Предмет ограниченной серии' : title) + '</div>';
  const origin = origins.get(title);
  if (!origin) return '<div class="rd-line">'+esc(title)+'</div>';
  const label = origin.kind === 'collections' ? (ru ? 'Коллекция' : 'Collection')
    : /Terminal$/.test(title) ? (ru ? 'Терминал' : 'Terminal') : (ru ? 'Оружейный кейс' : 'Weapon Case');
  const href = (ru ? '/ru' : '') + '/topic/' + origin.kind + '/' + origin.id;
  return `<a class="rd-link" href="${href}"><img src="${origin.img}" alt=""><span>${esc(loc.caseName || title)}<small>${label}</small></span></a>`;
}

function itemCaption(name,kind) {
  const parts=name.split(' | ');
  const full=esc(name);
  if(parts.length<2)return full+'<span class="rd-name-detail">OG</span>';
  let primary=parts[0], detail=parts.slice(1).join(' · ');
  if(kind==='sticker'||kind==='charm'){
    const match=parts[1].match(/^(.*?) \(([^()]+)\)$/);
    primary=match?.[1]||parts[1];
    detail=[match?.[2]||parts[0],...parts.slice(2)].join(' · ');
  }else if(kind!=='agent'){
    primary=parts.slice(1).join(' | ');
    detail=parts[0];
  }
  return esc(primary)+'<span class="rd-name-detail">'+esc(detail)+'</span>';
}

function build(page, lang, catalog, shell) {
  const ru = lang === 'ru',
    prefix = ru ? '/ru' : '',
    loc = page[lang],
    item = catalog[page.id],
    gun = item.name.split(' | ')[0];
  const url = '/topic/skin/' + page.slug;
  const list = crafts.filter((c) => c.skin === item.name).slice(0, 3);
  const name = esc(loc.name),
    market = esc(page.en.name);
  const sticker = page.kind === 'sticker';
  const noWear = page.float === null;
  const heading = name + (ru ? ' в CS2' : ' in CS2');
  const title = noWear ? heading + (ru ? ' - Цены' : ' - Prices') + ' - CSGOBROKER' :
    heading +
    ': ' +
    (ru
      ? list.length
        ? 'цены и стикер-крафты'
        : 'цены по износу'
      : list.length
        ? 'Prices and Sticker Crafts'
        : 'Prices by Wear') +
    ' - CSGOBROKER';
  const charm=page.kind==='charm';
  const isCase = page.kind === 'case';
  const desc = isCase ? (ru
    ? 'Сравните цены на ' + name + ' в CS2. Посмотрите историю цен, предложения торговых площадок и скины из этого кейса.'
    : 'Compare ' + name + ' prices across CS2 marketplaces, check price history and explore the skins in this case.')
    : charm ? (ru ? 'Сравните цены на '+name+' в CS2. История цен, предложения площадок и другие брелоки коллекции '+charmSets.get(page.weapon).title+'.' : 'Compare prices for '+name+' in CS2. View price history, marketplace offers and other charms from '+charmSets.get(page.weapon).title+'.') : page.kind==='agent' ? (ru ? 'Сравните цены на агента '+name+' в CS2. История цен, предложения площадок и другие агенты.' : 'Compare CS2 agent prices for '+name+'. View price history, marketplace offers and related agents.') : sticker ? (ru ? 'Сравните цены на '+name+' и Sticker Slab в CS2. История цен, предложения площадок и похожие наклейки.' : 'Compare '+name+' and Sticker Slab prices in CS2. Explore price history, marketplace offers and related stickers.') : noWear
    ? (ru ? `Сравните цены на ${name} в CS2 на разных площадках. Посмотрите историю цен, предложения StatTrak™ и похожие ножи.`
          : `Compare ${name} prices across CS2 marketplaces. Explore price history, StatTrak™ offers and similar knives.`)
    : ru
    ? `Сравните цены на ${name} в CS2 по степени износа и площадкам. Посмотрите историю цен, диапазон Float${list.length ? ', стикер-крафты' : ''} и похожие скины.`
    : `Compare ${name} prices in CS2 by wear and marketplace. Explore price history, the float range${list.length ? ', sticker crafts' : ''} and similar skins.`;
  const head = skinHead(lang,title,desc,heading,item.image);
  const [low, high] = (page.float ?? [0,1]).map((n) => Number((n * 100).toFixed(4)));
  if (!(low >= 0 && low < high && high <= 100)) throw Error('Invalid wear range: ' + page.slug);
  const available = noWear ? [] : wears.filter((v) => v[3] < high && v[4] > low);
  // Knives and stickers have fixed editions even if a market has no offers today.
  const editions = sticker ? ['Sticker', 'Sticker Slab']
    : knifeModels.has(page.weapon) ? [ru ? 'Обычная' : 'Normal', 'StatTrak™'] : [];
  const versions = editions.length ? '<div class="rd-versions">' + editions.map((label, i) =>
    `<button type="button" data-version="${i}"${i ? '' : ' class="active"'} aria-pressed="${!i}">${label}</button>`
  ).join('') + '</div>' : '';

  const agent=page.kind==='agent';
  const fallback=sticker?'items-type/sticker-capsules':agent?'items/agents':'items';
  const section=isCase?['cases/'+page.slug]:charm?['charms/'+page.weapon]:sticker?['stickers/'+page.weapon,'tournament-stickers/'+page.weapon]:agent?['items/agents']:['items/'+page.weapon];
  const target=prefix+'/topic/'+(section.find(x=>exists(prefix+'/topic/'+x+'.html'))||fallback);
  const similar = similarSkins(catalog, page.id)
    .map(
      ({
        id,
        item: s,
      }) => `<div class="skin ${s.class}" skin-id="${esc(id)}" weapon="${page.weapon}" tabindex="0" role="button" aria-label="${esc(s.name)}">
 <img class="imported" src="${s.image}" alt="${esc(s.name)}" draggable="false" loading="lazy">
 <div class="skin-desc-name">${esc(s.name)}</div><div class="skin-price-info"></div>
</div>`,
    )
    .join('\n');
  const fields = {
    GRADIENT: [
      '#151515 0 ' + low + '%',
      ...available.map(
        ([code, , , min, max]) =>
          'var(--' + code + ') ' + Math.max(low, min) + '% ' + Math.min(high, max) + '%',
      ),
      '#151515 ' + high + '% 100%',
    ].join(', '),
    NAME: name,
    FROM: ru ? 'от' : 'from',
    MIN_LABEL: ru ? 'Минимальная цена' : 'Lowest price',
    VERSIONS: versions,
    CAPTION: itemCaption(loc.name,page.kind),
    SLAB_CAPTION: sticker ? '<template data-slab-caption>'+itemCaption(loc.slabName,'sticker')+'</template>' : '',
    MARKET: market,
    GUN: gun,
    WEAPON: page.weapon,
    DESCRIPTION: esc(loc.description) + (loc.flavor ? '<br><i>' + esc(loc.flavor) + '</i>' : ''),
    IMAGE: noWear ? item.image : item['image-' + available[0][0].toLowerCase()] || item.image,
    FLOAT: page.float?.map(v => v === +v.toFixed(2) ? v.toFixed(2) : String(v)).join(' – '),
    RARITY: rarity[item.class][ru ? 0 : 1],
    CASE: originCard(item, loc, ru),
    COLORS: !item.color?.length ? '' : `<div class="rd-line"><small>${ru ? 'Цвета' : 'Colors'}</small><div class="skin-color-info" style="display:flex;opacity:1">${item.color
      .map((c) => {
        const id = c.toLowerCase(),
          label = esc(ru ? palette[id] || c : c);
        return `<a class="skin-color ${id}" href="${prefix}/topic/skins/${id}-skins" title="${label}" aria-label="${label}"></a>`;
      })
      .join('')}</div></div>`,
    OWNERS: `<script type="application/json" data-skin-owners="${market}">${JSON.stringify(owners.get(item.name)).replace(/</g, '\\u003c')}</script>`,
    WEARS: available
      .map(
        ([code, russian, english, min, max], i) =>
          `<button class="wear" data-wear="${i}" data-name="${english}" data-image="${item['image-' + code.toLowerCase()] || item.image}" data-from="${Math.max(low, min)}" data-to="${Math.min(high, max)}" disabled><span>${code}</span>${ru ? russian : english}<strong>—</strong></button>`,
      )
      .join('\n'),
    CRAFTS: craftSection(list, ru, loc.name, gun),
    SIMILAR: similar,
  };
  let markup = template.replace('href="/topic/items/', `href="${prefix}/topic/items/`);
  if (noWear) {
    // Stickers keep the description next to the Slab selector. A vanilla knife
    // needs just the edition controls above the offers, without an empty column.
    const stickerPanel = '<section class="rd-box rd-prices">{{VERSIONS}}' +
      '<p class="rd-sticker-description">{{DESCRIPTION}}</p></section>';
    markup = markup.replace(/ *<div class="rd-line"><small>Диапазон Float[^\n]+\n/, '')
      .replace(/<section class="rd-box rd-prices"[\s\S]*?<\/section>/, sticker ? stickerPanel : '');
    if (!sticker && versions) markup = markup.replace('<div id="offers">', '{{VERSIONS}}<div id="offers">');
  }
  if (isCase) {
    const release = new Date(page.released).toLocaleDateString(ru ? 'ru-RU' : 'en-US', {
      timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric',
    });
    fields.CAPTION = name + '<span class="rd-name-detail">' + (ru ? 'Оружейный кейс' : 'Weapon case') + '</span>';
    fields.CASE = '<a class="rd-link" href="' + target + '"><img src="' + item.image + '" alt=""><span>' +
      (ru ? 'Содержимое кейса' : 'Case contents') + '</span></a>';
    fields.DESCRIPTION = caseDescription(page, ru, esc);
    fields.RARITY = '<time datetime="' + page.released + '">' + release + '</time>';
    markup = markup.replace('data-weapon="{{WEAPON}}"', 'data-weapon="cases" data-case="1"')
      .replace('<small>Редкость</small><span class="rd-rarity">', '<small>' + (ru ? 'Дата выхода' : 'Release date') + '</small><span>')
      .replace('Похожие скины', ru ? 'Другие кейсы' : 'Other cases')
      .replace('Все скины {{GUN}}', ru ? 'Все кейсы' : 'All cases')
      .replace(prefix + '/topic/items/{{WEAPON}}', prefix + '/topic/items-type/cases');
  }
  if(agent || charm){
    fields.CASE = '<a class="rd-link" href="'+target+'.html"><img src="/img/icons/gamemodes/agents.webp" alt=""><span>'+(ru?"Все Агенты":"All Agents")+'</span></a>';
    fields.RARITY=({blue:['Особый','Distinguished'],purple:['Исключительный','Exceptional'],pink:['Превосходный','Superior'],red:['Мастер','Master']})[item.class][ru?0:1];
    if(charm){
      const set=charmSets.get(page.weapon);
      fields.CASE='<a class="rd-link" href="'+target+'.html"><img src="'+set.img+'" alt=""><span>'+esc(set.title)+'<small>'+(ru?'Коллекция брелоков':'Charm Collection')+'</small></span></a>';
      fields.RARITY=({blue:['Высшего класса','High Grade'],purple:['Примечательный','Remarkable'],pink:['Экзотический','Exotic'],red:['Экстраординарный','Extraordinary']})[item.class][ru?0:1];
    }
    markup=markup.replace('data-weapon="{{WEAPON}}"',charm?'data-weapon="charms" data-charm="1"':'data-weapon="agents" data-agent="1"')
      .replace('Похожие скины',charm?(ru?'Другие брелоки':'Other charms'):(ru?'Другие агенты':'Other agents'))
      .replace('Все скины {{GUN}}',charm?(ru?'Вся коллекция':'Full collection'):(ru?'Все агенты':'All agents'));
  }
  markup=markup.replace(prefix+'/topic/items/{{WEAPON}}',target);
  if(sticker){
    const slab = esc(page.en.slabName);
    const capsule=target;
    fields.CASE=sources(page.weapon,page.id,item).map(info=>{
      const href=prefix+'/topic/'+info.href;
      const active=info.href&&exists(href+'.html');
      const image=info.img&&exists(info.img)?'<img src="'+info.img+'" alt="">':'';
      const label=info.kind==='event'?'':info.kind==='autograph'?(ru?'Капсула с автографами':'Autograph Capsule')
        :target.includes('tournament-stickers/')?(ru?'Капсула с наклейками команд':'Sticker Capsule'):(ru?'Капсула с наклейками':'Sticker Capsule');
      const inside=image+'<span>'+esc(info.title)+(label?'<small>'+label+'</small>':'')+'</span>';
      return active?'<a class="rd-link" href="'+href+'">'+inside+'</a>':'<div class="rd-link rd-source-info">'+inside+'</div>';
    }).join('');
    fields.RARITY=({blue:['Высшего класса','High Grade'],purple:['Примечательная','Remarkable'],pink:['Экзотическая','Exotic'],red:['Экстраординарная','Extraordinary']})[item.class][ru?0:1];


    fields.OWNERS = [page.en.name,page.en.slabName].map(n =>
      `<script type="application/json" data-skin-owners="${esc(n)}">${JSON.stringify(owners.get(n)||[]).replace(/</g,'\\u003c')}</script>`).join('\n');
    fields.DESCRIPTION = `<span>${esc(loc.description)}</span><span hidden>${esc(loc.slabDescription)}</span>`;
    markup = markup.replace('data-weapon="{{WEAPON}}"', `data-weapon="${page.catalog?'group-'+page.weapon:page.slug.slice(8)}" data-sticker="${slab}" data-slab-image="${item['image-slab']||''}" data-slab-title="${esc(loc.slabName)}"`)
      .replace(/<section class="rd-box"><h2>Описание<\/h2><p>{{DESCRIPTION}}<\/p><\/section>/, '')
      .replace('Похожие скины',ru?'Похожие наклейки':'Similar stickers')
      .replace('Все скины {{GUN}}',ru?'Все наклейки':'All stickers')
      .replace(prefix+'/topic/items/{{WEAPON}}',capsule);
  }
  if (!ru)
    for (const [key, value] of Object.entries(translations).sort(([a], [b]) => b.length - a.length))
      markup = markup.replaceAll(key, value);
  const [profile, main] = markup.replace(/{{(\w+)}}/g, (_, key) => fields[key]).split('<!-- MAIN -->');
  if (!shell.includes('<div class="topic-nav-box">')) {
    shell = shell.replace(/(\s*<\/div>\s*<\/div>\s*<div class="topicpage">)/, '<div class="topic-nav-box"></div>$1');
  }
  const start = shell.indexOf('<body>'),
    left = shell.indexOf('<div class="item-topic-grandbox">', start);
  const nav = shell.indexOf('<div class="topic-nav-box">', left),
    grid = shell.indexOf('<div class="box-skins solo">', nav),
    end = shell.indexOf('<div class="slider-container">', grid);
  if (!(start > 0 && left > start && nav > left && grid > nav && end > grid))
    throw Error('Unexpected item layout');
  const body = shell
    .slice(start + 6, left)
    .replace(/href="[^"]+" class="singlemod-select back-button"/, 'href="'+target+'" class="singlemod-select back-button"')
    .replace(/<h1 id="PageTitle">.*?<\/h1>/, `<h1 id="PageTitle">${heading}</h1>`)
    .replace(/<a [^>]*class="lang-switch[^>]+>/g, (tag) =>
      tag.replace(/href="[^"]+"/, `href="${ru ? '' : '/ru'}${url}"`),
    )
    .replace(/class="(sitepage [^"]*topic items)"/, 'class="$1 skins" data-no-preview="1"');
  const content = similar ? main : main.replace('id="rd-similar"','id="rd-similar" hidden');
  const output = head + body + profile + shell.slice(nav, grid) + content + '\n</div>\n' + shell.slice(end);
  if (/{{|undefined|rd-craft-test/.test(output) || !output.includes('class="rd-profile"'))
    throw Error('Invalid output ' + url);
  const pageHtml = meta.prepareTopicPage(output,prefix+url,['en','ru']);
  if(pageHtml.split('</head>')[0].includes('/red-skins') || pageHtml.includes('example-red.png'))throw Error('Reference URL leaked');
  return pageHtml;
}

const cache=new Map(),excluded=new Set();
function exists(url){if(!cache.has(url))cache.set(url,fs.existsSync(url.slice(1)));return cache.get(url)}
for(const cat of catalogs.values())for(const item of Object.values(cat))if(item.image&&!exists(item.image))excluded.add(item.image);
const shells=new Map();
function commonShell(prefix){
 if(shells.has(prefix))return shells.get(prefix);
 const {html,js,name}=navigation.buildShell(read(prefix+'topic/items/ak-47.html'),prefix?'ru':'en');
 const file=base+name;
 if(!fs.existsSync(file)||read(file)!==js)fs.writeFileSync(file,js);
 shells.set(prefix,html);return html;
}
for (const weapon of new Set(pages.map((p) => p.weapon))) {
  const catalog = catalogs.get(weapon);
  for (const lang of ['en', 'ru']) {
    const prefix = lang === 'ru' ? 'ru/' : '';

    const shell = commonShell(prefix);
    for (const p of pages.filter((p) => p.weapon === weapon)) {
      const html = build(p, lang, catalog, shell);
      if (!p.catalog && lang === 'en' && /[а-яё]/i.test(html.split('<main class="rd"')[1].split('</main>')[0]))
        throw Error('Check English translation: ' + p.slug);
      save(prefix + 'topic/skin/' + p.slug + '.html', html);
    }
  }
}
function save(file, html) {
  const previous=fs.existsSync(file)?read(file):'';
  html=schema.renderSkinSchema(file,html,previous);
  if(previous===html)return;
  fs.mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true });
  fs.writeFileSync(file, html);
  console.log('Updated', file);
}

// Keep the client index small. Only link pages built in both languages.
const routes = Object.create(null);
for (const { weapon, id, slug } of allPages) {
  const path = 'topic/skin/' + slug + '.html';
  if (!fs.existsSync(path) || !fs.existsSync('ru/' + path)) continue;
  (routes[weapon] ??= Object.create(null))[id] = slug;
}
for (const [weapon, entries] of Object.entries(routes)) {
  if (entries['Rust Coat'] && json(base + 'skins-list/' + weapon + '.json')['Rust Coat BS'])
    entries['Rust Coat BS'] = entries['Rust Coat'];
}
for(const [weapon,items] of Object.entries(imported.aliases)){
 for(const [id,slug] of Object.entries(items))if(fs.existsSync('topic/skin/'+slug+'.html')&&fs.existsSync('ru/topic/skin/'+slug+'.html'))(routes[weapon]??={})[id]=slug;
}
const indexFile = base + 'skin-page-index.json';
const indexData = JSON.stringify(routes) + '\n';
if (!fs.existsSync(indexFile) || read(indexFile) !== indexData) fs.writeFileSync(indexFile, indexData);
