// Imported only when the catalog is missing a localized Steam description.
export async function readSteamDescription(source, lang, name) {
  const url = new URL(source);
  if (url.origin !== 'https://steamcommunity.com' || !url.pathname.startsWith('/market/listings/730/')) {
    throw Error('Expected a Steam CS2 listing for ' + name);
  }
  url.searchParams.set('l', { en: 'english', ru: 'russian' }[lang]);
  const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!response.ok) {
    const err = Error('Steam ' + response.status + ' for ' + (name || url.pathname));
    const retry = response.headers.get('retry-after');
    if (retry) err.retryMs = Number(retry) * 1000 || Date.parse(retry) - Date.now();
    throw err;
  }
  const html = await response.text();
  const decode = s => s.replace(/&#(x[\da-f]+|\d+);/gi, (_, n) =>
    String.fromCodePoint(parseInt(n.replace(/^x/i, ''), /^x/i.test(n) ? 16 : 10)))
    .replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>').replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&').trim();
  const title = decode(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '');
  const itemName = title.replace(/ (?:- Steam Community Market|— торговая площадка Steam)$/i,'').trim();
  const canonical = new URL(response.url);
  canonical.search = '';
  if (name && itemName !== name) throw Error('Unexpected Steam item: ' + title + ' / ' + name);
  for (const [, span] of html.matchAll(/<div[^>]*white-space:\s*pre-line[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/gi)) {
    const description = decode(span.split(/<i>/i)[0].replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,''));
    if (description.length < 20) continue;
    if ((lang === 'ru') !== /[а-яё]/i.test(description)) throw Error('Wrong language for ' + name);
    return { name: itemName, source: canonical.href, description, flavor: decode(span.match(/<i>([^<]*)<\/i>/i)?.[1] || '') };
  }
  throw Error('No Steam description for ' + name);
}
