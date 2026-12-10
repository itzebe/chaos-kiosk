# Chaos Kiosk

A vending-machine attendant game for **OpenGame Game Jam #1**.

> Gravity turns every twelve seconds. Strap what you cannot afford to lose.

You are the attendant on a machine with four columns and three shelves, and every
twelve seconds gravity picks a new direction. Anything unstrapped slides one slot
and falls off the end. Strap everything and the clamp runs dry; strap nothing and
the glass cracks. A cracked slot will not hold what you drop into it, and the
customer who wanted that product walks out. Three walkouts and the shift is over.

![Chaos Kiosk](greybox/assets/cover.png)

## Play

**https://chaos-kiosk.vercel.app** — no install, no login.

Or open `greybox/index.html` — from a server **or straight off disk**. There is no
build step, no dependency, and no network request after load.

```bash
python3 -m http.server 8000        # then open http://127.0.0.1:8000/greybox/
```

## Controls

| Input | Action |
|---|---|
| Drag | move stock between slots; drop onto a customer to serve |
| Click a falling product | catch it before it hits the glass — costs clamp charge by value |
| `1` `2` `3`, or click a latch plate | engage / release a strap |
| `1` / `2` | pick an upgrade between shifts |
| `M` | sound on / off |
| `R` | restart the run |

Desktop only: the game is laid out at 960 × 600 logical pixels and scales down,
but it is meant for a mouse and a keyboard.

## What is in it

- Three shifts (45 / 50 / 55 s) with gravity cycling down / left / down / right,
  and a three-second warning that stripes the column it will turn toward and
  outlines the products the next flip will take.
- **Catch**: a falling product can be clicked out of the air. It costs clamp
  charge by value and saves the slot as well as the stock — so the strap stays
  the plan and the catch is the emergency.
- **Overdrive**: at 68 % of every shift the machine speeds up, the queue tightens
  and the klaxon goes.
- **Rendered in 3D.** A hand-rolled perspective camera and a `box3` primitive
  draw the cabinet, its shelves, the stock and the queue as solids with lit
  tops, shaded sides and contact shadows. No library, no network, still one file.
- **QA switches.** `?blind=1` skips the panel, `?shift=0..2` starts at a shift,
  `?seed=N` fixes the stock, `?flip=SEC` overrides the flip interval and
  `?len=SEC` shortens a shift for automated runs. None of them change the
  shipped defaults.
- **Service mode.** The game opens on the kiosk's own work order — a sheet clipped
  inside the service bay, with four numbered tabs: PLAY, BENCH, LEDGER, CONFIG. Every run pays scrip into a saved wallet; the BENCH sells six permanent
  fittings (heavier clamps, a third rail, reinforced glass, a longer combo window,
  faster charge, +20% on every sale). The LEDGER keeps your best stars per shift,
  lifetime counts and a bar of your last ten runs. Saves are local; if storage is
  blocked the panel says so and runs on session memory.
- **The kiosk talks.** A DOT-matrix shift log types out the machine's opinion of
  what you just did — catches, cracks, walkouts, combos, the ten-second warning —
  and gives you a verdict on your star total. The dial is its face: it dilates
  when you catch, squashes when glass cracks. Each flip plays a four-note motif
  that sours in overdrive.
- A charge economy: straps cost charge, charge refills on a delay, an empty clamp
  releases every strap at once.
- Customers with patience, combo payouts (×1.2 → ×2.0, six-second window),
  cracked glass, strikes.
- Five upgrades drafted two at a time between shifts.
- Star scoring on a printed shift ticket, with a session log you can export.

## Layout

```
greybox/            the game — one HTML file, a pure rule module, and its tests
  index.html        renderer, input, audio synthesis, state
  rules.js          pure rules: creep, charge, combo, payout, stars
  rules.test.js     21 unit tests over the rule module
  fonts/            Archivo 700 + IBM Plex Mono 500, woff2 subsets (29 KB)
  assets/cover.png  jam cover, 1200 × 630
design/chaos-kiosk/
  BLUEPRINT.md      spec, tuning ranges, decision log D1–D16
  GREYBOX.md        the playable grey box and what it taught
  PLAYTEST.md       4-person session protocol and CSV export
  SUBMISSION.md     jam page copy, requirements table, process disclosure
```

## Tests

```bash
node --test greybox/rules.test.js     # 21 pass
```

Browser checks (restart, combo, all three shifts, upgrades, glass, straps, frame
timing, zero external requests) were run against a headless Chromium during
development.

## How it was made

Designed and built with **OpenHands**, an AI coding agent, against a written
blueprint: five design critiques before any code, a playable grey box before any
art, art and audio implemented against the blueprint's sections, and verification
by test and measurement rather than by assumption. The full account, including
what was cut and why, is in [`design/chaos-kiosk/SUBMISSION.md`](design/chaos-kiosk/SUBMISSION.md).

## License

Code and art: MIT. Bundled fonts: SIL OFL 1.1, see [`LICENSE`](LICENSE).
