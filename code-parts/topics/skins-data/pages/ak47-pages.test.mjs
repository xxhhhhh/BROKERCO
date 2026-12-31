// From the repository root: node --test code-parts/topics/skins-data/pages/ak47-pages.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => fs.readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const catalog = json('code-parts/topics/skins-list/ak-47.json');
const pages = json(new URL('./skin-pages.json', import.meta.url)).filter(p => p.weapon === 'ak-47');
const labels = json('code-parts/search-config/translations.json');
const sites = new Set(json('code-parts/search-config/config.json').sites);
const crafts = json('code-parts/topics/sticker-crafts.json');

test('AK-47 catalog coverage and unique URLs', () => {
  assert.deepEqual(pages.map(p => p.id).sort(), Object.keys(catalog).sort());
  assert.equal(new Set(pages.map(p => p.slug)).size, pages.length);
});

for (const page of pages) test(page.slug, () => {
  const item = catalog[page.id];
  const key = '/topic/skin/' + page.slug;
  assert.ok(sites.has(key));
  assert.equal(page.en.name, item.name);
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
    assert.equal((main.match(/weapon="ak-47" tabindex/g) || []).length, 10);
    const wears = [...main.matchAll(/data-image="([^"]+)" data-from="([\d.]+)" data-to="([\d.]+)"/g)];
    assert.equal(+wears[0][2], +(page.float[0] * 100).toFixed(4));
    assert.equal(+wears.at(-1)[3], +(page.float[1] * 100).toFixed(4));
    for (const [, image] of wears) assert.ok(fs.existsSync('.' + image), image);
  }
});
