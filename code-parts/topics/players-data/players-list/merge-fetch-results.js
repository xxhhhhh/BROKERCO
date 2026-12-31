// Run from the repository root after actions/download-artifact.
// Each worker exports one manifest and only its own Steam inventory files.
// Resolve profiles and rosters from the checkout used for publishing, because
// a transfer or a corrected Steam account can land while Steam is being read.
const fs = require("node:fs/promises");
const path = require("node:path");
const {
  safeSlug, loadPlayersSource, buildTeamsDocument, teamsListsAreEqual,
} = require("../fetch-players-inventories.js");

const root = process.cwd();
const downloads = path.join(root, "_downloaded");
const data = "code-parts/topics/players-data";
const inventories = data + "/players-inventories";
const indexFile = data + "/players-list/players.json";
const teamsFile = data + "/players-list/teams.json";

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch (err) {
    if (err.code === "ENOENT" && fallback !== undefined) return fallback;
    throw err;
  }
}
async function writeJson(file, doc) {
  await fs.writeFile(file, JSON.stringify(doc, null, 2), "utf8");
}

async function collectShards(existing) {
  const dirs = (await fs.readdir(downloads)).filter(name => /^shard-\d+$/.test(name));
  if (!dirs.length) dirs.push(""); // A single artifact downloaded by name.
  const indexes = new Set();
  const updates = new Map();
  for (const dir of dirs) {
    const folder = path.join(downloads, dir);
    const manifests = path.join(folder, "_workflow/shards");
    const files = (await fs.readdir(manifests)).filter(f => /^players-shard-\d+-of-\d+\.json$/.test(f));
    if (files.length !== 1) throw Error("Expected one player manifest in " + folder);
    const doc = await readJson(path.join(manifests, files[0]));
    const { shardIndex, shardTotal, players } = doc;
    if (!Array.isArray(players) || shardTotal !== dirs.length || indexes.has(shardIndex)
        || !Number.isInteger(shardIndex) || shardIndex < 0 || shardIndex >= shardTotal
        || files[0] !== `players-shard-${shardIndex}-of-${shardTotal}.json`) {
      throw Error("Incomplete or inconsistent inventory shards");
    }
    indexes.add(shardIndex);
    // Previous runs exported an entire index for every shard. Only a single
    // old shard can be safely replayed, and only for files actually present.
    const legacy = doc.format === undefined && shardTotal === 1 && doc.mode === "inventory";
    if (!legacy && doc.format !== 2) throw Error("Unsupported inventory manifest");
    const base = legacy ? doc.updatedAt : doc.baseUpdatedAt;
    if (existing.updatedAt && !(Date.parse(base) >= Date.parse(existing.updatedAt))) {
      throw Error("Player index is newer than the inventory shard baseline");
    }
    const source = path.join(folder, "_artifact", inventories);
    const available = legacy ? new Set(await fs.readdir(source)) : null;
    for (const row of players) {
      const slug = row.slug;
      if (!slug || slug !== safeSlug(row.nickname) || updates.has(slug)) {
        throw Error("Invalid or duplicate inventory row: " + slug);
      }
      if (legacy && !available.has(slug + ".json")) continue;
      updates.set(slug, { row, file: path.join(source, slug + ".json") });
    }
  }
  return updates;
}

async function main() {
  const existing = await readJson(indexFile, { players: [] });
  const updates = await collectShards(existing);
  if (!updates.size) {
    console.log("[MERGE] No matching inventory files");
    return;
  }
  const profiles = await loadPlayersSource(data + "/players-list/fetch-players.json");
  const bySlug = new Map(profiles.map(p => [safeSlug(p.nickname), p]));
  if (bySlug.size !== profiles.length) throw Error("Duplicate nickname slug in player source");
  const index = new Map(existing.players.map(p => [p.slug, p]));
  const writes = new Map();
  for (const [slug, { row, file }] of updates) {
    const profile = bySlug.get(slug);
    if (!profile || profile.steamid64 !== row.steamid64) {
      console.warn("[MERGE] Player removed or Steam account changed, skipping", slug);
      continue;
    }
    const inv = await readJson(file);
    if (inv.slug !== slug || !Array.isArray(inv.items) ||
        (row.steamid64 && inv.steamid64 !== row.steamid64)) {
      throw Error("Inventory and manifest disagree for " + slug);
    }
    const target = path.join(inventories, slug + ".json");
    const current = await readJson(target, null);
    if (current?.updatedAt && !(Date.parse(inv.updatedAt) >= Date.parse(current.updatedAt))) {
      console.warn("[MERGE] Preserving newer inventory for", slug);
      continue;
    }
    const identity = {
      nickname: profile.nickname,
      real_nickname: profile.real_nickname || profile.nickname,
      team: profile.team,
      isContentCreator: profile.isContentCreator,
    };
    Object.assign(inv, identity);
    for (const field of ["name", "nationality", "born", "twitch", "faceit"]) {
      inv[field] = profile[field] || current?.[field] || inv[field] || "";
    }
    if (JSON.stringify(inv) !== JSON.stringify(current)) writes.set(target, inv);
    index.set(slug, { ...index.get(slug), ...row, ...identity, updatedAt: inv.updatedAt });
  }

  const players = [...index.values()].sort((a, b) =>
    a.nickname.localeCompare(b.nickname, "en", { sensitivity: "base", numeric: true }));
  const successCount = players.filter(p => p.fetchOk).length;
  const previous = await readJson(teamsFile, { teams: [] });
  const teams = await buildTeamsDocument(profiles, root, {
    existingTeamsDoc: previous, mergeWithExisting: false,
  });
  await fs.mkdir(inventories, { recursive: true });
  for (const [file, doc] of writes) await writeJson(file, doc);
  if (!teamsListsAreEqual(previous.teams, teams.teams)) await writeJson(teamsFile, teams);
  await writeJson(indexFile, {
    updatedAt: new Date().toISOString(),
    count: players.length,
    successCount,
    failedCount: players.length - successCount,
    players,
  });
  console.log(`[MERGE] updated files=${writes.size}, players=${players.length}, success=${successCount}, failed=${players.length - successCount}`);
}

main().catch(err => {
  console.error("[MERGE FATAL]", err);
  process.exitCode = 1;
});
