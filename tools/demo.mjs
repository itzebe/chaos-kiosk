#!/usr/bin/env node
// Capture a demo video of the game, deterministically.
//
//   node tools/demo.mjs --out /tmp/demo
//
// The render loop is paused and stepped at exactly 1/60 s, so the video is
// smooth regardless of how long a screenshot takes, and the same seed plays the
// shift to the same result. A capture is a take, not a re-render: the game's own
// spoken lines and shell transition run on real timers, so two captures of the
// same seed are the same shift, not the same frames. Every sound the game plays is traced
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
const SECONDS = Number(arg("seconds", 51));
const SEED = Number(arg("seed", 7));
const DRY = process.argv.includes("--dry");
const TRACE = process.argv.includes("--trace");

const srv = await startStaticServer(resolve("."));
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/chromium",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--mute-audio"]
});
const page = await browser.newPage();
await page.setViewport({ width: 960, height: 600, deviceScaleFactor: 2 });
// the game draws its stock and its customers from Math.random, so the run is
// only reproducible if the stream is: mulberry32, seeded per run
await page.evaluateOnNewDocument((seed) => {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}, SEED);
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

// start and pause in one synchronous call: startGame() unpauses the page's own
// loop, so a real click followed by a round trip would let it run for however
// long the machine takes, and the same seed would then produce a different run
await page.evaluate(() => {
  document.getElementById("startRun").click();
  window.__kiosk.pause();
});
// the page stays muted for the whole capture: unmuting starts the live hum, and
// the live path passes an audio context into beep(), which skips the trace the
// soundtrack is rebuilt from
await page.evaluate(() => { window.__kiosk.clearSfx(); window.__traceSfx = true; });

const phases = [];
let frame = 0;
const shot = async () => {
  if (!DRY) await canvas.screenshot({ path: join(dir, String(frame).padStart(5, "0") + ".jpg"), type: "jpeg", quality: 92 });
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
  // read the item's position in the same call that dispatches the drag: the
  // layout can shift between a state() round trip and the pointer events, and a
  // stale pixel lands the drop on nothing
  serve: (sl, c, ci) => page.evaluate((s, c, ci) => {
    const cv = document.getElementById("c"), r = cv.getBoundingClientRect();
    const st = window.__kiosk.state();
    const it = st.items.find(i => i.s === s && i.c === c && i.state === "slot");
    if (!it) return false;
    const at = (a, b) => [r.left + (a * r.width) / 960, r.top + (b * r.height) / 600];
    const send = (t, a, b) => { const [u, v] = at(a, b); cv.dispatchEvent(new PointerEvent(t, { clientX: u, clientY: v, bubbles: true, pointerId: 1, isPrimary: true })); };
    const b = { served: st.served, pat: st.customers.map(c => c.patience) };
    send("pointerdown", it.x, it.y);
    const grabbed = window.__kiosk.drag();
    send("pointerup", 815, 140 + ci * 122 + 52);
    const a = window.__kiosk.state();
    const near = st.items.filter(i => Math.abs(i.x - it.x) < 40 && Math.abs(i.y - it.y) < 40).map(i => `${i.type}:${i.state}:${i.s},${i.c}@${i.x},${i.y}`);
    return { ok: a.served > b.served, grabbed, want: it.id, before: b, after: { served: a.served, pat: a.customers.map(c => c.patience) }, near, at: `${it.x},${it.y}` };
  }, sl, c, ci),
  tap: (x, y) => page.evaluate((x, y) => {
    const c = document.getElementById("c"), r = c.getBoundingClientRect();
    const at = (a, b) => [r.left + (a * r.width) / 960, r.top + (b * r.height) / 600];
    const send = (t, a, b) => { const [u, v] = at(a, b); c.dispatchEvent(new PointerEvent(t, { clientX: u, clientY: v, bubbles: true, pointerId: 1, isPrimary: true })); };
    send("pointerdown", x, y); send("pointerup", x, y);
  }, x, y)
};

