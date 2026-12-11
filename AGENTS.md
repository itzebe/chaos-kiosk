# AGENTS.md

Chaos Kiosk is a single-file browser game entered in **OpenGame Game Jam #1**.
This file is for any agent — or person — who is about to change the code. It
describes what runs, what must not break, and how to prove a change works.

## The 30-second version

- **Entry point:** `greybox/index.html`. That file holds the game: markup, CSS,
  renderer, input, audio, state. `rules.js` beside it is the pure economy.
- **Rules:** `greybox/rules.js` exposes `window.KioskRules`. Pure — no DOM, no
  globals besides that one object. The economy lives here.
- **Tests:** `tests/rules.test.js`, run with `node --test`.
- **Build folder:** `greybox/`. The jam requires `index.html` at the root of the
  build folder, so `greybox/` *is* the build. Do not add a build step.
- **Dependencies:** none, in the build or in the repo. Do not add one to the game.

## Commands

```bash
node --test tests/rules.test.js      # 37 tests, must stay green
python3 -m http.server 8000          # serve the repo, open /greybox/
node tools/verify.mjs                # layout, network, console, live audio
node tools/audio.mjs                 # renders every voice offline and measures it
node tools/playbot.mjs --reps 14 --save none    # the measured player (balance)
node tools/playbot.mjs --reps 10 --save all     # the same player, whole bench fitted
node tools/session.mjs <session.csv>            # read a human session export
node tools/playtest.mjs --players ana,ben       # serve, hand out links, analyse live
node tools/perf.mjs                  # frame cost and pacing at 3 viewports
node tools/deploy.mjs                # deploy greybox/ and verify the live bytes
node tools/cards.mjs --out /tmp/demo/cards       # title, end and caption cards
node tools/demo.mjs --out /tmp/demo              # capture one shift (51 s), 30 fps
node tools/make-video.mjs --demo /tmp/demo --out /tmp/chaos-kiosk.mp4
```

The browser tools need `puppeteer-core` and a Chromium binary; without them they
print `SKIP` and exit 2 rather than pretending to pass.

## Architecture, in file order

`greybox/index.html` is a single `<script>` under a `<style>`; it reads top to
bottom in the order it is described here.

| Region | What it does |
|---|---|
| `<style>` | Design tokens (`--ink`, `--cream`, `--ochre`, `--oxide`), the service-sheet shell (`.sheet`, `.head`, `.body`, `.foot`, `.stub`), the tab strip, the ticket and the bench/ledger rows. |
| DOM | `#shell` holds `.head` (masthead, wallet), `.body` (four panes: play, bench, ledger, config), the `.stub` tear-off ("OPEN SHIFT") and `.foot`. The canvas `#c` sits behind it. |
| State | `fresh()` builds a run object `G`; `SHIFTS`, `UPGRADES`, `TYPES`, `LINES` are the tuning tables; `SAVE` is the persisted wallet. |
| Audio | `audioGraph()` builds compressor → master gain → destination, plus an `AnalyserNode`. `beep()`, `noise()`, `motif()`, `startHum()`. `audioLevel()` returns a live `{peak, rms}`. |
| Simulation | `update(dt)` runs the shift: `doFlip()` turns gravity, `fallItem()` slides what is loose, `applyCrack()` breaks glass, `spawnCustomer()`, `serve()`, `tryCatch()`, `toggleStrap()`. |
| Render | `draw()` → `drawRoom`, `drawMachineBack`, `drawShelves`, `drawItems`, `drawCustomer`, `drawMachineFront`, `drawFittings`, `drawHud`, `drawVoice`, plus `drawTitle` and `drawResults`. `P(x,y,z)` projects through the camera; `box3()` draws a solid. |
| Input | `pointerDown/Move/Up` handle drag, latch plates and catch; `keydown` handles `1–3`, `M`, `R`, `E`, `Enter`, `Esc`. |
| Shell | `renderShell(tab)` repaints the sheet; `renderPlay`, `renderBench`, `renderLedger`, `renderHistory`, `syncScrollFade`. |
| Debug | `window.__kiosk` — see below. |

## Invariants — a change that breaks one of these is a bug

1. **No network.** Nothing may fetch, import, or reference an off-origin URL at
   runtime. Fonts are local `.woff2`. The jam scans for this and so do the tests.
2. **No secrets.** No API key, token or account id in the build.
3. **Works from `file://`.** No module scripts, no `fetch()` of local files, no
   path assumptions. `greybox/index.html` opened straight off disk must play.
4. **No build step and no dependencies.** If a change needs a bundler, it is the
   wrong change.
