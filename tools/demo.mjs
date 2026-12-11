#!/usr/bin/env node
// Capture a demo video of the game, deterministically.
//
//   node tools/demo.mjs --out /tmp/demo
//
// The render loop is paused and stepped at exactly 1/60 s, so the video is
// smooth regardless of how long a screenshot takes, and the same run can be
// captured twice and come out identical. Every sound the game plays is traced
// with its simulation time (greybox/index.html records it in `sfxTrace`), so the
// soundtrack is the game's own synthesis, re-rendered offline and placed on the
// frame it belongs to.
//
// Writes:
//   <out>/frames/00000.jpg ...   the game, 1920x1200 (960x600 at dpr 2)
//   <out>/timeline.json          phases, sim-time events, sfx
//   <out>/audio.wav              44.1 kHz mono, mixed from those sfx

import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { createRequire } from "node:module";
import { startStaticServer } from "./serve.mjs";

const require = createRequire(import.meta.url);
const puppeteer = existsSync("/usr/bin/chromium")
  ? require("puppeteer-core")
  : (() => { console.error("SKIP: no Chromium at /usr/bin/chromium"); process.exit(2); })();

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > -1 ? process.argv[i + 1] : d; };
const OUT = resolve(arg("out", "/tmp/demo"));
const FPS = Number(arg("fps", 30));
const STEP = 1 / 60;
const EVERY = Math.round(60 / FPS);
const SECONDS = Number(arg("seconds", 60));

const srv = await startStaticServer(resolve("."));
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/chromium",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--mute-audio"]
});
const page = await browser.newPage();
await page.setViewport({ width: 960, height: 600, deviceScaleFactor: 2 });
await page.goto(srv.url("/greybox/index.html?p=demo&mute=1"), { waitUntil: "load" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "load" });
await new Promise(r => setTimeout(r, 400));

