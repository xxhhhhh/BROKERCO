const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

function normalizeRobots(html) {
  return html.replace(/<meta\b[^>]*>/gi, tag =>
    tag.replace(/\sproperty\s*=\s*(["'])robots\1/i, ' name="robots"'));
}

function lazyMenu(html) {
  return html.replace(/(<a\b[^>]*class="weapon-selection-redir"[^>]*>\s*<img)\b(?![^>]*\bloading=)/gi,
    '$1 loading="lazy" decoding="async"');
}

function key(name) {
  return name.replace(/&amp;/g, "&").replace(/&#(?:39|x27);/gi, "'")
    .replace(/^★\s*/, "").replace(/[™®]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

function loadPrices(root) {
  const file = path.join(root, "code-parts/topics/skins-data/skins-prices.json");
  if (!fs.existsSync(file)) return new Map();
  const text = fs.readFileSync(file, "utf8");
  if (/^<<<<<<< /m.test(text)) throw new Error("Unresolved Git conflict in " + file + ". Merge both price snapshots before rebuilding SEO.");
  return new Map(JSON.parse(text)
    .filter(p => p.name && Number.isFinite(p.min_price) && p.min_price > 0)
    .map(p => [key(p.name), p]));
}

function inventoryDate(html) {
  const stamp = html.match(/<!--\s*inventory-updated-at:\s*([^\s]+)\s*-->/i)?.[1];
  return Number.isFinite(Date.parse(stamp)) ? new Date(stamp).toISOString() : null;
}

// Keep the existing browser price nodes. Exact wear/variant matches only.
function renderInventory(html, prices) {
  const date = inventoryDate(html);
  if (date) {
    const day = date.slice(0, 10).split("-").reverse().join(".");
    html = html.replace(/(class="topic-inventory-update">[^<]*<span>)[^<]*/, "$1" + day);
  }
  if (!prices.size) return html;
  const snapshot = priceInventory(html, prices);
  html = snapshot.html;
  // Never label a partial subtotal as the total.
  const complete = snapshot.pricedCents > 0 && !snapshot.missing && !html.includes('class="skin-price-info loading"');
  return html.replace(/(class="topic-inventory-summary">[^<]*<span>[^<]*<\/span>[^<]*<span>)[^<]*/,
    (_, prefix) => prefix + (complete ? (snapshot.pricedCents / 100).toFixed(2) + "$" : ""))
    .replace(/class="topic-extra-info(?: show)?"(?=>\s*<div class="topic-inventory-summary")/,
      complete ? 'class="topic-extra-info show"' : 'class="topic-extra-info"');
}

// Wiki ranking and inventory summaries must price exactly the same items.
function priceInventory(html, prices) {
  let pricedCents = 0, missing = 0;
  const card = /(<(?:div|a) class="skin\b[^"]*"[^>]*weapon="([^"]*)"[^>]*>\s*<img[^>]*>\s*(?:<div class="skin-amount">(\d+)<\/div>\s*)?<div class="skin-desc-name">([^<]+)<\/div>\s*)<div class="skin-price-info(?: loading)?">(?:<div class="(?:default|souvenir)-price-info">[^<]*<\/div>)?<\/div>/g;
  html = html.replace(card, (_, prefix, weapon, count, label) => {
    const name = key(label);
    const type = /sticker/i.test(weapon) ? "sticker" : /charm/i.test(weapon) ? "charm" : "";
    const baseSticker = name.startsWith("sticker slab | ") && prices.get(name.replace(/^sticker slab /, "sticker "));
    const quote = name === "sticker slab" ? {min_price: 0.49} : baseSticker ? {min_price: (Math.round(baseSticker.min_price * 100) + 49) / 100} : prices.get(name) || (type && prices.get(type + " | " + name));
    if (!quote) {
      missing++;
      return prefix + '<div class="skin-price-info loading"></div>';
    }
    const { min_price: min } = quote;
    pricedCents += Math.round(min * 100) * Number(count || 1);
    const text = min.toFixed(2) + "$";
    const variant = name.startsWith("souvenir ") ? "souvenir" : "default";
    return prefix + '<div class="skin-price-info"><div class="' + variant + '-price-info">' + text + '</div></div>';
  });
  return { html, pricedCents, missing };
}

// Compare visible content, ignoring checks, price refreshes and generated markup.
function revision(html, previous, fallback, now) {
  const body = html.split(/<body\b[^>]*>/i)[1] || html;
  const description = html.match(/<meta\b[^>]*\sname=["']description["'][^>]*>/i)?.[0] || "";
  const content = description + (html.match(/<title>[^<]*/i)?.[0] || "") + body
    .replace(/<!--[^]*?-->|<script\b[^]*?<\/script>|<style\b[^]*?<\/style>/gi, "")
    .replace(/<div class="(?:default|souvenir)-price-info">[^<]*<\/div>/g, "")
    .replace(/<div class="topic-inventory-(?:summary|update)">.*?<\/div>/g, "")
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const hash = createHash("sha256").update(content).digest("hex").slice(0, 24);
  const stamp = inventoryDate(html);
  const date = !previous ? stamp || fallback || now :
    previous.hash === hash ? previous.date :
    stamp && stamp > previous.date ? stamp : now;
  return { hash, date };
}

module.exports = { normalizeRobots, lazyMenu, renderInventory, priceInventory, loadPrices, revision };
