#!/usr/bin/env node
// A scripted player, measured against the real game.
//
//   node tools/playbot.mjs [--reps 6] [--skills slow,average,good,fast]
//                          [--save none|all|<comma list of fittings>]
//                          [--json out.json]
//
// It dispatches real pointer and key events at canvas coordinates — it never
// calls serve() or dropAt() — and it pays for playing: a reaction time before
// every action, a drag time during which nothing else can start, imprecise aim,
// and two kinds of human error (grabbing the wrong product, serving the wrong
// customer or strapping the wrong row).
//
// Fittings are seeded into localStorage before the page boots, so `--save all`
// measures a veteran with the whole bench, not a fresh player.
//
// Output is a table of coins and stars per population, skill and shift, using
// the game's own starsFor rule. Dev-only; nothing here ships.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const R = require("../greybox/rules.js");

const arg = (name, fallback) => {
  const i = process.argv.indexOf("--" + name);
  return i > -1 ? process.argv[i + 1] : fallback;
};

const SKILLS = {
  slow:    { react: 0.70, drag: 1.15, err: 0.20, slip: 0.10, aim: 10 },
  average: { react: 0.50, drag: 0.85, err: 0.13, slip: 0.06, aim: 6 },
  good:    { react: 0.32, drag: 0.66, err: 0.06, slip: 0.03, aim: 4 },
  fast:    { react: 0.18, drag: 0.42, err: 0.02, slip: 0.01, aim: 2 }
};

const REPS = Number(arg("reps", 6));
const NAMES = arg("skills", "slow,average,good,fast").split(",").map(s => s.trim()).filter(Boolean);
const SAVE = arg("save", "none");
const OUT = arg("json", "");

const FITTINGS = {
  none: [],
  all: Object.keys(R.BENCH),
  veteran: Object.keys(R.BENCH)
};

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error("SKIP: puppeteer-core is not installed.");
  process.exit(2);
}
const CHROME = process.env.CHROME || ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"]
  .find(p => existsSync(p));
if (!CHROME) {
  console.error("SKIP: no Chromium binary found. Set CHROME=/path/to/chrome.");
  process.exit(2);
}

