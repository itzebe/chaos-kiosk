#!/usr/bin/env node
// Browser checks for Chaos Kiosk: layout at five viewports, resize, no network,
// no console errors, and a live audio level. Dev-only; nothing here ships.
//
//   node tools/verify.mjs [--url file:///abs/path/greybox/index.html]
//
// Needs puppeteer-core and a Chromium binary. Set CHROME=/path/to/chrome if the
// default is not right. Exits 2 (skipped) when the tooling is missing, so a skip
// is never reported as a pass.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const url = process.argv.includes("--url")
  ? process.argv[process.argv.indexOf("--url") + 1]
  : pathToFileURL(resolve("greybox/index.html")).href;

const CHROME = process.env.CHROME || ["/usr/bin/chromium", "/usr/bin/google-chrome",
  "/usr/bin/chromium-browser", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
  .find(p => existsSync(p));

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error("SKIP: puppeteer-core is not installed. `npm i -D puppeteer-core` or skip these checks.");
  process.exit(2);
}
if (!CHROME) {
  console.error("SKIP: no Chrome/Chromium binary found. Set CHROME=/path/to/binary.");
  process.exit(2);
}

const VIEWPORTS = [
  [1024, 600], [1280, 800], [1366, 650], [1440, 900], [1920, 1080]
];
const TABS = ["play", "bench", "ledger", "config"];
const SEED = {
  v: 1, wallet: 640, owned: ["cap", "latch"], best: [3, 2, 1],
  history: Array.from({ length: 12 }, (_, i) => ({ coins: 40 + i * 7, stars: [i % 4, 0, 0], at: 1 })),
  runs: 12, serves: 180, catches: 9, walkouts: 4
};

const fails = [];
const fail = (m) => { fails.push(m); console.log("  FAIL " + m); };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
         "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
const errors = [], offOrigin = [];
page.on("pageerror", e => errors.push(String(e)));
page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
// Off-origin means "not the document's own origin", so the same check works
// against file:// (origin "null") and against the deployed site.
const originOf = u => { try { return new URL(u).origin; } catch { return "bad-url"; } };
let home = originOf(url);   // set before navigation, or the document request counts as off-origin
page.on("request", r => {
  const u = r.url();
  if (u.startsWith("data:") || u.startsWith("blob:")) return;
  if (originOf(u) !== home) offOrigin.push(u);
});

await page.setViewport({ width: 1280, height: 800 });
await page.goto(url, { waitUntil: "load" });
home = originOf(page.url());
await page.evaluate(s => localStorage.setItem("chaos-kiosk-save-v1", JSON.stringify(s)), SEED);
await page.reload({ waitUntil: "load" });

console.log("viewports");
for (const [w, h] of VIEWPORTS) {
  await page.setViewport({ width: w, height: h });
  await new Promise(r => setTimeout(r, 150));
  const doc = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  if (doc > 0) fail(`${w}x${h}: page scrolls by ${doc}px`);
  for (const t of TABS) {
    await page.click("#tab-" + t);
    await new Promise(r => setTimeout(r, 120));
    const over = await page.evaluate(() => {
      const b = document.querySelector(".body");
      return b.scrollHeight - b.clientHeight;
    });
    if (over > 0) fail(`${w}x${h} ${t}: body overflows by ${over}px`);
  }
}
console.log("  " + (fails.length ? "see failures above" : "no overflow at any size or tab"));

const before = await page.evaluate(() => document.querySelector("canvas").width);
await page.setViewport({ width: 900, height: 620 });
await new Promise(r => setTimeout(r, 250));
const after = await page.evaluate(() => document.querySelector("canvas").width);
if (after === before) fail(`resize: canvas width stayed ${before}`);
console.log(`  resize: canvas ${before} -> ${after}`);

await page.setViewport({ width: 1280, height: 800 });
await page.click("#tab-play");
await page.click("#startRun");
await new Promise(r => setTimeout(r, 1200));
let peak = 0, rms = 0;
for (let i = 0; i < 20; i++) {
  const a = await page.evaluate(() => window.__kiosk.state().audio);
  if (a) { peak = Math.max(peak, a.peak); rms = Math.max(rms, a.rms); }
  await new Promise(r => setTimeout(r, 80));
}
const scene = await page.evaluate(() => window.__kiosk.state().scene);
if (scene !== "run") fail(`start: scene is "${scene}", expected "run"`);
if (peak > 1) fail(`audio: peak ${peak} clips`);
if (peak < 0.05) fail(`audio: peak ${peak} is silent`);
console.log(`  run: scene=${scene} audioPeak=${peak.toFixed(3)} audioRms=${rms.toFixed(3)}`);