const TYPES = ["tonic", "tonic", "water", "water", "cola", "chips"];
// the bot draws from its own stream, seeded from the same seed, so the run does
// not depend on how long a round trip took
let botState = (SEED ^ 0x9e3779b9) >>> 0;
const botRandom = () => {
  botState = (botState + 0x6D2B79F5) >>> 0;
  let t = botState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = () => TYPES[Math.floor(botRandom() * TYPES.length)];
const CUST_Y = i => 140 + i * 122 + 52;

const SHIFTS = await page.evaluate(() => window.__kiosk.shifts());
const patienceMax = (st) => SHIFTS[Math.max(0, Math.min(SHIFTS.length - 1, st.shift - 1))].pat;

// a cell is only free when no item holds it in any state: a falling item still
// blocks its slot, and placing into one is silently refused
const freeSlots = (st) => {
  const out = [];
  for (let s = 0; s < 3; s++) for (let c = 0; c < 4; c++) {
    if (!st.items.some(i => i.s === s && i.c === c)) out.push({ s, c });
  }
  return out;
};

// A player who wants three stars. The payout halves as patience drains, a
// walkout resets the combo, and the combo doubles every sale at x6 — so serve
// early, never let anyone leave, and keep the shelf holding what the queue asks
// for. The queue is the game's own: this bot no longer spawns customers.
let nextServe = 0.2, nextFlip = 5.5, nextStrap = 3.0, nextStock = 0.4, nextCatch = 0, lastServe = -9;

// a served customer leaves on the frame the drag lands, so a bot that serves the
// instant someone arrives films an empty room: the queue is always drained
// before it is drawn. Hold every serve until the customer has stood there long
// enough to be seen, which is also what a person playing would do.
const DWELL = Number(arg("dwell", 1.4));

async function beat(t) {
  const st = await state();
  if (st.scene !== "run" || st.title || st.over) return;

  // 1. stock what a waiting customer wants but the shelf does not hold
  if (st.customers.length && t >= nextStock) {
    const missing = st.customers.find(c => !st.items.some(i => i.type === c.type && i.state === "slot"));
    if (missing) {
      const free = freeSlots(st);
      if (free.length) {
        await act.place(missing.type, free[0].s, free[0].c);
        if (TRACE) {
          const after = await state();
          if (!after.items.some(i => i.state === "slot" && i.s === free[0].s && i.c === free[0].c)) console.log(`place-failed t=${t.toFixed(2)} ${missing.type}@${free[0].s},${free[0].c}`);
        }
        nextStock = t + 0.2;
        return;
      }
    }
  }

  // 2. serve. Above the rescue line take the freshest, it pays full; below it
  //    take whoever is closest to leaving, because a walkout kills the combo.
  if (t >= nextServe && st.customers.length) {
    const ready = [];
    st.customers.forEach((c, i) => {
      // only an item at rest: a sliding item shares its pixels with the one it
      // is passing, and the drag would pick up the wrong one
      const item = st.items.find(it => it.type === c.type && it.state === "slot" && it.slideT === 0);
      const waited = patienceMax(st) - c.patience;
      if (item && waited >= DWELL) ready.push({ i, item, frac: c.patience / patienceMax(st) });
    });
    if (TRACE && !ready.length && t >= (globalThis.__lastStuck || 0) + 1) {
      globalThis.__lastStuck = t;
      console.log(`stuck t=${t.toFixed(1)} queue=${st.customers.map(c => c.type + ":" + Math.round(c.patience)).join(",")} slots=${st.items.filter(i => i.state === "slot").map(i => i.type).join(",")} free=${freeSlots(st).length}`);
    }
    if (ready.length) {
      ready.sort((a, b) => a.frac - b.frac);
      let choice = ready[0].frac < 0.55 ? ready[0] : ready[ready.length - 1];
      // if the press would grab a neighbour drawn over it, use a free copy of
      // the same type instead; a wrong grab costs the customer 3 s of patience
      const grabbed = await page.evaluate((x, y) => window.__kiosk.hit(x, y), choice.item.x, choice.item.y);
      if (grabbed && grabbed.id !== choice.item.id) {
        const other = st.items.find(it => it.id !== choice.item.id && it.type === choice.item.type && it.state === "slot" && it.slideT === 0);
        if (other) {
          const g2 = await page.evaluate((x, y) => window.__kiosk.hit(x, y), other.x, other.y);
          if (g2 && g2.id === other.id) choice = { ...choice, item: other };
        }
      }
      const res = await act.serve(choice.item.s, choice.item.c, choice.i);
      if (TRACE && res && !res.ok) console.log(`serve-failed t=${t.toFixed(2)} want=${choice.item.id}:${choice.item.type}@${choice.item.s},${choice.item.c} grabbed=${JSON.stringify(res.grabbed)} near ${JSON.stringify(res.near)} pat ${JSON.stringify(res.before.pat)} => ${JSON.stringify(res.after.pat)}`);
      lastServe = t;
      nextServe = t + 0.15;
      return;
    }
    nextServe = t + 0.2;
  }

  if (t >= nextFlip) { await act.flip(); nextFlip = t + 6.2; return; }

  // 3. the machine should not photograph empty
  if (t >= nextStock) {
    const slots = st.items.filter(i => i.state === "slot");
    if (slots.length < 10) {
      const free = freeSlots(st);
      if (free.length) {
        // a type with nothing on the shelf is a customer that cannot be served
        const thin = TYPES.find(tp => !slots.some(i => i.type === tp));
        await act.place(thin || pick(), free[0].s, free[0].c);
      }
    }
    nextStock = t + 0.4;
  }

  if (t >= nextStrap && t - lastServe > 0.2) {
    await act.key(1 + (Math.floor(t / 4.5) % 3));
    nextStrap = t + 4.5;
  }

  const falling = st.items.find(i => i.state === "falling");
  if (falling && t >= nextCatch) { await act.tap(falling.x, falling.y); nextCatch = t + 0.12; }
}

const PHASES = [
  { at: 0, name: "shift-1" },
  { at: 45.4, name: "report-1" },
  { at: 47.3, name: "shift-2" }
];

// The one beat the camera is waiting for: everything unstrapped, then a turn.
const CUES = [
  { at: 0.15, fn: async () => {
      const bag = ["tonic", "water", "cola", "chips", "tonic", "water", "cola", "tonic", "water", "chips", "tonic", "cola"];
      let i = 0;
      for (let s = 0; s < 3; s++) for (let c = 0; c < 4; c++) await act.place(bag[i++], s, c);
    } },
  { at: 15.0, fn: async () => { await act.key(1); await act.key(2); await act.key(3); } },
  { at: 15.5, fn: () => act.flip() },
  // the ticket is up: take the first fitting and carry on into shift two
  { at: 46.6, fn: () => act.key(1) }
];
let cueIdx = 0;
const END = SECONDS;

const results = [];
const snapshot = async () => {
  const st = await state();
  results.push({ shift: st.shift, coins: st.coins, served: st.served, strikes: st.strikes, combo: st.maxCombo });
};

let phaseIdx = 0;
const t0 = await page.evaluate(() => window.__kiosk.state().t);

for (let f = 0; f < END * 60; f++) {
  const t = f * STEP;
  if (phaseIdx < PHASES.length && t >= PHASES[phaseIdx].at) {
    phases.push({ ...PHASES[phaseIdx], frame });
    phaseIdx++;
    if (PHASES[phaseIdx - 1].name === "report-1") await snapshot();
  }
  while (cueIdx < CUES.length && t >= CUES[cueIdx].at) { await CUES[cueIdx].fn(); cueIdx++; }
  if (t >= 0.4 && t < 55) await beat(t);
  if (TRACE && f % 120 === 0) {
    const st = await state();
    console.log(`t=${t.toFixed(0).padStart(2)} shift=${st.shift} coins=${String(st.coins).padStart(4)} served=${String(st.served).padStart(2)} queue=${st.customers.map(c => c.type[0] + ":" + Math.round(c.patience)).join(" ")} slots=${st.items.filter(i => i.state === "slot").length} falling=${st.falling} combo=${st.combo}`);
  }
  await page.evaluate(STEP => window.__kiosk.frame(STEP), STEP);
  if (f % EVERY === 0) await shot();
}

for (const r of results) {
  const cfg = SHIFTS[r.shift - 1];
  const stars = r.coins >= cfg.three && r.strikes === 0 ? 3 : r.coins >= cfg.two ? 2 : r.coins >= cfg.win ? 1 : 0;
  console.log(`shift ${r.shift}: $${r.coins} of ${cfg.win}/${cfg.two}/${cfg.three}  ${r.served} served, ${r.strikes} walkouts, combo x${r.combo}  -> ${stars} star${stars === 1 ? "" : "s"}`);
}
if (DRY) {
  const ev = await page.evaluate(() => window.__kiosk.log());
  writeFileSync(join(OUT, "events.json"), JSON.stringify(ev.map(e => ({ ...e, t: +((e.at - t0 * 1000) / 1000).toFixed(2) }))));
  await browser.close(); await srv.close(); process.exit(0);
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
