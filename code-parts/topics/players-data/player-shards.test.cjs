const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const fetcher = path.join(__dirname, "fetch-players-inventories.js");
const merger = path.resolve(__dirname, "./players-list/merge-fetch-results.js");
const data = "code-parts/topics/players-data/";
const source = data + "players-list/fetch-players.json";
const index = data + "players-list/players.json";
const teams = data + "players-list/teams.json";
const inventories = data + "players-inventories/";
const baseline = "2026-01-01T00:00:00Z";
const profiles = [
  { nickname: "A", team: "Old" },
  { nickname: "B", team: "Old" },
  { nickname: "C", team: "New" },
];

function fixture(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "csgo-shards-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const file = f => path.join(temp, f);
  const read = f => JSON.parse(fs.readFileSync(file(f), "utf8"));
  const write = (f, doc) => {
    fs.mkdirSync(path.dirname(file(f)), { recursive: true });
    fs.writeFileSync(file(f), JSON.stringify(doc));
  };
  write(source, { players: profiles });
  write(index, {
    updatedAt: baseline,
    players: profiles.map(p => ({ ...p, slug: p.nickname.toLowerCase(), steamid64: "", fetchOk: true })),
  });
  write(teams, { teams: [{ team: "Old", slug: "old", region: "EU", players: [{ slug: "a" }, { slug: "b" }] }] });
  // Missing Steam IDs exercise the real CLI without making any network requests.
  function shard(id, total, ...args) {
    const work = file("worker-" + id);
    fs.cpSync(file(data), path.join(work, data), { recursive: true });
    execFileSync(process.execPath, [fetcher, "--root", work, "--delay", "0",
      "--shard-index", String(id), "--shard-total", String(total), ...args]);
    const download = "_downloaded/shard-" + id + "/";
    fs.mkdirSync(file("_downloaded"), { recursive: true });
    fs.renameSync(work, file(download));
    return download;
  }
  const merge = () => execFileSync(process.execPath, [merger], { cwd: temp, stdio: "pipe" });
  return { file, read, write, shard, merge };
}

test("workers partition real rows and files, merge keeps current team and identity", t => {
  const { file, read, write, shard, merge } = fixture(t);
  const first = shard(0, 2);
  const second = shard(1, 2);
  for (const [dir, i, expected] of [[first, 0, ["a", "c"]], [second, 1, ["b"]]]) {
    const manifest = read(dir + "_workflow/shards/players-shard-" + i + "-of-2.json");
    assert.deepEqual(manifest.players.map(row => row.slug), expected);
    assert.deepEqual(fs.readdirSync(file(dir + "_artifact/" + inventories)).sort(), expected.map(s => s + ".json"));
  }
  write(source, { players: [{ nickname: "A", team: "New", name: "Latest Name" }, ...profiles.slice(1)] });
  merge();
  assert.equal(read(index).failedCount, 3);
  assert.equal(read(index).players[0].team, "New");
  assert.equal(read(inventories + "a.json").name, "Latest Name");
  assert.equal(read(inventories + "a.json").team, "New");
  assert.deepEqual(read(teams).teams.map(row => [row.team, row.players.map(p => p.slug)]),
                   [["New", ["a", "c"]], ["Old", ["b"]]]);
  assert.equal(read(teams).teams[1].region, "EU");
});

test("partial and empty shards do not replace unrelated players", t => {
  const { file, read, write, shard, merge } = fixture(t);
  const current = read(index);
  write(inventories + "c.json", { untouched: true });
  shard(0, 2, "--only", "B");
  const empty = shard(1, 2, "--only", "B");
  assert.equal(read(empty + "_workflow/shards/players-shard-1-of-2.json").players.length, 0);
  merge();
  assert.deepEqual(read(inventories + "c.json"), { untouched: true });
  assert.deepEqual(read(index).players[0], current.players[0]);
  assert.equal(read(index).failedCount, 1);
  assert.equal(fs.existsSync(file(inventories + "a.json")), false);
});

test("legacy single shard uses only supplied files and cannot be replayed over a newer index", t => {
  const { read, write, shard, merge } = fixture(t);
  const dir = shard(0, 1, "--only", "A");
  const manifest = dir + "_workflow/shards/players-shard-0-of-1.json";
  const first = read(manifest).players[0];
  write(manifest, { mode: "inventory", shardIndex: 0, shardTotal: 1, updatedAt: baseline,
    players: [first, ...read(index).players.slice(1)] });
  merge();
  assert.equal(read(index).failedCount, 1);
  assert.throws(merge, /newer than/);
});

test("changed account and newer inventory are protected, incomplete shard sets fail before writing", t => {
  const { read, write, shard, merge } = fixture(t);
  shard(0, 2);
  assert.throws(merge, /Incomplete/);
  assert.equal(read(index).updatedAt, baseline);
  shard(1, 2);
  const old = { slug: "b", updatedAt: "2099-01-01T00:00:00Z" };
  write(inventories + "b.json", old);
  write(source, { players: [{ ...profiles[0], steamid64: "replaced" }, ...profiles.slice(1)] });
  merge();
  assert.deepEqual(read(inventories + "b.json"), old);
  assert.equal(read(index).players[0].fetchOk, true);
  assert.equal(read(index).players[1].fetchOk, true);
  assert.equal(read(index).players[2].fetchOk, false);
});
