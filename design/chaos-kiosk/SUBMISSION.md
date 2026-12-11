# Chaos Kiosk — jam submission copy

Entry for **OpenGame Game Jam #1** (opengame.io/jam). Deadline 18 Dec 2026,
23:59 PT. Solo entrant.

---

## The page

**Title:** Chaos Kiosk

**Tagline:** Gravity turns every eleven seconds. Strap what you cannot afford to
lose.

**One sentence:** You are the attendant on a vending machine that keeps turning
over, and every product you fail to secure is a customer walking out.

**Short description** (under 200 characters):

> A vending-machine attendant game. The machine flips every eleven seconds and
> everything loose slides. Strap the shelves, serve the queue, keep the glass
> intact for three shifts.

**Play:** https://chaos-kiosk.vercel.app

**Source:** https://github.com/itzebe/chaos-kiosk

**Cover:** `greybox/assets/cover.png`, 1200 × 630.

**Controls:** mouse to drag stock, `1`–`3` or click the latch plate to strap a
row, `1` / `2` to pick an upgrade, `M` sound, `R` restart. Desktop, mouse and
keyboard.

---

## Long description

The machine has four columns and three shelves, and every eleven seconds gravity
takes a different direction — then ten in shift 2, then nine. Anything not
strapped slides one slot and falls off the end.

You cannot strap everything: the clamp holds a charge, each strap drains it, and
two straps are all you have until you buy a third. So every shelf becomes a
decision — which slot must survive the next turn, and which one you can afford to
lose.

Lose a product against the glass and it cracks. A cracked slot will not hold
anything you drop into it, and the customer who wanted that product walks out and
counts against you. Three walkouts ends the shift.

Three shifts, forty-five to fifty-five seconds each, with the machine turning
faster as you go. Between shifts you pick one of two upgrades: a bigger clamp, a
faster refill, a third rail, reinforced glass, or a longer combo window. Coins
earned convert to one, two or three stars, and a three-star shift has to be clean
— no walkouts at all.

### What is in it

- Three shifts with separate tuning (flip 11 / 10 / 9 s, delivery 3 / 2 / 1,
  star bars scaled to each shift's opportunity), upgrade draft between them.
- Twelve-product bag, shuffled per shift.
- Gravity that cycles down / left / down / right, with a three-second warning
  that stripes the column it is about to turn toward and outlines what it will
  take.
- **Catching**: a falling product can be clicked out of the air for clamp charge
  priced by its value, saving the slot as well as the stock.
- **Overdrive**: the last third of every shift speeds up — shorter flip, tighter
  queue, klaxon.
- **A service panel, not a single screen**: PLAY / BENCH / LEDGER / CONFIG, with
  scrip earned every run and six permanent fittings to spend it on.
- **A kiosk with opinions**: a DOT-matrix shift log comments on every catch,
  crack, walkout and combo in the machine's own voice, the dial acts as its
  face, and the run ends with its verdict on your stars.
- Charge economy: straps cost charge, charge refills on a delay, an empty clamp
  releases every strap at once.
- Five upgrades, two offered at a time.
- Results as a printed shift ticket, with a session log you can export.

---

## Requirements check

| Jam rule | Status | Evidence |
|---|---|---|
| Static web build | Yes | six files: `index.html`, `rules.js`, two woff2 fonts, the licence and the cover png |
| No server | Yes | zero network requests after load (measured) |
| First frame with no server | Yes | renders from `file://` too (measured) |
| No login, email, payment, crypto, ads | Yes | none present |
| No API keys | Yes | none in the build; audio is synthesised in code |
| Desktop mouse + keyboard | Yes | designed at 960 × 600 logical, scaled |
| Runs without a network | Yes | fonts and assets are local |

The game is **not** playable on a phone: at 375 px the canvas scales down and the
labels stop being legible. That is a stated limit of this entry, not an oversight.

---

## How it was made (AI process disclosure)

Built with **OpenHands**, an AI coding agent, in a single working day of sessions,
against a written blueprint. The process is part of the entry because the jam asks
for it:

1. **Design before code.** `BLUEPRINT.md` fixes the loop, the mechanics, the
   difficulty curve, the art direction, the audio plan, the schedule and a decision
   log. Five separate design critiques were run before the first line of game code,
   and their findings are in the decision log (D1–D16).
2. **Greybox first.** `GREYBOX.md` records the playable grey box: every mechanic
   tested with the browser and the rule module, before any art.
3. **Art from the blueprint, not from a prompt.** Palette, type, composition and
   juice budget were specified in section 8 and implemented against it. Fonts are
   Archivo 700 and IBM Plex Mono 500, OFL, subset and self-hosted (29 KB).
4. **Audio synthesised, not sampled.** Every sound is WebAudio: oscillators and
   filtered noise. No audio files.
5. **Verified, not assumed.** 37 rule tests; browser scenario tests for restart,
   combo, all three shifts, upgrades, glass, straps, layout at five viewports,
   zero off-origin requests, one payout per shift, and a real mouse drag that
   serves a customer and exports a session the analyser reads back. Frame cost is
   measured synchronously with the loop paused: 0.4–0.5 ms p50, 0.7–0.9 ms p95 at
   three viewports, on a CPU renderer. Audio levels measured through an analyser
   on the master bus: 15 voices, none clipping.
6. **Playtest protocol written and tooled, not yet run.** `PLAYTEST.md` is a
   session script and `node tools/playtest.mjs --players a,b,c` runs it: one
   tagged link per player, sessions analysed as they are exported. It is waiting
   on humans, and the entry says so rather than implying players have played.

Notes on honesty: the planned customer voice barks were cut because no
text-to-speech credential existed in the environment, and the entry does not
pretend otherwise.

---

## Credits

- Design, code, art direction, audio synthesis: the builder, with OpenHands.
- Type: **Archivo** (Omnibus-Type) and **IBM Plex Mono** (IBM), both SIL Open Font
  License 1.1, subsets self-hosted.
- No third-party art, audio, or code in the build.