5. **`rules.js` stays pure.** No DOM, no timers, no storage. That is what makes
   the economy testable and what the 37 tests cover.
6. **One `h1`** (`CHAOS KIOSK` in the masthead). Headings stay in order.
7. **Nothing is hidden on a small screen that a player needs**, and the tear-off
   stays reachable at every size.
8. **Reduced motion is respected** — `reduceMotion` gates shake and hit-stop.

## Design language

The game is a *service dossier for a machine that is fighting you*: cream paper,
ink, one oxide accent, one perforation. Keep it.

- Type: Archivo 700 for display, IBM Plex Mono for everything small and
  technical, both local subsets. Do not add a third face.
- Spacing: one rhythm. The ticket and the figure column stretch to the same
  height; the body never scrolls on desktop.
- One dashed rule per view (the tear-off). Anything else that needs a separator
  is solid `#D8CFBC`.
- Copy is the machine talking, in caps, dry, never cute. No emoji.

## How to verify a change

1. `node --test tests/rules.test.js` — rules changes need a new test.
2. Open `greybox/index.html` in a browser and **look at it**: masthead, figure,
   ticket, tear-off, and each of the four tabs.
3. Check the sheet at 1024×600, 1280×800, 1366×650 and 1440×900. Nothing may
   overflow: `document.querySelector('.body').scrollHeight - clientHeight` must
   be 0 on every tab, and `documentElement.scrollHeight - innerHeight` must be 0.
4. Confirm 0 off-origin requests and 0 console errors.
5. If you touched audio, read `window.__kiosk.state().audio` while serving: peak
   must stay under 1.0 (no clipping) and above 0.05 (audible).

`tools/verify.mjs` automates 2–6 if `puppeteer-core` and a Chromium binary are
available on the machine: it also drags with the real mouse, exports the session
and runs the analyser on it, and asserts one payout per shift. It is dev-only and
is not part of the build.

**Performance.** The jam is judged on it, so it is measured:
`node tools/perf.mjs` fills the machine (every slot, the full queue, flips and
particles), then times one `update()+draw()` synchronously with the loop paused.
Budget is half a 60 Hz frame (8 ms) at p95; the shipped build measures
0.4–0.5 ms p50 and 0.6–0.9 ms p95 at 1024×600, 1280×800 and 1920×1080. Frame
*pacing* is reported too, but it is vsync-locked, so it only shows stalls. These
numbers come from headless Chromium on the CPU: a floor, not a ceiling.

## Running a human playtest

The bot cannot answer whether the game is fun or comprehensible; people can, and
their sessions are readable.

```bash
node tools/playtest.mjs --players ana,ben,cam     # serves greybox/, watches playtests/
```

It prints one tagged link per player (`?p=<name>`), the protocol, and then
analyses each exported CSV within a second of it landing in `playtests/`.
`playtests/` is gitignored — those files are people, not fixtures; never commit
one.

The analyser (`tools/session.mjs`, exported as `analyse` / `formatSession` /
`formatPool`) flags confusion: a long idle stretch, a session with no straps, a
walkout the shelf could have prevented, a slow first action. It does not flag
"not fun" — that is a question for the player, in words, and the docs say so.

## Re-measuring the star targets

The `win` / `two` / `three` columns in `SHIFTS` are measured, not chosen. Any
change to pacing, patience, payout or supply invalidates them.

`tools/playbot.mjs` is that measurement, and it is the only one that counts: it
dispatches real `pointerdown` / `pointerup` / `keydown` events at canvas
coordinates and never calls `serve()` or `dropAt()`, so the player pays the
reaction time, the drag time, imprecise aim, and its own mistakes. To re-measure:

```bash
node tools/playbot.mjs --reps 14 --save none --json /tmp/novice.json   # a new player
node tools/playbot.mjs --reps 10 --save all  --json /tmp/veteran.json  # whole bench
```

`--save all` seeds `localStorage` with every bench fitting before the page boots,
which is how the veteran column exists at all. Then place the bars on the novice
distribution:

- `win` — between the average player's 30th and 40th percentile;
- `two` — at the good player's median;
- `three` — at the good player's 80th percentile (3★ also needs a clean shift).

Check the result across all four skill levels before shipping it: 3★ should be
rare for `slow`, occasional for `average`, and earned-but-not-guaranteed for
`good`. If a walkout is not the player's fault — the wanted kind was not on the
shelf — the fix belongs in `rules.js#askType` / `rules.js#fillCount`, not in the
targets. Record the numbers in `README.md` and `design/chaos-kiosk/PLAYTEST.md`.

The scripted player is a model, not a person: its reaction times and error rates
are assumptions. It can show that a bar is reachable and that skill pays; it
cannot show that a shift is fun.