const dir = join(OUT, "frames");
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const canvas = await page.$("#c");
const rect = await page.evaluate(() => {
  const r = document.getElementById("c").getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
const to = (x, y) => [rect.x + (x * rect.w) / 960, rect.y + (y * rect.h) / 600];

await page.click("#startRun");
await page.evaluate(() => { window.__kiosk.pause(); window.__kiosk.clearSfx(); window.__traceSfx = true; });

const phases = [];
let frame = 0;
const shot = async () => {
  await canvas.screenshot({ path: join(dir, String(frame).padStart(5, "0") + ".jpg"), type: "jpeg", quality: 92 });
  frame++;
};

const state = () => page.evaluate(() => window.__kiosk.state());
const act = {
  place: (t, s, c) => page.evaluate((t, s, c) => window.__kiosk.place(t, s, c), t, s, c),
  spawn: t => page.evaluate(t => window.__kiosk.spawn(t), t),
  flip: () => page.evaluate(() => window.__kiosk.forceFlip()),
  key: k => page.keyboard.press(String(k)),
  endShift: () => page.evaluate(() => window.__kiosk.endShiftNow()),
  // pointer events straight at the canvas, the same way tools/playbot.mjs plays:
  // one round trip instead of eight, and no synthetic-move surprises
  serve: (item, ci) => page.evaluate((x, y, cx, cy) => {
    const c = document.getElementById("c"), r = c.getBoundingClientRect();
    const at = (a, b) => [r.left + (a * r.width) / 960, r.top + (b * r.height) / 600];
    const send = (t, a, b) => { const [u, v] = at(a, b); c.dispatchEvent(new PointerEvent(t, { clientX: u, clientY: v, bubbles: true, pointerId: 1, isPrimary: true })); };
    send("pointerdown", x, y);
    send("pointerup", cx, cy);
  }, item.x, item.y, 815, CUST_Y(ci)),
  tap: (x, y) => page.evaluate((x, y) => {
    const c = document.getElementById("c"), r = c.getBoundingClientRect();
    const at = (a, b) => [r.left + (a * r.width) / 960, r.top + (b * r.height) / 600];
    const send = (t, a, b) => { const [u, v] = at(a, b); c.dispatchEvent(new PointerEvent(t, { clientX: u, clientY: v, bubbles: true, pointerId: 1, isPrimary: true })); };
    send("pointerdown", x, y); send("pointerup", x, y);
  }, x, y)
};

const TYPES = ["tonic", "tonic", "water", "water", "cola", "chips"];
const pick = () => TYPES[Math.floor(Math.random() * TYPES.length)];
const CUST_Y = i => 140 + i * 122 + 52;

// A competent player, so the machine looks busy and the report looks earned.
let nextServe = 0.8, nextFlip = 5.5, nextStrap = 3.0, nextSpawn = 0.4, nextCatch = 0, nextRestock = 0.6, lastServe = 0;

async function beat(t) {
  const st = await state();
  if (st.scene !== "run" || st.title) return;

  if (t >= nextFlip) { await act.flip(); nextFlip = t + 6.2; }

  if (t >= nextServe && st.customers.length) {
    // serve whoever is closest to walking out
    let ci = 0;
    st.customers.forEach((c, i) => { if (c.patience < st.customers[ci].patience) ci = i; });
    const cust = st.customers[ci];
    let item = st.items.find(i => i.type === cust.type && i.state === "slot");
    if (!item) {
      const free = [];
      for (let s = 0; s < 3; s++) for (let c = 0; c < 4; c++) {
        if (!st.items.some(i => i.state === "slot" && i.s === s && i.c === c)) free.push({ s, c });
      }
      if (free.length) {
        await act.place(cust.type, free[0].s, free[0].c);
        const after = await state();
        item = after.items.find(i => i.state === "slot" && i.s === free[0].s && i.c === free[0].c);
      }
    }
    if (item) {
      await act.serve(item, ci);
      lastServe = t;
      nextServe = t + 0.85;
    } else nextServe = t + 0.35;
  }

  if (t >= nextSpawn && st.customers.length < 3) {
    await act.spawn(pick());
    nextSpawn = t + 0.6;
  }

  // keep the machine stocked: an empty shelf photographs badly
  if (t >= nextRestock) {
    const stock = st.items.filter(i => i.state === "slot").length;
    if (stock < 9) {
      const free = [];
      for (let s = 0; s < 3; s++) for (let c = 0; c < 4; c++) {
        if (!st.items.some(i => i.state === "slot" && i.s === s && i.c === c)) free.push({ s, c });
      }
      const want = st.customers.length ? st.customers[0].type : pick();
      if (free.length) await act.place(Math.random() < 0.7 ? want : pick(), free[0].s, free[0].c);
    }
    nextRestock = t + 0.9;
  }

  if (t >= nextStrap && t - lastServe > 0.25) {
    await act.key(1 + (Math.floor(t / 4.5) % 3));
    nextStrap = t + 4.5;
  }

  if (t >= nextCatch) {
    const falling = st.items.find(i => i.state === "falling");
    if (falling) {
      await act.tap(falling.x, falling.y);
      nextCatch = t + 0.25;
    }
  }
}

const PHASES = [
  { at: 0, name: "shift-1" },
  { at: 26, name: "report-1" },
  { at: 31, name: "shift-2" },
  { at: 41, name: "report-2" },
  { at: 46, name: "shift-3" },
  { at: 56, name: "final" }
];

// The one beat the camera is waiting for: everything unstrapped, then a turn.
const CUES = [
  { at: 0.15, fn: async () => {
      const bag = ["tonic", "water", "cola", "chips", "tonic", "water", "cola", "tonic", "water", "chips", "tonic", "cola"];
      let i = 0;
      for (let s = 0; s < 3; s++) for (let c = 0; c < 4; c++) await act.place(bag[i++], s, c);
    } },
  { at: 15.0, fn: async () => { await act.key(1); await act.key(2); await act.key(3); } },
  { at: 15.5, fn: () => act.flip() }
];
let cueIdx = 0;
const END = SECONDS;

let phaseIdx = 0;
const t0 = await page.evaluate(() => window.__kiosk.state().t);

for (let f = 0; f < END * 60; f++) {
  const t = f * STEP;
  if (phaseIdx < PHASES.length && t >= PHASES[phaseIdx].at) {
    phases.push({ ...PHASES[phaseIdx], frame });
    phaseIdx++;
    if (PHASES[phaseIdx - 1].name === "report-1") await act.endShift();
    if (PHASES[phaseIdx - 1].name === "report-2") await act.endShift();
    if (PHASES[phaseIdx - 1].name === "shift-2") { await act.key(1); await new Promise(r => setTimeout(r, 60)); }
    if (PHASES[phaseIdx - 1].name === "shift-3") { await act.key(2); await new Promise(r => setTimeout(r, 60)); }
    if (PHASES[phaseIdx - 1].name === "final") await act.endShift();
  }
  while (cueIdx < CUES.length && t >= CUES[cueIdx].at) { await CUES[cueIdx].fn(); cueIdx++; }
  if (t >= 0.4 && t < 55) await beat(t);
  await page.evaluate(STEP => window.__kiosk.frame(STEP), STEP);
  if (f % EVERY === 0) await shot();
}

const sfx = await page.evaluate(() => window.__kiosk.sfxTrace());
const events = await page.evaluate(() => window.__kiosk.log());

// ---- soundtrack: the game's own voices, re-rendered offline, on their frame
const uniq = new Map();
for (const e of sfx) {
  const key = e.kind + JSON.stringify(e.a);
  if (!uniq.has(key)) uniq.set(key, e);
}
const rendered = new Map();
for (const [key, e] of uniq) rendered.set(key, await page.evaluate(e => window.__kiosk.renderSfx(e), e));

const SR = 44100;
const total = Math.ceil((END + 0.5) * SR);
const mix = new Float32Array(total);
for (const e of sfx) {
  const buf = rendered.get(e.kind + JSON.stringify(e.a));
  if (!buf) continue;
  const off = Math.round(((e.at - t0 * 1000) / 1000) * SR);
  if (off < 0 || off >= total) continue;
  for (let i = 0; i < buf.length && off + i < total; i++) mix[off + i] += buf[i];
}
let peak = 0;
for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(mix[i]));
const gain = peak > 0 ? 0.82 / peak : 1;
for (let i = 0; i < total; i++) mix[i] *= gain;

// a quiet room tone under it, so the gaps between events are not dead air
const fade = (i) => Math.min(1, i / (SR * 1.2), (total - i) / (SR * 1.2));
for (let i = 0; i < total; i++) {
  mix[i] += 0.018 * fade(i) * Math.sin((2 * Math.PI * 55 * i) / SR) * (0.75 + 0.25 * Math.sin(i / SR / 7));
}

const pcm = Buffer.alloc(total * 2);
for (let i = 0; i < total; i++) {
  const v = Math.max(-1, Math.min(1, mix[i]));
  pcm.writeInt16LE(Math.round(v * 32767), i * 2);
}
const header = Buffer.alloc(44);
header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVE", 8);
header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
header.writeUInt32LE(SR, 24); header.writeUInt32LE(SR * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
writeFileSync(join(OUT, "audio.wav"), Buffer.concat([header, pcm]));

writeFileSync(join(OUT, "timeline.json"), JSON.stringify({
  fps: FPS, frames: frame, seconds: END, phases,
  events: events.map(e => ({ ...e, t: (e.at - t0 * 1000) / 1000 })),
  sfxCount: sfx.length, sfxUnique: uniq.size, peak: +peak.toFixed(4)
}, null, 1));

console.log(`frames ${frame}  (${FPS} fps, ${END}s)  phases ${phases.map(p => p.name).join(" > ")}`);
console.log(`sfx ${sfx.length} calls, ${uniq.size} distinct, peak ${peak.toFixed(3)} -> gain ${gain.toFixed(2)}`);
console.log(`events ${events.length}`);

await browser.close();
await srv.close();
