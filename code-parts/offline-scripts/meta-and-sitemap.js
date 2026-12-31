// /code-parts/offline-scripts/meta-and-sitemap.js
/* eslint-disable no-console */

const fs = require("fs");
const seo = require("./seo-snapshot");
const path = require("path");
// const { execSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, "../../");
const BASE_ORIGIN = "https://csgobroker.com";
// The .cc source site stays live but must not be indexed by Google.
// This file is also copied to .com: its rewritten BASE_ORIGIN disables this flag there.
const GOOGLEBOT_NOINDEX = new URL(BASE_ORIGIN).hostname.endsWith(".cc");

const LANGS = ["en", "ru", "pt", "es", "hi", "tr"];
const ALT_ORDER = ["en", "ru", "pt", "es", "hi", "tr"];

const OG_LOCALE_MAP = {
  en: "en_US",
  ru: "ru_RU",
  pt: "pt_PT",
  es: "es_ES",
  hi: "hi_IN",
  tr: "tr_TR",
};

// ---------- FS utils ----------

// function getGitCommitTimeISO(filePath) {
//   try {
//     const out = execSync(`git log -1 --format=%cI -- "${filePath}"`, { stdio: ['ignore', 'pipe', 'ignore'] })
//       .toString()
//       .trim();
//     if (out) return out;
//   } catch {}
//   try { return fs.statSync(filePath).mtime.toISOString(); } catch {}
//   return new Date().toISOString();
// }

// function extractYoastDateModified(html) {
//   const m = html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*class=["']yoast-schema-graph["'][^>]*>([\s\S]*?)<\/script>/i);
//   if (!m) return null;
//   try {
//     const obj = JSON.parse((m[1] || '').trim());
//     return obj?.['@graph']?.[0]?.dateModified || obj?.['@graph']?.[0]?.['dateModified'] || null;
//   } catch {
//     return null;
//   }
// }

const readFile = (fp) => fs.readFileSync(fp, "utf-8");
const ensureDir = (d) => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
};

function writeFileIfChanged(fp, next, label) {
  const prev = fs.existsSync(fp) ? readFile(fp) : null;
  if (prev === next) return false;

  ensureDir(path.dirname(fp));
  fs.writeFileSync(fp, next);

  if (label) console.log(label);
  return true;
}

// ---------- scan ----------

const IGNORE_DIRS = new Set([
  "_downloaded",
  "_artifact",
  "node_modules",
  ".git",
  ".next",
  ".vercel",
  ".cache",
  "dist",
  "build",
  "out",
  "tmp",
  "temp",
  "code-parts",
  "sitemaps",
  "assets",
  "static",
  "go", // исключаем /go/
]);

function collectHtmlFiles(dir) {
  const stack = [dir];
  const res = [];

  while (stack.length) {
    const cur = stack.pop();

    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const e of entries) {
      const full = path.join(cur, e.name);

      if (e.isDirectory()) {
        const top = path.relative(ROOT_DIR, full).split(path.sep)[0];

        if (top === "img" || IGNORE_DIRS.has(e.name) || IGNORE_DIRS.has(top)) {
          continue;
        }

        stack.push(full);
      } else if (e.isFile() && e.name.endsWith(".html")) {
        res.push(full);
      }
    }
  }

  return res;
}

// ---------- url/lang ----------

function relToUrlPath(rel) {
  rel = rel.split(path.sep).join("/");

  if (rel === "index.html") return "/";

  const mLangRoot = rel.match(/^([a-z]{2})\.html$/i);

  if (mLangRoot && LANGS.includes(mLangRoot[1].toLowerCase())) {
    return `/${mLangRoot[1].toLowerCase()}`;
  }

  if (rel.endsWith("/index.html")) {
    return "/" + rel.slice(0, -"/index.html".length);
  }

  if (rel.endsWith(".html")) {
    return "/" + rel.slice(0, -".html".length);
  }

  return null;
}

function filePathToUrlPath(fp) {
  return relToUrlPath(path.relative(ROOT_DIR, fp));
}

function detectLangFromUrl(urlPath) {
  if (urlPath === "/") return "en";

  const first = urlPath.split("/").filter(Boolean)[0] || "";

  return LANGS.includes(first) ? first : "en";
}