// The session recorder must round-trip: a real mouse drag is served, the shift
// ends, EXPORT writes a file, and tools/session.mjs reads it back.
await page.evaluate(() => { const k = window.__kiosk; k.place("cola", 0, 0); k.spawn("cola"); });
const geo = await page.evaluate(() => {
  const st = window.__kiosk.state();
  const r = document.getElementById("c").getBoundingClientRect();
  const to = (x, y) => [r.left + x * r.width / 960, r.top + y * r.height / 600];
  const item = st.items.find(i => i.type === "cola" && i.state === "slot");
  return { from: to(item.x, item.y), to: to(815, 140 + 42) };
});
await page.mouse.move(...geo.from);
await page.mouse.down();
await page.mouse.move((geo.from[0] + geo.to[0]) / 2, (geo.from[1] + geo.to[1]) / 2, { steps: 6 });
await page.mouse.move(...geo.to, { steps: 6 });
await page.mouse.up();
await new Promise(r => setTimeout(r, 200));
const served = await page.evaluate(() => window.__kiosk.state().served);
if (served < 1) fail("recorder: a real mouse drag did not serve a customer");

// A shift that ends naturally and is then ended again must pay once.
const ends = await page.evaluate(() => {
  const k = window.__kiosk;
  k.endShiftNow(); k.endShiftNow();
  return k.csv().split("\n").filter(l => l.includes('"shift_end"')).length;
});
if (ends !== 1) fail(`endShift: ${ends} shift_end events for one shift, expected 1`);
else console.log("  endShift: one payout per shift");

// A sliding item already claims the cell it is moving into. If itemAt ignored
// that, a restock could drop a second item into the same cell and one of the two
// would sit unreachable behind the other, costing the player a sale and a slot.
const dups = await page.evaluate(() => {
  const k = window.__kiosk;
  k.goShift(0);
  const bad = [];
  for (let i = 0; i < 8; i++) {
    k.forceFlip(); k.tick(0.8);
    const cells = new Set();
    for (const it of k.state().items) {
      if (it.state !== "slot" && it.state !== "sliding") continue;
      const key = it.s + "," + it.c;
      if (cells.has(key)) bad.push(`${it.type}@${key}`);
      cells.add(key);
    }
  }
  return bad;
});
if (dups.length) fail(`shelf: two items share a cell (${dups.join(", ")})`);
else console.log("  shelf: no cell ever holds two items");

const dl = join(tmpdir(), "kiosk-dl");
rmSync(dl, { recursive: true, force: true });
mkdirSync(dl, { recursive: true });
const client = await page.target().createCDPSession();
await client.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dl });
// The service sheet's tab strip is not laid out over the results card, so the
// buttons are clicked in the page: the real listeners run, the download is real.
await page.evaluate(() => {
  document.querySelector('[data-tab="config"]').click();
  document.getElementById("cfgExport").click();
});
let csvPath = null;
for (let i = 0; i < 40 && !csvPath; i++) {
  const f = readdirSync(dl).find(n => n.startsWith("chaos-kiosk-") && n.endsWith(".csv"));
  if (f) csvPath = join(dl, f); else await new Promise(r => setTimeout(r, 100));
}
if (!csvPath) fail("recorder: EXPORT produced no file");
else {
  const rows = readFileSync(csvPath, "utf8").split("\n").filter(Boolean);
  const serves = rows.filter(l => l.includes('"serve"')).length;
  if (serves < 1) fail(`recorder: export has ${rows.length} rows and no serve`);
  let summary = "";
  try {
    summary = execFileSync(process.execPath, [fileURLToPath(new URL("./session.mjs", import.meta.url)), csvPath], { encoding: "utf8" });
  } catch (e) {
    fail(`recorder: tools/session.mjs failed on the export (${e.status})`);
  }
  if (summary && !/shift\(s\)/.test(summary)) fail("recorder: tools/session.mjs printed no session summary");
  else if (serves > 0) console.log(`  recorder: ${rows.length} rows exported, ${serves} serve, read by tools/session.mjs`);
  rmSync(dl, { recursive: true, force: true });
}
await page.evaluate(() => document.querySelector('[data-tab="play"]').click());

if (offOrigin.length) fail(`network: ${offOrigin.length} off-origin request(s), first ${offOrigin[0]}`);
else console.log("  network: 0 off-origin requests");
if (errors.length) fail(`console: ${errors.length} error(s), first: ${errors[0]}`);
else console.log("  console: 0 errors");

await browser.close();
console.log(fails.length ? `\n${fails.length} check(s) failed` : "\nall checks passed");
process.exit(fails.length ? 1 : 0);
