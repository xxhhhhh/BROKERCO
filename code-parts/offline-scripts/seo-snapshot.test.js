const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFileSync } = require("node:child_process");
const { renderInventory, revision } = require("./seo-snapshot");

const stamp = "2026-12-23T09:33:18.835Z";
const marker = "<!-- inventory-updated-at: " + stamp + " -->";
const page = '<html><head>\n<title>Player</title>\n<link rel="stylesheet" href="/style.css">\n' +
  '<meta content="index" property="robots">\n<script type="application/ld+json">{"dateModified":"2020-01-01"}</script>\n' +
  marker + '\n</head><body><a class="weapon-selection-redir"><img src="a"></a>' +
  '<div class="skin red" weapon="knife"><img src="x"><div class="skin-amount">2</div>' +
  '<div class="skin-desc-name">Knife</div><div class="skin-price-info loading"></div></div>' +
  '<div class="topic-extra-info"><div class="topic-inventory-summary">Items: <span>2</span>, Value: <span></span></div>\n' +
  '<div class="topic-inventory-update">Checked: <span></span></div></div></body></html>';

test("inventory snapshot, missing quotes and check-only updates", () => {
  const prices = new Map([["knife", { min_price: 10, max_price: 12 }]]);
  const priced = renderInventory(page, prices);
  assert.doesNotMatch(priced, /12\.00\$/);
  assert.match(priced, /20\.00\$/);
  assert.match(priced, /23\.12\.2026/);
  assert.equal(renderInventory(priced, prices), priced);
  assert.doesNotMatch(renderInventory(priced, new Map([["other", {}]])), /20\.00\$/);
  const old = revision(page);
  assert.equal(revision(priced.replace("12-23", "12-24"), old).date, stamp);
  assert.equal(revision(priced.replace("Knife", "AWP").replace("12-23", "12-24"), old).date, stamp.replace("23T","24T"));
});

test("six locales, noindex exclusion, schema and idempotent output", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "seo-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, "code-parts/offline-scripts");
  fs.mkdirSync(dir, { recursive: true });
  for (const file of ["meta-and-sitemap.js", "seo-snapshot.js"])
    fs.copyFileSync(path.join(__dirname, file), path.join(dir, file));
  const read = f => fs.readFileSync(path.join(root, f), "utf8");
  const player = "topic/players/inventories/donk.html";
  fs.mkdirSync(path.dirname(path.join(root, player)), { recursive: true });
  for (const f of ["index.html","ru.html","pt.html","hi.html","tr.html","es.html",player])
    fs.writeFileSync(path.join(root, f), page);
  fs.writeFileSync(path.join(root,"hidden.html"), page.replace('content="index"', 'content="noindex"'));
  const run = () => execFileSync(process.execPath, [path.join(dir, "meta-and-sitemap.js")], {encoding:"utf8"});
  run();
  assert.match(read(player), /name="robots"/);
  assert.match(read(player), /loading="lazy"/);
  assert.ok(read(player).includes('"dateModified":"' + stamp + '"'));
  assert.ok(read("sitemap_topics.xml").includes("<lastmod>" + stamp));
  assert.doesNotMatch(read("sitemap_main.xml"), /hidden/);
  for (const lang of ["ru","es","pt","hi","tr"]) {
    assert.ok(read("sitemap.xml").includes("sitemap_main_" + lang + ".xml"));
    assert.ok(read("sitemap_main.xml").includes('hreflang="' + lang + '"'));
  }
  assert.match(run(), /HTML changed: 0, sitemaps changed: 0/);
});

test("Inventory prices a slab by exact sticker plus $0.49, including an empty slab", () => {
  const prices = new Map([
    ["sticker | ex6tenz (foil) | mlg columbus 2016", { min_price: 17.52 }],
    ["sticker slab | ex6tenz (foil) | mlg columbus 2016", { min_price: 35 }],
  ]);
  const render = name => renderInventory('<div class="skin pink" data-slab="1" skin-id="x" weapon="mlg-columbus-2016"><img src="x"><div class="skin-desc-name">' + name + '</div><div class="skin-price-info loading"></div></div>', prices);
  assert.ok(render("Sticker Slab | Ex6TenZ (Foil) | MLG Columbus 2016").includes("18.01$"));
  assert.ok(render("Sticker Slab").includes("0.49$"));
  assert.ok(!render("Sticker Slab | Ex6TenZ | MLG Columbus 2016").includes("18.01$"));
});
