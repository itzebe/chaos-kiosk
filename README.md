# Chaos Kiosk

[![rules](https://github.com/itzebe/chaos-kiosk/actions/workflows/test.yml/badge.svg)](https://github.com/itzebe/chaos-kiosk/actions/workflows/test.yml)

<img src="greybox/assets/cover.png" alt="Chaos Kiosk — the machine, its shelves and four products" width="760">

**Gravity turns every eleven seconds. Strap what you cannot afford to lose.**

A single-page browser game for **OpenGame Game Jam #1**. You are the attendant on a
vending machine that keeps turning over: every eleven seconds gravity picks a new
direction, anything unstrapped slides one slot and falls, and a product that hits
the glass cracks it. The clamp that holds the shelves runs on a charge. Strap
everything and the clamp dies; strap nothing and the glass does.

**[Play it — chaos-kiosk.vercel.app](https://chaos-kiosk.vercel.app)** · no install, no login, no build step.

**[Watch the 59-second demo](https://github.com/itzebe/chaos-kiosk/releases/download/v1.2.3/chaos-kiosk-demo.mp4)** —
one shift played to its three-star ticket, the fitting it buys, and the first
seconds of the next shift. Captioned, no voiceover. Every frame is a real
capture of this build. The sounds are the game's own synthesis,
replayed offline; the score under them is synthesised by `tools/music.mjs`, and
no sample, track or licence is involved.

[![Chaos Kiosk mid-shift: three shelves of stock, a queue of three customers, the clamp charge, the gravity dial](design/screens/play.jpg)](https://chaos-kiosk.vercel.app)

*Shift 1 of 3, clamp charged, three customers waiting. The dial on the right is
the next turn of gravity.*

**[Download the build](https://github.com/itzebe/chaos-kiosk/releases/latest)** —
a zip with `index.html` at the root. Unzip, open it, and it plays from `file://`
with no server and no network.

---

## The loop, in fifteen seconds

1. **Serve** the queue: drag stock from the tray onto the customer who wants it.
2. **Strap** the shelves before the turn: `1` `2` `3` latch a row. A latched row
   cannot fall.
3. **Catch** what comes loose: click a falling product before it lands. It costs
   clamp charge, but it saves the slot and the stock.
4. **Survive three shifts** (45 / 50 / 55 s). Three walkouts and the shift ends.

The machine keeps its own stock honest: every turn of the drum sends back
whatever is missing up to that shift's fill line, and a customer asks for a kind
the shelf can actually vend unless the shelf has almost run dry. Scarcity follows
from what you drop, not from a die roll.

Then spend the scrip on permanent fittings and go again.

![The shift report ticket: SHIFT 1 — NO STAR, $137 short of a star, with two upgrades to choose from](design/screens/shift-end.jpg)

*Between shifts the machine prints a ticket: what you made, what you missed by,
and two upgrades to pick from. Three-star shifts have to be clean.*

## Controls

| Input | Action |
|---|---|
| Drag | move stock between slots; drop onto a customer to serve |
| Click a falling product | catch it before it hits the glass — costs clamp charge by value |
| `1` `2` `3`, or click a latch plate | engage / release a strap |
| `1` / `2` | pick an upgrade between shifts |
| `M` | sound on / off |
| `R` | restart the run |
| `Enter` | start a shift from the service sheet |

Desktop, mouse and keyboard, 960 × 600 logical pixels that scale to the window.

## Play it locally

There is no build. The game is static files with no dependency and no network
call after load — it runs from a server **or straight off disk**.

```bash
# straight off disk
open greybox/index.html            # macOS   (xdg-open on Linux, start on Windows)

# or served
python3 -m http.server 8000        # then http://127.0.0.1:8000/greybox/
```

## How it works

- **Custom renderer, no library.** A hand-rolled perspective camera draws the
  cabinet, shelves, stock and queue as solids with lit tops, shaded sides and
  contact shadows on a single `<canvas>`.
- **One HTML file** holds the renderer, input, audio and state. `rules.js` is a
  separate pure module — creep, charge, combo, payout, stars — with no DOM, so the
  economy is testable without a browser.
- **Audio is synthesised at runtime**: oscillators, a filtered noise buffer, a
  compressor and a hum. No samples, no tracks, nothing to download.
- **Saves are local.** Scrip, fittings and the run ledger live in `localStorage`;
  if storage is blocked the panel says so and runs on session memory.

## For agents and machines

| File | What it is for |
|---|---|
| [`llms.txt`](llms.txt) | the repo in one machine-readable page — also served at [chaos-kiosk.vercel.app/llms.txt](https://chaos-kiosk.vercel.app/llms.txt), which is the copy AI crawlers can actually reach |
| [`AGENTS.md`](AGENTS.md) | how to run, test and change this code without breaking it |
| [`design/chaos-kiosk/`](design/chaos-kiosk/) | blueprint, greybox notes, playtest protocol, submission copy |
| [`greybox/rules.js`](greybox/rules.js) | the pure rule module — the whole economy, ~200 lines |

The site also publishes `robots.txt` (every crawler allowed, the AI answer engines named) and
`sitemap.xml`, and the page carries a `VideoGame` JSON-LD block with the demo attached.

Machine-readable facts:

```json
{
  "title": "Chaos Kiosk",
  "jam": "OpenGame Game Jam #1",
  "engine": "custom — hand-written JavaScript, Canvas 2D, no engine and no libraries",
  "entry": "greybox/index.html",
  "buildFolder": "greybox",
  "dependencies": "none",
  "network": "none after load",
  "storage": "localStorage (optional, degrades to session memory)",
  "tests": "node --test tests/rules.test.js",
  "license": "MIT (code and art), SIL OFL 1.1 (bundled fonts)"
}
```

## Tests

```bash
node --test tests/rules.test.js    # 37 pass, 0 fail
```

The rule module is pure, so the tests run in Node with no browser and no shim.
Browser behaviour — layout, input, audio level, frame timing, zero external
requests — is checked against headless Chromium; see [`AGENTS.md`](AGENTS.md) for
the exact recipes.

## How the stars are set

The three targets per shift are measured, not guessed. `tools/playbot.mjs` is a
scripted player that dispatches real pointer and key events at canvas
coordinates — it never calls the game's own serve function — and pays for
playing: a reaction time before every action, a drag time during which nothing
else can start, imprecise aim, and two kinds of human error (grabbing the wrong
product, serving the wrong customer or strapping the wrong row). Four skill
levels play 14 shifts each, with and without the permanent bench fittings.

The bars are then placed on the measured distribution: **1★ between the average
player's 30th and 40th percentile, 2★ at the good player's median, 3★ at the good
player's 80th percentile — and only on a shift with no walkout.**

| Shift | 1★ | 2★ | 3★ | good player's median | 3★ rate |
|---|---|---|---|---|---|
| 01 | $140 | $185 | $205 | $184 | 21% |
| 02 | $150 | $195 | $215 | $192 | 18% |
| 03 | $175 | $225 | $255 | $224 | 14% |

What the bars do across the four measured players, pooled over 28 shifts per cell:

| | 0★ | 1★ | 2★ | 3★ |
|---|---|---|---|---|
| slow | 83% | 15% | 1% | 0% |
| average | 38% | 38% | 19% | 5% |
| good | 17% | 37% | 29% | 18% |
| fast | 13% | 25% | 38% | 24% |

And with the whole bench fitted, which is where a returning player ends up:

| | 0★ | 1★ | 2★ | 3★ |
|---|---|---|---|---|
| novice, pooled | 38% | 29% | 22% | 12% |
| veteran, pooled | 25% | 12% | 25% | 38% |

So the fittings roughly triple the 3★ rate without making it automatic, and a
player who is merely fast does not automatically beat a player who is accurate.
The numbers are the shipped `SHIFTS` table in `greybox/index.html`; `AGENTS.md`
carries the recipe to re-measure them after any balance change.

## Performance

Measured, not assumed. `node tools/perf.mjs` fills the machine — every slot
stocked, the full queue, flips in flight, particles from cracks — and times one
`update()` + `draw()` synchronously with the render loop paused, so vsync cannot
hide the cost.

| Viewport | cost p50 | cost p95 | stalls > 32 ms |
|---|---|---|---|
| 1024×600 | 0.5 ms | 0.8 ms | 0 |
| 1280×800 | 0.5 ms | 0.8 ms | 0 |
| 1920×1080 | 0.5 ms | 0.8 ms | 0 |

That is about 5% of a 60 Hz frame, on a headless Chromium rendering with the
CPU (SwiftShader), so it is a floor rather than a ceiling.

## Playtesting

The game records its own session and exports it as CSV; nothing is uploaded.
One command runs a session for a group:

```bash
node tools/playtest.mjs --players ana,ben,cam
```

It serves the game, prints one link per player (the name tags every row), and
watches `playtests/` — when a player exports and drops the file there, the
session is analysed within a second: serves per minute, walkouts and how many of
them the player could not prevent, straps, catches, the longest idle stretch,
and where the run died. Ctrl-C prints the pooled summary.

The analyser flags comprehension, not taste. Whether a run was fun is asked out
loud, because no log can answer it.

## Jam compliance

Checked against the [OpenGame rules](https://opengame.io/rules), not asserted:

| Requirement | Status |
|---|---|
| Static files, `index.html` at the root of the build folder | `greybox/` is the build folder; `greybox/index.html` is the entry |
| Browser-native, no download, no plugin | plain HTML, CSS and JS — 6 files, none generated, no build step |
| Any engine with a web export | custom engine, declared above and in `llms.txt` |
| No payments, crypto, sign-in, email wall, ads or tracking | none in the build |
| No API key in the build | no keys, no tokens, no third-party script |
| No external requests | verified in headless Chromium: 0 requests off-origin |
| Works at every size, responds to resize | verified at 1024×600, 1280×800, 1366×650, 1440×900, 1920×1080 — 0 overflow on every page, and the canvas re-sizes with the window |
| Fonts licensed for browser use and served to players | Archivo and IBM Plex Mono, SIL OFL 1.1; licence travels in `greybox/fonts/OFL.txt` |
| Built during the jam | first commit 10 Dec 2026, jam closes 18 Dec 2026; the git history is the record |

## Credits

- **Design and code:** built with [OpenHands](https://app.all-hands.dev) against a
  written blueprint — five design critiques before any code, a playable grey box
  before any art, then art, audio and verification. The account is in
  [`design/chaos-kiosk/SUBMISSION.md`](design/chaos-kiosk/SUBMISSION.md).
- **Type:** Archivo (Omnibus-Type) and IBM Plex Mono (IBM), both under the SIL Open
  Font License 1.1.
- **Audio:** synthesised in the page. Nothing is sampled.

## License

Code and art: **MIT** — see [`LICENSE`](LICENSE).
Bundled fonts: **SIL OFL 1.1** — see [`greybox/fonts/OFL.txt`](greybox/fonts/OFL.txt).
