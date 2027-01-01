import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root='code-parts/topics/';
const json=f=>JSON.parse(fs.readFileSync(root+f+'.json','utf8'));
const page=json('skins-data/pages/skin-pages').find(p=>p.kind==='sticker');
test('Partyboy and Slab use different images, names and archive columns',()=>{
  const item=json('skins-list/'+page.weapon)[page.id];
  const archive=json('skins-data/history/partyboy-lenticular');
  assert.equal(item['image-slab'],json('skins-data/sticker-slabs')[page.en.slabName]);
  assert.notEqual(item.image,item['image-slab']);
  for (const image of [item.image,item['image-slab']]) assert.ok(fs.existsSync('.'+image));
  assert.deepEqual(archive.names,[page.en.name,page.en.slabName]);
  assert.ok(archive.rows.some(row=>row[1] && row[2] && row[1]!==row[2]));
  assert.equal(json('skin-page-index')[page.weapon][page.id],page.slug);
});
for (const prefix of ['', 'ru/']) test('Sticker switch '+(prefix||'en'),()=>{
  const html=fs.readFileSync(prefix+'topic/skin/'+page.slug+'.html','utf8');
  assert.ok(html.includes('>Sticker</button>'));
  assert.ok(html.includes('>Sticker Slab</button>'));
  assert.doesNotMatch(html, /id="wears"|class="rd-float"|data-wear=/);
  assert.ok(html.includes('class="rd-from"') && html.includes('data-slab-caption'));
  assert.ok(!html.includes('/topic/items/'+page.weapon));
  assert.ok(html.includes('/topic/stickers/'+page.weapon));
  assert.equal((html.match(/data-skin-owners=/g)||[]).length,2);
});
