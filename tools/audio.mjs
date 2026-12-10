#!/usr/bin/env node
// Measure every sound the game plays, offline and deterministically.
//
//   node tools/audio.mjs
//
// The page records the parameters of each voice it plays (window.__kiosk.sfxLog)
// and can render one again into an OfflineAudioContext (window.__kiosk.renderSfx),
// so this measures the real synthesis code, not a copy of it.
//
// Per voice it reports peak, RMS, DC offset, the largest sample-to-sample step as
// a fraction of peak (a hard start shows up near 1.0), and how long the envelope
// takes to reach half of peak. A human still has to say whether a sound is
// pleasant; this only rules out clicks, silence and clipping.

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const CHROME = process.env.CHROME || ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"]
  .find(p => existsSync(p));

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error("SKIP: puppeteer-core is not installed.");
  process.exit(2);
}
if (!CHROME) {
  console.error("SKIP: no Chromium binary found. Set CHROME=/path/to/chrome.");
  process.exit(2);
}

const url = pathToFileURL(resolve("greybox/index.html")).href;
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--autoplay-policy=no-user-gesture-required"]
});

const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
await page.goto(url, { waitUntil: "load" });

// Play enough of the game that every voice has fired at least once.
await page.click("#startRun");
await page.evaluate(async () => {
  const k = window.__kiosk, wait = ms => new Promise(r => setTimeout(r, ms));
  await wait(400);
  k.forceFlip(); await wait(300);
  k.spawn("cola"); k.spawn("chips"); k.spawn("water");
  await wait(200);
  k.strapShelf(0); await wait(120);
  k.setCharge(4); k.strapShelf(1); await wait(120);   // refuse: not enough charge
  k.setCharge(100);
  k.serveMatch(0); await wait(250);
  k.forceFlip(); await wait(200);
  k.tryCatch(0); await wait(120);
  k.forceFlip(); await wait(500);          // unstrapped stock falls and cracks the glass
  k.spawn("tonic"); k.hurry(); await wait(500);   // nobody can serve it: a walkout
  k.endShiftNow(); await wait(600);
  const pick = document.querySelector("#pane-bench .buy, #draftPick, .upgrade");
  if (pick) pick.click();
  await wait(400);
});

const log = await page.evaluate(() => window.__kiosk.sfxLog());
const rendered = await page.evaluate(async entries => {
  const out = [];
  for (const e of entries) out.push({ kind: e.kind, a: e.a, samples: await window.__kiosk.renderSfx(e) });
  return out;
}, log);
await browser.close();

const SR = 44100;
const rows = [];
let failed = 0;

// A click is an envelope discontinuity, not a waveform edge: a square wave steps
// from -1 to +1 every half cycle by definition. So measure the envelope — the
// peak of each 1 ms window — and judge the onset and the tail from that.
function analyse(samples) {
  const win = Math.round(SR / 1000);
  const env = [];
  let peak = 0, sum = 0, dc = 0;
  for (let i = 0; i < samples.length; i += win) {
    let m = 0;
    for (let j = i; j < Math.min(i + win, samples.length); j++) m = Math.max(m, Math.abs(samples[j]));
    env.push(m);
  }
  for (let i = 0; i < samples.length; i++) {
    peak = Math.max(peak, Math.abs(samples[i]));
    sum += samples[i] * samples[i];
    dc += samples[i];
  }
  const onset = peak > 0 ? env[0] / peak : 1;
  const last = env.map((v, i) => (v > peak * 0.02 ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  const tail = peak > 0 ? env[last] / peak : 1;
  const half = env.findIndex(v => v >= peak * 0.5);
  return {
    peak,
    rms: Math.sqrt(sum / samples.length),
    dc: Math.abs(dc / samples.length),
    onset,
    tail,
    attackMs: half < 0 ? Infinity : half + 0.5
  };
}

for (const { kind, a, samples } of rendered) {
  const m = analyse(samples);
  const problems = [];
  if (m.peak < 0.004) problems.push("silent or near-silent");
  if (m.peak > 0.6) problems.push("too loud for a master bus at 1.0");
  if (m.onset > 0.5) problems.push(`onset jumps to ${(m.onset * 100).toFixed(0)}% of peak in the first ms`);
  if (m.tail > 0.5) problems.push(`tail cut at ${(m.tail * 100).toFixed(0)}% of peak`);
  if (m.dc > 0.02) problems.push("DC offset");
  if (!(m.attackMs <= 8)) problems.push("attack slower than 8 ms or never reaches half peak");
  if (problems.length) failed++;

  const freq = kind === "beep" ? Math.round(a[0]) + "Hz " + (a[2] || "square") : (a[2] || 1800) + "Hz";
  rows.push({
    voice: (kind === "beep" ? "beep " : "noise ") + freq,
    peak: m.peak.toFixed(3), rms: m.rms.toFixed(4), dc: m.dc.toFixed(4),
    onset: m.onset.toFixed(2), tail: m.tail.toFixed(2), attack: m.attackMs.toFixed(1) + "ms",
    verdict: problems.length ? "FAIL — " + problems.join(", ") : "ok"
  });
}

const pad = (s, n) => String(s).padEnd(n);
console.log(pad("voice", 22) + pad("peak", 7) + pad("rms", 8) + pad("dc", 8) + pad("onset", 7) + pad("tail", 7) + pad("attack", 9) + "verdict");
for (const r of rows) console.log(pad(r.voice, 22) + pad(r.peak, 7) + pad(r.rms, 8) + pad(r.dc, 8) + pad(r.onset, 7) + pad(r.tail, 7) + pad(r.attack, 9) + r.verdict);

console.log(`\n${rows.length} distinct voices measured, ${failed} failing.`);
process.exit(failed ? 1 : 0);
