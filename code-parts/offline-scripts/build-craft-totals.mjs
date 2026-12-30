import fs from "node:fs";

const pages = ["ru/topic/sticker-crafts.html", "topic/sticker-crafts.html"];
const rows = JSON.parse(fs.readFileSync("code-parts/topics/skins-data/skins-prices.json", "utf8"));
const cents = new Map(rows
  .filter(row => row.name?.startsWith("Sticker | ") && row.price_status === "live" &&
    Number.isFinite(row.min_price) && row.min_price > 0)
  .map(row => [row.name, Math.round(row.min_price * 100)]));

function totalFor(card) {
  let total = 0;
  const slots = card.split(/<div class="skin(?: [^"]*)?"[^>]*>/).slice(1);
  for (const slot of slots) {
    if (/^\s*<\/div>/.test(slot)) continue; // Blank layout slot.
    const label = slot.match(/class="skin-desc-name">([^<]+)</)?.[1];
    if (!label) return null;
    const name = label.replace(/&amp;/g, "&").replace(/&#(?:39|x27);|&apos;/gi, "'")
      .replace(/&quot;/g, '"').trim().replace(/^Sticker\s*\|\s*|\s*\|\s*Sticker$/gi, "");
    const value = cents.get("Sticker | " + name);
    if (!value) return null;
    const amount = Number(slot.match(/class="skin-amount">(\d+)</)?.[1] ?? 1);
    total += value * amount;
  }
  return total ? (total / 100).toFixed(2) + "$" : null;
}

const totals = {};
for (const file of pages) {
  const html = fs.readFileSync(file, "utf8");
  let priced = 0, cards = 0;
  const output = html.replace(/<a class="topic-grandbox sticker"[^>]*>[\s\S]*?<\/a>/g, card => {
    cards++;
    const total = totalFor(card);
    const id = card.match(/href="(?:\/ru)?\/topic\/sticker-crafts\/([^"/?#]+)"/)?.[1]?.replace(/\.html$/, "");
    if (id && total) totals[id] = Number.parseFloat(total);
    if (total) priced++;
    // Use the box as the anchor so a missing badge returns when all prices are available.
    return card.replace(/(<div class="topic-box">)(\r?\n[ \t]*)(?:<div class="best (?:craft-sticker-total|cheap|mid|exp)">[^<]*<\/div>\s*)?/,
      (_, box, space) => total ? box + space + '<div class="best craft-sticker-total">' + total + '</div>' + space : box + space);
  });
  if (!cards || (output.match(/class="best craft-sticker-total"/g) || []).length !== priced) {
    throw new Error("Unexpected craft markup in " + file);
  }
  if (output !== html) fs.writeFileSync(file, output);
  console.log(file, priced + "/" + cards, "crafts priced");
}

// Small lookup for individual skin pages. No per-skin rebuild on price changes.
const lookup = "code-parts/topics/skins-data/craft-totals.json";
const payload = JSON.stringify(totals) + "\n";
if (!fs.existsSync(lookup) || fs.readFileSync(lookup, "utf8") !== payload) fs.writeFileSync(lookup, payload);
