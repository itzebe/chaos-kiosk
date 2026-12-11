#!/usr/bin/env node
// Render the video's title card, end card and captions to PNG with the game's
// own type and palette. The captions keep their alpha so ffmpeg can lay them
// over gameplay.
//
//   node tools/cards.mjs --out /tmp/demo/cards

import { mkdirSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { createRequire } from "node:module";
import { startStaticServer } from "./serve.mjs";

const require = createRequire(import.meta.url);
const puppeteer = existsSync("/usr/bin/chromium")
  ? require("puppeteer-core")
  : (() => { console.error("SKIP: no Chromium at /usr/bin/chromium"); process.exit(2); })();

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > -1 ? process.argv[i + 1] : d; };
const OUT = resolve(arg("out", "/tmp/demo/cards"));
mkdirSync(OUT, { recursive: true });

export const CAPTIONS = [
  { id: "turn", k: "The rule", t: "Every eleven seconds, gravity turns. Anything unstrapped slides one slot and falls." },
  { id: "strap", k: "The clamp", t: "Strap a row and it cannot fall — but every strap drains the clamp." },
  { id: "catch", k: "The catch", t: "Click a falling product to save it. It costs charge, and the slot survives." },
  { id: "chain", k: "The chain", t: "Serve without a miss and the chain multiplies what the sale pays." },
  { id: "report", k: "The ticket", t: "Three stars, or the shift was not clean." },
  { id: "next", k: "The next shift", t: "The scrip buys permanent fittings. Then it turns faster: 11 seconds, then 10, then 9." }
];

const srv = await startStaticServer(resolve("."));
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/chromium",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
});
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });

async function render(file, query, opaque) {
  await page.goto(srv.url("/tools/cards/index.html?" + query), { waitUntil: "networkidle0" });
  await page.evaluate(() => document.fonts.ready);
  await new Promise(r => setTimeout(r, 120));
  await page.screenshot({ path: join(OUT, file), type: "png", omitBackground: !opaque });
  console.log("  " + file);
}

await render("title.png", "card=title", true);
await render("end.png", "card=end", true);
for (const c of CAPTIONS) {
  await render(`caption-${c.id}.png`, `card=caption&k=${encodeURIComponent(c.k)}&t=${encodeURIComponent(c.t)}`, false);
}

await browser.close();
await srv.close();
console.log(`cards -> ${OUT}`);
