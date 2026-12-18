const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');
const { JSDOM } = require('jsdom');

const HTML_BASE_DIR = path.resolve('.');
const CODE_PARTS_DIR = path.join(HTML_BASE_DIR, 'code-parts', 'guides-slug');
const languageDirs = ['.', 'ru', 'tr', 'es', 'pt', 'hi'];

function getGitCommitTimeISO(filePath) {
  try {
    const out = execSync(`git log -1 --format=%cI -- "${filePath}"`, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    if (out) return out;
  } catch {}
  try { return fs.statSync(filePath).mtime.toISOString(); } catch {}
  return new Date().toISOString();
}

function stripTagsToText(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--([\s\S]*?)-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function computeMeaningfulHash(html) {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
  const descMatch = html.match(/<meta\s+[^>]*name=["']description["'][^>]*content=(["'])(.*?)\1/i);
  const desc = descMatch ? descMatch[2] : '';
  const body = (html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) || [])[1] || html;
  const bodyText = stripTagsToText(body);
  const payload = JSON.stringify({ title: title.trim(), desc: desc.trim(), bodyText });
  return crypto.createHash('sha1').update(payload).digest('hex');
}


function extractMeta(html, key) {
  const regex = new RegExp(`<meta\s+([^>]*\b(?:name|property)=["']${key}["'][^>]*)>`, 'i');
  const match = html.match(regex);
  if (match) {
    const contentMatch = match[1].match(/\bcontent=["']([^"']+)["']/i);
    return contentMatch ? contentMatch[1] : null;
  }
  return null;
}

function detectLanguageFromContent(html) {
  const match = html.match(/<html[^>]*lang=["']([^"'>]+)["']/i);
  if (!match) return 'en-US';
  const lang = match[1].toLowerCase();
  switch (lang) {
    case 'ru': return 'ru-RU';
    case 'tr': return 'tr-TR';
    case 'es': return 'es-ES';
    case 'pt': return 'pt-PT';
    case 'hi': return 'hi-IN';
    default: return 'en-US';
  }
}

function fastExtractDatePublishedFromYoastBlock(scriptInner) {
  const m = scriptInner.match(/"datePublished"\s*:\s*"([^"]+)"/i);
  return m ? m[1] : null;
}

const publishedCache = new Map();

function getGitFirstCommitISO(filePath) {
  try {
    // Появление файла (A), с учётом переименований (--follow)
    const out = execSync(
      `git log --follow --diff-filter=A --format=%aI -- "${filePath}"`,
      { stdio: ['ignore', 'pipe', 'ignore'] }
    ).toString().trim();

    if (!out) return null;

    // log идёт от нового к старому -> берём последнюю строку
    const lines = out.split(/\r?\n/).filter(Boolean);
    return lines[lines.length - 1] || null;
  } catch {}
  return null;
}

function getPublishedDate(filePath, existingYoastDatePublished = null) {
  if (existingYoastDatePublished) return existingYoastDatePublished;

  const cached = publishedCache.get(filePath);
  if (cached) return cached;

  const first = getGitFirstCommitISO(filePath);
  const val = first || '2023-07-01T00:00:00+00:00';
  publishedCache.set(filePath, val);
  return val;
}

function getWordCountFromOl(html) {
  try {
    const dom = new JSDOM(html);
    const ol = dom.window.document.querySelector('ol.text-col-info-box');
    if (!ol) return 0;
    return ol.textContent.trim().split(/\s+/).length;
  } catch {
    return 0;
  }
}

function stripDateModified(json) {
  try {
    const obj = JSON.parse(json);
    if (obj['@graph'] && obj['@graph'][0]) {
      delete obj['@graph'][0]['dateModified'];
    }
    return JSON.stringify(obj);
  } catch {
    return '';
  }
}

