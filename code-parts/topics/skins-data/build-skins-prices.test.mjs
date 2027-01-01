import test from "node:test";
import assert from "node:assert/strict";
import { fillSteamGaps, steamAsk, fillAccessories, groupWeapons, appendDay, collect, fetchCatalog, parseFallback, quoteCurrent } from "./build-skins-prices.mjs";

const now = Date.parse("2026-12-26T07:15:00Z");
const iso = (hours = 0) => new Date(now - hours * 3600000).toISOString();
const ask = (provider, price, count = 1) => ({ provider, price, count, updated_at: iso() });
const row = (...prices) => ({ market_hash_name: "Test", prices });

test("Both paid routes request only approved USD markets", async () => {
  for (const endpoint of ["items", "stickers"]) {
    await fetchCatalog(endpoint, "fixture", async (url, opts) => {
      assert.equal(url.origin + url.pathname, "https://api.skinstrack.com/v2/paid/" + endpoint);
      assert.equal(url.searchParams.get("providers"), "avanmarket,csdeals,csgo500,csgoempire,csmoney,cstrade,dmarket,lisskins,lootfarm,marketcsgo,rapidskins,shadowpay,skinswap,skinswap_cn,steam,whitemarket");
      assert.equal(url.searchParams.get("currency"), "USD");
      assert.equal(opts.headers["X-API-Key"], "fixture");
      assert.equal(url.searchParams.get("changes"), endpoint === "items" ? "true" : null);
      assert.equal(opts.redirect, "error");
      return { ok: true, json: () => [] };
    });
  }
});

test("Errors do not produce a catalog", async () => {
  await assert.rejects(fetchCatalog("items", ""), /SKINSTRACK_API_KEY/);
  await assert.rejects(fetchCatalog("items", "fixture", async () => ({ ok: false, status: 429 })), /429/);
  assert.throws(() => collect({}, now));
});

test("Excluded, unknown and unavailable asks cannot win", () => {
  const blocked = "buff163 buffmarket csfloat csmoney_trade ecosteam haloskins sihapp skinbaron skinflow skinout skinport skins uuskins waxpeer youpin unknown".split(" ");
  const offers = collect([row(...blocked.map(p => ask(p, 1)), ask("steam", 1, 0),
    ask("steam", 0), ask("steam", -1), ask("steam", null), ask("steam", Infinity),
    { ...ask("steam", 10), meta: {buy_order: 1} },
    { ...ask("csmoney", 5), updated_at: iso(7) }, ask("dmarket", 20))]);
  assert.deepEqual(quoteCurrent(offers.get("Test")), { min: 5, max: 10, provider: "csmoney" });
  assert.equal(collect([row(ask("skinport", 3))]).size, 0);
});

test("Doppler variants keep distinct prices and a shared minimum", () => {
  const name = "★ Karambit | Doppler (Factory New)";
  const offers = collect(["black-pearl","phase-1"].map((slug,i) => ({
    market_hash_name: name, slug: "karambit-doppler-factory-new-" + slug,
    prices: [ask("lisskins", 100 - i * 40)],
  })), now);
  assert.equal(quoteCurrent(offers.get(name)).min, 60);
  assert.equal(quoteCurrent(offers.get(name.replace("Doppler", "Doppler Black Pearl"))).min, 100);
  assert.equal(quoteCurrent(offers.get(name.replace("Doppler", "Doppler Phase 1"))).min, 60);
});

test("72h fallback only for approved v3 quotes", () => {
  const valid = { name: "Test", min_price: 1, max_price: 2, price_model: 3, provider: "steam", last_seen_at: iso(72) };
  assert.equal(parseFallback([valid], now).size, 1);
  for (const bad of [{ price_model: 2 }, { provider: "skinport" }, { last_seen_at: iso(73) },
    { last_seen_at: iso(-1) }, { max_price: 4 }]) {
    assert.equal(parseFallback([{ ...valid, ...bad }], now).size, 0);
  }
});

