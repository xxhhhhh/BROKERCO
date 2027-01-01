// The EN and RU catalog share the same static layout, data and client controls.
const { existsSync } = require("node:fs");
const path = require("node:path");
const icon = require("./wiki-icons.cjs");
function language(isRu) {
  const locale = isRu ? "ru-RU" : "en-US";
  const count = new Intl.NumberFormat(locale);
  const money = new Intl.NumberFormat(locale, {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const units = new Intl.PluralRules(locale);
  const words = isRu ? {
    item: {one:"предмет", few:"предмета", many:"предметов"},
    player: {one:"игрок", few:"игрока", many:"игроков"},
    inventory: {one:"инвентарь", few:"инвентаря", many:"инвентарей"},
  } : {
    item: {one:"item", other:"items"},
    player: {one:"player", other:"players"},
    inventory: {one:"inventory", other:"inventories"},
  };
  return {
    isRu, count, prefix: isRu ? "/ru" : "",
    text: (ru, en) => isRu ? ru : en,
    usd: amount => "$" + money.format(amount),
    noun: (key, n) => words[key][units.select(n)],
  };
}

const escape = s => String(s ?? "").replaceAll("&", "&amp;").replaceAll('"', "&quot;")
  .replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function title(prefix, iconName, heading, href, more) {
  return `<div class="wh-head"><h2>${icon(iconName)}${heading}</h2><a href="${prefix}/topic/${href}">${more} ${icon("arrow")}</a></div>`;
}

// Inventory HTML already includes the exact exterior, edition, phase and quote.
// Merge only identical listings. Preserve the unit price order from the generator.
function preview(player, limit, index, parse, lang) {
  const {prefix, text, count, usd} = lang;
  const rows = new Map();
  let priced = 0, listed = 0;
  for (const {html, price} of player.cards) {
    const amount = Number(html.match(/class="skin-amount">(\d+)/)?.[1]) || 1;
    listed += amount;
    if (!(price > 0)) continue;
    priced += amount;
    const name = parse.decode(html.match(/class="skin-desc-name">([^<]+)/)?.[1]).trim();
    if (!name) continue;
    const duplicate = rows.get(name);
    if (duplicate) {
      duplicate.amount += amount;
      continue;
    }
    if (rows.size >= limit) continue;
    const img = parse.attr(html.match(/<img\b[^>]*>/)?.[0] || "", "src");
    if (!img) continue;
    const attrs = html.slice(0, html.indexOf(">"));
    const weapon = parse.attr(attrs, "weapon");
    const id = parse.decode(parse.attr(attrs, "skin-id"));
    const slug = index?.[weapon]?.[id];
    const href = typeof slug === "string" ? prefix + "/topic/skin/" + slug : player.href;
    rows.set(name, {img, amount, price, href});
  }
  const tiles = Array.from(rows, ([name, item]) => {
    const total = item.amount > 1 ? `<small>×${item.amount}</small>` : "";
    const label = escape(name);
    return `<a class="wh-item" href="${escape(item.href)}" title="${label} · ${usd(item.price)}">
      <img src="${escape(parse.decode(item.img))}" alt="${label}" draggable="false">${total}<span>${usd(item.price)}</span>
    </a>`;
  });
  const n = player.total || listed;
  const noun = lang.noun("item", n);
  const updated = player.updatedAt?.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  const stamp = updated ? `<time datetime="${updated[0].slice(0,10)}">${text(`Обновлён ${updated[3]}.${updated[2]}.${updated[1]}`, `Updated ${updated[0].slice(0,10)}`)}</time>` : "";
  const status = player.statusMeta;
  const logo = status?.src && status.wrapperClassName === "player-status"
    ? `<img class="wh-team-mark" src="${escape(status.src)}" alt="${escape(status.alt)}" title="${escape(status.alt)}" draggable="false">`
    : "";
  return `<a class="wh-portrait" href="${player.href}" data-home-player-link aria-label="${text("Инвентарь " + escape(player.nickname), escape(player.nickname) + '’s inventory')}">
    ${logo}
    <img data-home-player-main-image src="${player.image}" alt="" draggable="false">
  </a>
  <div class="wh-info">
    <div class="wh-summary">
      <div>
        <h3><a href="${player.href}">${text("Инвентарь ", "")}<strong>${escape(player.nickname)}${text("", "’s")}</strong>${text("", " inventory")}${icon("open")}</a></h3>
        <div class="wh-note">${count.format(n)} ${noun} ${stamp}</div>
      </div>
      <a class="wh-estimate notupdt" href="#wiki-valuation" title="${text("Как считается стоимость инвентаря", "How inventory value is calculated")}">
        <b>${usd(player.cents / 100)}</b><span>${text("Оценено", "Priced")} ${count.format(priced)} ${text("из", "of")} ${count.format(n)} ${icon("info")}</span>
      </a>
    </div>
    <div class="wh-grid" aria-label="${text("Самые дорогие предметы", "Most valuable items")}">${tiles.join("\n")}</div>
  </div>`;
}

function inventories(players, limit, index, parse, lang) {
  const {prefix, text} = lang;
  const lead = players[0].slug;
  const bodies = players.map(player => preview(player, limit, index, parse, lang));
  const buttons = players.map((player, i) =>
    `<a class="wh-pick${i ? "" : " active"}" href="${player.href}" data-player-slug="${player.slug}" data-player-nickname="${escape(player.nickname)}" data-player-image="${player.image}" aria-current="${!i}">
      <small>${i + 1}</small><span>${escape(player.nickname)}</span>
    </a>`);
  const templates = bodies.map((body, i) => `<template class="topic-home-player-inventory" data-player-slug="${players[i].slug}">${body}</template>`);
  return `<section class="wh-panel wh-players" data-home-player-box data-player-slug="${lead}">
    ${title(prefix, "trophy", text("Самые дорогие инвентари", "Most valuable inventories"), "players/inventories", text("Все игроки", "All players"))}
    <div class="wh-active" data-home-inventory-showcase data-player-slug="${lead}">
      <div class="wh-profile" data-home-profile>${bodies[0]}</div>
      ${templates.join("\n")}
    </div>
    <div class="wh-picks" role="group" aria-label="${text("Игроки по стоимости инвентаря", "Players by inventory value")}">${buttons.join("\n")}</div>
  </section>`;
}

function craftPanel(blocks, parse, root, offers, lang) {
  const {prefix, text, usd} = lang;
  const slides = blocks.map(block => {
    const href = parse.attr(block.split(">")[0], "href").replace(/^\/(?:ru\/)?topic\//, prefix + "/topic/");
    const images = Array.from(block.matchAll(/<img\b[^>]*>/gi), m => ({
      src: escape(parse.decode(parse.attr(m[0], "src"))),
      name: escape(parse.decode(parse.attr(m[0], "alt"))),
    }));
    const hero = images.shift();
    if (hero?.src.endsWith("/craft-mini.png")) {
      const full = hero.src.replace(/craft-mini\.png$/, "craft.png");
      if (existsSync(path.join(root, full))) hero.src = full;
    }
    const weapon = parse.decode(block.match(/class="craft-name">([^<]+)/)?.[1]).trim();
    const price = Number(block.match(/class="[^"]*craft-sticker-total[^"]*">\s*([\d.]+)/)?.[1]);
    const skin = offers.get(weapon);
    const total = price > 0 && skin ? (skin.cents + Math.round(price * 100)) / 100 : null;
    return {href, hero, images, weapon: escape(weapon), price, total};
  }).filter(c => c.href && c.hero?.src);
  if (!slides.length) return "";
  const controls = slides.map(({hero}, i) =>
    `<button type="button" class="wh-dot${i ? "" : " active"}" data-home-craft-switch="${i}" aria-label="${text("Крафт", "Craft")} ${hero.name}" aria-pressed="${!i}"></button>`);
  const cards = slides.map(({href,hero,images,weapon,price,total}, i) => {
    const stickers = images.map(({src,name}) => `<img src="${src}" alt="${name}" title="${name}" data-home-item>`);
    const cost = price > 0 ? `<div class="wh-cost">
      <span>${text("Наклейки", "Stickers")} <b>${usd(price)}</b></span>
      ${total ? `<span>${text("Сборка от", "Total from")} <b>${usd(total)}</b></span>` : ""}
    </div>` : "";
    return `<a href="${escape(href)}" class="topic-home-craft-slide wh-craft${i ? "" : " visible"}" data-home-craft-index="${i}"${i ? " hidden" : ""}>
      <div class="wh-gun"><img data-craft-image src="${hero.src}"${i ? ' fetchpriority="low"' : ""} alt="${hero.name}"></div>
      <h3 data-craft-name>${weapon} <span>${hero.name}</span></h3>
      <div class="wh-recipe"><div>${stickers.join("")}</div>${cost}</div>
    </a>`;
  });
  return `<section class="wh-panel wh-crafts" data-home-crafts-block>
    ${title(prefix, "sticker", text("Стикер-крафты", "Sticker crafts"), "sticker-crafts", text("Все крафты", "All crafts"))}
    ${cards.join("\n")}
    <div class="wh-dots">${controls.join("")}</div>
    <button class="wh-step wh-back" type="button" data-craft-step="-1" aria-label="${text("Предыдущий крафт", "Previous craft")}">${icon("arrow")}</button>
    <button class="wh-step wh-next" type="button" data-craft-step="1" aria-label="${text("Следующий крафт", "Next craft")}">${icon("arrow")}</button>
  </section>`;
}

// Only weapon and character illustrations are curated. Release-based categories
// get their current cover from the corresponding JSON catalog.
const art = {
  knives:["Ножи", "Knives", "knives/butterfly-fade"], gloves:["Перчатки", "Gloves", "gloves/vice"],
  rifles:["Винтовки", "Rifles", "ak-47/wild-lotus"], "sniper-rifles":["Снайперские винтовки", "Sniper rifles", "awp/dragon-lore"],
  pistols:["Пистолеты", "Pistols", "glock-18/vogue"], smgs:["Пистолеты-пулемёты", "SMGs", "mp9/starlight-protector"],
  shotguns:["Дробовики", "Shotguns", "mag-7/justice"], machineguns:["Пулемёты", "Machine guns", "negev/power-loader"],
  agents:["Агенты", "Agents", "agents/the-professionals/number-k"], pets:["Питомцы", "Pets", "pets/pet-chick"],
  cases:["Кейсы", "Cases"], collections:["Коллекции", "Collections"], charms:["Брелоки", "Charms"],
  "tournament-stickers":["Турнирные наклейки", "Tournament stickers"],
  "sticker-capsules":["Капсулы с наклейками", "Sticker capsules"],
  "autograph-capsules":["Капсулы с автографами", "Autograph capsules"],
};
const palettes = require("./wiki-colors.cjs");

// Each finish has one link, shared by its price bracket and the overall top.
async function popularSkins(root, offers, getWeapon, index, sampleSize, lang) {
  const {prefix, text, count, usd} = lang;
  const bands = [
    {key:"all", label:text("Все", "All")},
    {key:"mid", label:"$10–50", min:1000, end:5000},
    {key:"high", label:"$50–200", min:5000, end:20000},
    {key:"premium", label:"$200+", min:20000, end:Infinity},
    {key:"knives", label:text("Ножи", "Knives")},
  ];
  const limit = 6;
  const sizes = new Map(bands.map(({key}) => [key, 0]));
  const rows = [...offers.values()].filter(item => item.owners)
    .sort((a,b) => b.owners - a.owners || a.weapon.localeCompare(b.weapon,"en") || a.id.localeCompare(b.id,"en"));
  const cards = [];
  for (const {weapon, key, id, knife, owners, cents} of rows) {
    const slug = index?.[key]?.[id];
    if (!/^[a-z0-9-]+$/.test(key) || !slug || !/^[a-z0-9-]+$/.test(slug)) continue;
    const budget = bands.find(({min, end}) => min !== undefined && cents >= min && cents < end);
    const groups = ["all", knife ? "knives" : budget?.key];
    const show = groups.filter(name => name && sizes.get(name) < limit);
    if (!show.length) continue;
    const skin = (await getWeapon(key))[id];
    if (!skin?.image || !existsSync(path.join(root, skin.image)) ||
        !existsSync(path.join(root, prefix, "topic/skin", slug + ".html"))) continue;
    show.forEach(name => sizes.set(name, sizes.get(name) + 1));
    const noun = lang.noun("player", owners);
    const selected = show.includes("all");
    cards.push(`<a class="wh-finish" href="${prefix}/topic/skin/${slug}" data-bands="${show.join(" ")}"${selected ? "" : " hidden"}>
      <div class="wh-stats">
        <span role="img" aria-label="${owners} ${noun}" title="${owners} ${noun} ${text("в каталоге", "in the catalog")}">${icon("people")}${owners}</span>
        <b>${text("от", "from")} ${usd(cents / 100)}</b>
      </div>
      <img src="${escape(skin.image)}" alt="" loading="lazy" decoding="async">
      <div class="wh-caption"><strong${id.length > 16 ? ' class="wh-long"' : ""}>${escape(id)}</strong><span>${escape(weapon)}</span></div>
    </a>`);
    if (bands.every(({key}) => sizes.get(key) === limit)) break;
  }
  if (!cards.length) return "";
  const inventoryNoun = lang.noun("inventory", sampleSize);
  const method = text("Как составлена подборка", "How the rankings work");
  const buttons = bands.filter(({key}) => sizes.get(key)).map(({key, label}) =>
    `<button type="button" aria-pressed="${key === "all"}" data-budget="${key}">${label}</button>`);
  return `<section class="wh-section wh-popular">
    <div class="wh-head">
      <div class="wh-label">
        <h2>${icon("people")}${text("Популярные скины у игроков", "Popular skins in player inventories")}</h2>
        <a href="#wiki-popularity" class="wh-method notupdt" aria-label="${count.format(sampleSize)} ${inventoryNoun}. ${method}" title="${method}">
          <span>${count.format(sampleSize)} ${inventoryNoun}</span>${icon("info")}
        </a>
      </div>
      <div class="wh-budgets" role="group" aria-label="${text("Подборки скинов", "Skin rankings")}" hidden>${buttons.join("\n")}</div>
    </div>
    <div class="wh-finishes">${cards.join("\n")}</div>
  </section>`;
}

function catalog(nav, popular, covers, lang) {
  const {prefix, text} = lang;
  const tiles = nav.filter(x => /^\/topic\/items(?:-type)?\//.test(x.href)).map(x => {
    const key = x.href.split("/").pop();
    const [ru, en, picture] = art[key] || [x["data-title-ru"] || x.alt, x.alt];
    const label = text(ru, en);
    const src = picture ? `/img/skins/${picture}.webp` : covers[key] || x.img;
    return `<a href="${prefix}${escape(x.href)}"><img src="${escape(src)}" alt="" loading="lazy" decoding="async"><span>${escape(label)}</span></a>`;
  });
  const colors = palettes.map(([slug,label,tint,img]) =>
    `<a href="${prefix}/topic/skins/${slug}-skins" style="--tint:${tint}"><img src="/img/skins/${img}.webp" alt="" loading="lazy" decoding="async"><span>${text(label, slug === "golden" ? "Gold" : slug[0].toUpperCase() + slug.slice(1))}</span></a>`);
  return `<section class="wh-section">
    ${title(prefix, "grid", text("Оружие и предметы CS2", "CS2 weapons and items"), "items", text("Все предметы", "All items"))}
    <div class="wh-categories">${tiles.join("\n")}</div>
  </section>
  ${popular}
  <section class="wh-section">
    ${title(prefix, "palette", text("Скины по цвету", "Skins by color"), "skins", text("Все цвета", "All colors"))}
    <div class="wh-colors">${colors.join("\n")}</div>
  </section>`;
}

function help({text}, sampleSize, popular) {
  const sections = [
    {
      id: "wiki-valuation",
      title: text("Как считается стоимость инвентаря?", "How is inventory value calculated?"),
      body: text(
        `Для каждого предмета берём минимальную цену с учётом износа и версии скина. Если у игрока три одинаковых скина, на карточке стоит ×3 и в сумму входят все три. Предметы без известной цены пропускаем. Под суммой видно, сколько предметов удалось оценить.`,
        `We use the lowest price we have for each item’s wear and edition. A tile marked ×3 means the player owns three copies and all three count toward the total. We leave out items without a price. The line below the total shows how many items we could price.`
      ),
    },
    {
      title: text("Как игроки попадают в топ?", "How are inventories ranked?"),
      body: text(
        `Сравниваем открытые <a href="/ru/topic/players/inventories">инвентари игроков</a> из нашего каталога и показываем самые дорогие из них. Дата рядом с ником относится к составу инвентаря. Цены обновляются отдельно, поэтому место игрока может измениться, даже если набор предметов остался прежним.`,
        `We rank public <a href="/topic/players/inventories">player inventories</a> in our catalog by their estimated value. The date by the player’s name shows when we last updated the item list. A change in market prices alone can move a player up or down the list.`
      ),
    },
    {
      title: text("Где посмотреть цену скина с нужным износом?", "How do I check prices for a specific wear?"),
      body: text(
        `Выберите оружие, например <a href="/ru/topic/items/ak-47">AK-47</a>, и откройте скин. На странице <a href="/ru/topic/skin/ak47-redline">AK-47 | Redline</a> можно выбрать степень износа, сравнить предложения площадок и посмотреть историю цен.`,
        `Pick a weapon such as the <a href="/topic/items/ak-47">AK-47</a> and open a skin. On the <a href="/topic/skin/ak47-redline">AK-47 | Redline</a> page, choose a wear level to compare marketplace offers and check price history.`
      ),
    },
    {
      title: text("Что входит в стоимость стикер-крафта?", "What does a sticker craft cost?"),
      body: text(
        `Если скин уже есть, смотрите строку «Наклейки». В ней указана цена всех наклеек с учётом повторов. Если собираете крафт с нуля, смотрите «Сборка от». К стоимости наклеек мы прибавляем минимальную цену обычного скина среди всех степеней износа. В <a href="/ru/topic/sticker-crafts">каталоге крафтов</a> можно посмотреть расположение наклеек.`,
        `If you own the skin, use the Stickers price. It covers every sticker, including duplicates. Total from adds the lowest listed price of the standard skin across all wear levels. Open the <a href="/topic/sticker-crafts">craft catalog</a> to see where each sticker goes.`
      ),
    },
    popular && {
      id: "wiki-popularity",
      title: text("Как мы выбираем популярные скины?", "How do you rank popular skins?"),
      body: text(
        `Открытых инвентарей в выборке — ${sampleSize}. Число рядом со значком игроков показывает, сколько человек владеют скином. Если у игрока несколько копий с разным износом, StatTrak™ или сувенирная версия, он учитывается один раз.</p><p>Показываем до шести самых популярных скинов в каждой подборке. Ценовые диапазоны относятся к огнестрельному оружию. Для них берём минимальную актуальную цену обычной версии. Ножи можно сравнить в отдельной вкладке, где каждая фаза Doppler учитывается отдельно.`,
        `We checked ${sampleSize} public inventories. The number beside the players icon tells you how many people own the skin. Each player counts once, even if they have multiple copies, wear levels, StatTrak™ or Souvenir editions.</p><p>Each list shows up to six of the most widely owned skins. The price ranges group gun skins by the lowest current price of the standard edition. The Knives tab ranks knife finishes, with a separate entry for each Doppler phase.`
      ),
    },
    {
      title: text("Как собрать инвентарь в одном цвете?", "How can I build a matching loadout?"),
      body: text(
        `Выберите оттенок в разделе <a href="/ru/topic/skins">«Скины по цвету»</a>. Например, для красного инвентаря можно сравнить <a href="/ru/topic/skins/cheapest-red-skins">недорогие скины</a> и <a href="/ru/topic/skins/best-red-skins">подборку лучших красных скинов</a> для разных видов оружия.`,
        `Start with <a href="/topic/skins">skins by color</a>. For a red loadout, compare <a href="/topic/skins/cheapest-red-skins">budget red skins</a> with <a href="/topic/skins/best-red-skins">our favorite red skins</a> for each weapon.`
      ),
    },
  ];
  return `<section class="main-guide" aria-labelledby="wiki-guide-title">
    <div class="main-guide-section main-guide-faq">
      <h2 id="wiki-guide-title">${text("Как пользоваться каталогом", "How to use the catalog")}</h2>
      <div class="main-guide-accordion faq">
        ${sections.filter(Boolean).map(({id, title, body}) => `<details class="main-guide-details"${id ? ` id="${id}"` : ""}>
          <summary>${title}</summary>
          <div class="main-guide-details-content"><p>${body}</p></div>
        </details>`).join("\n")}
      </div>
    </div>
  </section>`;
}

module.exports = async function renderWiki({
  root, isRu, players, crafts, config, index, nav, renderFilter, parse, offers, getWeapon, sampleSize, covers,
}) {
  const lang = language(isRu);
  const popular = await popularSkins(root, offers, getWeapon, index, sampleSize, lang);
  const search = `<button type="button" class="singlemod-box topic-filter-tab wh-search" data-wiki-search aria-label="${lang.text("Открыть поиск", "Open search")}" aria-keyshortcuts="/">${icon("search")}</button>`;
  return `<link rel="stylesheet" href="/code-parts/topics/wiki-home.css">
${renderFilter(search)}
<main class="wiki-home">
  <div class="wh-featured" data-topic-home-line="showcase" data-player-interval="${config.playerIntervalMs}" data-craft-interval="${config.craftIntervalMs}">
    ${inventories(players, config.inventoryLimit, index, parse, lang)}
    ${craftPanel(crafts, parse, root, offers, lang)}
  </div>
  ${catalog(nav, popular, covers, lang)}
  ${help(lang, lang.count.format(sampleSize), popular)}
</main>`;
};
