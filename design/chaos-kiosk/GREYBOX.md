# Chaos Kiosk — grey-box spec (v0)

> **Status:** describes the v0 prototype. **Day 1 is implemented** on top of it:
> clamp charge with a 25-per-row flip cost (M3), a fall cracks its slot and can
> cost one customer (M4), a 4 s serve combo (M6), and a two-item delivery on rest
> flips (M8). The input model, grid geometry, state machine and test script below
> still hold. Pure rules live in `greybox/rules.js`, tested by `tests/rules.test.js`.

Purpose: prove the feel in one day, before art, sound or content. If the grey box
is not fun to poke, the idea is wrong and no amount of polish saves it.

Run: open `greybox/index.html`. Query parameters:

| Param | Values | Default | Meaning |
|---|---|---|---|
| `blind` | `1` | off | Skip the start card (no-tutorial test) |
| `p` | any short code | `anon` | Participant code written into the CSV |
| `flip` | 6–20 seconds | 12 | Flip interval after the first one |
| `straps` | 1–3 | 2 | Maximum strapped rows at once |

Add `?blind=1` to skip the start card and test the no-tutorial first five seconds.

## 1. Input model

| Input | Target | Result |
|---|---|---|
| Pointer down on an item | Item | Pick up; item follows the cursor at 1.05× scale, 80 % alpha |
| Pointer up on an empty slot | Slot | Snap into the slot; slide timer resets |
| Pointer up on a customer | Customer card | Serve if the type matches; wrong type returns the item and costs 3 s of patience |
| Pointer up anywhere else | Item | Animate back to its origin slot over 120 ms |
| Click on a shelf latch | Latch | Attach or release a strap; maximum two strapped rows |
| Keys 1 / 2 / 3 | Shelf latch | Same as click, for keyboard parity |
| R | Global | Restart the shift |

Rules: no drag threshold, no double-click, no right-click, no hover-only actions.
Hit testing is in logical canvas coordinates (960 × 600), scaled by
`devicePixelRatio`; pointer coordinates are converted with
`getBoundingClientRect()`.

## 2. Slot grid

Logical canvas 960 × 600. Machine panel `x 40, y 90, w 620, h 470`.

- Three shelves; shelf surfaces at `y = 190, 310, 430`.
- Four slots per shelf: `x = 70 + c * 140`, width 120, height 78.
- Item footprint: 56 × 64 (light/medium), 64 × 74 (heavy). Anchored bottom-centre
  on the shelf surface.
- Latch hit box: `x 48–66`, `y shelfY − 54 … shelfY − 18`.
- Customer cards: `x 700, w 230, h 104`, at `y 140, 262, 384`.

One item per slot. An item mid-slide still owns its slot until it falls.

## 3. Gravity and flip choreography

Cycle: `down → left → down → right …` First flip at 10 s, then every 12 s (the
real game uses 30 s). `WARN = 3.0 s`.

On a sideways flip, every unstrapped shelf performs one cellular step toward the
gravity direction. The item in the edge column falls; every other item moves one
slot inward-to-edge if the destination is empty, processed from the edge inward so
the row compacts correctly. A blocked item stays put. Strapped shelves do not move
at all.

| t | Event | Visual |
|---|---|---|
| flip − 3.0 s | Warning starts | Dial turns amber; the doomed column pulses red on every unstrapped row; one tick per second |
| flip − 0.4 s | Final cue | Dial flashes white |
| 0.0 s | Flip | 120 ms screen shake, dial rotates to the new direction |
| 0.0 s | Edge item falls | Flung off the shelf: 0.5 s ballistic arc, shatters into 8 particles, slot frees |
| 0.0–0.6 s | Other items creep | One slot, eased; heavy stock 0.6 s, light stock 0.35 s |
| any time | Strap attached | The row stops moving; the red column clears on that row |
| any time | Item dragged | Movement cancels; drag takes over |

The red column is the tutorial. Strap a row and its red column disappears, which
teaches both the danger and the tool without a single word.

## 4. State machine

