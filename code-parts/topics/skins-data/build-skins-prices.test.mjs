import test from "node:test";
import assert from "node:assert/strict";
import { groupWeapons, appendDay, collect, fetchCatalog, parseFallback, quoteCurrent } from "./build-skins-prices.mjs";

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

test("Weapon slugs cover knives, gloves, vanilla and souvenir without stickers", () => {
  const rows = ["★ StatTrak™ Butterfly Knife | Fade (Factory New)", "★ Karambit",
    "★ Sport Gloves | Vice (Field-Tested)", "Souvenir SG 553 | Test (Minimal Wear)",
    "Sticker | AK-47"].map(market_hash_name=>({market_hash_name,prices:[ask("steam", 10)]}));
  const groups = groupWeapons(collect(rows), new Set(["butterfly-knife","karambit","sport-gloves","sg-553","sticker"]));
  assert.deepEqual([...groups.keys()],["butterfly-knife","karambit","sport-gloves","sg-553"]);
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
