// Case market names are the same in both languages and have no wear suffix.
export function caseCatalog(entries, otherPages) {
  const occupied = new Set(otherPages.map(page => page.slug));
  const names = new Set(otherPages.map(page => page.en.name.toLowerCase()));
  const items = Object.create(null);
  const pages = [];
  for (const { id: slug, title: name, img: image, date } of entries) {
    if (/-terminal$/i.test(slug) || /terminal$/i.test(name.trim())) continue;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !name.trim() ||
        !/^\/img\/skins\/cases\/[a-z0-9-]+\.webp$/i.test(image) || !/^\d\d\.\d\d\.\d\d$/.test(date))
      throw Error('Invalid case data: ' + slug);
    if (occupied.has(slug) || names.has(name.toLowerCase())) throw Error('Duplicate case: ' + name + ' / ' + slug);
    occupied.add(slug);
    names.add(name.toLowerCase());
    const [day, month, year] = date.split('.');
    items[name] = { name, image, class: 'blue', date };
    pages.push({
      weapon: 'cases', kind: 'case', id: name, slug, float: null, catalog: true,
      released: '20' + year + '-' + month + '-' + day, en: { name }, ru: { name },
    });
  }
  if (!pages.length) throw Error('No tradable cases in topics/cases.json');
  return { items, pages };
}

export function caseDescription(page, ru, esc) {
  const names = page.examples.map(skin => {
    const href = (ru ? '/ru' : '') + '/topic/skin/' + skin.slug;
    return '<a href="' + href + '">' + esc(skin[ru ? 'ru' : 'en'].name) + '</a>';
  });
  const title = esc(page.en.name);
  const examples = names.join(ru ? ' и ' : ' and ');
  const contents = '<a href="' + (ru ? '/ru' : '') + '/topic/cases/' + page.slug + '">' +
    (ru ? 'Все скины из кейса' : 'All skins in this case') + '</a>';
  if (ru) return 'На этой странице указана цена закрытого кейса ' + title + '. Ключ приобретается отдельно.' +
    (examples ? ' Среди скинов в кейсе — ' + examples + '.' : '') + ' ' + contents + '.';
  return 'The listed prices are for the unopened ' + title + '. The key is sold separately.' +
    (examples ? ' Skins in this case include ' + examples + '.' : '') + ' ' + contents + '.';
}
