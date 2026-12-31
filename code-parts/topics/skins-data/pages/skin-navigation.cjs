// Item pages and topic pages share a menu built from the two AK-47 source pages.
const fs = require('node:fs/promises');
const path = require('node:path');
const seo = require('../../../offline-scripts/seo-snapshot.js');

// Serialized into the language bundle. Already published detail pages still
// request "mobile". Ignore it and use the desktop slot at every viewport.
function mountMenu(fragments) {
  const script = document.currentScript;
  const part = script.dataset.part;
  const previous = script.previousElementSibling;
  if (part === 'categories' && previous?.classList.contains('category-selector')) previous.remove();
  if (part === 'desktop' && previous?.classList.contains('topic-nav-fallback')) previous.remove();
  if (part === 'categories' || part === 'desktop') script.insertAdjacentHTML('beforebegin', fragments[part]);
  script.remove();
}

function buildShell(source, lang) {
  const fragments = {};
  const name = 'skin-nav-' + lang + '.js';
  function shared(key, body) {
    fragments[key] = seo.lazyMenu(body.trim()).replace(/>\s+</g, '><');
    return '<script src="/code-parts/topics/' + name + '?v=2" data-part="' + key + '"></script>';
  }
  const html = source.replace(/\r/g, '')
    .replace(/<!-- AUTO:topic-nav-desktop:start -->([\s\S]*?)<!-- AUTO:topic-nav-desktop:end -->/,
      (_, body) => shared('desktop', body))
    .replace(/<div class="category-selector">[\s\S]*?(?=<div class="siteleftpannel">)/,
      body => shared('categories', body));
  if (!fragments.categories || !fragments.desktop?.includes('<nav class="topic-nav-menu"')) {
    throw Error('Run static-topics-fill.js to build the shared navigation for ' + lang);
  }
  const js = '(' + mountMenu.toString().replace(/\r/g, '') + ')(' + JSON.stringify(fragments) + ');\n';
  return { html, name, js };
}

async function refreshSkinNav(root, urlPath, source) {
  if (!/^\/(?:ru\/)?topic\/items\/ak-47(?:\.html)?$/.test(urlPath)) return;
  const lang = urlPath.startsWith('/ru/') ? 'ru' : 'en';
  const { js, name } = buildShell(source, lang);
  const file = path.join(root, 'code-parts/topics', name);
  let previous = '';
  try { previous = await fs.readFile(file, 'utf8'); }
  catch (err) { if (err.code !== 'ENOENT') throw err; }
  if (previous.replace(/\r/g, '') !== js) {
    await fs.mkdir(path.dirname(file), {recursive: true});
    await fs.writeFile(file, js, 'utf8');
  }
}
module.exports = { buildShell, refreshSkinNav };