test("Skin detail contains active minimum per provider, isolated by wear and variant", () => {
  const name = "AK-47 | Redline (Field-Tested)";
  const offers = collect([
    { market_hash_name: name, prices: [ask("skinswap", 25), ask("skinswap_cn", 24), ask("steam", 23), ask("dmarket", 19), ask("steam", 22), ask("skinport", 3), ask("shadowpay", 1, 0)] },
    { market_hash_name: "StatTrak™ " + name, prices: [ask("steam", 44)] },
    { market_hash_name: "Other", prices: [ask("steam", 2)] },
  ]);
  const groups = groupWeapons(offers, new Set(["ak-47"]));
  const prices = groups.get("ak-47");
  assert.deepEqual(prices[name], { dmarket: 19, steam: 22, skinswap_cn: 24, skinswap: 25 });
  assert.equal(prices["StatTrak™ " + name].steam, 44);
  assert.equal(Object.keys(prices).length, 2);
  assert.equal(groups.size, 1);
  const first = appendDay({}, prices, "2026-12-25");
  assert.equal(first.rows[0][1], 19);
  assert.equal(first.rows[0][2], 44);
  assert.equal(appendDay(first, {}, "2026-12-25"), first);
  const next = appendDay(first, {"New":{steam:10}}, "2026-12-26");
  assert.deepEqual(next.rows[1], ["2026-12-26",null,null,10]);
  assert.equal(next.rows[0][1], 19);
});

test("Listing counts follow the winning quote for each market, wear and edition", () => {
  const name = "AK-47 | Redline (Field-Tested)";
  const mw = "AK-47 | Redline (Minimal Wear)";
  const counts = new Map();
  collect([
    { market_hash_name: name, prices: [ask("steam", 25, 30), ask("steam", 23, 12), ask("steam", 24, 21),
      ask("skinswap", 28, 4), ask("skinswap_cn", 24, 90), ask("dmarket", 10, 0), ask("skinport", 10, 99)] },
    { market_hash_name: mw, prices: [ask("steam", 50, 7)] },
    { market_hash_name: "StatTrak™ " + name, prices: [ask("steam", 45, 2)] },
  ], { counts });
  assert.deepEqual(counts.get(name), { steam: 12, skinswap: 4, skinswap_cn: 90 });
  assert.equal(counts.get(mw).steam, 7);
  assert.equal(counts.get("StatTrak™ " + name).steam, 2);
});

test("Weapon slugs cover knives, gloves, vanilla and souvenir and separate sticker prices", () => {
  const rows = ["★ StatTrak™ Butterfly Knife | Fade (Factory New)", "★ Karambit",
    "★ Sport Gloves | Vice (Field-Tested)", "Souvenir SG 553 | Test (Minimal Wear)",
    "Sticker | AK-47"].map(market_hash_name=>({market_hash_name,prices:[ask("steam", 10)]}));
  const groups = groupWeapons(collect(rows), new Set(["butterfly-knife","karambit","sport-gloves","sg-553","sticker"]));
  assert.deepEqual([...groups.keys()],["butterfly-knife","karambit","sport-gloves","sg-553","stickers"]);
});

test("Market stats follow the exact wear and edition, including valid zeroes", () => {
  const name = "AK-47 | Redline (Minimal Wear)";
  const stats = new Map();
  collect([
    { market_hash_name: name, prices: [ask("steam", 10)], liquidity: 95, price_changes: {"7d":-3,"1d":0,"30d":null} },
    { market_hash_name: "StatTrak™ " + name, prices: [ask("steam", 11)], liquidity: 0 },
    { market_hash_name: "Other", prices: [], liquidity: 110 }
  ], {stats});
  assert.deepEqual(stats.get(name), {liquidity:95, changes:{"7d":-3,"1d":0}});
  assert.deepEqual(stats.get("StatTrak™ " + name), {liquidity:0});
  assert.equal(stats.size, 2);
});

