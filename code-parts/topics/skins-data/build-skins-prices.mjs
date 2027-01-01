import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DATA_DIR = process.env.SKINS_PRICES_DATA_DIR || "code-parts/topics/skins-data";
const FALLBACK_FILE = path.join(DATA_DIR, "skins-prices.fallback.json");
const OUT_FILE = path.join(DATA_DIR, "skins-prices.json");
const META_FILE = path.join(DATA_DIR, "skins-prices.meta.json");

const PROVIDERS = [
  "avanmarket", "csdeals", "csgo500", "csgoempire", "csmoney",
  "cstrade", "dmarket", "lisskins", "lootfarm", "marketcsgo",
  "rapidskins", "shadowpay", "skinswap", "skinswap_cn", "steam", "whitemarket",
];
const MAX_REASONABLE_MULTIPLIER = 3;
const FALLBACK_MAX_AGE_HOURS = 72;
const PRICE_MODEL_VERSION = 3;

function price(v) {
  if (v === null || v === undefined || v === "") return null;
  let n;
  if (typeof v === "number") {
    n = v;
  } else if (typeof v === "string") {
    let s = v.trim().replace(/[$€£\s]/g, "");
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replaceAll(",", "");
    else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(",", ".");
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    n = Number(s);
  } else {
    return null;
  }
  return Number.isFinite(n) && n > 0 ? n : null;
}

function normalizeName(v) {
  return typeof v === "string" ? v.trim() : "";
}

function roundUsd(v) {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

async function readJson(file, optional = false) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch (error) {
    if (optional && error?.code === "ENOENT") return [];
    throw error;
  }
}

async function fetchCatalog(endpoint, key, request = fetch) {
  if (!key?.trim()) throw new Error("Missing SKINSTRACK_API_KEY");
  const url = new URL("https://api.skinstrack.com/v2/paid/" + endpoint);
  url.searchParams.set("providers", PROVIDERS.join(","));
  url.searchParams.set("currency", "USD");
  if (endpoint === "items") url.searchParams.set("changes", "true");
  const response = await request(url, {
    headers: { "X-API-Key": key.trim() }, redirect: "error", signal: AbortSignal.timeout(180000),
  });
  if (!response.ok) throw new Error("SkinsTrack " + endpoint + ": HTTP " + response.status);
  return response.json();
}

function itemNames(item) {
  const name = normalizeName(item?.market_hash_name).replace(/\s+/g," ");
  if (!name) return [];
  const phase = /-(phase-[1-4]|black-pearl|ruby|sapphire|emerald)$/.exec(item.slug || "");
  if (!phase || !/Doppler \([^)]+\)$/.test(name)) return [name];
  const label = phase[1].split("-").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
  return [name, name.replace("Doppler (", "Doppler " + label + " (")];
}

function collect(rows, { counts, stats } = {}) {
  if (!Array.isArray(rows)) throw new Error("Invalid SkinsTrack catalog");
  const offers = new Map();
  for (const item of rows) {
    if (!item) continue;
    const names = itemNames(item);
    if (stats && names.length) {
      const metrics = {};
      const score = typeof item.liquidity === "string" && item.liquidity.trim() ? Number(item.liquidity) : item.liquidity;
      if (Number.isFinite(score) && score >= 0 && score <= 100) {
        metrics.liquidity = score;
      }
      const changes = {};
      for (const period of ["1d","7d","14d","30d","90d"]) {
        const value = item.price_changes?.[period];
        if (Number.isFinite(value)) changes[period] = value;
      }
      if (Object.keys(changes).length) metrics.changes = changes;
      // Do not assign phase-specific statistics to the generic Doppler.
      if (Object.keys(metrics).length) stats.set(names.at(-1), { ...stats.get(names.at(-1)), ...metrics });
    }
    if (!Array.isArray(item.prices)) continue;
    for (const q of item.prices) {
      if (!PROVIDERS.includes(q?.provider) || !Number.isInteger(q.count) || q.count < 1) continue;
      if (!Number.isFinite(q.price) || q.price <= 0 || roundUsd(q.price) <= 0) continue;
      for (const name of names) {
        if (!offers.has(name)) offers.set(name, new Map());
        const byMarket = offers.get(name);
        // Keep the listing count from the same quote as the displayed price.
        if (q.price >= (byMarket.get(q.provider) ?? Infinity)) continue;
        byMarket.set(q.provider, q.price);
        if (counts) {
          if (!counts.has(name)) counts.set(name, {});
          counts.get(name)[q.provider] = q.count;
        }
      }
    }
  }
  return offers;
}

