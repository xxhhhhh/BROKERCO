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
