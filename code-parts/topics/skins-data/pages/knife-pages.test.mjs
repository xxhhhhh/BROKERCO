// From the repository root: node --test code-parts/topics/skins-data/pages/knife-pages.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => fs.readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const weapons = ['bayonet', 'bowie-knife', 'butterfly-knife'];
const catalogs = Object.fromEntries(weapons.map(w => [w, json('code-parts/topics/skins-list/' + w + '.json')]));
const pages = json(new URL('./skin-pages.json', import.meta.url)).filter(p => weapons.includes(p.weapon));
const labels = json('code-parts/search-config/translations.json');
const routes = json('code-parts/topics/skin-page-index.json');
const sites = new Set(json('code-parts/search-config/config.json').sites);
const crafts = json('code-parts/topics/sticker-crafts.json');

test('Knife catalog coverage and unique URLs', () => {
  for (const weapon of weapons) {
    assert.deepEqual(pages.filter(p => p.weapon === weapon).map(p => p.id).sort(),
      Object.keys(catalogs[weapon]).filter(id => catalogs[weapon][id].class !== 'notexist' && id !== 'Rust Coat BS').sort());
  }
  assert.equal(new Set(pages.map(p => p.slug)).size, pages.length);
});

for (const page of pages) test(page.slug, () => {
  const item = catalogs[page.weapon][page.id];
  const key = '/topic/skin/' + page.slug;
  assert.ok(sites.has(key));
  assert.equal(routes[page.weapon][page.id], page.slug);
  assert.equal(page.en.name, "★ " + item.name);
  const count = Math.min(3, crafts.filter(c => c.skin === item.name).length);
  for (const lang of ['en', 'ru']) {
    const url = (lang === 'ru' ? '/ru' : '') + key;
    const html = read('.' + url + '.html');
    const head = html.split('</head>')[0];
    const main = html.split('<main class="rd"')[1].split('</main>')[0];
    assert.equal(labels[key][lang].toLowerCase(), page[lang].name.toLowerCase());
    assert.equal(page[lang].steamSource, page.source);
    assert.ok(page[lang].description.length > 20);
    const canonical = head.match(/rel="canonical" href="([^"]+)"/)[1];
    assert.equal(new URL(canonical).pathname, url);
    assert.equal((head.match(/hreflang=/g) || []).length, 2);
    const graph = JSON.parse(head.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1])['@graph'];
    assert.equal(graph.find(node => node['@type'] === 'WebPage').url, canonical);
    assert.equal((main.match(/class="topic-grandbox rd-craft-card"/g) || []).length, count);
    assert.equal(main.includes('id="rd-crafts-title"'), count > 0);
    assert.equal((main.match(new RegExp('weapon="' + page.weapon + '" tabindex', 'g')) || []).length, 10);
    const wears = [...main.matchAll(/data-image="([^"]+)" data-from="([\d.]+)" data-to="([\d.]+)"/g)];
    assert.ok(html.includes('data-market-name="' + page.en.name + '"'));
    assert.ok(html.includes('/topic/items/' + page.weapon + '"'));
    assert.match(html, /class="item-topic-grandbox rd-preview rd-card"/);
    assert.ok(html.includes('class="rd-from"'));
    assert.match(main, /class="rd-versions">.*?data-version="1"[^>]*>StatTrak™<\/button>/);
    if (page.id === 'Vanilla') {
      assert.equal(page.float, null);
      assert.equal(wears.length, 0);
      assert.doesNotMatch(main, /id="wears"|rd-prices/);
      assert.ok(html.includes('class="gun" src="' + item.image + '"'));
      assert.ok(!main.includes('rd-float-bar'));
      continue;
    }
    assert.equal(+wears[0][2], +(page.float[0] * 100).toFixed(4));
    assert.equal(+wears.at(-1)[3], +(page.float[1] * 100).toFixed(4));
    for (const [, image] of wears) assert.ok(fs.existsSync('.' + image), image);
  }
});
