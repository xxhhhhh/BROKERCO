"use strict";

const icon = require("./wiki-icons.cjs");
const palettes = require("./wiki-colors.cjs");
const gloveCovers = {
  "bloodhound-gloves": "Bronzed", "broken-fang-gloves": "Jade",
  "driver-gloves": "Wave Chaser", "hand-wraps": "Cobalt Skulls",
  "hydra-gloves": "Emerald", "moto-gloves": "Spearmint",
  "specialist-gloves": "Blackbook", "sport-gloves": "Pandora's Box",
};

// The unfiltered view always previews the base knife. Only quick picks are curated.
const quick = ["Vanilla", "Fade", "Doppler Ruby", "Doppler Sapphire", "Gamma Doppler Emerald",
  "Tiger Tooth", "Marble Fade", "Crimson Web", "Lore"];
const short = {
  Vanilla: "Ванилла", "Doppler Ruby": "Рубин", "Doppler Sapphire": "Сапфир",
  "Doppler Black Pearl": "Чёрная жемчужина", "Gamma Doppler Emerald": "Изумруд",
};
const esc = value => String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const usd = (cents, ru = true) => "$" + (cents / 100).toLocaleString(ru ? "ru-RU" : "en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2});

function picker(key, label, options, symbol) {
  return `<div class="kc-picker">
    <button class="kc-trigger" type="button" role="combobox" aria-controls="kc-list-${key}" aria-label="${esc(label)}" aria-expanded="false">
      ${symbol ? icon(symbol) : ""}<span class="kc-current">${esc(options[0][1])}</span>${icon("down")}
    </button>
    <div class="kc-list" role="listbox" aria-label="${esc(label)}" id="kc-list-${key}" hidden></div>
    <select hidden data-kc="${key}" aria-label="${esc(label)}">${options.map(([id,text,tint]) => `<option value="${esc(id)}"${tint ? ` data-tint="${esc(tint)}"` : ""}>${esc(text)}</option>`).join("")}</select>
  </div>`;
}

function knifePanel(rows, finishes, ru) {
  const clear = ru ? "Сбросить выбор скина" : "Clear skin selection";
  const featured = rows.find(row => row.key === "butterfly-knife");
  const tiles = quick.map(id => {
    const art = featured?.variants[id] || rows.find(row => row.variants[id])?.variants[id];
    if (!art) return "";
    return `<button type="button" class="kc-tile" data-finish="${esc(id)}" aria-pressed="false" title="${esc(id)}">
      <img src="${esc(art.image)}" alt="" draggable="false" decoding="async">
      <span>${esc(finishes.get(id))}</span>
    </button>`;
  }).join("\n");
  const choices = [...finishes.entries()].sort(([id, name], [otherId, otherName]) =>
    Number(otherId === "Vanilla") - Number(id === "Vanilla") || name.localeCompare(otherName, ru ? "ru" : "en", {numeric: true}));
  return `<section class="kc-panel" aria-labelledby="kc-finishes">
    <div class="kc-head">
      <h2 id="kc-finishes">${icon("palette")}${ru ? "Скины Ножей" : "Knife skins"}</h2>
      <div class="kc-choice">
        <button type="button" class="kc-clear" aria-label="${clear}" title="${clear}" hidden></button>
        ${picker("finish", ru ? "Выбрать скин" : "Choose a skin", [["", ru ? "Любой скин" : "Any skin"], ...choices])}
      </div>
    </div>
    <div class="kc-tiles">${tiles}</div>
  </section>`;
}

const knifeGuide = `<h2 id="kc-guide">Как выбрать нож в CS2</h2>
    <div class="main-guide-accordion faq">
      <details class="main-guide-details">
        <summary>Как сравнить один скин на разных ножах?</summary>
        <div class="main-guide-details-content"><p>Выберите скин в верхнем ряду или в меню «Любой скин». Например, «Градиент» можно сравнить на <a href="/ru/topic/skin/karambit-fade">керамбите</a> и <a href="/ru/topic/skin/butterfly-knife-fade">ноже-бабочке</a>. Карточка откроет страницу выбранного скина. Чтобы снова увидеть все типы ножей, нажмите на выбранный скин ещё раз или сбросьте выбор крестиком.</p></div>
      </details>
      <details class="main-guide-details">
        <summary>Что означает цена «от»?</summary>
        <div class="main-guide-details-content"><p>На карточке типа показана Ванилла, а цена «от» относится к самому дешёвому скину этого ножа. В разделе «Все скины» у каждой расцветки своя минимальная цена с учётом всех степеней износа. Чтобы узнать цену базовой версии, выберите «Ванилла». Версии StatTrak™ в расчёт не входят.</p></div>
      </details>
      <details class="main-guide-details">
        <summary>Как найти скин по названию или цвету?</summary>
        <div class="main-guide-details-content"><p>Нажмите «Все скины» или сразу введите запрос, например «Керамбит Рубин» или «Butterfly Fade». Поиск работает на русском и английском. Выберите цвет и максимальную цену, чтобы сузить список. Например, в коричневой подборке «Пыльник» показан в состоянии «Закалённое в боях» (BS).</p></div>
      </details>
      <details class="main-guide-details">
        <summary>Почему у разных ножей разное число скинов?</summary>
        <div class="main-guide-details-content"><p>У каждого типа ножа свой набор скинов. В счётчик входят Ванилла и каждая фаза «Волн» и «Гамма-волн». Один и тот же скин с разной степенью износа учитывается один раз.</p></div>
      </details>
      <details class="main-guide-details">
        <summary>Как подобрать перчатки к ножу?</summary>
        <div class="main-guide-details-content"><p>Сначала выберите основной цвет клинка. Для рубинового ножа посмотрите <a href="/ru/topic/skins/red-skins">красные скины</a>, для сапфирового — <a href="/ru/topic/skins/blue-skins">синие</a>. В <a href="/ru/topic/items-type/gloves">каталоге перчаток</a> можно перейти к конкретной модели.</p></div>
      </details>`;

const gloveGuide = `<h2 id="kc-guide">Как выбрать перчатки в CS2</h2>
    <div class="main-guide-accordion faq">
      <details class="main-guide-details">
        <summary>Как найти перчатки под цвет ножа?</summary>
        <div class="main-guide-details-content"><p>Выберите цвет в фильтре и укажите бюджет. К рубиновому клинку можно подобрать <a href="/ru/topic/skin/specialist-gloves-crimson-kimono">«Кровавое кимоно»</a>, а к синему — <a href="/ru/topic/skin/hand-wraps-cobalt-skulls">«Синие черепа»</a>. Сравнить сами клинки можно в <a href="/ru/topic/items-type/knives">каталоге ножей</a>.</p></div>
      </details>
      <details class="main-guide-details">
        <summary>Как искать по названию из Steam?</summary>
        <div class="main-guide-details-content"><p>Введите тип или название скина на русском или английском языке. Например, запрос «Спортивные перчатки» покажет все скины этого типа, а «Vice» откроет в каталоге конкретную пару. Нажмите на карточку, чтобы посмотреть её цены по износу.</p></div>
      </details>
      <details class="main-guide-details">
        <summary>К чему относится цена «от»?</summary>
        <div class="main-guide-details-content"><p>На карточке типа показан пример скина, а цена относится к самой доступной паре этого типа. Нажмите «Все скины», чтобы увидеть минимум для каждой расцветки. В расчёт входят все степени износа, для которых есть предложения.</p></div>
      </details>
      <details class="main-guide-details">
        <summary>Почему одни перчатки встречаются в нескольких цветах?</summary>
        <div class="main-guide-details-content"><p>У скина <a href="/ru/topic/skin/sport-gloves-vice">«Порок»</a> розовые вставки и синие детали, поэтому он попадает в обе подборки. В общем списке каждая расцветка учитывается один раз независимо от износа.</p></div>
      </details>`;

// Model grids share the glove catalog controls. Only knives compare a common finish.
const firearms = {
  Pistols: {
    types: "Типы пистолетов", items: "пистолетов", guide: "Как выбрать скин для пистолета",
    question: "Как сравнить один скин на разных пистолетах?",
    answer: 'Введите «Поток информации» или Printstream. В списке появятся <a href="/ru/topic/skin/usp-s-printstream">USP-S</a> и <a href="/ru/topic/skin/desert-eagle-printstream">Desert Eagle</a>. Откройте обе карточки и сравните цены при одинаковом износе.',
    detail: "Как посмотреть все скины для Glock-18?",
    example: 'Откройте <a href="/ru/topic/items/glock-18">страницу Glock-18</a> или введите Glock в поиске. Для поиска точной расцветки добавьте её название, например Glock Fade.',
  },
  SMGs: {
    types: "Пистолеты-пулемёты", items: "пистолетов-пулемётов", guide: "Как подобрать скин для пистолета-пулемёта",
    question: "Как искать скины для MP9 и MAC-10?",
    answer: 'Введите модель целиком или без дефиса. Например, запрос MAC10 покажет все расцветки <a href="/ru/topic/items/mac-10">MAC-10</a>. Запрос MP9 Hot Rod оставит только <a href="/ru/topic/skin/mp9-hot-rod">MP9 «Хот-род»</a>.',
    detail: "Почему у MP5-SD «Подопытные крысы» есть отметка «Сувенир»?",
    example: 'Для <a href="/ru/topic/skin/mp5-sd-lab-rats">MP5-SD «Подопытные крысы»</a> доступны сувенирные экземпляры. Отметка рядом с моделью означает, что на карточке указана цена именно такой версии.',
  },
  Rifles: {
    types: "Типы винтовок", items: "винтовок", guide: "Как выбрать скин для винтовки",
    question: "Как найти конкретный скин для AK-47?",
    answer: 'Введите AK-47 и название скина на русском или английском языке. Например, AK47 Redline и AK-47 Красная линия ведут к одной карточке — <a href="/ru/topic/skin/ak47-redline">AK-47 «Красная линия»</a>.',
    detail: "Как разделить скины M4A1-S и M4A4?",
    example: 'По запросу M4 видны обе винтовки. Добавьте к запросу оставшуюся часть названия или откройте отдельные каталоги <a href="/ru/topic/items/m4a1-s">M4A1-S</a> и <a href="/ru/topic/items/m4a4">M4A4</a>.',
  },
  "Sniper Rifles": {
    types: "Снайперские винтовки", items: "снайперских винтовок", guide: "Как подобрать скин для снайперской винтовки",
    question: "Как сравнить скины AWP в пределах бюджета?",
    answer: 'Введите AWP, установите максимальную цену и выберите «Сначала дешевле». В выдаче останутся скины <a href="/ru/topic/items/awp">AWP</a>, у которых хотя бы одна степень износа укладывается в бюджет.',
    detail: "Как найти скин для SSG 08 по английскому названию?",
    example: 'Поиск понимает написание SSG 08 и SSG08. Например, введите Blood in the Water, чтобы открыть <a href="/ru/topic/skin/ssg-08-blood-in-the-water">SSG 08 «Кровь в воде»</a>.',
  },
  Shotguns: {
    types: "Типы дробовиков", items: "дробовиков", guide: "Как выбрать скин для дробовика",
    question: "Как посмотреть скины для обреза?",
    answer: 'Введите «Обрез» или Sawed-Off в поиске. Можно сразу открыть <a href="/ru/topic/items/sawed-off">каталог обреза</a>. Для других дробовиков используйте названия Nova, MAG-7 и XM1014.',
    detail: "Почему у некоторых скинов в подборке по цвету стоит BS?",
    example: 'У скина «Пыльник» оттенок зависит от износа. В коричневой подборке, например, показан <a href="/ru/topic/skin/nova-rust-coat#wear-bs">Nova «Пыльник»</a> в состоянии «Закалённое в боях» (Battle-Scarred). Цена относится к этому состоянию.',
  },
  Machineguns: {
    types: "Типы пулемётов", items: "пулемётов", guide: "Как сравнить скины пулемётов",
    question: "Как посмотреть скины M249 и «Негева» вместе?",
    answer: 'Нажмите «Все скины», выберите цвет и укажите бюджет. В одном списке можно сравнить обе модели. Для просмотра одной из них откройте <a href="/ru/topic/items/m249">M249</a> или <a href="/ru/topic/items/negev">«Негев»</a>.',
    detail: "Как найти «Мьёльнир» без специальных символов?",
    example: 'Введите Mjolnir или Мьельнир. Поиск найдёт <a href="/ru/topic/skin/negev-mjolnir">«Негев» | «Мьёльнир»</a> и по оригинальному названию Mjölnir.',
  },
};

const englishFirearms = {
  Pistols: {
    types: "Pistol types", items: "pistols", guide: "Choosing a CS2 pistol skin",
    question: "Can I compare the same finish on different pistols?",
    answer: 'Search for Printstream to see the <a href="/topic/skin/usp-s-printstream">USP-S</a> and <a href="/topic/skin/desert-eagle-printstream">Desert Eagle</a> versions. Open both skin pages and select the same wear level to compare prices.',
    detail: "How do I find every Glock-18 skin?",
    example: 'Open the <a href="/topic/items/glock-18">Glock-18 catalog</a> or type Glock in the search box. Add the finish name to narrow the results, for example Glock Fade.',
  },
  SMGs: {
    types: "SMGs", items: "SMGs", guide: "Finding CS2 SMG skins",
    question: "How do I search for MAC-10 and MP9 skins?",
    answer: 'Type MAC10 or MAC-10 to see the <a href="/topic/items/mac-10">MAC-10 skins</a>. Add a finish name to find one skin, for example <a href="/topic/skin/mp9-hot-rod">MP9 Hot Rod</a>.',
    detail: "What does Souvenir mean on the MP5-SD Lab Rats card?",
    example: 'The label means the displayed price is for a Souvenir item. Open <a href="/topic/skin/mp5-sd-lab-rats">MP5-SD Lab Rats</a> to compare offers by wear level.',
  },
  Rifles: {
    types: "Rifle types", items: "rifles", guide: "Choosing a CS2 rifle skin",
    question: "How do I find a specific AK-47 skin?",
    answer: 'Enter the rifle and finish together. Both AK47 Redline and AK-47 Redline lead to <a href="/topic/skin/ak47-redline">AK-47 Redline</a>.',
    detail: "How do I separate M4A1-S and M4A4 skins?",
    example: 'Searching for M4 returns both rifles. Enter the full model name or open the <a href="/topic/items/m4a1-s">M4A1-S</a> and <a href="/topic/items/m4a4">M4A4</a> catalogs separately.',
  },
  "Sniper Rifles": {
    types: "Sniper rifles", items: "sniper rifles", guide: "Finding CS2 sniper rifle skins",
    question: "How can I find an AWP skin within my budget?",
    answer: 'Search for AWP, set a maximum price and choose Lowest price. The results include <a href="/topic/items/awp">AWP skins</a> with at least one wear level within budget.',
    detail: "How do I search for an SSG 08 skin?",
    example: 'Try SSG 08 or SSG08. You can also search by the finish alone, for example <a href="/topic/skin/ssg-08-blood-in-the-water">Blood in the Water</a>.',
  },
  Shotguns: {
    types: "Shotgun types", items: "shotguns", guide: "Choosing a CS2 shotgun skin",
    question: "How do I see all Sawed-Off skins?",
    answer: 'Enter Sawed-Off in the search box or browse the <a href="/topic/items/sawed-off">Sawed-Off catalog</a>. You can search for Nova, MAG-7 and XM1014 the same way.',
    detail: "Why do some skins show BS when I filter by color?",
    example: 'Rust Coat changes color as it wears. In the brown results, <a href="/topic/skin/nova-rust-coat#wear-bs">Nova Rust Coat</a> shows the Battle-Scarred (BS) finish and its price.',
  },
  Machineguns: {
    types: "Machine guns", items: "machine guns", guide: "Comparing CS2 machine gun skins",
    question: "Can I compare the M249 and Negev together?",
    answer: 'Choose All skins, then filter by color and budget to compare both models. For a single weapon, open the <a href="/topic/items/m249">M249</a> or <a href="/topic/items/negev">Negev</a> catalog.',
    detail: "Can I search for Mjölnir without the accent?",
    example: 'Yes. Both Mjolnir and Mjölnir find the <a href="/topic/skin/negev-mjolnir">Negev Mjölnir</a> skin.',
  },
};

function englishModelGuide(group, gloves) {
  if (group) return guideMarkup(group.guide, [
    [group.question, group.answer],
    [group.detail, group.example],
    ["What does the starting price cover?", "A model card shows the base weapon and the lowest price among its skins. Select All skins for the lowest available price of each finish across wear levels. These prices exclude StatTrak™."],
    ["Can a skin appear under several colors?", "Yes. A multicolored skin appears under each matching color. Choose All colors to include skins without color tags."],
  ]);
  if (gloves) return guideMarkup("Choosing CS2 gloves", [
    ["Which gloves match my knife?", 'Choose a color and price limit. Try <a href="/topic/skin/specialist-gloves-crimson-kimono">Specialist Gloves Crimson Kimono</a> with a ruby blade or <a href="/topic/skin/hand-wraps-cobalt-skulls">Hand Wraps Cobalt Skulls</a> with a blue blade. Compare blades in the <a href="/topic/items-type/knives">knife catalog</a>.'],
    ["Can I use the name from Steam?", "Search for a type such as Sport Gloves or a finish such as Vice. Open a skin to compare offers by wear level."],
    ["Does the starting price apply to the pictured gloves?", "The picture shows an example of the glove type. The starting price is the lowest offer across its finishes and wear levels. Select All skins to see each finish separately."],
    ["Why do some gloves appear under multiple colors?", '<a href="/topic/skin/sport-gloves-vice">Sport Gloves Vice</a> have pink and blue details, so both filters include them. All skins counts the finish once across wear levels.'],
  ]);
  return guideMarkup("Choosing a CS2 knife", [
    ["How can I compare one skin on different knives?", 'Pick a skin in the top row or open Any skin. For example, choose Fade to compare the <a href="/topic/skin/karambit-fade">Karambit</a> and <a href="/topic/skin/butterfly-knife-fade">Butterfly Knife</a>. Select a card for offers. Clear the selection with the cross or select the same tile again.'],
    ["Is the starting price for the Vanilla knife?", "The default image shows Vanilla, but the price is the lowest across all finishes for that knife. Select Vanilla for the base knife price or All skins to compare individual finishes. Prices exclude StatTrak™."],
    ["How do I find a knife by name or color?", "Search for Karambit Ruby or Butterfly Fade, then choose a color and price limit. The brown filter shows Rust Coat in Battle-Scarred (BS) condition."],
    ["What counts as a separate skin?", "The total includes Vanilla and each Doppler and Gamma Doppler phase. Different wear levels of one finish count only once."],
    ["How do I find matching gloves?", 'Start with the main blade color. Browse <a href="/topic/skins/red-skins">red skins</a> for Ruby or <a href="/topic/skins/blue-skins">blue skins</a> for Sapphire, then compare pairs in the <a href="/topic/items-type/gloves">glove catalog</a>.'],
  ]);
}

function firearmGuide(group) {
  const entries = [
    [group.question, group.answer],
    [group.detail, group.example],
    ["Что означает цена «от»?", "На карточке модели показан базовый вид оружия и минимальная цена среди его скинов. В списке «Все скины» у каждой расцветки свой минимум по доступным степеням износа. Цены StatTrak™ в расчёт не входят."],
    ["Как подобрать цвет скина?", "Выберите цвет, затем ограничьте цену или введите название оружия. Скин с несколькими цветами доступен в каждой подходящей подборке. Расцветки без цветовых меток видны в списке «Все цвета»."],
  ];
  return guideMarkup(group.guide + " в CS2", entries);
}

function guideMarkup(title, entries) {
  return `<h2 id="kc-guide">${title}</h2>
    <div class="main-guide-accordion faq">
      ${entries.map(([question, answer]) => `<details class="main-guide-details">
        <summary>${question}</summary>
        <div class="main-guide-details-content"><p>${answer}</p></div>
      </details>`).join("\n")}`;
}

function souvenirMin(prices, name) {
  const values = ["factory new", "minimal wear", "field-tested", "well-worn", "battle-scarred"]
    .map(wear => prices.get("souvenir " + name.toLowerCase() + " (" + wear + ")"))
    .filter(p => p?.price_status === "live" && p.min_price > 0)
    .map(p => Math.round(p.min_price * 100));
  return values.length ? Math.min(...values) : null;
}

module.exports = async function itemCatalog({ ru = true, category = "Knives", models, index, offers, names, weapon, wearPrices = new Map() }) {
  const knives = category === "Knives", gloves = category === "Gloves";
  const t = (r, e) => ru ? r : e;
  const group = (ru ? firearms : englishFirearms)[category];
  const itemName = group?.items || (gloves ? t("перчаток","gloves") : t("ножей","knives"));
  const typeLabel = group?.types || t("Типы " + itemName, gloves ? "Glove types" : "Knife types");
  const budgets = group ? [0.1, 0.5, 1, 2, 5, 10, 20, 50, 100, 500] : [50,100,200,500,1000,2000];
  const modelKeys = new Set(models.map(model => model.link.split("/").pop()));
  const colors = new Set();
  const finishes = new Map();
  const prices = new Map();
  for (const offer of offers.values()) {
    if (!modelKeys.has(offer.key)) continue;
    const slug = index[offer.key]?.[offer.id];
    if (slug && (!prices.has(slug) || prices.get(slug) > offer.cents)) prices.set(slug, offer.cents);
  }

  const rows = await Promise.all(models.map(async model => {
    const key = model.link.split("/").pop();
    const skins = await weapon(key);
    const variants = {};
    const tagsFor = id => {
      const tags = (skins[id]?.color || []).map(color => color.trim().toLowerCase()).filter(Boolean);
      for (const tag of tags) colors.add(tag);
      return [...new Set(tags)];
    };
    const entries = index[key] || {};
    const bySlug = new Map();
    const wears = [];
    for (const [id, slug] of Object.entries(entries)) {
      // Rust Coat BS shares the page with Rust Coat. Only that wear is brown.
      const alias = id.match(/^(.+) (FN|MW|FT|WW|BS)$/);
      if (alias && entries[alias[1]] === slug) {
        wears.push([id, slug, alias[2]]);
        continue;
      }
      if (bySlug.has(slug)) continue;
      const image = skins[id]?.image || model.image;
      const finish = !ru && knives ? id : (knives && short[id]) || names.get(slug)?.split(" | ")[1]?.replace(/ (?:Phase|Фаза) /, " · фаза ") || id;
      const variant = { slug, image, cents: prices.get(slug) ?? null, colors: tagsFor(id) };
      // Knife names are already present once each in the finish selector.
      if (group && variant.cents === null && skins[id]?.souvenir && skins[id].name) {
        variant.cents = souvenirMin(wearPrices, skins[id].name);
        if (variant.cents !== null) variant.souvenir = true;
      }
      if (!knives) variant.name = finish;
      else if (!finishes.has(id)) finishes.set(id, finish);
      bySlug.set(slug, variant);
      variants[id] = variant;
    }
    for (const [id, slug, code] of wears) {
      const skin = skins[id];
      if (!skin?.image) continue;
      const price = wearPrices.get(skin.name?.trim().replace(/^★\s*/, "").toLowerCase());
      const cents = price?.price_status === "live" && price.min_price > 0 ? Math.round(price.min_price * 100) : null;
      const base = bySlug.get(slug);
      (base.wears ??= []).push({ code, colors: tagsFor(id), image: skin.image, cents });
    }
    if (!bySlug.size) throw Error("No skins for " + key);
    const example = index[key].Vanilla || Object.values(index[key])[0];
    const label = names.get(example)?.replace(/^★\s*/, "").split(" | ")[0] || model.name;
    const cover = gloves ? variants[gloveCovers[key]]?.image : variants.Vanilla?.image;
    const values = Object.values(variants).map(v => v.cents).filter(Number.isFinite);
    return { model, key, label, cover: cover || model.image, variants, count: bySlug.size, cents: values.length ? Math.min(...values) : null };
  }));
  if (!rows.length) throw Error(category + " catalog missing model data");
  const colorOptions = palettes.filter(([key]) => colors.has(key)).map(([key, name, tint]) =>
    [key, t(name, key === "golden" ? "Gold" : key[0].toUpperCase()+key.slice(1)), tint]);
  const order = [["", t("По умолчанию","Default")],["asc",t("Сначала дешевле","Lowest price")],
    ["desc",t("Сначала дороже","Highest price")],["name",t("По названию","Name")]];
  if (!gloves) order.push(["count",t("По числу вариантов","Most skins")]);

  const cards = rows.map(({model, key, label, cover, count, cents}, i) =>
    `<a class="kc-card" href="${ru ? "/ru" : ""}${esc(model.link)}" data-model="${esc(key)}" data-cents="${cents ?? ""}"${(group || !ru) && label !== model.name ? ` data-alias="${esc(label)}"` : ""}>
      <div class="kc-art">
        <span class="kc-count" title="${t("Скины этого типа","Skins for this model")}" aria-label="${t("Вариантов: ","Skins: ")}${count}">${icon("layers")}${count}</span>
        <img src="${esc(cover)}" alt="${esc(ru ? label : model.name)}" draggable="false" decoding="async"${i >= 10 ? ' loading="lazy"' : ""}>
      </div>
      <div class="kc-meta">
        <strong>${esc(group || !ru ? model.name : label)}</strong>
        ${group || !ru ? "" : `<span class="kc-en" lang="en">${esc(model.name)}</span>`}
        <span class="kc-price" title="${t("Минимальная цена среди всех скинов этого типа","Lowest skin price for this model")}">${cents ? `<small>${t("от","from")}</small> ${usd(cents, ru)}` : "—"}</span>
      </div>
    </a>`).join("\n");
  const variants = Object.fromEntries(rows.map(row => [row.key, row.variants]));
  // section.main-guide is a page-level insertion point for review banners.
  // This FAQ belongs inside the catalog and uses only the guide styles.
  return catalogFrame({
    ru, className:group ? " kc-firearms" : gloves ? " kc-gloves" : "",
    itemName, label:typeLabel, count:rows.length,
    panel:knives ? knifePanel(rows, finishes, ru) : "",
    view:`<button type="button" class="kc-switch" aria-controls="kc-results">${icon("layers")}<span>${t("Все скины","All skins")}</span></button>`,
    tools:`${picker("color", t("Цвет " + itemName,"Skin color"), [["", t("Все цвета","All colors")], ...colorOptions], "palette")}
        ${picker("max", t("Максимальная цена","Maximum price"), [["", t("Любая цена","Any price")], ...budgets.map(n => [n, t("До $","Up to $") + (n < 1 ? n.toFixed(2).replace(".", t(",", ".")) : n)])], "price")}
        ${picker("sort", t("Сортировка","Sort by"), order, "sort")}`,
    cards, guide:!ru ? englishModelGuide(group, gloves) : group ? firearmGuide(group) : gloves ? gloveGuide : knifeGuide, variants,
  });
};

function catalogFrame({className, itemName, label, count, panel = "", view, tools, cards, guide, variants, ru = true}) {
  const resetLabel = ru ? "Сбросить фильтры" : "Reset filters";
  return `<main class="kc${className}" aria-label="${ru ? `Каталог ${itemName} CS2` : "CS2 " + itemName}">
  ${panel}
  <section aria-labelledby="kc-heading">
    <div class="kc-head kc-controls">
      <div class="kc-view">
        <h2 id="kc-heading" tabindex="-1">${icon("grid")}<span class="kc-label" data-items="${itemName}">${label}</span> <span class="kc-total" aria-live="polite">${count}</span></h2>
        ${view}<button type="button" class="kc-reset" data-reset disabled title="${resetLabel}" aria-label="${resetLabel}">${icon("reset")}</button>
      </div>
      <div class="kc-tools">
        ${tools}
      </div>
    </div>
    <div class="kc-grid" id="kc-results">
      ${cards}
    </div>
    <div class="kc-pages" role="navigation" aria-label="${ru ? "Страницы каталога" : "Catalog pages"}" hidden>
      <button type="button" class="pagination-button arrow" data-step="-1" aria-label="${ru ? "Предыдущая страница" : "Previous page"}">${icon("arrow")}</button>
      <div class="kc-numbers"></div>
      <button type="button" class="pagination-button arrow" data-step="1" aria-label="${ru ? "Следующая страница" : "Next page"}">${icon("arrow")}</button>
    </div>
    <div class="kc-empty" hidden>
      <strong>${ru ? "Нет подходящих " + itemName : "No matching " + itemName}</strong>
      <button type="button" data-reset>${resetLabel}</button>
    </div>
  </section>
  <div class="main-guide" role="region" aria-labelledby="kc-guide">
    <div class="main-guide-section main-guide-faq">
    ${guide}
    </div>
    </div>
  </div>
  <script type="application/json" id="kc-data">${JSON.stringify(variants).replace(/</g,"\\u003c")}</script>
</main>`;
}

const setGrades = [
  ["red", "Тайное", "#eb4b4b"], ["pink", "Засекреченное", "#d32ce6"],
  ["purple", "Запрещённое", "#8847ff"], ["blue", "Армейское", "#4b69ff"],
  ["lblue", "Промышленное", "#5e98d9"], ["white", "Ширпотреб", "#b0c3d9"],
];

function setGuide(cases, ru) {
  if (!ru && !cases) return guideMarkup("Finding CS2 skin collections", [
    ["Which collection contains a particular skin?", 'Search for AWP Dragon Lore to find the <a href="/topic/collections/the-cobblestone-collection">Cobblestone Collection</a>. Open the cover to see the collection or select the thumbnail for the skin page.'],
    ["How do I tell collections with similar names apart?", 'Filter by release year. The <a href="/topic/collections/the-mirage-collection">2013 Mirage Collection</a> and the <a href="/topic/collections/the-2021-mirage-collection">2021 Mirage Collection</a> contain different skins.'],
    ["How do I find a Souvenir skin?", "Choose With Souvenirs and select a weapon. The thumbnails show only matching skins that have a Souvenir version."],
    ["What do the colors and numbers mean?", "The line under each thumbnail indicates rarity. With filters active, a count of 1/17 means one skin matches out of the 17 in that collection."],
  ]);
  if (!ru) return guideMarkup("How to find a CS2 case or terminal", [
    ["How do I find the case for a skin?", 'Search for the weapon and finish together. For example, AK-47 Redline brings up the <a href="/topic/cases/operation-phoenix-weapon-case">Operation Phoenix Weapon Case</a>. Select the thumbnail for the skin page.'],
    ["Where can I compare case prices?", 'Select a price to compare offers on marketplaces, for example on the <a href="/topic/skin/fever-case">Fever Case page</a>. Prices refer to unopened cases. Keys are sold separately.'],
    ["What does the number on each card mean?", "It counts the weapon finishes in the main list. Wear levels, StatTrak™ variants, knives and gloves do not add to the count."],
    ["How can I see just the terminals?", 'Choose “Terminals” in the type filter. Open <a href="/topic/cases/sealed-dead-hand-terminal">Dead Hand</a> to see its weapon finishes or browse its <a href="/topic/cases/sealed-dead-hand-terminal-gloves">separate glove list</a>.'],
  ]);
  const links = cases ? [
    ["Как найти кейс по скину?", 'Введите название оружия и скина, например AK-47 Redline или «Красная линия». В выдаче появится <a href="/ru/topic/cases/operation-phoenix-weapon-case">кейс операции «Феникс»</a>. Нажмите на миниатюру, чтобы открыть страницу скина.'],
    ["Где посмотреть цены на кейс?", 'Нажмите на цену со стрелкой. Например, на <a href="/ru/topic/skin/fever-case">странице Fever Case</a> можно сравнить предложения площадок. На карточке указана минимальная цена самого кейса. Стоимость ключа в неё не входит.'],
    ["Что входит в счётчик?", "Счётчик показывает число скинов оружия в основном списке. Варианты износа, StatTrak™, ножи и перчатки отдельно не учитываются. Чтобы увидеть весь список, нажмите на обложку."],
    ["Как посмотреть только терминалы?", 'Выберите «Терминалы» в меню «Все типы». У терминалов доступен просмотр содержимого. Например, у <a href="/ru/topic/cases/sealed-dead-hand-terminal">Dead Hand</a> есть и отдельный <a href="/ru/topic/cases/sealed-dead-hand-terminal-gloves">список перчаток</a>.'],
  ] : [
    ["Как найти коллекцию по скину?", 'Введите AWP Dragon Lore или «История о драконе» в поиске. Откройте <a href="/ru/topic/collections/the-cobblestone-collection">коллекцию Cobblestone</a> по обложке или нажмите на миниатюру, чтобы посмотреть цены на сам скин.'],
    ["Как отличить одноимённые коллекции?", 'Выберите год выхода. Например, у <a href="/ru/topic/collections/the-mirage-collection">Mirage 2013 года</a> и <a href="/ru/topic/collections/the-2021-mirage-collection">Mirage 2021 года</a> разные наборы скинов.'],
    ["Как найти сувенирный скин?", "Выберите «С сувенирами», затем укажите модель оружия. В подборку попадут коллекции, в которых у подходящего скина есть сувенирная версия. На миниатюрах останутся только совпадения."],
    ["Что означают цветные полоски?", "Цвет под миниатюрой показывает редкость скина. Выберите редкость и оружие вместе, чтобы увидеть подходящие скины. Число в углу обложки показывает полный размер коллекции."],
  ];
  return guideMarkup(cases ? "Как найти кейс или терминал в CS2" : "Как выбрать коллекцию CS2", links);
}

module.exports.renderSets = function renderSets({ section, entries, index, names, prices, ru = true }) {
  const t = (russian, english) => ru ? russian : english;
  const prefix = ru ? "/ru" : "";
  const cases = section === "cases";
  const weapons = new Map(), years = new Set(), grades = new Set();
  const data = Object.create(null);
  const rows = entries.map(({id, title, img, date, href, alias, items}) => {
    const parts = /^(\d\d)\.(\d\d)\.(\d\d|\d{4})$/.exec(date);
    if (!parts) throw Error("Invalid release date for " + id);
    const [,day,month,yy] = parts;
    const year = yy.length === 2 ? "20" + yy : yy;
    const iso = year + "-" + month + "-" + day;
    years.add(year);
    const terminal = cases && (/-terminal$/i.test(id) || /Terminal$/i.test(title));
    const label = cases ? title.replace(/^Sealed /, "").replace(/^Operation (.+?) (?:Weapon )?Case$/, "Operation $1")
      : title.replace(/^The /, "").replace(/ Collection$/, "");
    const sale = cases && !terminal ? index.cases?.[title] : null;
    const price = sale && prices.get(title.toLowerCase());
    const cents = price?.price_status === "live" && price.min_price > 0 ? Math.round(price.min_price * 100) : null;
    const skins = new Map();
    for (const {weapon, skinId, skinData} of items) {
      const slug = index[weapon]?.[skinId];
      const en = skinData.name, local = names.get(slug) || en;
      const key = slug || en;
      if (!en || !skinData.image || skins.has(key)) continue;
      const grade = skinData.class;
      weapons.set(weapon, en.split(" | ")[0]);
      grades.add(grade);
      skins.set(key, {weapon, en, ru:local, slug, grade, image:skinData.image, ...(skinData.souvenir ? {souvenir:true} : {})});
    }
    if (!skins.size) throw Error("No skins for " + id);
    data[id] = {title, alias, items:[...skins.values()]};
    return {id, label, title, href, img, iso, date:ru ? day+"."+month+"."+year : new Date(iso).toLocaleDateString("en-US", {month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}), terminal, sale, cents, count:skins.size};
  }).sort((a,b) => b.iso.localeCompare(a.iso));

  const cards = rows.map(({id, label, title, href, img, iso, date, terminal, sale, cents, count}, i) => {
    const type = terminal ? "terminal" : cases ? "case" : "collection";
    const quote = sale ? `<a class="kc-price kc-quote" href="${prefix}/topic/skin/${esc(sale)}" aria-label="${t("Сравнить цены на","Compare prices for")} ${esc(title)}">${cents ? `<small>${t("от","from")}</small> ${ru ? usd(cents) : "$" + (cents/100).toFixed(2)}` : t("Цены","Prices")}${icon("open")}</a>` : "";
    const note = terminal ? t("Терминал","Terminal") : !cases && data[id].items.some(s => s.souvenir) ? t("Есть сувениры","Souvenirs") : "";
    return `<article class="kc-card" data-set="${esc(id)}" data-kind="${type}" data-cents="${cents ?? ""}">
      <a class="kc-cover" href="${esc(href)}" title="${t("Содержимое","Contents")} · ${esc(title)}">
        <div class="kc-art">
          <span class="kc-count" aria-label="${t("Скинов","Skins")} · ${count}" title="${t("Скины оружия","Weapon skins")}">${icon("layers")}${count}</span>
          <img src="${esc(img)}" alt="${esc(title)}" decoding="async" draggable="false"${i >= 4 ? ' loading="lazy"' : ""}>
        </div>
        <div class="kc-meta"><strong>${esc(label)}</strong></div>
      </a>
      <div class="kc-set-info"><time datetime="${iso}">${date}</time>${quote || (note ? `<span>${note}</span>` : "")}</div>
      <div class="kc-samples"></div>
    </article>`;
  }).join("\n");
  const kind = cases ? [["",t("Все типы","All types")],["case",t("Кейсы","Cases")],["terminal",t("Терминалы","Terminals")]]
    : [["",t("Все версии","All versions")],["souvenir",t("С сувенирами","With Souvenirs")],["regular",t("Без сувениров","No Souvenirs")]];
  const models = [...weapons].sort((a,b) => a[1].localeCompare(b[1], "en", {numeric:true}));
  const order = [["",t("Сначала новые","Newest first")],["old",t("Сначала старые","Oldest first")],["name",t("По названию","Name")],["size",t("Больше скинов","Most skins")]];
  if (cases) order.push(["asc",t("Сначала дешевле","Lowest price")],["desc",t("Сначала дороже","Highest price")]);
  const rarityNames = {red:"Covert", pink:"Classified", purple:"Restricted", blue:"Mil-Spec", lblue:"Industrial Grade", white:"Consumer Grade"};
  const rarity = setGrades.filter(([key]) => grades.has(key)).map(([key,name,tint]) => [key, t(name,rarityNames[key]), tint]);
  const filters = [
    picker("weapon", t("Модель оружия","Weapon model"), [["",t("Всё оружие","All weapons")], ...models], "layers"),
    picker("year", t("Год выхода","Release year"), [["",t("Все годы","All years")], ...[...years].sort().reverse().map(y=>[y,y])], "calendar"),
    cases ? picker("max", t("Цена кейса","Case price"), [["",t("Любая цена","Any price")], ...[0.5,1,2,5,10,20,50,100].map(n=>[n,t("До $","Up to $")+(n===0.5?t("0,50","0.50"):n)])], "price")
      : picker("grade", t("Редкость скина","Skin rarity"), [["",t("Редкость","Rarity")], ...rarity], "palette"),
    picker("sort", t("Сортировка","Sort by"), order, "sort"),
  ];
  return catalogFrame({
    ru, className:" kc-sets", label:cases ? t("Кейсы и терминалы","Cases &amp; terminals") : t("Коллекции","Collections"),
    itemName:cases ? t("кейсов и терминалов","cases and terminals") : t("коллекций","collections"), count:rows.length,
    view:picker("kind", cases ? t("Тип контейнера","Container type") : t("Сувенирные версии","Souvenir versions"), kind),
    tools:filters.join("\n        "), cards, guide:setGuide(cases, ru), variants:data,
  });
};

function accessoryGuide(section, ru) {
  const t = (r, e) => ru ? r : e;
  const topic = ru ? "/ru/topic/" : "/topic/";
  const charms = section === "charms";
  const [title, example, second] = {
    "sticker-capsules": [
      t("Как найти наклейку в CS2", "Finding a CS2 sticker"),
      t(["В каком наборе находится наклейка?", 'Попробуйте «Спец-банан» или B\'nana Strike. Каталог покажет <a href="' + topic + 'stickers/fruits-and-veggies-stickers">Fruits And Veggies</a>. Обложка открывает весь набор, миниатюра ведёт к ценам наклейки.'],
        ["Which set contains my sticker?", 'Try B\'nana Strike to find <a href="' + topic + 'stickers/fruits-and-veggies-stickers">Fruits And Veggies</a>. Open the cover to browse the set or a thumbnail to compare offers for that sticker.']),
      t(["Как сравнить варианты одной наклейки?", "Введите название, нажмите «Все наклейки» и выберите эффект. Так можно сравнить обычные, голографические и другие варианты, которые есть в каталоге."],
        ["How do I compare finishes?", "Search for a design and select All stickers. The finish filter lets you compare the available paper, holographic and other variants."]),
    ],
    "autograph-capsules": [
      t("Как найти автограф игрока в CS2", "Finding a CS2 player autograph"),
      t(["Как найти именную наклейку?", 'Введите ник игрока, например ZywOo, и год турнира. Откройте капсулу или выберите «Все автографы», чтобы сравнить отдельные наклейки. Для логотипов команд есть <a href="' + topic + 'items-type/tournament-stickers">каталог турниров</a>.'],
        ["How do I find a player signature?", 'Search for a player such as ZywOo and the event year. Open a capsule or select All autographs to compare individual signatures. Browse <a href="' + topic + 'items-type/tournament-stickers">event stickers</a> for team logos.']),
      t(["Почему наклеек больше, чем игроков?", "У одного игрока может быть несколько версий автографа. Золотой и голографический варианты считаются отдельно. Введите Champions, чтобы найти капсулы чемпионов."],
        ["Why are there more stickers than players?", "Gold and holographic autographs of the same player count separately. Search for Champions to narrow down the capsule list."]),
    ],
    "tournament-stickers": [
      t("Как найти турнирные наклейки CS2", "Finding CS2 tournament stickers"),
      t(["Как найти наклейки конкретной команды?", 'Введите название команды и добавьте год или город, например Vitality Paris. Для поиска по нику игрока также подойдёт <a href="' + topic + 'items-type/autograph-capsules">каталог капсул с автографами</a>.'],
        ["How can I find a team sticker?", 'Combine a team name with a year or city, such as Vitality Paris. To browse signatures by player, try the <a href="' + topic + 'items-type/autograph-capsules">autograph capsule catalog</a>.']),
      t(["Как сравнить выпуски разных лет?", "Оставьте в поиске только название команды или ник, выберите эффект и нажмите «Все наклейки». Под каждой наклейкой указан её турнир."],
        ["How do I compare different years?", "Search for a team or player, choose a finish and select All stickers. The event appears below each sticker."]),
    ],
    charms: [
      t("Как выбрать брелок в CS2", "Choosing a CS2 charm"),
      t(["Где посмотреть все брелоки коллекции?", 'Нажмите на обложку, например <a href="' + topic + 'charms/small-arms-charms">Small Arms</a>. Для сравнения брелоков из разных коллекций нажмите «Все брелоки».'],
        ["How do I browse a collection?", 'Select a cover such as <a href="' + topic + 'charms/small-arms-charms">Small Arms</a>. Select All charms to compare designs across collections.']),
      t(["Как подобрать брелок по редкости?", "Выберите редкость и задайте максимальную цену. Цветная полоска под миниатюрой показывает редкость. Обложка ведёт в коллекцию, миниатюра открывает предложения для конкретного брелока."],
        ["How do I filter by rarity?", "Choose a rarity and set a maximum price. The line under a thumbnail indicates its rarity. Select a thumbnail to compare offers for that charm."]),
    ],
  }[section];
  const price = charms
    ? t("Указана минимальная цена одного подходящего брелока. При изменении фильтров минимум пересчитывается.", "The price is the lowest offer for one matching charm. It updates as you change filters.")
    : t("Под обложкой показана минимальная цена одной подходящей наклейки. Стоимость всей капсулы в расчёт не входит. Варианты Sticker Slab считаются отдельно и в список не включены.", "The price is the lowest offer for one matching sticker. It excludes the cost of the capsule and Sticker Slab variants.");
  return guideMarkup(title, [example, second, [t("Что означает цена под обложкой?", "What does the price below the cover mean?"), price]]);
}

// The tournament catalog includes thousands of stickers. Store shared paths and
// event names once per set and expand the compact rows in item-catalog.js.
function compactItems(items) {
  const {image, en, ru} = items[0];
  const shared = (key, part) => part && items.every(i => i[key].endsWith(part)) ? part : "";
  const event = shared("en", en.match(/ \| [^|]+$/)?.[0]);
  const localEvent = shared("ru", ru.match(/ \| [^|]+$/)?.[0]);
  const folder = image.slice(0, image.lastIndexOf("/") + 1);
  const base = items.every(i => i.image.startsWith(folder)) ? folder : "";
  const rows = items.map(s => {
    const name = s.en.slice(0, s.en.length-event.length);
    const local = s.ru.slice(0, s.ru.length-localEvent.length);
    return [name, local === name ? "" : local, s.slug, s.image.slice(base.length), s.grade, s.cents];
  });
  return {base, event, localEvent, rows};
}

module.exports.renderAccessories = function renderAccessories({ section, entries, index, names, marketNames, prices, ru }) {
  const t = (r, e) => ru ? r : e;
  const charms = section === "charms", events = section === "tournament-stickers";
  const autographs = section === "autograph-capsules";
  const unit = charms ? t("брелоков", "charms") : autographs ? t("автографов", "autographs") : t("наклеек", "stickers");
  const label = events ? t("Турниры","Events") : charms ? t("Коллекции","Collections") : t("Капсулы","Capsules");
  const itemName = events ? t("турниров","events") : charms ? t("коллекций","collections") : t("капсул","capsules");
  const viewLabel = charms ? t("Все брелоки","All charms") : autographs ? t("Все автографы","All autographs") : t("Все наклейки","All stickers");
  const grades = new Set(), years = new Set(), effects = new Set(["paper"]);
  const data = Object.create(null);
  const unitPrice = charms ? t("Брелок от","Charm from") : t("Наклейка от","Sticker from");
  const currency = new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
  const groups = entries.map(({id,title,img,href,date,items}) => {
    const [day,month,yy] = date.split(".");
    const year = yy.length === 2 ? "20" + yy : yy;
    const iso = year + "-" + month + "-" + day;
    years.add(year);
    const contents = new Map();
    for (const {weapon, skinId, skinData} of items) {
      const slug = index[weapon]?.[skinId];
      const market = marketNames.get(slug) || skinData.name;
      if (!market || !skinData.image) continue;
      // Some old spellings have their own URL but map to the same sticker ID.
      const slab = skinData["image-slab"]?.match(/\/slab-(\d+)\.webp$/)?.[1];
      const key = slab ? "slab:" + slab : slug || market;
      const en = market.replace(/^(Sticker|Charm) \| /, "").replace(/ \| Sticker$/, "");
      const local = names.get(slug)?.replace(/^(Наклейка|Брелок) \| /, "") || en;
      const quote = prices.get(market);
      const cents = quote?.price_status === "live" && Number.isFinite(quote.min_price) && quote.min_price > 0 ? Math.round(quote.min_price * 100) : null;
      if (contents.has(key) && (contents.get(key).cents || !cents)) continue;
      const grade = skinData.class;
      grades.add(grade);
      for (const m of en.matchAll(/\((\w+)[,)]/g)) effects.add(m[1].toLowerCase());
      contents.set(key, {slug, en, ru:local, grade, image:skinData.image, cents});
    }
    if (!contents.size) throw Error("Empty " + section + " entry: " + id);
    const parts = [...contents.values()];
    data[id] = {title, ...compactItems(parts)};
    const best = parts.reduce((min, part) => part.slug && part.cents && (!min || part.cents < min.cents) ? part : min, null);
    const price = best ? "$" + currency.format(best.cents / 100) : "";
    const link = best ? `href="${ru ? "/ru" : ""}/topic/skin/${esc(best.slug)}" title="${esc(ru ? best.ru : best.en)}"` : "hidden";
    const shown = ru ? day+"."+month+"."+year : new Date(iso).toLocaleDateString("en-US", {month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
    return {id,title,href,img,iso,shown,year,count:contents.size,link,price};
  }).sort((a,b) => b.iso.localeCompare(a.iso));

  const cards = groups.map(({id,title,href,img,iso,shown,year,count,link,price}, i) =>
    `<article class="kc-card" data-set="${esc(id)}">
      <a class="kc-cover" href="${esc(href)}" title="${esc(title)}">
        <div class="kc-art">
          <span class="kc-count" title="${count} · ${unit}" aria-label="${unit} · ${count}">${icon("layers")}${count}</span>
          <img src="${esc(img)}" alt="${esc(title)}" decoding="async" draggable="false"${i >= 4 ? ' loading="lazy"' : ""}>
        </div>
        <div class="kc-meta"><strong>${esc(title)}</strong></div>
      </a>
      <div class="kc-set-info"><time datetime="${iso}" title="${shown}" data-year="${year}">${shown}</time><a class="kc-price kc-quote" ${link}><small>${unitPrice}</small> <b>${price}</b>${icon("open")}</a></div>
      <div class="kc-samples"></div>
    </article>`).join("\n");
  const finishes = [
    ["paper",t("Обычные","Paper")], ["holo",t("Голографические","Holo")], ["foil",t("Металлические","Foil")],
    ["glitter",t("С блёстками","Glitter")], ["gold",t("Золотые","Gold")],
    ["lenticular",t("Лентикулярные","Lenticular")], ["embroidered",t("Вышитые","Embroidered")],
  ];
  const rarity = [
    ["red",t("Экстраординарный","Extraordinary"),"#eb4b4b"], ["pink",t("Экзотический","Exotic"),"#d32ce6"],
    ["purple",t("Примечательный","Remarkable"),"#8847ff"], ["blue",t("Высшего класса","High Grade"),"#4b69ff"],
  ];
  const order = [["",t("Сначала новые","Newest first")],["old",t("Сначала старые","Oldest first")],
    ["name",t("По названию","Name")], ["asc",t("Сначала дешевле","Lowest price")], ["desc",t("Сначала дороже","Highest price")]];
  const tools = [
    charms ? picker("collection", t("Коллекция брелоков","Charm collection"), [["",t("Все коллекции","All collections")], ...groups.map(g=>[g.id,g.title.replace(/ Charms$/, "")])], "layers")
      : picker("year", t("Год выхода","Release year"), [["",t("Все годы","All years")], ...[...years].sort().reverse().map(y=>[y,y])], "calendar"),
    charms ? picker("grade",t("Редкость брелока","Charm rarity"),[["",t("Редкость","Rarity")],...rarity.filter(([key])=>grades.has(key))],"palette")
      : picker("effect", t("Эффект наклейки","Sticker finish"), [["",t("Все эффекты","All finishes")], ...finishes.filter(([key])=>effects.has(key))], "sticker"),
    picker("max", charms ? t("Цена брелока","Charm price") : t("Цена наклейки","Sticker price"),
      [["",t("Любая цена","Any price")], ...[0.1,0.5,1,2,5,10,20,50,100].map(n=>[n,t("До $","Up to $")+(ru ? String(n).replace(".",",") : n)])], "price"),
    picker("sort", t("Сортировка","Sort by"), order, "sort"),
  ];
  return catalogFrame({
    ru, className:" kc-sets kc-accessories", itemName, label, count:groups.length,
    view:`<button type="button" class="kc-switch" aria-controls="kc-results">${icon("layers")}<span>${viewLabel}</span></button>`,
    cards, tools:tools.join("\n        "), guide:accessoryGuide(section,ru), variants:data,
  });
};
