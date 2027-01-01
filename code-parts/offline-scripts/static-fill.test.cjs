const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawnSync } = require('node:child_process');
const { lazyMenu } = require('./seo-snapshot');

function temp(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'static-fill-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('one responsive topic menu, shared by language, leaves item details intact', t => {
  const root = temp(t);
  const write = (name, value) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  };
  const page = [
    '<div class="category-selector"><div class="category">CS2</div></div><div class="siteleftpannel"></div>',
    '<div class="topicpage">    <!-- AUTO:topic-nav-mobile:start -->',
    '<div class="topic-nav-selector">Legacy mobile</div><!-- AUTO:topic-nav-mobile:end -->',
    '<div class="topic-centralizer">', '  <div class="sitetoppannel">',
    '    <!-- AUTO:topic-nav-desktop:start -->', '    <!-- AUTO:topic-nav-desktop:end -->',
    '  </div>', '</div>', '</div>'
  ].join('\n');
  for (const prefix of ['', 'ru/']) {
    write(prefix + 'topic/items/ak-47.html', page);
    write(prefix + 'topic/items/knife.html', page);
    write(prefix + 'topic/skin/test.html', 'untouched');
  }
  const run = name => {
    write('code-parts/topics/topics-nav-items.json', JSON.stringify([{
      name: 'Knives', 'name-ru': 'Ножи', image:'/knives.svg',
      items: [{name, link:'/topic/items/knife', image:'/knife.webp'}]
    }]));
    return execFileSync(process.execPath, [path.join(__dirname, 'static-topics-fill.js'), '--root', root], {encoding:'utf8'});
  };
  assert.match(run('First'), /Updated: 4, skipped: 0, total: 4/);
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const first = read('topic/items/knife.html');
  assert.match(run('Classic Knife'), /Updated: 2, skipped: 2, total: 4/);
  assert.match(run('Classic Knife'), /Updated: 0, skipped: 4, total: 4/);
  assert.equal(first, read('topic/items/knife.html'));
  for (const [prefix, lang] of [['', 'en'], ['ru/', 'ru']]) {
    const source = read(prefix + 'topic/items/ak-47.html');
    const page = read(prefix + 'topic/items/knife.html');
    assert.equal(source, lazyMenu(source));
    assert.equal(source.match(/<img loading="lazy" decoding="async" src="\/knife.webp"/g)?.length, 1);
    assert.match(source, /\n  <div class="sitetoppannel">/);
    assert.ok(source.includes('href="/' + prefix + 'topic/items/knife"'));
    assert.ok(source.includes(lang === 'ru' ? '>Ножи<' : '>Knives<'));
    assert.doesNotMatch(source + page, /topic-nav-selector|topic-nav-mobile/);
    assert.ok(page.includes('href="/' + prefix + 'topic/items"'));
    assert.ok(page.includes('skin-nav-' + lang + '.js'));
    assert.match(read('code-parts/topics/skin-nav-' + lang + '.js'), /Classic Knife/);
    assert.equal(read(prefix + 'topic/skin/test.html'), 'untouched');
  }
});

test('fullfill runs producers before their consumers and propagates errors', t => {
  const root = temp(t);
  const scripts = ['static-players-fill', 'static-topics-fill', 'freebies-fill', 'generate-go-redirects', 'static-pages-fill', 'alt-langs', 'build-search-config', 'meta-and-sitemap', 'schema-inject'];
  const runner = path.resolve(__dirname, '../../fullfill.js');
  const run = (...args) => spawnSync(process.execPath, [runner, '--dir', root, ...args], {cwd: root, encoding:'utf8'});
  for (const name of scripts) fs.writeFileSync(path.join(root, name + '.js'), 'console.log("ran ' + name + '");');
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.split(/\r?\n/).filter(s => s.startsWith('ran ')), scripts.map(s => 'ran ' + s));
  fs.writeFileSync(path.join(root, scripts[0] + '.js'), 'process.exitCode = 7;');
  const failed = run();
  assert.equal(failed.status, 7);
  assert.doesNotMatch(failed.stdout, /ran static-topics-fill/);
  assert.notEqual(run('--only').status, 0);
});

