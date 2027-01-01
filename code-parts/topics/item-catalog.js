// Static model links stay usable without JavaScript. Switching finish compares
// the same variant on each available model and links to the specific skin.
(() => {
  const root = document.querySelector(".kc");
  if (!root) return;
  const grid = root.querySelector(".kc-grid");
  const input = root.closest(".topic-boxes-holder").querySelector(".kc-search");
  const data = JSON.parse(root.querySelector("#kc-data").textContent);
  const fields = [...root.querySelectorAll("select[data-kc]")];
  const { finish, sort, max, color, kind, weapon, year, grade, effect, collection } = Object.fromEntries(fields.map(el => [el.dataset.kc, el]));
  const tiles = [...root.querySelectorAll("[data-finish]")];
  const clear = root.querySelector(".kc-clear");
  const switchView = root.querySelector(".kc-switch");
  const resetFilters = root.querySelector(".kc-reset");
  const heading = root.querySelector(".kc-label");
  const modelHeading = heading.textContent;
  const firearm = root.classList.contains("kc-firearms");
  const pages = root.querySelector(".kc-pages");
  const numbers = pages.querySelector(".kc-numbers");
  const ru = document.documentElement.lang === "ru";
  const isSetCatalog = root.classList.contains("kc-sets");
  const accessories = root.classList.contains("kc-accessories");
  const allLabel = switchView?.querySelector("span")?.textContent;
  const skinPath = (ru ? "/ru" : "") + "/topic/skin/";
  const priceLabel = ru ? "Минимальная цена · " : "Lowest price · ";
  const pageSize = isSetCatalog ? 12 : 20;
  let page = 1, showSkins = false, skinRows;
  let skinCards = new Map();
  const total = root.querySelector(".kc-total");
  const empty = root.querySelector(".kc-empty");
  const normalize = s => s.toLowerCase().replace(/ё/g,"е").replace(/[öā]/g, ch => ch === "ö" ? "o" : "a")
    .replace("карамбит","керамбит").replace(/[^\p{L}\d]/gu, "");
  const usd = new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
  const aliases = { "AK-47":"АК-47", "AWP":"АВП", "M4A1-S":"М4А1-С", "M4A4":"М4А4", "Glock-18":"Глок-18", "Desert Eagle":"Дигл" };
  const sets = isSetCatalog ? [...grid.children].map(accessories ? readAccessories : readSet) : null;
  const models = sets ? [] : [...grid.children].map(card => {
    const image = card.querySelector("img");
    const name = card.querySelector("strong").textContent;
    const alias = card.dataset.alias || card.querySelector(".kc-en")?.textContent || "";
    const price = card.querySelector(".kc-price");
    return {
      card, name, alias, image, price, variants: data[card.dataset.model],
      original: { src:image.getAttribute("src"), href:card.getAttribute("href"),
        cents:Number(card.dataset.cents) || null, title:price.title },
    };
  });

  // A single visible listbox per picker. Keep the select as the source for
  // option labels, initial state and history, outside the pointer/tab order.
  let opened;
  const pickers = fields.map(createPicker);

  function createPicker(field) {
    const box = field.parentElement;
    const trigger = box.querySelector(".kc-trigger");
    const current = box.querySelector(".kc-current");
    const list = box.querySelector(".kc-list");
    const items = Array.from(field.options, (option, i) => {
      const row = document.createElement("div");
      row.id = list.id + "-" + i;
      row.setAttribute("role", "option");
      row.textContent = option.textContent;
      if (option.dataset.tint) {
        row.classList.add("kc-tint");
        row.style.setProperty("--tint", option.dataset.tint);
      }
      list.append(row);
      return row;
    });
    let cursor = 0;
    let buffer = "", typedAt = 0;
    const picker = { box, close, sync, place };

    // The count sort is the last option and only applies to models.
    const countOption = field.lastElementChild.value === "count" ? items.at(-1) : null;
    const lastIndex = () => items.length - 1 - Number(!!countOption?.hidden);
    function sync() {
      if (countOption) countOption.hidden = root.classList.contains("kc-skins");
      const selected = field.selectedIndex;
      if (items[selected].getAttribute("aria-selected") === "true") return;
      current.textContent = items[selected].textContent;
      if (field === color || field === grade) {
        const tint = field.selectedOptions[0].dataset.tint;
        current.classList.toggle("kc-tint", !!tint);
        current.style.setProperty("--tint", tint || "");
      }
      box.classList.toggle("kc-active", !!field.value);
      items.forEach((row, i) => row.setAttribute("aria-selected", String(i === selected)));
    }

    function place() {
      const rect = trigger.getBoundingClientRect();
      const gap = 7;
      const below = window.innerHeight - rect.bottom - 2 * gap;
      // Leave space for the fixed header and its wrapping page title.
      const top = Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom || 0,
        document.getElementById("PageTitle")?.getBoundingClientRect().bottom || 0);
      const above = rect.top - top - 2 * gap;
      const up = below < Math.min(list.scrollHeight, 320) && above > below;
      list.classList.toggle("kc-up", up);
      list.style.maxHeight = Math.min(320, up ? above : below) + "px";
      const limit = document.documentElement.clientWidth - list.offsetWidth - gap;
      const left = Math.max(gap, Math.min(rect.right - list.offsetWidth, limit));
      list.style.left = (left - box.getBoundingClientRect().left) + "px";
    }

    function point(index) {
      items[cursor].classList.remove("kc-point");
      cursor = Math.max(0, Math.min(index, lastIndex()));
      const row = items[cursor];
      row.classList.add("kc-point");
      trigger.setAttribute("aria-activedescendant", row.id);
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop - 5;
      if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight + 5;
    }

    function open() {
      if (opened === picker) return;
      opened?.close();
      opened = picker;
      trigger.setAttribute("aria-expanded", "true");
      list.hidden = false;
      place();
      point(field.selectedIndex);
    }

    function close() {
      if (opened !== picker) return;
      opened = null;
      buffer = "";
      trigger.removeAttribute("aria-activedescendant");
      trigger.setAttribute("aria-expanded", "false");
      list.hidden = true;
    }

    function commit(index) {
      close();
      field.selectedIndex = index;
      change();
      trigger.focus({preventScroll: true});
    }

    trigger.addEventListener("click", () => opened === picker ? close() : open());
    list.addEventListener("click", e => {
      const index = items.indexOf(e.target);
      if (index >= 0) commit(index);
    });
    trigger.addEventListener("keydown", e => {
      if (e.key === "Tab") return close();
      if (e.key === "Escape" && opened === picker) {
        e.preventDefault();
        e.stopPropagation();
        return close();
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        return opened === picker ? commit(cursor) : open();
      }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
        e.preventDefault();
        open();
        if (e.key === "Home" || e.key === "End") point(e.key === "Home" ? 0 : lastIndex());
        else point(cursor + (e.key === "ArrowDown" ? 1 : -1));
      } else if (e.key.length === 1 && normalize(e.key)) {
        e.preventDefault();
        open();
        buffer = (e.timeStamp - typedAt < 700 ? buffer : "") + normalize(e.key);
        typedAt = e.timeStamp;
        const i = items.findIndex(row => !row.hidden && normalize(row.textContent).startsWith(buffer));
        if (i !== -1) point(i);
      }
    });
    return picker;
  }

  const outside = event => {
    if (opened && !opened.box.contains(event.target)) opened.close();
  };
  document.addEventListener("pointerdown", outside, true);
  document.addEventListener("focusin", outside);
  window.addEventListener("resize", () => opened?.place());

  function preview(row, variant) {
    const { card, image, price, original } = row;
    const label = variant ? finish.selectedOptions[0].textContent : "";
    const cents = variant ? variant.cents : original.cents;
    const src = variant ? variant.image : original.src;
    card.href = variant ? skinPath + variant.slug : original.href;
    image.alt = label ? row.name + " | " + label : row.name;
    if (image.getAttribute("src") !== src) {
      image.src = src;
      if (image.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        image.getAnimations().forEach(animation => animation.cancel());
        image.animate([{opacity:.25, transform:"translateY(4px) scale(.96)"}, {opacity:1}], {duration:230, easing:"ease-out"});
      }
    }
    price.title = variant ? priceLabel + label : original.title;
    setPrice(price, cents);
  }

  function setPrice(price, cents) {
    price.replaceChildren();
    if (cents) {
      const prefix = document.createElement("small");
      prefix.textContent = ru ? "от" : "from";
      price.append(prefix, " $" + usd.format(cents / 100));
    } else price.textContent = "—";
  }

  // Keep the search index as plain data. Only the current page needs DOM nodes.
  function listSkins() {
    const labels = new Map(Array.from(finish?.options || [], option => [option.value, option.textContent]));
    return models.flatMap(model => Object.entries(model.variants).map(([id, skin]) => {
      const name = (ru && skin.name) || labels.get(id) || id;
      const family = id.startsWith("Gamma Doppler") ? "Гамма-волны" : id.startsWith("Doppler") ? "Волны" : "";
      const search = [model.name, model.alias, aliases[model.name] || "", id, name, skin.name || "", family].map(normalize).join(" ");
      return {id, model, skin, name, search, cents:skin.cents, imageSrc:skin.image};
    }));
  }

  function matchingSkin(row, terms) {
    const matches = (search, tags) => (!color.value || tags.includes(color.value))
      && terms.every(term => search.includes(term));
    if (matches(row.search, row.skin.colors)) return row;
    // Do not apply a wear-only tag or price to every exterior of this finish.
    const wear = row.skin.wears?.find(w => matches(row.search + " " + w.code.toLowerCase(), w.colors));
    if (wear) return { ...row, name:row.name + " · " + wear.code, code:wear.code,
      imageSrc:wear.image, cents:wear.cents };
  }

  function makeSkinCard({model, skin, name, imageSrc, cents, code}) {
    const card = model.card.cloneNode(true);
    card.hidden = false;
    card.removeAttribute("data-shown");
    card.dataset.cents = cents ?? "";
    card.href = skinPath + skin.slug + (code ? "#wear-" + code.toLowerCase() : "");
    card.querySelector(".kc-count").remove();
    const image = card.querySelector("img");
    image.loading = "lazy";
    image.src = imageSrc;
    image.alt = model.name + " | " + name;
    card.querySelector("strong").textContent = name;
    const price = card.querySelector(".kc-price");
    let type = card.querySelector(".kc-en");
    if (!type) {
      type = document.createElement("span");
      type.className = "kc-en";
      price.before(type);
    }
    type.removeAttribute("lang");
    type.textContent = model.name + (skin.souvenir ? (ru ? " · Сувенир" : " · Souvenir") : "");
    price.title = priceLabel + name;
    setPrice(price, cents);
    return card;
  }

  // Only measure the hovered label, including cards restored after filtering.
  grid.addEventListener("mouseover", ({target}) => {
    if (!target.matches(".kc-meta strong, .kc-en")) return;
    if (target.scrollWidth > target.clientWidth) target.title = target.textContent;
    else target.removeAttribute("title");
  });

  function renderPages(count) {
    pages.hidden = count < 2;
    if (pages.hidden) {
      numbers.replaceChildren();
      return;
    }
    pages.firstElementChild.disabled = page === 1;
    pages.lastElementChild.disabled = page === count;
    const start = Math.max(2, Math.min(page - 1, count - 3));
    const end = Math.min(count - 1, start + 2);
    const buttons = [];
    for (let i = 1; i <= count; i++) {
      if (i !== 1 && i !== count && (i < start || i > end)) {
        if (i === 2 || i === end + 1) {
          const gap = document.createElement("span");
          gap.textContent = "…";
          buttons.push(gap);
        }
        continue;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pagination-button";
      button.dataset.page = i;
      button.textContent = i;
      button.setAttribute("aria-label", (ru ? "Страница " : "Page ") + i);
      if (i === page) {
        button.setAttribute("aria-current", "page");
        button.classList.add("active");
      }
      buttons.push(button);
    }
    numbers.replaceChildren(...buttons);
  }

  function readAccessories(card) {
    const id = card.dataset.set;
    const {title, rows, base, event, localEvent} = data[id];
    const search = [title, event, localEvent].map(normalize).join(" ");
    const year = card.querySelector("time").dateTime.slice(0,4);
    const items = rows.map(([en, local, slug, image, grade, cents]) => {
      const match = en.match(/\((Holo|Gold|Glitter|Foil|Embroidered|Lenticular)[,)]/i);
      const finish = match ? match[1].toLowerCase() : "paper";
      return {en, ru:local || en, slug, grade, cents, finish, image:base + image};
    });
    return {id, card, title, year, search, items};
  }

  function accessoryCard(row, item) {
    const card = document.createElement("a");
    card.className = "kc-card kc-piece";
    card.href = item.slug ? skinPath + item.slug : row.card.querySelector(".kc-cover").href;
    const name = (ru ? item.ru : item.en).split(" | ")[0];
    card.title = name + " · " + row.title;
    card.innerHTML = '<div class="kc-art"><img alt="" loading="lazy" decoding="async" draggable="false"></div>' +
      '<div class="kc-meta"><strong></strong><span class="kc-en"></span><span class="kc-price"></span></div>';
    card.querySelector("img").src = item.image;
    card.querySelector("strong").textContent = name;
    card.querySelector(".kc-en").textContent = row.title;
    setPrice(card.querySelector(".kc-price"), item.cents);
    return card;
  }

  function updateGroup({row, matches, cheapest}) {
    const quote = row.card.querySelector(".kc-quote");
    quote.hidden = !cheapest?.slug;
    if (!quote.hidden) {
      quote.href = skinPath + cheapest.slug;
      quote.querySelector("b").textContent = "$" + usd.format(cheapest.cents / 100);
      quote.title = ru ? cheapest.ru : cheapest.en;
      quote.setAttribute("aria-label", quote.title + " · " + quote.textContent.trim());
    }
    showSamples(row, matches);
    return row.card;
  }

  function renderAccessories(terms) {
    root.classList.toggle("kc-skins", showSkins);
    empty.querySelector("strong").textContent = ru ? "Ничего не найдено" : "No results";
    heading.textContent = showSkins ? allLabel : modelHeading;
    switchView.querySelector("span").textContent = showSkins ? modelHeading : allLabel;
    pickers.forEach(picker => picker.sync());
    const limit = Number(max.value) * 100;
    const results = [];
    const seen = new Set();
    const byPrice = sort.value === "asc" || sort.value === "desc";
    const byTitle = sort.value === "name";
    const collator = byTitle && new Intl.Collator(ru ? "ru" : "en", {numeric:true, sensitivity:"base"});
    for (const row of sets) {
      if (year?.value && row.year !== year.value) continue;
      if (collection?.value && row.id !== collection.value) continue;
      const remaining = terms.filter(term => !row.search.includes(term));
      const matches = [];
      let cheapest;
      for (const item of row.items) {
        if (effect?.value && item.finish !== effect.value) continue;
        if (grade?.value && item.grade !== grade.value) continue;
        if (limit && (!item.cents || item.cents > limit)) continue;
        if (remaining.length) {
          item.search ??= normalize(item.en) + " " + normalize(item.ru);
          if (!remaining.every(term => item.search.includes(term))) continue;
        }
        if (showSkins) {
          // Event logos may be in several capsules. Deduplicate after filtering.
          if (item.slug && seen.has(item.slug)) continue;
          if (item.slug) seen.add(item.slug);
          results.push({row, item, cents:item.cents, title:ru ? item.ru : item.en});
        } else {
          matches.push(item);
          if (item.cents && (!cheapest || item.cents < cheapest.cents)) cheapest = item;
        }
      }
      if (matches.length) results.push({row, matches, cheapest, cents:cheapest?.cents, title:row.title});
    }
    if (sort.value === "old") results.reverse();
    if (byTitle) results.sort((a,b) => collator.compare(a.title, b.title));
    if (byPrice) results.sort(comparePrice);
    const count = Math.ceil(results.length / pageSize);
    page = Math.max(1, Math.min(page, count));
    const cards = results.slice((page-1)*pageSize, page*pageSize).map(result => {
      if (showSkins) return accessoryCard(result.row, result.item);
      if (byPrice) result.matches.sort(comparePrice);
      return updateGroup(result);
    });
    showResults(cards, results.length, count);
  }

  function readSet(card) {
    const {title, alias, items} = data[card.dataset.set];
    const type = card.dataset.kind;
    const search = [title, alias, type, type === "case" ? "кейс" : type === "terminal" ? "терминал" : "коллекция"].map(normalize).join(" ");
    for (const skin of items) {
      const model = skin.en.split(" | ")[0];
      skin.search = [skin.en, skin.ru, aliases[model] || ""].map(normalize).join(" ");
    }
    return {
      card, title, type, search, items, souvenir:items.some(s => s.souvenir),
      year:card.querySelector("time").dateTime.slice(0,4),
      cents:Number(card.dataset.cents) || null,
    };
  }

  // Draw only the visible page. The cover and price links remain usable without JS.
  function showSamples(row, matches) {
    const count = row.card.querySelector(".kc-count");
    const number = matches.length === row.items.length ? String(matches.length) : matches.length + "/" + row.items.length;
    count.lastChild.textContent = number;
    count.setAttribute("aria-label", (ru ? "Найдено " : "Matched ") + number);

    const strip = row.card.querySelector(".kc-samples");
    const selection = matches.slice(0,4);
    const key = selection.map(s => s.en).join("\n");
    if (row.preview === key) return;
    row.preview = key;
    strip.replaceChildren(...selection.map(skin => {
      const link = document.createElement("a");
      link.href = skin.slug ? skinPath + skin.slug : row.card.querySelector(".kc-cover").href;
      link.title = ru ? skin.ru : skin.en;
      link.setAttribute("aria-label", link.title);
      link.dataset.grade = skin.grade;
      const image = new Image();
      image.loading = "lazy";
      image.decoding = "async";
      image.draggable = false;
      image.alt = "";
      image.src = skin.image;
      link.append(image);
      if (selection.length === 1) {
        const label = document.createElement("span");
        if (accessories) {
          label.textContent = link.title.split(" | ")[0];
        } else {
          const [model, name] = link.title.split(" | ");
          const small = document.createElement("small");
          small.textContent = model;
          label.append(small, name || skin.en);
        }
        link.append(label);
      }
      return link;
    }));
  }

  function renderSets(terms) {
    if (max) {
      const terminals = kind.value === "terminal";
      if (terminals) max.value = "";
      max.parentElement.querySelector(".kc-trigger").disabled = terminals;
    }
    pickers.forEach(picker => picker.sync());
    const limit = Number(max?.value || 0) * 100;
    const visible = [];
    for (const row of sets) {
      if (year.value && row.year !== year.value) continue;
      if (limit && (!row.cents || row.cents > limit)) continue;
      if (kind.value === "regular" && row.souvenir) continue;
      if (["case","terminal"].includes(kind.value) && row.type !== kind.value) continue;
      const remaining = terms.filter(term => !row.search.includes(term));
      // Require all item constraints to match the very same skin.
      const matches = row.items.filter(skin =>
        (!weapon.value || skin.weapon === weapon.value) &&
        (!grade?.value || skin.grade === grade.value) &&
        (kind.value !== "souvenir" || skin.souvenir) &&
        remaining.every(term => skin.search.includes(term)));
      if (matches.length) visible.push({row, matches});
    }
    if (sort.value === "old") visible.reverse();
    if (sort.value === "name") visible.sort((a,b) => a.row.title.localeCompare(b.row.title, "en", {numeric:true}));
    if (sort.value === "size") visible.sort((a,b) => b.row.items.length - a.row.items.length);
    if (sort.value === "asc" || sort.value === "desc") visible.sort((a,b) => comparePrice(a.row,b.row));
    const count = Math.ceil(visible.length / pageSize);
    page = Math.max(1, Math.min(page, count));
    const cards = visible.slice((page-1)*pageSize, page*pageSize).map(({row,matches}) => {
      showSamples(row, matches);
      return row.card;
    });
    showResults(cards, visible.length, count);
  }

  function comparePrice(a,b) {
    if (!a.cents || !b.cents) return Number(!a.cents) - Number(!b.cents);
    return (sort.value === "asc" ? 1 : -1) * (a.cents - b.cents);
  }

  function render() {
    const terms = input.value.split(/\s+/).map(normalize).filter(Boolean);
    if (accessories) return renderAccessories(terms);
    if (sets) return renderSets(terms);
    const id = finish?.value || "";
    const skins = showSkins || terms.length > 0 || !!color.value;
    if (skins && sort.value === "count") sort.value = "";
    if (skins !== root.classList.contains("kc-skins")) {
      root.classList.toggle("kc-skins", skins);
      const section = firearm ? allLabel : finish
        ? (ru ? "Каталог ножей" : "All knife skins")
        : (ru ? "Скины перчаток" : "All glove skins");
      heading.textContent = skins ? section : modelHeading;
      switchView.querySelector("span").textContent = skins ? (ru ? "К типам" : "View types") : allLabel;
    }
    pickers.forEach(picker => picker.sync());
    for (const tile of tiles) {
      const active = tile.dataset.finish === id;
      if (active && tile.getAttribute("aria-pressed") !== "true") {
        // Scroll only the strip. A deep link must not jump the whole page.
        const strip = tile.parentElement;
        const frame = strip.getBoundingClientRect();
        const rect = tile.getBoundingClientRect();
        if (rect.left < frame.left || rect.right > frame.right) {
          strip.scrollLeft += rect.left - frame.left + (rect.width - frame.width) / 2;
        }
      }
      tile.setAttribute("aria-pressed", String(active));
    }
    root.classList.toggle("kc-specific", !!id);
    if (clear) clear.hidden = !id;
    const visible = [];
    const budget = Number(max.value) * 100;
    if (skins) skinRows ??= listSkins();
    for (const row of skins ? skinRows : models) {
      let result = row;
      if (skins) {
        if (id && row.id !== id) continue;
        result = matchingSkin(row, terms);
        if (!result) continue;
      } else {
        const variant = id ? row.variants[id] : null;
        if (id && !variant) continue;
        row.cents = id ? variant.cents : row.original.cents;
      }
      if (!budget || (result.cents && result.cents <= budget)) visible.push(result);
    }
    if (sort.value === "name") visible.sort((a,b) => a.name.localeCompare(b.name, ru ? "ru" : "en"));
    if (!skins && sort.value === "count") visible.sort((a,b) => Object.keys(b.variants).length - Object.keys(a.variants).length);
    if (sort.value === "asc" || sort.value === "desc") visible.sort(comparePrice);
    const count = skins ? Math.ceil(visible.length / pageSize) : 1;
    page = Math.max(1, Math.min(count, page));
    const next = new Map();
    const rows = skins ? visible.slice((page - 1) * pageSize, page * pageSize) : visible;
    const cards = rows.map(row => {
      if (skins) {
        const key = row.skin.slug + (row.code || "");
        const card = skinCards.get(key) || makeSkinCard(row);
        next.set(key, card);
        return card;
      }
      if ((row.card.dataset.shown || "") !== id) {
        preview(row, id ? row.variants[id] : null);
        row.card.dataset.shown = id;
      }
      return row.card;
    });
    skinCards = next;
    showResults(cards, visible.length, count);
  }

  function showResults(cards, size, count) {
    if (cards.length !== grid.children.length || cards.some((card,i) => card !== grid.children[i])) {
      grid.replaceChildren(...cards);
    }
    if (resetFilters) resetFilters.disabled = !showSkins && !input.value && !fields.some(field => field.value);
    total.textContent = size;
    empty.hidden = size > 0;
    renderPages(count);
  }

  function change(push = true, target = 1) {
    page = target;
    render();
    const url = new URL(location.href);
    if (page > 1) url.searchParams.set("page", page);
    else url.searchParams.delete("page");
    if (showSkins) url.searchParams.set("view", "skins");
    else url.searchParams.delete("view");
    for (const [key,value] of [["search",input.value.trim()], ...fields.map(el => [el.dataset.kc, el.value])]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history[push ? "pushState" : "replaceState"](history.state, "", url);
  }

  function restore() {
    opened?.close();
    const params = new URLSearchParams(location.search);
    input.value = params.get("search") || "";
    const requested = Number(params.get("page"));
    page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
    showSkins = !!switchView && params.get("view") === "skins";
    for (const field of fields) {
      field.value = params.get(field.dataset.kc) || "";
      if (field.selectedIndex < 0) field.selectedIndex = 0;
    }
    render();
  }
  pages.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const target = button.dataset.step ? page + Number(button.dataset.step) : Number(button.dataset.page);
    if (target === page) return;
    change(true, target);
    const title = root.querySelector("#kc-heading");
    title.focus({preventScroll:true});
    const top = Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom || 0,
      document.getElementById("PageTitle")?.getBoundingClientRect().bottom || 0);
    const delta = root.querySelector(".kc-controls").getBoundingClientRect().top - top - 12;
    if (delta < 0) window.scrollBy(0, delta);
  });
  switchView?.addEventListener("click", () => {
    if (finish) finish.value = "";
    showSkins = !root.classList.contains("kc-skins");
    if (!showSkins && !accessories) {
      input.value = "";
      color.value = "";
    }
    change();
  });
  clear?.addEventListener("click", () => { finish.value = ""; change(); finish.parentElement.querySelector(".kc-trigger").focus({preventScroll:true}); });
  input.addEventListener("input", () => change(false));
  for (const field of fields) field.addEventListener("change", () => change());
  for (const tile of tiles) tile.addEventListener("click", () => {
    finish.value = finish.value === tile.dataset.finish ? "" : tile.dataset.finish;
    change();
  });
  for (const reset of root.querySelectorAll("[data-reset]")) reset.addEventListener("click", () => {
    input.value = "";
    fields.forEach(field => field.selectedIndex = 0);
    showSkins = false;
    change();
    if (reset.closest(".kc-empty")) input.focus();
  });
  window.addEventListener("popstate", restore);
  restore();
})();
