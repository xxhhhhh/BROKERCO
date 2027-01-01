import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const base = 'code-parts/topics/';
const json = file => JSON.parse(fs.readFileSync(base + file + '.json', 'utf8'));
const index = json('skin-page-index');
const groups = json('charms').items;

for (const {id} of groups) test('Charm cards and localized detail pages: ' + id, () => {
  for (const [key,item] of Object.entries(json('skins-list/' + id))) {
    const slug = index[id][key];
    assert.ok(slug?.startsWith('charm-'), item.name);
    for (const prefix of ['', 'ru/']) {
      const html = fs.readFileSync(prefix + 'topic/skin/' + slug + '.html','utf8');
      assert.ok(html.includes('data-weapon="charms" data-charm="1"'));
      assert.ok(html.includes('href="/' + prefix + 'topic/charms/' + id + '.html"'));
      assert.ok(html.includes('src="' + item.image + '"'));
      assert.ok(html.includes('class="rd-from"'));
      assert.doesNotMatch(html, /id="wears"|data-wear=|class="rd-versions"|rd-prices/);
    }
  }
});