test("Accessory gaps use only matching active offers, without leaking the key", async () => {
  const offers = new Map([["Sticker | Existing", new Map([["steam", 10]])]]);
  const counts = new Map();
  const added = await fillAccessories(offers, counts, async (url, opts) => {
    assert.equal(opts.headers, undefined);
    return { ok: true, json: async () => url.includes("lis-skins") ? [
      {name:"Charm | New", count:3, price:4},
      {name:"Sticker | Existing", count:1, price:1},
      {name:"Sticker | None", count:0, price:1},
      {name:"Sticker Slab | New", count:1, price:1},
      {name:"AK-47 | Test", count:2, price:1},
    ] : { success:true, currency:"USD", items:[
      {market_hash_name:"Charm | New", volume:5, price:"3.50"},
      {market_hash_name:"Sticker | New", volume:1, price:"1.50"},
    ] } };
  });
  assert.equal(added, 3);
  assert.equal(quoteCurrent(offers.get("Sticker | Existing")).min, 1);
  assert.equal(quoteCurrent(offers.get("Charm | New")).min, 3.5);
  assert.equal(counts.get("Charm | New").marketcsgo, 5);
  const groups = groupWeapons(offers, new Set());
  assert.deepEqual(groups.get("charms")["Charm | New"], { marketcsgo:3.5, lisskins:4 });
  assert.deepEqual(groups.get("stickers")["Sticker | New"], { marketcsgo:1.5 });
  assert.deepEqual(groups.get("sticker-slabs")["Sticker Slab | New"], { lisskins:1 });
});

test("Steam competes on price and works as the only provider", () => {
  const name = "Sticker | 910 (Gold) | Singapore 2026";
  for (const [other, expected] of [[30, 12], [8, 8], [0, 12]]) {
    const offers = collect([{ market_hash_name: name, prices: [ask("steam",12), ask("dmarket",other)] }]);
    assert.equal(quoteCurrent(offers.get(name)).min, expected);
  }
});

test("Public Steam checks are USD only, exact, and never use median or volume", async () => {
  const name = "Sticker | a+b (Gold) | Singapore 2026";
  const steam = data => steamAsk(name, async (url, opts) => {
    assert.equal(url.origin, "https://steamcommunity.com");
    assert.equal(url.searchParams.get("market_hash_name"), name);
    assert.equal(url.searchParams.get("currency"), "1");
    assert.equal(opts.headers, undefined);
    return {ok:true,json: async()=>data};
  });
  assert.equal(await steam({success:true,lowest_price:"$1,200.20"}),1200.2);
  assert.equal(await steam({success:true,median_price:"$9.00",volume:"20"}),null);
  assert.equal(await steam({success:true,lowest_price:"$0.00"}),null);
  assert.equal(await steam({success:false,lowest_price:"$9.00"}),null);
});

test("Steam fills only gaps, rotates previously checked names and stops on rate limits", async () => {
  const names = ["A","B","C","D"].map(n=>"Sticker | "+n+" (Gold) | Singapore 2026");
  const offers = new Map([[names[0],new Map([["dmarket",1]])]]);
  const calls = [];
  const result = await fillSteamGaps(offers, names, {[names[1]]: now-1000}, now, async url => {
    calls.push(url.searchParams.get("market_hash_name"));
    if (calls.length === 2) return {ok:false,status:429};
    return {ok:true,json:async()=>({success:true,lowest_price:"$12.09"})};
  }, async()=>{});
  assert.deepEqual(calls, names.slice(2));
  assert.equal(result.found,1);
  assert.equal(offers.get(names[2]).get("steam"),12.09);
  assert.equal(result.checks[names[3]],undefined);
  assert.equal(offers.get(names[0]).get("dmarket"),1);
});

test("Keep imported Steam series separate from daily market minimums", () => {
  const name = "Sticker Slab | Example";
  const old = {steam:{[name]:[["2026-03-19",9]]},names:[name],rows:[]};
  const day = appendDay(old,{[name]:{steam:8, lisskins:6}},"2026-03-20");
  assert.deepEqual(day.rows,[["2026-03-20",6]]);
  assert.deepEqual(day.steam[name],[["2026-03-19",9],["2026-03-20",8]]);
  assert.equal(appendDay(day,{},"2026-03-20"),day);
  assert.equal(old.steam[name].length,1);
});