// The game is served over http so localStorage works; the bot needs a real save.
const root = resolve("greybox");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".woff2": "font/woff2", ".txt": "text/plain" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent((req.url || "/").split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  const file = join(root, path === "/" ? "index.html" : path);
  try {
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/index.html?mute=1`;

const IN_PAGE = "(" + String(function () {
  const canvas = document.getElementById("c");
  const W = 960, H = 600;
  const PREF = ["rail", "cap", "glass", "charge", "combo"];

  window.__botCampaign = function (opts) {
    const k = window.__kiosk;
    const r0 = canvas.getBoundingClientRect();
    const toClient = (x, y) => [r0.left + x * r0.width / W, r0.top + y * r0.height / H];
    const ev = (type, x, y) => {
      const [cx, cy] = toClient(x, y);
      canvas.dispatchEvent(new PointerEvent(type, { clientX: cx, clientY: cy, bubbles: true, pointerId: 1, isPrimary: true }));
    };
    const key = ch => window.dispatchEvent(new KeyboardEvent("keydown", { key: ch, bubbles: true }));
    const custY = i => 140 + i * 122 + 52;
    const jit = m => (Math.random() - 0.5) * 2 * m;
    const dt = 1 / 60;
    let busy = 0, actions = 0, mistakes = 0, slips = 0;

    const onShelf = st => st.items.filter(i => i.state === "slot" || i.state === "sliding");

    function decide(st) {
      const mine = onShelf(st);
      const riskCol = st.next === "left" ? 0 : st.next === "right" ? 3 : -1;
      const atRisk = cu => riskCol >= 0 && st.timeToFlip <= 3 &&
        mine.some(i => i.type === cu.type && i.c === riskCol);

      let pick = null, best = Infinity;
      for (let c = 0; c < st.customers.length; c++) {
        const cu = st.customers[c];
        const it = mine.find(i => i.type === cu.type);
        if (!it) continue;
        const score = cu.patience * (atRisk(cu) ? 0.35 : 1);
        if (score < best) { best = score; pick = { kind: "serve", it, c, urgent: atRisk(cu) }; }
      }
      if (pick && (pick.urgent || st.customers[pick.c].patience > 1.5)) return pick;

      if (st.timeToFlip <= 2.8 && st.chargeLock <= 0 && st.charge >= st.cap * 0.25) {
        let row = -1, why = 0;
        for (let s2 = 0; s2 < 3; s2++) {
          if (st.strapped[s2]) continue;
          const n = mine.filter(i => i.s === s2).length;
          const wanted = st.customers.some(cu => mine.some(i => i.s === s2 && i.type === cu.type));
          const score = n + (wanted ? 4 : 0);
          if (score > why) { why = score; row = s2; }
        }
        if (row >= 0 && why >= 2) return { kind: "strap", s: row };
      }
      const fall = st.items.find(i => i.state === "falling" && i.y > 300);
      if (fall) return { kind: "catch", it: fall };
      return null;
    }

    // A misgrab: the hand lands on a neighbouring product instead of the one
    // that was aimed at. Same shelf row, different slot.
    function neighbouring(st, it) {
      const row = onShelf(st).filter(i => i.s === it.s && i !== it);
      return row.length ? row[(Math.random() * row.length) | 0] : it;
    }

    function perform(a) {
      actions++;
      if (a.kind === "serve") {
        ev("pointerdown", a.it.x + jit(opts.aim), a.it.y + jit(opts.aim * 0.8));
        ev("pointerup", 815 + jit(24), custY(a.c) + jit(18));
        busy = opts.drag;
      } else if (a.kind === "strap") { key(String(a.s + 1)); busy = 0.22; }
      else {
        ev("pointerdown", a.it.x + jit(opts.aim + 5), a.it.y + jit(opts.aim + 4));
        ev("pointerup", a.it.x + jit(opts.aim + 5), a.it.y + jit(opts.aim + 4));
        busy = 0.45;
      }
    }

    function play() {
      busy = 0.6;
      let guard = 0, prev = null;
      const leaves = [];
      while (guard++ < 60 * 90) {
        const st = k.state();
        if (st.scene !== "run" || st.over) break;
        if (prev && st.strikes > prev.strikes) {
          const stock = onShelf(prev);
          const gone = prev.customers.map(c => c.type).filter(t => !st.customers.some(c => c.type === t))[0];
          leaves.push({ hadType: stock.some(i => i.type === gone), stock: stock.length, t: Math.round(prev.t) });
        }
        prev = st;
        if (busy > 0) busy -= dt;
        else {
          let a = decide(st);
          if (a && a.kind === "serve" && Math.random() < opts.slip) {
            slips++;
            a = { ...a, it: neighbouring(st, a.it) };
          }
          if (a && Math.random() < opts.err) {
            const mine = onShelf(st);
            if (a.kind === "serve" && mine.length) {
              mistakes++;
              a = { kind: "serve", it: mine[(Math.random() * mine.length) | 0], c: (Math.random() * st.customers.length) | 0 };
            } else if (a.kind === "strap") { mistakes++; a = { kind: "strap", s: (Math.random() * 3) | 0 }; }
          }
          if (a) { perform(a); busy += opts.react; } else busy = 0.12;
        }
        k.tick(dt);
      }
      const s = k.state();
      return { coins: s.coins, served: s.served, strikes: s.strikes, maxCombo: s.maxCombo,
               caught: s.caught, secs: Math.round(s.t), over: s.over, leaves };
    }

    k.pause();
    k.goShift(0);
    const shifts = [];
    for (let i = 0; i < 3; i++) {
      const r = play();
      shifts.push({ shift: i + 1, ...r });
      const st = k.state();
      if (r.over && st.pick && st.pick.length) {
        const order = st.pick.slice().sort((a, b) => PREF.indexOf(a) - PREF.indexOf(b));
        k.pickUpgrade(st.pick.indexOf(order[0]));
      } else break;
    }
    return { shifts, actions, mistakes, slips };
  };
}) + ")();";

const owned = FITTINGS[SAVE] || SAVE.split(",").map(s => s.trim()).filter(k => R.BENCH[k]);

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--autoplay-policy=no-user-gesture-required"]
});
const page = await browser.newPage();
page.on("pageerror", e => console.error("PAGEERROR", e.message));
await page.setViewport({ width: 1280, height: 800 });

const runs = [];
for (const name of NAMES) {
  const opts = SKILLS[name];
  if (!opts) throw new Error("unknown skill " + name);
  for (let r = 0; r < REPS; r++) {
    await page.goto(base, { waitUntil: "load" });
    await page.evaluate(save => {
      localStorage.clear();
      localStorage.setItem("chaos-kiosk-save-v1", JSON.stringify(save));
    }, { v: 1, wallet: 0, owned, best: [0, 0, 0], history: [], runs: 0, serves: 0, catches: 0, walkouts: 0 });
    await page.reload({ waitUntil: "load" });
    await new Promise(s => setTimeout(s, 120));
    await page.click("#startRun");
    await new Promise(s => setTimeout(s, 60));
    await page.evaluate(IN_PAGE);
    const res = await page.evaluate(o => window.__botCampaign(o), opts);
    runs.push({ skill: name, owned: owned.length, ...res });
  }
}
const targets = await page.evaluate(() => window.__kiosk.shifts());
await browser.close();
server.close();

const rows = new Map();
for (const r of runs) {
  for (const s of r.shifts) {
    const key = r.skill + "|" + s.shift;
    if (!rows.has(key)) rows.set(key, []);
    const cfg = targets[s.shift - 1];
    rows.get(key).push({
      coins: s.coins,
      stars: R.starsFor(s.coins, s.strikes, cfg),
      clean: s.strikes === 0,
      served: s.served,
      strikes: s.strikes,
      fair: s.leaves.filter(l => l.hadType).length,
      unfair: s.leaves.filter(l => !l.hadType).length
    });
  }
}

const q = (arr, p) => {
  const a = arr.slice().sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(p * (a.length - 1) + 0.5))];
};
const pad = (s, n) => String(s).padEnd(n);
const pop = `${SAVE} (${owned.length} fitting${owned.length === 1 ? "" : "s"})`;

console.log(`population: ${pop}   reps: ${REPS}   shifts per cell: ${REPS}`);
console.log(pad("skill", 9) + pad("shift", 7) + pad("n", 4) + pad("median", 8) + pad("p25", 7) + pad("p85", 7) +
            pad("0*", 4) + pad("1*", 4) + pad("2*", 4) + pad("3*", 4) + pad("clean", 7) + "walkouts fair/unfair");

const perShift = [0, 0, 0].map(() => ({ n: 0, three: 0 }));
for (const name of NAMES) {
  for (let sh = 1; sh <= 3; sh++) {
    const cells = rows.get(name + "|" + sh);
    if (!cells) continue;
    const coins = cells.map(c => c.coins);
    const count = n => cells.filter(c => c.stars === n).length;
    const clean = cells.filter(c => c.clean).length;
    const fair = cells.reduce((a, c) => a + c.fair, 0);
    const unfair = cells.reduce((a, c) => a + c.unfair, 0);
    perShift[sh - 1].n += cells.length;
    perShift[sh - 1].three += count(3);
    console.log(pad(name, 9) + pad(sh, 7) + pad(cells.length, 4) + pad(q(coins, 0.5), 8) + pad(q(coins, 0.25), 7) +
                pad(q(coins, 0.85), 7) + pad(count(0), 4) + pad(count(1), 4) + pad(count(2), 4) + pad(count(3), 4) +
                pad(clean + "/" + cells.length, 7) + fair + "/" + unfair);
  }
}

console.log("\n3* share of measured shifts: " +
  perShift.map((p, i) => `shift ${i + 1} ${Math.round((p.three / p.n) * 100)}%`).join("   "));
console.log("targets (from the page): " +
  targets.map(t => `${t.win}/${t.two}/${t.three}`).join("  "));

if (OUT) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ save: SAVE, owned, reps: REPS, skills: NAMES, targets, runs }, null, 1));
  console.log("wrote " + OUT);
}
