// File: fullfill.js

/**
 * Простая обертка для последовательного запуска скриптов Node.
 * Использование:
 *   node fullfill.js [--dir <path>] [--start <name.js>] [--only <a.js,b.js>]
 *                                       [--continue-on-error] [--timeout <ms>] [--help]
 *
 * Примеры:
 *   node fullfill.js
 *   node fullfill.js --start schema-inject.js
 *   node fullfill.js --only build-search-config.js,meta-and-sitemap.js,schema-inject.js --continue-on-error
 *   node fullfill.js --dir ./code-parts/offline-scripts --timeout 600000
 *
 * Почему spawn(node, file): единый способ исполнения .js с текущей версией Node, без зависимости от execute-битов.
 */

const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ORDER = [
  "static-players-fill.js", // /topic reads these inventories
  "build-craft-totals.mjs", // refresh both sticker catalogs before rendering the wiki
  "build-skin-pages.mjs", // only cases, for catalog links and prices
  "static-topics-fill.js",
  "freebies-fill.js",
  "generate-go-redirects.js",
  "static-pages-fill.js",
  "alt-langs.js",
  "build-search-config.js",
  "meta-and-sitemap.js",
  "schema-inject.js" // hash the final inventory prices and read the updated page revisions
];

const HELP_TEXT = `
Run offline scripts sequentially.

Options:
  --dir <path>              Директория со скриптами (по умолчанию ./code-parts/offline-scripts).
  --start <name.js>         Начать с указанного файла (включительно).
  --only <a.js,b.js>        Запустить только перечисленные файлы в указанном порядке, но валидировать наличие в ORDER.
  --continue-on-error       Не останавливать цепочку при не-нулевом exit code скрипта.
  --timeout <ms>            Таймаут на каждый скрипт (0 - без таймаута).
  --help                    Показать эту справку.
`.trim();

function parseArgs(argv) {
  const args = new Map();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const eq = a.indexOf("=");
    if (eq !== -1) {
      args.set(a.slice(0, eq), a.slice(eq + 1));
      continue;
    }
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      args.set(a, next);
      i++;
    } else {
      args.set(a, true);
    }
  }
  return args;
}

function resolveDir(cliDir) {
  if (cliDir) return path.resolve(process.cwd(), cliDir);
  // Важно: не использовать абсолютный "/code-parts/..." чтобы не зависеть от корня FS.
  return path.resolve(__dirname, "code-parts", "offline-scripts");
}

function filterOrder(order, { onlyList, startFrom }) {
  let list = [...order];

  if (onlyList && onlyList.length) {
    const set = new Set(order); // защита от опечаток
    const invalid = onlyList.filter((n) => !set.has(n));
    if (invalid.length) {
      throw new Error(
        `--only содержит имена вне фиксированного ORDER: ${invalid.join(", ")}`
      );
    }
    list = onlyList;
  }

  if (startFrom) {
    const idx = list.indexOf(startFrom);
    if (idx === -1) {
      throw new Error(
        `--start '${startFrom}' не найден в целевом списке запуска.`
      );
    }
    list = list.slice(idx);
  }

  return list;
}

function exists(filePath) {
  try {
    fs.accessSync(filePath, fs.constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

function runNodeScript(absPath, timeoutMs, args = []) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [absPath, ...args], {
      cwd: __dirname,
      stdio: "inherit",
      env: process.env,
    });

    let timeoutHandle = null;
    if (timeoutMs > 0) {
      timeoutHandle = setTimeout(() => {
        // Почему SIGTERM: даем шанс корректно завершиться.
        child.kill("SIGTERM");
      }, timeoutMs);
    }

    child.on("exit", (code, signal) => {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      const durationMs = Date.now() - started;
      resolve({ code: code ?? 0, signal: signal ?? null, durationMs });
    });

    child.on("error", (err) => {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      const durationMs = Date.now() - started;
      // Квазикод 127 для "не удалось запустить".
      resolve({ code: 127, signal: null, durationMs, error: err });
    });
  });
}

async function main() {
  const started = Date.now();
  const args = parseArgs(process.argv.slice(2));

  if (args.has("--help")) {
    console.log(HELP_TEXT);
    process.exit(0);
  }

  const continueOnError = args.has("--continue-on-error");
  for (const key of ["--dir", "--only", "--start", "--timeout"]) {
    if (args.has(key) && (args.get(key) === true || !args.get(key).trim())) throw Error("Missing value: " + key);
  }
  const timeoutMs = Number(args.get("--timeout") ?? 0);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 0 || timeoutMs > 2147483647) throw Error("Invalid --timeout");

  const onlyList = (args.get("--only") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const dir = resolveDir(args.get("--dir"));
  if (args.has("--only") && !onlyList.length) throw Error("Empty --only");
  const startFrom = args.get("--start");

  const runList = filterOrder(ORDER, { onlyList, startFrom });
  const scriptPath = name => ["build-craft-totals.mjs", "build-skin-pages.mjs"].includes(name)
    ? path.resolve(dir, "../topics/skins-data/pages", name)
    : path.join(dir, name);

  console.log(`Directory: ${dir}`);
  console.log(`Plan: ${runList.join(" → ")}`);
  if (timeoutMs > 0) {
    console.log(`Per-script timeout: ${timeoutMs} ms`);
  }
  if (continueOnError) {
    console.log(`Mode: continue on error`);
  }
  console.log("");

  if (!continueOnError) {
    const missing = runList.filter(name => !exists(scriptPath(name)));
    if (missing.length) throw Error("Missing scripts: " + missing.join(", "));
  }
  let finalExitCode = 0;
  const summary = [];

  for (const name of runList) {
    const abs = scriptPath(name);

    if (!exists(abs)) {
      console.error(`✖ Файл не найден: ${abs}`);
      summary.push({ name, status: "missing" });
      finalExitCode = finalExitCode || 2; // код "нет файла"
      if (!continueOnError) break;
      continue;
    }

    console.log(`▶ ${name}`);
    const { code, signal, durationMs, error } = await runNodeScript(
      abs,
      timeoutMs,
      name === "build-skin-pages.mjs" ? ["cases"] : []
    );

    if (error) {
      console.error(`✖ Ошибка запуска: ${name}: ${error.message}`);
    }

    if (signal) {
      console.error(
        `✖ ${name} завершен по сигналу ${signal} (${durationMs} ms)`
      );
      summary.push({ name, status: `signal:${signal}`, ms: durationMs });
      finalExitCode = finalExitCode || 128;
      if (!continueOnError) break;
      continue;
    }

    if (code !== 0) {
      console.error(`✖ ${name} exit code ${code} (${durationMs} ms)`);
      summary.push({ name, status: `exit:${code}`, ms: durationMs });
      finalExitCode = finalExitCode || code;
      if (!continueOnError) break;
      continue;
    }

    console.log(`✓ ${name} (${durationMs} ms)\n`);
    summary.push({ name, status: "ok", ms: durationMs });
  }

  // Итоговый отчет
  console.log("\nSummary:");
  for (const row of summary) {
    const ms = row.ms != null ? `${row.ms} ms` : "-";
    const mark = row.status === "ok" ? "✓" : "✖";
    console.log(`${mark} ${row.name}  [${row.status}]  ${ms}`);
  }

  console.log("Total: " + ((Date.now() - started) / 1000).toFixed(1) + " s");
  process.exitCode = finalExitCode;
}

main().catch((e) => {
  console.error("Unhandled error:", e);
  process.exit(1);
});
