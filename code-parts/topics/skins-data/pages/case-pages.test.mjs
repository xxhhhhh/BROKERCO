import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { caseCatalog } from './case-pages.mjs';

const base = 'code-parts/topics/';
const json = file => JSON.parse(fs.readFileSync(base + file + '.json', 'utf8'));
const entries = json('cases').items;
const catalog = json('skins-list/cases');
const links = json('skin-page-index').cases;

test('Only tradable cases have a market item and a price route', () => {
  const cases = entries.filter(entry => !entry.id.endsWith('-terminal'));
  assert.deepEqual(Object.keys(catalog).sort(), cases.map(x => x.title).sort());
  assert.deepEqual(Object.keys(links).sort(), Object.keys(catalog).sort());
  for (const { id, title } of entries.filter(entry => entry.id.endsWith('-terminal'))) {
    assert.equal(links[title], undefined);
    for (const prefix of ['', 'ru/']) assert.equal(fs.existsSync(prefix + 'topic/skin/' + id + '.html'), false);
  }
  const sample = cases[0];
  assert.throws(() => caseCatalog([sample, sample], []), /Duplicate case/);
  assert.throws(() => caseCatalog([sample], [{slug:sample.id, en:{name:'Different'}}]), /Duplicate case/);
  assert.throws(() => caseCatalog([{...sample, id:'../invalid'}], []), /Invalid case/);
  assert.throws(() => caseCatalog([{...sample, title:'Test Terminal'}], []), /No tradable/);
});

test('Case pages retain exact market names and omit all wear and version controls', () => {
  for (const { id, title, img } of entries.filter(entry => !entry.id.endsWith('-terminal'))) {
    assert.equal(links[title], id);
    assert.equal(catalog[title].image, img);
    assert.equal(catalog[title].name, title);
    for (const prefix of ['', 'ru/']) {
      const file = prefix + 'topic/skin/' + id + '.html';
      const html = fs.readFileSync(file, 'utf8');
      const encoded = title.replaceAll('&', '&amp;');
      assert.ok(html.includes('data-weapon="cases" data-case="1" data-market-name="' + encoded + '"'), file);
      assert.ok(html.includes('href="/' + prefix + 'topic/cases/' + id + '"'), file);
      assert.ok(html.includes('href="/' + prefix + 'topic/items-type/cases"'), file);
      assert.ok(html.includes('class="gun" src="' + img + '"'), file);
      assert.ok(html.includes('class="rd-from"'), file);
      assert.doesNotMatch(html, /id="wears"|class="rd-box rd-prices"/);
      assert.ok(html.includes('id="liquidityScore"') && html.includes('id="offers"'), file);
      assert.ok(html.includes('class="rd-name-detail">' + (prefix ? 'Оружейный кейс' : 'Weapon case')), file);
      assert.doesNotMatch(html, /data-wear=|class="rd-versions"|class="rd-float"|{{\w+}}/);
      const paragraph = html.match(/<h2>(?:Описание|Description)<\/h2><p>(.*?)<\/p>/)?.[1];
      assert.ok(paragraph?.includes('href="/' + prefix + 'topic/skin/'), file);
    }
  }
});