test("Agent pages keep all providers and counts from a full catalog", async () => {
  const name = "Michael Syfers | FBI Sniper";
  const agents = new Set([name]);
  const counts = new Map(), stats = new Map();
  const offers = collect([
    { market_hash_name: "Michael Syfers  | FBI Sniper", liquidity: 47,
      prices: [ask("rapidskins", 13, 4), ask("dmarket", 15, 6), ask("skinswap_cn", 17, 0)] },
    { market_hash_name: name, prices: [ask("csmoney", 14, 2)] },
  ], { counts, stats });
  await fillAccessories(offers, counts, async url => ({
    ok: true, json: async () => url.includes("lis-skins")
      ? [{name,price:16,count:7}]
      : {success:true,currency:"USD",items:[{market_hash_name:name,price:17,volume:9}]}
  }), agents);
  const result = groupWeapons(offers, new Set(), agents).get("agents");
  assert.deepEqual(result[name], {rapidskins:13,csmoney:14,dmarket:15,lisskins:16,marketcsgo:17});
  assert.deepEqual(counts.get(name), {rapidskins:4,csmoney:2,dmarket:6,lisskins:7,marketcsgo:9});
  assert.equal(stats.get(name).liquidity,47);
});

test("Liquidity survives missing offers and remains separate for slabs", async t => {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { writeWeapons } = await import("./build-skins-prices.mjs");
  const dir = await fs.mkdtemp(path.join(tmpdir(), "skin-stat-"));
  t.after(() => fs.rm(dir, {recursive:true, force:true}));
  const stats = new Map();
  const offers = collect([
    { market_hash_name:"Sticker | Test", liquidity:"0" },
    { market_hash_name:"Sticker | Test", price_changes:{"1d":2}, prices:[] },
    { market_hash_name:"Sticker Slab | Test", liquidity:35 },
    { market_hash_name:"Charm | Test", liquidity:75 },
    { market_hash_name:"Charm | Missing", liquidity:" " },
    { market_hash_name:"Charm | Invalid", liquidity:101 }
  ], {stats});
  await writeWeapons(offers, "2026-12-31T00:00:00Z", dir, false, null, stats);
  const get = async slug => JSON.parse(await fs.readFile(path.join(dir,"prices",slug+".json"),"utf8"));
  assert.equal((await get("stickers")).stats["Sticker | Test"].liquidity,0);
  assert.equal((await get("sticker-slabs")).stats["Sticker Slab | Test"].liquidity,35);
  assert.deepEqual((await get("charms")).stats, {"Charm | Test":{liquidity:75}});
  assert.deepEqual((await get("charms")).prices,{});
  const next = new Map([["Charm | Test", {changes:{"1d":-3}}]]);
  await writeWeapons(new Map(), "2027-01-01T00:00:00Z", dir, false, null, next);
  const charm = (await get("charms")).stats["Charm | Test"];
  assert.equal(charm.liquidity,75);
  assert.equal(charm.liquidity_at,"2026-12-31T00:00:00Z");
  assert.deepEqual(charm.changes,{"1d":-3});
  assert.equal((await get("stickers")).stats["Sticker | Test"].liquidity,0);
  assert.equal((await get("sticker-slabs")).stats["Sticker Slab | Test"].liquidity,35);
  await writeWeapons(new Map(), "2027-01-02T00:00:00Z", dir, false, null, new Map());
  const missing = (await get("charms")).stats["Charm | Test"];
  assert.equal(missing.liquidity_at,charm.liquidity_at);
  assert.equal(missing.changes,undefined);
  next.set("Charm | Test",{liquidity:0});
  await writeWeapons(new Map(), "2027-01-03T00:00:00Z", dir, false, null, next);
  assert.deepEqual((await get("charms")).stats["Charm | Test"],{liquidity:0});
});