function injectSchemaForGuide(htmlPath, slug) {
  const st = fs.statSync(htmlPath);
  const atime = st.atime;
  const mtime = st.mtime;
  const html = fs.readFileSync(htmlPath, 'utf-8');
  const meaningfulHash = computeMeaningfulHash(html);
  const gitISO = getGitCommitTimeISO(htmlPath);
  const langFull = detectLanguageFromContent(html);
  const langCode = langFull.split('-')[0];

  const jsonPath = path.join(CODE_PARTS_DIR, `${slug}.json`);
  if (!fs.existsSync(jsonPath)) {
    console.log(`⚠️ Missing JSON: ${jsonPath}`);
    return;
  }

  const jsonData = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

  const title = jsonData[`title-${langCode}`] || jsonData.title;
  const headline = jsonData[`headline-${langCode}`] || jsonData.headline;
  const description = jsonData[`description-${langCode}`] || jsonData.description;
  const websiteDescription = jsonData[`websiteDescription-${langCode}`] || jsonData.websiteDescription;
  const keywords = jsonData[`keywords-${langCode}`] || jsonData.keywords;
  const authorDescription = jsonData.author[`description-${langCode}`] || jsonData.author.description;

  const existing = html.match(/<script\b[^>]*type=["\']application\/ld\+json["\'][^>]*class=["\']yoast-schema-graph["\'][^>]*>([\s\S]*?)<\/script>/i);
  let existingDatePublished = null;

  if (existing) {
    existingDatePublished = fastExtractDatePublishedFromYoastBlock(existing[1]);
  }

  const datePublished = getPublishedDate(htmlPath, existingDatePublished);

  let pagePath = '/' + path
    .relative(HTML_BASE_DIR, htmlPath)
    .replace(/\\/g, '/')
    .replace(/\/index\.html$/i, '')   // убираем /index.html
    .replace(/\.html$/i, '');         // убираем .html

  pagePath = pagePath.replace(/\/+$/g, ''); // без хвостового /
  if (pagePath === '') pagePath = '/';

  const pageUrl = `https://csgobroker.com${pagePath === '/' ? '' : pagePath}`;

  const image = extractMeta(html, 'og:image') || jsonData.thumbnail;
  const imageWidth = parseInt(extractMeta(html, 'og:image:width')) || 1728;
  const imageHeight = parseInt(extractMeta(html, 'og:image:height')) || 1080;
  const wordCount = getWordCountFromOl(html);

  const caption = `${title} - Guide by ${jsonData.author.name}`;
  const breadcrumb = [
    { "@type": "ListItem", position: 1, name: "CSGOBROKER", item: "https://csgobroker.com" },
    { "@type": "ListItem", position: 2, name: "Guides", item: "https://csgobroker.com/topic/guides/" },
    { "@type": "ListItem", position: 3, name: title }
  ];

  const baseSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${pageUrl}#article`,
        "isPartOf": { "@id": pageUrl },
        "author": {
          "@type": "Person",
          "@id": `https://csgobroker.com/#/schema/person/${jsonData.author.id}`,
          "name": jsonData.author.name
        },
        "headline": headline,
        "datePublished": datePublished,
        "mainEntityOfPage": { "@id": pageUrl },
        "wordCount": wordCount,
        "publisher": { "@id": "https://csgobroker.com/#organization" },
        "image": { "@id": `${pageUrl}#primaryimage` },
        "thumbnailUrl": jsonData.thumbnail,
        "keywords": keywords,
        "articleSection": jsonData.articleSection,
        "inLanguage": langFull
      },
      {
        "@type": "WebPage",
        "@id": pageUrl,
        "url": pageUrl,
        "name": `${headline} | CSGOBROKER`,
        "isPartOf": { "@id": "https://csgobroker.com/#website" },
        "primaryImageOfPage": { "@id": `${pageUrl}#primaryimage` },
        "image": { "@id": `${pageUrl}#primaryimage` },
        "thumbnailUrl": jsonData.thumbnail,
        "datePublished": datePublished,
        "description": description,
        "breadcrumb": { "@id": `${pageUrl}#breadcrumb` },
        "inLanguage": langFull,
        "potentialAction": [
          { "@type": "ReadAction", "target": [pageUrl] }
        ]
      },
      {
        "@type": "ImageObject",
        "inLanguage": langFull,
        "@id": `${pageUrl}#primaryimage`,
        "url": image,
        "contentUrl": image,
        "width": imageWidth,
        "height": imageHeight,
        "caption": caption
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        "itemListElement": breadcrumb
      },
      {
        "@type": "WebSite",
        "@id": "https://csgobroker.com/#website",
        "url": "https://csgobroker.com",
        "name": "CSGOBROKER",
        "description": websiteDescription,
        "publisher": { "@id": "https://csgobroker.com/#organization" },
        "inLanguage": langFull
      },
      {
        "@type": "Organization",
        "@id": "https://csgobroker.com/#organization",
        "name": "CSGOBROKER",
        "url": "https://csgobroker.com",
        "logo": {
          "@type": "ImageObject",
          "inLanguage": langFull,
          "@id": "https://csgobroker.com/#/schema/logo/image/",
          "url": jsonData.author.avatar,
          "contentUrl": jsonData.author.avatar,
          "width": 512,
          "height": 512,
          "caption": "CSGOBROKER"
        },
        "image": { "@id": "https://csgobroker.com/#/schema/logo/image/" }
      },
      {
        "@type": "Person",
        "@id": `https://csgobroker.com/#/schema/person/${jsonData.author.id}`,
        "name": jsonData.author.name,
        "image": {
          "@type": "ImageObject",
          "inLanguage": langFull,
          "@id": "https://csgobroker.com/#/schema/person/image/",
          "url": jsonData.author.avatar,
          "contentUrl": jsonData.author.avatar,
          "caption": jsonData.author.name
        },
        "description": authorDescription,
        "gender": jsonData.author.gender
      }
    ]
  };

  const newJsonClean = stripDateModified(JSON.stringify(baseSchema));

  const currentBlock = existing ? existing[1].trim() : '';
  const isSame = stripDateModified(currentBlock) === newJsonClean;

  // Если schema совпадает, а менялись только технические штуки - dateModified не трогаем.
  const existingHash = existing ? ((existing[0].match(/\bdata-content-hash=(['\"])(.*?)\1/i) || [])[2] || null) : null;
  if (isSame && existingHash && existingHash === meaningfulHash) return;
  if (isSame && !existingHash) return; // старые страницы без хэша тоже не «освежаем»

  baseSchema['@graph'][0]['dateModified'] = gitISO; // Article
  baseSchema['@graph'][1]['dateModified'] = gitISO; // WebPage
  const finalJson = JSON.stringify(baseSchema, null, 2);
  const tagged = `<script type="application/ld+json" class="yoast-schema-graph" data-content-hash="${meaningfulHash}">\n${finalJson}\n</script>`;

  const updatedHtml = existing
    ? html.replace(existing[0], tagged)
    : html.replace(/(\s*)<\/head>/i, `\n${tagged}\n$1</head>`);

  fs.writeFileSync(htmlPath, updatedHtml, 'utf-8');
  fs.utimesSync(htmlPath, atime, mtime);
  console.log(`✅ Injected schema for: ${htmlPath}`);
}

languageDirs.forEach(langDir => {
  const baseDir = path.join(HTML_BASE_DIR, langDir, 'topic', 'guides');
  if (!fs.existsSync(baseDir)) return;

  fs.readdirSync(baseDir).forEach(file => {
    if (!file.endsWith('.html')) return;

    const slug = file.replace(/\.html$/, '');
    const htmlPath = path.join(baseDir, `${slug}.html`);
    injectSchemaForGuide(htmlPath, slug);
  });
});