## Scripted playtesting

`window.__kiosk` exposes a deterministic harness. Pause the loop, then drive the
simulation in fixed steps:

```js
const k = window.__kiosk;
k.pause();
k.goShift(0);                       // start shift 1
k.place("cola", 0, 0);              // put stock in a shelf slot (type, shelf, col)
k.serveMatch();                     // serve any customer whose product is on a shelf
k.tick(1 / 60);                     // advance 16.7 ms of simulation
k.state();                          // coins, served, stars, audio, items, customers…
k.endShiftNow();
k.shifts();                         // the live SHIFTS table, targets included
k.hurry();                          // run every customer's patience out (walkouts)
k.sfxLog();                         // the distinct voices played so far
await k.renderSfx(entry);           // render one of them offline, as Float32Array
```

`place()` teleports stock and bypasses the drag economy, so a run driven this way
measures a **ceiling**, not a human score. Do not use it to justify difficulty
tuning.

## The demo video

Four tools, no editor, no screen recorder:

1. **`tools/cards.mjs`** renders the title card, the end card and six caption
   panels from `tools/cards/index.html` at 1920x1080, using the game's own
   woff2 fonts. Captions keep their alpha so they can be laid over gameplay.
2. **`tools/demo.mjs`** plays the game with a scripted, competent player and
   captures it. The render loop is paused and stepped at exactly 1/60 s, so the
   video is smooth however slow a screenshot is, and the same seed plays the
   shift the same way. It writes 30 fps JPEG frames, a `timeline.json` of phases
   and game events, and `audio.wav`. The capture is one shift, played to its own
   ticket: a run cut short mid-shift can only show a ticket the player did not
   earn.
3. **`tools/make-video.mjs`** assembles the three segments with ffmpeg, burns the
   captions in at their phase, and muxes the soundtrack. It mixes the score from
   `tools/music.mjs` under the game at about half level, side-chained to the game
   so every sound the machine makes pushes the music down rather than being
   buried by it, and high-passes the game at 70 Hz: the hum is in `sfxTrace` and
   at mix level it booms.

**`tools/music.mjs`** is a score, not a sample pack: sine and triangle voices, one
filtered noise for the air, 96 BPM in A minor so a bar is 2.5 s and the 45 s of
play is exactly 18 bars. Title, shift, ticket, one last chord. It writes a mono
44.1 kHz bed; the mix and the ducking live in `make-video.mjs`.

The soundtrack is the game's own synthesis, not a recording: `beep()` and
`noise()` push every call with its simulation time into `sfxTrace` (exposed as
`__kiosk.sfxTrace()`), and `demo.mjs` re-renders each distinct entry through
`__kiosk.renderSfx()` and mixes it at the frame it fired on. `sfxTrace` only
fills when the game is driven by `__kiosk` with `?mute=1`; a normal player's run
records nothing.

The whole thing takes about ten minutes on a CPU renderer. Re-run it after any
change that alters what a player sees in the first minute — the numbers on the
report ticket in the video come from that run, so a balance change makes the
video lie until it is re-captured.

## Where the rest is

- `design/chaos-kiosk/BLUEPRINT.md` — the spec and the decision log.
- `design/chaos-kiosk/GREYBOX.md` — what the playable grey box taught.
- `design/chaos-kiosk/PLAYTEST.md` — the session protocol.
- `design/chaos-kiosk/SUBMISSION.md` — jam page copy and process disclosure.
- `llms.txt` — the same facts in one machine-readable page.

## Deploying

The Vercel project is **not git-connected** (`gitProviderOptions.createDeployments`
is `disabled` on it), so merging to `main` deploys nothing and production keeps
serving the previous build until someone deploys. `tools/deploy.mjs` is that
deploy path: it uploads the *contents* of `greybox/` as the deployment root,
waits for `READY`, then polls the production alias until `/index.html` and
`/rules.js` hash to the local files.

Because the build folder is the site root, the game is at `/index.html` and
`/greybox/index.html` is a 404. That is correct, and the script asserts it.

The deploy also ships the crawl surface and verifies all five files by hash:

- `greybox/robots.txt` — allows everything, names the AI crawlers and answer
  engines explicitly, points at the sitemap and `llms.txt`.
- `greybox/sitemap.xml` — one URL, the game.
- `llms.txt` at the repository root — uploaded as `/llms.txt` by the deploy, so
  the site and the repository serve the same file. Edit it once.

```bash
VERCEL_TOKEN=... node tools/deploy.mjs          # deploy and verify
VERCEL_TOKEN=... node tools/deploy.mjs --check  # verify only, change nothing
```