function stripLocale(urlPath) {
  const parts = urlPath.split("/").filter(Boolean);

  if (parts[0] && LANGS.includes(parts[0])) {
    parts.shift();
  }

  return "/" + parts.join("/");
}

function langUrlForKey(keyNoLocale, lang) {
  if (lang === "en") {
    return keyNoLocale === "/" ? "/" : keyNoLocale;
  }

  return keyNoLocale === "/" ? `/${lang}` : `/${lang}${keyNoLocale}`;
}

function absoluteUrlNormalized(urlPath) {
  return urlPath === "/" ? BASE_ORIGIN : BASE_ORIGIN + urlPath;
}

// variant-safe
function absoluteUrlWithOrigin(urlPath, origin) {
  return urlPath === "/" ? origin : origin + urlPath;
}

// ---------- noindex ----------

// Считаем noindex ТОЛЬКО если есть:
// <meta name="robots" content="...noindex/none...">
function hasNoindex(html) {
  if (!html) return false;

  const metas = html.match(/<meta\b[^>]*>/gi) || [];

  for (const raw of metas) {
    const low = raw.toLowerCase();

    // только name="robots"
    const isRobots = /\bname\s*=\s*["']?\s*robots\b/.test(low);

    if (!isRobots) continue;

    const mContent = low.match(
      /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i,
    );

    const content = (
      (mContent && (mContent[1] || mContent[2] || mContent[3])) ||
      ""
    ).toLowerCase();

    if (/\bnoindex\b/.test(content) || /\bnone\b/.test(content)) {
      return true;
    }
  }

  return false;
}

// ---------- head helpers ----------

function ensureHtmlLang(doc, lang) {
  return doc.replace(/<html\b([^>]*)>/i, (m, attrs) => {
    let a = attrs || "";

    if (/\blang\s*=/.test(a)) {
      a = a.replace(/\blang\s*=\s*(['"])[^'"]*\1/i, `lang="${lang}"`);
    } else {
      a = (a ? " " + a.trim() : "") + ` lang="${lang}"`;
    }

    return `<html${a}>`;
  });
}

function upsertTagInHead(html, tagHtml, findRe) {
  if (findRe.test(html)) {
    return html.replace(findRe, tagHtml);
  }

  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${tagHtml}\n</head>`);
  }

  return html + `\n${tagHtml}\n`;
}

// remove <link rel="alternate"> ПОСТРОЧНО
// не трогаем отступ следующей строки
function removeAlternatesFromHeadInner(headInner) {
  let res = headInner
    .replace(
      /^[ \t]*<link\b[^>]*\brel\s*=\s*["']alternate["'][^>]*>[ \t]*\r?\n?/gim,
      "",
    )
    .replace(/\n{3,}/g, "\n\n");

  // Чистим висячие пробелы на пустых строках
  res = res.replace(/(\r?\n)[ \t]+(?=\r?\n)/g, "$1");

  return res;
}

function findLastStylesheet(headInner) {
  const re = /<link\b[^>]*\brel\s*=\s*["']stylesheet["'][^>]*>/gim;

  let last = null;

  for (const m of headInner.matchAll(re)) {
    last = {
      index: m.index,
      text: m[0],
    };
  }

  return last;
}

function computeIndentAtLineStart(headInner, idx, fallback = "    ") {
  const nl = headInner.lastIndexOf("\n", idx);
  const lineStart = nl === -1 ? 0 : nl + 1;
  const seg = headInner.slice(lineStart, idx);
  const m = seg.match(/^[ \t]*/);

  return m && m[0] !== undefined ? m[0] : fallback;
}

function detectEol(s) {
  return s.includes("\r\n") ? "\r\n" : "\n";
}

function detectHeadIndent(headInner) {
  // Берём отступ с первой нормальной строки
  // внутри <head> - meta/link/script.
  const m = headInner.match(/(?:^|\r?\n)([ \t]+)<(?:meta|link|script)\b/i);

  return m ? m[1] : "    ";
}

function getLineIndent(line, fallback = "    ") {
  const m = (line || "").match(/^[ \t]*/);

  return m && m[0] !== undefined ? m[0] || fallback : fallback;
}

function findFirstIndex(lines, re) {
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i])) return i;
  }

  return -1;
}

function findEarliestIndex(lines, res) {
  let best = -1;

  for (const re of res) {
    const idx = findFirstIndex(lines, re);

    if (idx !== -1 && (best === -1 || idx < best)) {
      best = idx;
    }
  }

  return best;
}

function upsertCoreSeoHeadTags(html, canonicalHref, lang) {
  const m = html.match(/(<head\b[^>]*>)([\s\S]*?)(<\/head>)/i);

  if (!m) return html;

  const open = m[1];
  const inner = m[2];
  const close = m[3];

  const eol = detectEol(inner);
  let lines = inner.split(/\r?\n/);

  // Удаляем старые canonical/og:url/og:locale,
  // чтобы не появлялись дубли.
  const removeRes = [
    /^\s*<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*\/?>\s*$/i,
    /^\s*<meta\b[^>]*\bname\s*=\s*["']?googlebot\b[^>]*\/?>\s*$/i,
    /^\s*<meta\b[^>]*\bproperty\s*=\s*["']og:url["'][^>]*\/?>\s*$/i,
    /^\s*<meta\b[^>]*\bproperty\s*=\s*["']og:locale["'][^>]*\/?>\s*$/i,
  ];

  lines = lines.filter((line) => !removeRes.some((re) => re.test(line)));

  // Вставка canonical рядом с SEO-метами.
  const seoAnchorIdx = findEarliestIndex(lines, [
    /^\s*<meta\b[^>]*\bname\s*=\s*["']?\s*description\b/i,
    /^\s*<meta\b[^>]*\bname\s*=\s*["']?\s*robots\b/i,
    /^\s*<meta\b[^>]*\bproperty\s*=\s*["']og:/i,
    /^\s*<link\b[^>]*\brel\s*=\s*["']icon["']/i,
  ]);

  // Фолбэк: после </title>, если нет SEO-мет.
  const titleIdx = findFirstIndex(lines, /<\/title\s*>/i);

  const baseInsertIdx =
    seoAnchorIdx !== -1 ? seoAnchorIdx : titleIdx !== -1 ? titleIdx + 1 : 0;

  const indentSeo =
    baseInsertIdx >= 0 && baseInsertIdx < lines.length
      ? getLineIndent(lines[baseInsertIdx], detectHeadIndent(inner))
      : detectHeadIndent(inner);

  // Вставляем canonical.
  lines.splice(
    baseInsertIdx,
    0,
    `${indentSeo}<link rel="canonical" href="${canonicalHref}">`,
  );

  const canonicalLineIdx = baseInsertIdx;

  // A Googlebot-only noindex belongs on .cc, never on .com.
  // Normal robots tags are preserved for other search engines.
  if (GOOGLEBOT_NOINDEX) {
    const robotsIdx = findFirstIndex(
      lines,
      /^\s*<meta\b[^>]*\bname\s*=\s*["']?robots\b/i,
    );
    const gbIdx = robotsIdx !== -1 ? robotsIdx + 1 : canonicalLineIdx + 1;
    const indentGb =
      gbIdx < lines.length
        ? getLineIndent(lines[gbIdx], indentSeo)
        : indentSeo;
    lines.splice(
      gbIdx,
      0,
      `${indentGb}<meta name="googlebot" content="noindex">`,
    );
  }

  // OG-блок: og:url + og:locale рядом с остальными OG.
  const ogTypeIdx = findFirstIndex(
    lines,
    /^\s*<meta\b[^>]*\bproperty\s*=\s*["']og:type["'][^>]*\/?>\s*$/i,
  );

  const firstOgIdx = findFirstIndex(
    lines,
    /^\s*<meta\b[^>]*\bproperty\s*=\s*["']og:/i,
  );

  let ogInsertIdx = -1;

  if (ogTypeIdx !== -1) {
    ogInsertIdx = ogTypeIdx + 1;
  } else if (firstOgIdx !== -1) {
    ogInsertIdx = firstOgIdx;
  } else {
    ogInsertIdx = canonicalLineIdx + 1;
  }

  const indentOg =
    ogInsertIdx >= 0 && ogInsertIdx < lines.length
      ? getLineIndent(lines[ogInsertIdx], indentSeo)
      : indentSeo;

  lines.splice(
    ogInsertIdx,
    0,
    `${indentOg}<meta property="og:url" content="${canonicalHref}">`,
    `${indentOg}<meta property="og:locale" content="${OG_LOCALE_MAP[lang] || "en_US"}">`,
  );

  const nextInner = lines.join(eol);

  return html.replace(
    /(<head\b[^>]*>)[\s\S]*?(<\/head>)/i,
    `${open}${nextInner}${close}`,
  );
}

function buildAlternateLines(keyNoLocale, presentLangs) {
  const lines = [];

  for (const lang of ALT_ORDER) {
    if (!presentLangs.has(lang)) continue;

    const href = absoluteUrlNormalized(langUrlForKey(keyNoLocale, lang));

    lines.push(`<link rel="alternate" hreflang="${lang}" href="${href}">`);
  }

  return lines;
}

// Вставка под последним stylesheet
// без накопления пустых строк.
function insertAlternatesUnderLastStylesheet(html, keyNoLocale, presentLangs) {
  const m = html.match(/(<head\b[^>]*>)([\s\S]*?)(<\/head>)/i);

  if (!m) return html;

  const open = m[1];
  const inner = m[2];
  const close = m[3];

  let headInner = removeAlternatesFromHeadInner(inner);

  const lastCss = findLastStylesheet(headInner);

  const insertIdx = lastCss
    ? lastCss.index + lastCss.text.length
    : headInner.length;

  const indent = lastCss
    ? computeIndentAtLineStart(headInner, lastCss.index)
    : computeIndentAtLineStart(headInner, insertIdx);

  const lines = buildAlternateLines(keyNoLocale, presentLangs);

  if (!lines.length) return html;

  const eol = detectEol(inner);
  const next2 = headInner.slice(insertIdx, insertIdx + 2);

  const skip = next2 === "\r\n" ? 2 : next2[0] === "\n" ? 1 : 0;

  const before = headInner.slice(0, insertIdx);
  let after = headInner.slice(insertIdx + skip);

  after = after.replace(/^(?:[ \t]*\r?\n)+/, eol);

  const block = eol + lines.map((line) => indent + line).join(eol) + eol;

  headInner = before + block + after;

  return html.replace(
    /(<head\b[^>]*>)[\s\S]*?(<\/head>)/i,
    `${open}${headInner}${close}`,
  );
}

// ---------- sitemap hreflang helpers ----------

function makeFallbackAlternatesForKeyWithOrigin(
  keyNoLocale,
  presentLangs,
  origin,
) {
  const res = [];

  for (const lang of ALT_ORDER) {
    if (!presentLangs.has(lang)) continue;

    res.push({
      lang,
      href: absoluteUrlWithOrigin(langUrlForKey(keyNoLocale, lang), origin),
    });
  }

  return res;
}

// ---------- category & sitemap ----------

function isReviewsPath(urlPath) {
  return (
    /^\/(?:[a-z]{2}\/)?reviews\//i.test(urlPath) ||
    /^\/(?:[a-z]{2}\/)?mirrors\//i.test(urlPath)
  );
}

function isTopicPath(urlPath) {
  return /^\/(?:[a-z]{2}\/)?topic(\/|$)/i.test(urlPath);
}

function computePriority(urlPath) {
  const d = stripLocale(urlPath).split("/").filter(Boolean).length;

  if (d <= 1) return "1.0";
  if (d === 2) return "0.8";
  if (d === 3) return "0.6";

  return "0.5";
}

function buildSitemapXml(
  entries,
  { includeAlternates = false, alternatesByKey = new Map() } = {},
) {
  const ns = includeAlternates
    ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"'
    : "";

  const head =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${ns}>`;

  const body = entries
    .slice()
    .sort((a, b) => a.loc.localeCompare(b.loc, "en"))
    .map((e) => {
      const alt = includeAlternates ? alternatesByKey.get(e.key) || [] : [];

      const links = alt
        .map(
          (a) =>
            `    <xhtml:link rel="alternate" hreflang="${a.lang}" href="${a.href}" />`,
        )
        .join("\n");

      return [
        "  <url>",
        `    <loc>${e.loc}</loc>`,
        links || null,
        `    <lastmod>${e.lastmod}</lastmod>`,
        `    <priority>${
          e.priority || computePriority(new URL(e.loc).pathname)
        }</priority>`,
        "  </url>",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  return head + (body ? "\n" + body + "\n" : "\n") + "</urlset>\n";
}

// ---------- variants helpers ----------

function remapEntriesOrigin(entries, origin) {
  return entries.map((e) => {
    const url = new URL(e.loc);

    const newLoc = absoluteUrlWithOrigin(
      url.pathname + url.search + url.hash,
      origin,
    );

    return {
      ...e,
      loc: newLoc,
    };
  });
}

function buildAlternatesByKeyForOrigin(presentLangsByKey, origin) {
  const map = new Map();

  for (const [key, langs] of presentLangsByKey.entries()) {
    map.set(key, makeFallbackAlternatesForKeyWithOrigin(key, langs, origin));
  }

  return map;
}

// ---------- main ----------

function main() {
  const skinsOnly = process.argv.includes("--skins-only");
  const files = collectHtmlFiles(ROOT_DIR).sort();

  /**
   * @type {Array<{
   *   filePath:string,
   *   urlPath:string,
   *   lang:string,
   *   key:string,
   *   abs:string,
   *   lastmod:string,
   *   noindex:boolean
   * }>}
   */
  const pages = [];

  // Indexable locales only.
  const indexableLangsByKey = new Map();
  const stateFile = path.join(__dirname, "page-revisions.json");
  const previous = fs.existsSync(stateFile) ? JSON.parse(readFile(stateFile)) : {};
  const revisions = {};
  const initialBuild = !Object.keys(previous).length;
  const now = new Date().toISOString();
  const oldDates = new Map();
  if (initialBuild) for (const file of fs.readdirSync(ROOT_DIR).filter(f => /^sitemap_\w+\.xml$/.test(f))) {
    for (const [, loc, date] of readFile(path.join(ROOT_DIR, file)).matchAll(
      /<loc>([^<]+)<\/loc>(?:(?!<\/url>)[^])*?<lastmod>([^<]+)<\/lastmod>/g)) {
      if (Number.isFinite(Date.parse(date))) oldDates.set(loc, date);
    }
  }

  // Read each document once. Only siblings sharing a canonical key need to
  // stay in memory together while we determine the indexable languages.
  const groups = new Map();
  for (const fp of files) {
    const urlPath = filePathToUrlPath(fp);
    if (!urlPath) continue;
    const key = stripLocale(urlPath);
    const page = { filePath: fp, urlPath, key, lang: detectLangFromUrl(urlPath), abs: absoluteUrlNormalized(urlPath) };
    pages.push(page);
    revisions[urlPath] = null; // preserve the sorted file order in page-revisions.json
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(page);
  }

  const prices = skinsOnly ? null : seo.loadPrices(ROOT_DIR);
  let changedHtmlCount = 0;
  for (const [key, group] of groups) {
    const present = new Set();
    const documents = group.map(p => {
      const before = readFile(p.filePath);
      const html = seo.normalizeRobots(before);
      p.noindex = hasNoindex(html);
      if (!p.noindex) present.add(p.lang);
      let fallback = null;
      if (initialBuild) {
        const schemaDate = html.match(/"dateModified"\s*:\s*"([^"]+)"/)?.[1];
        fallback = oldDates.get(p.abs) || (Number.isFinite(Date.parse(schemaDate)) && schemaDate);
      }
      const rev = seo.revision(html, previous[p.urlPath], fallback, now);
      revisions[p.urlPath] = rev;
      p.lastmod = rev.date;
      return { p, before, html };
    });
    if (present.size) indexableLangsByKey.set(key, present);
    if (skinsOnly && !key.startsWith("/topic/skin/")) continue;
    for (let { p, before, html } of documents) {
      const canonicalHref = p.abs;
      if (isTopicPath(p.urlPath)) html = seo.lazyMenu(html);
      if (/^\/topic\/players\/inventories\/[^/]+$/.test(p.key)) {
        html = seo.renderInventory(html, prices);
        html = html.replace(/("dateModified"\s*:\s*")[^"]+"/, (_, start) => start + p.lastmod + '"');
      }

      html = ensureHtmlLang(html, p.lang);

      html = upsertCoreSeoHeadTags(html, canonicalHref, p.lang);

      html = insertAlternatesUnderLastStylesheet(html, p.key, present);

      if (html !== before) {
        const st = fs.statSync(p.filePath);

        fs.writeFileSync(p.filePath, html);

        // Технические правки head не должны
        // освежать mtime, иначе lastmod начнёт шуметь.
        fs.utimesSync(p.filePath, st.atime, st.mtime);

        changedHtmlCount++;
      }
    }
  }
  const alternatesByKey = buildAlternatesByKeyForOrigin(indexableLangsByKey, BASE_ORIGIN);

  // Step 2: buckets - только индексируемые.
  const buckets = {};
  const rootNames = {};
  for (const p of pages) {
    if (p.noindex) continue;
    const group = isTopicPath(p.urlPath) ? "topics" : isReviewsPath(p.urlPath) ? "reviews" : "main";
    const bucket = group + (p.lang === "en" ? "" : "_" + p.lang);
    rootNames[bucket] = "sitemap_" + bucket + ".xml";
    (buckets[bucket] ??= []).push({
      loc: p.abs, lastmod: p.lastmod, priority: computePriority(p.urlPath), key: p.key,
    });
  }

  // Запись sitemap под нужный origin/директорию.
  function writeBucketSitemaps(targetDir, origin, opts = {}) {
    const inRoot = !targetDir;

    const altByKey = inRoot
      ? alternatesByKey
      : buildAlternatesByKeyForOrigin(indexableLangsByKey, origin);

    let changed = 0;

    for (const [bucket, name] of Object.entries(rootNames)) {
      if (skinsOnly && !["topics","topics_ru"].includes(bucket)) continue;
      const includeAlternates = true;

      const sourceEntries = buckets[bucket] || [];

      const entries = inRoot
        ? sourceEntries
        : remapEntriesOrigin(sourceEntries, origin);

      const xml = buildSitemapXml(entries, {
        includeAlternates,
        alternatesByKey: altByKey,
      });

      const outPath = inRoot
        ? path.join(ROOT_DIR, name)
        : path.join(ROOT_DIR, targetDir, name);

      const label = `✅ ${inRoot ? "" : `${targetDir}/`}${name} updated.`;

      if (writeFileIfChanged(outPath, xml, label)) {
        changed++;
      }
    }

    return changed;
  }

  // Корень - старое поведение.
  let changedSitemaps = 0;

  changedSitemaps += writeBucketSitemaps("", BASE_ORIGIN);
  const index = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...Object.values(rootNames).sort().map(name =>
      '  <sitemap><loc>' + BASE_ORIGIN + '/' + name + '</loc></sitemap>'),
    '</sitemapindex>', '',
  ].join("\n");
  if (!skinsOnly) writeFileIfChanged(path.join(ROOT_DIR, "sitemap.xml"), index);
  const state = skinsOnly ? { ...previous, ...Object.fromEntries(Object.entries(revisions).filter(([url]) => /^\/(ru\/)?topic\/skin\//.test(url))) } : revisions;
  writeFileIfChanged(stateFile, JSON.stringify(state, null, 2) + "\n");

  console.log(
    `🏁 Done. HTML changed: ${changedHtmlCount}, sitemaps changed: ${changedSitemaps}.`,
  );
}

// Reuse the site's URL and indexing policy without walking the repository.
function prepareTopicPage(html, urlPath, languages) {
  const lang = detectLangFromUrl(urlPath);
  const normalized = ensureHtmlLang(seo.lazyMenu(seo.normalizeRobots(html)), lang);
  const head = upsertCoreSeoHeadTags(normalized, absoluteUrlNormalized(urlPath), lang);
  return insertAlternatesUnderLastStylesheet(head, stripLocale(urlPath), new Set(languages));
}

module.exports = { prepareTopicPage, BASE_ORIGIN };

if (require.main === module) {
  main();
}