function quoteCurrent(byMarket) {
  if (!byMarket?.size) return null;
  const [provider, min] = [...byMarket].sort((a,b) => a[1] - b[1] || a[0].localeCompare(b[0]))[0];
  const max = Math.max(...[...byMarket.values()].filter(v => v <= min * MAX_REASONABLE_MULTIPLIER));
  return { min: roundUsd(min), max: roundUsd(max), provider };
}

function isRecent(timestamp, nowMs) {
  if (typeof timestamp !== "string") return false;
  const seenMs = Date.parse(timestamp);
  const ageMs = nowMs - seenMs;
  return Number.isFinite(seenMs) && ageMs >= 0 && ageMs <= FALLBACK_MAX_AGE_HOURS * 3_600_000;
}

function parseFallback(raw, nowMs) {
  const result = new Map();
  if (!Array.isArray(raw)) return result;
  for (const item of raw) {
    const name = normalizeName(item?.name);
    const min = price(item?.min_price);
    const max = price(item?.max_price);
    if (!name || min === null || max === null) continue;
    if (!PROVIDERS.includes(item.provider)) continue;
    if (item?.price_model !== PRICE_MODEL_VERSION || !isRecent(item?.last_seen_at, nowMs)) continue;
    if (max < min || max > roundUsd(min * MAX_REASONABLE_MULTIPLIER)) continue;
    result.set(name, { min, max, provider: item.provider, last_seen_at: item.last_seen_at });
  }
  return result;
}