```
ITEM: slot ──drag──▶ drag ──drop(slot)──▶ slot
      slot ──flip──▶ creep(one cell) ──▶ slot
      slot ──flip at edge──▶ falling ──0.5s──▶ gone
      creep ──strap|drag──▶ slot
CUSTOMER: waiting ──served──▶ happy (leave, +coins)
          waiting ──patience=0──▶ walkout (leave, +1 strike)
SHIFT: running ──timer=0 | strikes=3──▶ results ──R──▶ running
```

Deterministic: no RNG in the grey box except particle jitter, seeded per event.

## 5. Data

```
TYPE  { id, label, colour, value, mass: light|medium|heavy, slide: 0.45|0.65|0.85 }
ITEM  { id, type, s, c, state, slideT, dir, x, y, vy, alpha }
CUST  { id, type, patience, maxPatience, x, y, state }
```

Stock: 12 items across 4 types (Cola $3, Chips $2, Water $4, Tonic $8).
Patience: 14 s base; drains at 1.8× while the warning is active and the customer's
type sits in the danger column (the column that falls on the next sideways flip). Spawn: first customer at 2 s, then every 6 s while the queue is under 3.
Shift: 45 s. Three walkouts ends the shift.

## 6. Performance budget

- 2D canvas, one draw pass, under 100 sprites, no per-frame allocation in the
  hot path.
- Target 60 fps on a 2019 laptop with integrated graphics; the grey box also
  prints a rolling frame time in the debug hook.
- Bundle under 100 KB uncompressed for the grey box; under 5 MB for the real game.

## 6b. Baseline (scripted policies, one seed)

| Policy | Shift ends | Served | Lost | Left | Walkouts | Coins |
|---|---|---|---|---|---|---|
| Do nothing | 20.5 s | 0 | 3 | 9 | 3 | 0 |
| Serve only, no straps | 45 s | 7–8 | 2–3 | 3–5 | 0–1 | 28–38 |
| Serve + strap two shelves | 45 s | 7–8 | 0–1 | 4–5 | 0 | 31–42 |

A shift should contain 3–4 dangerous flips. At 45 s that means an 8–10 s
interval; the real game's 60–90 s shifts should use 20–25 s, not 30 s.

## 7. Debug hooks (used by the test script)

`window.__kiosk` exposes:

- `state()` — gravity, next, time to flip, coins, strikes, items, customers
- `forceFlip()` — trigger the next flip immediately
- `spawn(type)` — add a customer of that type
- `place(type, s, c)` — add stock
- `log()` — the instrumented event log
- `endShiftNow()` — jump to the results screen
- `pause()` / `resume()` / `tick(seconds)` — deterministic fast-forward
- `strapShelf(s)` / `serveMatch()` — policy hooks for the balance sim
- `csv()` — the session log as a CSV string (`E` downloads it)
- `reset()` — restart the shift

## 8. Day-two test script

Recruit three people who do not play games, plus one who plays a lot. Give them
the URL with `?blind=1` and say only: "Play this for two minutes, then tell me
what it is." Do not explain, point, or rescue. The observer records:

| Measure | Pass |
|---|---|
| Time to first successful serve | ≤ 60 s for 2 of 3 non-gamers |
| First action taken | Drags an item, not random clicking |
| Straps before the first flip, unprompted | 2 of 3 non-gamers |
| Describes the flip as "random" | 0 of 3 |
| Walkouts in the first shift | ≤ 1 for 2 of 3 non-gamers |
| Answers "what changed in shift 3?" | Veteran names a real trade-off, not a cosmetic |

**Kill criteria.** If two of three non-gamers cannot serve in 60 seconds, the
onboarding or the drag target is wrong — fix it before adding anything. If the
veteran cannot name a decision that changed between shifts, the depth is
cosmetic; do not proceed to art. If any tester calls the flip random, the warning
is unreadable; fix telegraphing before content.

**Events logged** for every run: `first_pickup`, `first_serve`, `first_strap`,
`flip`, `lost_item`, `serve`, `walkout`, `shift_end`, each with elapsed ms.
