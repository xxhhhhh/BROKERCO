const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { run } = require('./import-wear-images.cjs');
const { inventoryImage } = require('./skin-wear.cjs');

test('deduplicate Steam icons, preserve the base, and resume without fetching', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wear-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, 'code-parts/topics/skins-list/ak-47.json');
  const base = '/img/skins/ak-47/redline.webp';
  const name = 'AK-47 | Redline';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.mkdirSync(path.dirname(path.join(root, base)), { recursive: true });
  fs.writeFileSync(path.join(root, base), 'original');
  fs.writeFileSync(file, JSON.stringify({ Redline: { name, image: base } }));
  const rows = ['Minimal Wear', 'Field-Tested', 'Well-Worn'].map((wear, i) => ({
    market_hash_name: name + ' (' + wear + ')', icon_url: i ? 'a'.repeat(20) : 'b'.repeat(20)
  }));
  let calls = 0;
  const load = async id => { calls++; return Buffer.from(id); };
  assert.equal((await run(rows, root, load)).added, 3);
  const old = fs.readFileSync(file, 'utf8');
  const { Redline: skin } = JSON.parse(old);
  assert.equal(inventoryImage(skin, 'StatTrak™ ' + name + ' (Minimal Wear)'), base.replace('.webp','-minimal-wear.webp'));
  assert.equal(inventoryImage(skin, 'Souvenir ' + name + ' (Well-Worn)'), skin['image-ft']);
  assert.notEqual(skin['image-mw'], skin['image-ft']);
  assert.equal(inventoryImage(skin, name + ' (Battle-Scarred)'), base);
  assert.equal(inventoryImage(skin, name), base);
  assert.equal((await run(rows, root, load)).added, 0);
  assert.equal(calls, 2);
  assert.equal(fs.readFileSync(file, 'utf8'), old);
});