function sorted(items) {
  return items.sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function accessoryGroup(name, cases) {
  if (cases?.has(name)) return "cases";
  if (name === "Sticker Slab" || name.startsWith("Sticker Slab | ")) return "sticker-slabs";
  if (name.startsWith("Sticker | ")) return "stickers";
  if (/^(?:Souvenir )?Charm \| /.test(name)) return "charms";
  return null;
}

export async function steamAsk(name, request = fetch) {
  const url = new URL("https://steamcommunity.com/market/priceoverview/");
  url.search = new URLSearchParams({ appid: "730", currency: "1", market_hash_name: name });
  const res = await request(url, { signal: AbortSignal.timeout(12000), redirect: "error" });
  if (!res.ok) throw new Error("Steam HTTP " + res.status);
  const data = await res.json();
  if (data?.success !== true || !/^\$?(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2}$/.test(data.lowest_price)) return null;
  return price(data.lowest_price);
}

async function accessoryCatalog() {
  const list = process.env.SKINS_LIST_DIR || "code-parts/topics/skins-list";
  const names = new Set();
  for (const file of (await fs.readdir(list)).sort()) {
    if (!file.endsWith(".json")) continue;
    const rows = await readJson(path.join(list, file));
    for (const row of Object.values(rows)) {
      const name = normalizeName(row?.name);
      if (accessoryGroup(name)) names.add(name);
    }
  }
  const slabs = await readJson(path.join(DATA_DIR,"sticker-slabs.json"),true);
  for (const name of Object.keys(slabs)) names.add(name);
  return names;
}

// Rotate checks across builds. Give newer tournaments priority without
// starving older collections. Only current lowest asks can enter live data.
export async function fillSteamGaps(offers, catalog, previous, now, request = fetch,
  pause = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const checks = {};
  const recent = [], older = [];
  for (const name of catalog) {
    if (offers.has(name) || !accessoryGroup(name)) continue;
    const checked = previous?.[name];
    if (Number.isFinite(checked) && checked <= now && checked > 0) checks[name] = checked;
    const year = Number(/ (20\d\d)$/.exec(name)?.[1]);
    const priority = year >= new Date(now).getUTCFullYear() - 1 || accessoryGroup(name) === "charms";
    (priority ? recent : older).push(name);
  }
  const byTime = (a,b) => (checks[a] || 0) - (checks[b] || 0) || a.localeCompare(b,"en");
  recent.sort(byTime);
  older.sort(byTime);
  const pilots = [...catalog].filter(n => n === "Sticker Slab | Partyboy (Lenticular)" && !offers.has(n));
  const queue = [...new Set([...pilots, ...recent.splice(0,48), ...older.splice(0,16), ...recent, ...older])].slice(0,64);
  let asked = 0, found = 0;
  if (PROVIDERS.includes("steam")) for (const name of queue) {
    if (asked) await pause(3200);
    asked++;
    try {
      const value = await steamAsk(name, request);
      checks[name] = now;
      if (value !== null) {
        offers.set(name, new Map([["steam", value]]));
        found++;
      }
    } catch (error) {
      console.warn("Steam gap checks paused:", error.message);
      break;
    }
  }
  return { asked, found, checks };
}

// Compare direct offers too. Public feeds never receive the paid API key.
export async function fillAccessories(offers, counts, request = fetch, agents = new Set(), cases) {
  const sources = {
    lisskins: "https://lis-skins.com/market_export_json/csgo.json",
    marketcsgo: "https://market.csgo.com/api/v2/prices/USD.json",
  };
  const initialSize = offers.size;
  await Promise.all(Object.entries(sources).map(async ([provider, url]) => {
    if (!PROVIDERS.includes(provider)) return;
    try {
      const response = await request(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      const lis = provider === "lisskins";
      const entries = lis ? data : data?.success && data.currency === "USD" && data.items;
      if (!Array.isArray(entries) || !entries.length) throw new Error("Invalid catalog");
      for (const row of entries) {
        const name = normalizeName(lis ? row?.name : row?.market_hash_name).replace(/\s+/g," ");
        if (!accessoryGroup(name, cases) && !agents.has(name)) continue;
        const count = Number(lis ? row.count : row.volume);
        const value = Number(row.price);
        if (!Number.isInteger(count) || count < 1 || !Number.isFinite(value) || roundUsd(value) <= 0) continue;
        if (!offers.has(name)) offers.set(name, new Map());
        const quotes = offers.get(name);
        if (value >= (quotes.get(provider) ?? Infinity)) continue;
        quotes.set(provider, value);
        if (!counts.has(name)) counts.set(name, {});
        counts.get(name)[provider] = count;
      }
    } catch (error) {
      console.warn("Optional accessory feed unavailable:", provider, error.message);
    }
  }));
  return offers.size - initialSize;
}

// Prices are grouped by the same slugs as skins-list. No page registry.
export function groupWeapons(offers, slugs, agents = new Set(), cases) {
  const groups = new Map();
  for (const [name, markets] of offers) {
    const plain = name.replace(/^(?:★ )?(?:StatTrak™ |Souvenir )?/, "");
    const weapon = plain.split(" | ")[0];
    const canonical = name.replace(/\s+/g," ");
    const accessory = agents.has(canonical) ? "agents" : accessoryGroup(canonical, cases);
    if (!accessory && !name.startsWith("★ ") && !/ \((Battle-Scarred|Well-Worn|Field-Tested|Minimal Wear|Factory New)\)$/.test(name)) continue;
    const slug = accessory || weapon.toLowerCase().replaceAll(" ", "-");
    if ((!accessory && !slugs.has(slug)) || !markets.size) continue;
    if (!groups.has(slug)) groups.set(slug, {});
    groups.get(slug)[slug === "agents" || slug === "cases" ? canonical : name] = Object.fromEntries([...markets]
      .sort(([a,x],[b,y]) => x-y || a.localeCompare(b))
      .map(([id,value]) => [id, roundUsd(value)]));
  }
  return groups;
}

// Append one UTC sample per day. New columns never reorder earlier observations.
export function appendDay(previous, prices, day) {
  const { names = [], rows = [] } = previous;
  const last = rows.at(-1);
  if (last && last[0] > day) return previous;
  const sameDay = last?.[0] === day;
  // Later runs may be the first to see a rare item. Keep the day's first
  // quote for each market name and fill only the columns still missing.
  const columns = [...names];
  const known = new Set(names);
  const row = sameDay ? last.slice() : [day, ...names.map(() => null)];
  let changed = !sameDay;
  const minimum = offers => {
    if (!offers) return null;
    const value = Math.min(...Object.values(offers));
    return Number.isFinite(value) && value > 0 ? value : null;
  };
  for (let i = 0; i < names.length; i++) {
    if (row[i+1] != null) continue;
    const value = minimum(prices[names[i]]);
    if (value !== null) {
      row[i+1] = value;
      changed = true;
    }
  }
  for (const name of Object.keys(prices).filter(n => !known.has(n)).sort()) {
    const value = minimum(prices[name]);
    if (value === null) continue;
    columns.push(name);
    row[columns.length] = value;
    changed = true;
  }
  let steam = previous.steam;
  for (const [name, points] of Object.entries(previous.steam || {})) {
    const ask = prices[name]?.steam;
    if (Number.isFinite(ask) && ask > 0 && (!points.length || points.at(-1)[0] < day)) {
      if (steam === previous.steam) steam = { ...steam };
      steam[name] = [...points, [day, ask]];
      changed = true;
    }
  }
  if (!changed) return previous;
  const next = { ...previous, currency: "USD", names: columns,
    rows: sameDay ? [...rows.slice(0, -1), row] : [...rows, row] };
  if (steam) next.steam = steam;
  return next;
}

async function saveJson(file, data) {
  await fs.writeFile(file + ".tmp", JSON.stringify(data) + "\n", "utf8");
  await fs.rename(file + ".tmp", file);
}

export async function agentNames(list = process.env.SKINS_LIST_DIR || "code-parts/topics/skins-list") {
  const slugs = (await fs.readdir(list)).filter(f => f.endsWith(".json")).map(f=>f.slice(0,-5));
  const agents = new Set();
  for (const slug of slugs) if (slug.startsWith("agents-")) {
    for (const row of Object.values(await readJson(path.join(list, slug + ".json")))) agents.add(row.name);
  }
  return agents;
}

// Only explicitly listed, tradable cases have market pages. Do not infer
// membership from a word in a price feed (capsules and keys are separate).
async function caseNames(list) {
  const cases = new Set();
  const catalog = await readJson(path.join(list, "cases.json"), true);
  for (const [id, row] of Object.entries(catalog)) {
    const name = normalizeName(row?.name);
    if (name && !/Terminal$/i.test(name) && !/-terminal$/i.test(row.id || id)) cases.add(name);
  }
  return cases;
}

async function namedItems(list = process.env.SKINS_LIST_DIR || "code-parts/topics/skins-list") {
  const [agents, cases] = await Promise.all([agentNames(list), caseNames(list)]);
  return { agents, cases };
}

export async function writeWeapons(offers, generatedAt, root = DATA_DIR, partial = false, counts = null, stats = null, listed = null) {
  const list = process.env.SKINS_LIST_DIR || "code-parts/topics/skins-list";
  const slugs = new Set((await fs.readdir(list)).filter(f => f.endsWith(".json")).map(f => f.slice(0,-5)));
  const { agents, cases } = listed ?? await namedItems(list);
  const groups = groupWeapons(offers, slugs, agents, cases);
  const current = path.join(root, "prices"), archive = path.join(root, "history");
  await fs.mkdir(current, {recursive:true});
  await fs.mkdir(archive, {recursive:true});
  for (const file of await fs.readdir(current)) {
    if (file.endsWith(".json") && !file.startsWith("group-") && file !== "partyboy-lenticular.json" && !groups.has(file.slice(0,-5))) groups.set(file.slice(0,-5), {});
  }
  // Items without wear can have liquidity even without a supported offer.
  const activity = new Map();
  if (stats) for (const [name, metrics] of stats) {
    const group = agents.has(name) ? "agents" : accessoryGroup(name, cases);
    if (!group) continue;
    if (!groups.has(group)) groups.set(group, {});
    if (!activity.has(group)) activity.set(group, {});
    activity.get(group)[name] = metrics;
  }
  for (const [slug, prices] of groups) {
    const file = path.join(archive, slug + ".json");
    let previous = {};
    try { previous = await readJson(file); }
    catch (err) { if (err.code !== "ENOENT") throw err; }
    const daily = appendDay(previous, prices, generatedAt.slice(0,10));
    if (daily !== previous) await saveJson(file, daily);
    const target = path.join(current, slug + ".json");
    const metrics = activity.get(slug) ?? Object.fromEntries(
      Object.keys(prices).filter(n => stats?.has(n)).map(n => [n, stats.get(n)])
    );
    // Carry only the last valid score for this exact market name, never old offers or changes.
    const prior = await readJson(target, true);
    for (const [name, last] of Object.entries(prior.stats || {})) {
      const score = last?.liquidity;
      if (!Number.isFinite(score) || score < 0 || score > 100) continue;
      const fresh = metrics[name] ?? stats?.get(name);
      if (Number.isFinite(fresh?.liquidity) && fresh.liquidity >= 0 && fresh.liquidity <= 100) {
        metrics[name] = fresh;
        continue;
      }
      metrics[name] = { ...fresh, liquidity: score, liquidity_at: last.liquidity_at || prior.generated_at,
        ...(last.liquidity_source ? { liquidity_source: last.liquidity_source } : {}) };
    }
    await saveJson(target, {
      generated_at: generatedAt, currency: "USD", ...(partial ? {partial:true} : {}), prices,
      ...(stats || Object.keys(metrics).length ? { stats: metrics } : {}),
      ...(counts ? { counts: Object.fromEntries(Object.keys(prices).map(name => [name, counts.get(name) || {}])) } : {}),
    });
  }
}

async function main(request = fetch) {
  const key = process.env.SKINSTRACK_API_KEY;
  const [items, stickers, fallbackRaw] = await Promise.all([
    fetchCatalog("items", key, request), fetchCatalog("stickers", key, request), readJson(FALLBACK_FILE, true),
  ]);
  const now = process.env.SKINS_PRICES_NOW_ISO ? new Date(process.env.SKINS_PRICES_NOW_ISO) : new Date();
  if (!Number.isFinite(now.getTime())) throw new Error("Invalid SKINS_PRICES_NOW_ISO");
  const nowIso = now.toISOString();

  const counts = new Map();
  const stats = new Map();
  const offers = collect(items, { counts, stats });
  // Optional one-time export for the offline image importer. No extra API call.
  if (process.env.SKINS_WEAR_CATALOG) {
    const icons = items.filter(row => row?.icon_url)
      .map(({ market_hash_name, slug, icon_url }) => ({ market_hash_name, slug, icon_url }));
    await fs.writeFile(process.env.SKINS_WEAR_CATALOG, JSON.stringify(icons));
  }
  const stickerOffers = collect(stickers, { counts, stats });
  if (offers.size < 10000 || stickerOffers.size < 5000) {
    throw new Error("Insufficient active SkinsTrack prices; keeping previous files");
  }
  for (const [name, quotes] of stickerOffers) {
    if (!offers.has(name)) offers.set(name, new Map());
    const target = offers.get(name);
    for (const [market, value] of quotes) target.set(market, Math.min(target.get(market) ?? Infinity, value));
  }
  const listed = await namedItems();
  const supplemental = await fillAccessories(offers, counts, request, listed.agents, listed.cases);
  const priorMeta = await readJson(META_FILE, true);
  const steam = await fillSteamGaps(offers, await accessoryCatalog(), priorMeta.steam?.checks, now.getTime(), request);
  const active = Object.fromEntries(PROVIDERS.map(p => [p, 0]));
  for (const markets of offers.values()) for (const p of markets.keys()) active[p]++;
  const fallbackMap = parseFallback(fallbackRaw, now.getTime());
  const names = new Set([...offers.keys(), ...fallbackMap.keys()]);
  const merged = [];
  const nextFallback = [];
  let live = 0;
  let recent = 0;

  for (const name of names) {
    const current = quoteCurrent(offers.get(name));
    const previous = fallbackMap.get(name);
    if (current) {
      merged.push({ name, provider: current.provider, min_price: current.min, max_price: current.max, price_status: "live" });
      nextFallback.push({
        name, provider: current.provider, min_price: current.min, max_price: current.max,
        last_seen_at: nowIso, price_model: PRICE_MODEL_VERSION,
      });
      live++;
    } else if (previous) {
      // Recent, verified previous snapshots are allowed, but explicitly marked
      // as NOT live and automatically expire after 72 hours.
      merged.push({
        name, provider: previous.provider, min_price: previous.min, max_price: previous.max,
        price_status: "last_seen", last_seen_at: previous.last_seen_at,
      });
      nextFallback.push({
        name, provider: previous.provider, min_price: previous.min, max_price: previous.max,
        last_seen_at: previous.last_seen_at, price_model: PRICE_MODEL_VERSION,
      });
      recent++;
    }
  }

  sorted(merged);
  sorted(nextFallback);

  const meta = {
    generated_at: nowIso,
    currency: "USD",
    pricing_method: "minimum active offer / representative current upper bound",
    source: "SkinsTrack v2",
    supplemental_accessories: supplemental + steam.found,
    steam,
    raw_items: { items: items.length, stickers: stickers.length },
    unique_active: active,
    published: { total: merged.length, live, last_seen: recent },
    recent_fallback_max_age_hours: FALLBACK_MAX_AGE_HOURS,
    price_model: PRICE_MODEL_VERSION,
  };

  await writeWeapons(offers, nowIso, DATA_DIR, false, counts, stats, listed);
  await fs.mkdir(DATA_DIR, { recursive: true });
  await Promise.all([
    fs.writeFile(OUT_FILE, JSON.stringify(merged), "utf8"),
    fs.writeFile(FALLBACK_FILE, JSON.stringify(nextFallback), "utf8"),
    fs.writeFile(META_FILE, JSON.stringify(meta, null, 2) + "\n", "utf8"),
  ]);
  console.log(`Published ${merged.length} prices (${live} live, ${recent} recent fallback)`);
  console.log(`Saved ${OUT_FILE}, ${FALLBACK_FILE}, ${META_FILE}`);
}

// Allow direct execution by GitHub Actions, while exporting helpers for tests.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => { console.error(err); process.exitCode = 1; });
}

export { PROVIDERS, collect, fetchCatalog, main, parseFallback, quoteCurrent, isRecent };