test("Case pages use exact names, live offers, daily lows and last known liquidity", async t => {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { writeWeapons } = await import("./build-skins-prices.mjs");
  const dir = await fs.mkdtemp(path.join(tmpdir(), "skin-cases-"));
  const oldList = process.env.SKINS_LIST_DIR;
  t.after(async () => {
    if (oldList === undefined) delete process.env.SKINS_LIST_DIR;
    else process.env.SKINS_LIST_DIR = oldList;
    await fs.rm(dir, {recursive:true, force:true});
  });
  const name = "Fever Case";
  const list = path.join(dir, "skins-list");
  await fs.mkdir(list);
  await fs.writeFile(path.join(list, "cases.json"), JSON.stringify({[name]: {name}}));
  process.env.SKINS_LIST_DIR = list;
  const counts = new Map(), stats = new Map();
  const offers = collect([
    { market_hash_name:name, liquidity:42, price_changes:{"7d":3}, prices:[
      ask("steam", 0.83, 7), ask("dmarket", 0.61, 3), ask("skinswap", 0.47, 0)
    ] },
    { market_hash_name:"Other Case", prices:[ask("steam", 0.1)] },
    { market_hash_name:name + " Key", prices:[ask("dmarket", 0.1)] },
  ], { counts, stats });
  await fillAccessories(offers, counts, async url => ({
    ok:true, json:async () => url.includes("lis-skins")
      ? [{name,price:0.64,count:8}]
      : {success:true,currency:"USD",items:[{market_hash_name:name,price:0.59,volume:9}]}
  }), new Set(), new Set([name]));
  const get = async sub => JSON.parse(await fs.readFile(path.join(dir, sub, "cases.json"), "utf8"));
  await writeWeapons(offers, iso(), dir, false, counts, stats);
  const current = await get("prices");
  assert.deepEqual(current.prices, {[name]: {marketcsgo:0.59,dmarket:0.61,lisskins:0.64,steam:0.83}});
  assert.deepEqual(current.counts[name], {steam:7,dmarket:3,lisskins:8,marketcsgo:9});
  assert.deepEqual(current.stats[name], {liquidity:42,changes:{"7d":3}});
  assert.deepEqual((await get("history")).rows, [["2026-12-26",0.59]]);
  await writeWeapons(new Map(), iso(-24), dir, false, null, new Map());
  const missing = await get("prices");
  assert.deepEqual(missing.prices, {});
  assert.deepEqual(missing.stats[name], {liquidity:42,liquidity_at:iso()});
  assert.deepEqual((await get("history")).rows.at(-1), ["2026-12-27",null]);
});

test("Same UTC day fills late quotes and new names, keeping the first observation per item", () => {
  const d = "2027-01-01";
  const prev = {currency:"USD", names:["Fever Case","Chroma Case"],
    rows:[["2026-12-31",0.6], [d,0.53,null]], steam:{"Fever Case":[[d,0.9]],"Chroma Case":[]}};
  const before = structuredClone(prev);
  const quotes = {"Fever Case":{steam:0.99,dmarket:0.5}, "Chroma Case":{steam:4,dmarket:3.5},
    "Gallery Case":{dmarket:0.57}, "Empty Case":{}};
  const next = appendDay(prev, quotes, d);
  assert.deepEqual(prev, before);
  assert.deepEqual(next.names, ["Fever Case","Chroma Case","Gallery Case"]);
  assert.deepEqual(next.rows, [["2026-12-31",0.6], [d,0.53,3.5,0.57]]);
  assert.deepEqual(next.steam, {"Fever Case":[[d,0.9]],"Chroma Case":[[d,4]]});
  assert.equal(appendDay(next, quotes, d), next);
  assert.equal(appendDay(next, quotes, "2026-12-31"), next);
  assert.deepEqual(appendDay(next, {"Gallery Case":{steam:0.77}}, "2027-01-02").rows.at(-1),
    ["2027-01-02",null,null,0.77]);
});
