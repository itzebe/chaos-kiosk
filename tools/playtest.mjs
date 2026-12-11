#!/usr/bin/env node
// Run a human playtest: serve the game, hand each player a URL, and read their
// sessions as they land.
//
//   node tools/playtest.mjs --players ana,ben,cam [--watch playtests] [--port 8000]
//
// It starts a local server, prints one link per player (?p=<name> tags every row
// of their session), and watches a folder. When a player exports their session
// (E key, or CONFIG > SESSION LOG > EXPORT) and the file is moved into that
// folder, the session is analysed and printed within a second. Ctrl-C prints the
// pooled summary.
//
// Nothing leaves the machine: the game has no network code, the export is a local
// download, and this tool only reads files you put in the folder.
//
// This reads comprehension, not taste. Whether a session was fun is still a
// question for the player, in words.

import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join, resolve, basename } from "node:path";
import { startStaticServer } from "./serve.mjs";
import { analyse, formatSession, formatPool } from "./session.mjs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf("--" + name);
  return i > -1 ? process.argv[i + 1] : fallback;
};

const PLAYERS = arg("players", "p1,p2,p3,p4").split(",").map(s => s.trim()).filter(Boolean);
const WATCH = resolve(arg("watch", "playtests"));
const PORT = Number(arg("port", 8000));

for (const p of PLAYERS) {
  if (!/^[A-Za-z0-9_-]{1,12}$/.test(p)) {
    console.error(`bad player name "${p}": 1-12 letters, digits, dash or underscore (it goes in the CSV).`);
    process.exit(2);
  }
}

mkdirSync(WATCH, { recursive: true });

const seen = new Set();
const sessions = [];

function take(file) {
  if (seen.has(file)) return;
  seen.add(file);
  try {
    const s = analyse(file);
    if (!s.shifts && !s.serves) {
      console.log(`\n${basename(file)}: no shifts and no serves — an export taken before play?`);
      return;
    }
    sessions.push(s);
    console.log("\n" + formatSession(s));
    const flag = s.unfairWalkouts > 0 ? " · ask them about the walkouts" : "";
    console.log(`  [${sessions.length} session(s) read${flag}]`);
  } catch (e) {
    console.log(`\n${basename(file)}: could not read (${e.message})`);
  }
}

function scan() {
  let names = [];
  try { names = readdirSync(WATCH); } catch { /* the folder may vanish */ }
  for (const n of names.sort()) {
    if (!n.startsWith("chaos-kiosk-") || !n.endsWith(".csv")) continue;
    const file = join(WATCH, n);
    try { if (!statSync(file).isFile()) continue; } catch { continue; }
    take(file);
  }
}

const srv = await startStaticServer(resolve("greybox"), { port: PORT });

console.log("Chaos Kiosk — playtest session\n");
console.log(`  server    ${srv.origin}`);
console.log(`  watching  ${WATCH}\n`);
console.log("  One link per player — the name tags every row of their session:");
for (const p of PLAYERS) console.log(`    ${p.padEnd(8)} ${srv.url(`/index.html?p=${p}`)}`);
console.log(`
  Per player, in order:
    1. Open their link. Click START RUN.
    2. Play one run: three shifts, then the results card.
    3. Press E (or CONFIG > SESSION LOG > EXPORT). The browser downloads
       chaos-kiosk-<name>-<session>.csv.
    4. Move that file into  ${WATCH}
    5. Answer out loud: "what was confusing, and what was boring?" — the log
       cannot answer that.

  Ctrl-C when everyone has played.
`);

scan();
const before = sessions.length;
if (before) console.log(`(read ${before} session(s) already in the folder)\n`);

const timer = setInterval(scan, 1000);

const stop = async () => {
  clearInterval(timer);
  await srv.close();
  if (sessions.length) {
    console.log("\n" + "-".repeat(60) + "\n");
    for (const s of sessions) console.log(formatSession(s) + "\n");
    if (sessions.length > 1) console.log(formatPool(sessions));
    const quiet = sessions.filter(s => s.serves === 0 || s.straps === 0).length;
    if (quiet) console.log(`${quiet} of ${sessions.length} session(s) never served or never strapped — check those first.`);
  } else {
    console.log("\nno sessions were read.");
  }
  process.exit(0);
};

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