test('wiki homepages refresh top 14 from localized inventories, including souvenirs', t => {
  const root = temp(t);
  const write = (name, value) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  };
  const page = '<div class="topic-boxes-holder no-pagination">\n  <div class="topic-filter">\n    <input>\n  </div>\n</div>';
  const items = Array.from({length: 14}, (_, i) => ({ name: 'AK-47 | Item ' + i, min_price: i + 1 }));
  const rare = { name: 'Souvenir AK-47 | Gold (Factory New)', min_price: 500 };
  const inventory = (list, locale) => '<div class="box-skins-list">' + list.map(({name}) =>
    '<div class="skin red" weapon="ak-47"><img src="/' + locale + '.webp">' +
    '<div class="skin-desc-name">' + name + '</div><div class="skin-price-info loading"></div></div>'
  ).join('') + '</div>';
  const run = () => execFileSync(process.execPath, [path.join(__dirname, 'static-topics-fill.js'),
    '--root', root, '--paths', '/topic.html,/ru/topic.html'], {encoding: 'utf8'});
  const read = prefix => fs.readFileSync(path.join(root, prefix + 'topic.html'), 'utf8');
  const prefixes = ['', 'ru/'];
  write('code-parts/topics/skins-data/skins-prices.json', JSON.stringify([...items, rare]));
  write('code-parts/topics/players-data/players-list/players.json', JSON.stringify({players: [
    {slug:'donk', fetchOk:true, inventoryVisible:true, totalItemsGrouped:items.length}
  ]}));
  for (const prefix of prefixes) {
    write(prefix + 'topic.html', page);
    write(prefix + 'topic/players/inventories/donk.html', inventory(items, prefix ? 'ru' : 'en'));
  }
  run();
  for (const prefix of prefixes) {
    assert.ok(!read(prefix).includes(rare.name));
    write(prefix + 'topic/players/inventories/donk.html', inventory([...items, rare], prefix ? 'ru' : 'en'));
  }
  run();
  const updated = prefixes.map(read);
  for (const [index, html] of updated.entries()) {
    const grid = html.split('data-home-inventory-showcase')[1].split('<template')[0];
    const template = html.match(/<template [^>]*data-player-slug="donk">([^]*?)<\/template>/)[1];
    for (const block of [grid, template]) {
      const labels = Array.from(block.matchAll(/class="skin-desc-name">([^<]+)/g), m => m[1]);
      assert.deepEqual(labels, [rare, ...items.slice(1).reverse()].map(item => item.name));
      assert.ok(block.includes('class="souvenir-price-info">500.00$'));
      assert.ok(block.includes(index ? '/ru.webp' : '/en.webp'));
    }
  }
  run();
  assert.deepEqual(prefixes.map(read), updated);
});

test('wiki ranks full public inventories by quoted value, with counts and a stable tie break', t => {
  const root = temp(t);
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), {recursive:true});
    fs.writeFileSync(path.join(root, file), text);
  };
  const inventories = {
    hidden: [['Gold', 100]], failed: [['Gold', 100]], empty: [],
    // The 15th position puts stack ahead of solo. Its missing quote is skipped.
    stack: [['Small', 100], ...Array(14).fill(['Medium', 1]), ['Unknown', 1]],
    solo: [['Gold', 1]], bravo: [['Medium', 5]], alpha: [['Medium', 5]],
    fifth: [['Small', 2]], noquote: [['Unknown', 10000]]
  };
  const players = Object.entries(inventories).map(([slug, items]) => ({
    slug, fetchOk: slug !== 'failed', inventoryVisible: slug !== 'hidden', totalItemsGrouped: items.length
  }));
  write('code-parts/topics/players-data/players-list/players.json', JSON.stringify({players}));
  const prices = small => write('code-parts/topics/skins-data/skins-prices.json', JSON.stringify([
    {name:'Gold', min_price:90}, {name:'Medium', min_price:5}, {name:'Small', min_price:small}
  ]));
  for (const prefix of ['', 'ru/']) {
    write(prefix + 'topic.html', '<div class="topic-boxes-holder no-pagination"></div>');
    for (const [slug, items] of Object.entries(inventories)) {
      const cards = items.map(([name, count]) => '<div class="skin red" weapon="ak-47"><img src="/a.webp">' +
        '<div class="skin-amount">' + count + '</div><div class="skin-desc-name">' + name +
        '</div><div class="skin-price-info loading"></div></div>').join('');
      write(prefix + 'topic/players/inventories/' + slug + '.html', '<div class="box-skins-list">' + cards + '</div>');
    }
  }
  function check(expected) {
    execFileSync(process.execPath, [path.join(__dirname, 'static-topics-fill.js'),
      '--root', root, '--paths', '/topic.html,/ru/topic.html']);
    for (const prefix of ['', 'ru/']) {
      const html = fs.readFileSync(path.join(root, prefix + 'topic.html'), 'utf8');
      assert.deepEqual([...html.matchAll(/data-player-nickname="([^"]+)"/g)].map(m => m[1]), expected);
      assert.ok(html.includes('data-home-player-box data-player-slug="' + expected[0] + '"'));
      assert.ok(html.includes('href="/' + prefix + 'topic/players/inventories/' + expected[0] + '" data-home-player-link'));
      assert.ok(html.includes('data-player-image="/img/skins/players/unknown.webp"'));
      assert.ok(html.includes('/img/skins/players/crop/unknown.webp'));
    }
  }
  prices(0.25);
  check(['stack', 'solo', 'alpha', 'bravo']);
  prices(0.10);
  check(['solo', 'stack', 'alpha', 'bravo']);
});
