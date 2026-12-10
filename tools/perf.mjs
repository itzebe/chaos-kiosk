#!/usr/bin/env node
// Frame-time budget: how long the real render loop takes under load, at the
// sizes the game is played at.
//
//   node tools/perf.mjs [--url ...] [--seconds 8]
//
// Opens the game, starts a shift, fills the machine (every slot, six customers,
// flips, catches, particles, overdrive) and records requestAnimationFrame deltas
// for a few seconds at each viewport. Reports p50 / p95 / worst frame and the
// number of frames over 32 ms (two missed vsyncs at 60 Hz).
//
// Measured in headless Chromium, which renders on the CPU (SwiftShader), so these
// numbers are a floor, not a ceiling. A real GPU is faster.
//
// Dev-only; nothing here ships.

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const arg = (name, fallback) => {
  const i = process.argv.indexOf("--" + name);
  return i > -1 ? process.argv[i + 1] : fallback;
};

const url = arg("url", pathToFileURL(resolve("greybox/index.html")).href);
const SECONDS = Number(arg("seconds", 8));
const VIEWPORTS = [[1024, 600], [1280, 800], [1920, 1080]];

const CHROME = process.env.CHROME || ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"]
  .find(p => existsSync(p));
if (!CHROME) {
  console.error("SKIP: no Chromium binary found. Set CHROME=/path/to/chrome.");
  process.exit(2);
}

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error("SKIP: puppeteer-core is not installed.");
  process.exit(2);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"]
});

const rows = [];
let failed = 0;

for (const [w, h] of VIEWPORTS) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h });
  await page.goto(url, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await new Promise(r => setTimeout(r, 200));
  await page.click("#startRun");
  await new Promise(r => setTimeout(r, 300));

  // Two numbers, because they answer different questions. Pacing is what the
  // player sees; cost is what the frame would take with no vsync to hide behind.
  const stats = await page.evaluate(async ({ seconds }) => {
    const k = window.__kiosk;
    const types = ["cola", "chips", "water", "tonic"];
    for (let s = 0; s < 3; s++) for (let c = 0; c < 4; c++) k.place(types[(s + c) % 4], s, c);
    for (let i = 0; i < 4; i++) k.spawn(types[i % 4]);
    k.forceFlip();

    const pacing = [];
    await new Promise(done => {
      let last = performance.now(), n = 0;
      const step = now => {
        pacing.push(now - last);
        last = now;
        if (++n % 90 === 0) k.forceFlip();
        if (pacing.length < seconds * 60) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });

    const cost = [];
    let maxParticles = 0, maxFalling = 0;
    k.pause();
    for (let i = 0; i < 240; i++) {
      if (i % 90 === 0) k.forceFlip();      // loose stock falls and cracks: particles
      const t0 = performance.now();
      k.frame(1 / 60);
      cost.push(performance.now() - t0);
      const now = k.state();
      maxParticles = Math.max(maxParticles, now.particles);
      maxFalling = Math.max(maxFalling, now.falling);
    }
    k.resume();
    const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
    const st = k.state();
    return {
      frames: pacing.length,
      paceP95: q(pacing, 0.95), paceWorst: Math.max(...pacing), stalls: pacing.filter(d => d > 32).length,
      costP50: q(cost, 0.5), costP95: q(cost, 0.95), costWorst: Math.max(...cost),
      scene: st.scene, items: st.items.length, customers: st.customers.length,
      falling: maxFalling, particles: maxParticles
    };
  }, { seconds: SECONDS });

  const problems = [];
  if (stats.scene !== "run") problems.push(`scene is "${stats.scene}"`);
  if (stats.stalls > stats.frames * 0.02) problems.push(`${stats.stalls} stalls over 32 ms`);
  if (stats.costP95 > 8) problems.push("update+draw p95 over half a 60 Hz frame");
  if (problems.length) failed++;

  rows.push({
    view: `${w}x${h}`,
    cost50: stats.costP50.toFixed(2),
    cost95: stats.costP95.toFixed(2),
    costWorst: stats.costWorst.toFixed(1),
    pace95: stats.paceP95.toFixed(1),
    stalls: stats.stalls,
    load: `${stats.items} items / ${stats.customers} customers / ${stats.particles} particles`,
    verdict: problems.length ? "FAIL — " + problems.join(", ") : "ok"
  });
  await page.close();
}

await browser.close();

const pad = (s, n) => String(s).padEnd(n);
console.log(pad("viewport", 10) + pad("cost p50", 10) + pad("cost p95", 10) + pad("cost max", 10) +
            pad("pace p95", 10) + pad("stalls", 8) + pad("load", 54) + "verdict");
for (const r of rows) {
  console.log(pad(r.view, 10) + pad(r.cost50, 10) + pad(r.cost95, 10) + pad(r.costWorst, 10) +
              pad(r.pace95, 10) + pad(r.stalls, 8) + pad(r.load, 54) + r.verdict);
}
console.log(`\ncost = one update+draw in ms, measured synchronously with the loop paused.`);
console.log(`${rows.length} viewports, headless Chromium on the CPU (SwiftShader): a floor, not a ceiling.`);
process.exit(failed ? 1 : 0);
