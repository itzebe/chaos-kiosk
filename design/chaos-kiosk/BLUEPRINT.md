# Chaos Kiosk — Blueprint

> **Version:** 1.1.0 · **Status:** Rendered in 3D — the cabinet is a room, not a diagram · **Owner:** the builder
> **Authority:** this file is the single source of truth for the game. Code,
> art, copy and the pitch follow it. Where this file and any other document
> disagree, this file wins and the other document is corrected.

## 0. Change protocol

1. Nothing is built that is not in this file.
2. A change to a **ruling** (section 13) or to a **mechanic** (section 4) requires
   a dated entry in section 13, a version bump, and a one-line reason.
3. A change to a **tuning constant** inside the ranges in section 14 does not
   require a version bump. Changing a range does.
4. A build that drifts from this file is a bug, not a variant.
5. If playtest evidence contradicts a ruling, the ruling changes **first**, then
   the code.

---

## 1. North star

**You are the last vending machine on a dying station, and gravity is trying to
empty you while people still want snacks.**

Three pillars. Every feature must serve at least one, and may not damage another.

1. **The flip is an event, not a timer.** Every sideways flip must cost something
   the player chose not to protect.
2. **One screen, two hands.** Mouse only, no text tutorial, legible in five
   seconds to someone who has never played a game.
3. **Decisions, not reflexes.** The skill ceiling is triage under a clock, not
   cursor speed.

**Non-goals (do not build):** multiplayer, procedural levels, story mode,
campaign map, 3D, physics engine, inventory beyond the machine, crafting,
meta-progression beyond eight shifts, online leaderboards, accounts, payments.

**Track:** Simulation & management. **Build:** solo, 8 days, static files.
**Judged on:** originality, depth, fun, performance, visual fidelity — equally.

---

## 2. Audience and the 30-second test

- **Primary:** someone who plays a mobile puzzle twice a year. They must serve a
  customer with no instruction.
- **Secondary:** a veteran judge who will ask *"what did I decide differently in
  shift four?"* They must get a resource, a consequence and a score chase.

**The 30-second test.** In the first half minute, without text, a stranger must
see: a flip warning, one item slide off and shatter, the slot crack, a customer
leave because of it, and their own hand strap a row to stop the next one.

If that sequence does not happen in the first 30 seconds of a fresh run, the
opening is wrong.

---

## 3. Core loop

| t | Beat | Player |
|---|---|---|
| 0 s | Shift starts, stock loaded, one customer waiting | Reads the room |
| 2 s | Second customer arrives | Drags an item to the first |
| 7 s | Warning: dial amber, doomed column pulses oxide red | Straps a row or moves stock inward |
| 10 s | **Flip.** Unstrapped shelves creep one cell; edge items fall | Watches, reacts |
| 10–12 s | Fallen item shatters, its slot cracks, a waiting customer may storm off | Feels the cost |
| 12–20 s | Serve the queue; combo climbs | Serves fast |
| 22 s | Rest flip: the delivery tops the shelf up to the shift's fill line, clamps recharge | Rearranges, restocks a cracked slot if it can |
| 34 s | Flip again | Re-plans |
| 45 s | Shift ends, score screen, one upgrade | Chooses |

A 45–55 s shift holds two dangerous flips and one delivery; a 60–90 s shift holds
three or more. **Rule: every shift has at least two dangerous flips and one
delivery, and no more than 30 s without a flip.**

Every turn of the drum tops the shelf back up to the shift's fill line (10, 9, 8
items, at most four a flip), and the queue only asks for a kind the shelf can vend
while two or more kinds remain. Supply was measured, not assumed: with restock
only on the rest flip the shelf ran dry and walkouts were a die roll (see
`PLAYTEST.md`). Scarcity now follows from what the player drops.

---

## 4. Mechanics

### M1. The machine

One screen. Three shelves × four slots. Twelve items. The machine is a 2D
cross-section; the customer window is on the right.

### M2. Gravity and creep

Cycle: `down → left → down → right → down …`, with a 3 s warning before each
change. On a sideways flip, each unstrapped shelf performs one cellular step:
the edge item falls, every other item moves one slot toward the edge if the
destination is empty, processed edge-inward. A blocked item stays. Strapped
shelves do not move.

Heavy stock creeps slower (0.6 s) than light stock (0.35 s), which is the only
thing weight buys: a longer rescue window.

### M3. Straps are power, not toggles

- A shared **clamp charge** of 100 units.
- Each row engaged at the moment of a **sideways flip** spends **25** charge.
  A row that cannot pay pops open and is not protected by that flip.
- Engaged rows also drain **2 units/s**; with nothing engaged, charge refills at
  **2.5 units/s** after a 0.6 s delay. At zero, every strap pops and the clamps
  lock for 2 s.

One row is affordable through every flip. Two rows are a burst of about two
flips, then you must choose. A pure drain was tried first and failed: a player
could strap 0.1 s before the flip and pay almost nothing, so the flip itself now
has a price.

### M4. Falling costs a slot, not just an item

When an item falls:

1. It shatters into particles (juice, section 8).
2. **Its slot cracks** for the rest of the shift. A cracked slot cannot hold
   stock; a drop over it is refused with a dull thud.
3. If a customer is waiting for that item type, they leave immediately (one
   walkout), regardless of patience.

This is the fix for the measured problem: a lost tonic used to cost $8 out of
$40. It now also costs a slot and a life.

### M5. Customers and patience

- Queue of three; a fourth is refused at the door (no spawn).
- Patience 14 s. During the warning, a customer whose item sits in the danger
  column drains 1.8× faster.
- Serve by dragging the item onto the customer. Correct type: paid. Wrong type:
  −3 s patience, item returns.
- Three walkouts ends the shift.

### M6. Combo

Serving within 4 s of the previous serve multiplies the payout:
`1.0 → 1.2 → 1.4 → 1.6 → 1.8 → 2.0`, capped. A walkout resets it to 1.0, and so
does 4 s without a serve. The multiplier is visible next to the coin counter.

### M7. Catch — shipped in v1.0.6

The crack now happens when the product **hits the glass**, not when the flip
fires. A falling product can be clicked on the way out: it lands in the nearest
free slot and the slot survives. Cost is per product —
`6 + 3 × value`, so a tonic (30) costs more than a strap (25) and chips (12)
cost less. Catching is the emergency, the strap is the plan.

The window is ~0.5 s of travel and the cursor becomes a crosshair while anything
is catchable. If the board is full or the charge is short, the catch is refused
with a thud and the product is lost — the player hears the difference.

### M7b. Overdrive — shipped in v1.0.6

At 68 % of every shift the machine speeds up: flip interval × 0.7 (floor 5.5 s),
the next flip pulled in, the customer queue tightened. Announced with a klaxon,
a flashing OVERDRIVE strip and a shake. This is the per-shift spike that the
flat 45/50/55 s lengths never produced.

### M7c. The kiosk speaks — shipped in v1.0.7

The machine is a character. A DOT-matrix **SHIFT LOG** sits under the customer
queue and types out one deadpan line at a time (46 chars/s, 2.4 s hold, then
the next from a queue of two). Lines are event-driven: shift start, catch,
missed catch, crack, second crack, walkout, three-in-a-row, five-in-a-row,
overdrive, dry clamp, glass saved, first strap, ten seconds left, and the shift
report. Arrays of variants rotate so the same line does not repeat back to back.

Priority rules: overdrive, second crack, missed catch and ten-seconds pre-empt a
line in progress; everything else waits in the queue and is dropped rather than
stacked. A 1.4 s cooldown stops the log from chattering during a fast serve run.
`prefers-reduced-motion` shows lines instantly instead of typing them.

The dial doubles as the machine's face: it dilates on a catch and squashes on a
crack. Each flip plays a four-note motif (0-7-3-10 semitones from 196 Hz) that
transposes down to 147 Hz in overdrive, so the same figure sours when the
machine overheats. The run report ends with the machine's verdict on your total
stars. None of this is required to play; it is the game's voice.

### M7d. Service mode — shipped in v1.0.8

The game is no longer one screen. It opens on the kiosk's own service panel, an
opaque 960×600 surface with four tabs and a footer that reports save state.

- **PLAY** — wordmark, the pitch, best/runs/fittings, START RUN, a controls
  block, and a live sidebar: the star record per shift and the cheapest fitting
  you have not bought, with a progress bar against your wallet. The machine
  addresses you under it, with the line chosen by your run count.
- **BENCH** — six permanent fittings priced 60–150. Owned rows read FITTED and
  are disabled; unaffordable rows are disabled with a dim price. Buying spends
  scrip, persists, and refits the row immediately.
- **LEDGER** — best run, runs, served, caught, walkouts, fittings, per-shift
  stars, a bar chart of the last ten runs (newest in ochre) and the list under
  it, then the machine's verdict on your best total.
- **CONFIG** — sound, motion, reset (two-step confirm), session-log export, the
  AI disclosure, and the build line.

**Economy.** A full run pays 150–210 scrip in simulated play (measured over six
seeds: 168–204). Six fittings cost 630 in total, so a full fit-out is roughly
four runs. Prices were cut from an initial 120–220 after a run measured 46 and
bought nothing.

**Persistence.** `localStorage` under `chaos-kiosk-save-v1`, validated by
`R.migrate` on every load: unknown fittings dropped, duplicates collapsed,
counters coerced to non-negative integers, history capped at ten. Storage
failure is caught and surfaced as `SAVE UNAVAILABLE · SESSION ONLY` rather than
thrown; the game runs normally from `file://`.

**Fittings are applied at run start** in `applyBench`, so a purchase takes
effect on the next run, never mid-shift.

### M8. Delivery on rest flips

Every `down` flip is a rest phase: the station delivers **2 items** into random
empty, uncracked slots. Rest phases are the only time the machine refills, so a
lost slot and a lost item both reduce what you can sell for the rest of the
shift.

### States

```
ITEM: slot → drag → slot | creeping → slot | falling → caught | gone
SLOT: intact → cracked
CUSTOMER: waiting → served | walkout
SHIFT: running → results → (next shift)
```

---

## 5. Difficulty curve

Three shifts ship. Each adds one pressure: shift 1 is the clock, shift 2 turns
the flip faster, shift 3 shortens patience and fills the shelf less. Nothing is
carried between shifts except the upgrade you draft.

| Shift | Length | Flip | Spawn | Patience | Fill | 1★ / 2★ / 3★ coins |
|---|---|---|---|---|---|---|
| 1 | 45 s | 11 s | 6.5 s | 14 s | 10 | 140 / 185 / 205 |
| 2 | 50 s | 10 s | 5.5 s | 13 s | 9 | 150 / 195 / 215 |
| 3 | 55 s | 9 s | 5.0 s | 12 s | 8 | 175 / 225 / 255 |

The bars are placed by rule on a measured distribution (1★ between the average
player's 30th and 40th percentile, 2★ at the good player's median, 3★ at the good
player's 80th, and 3★ also needs a clean shift). `design/chaos-kiosk/PLAYTEST.md`
holds the run and the resulting spread; `tools/playbot.mjs` reproduces it.

The eight-shift plan below was cut to three because a jam entry has to be
finished, and three shifts already carry the whole loop: learn, tighten, pay off.
The remaining shifts stay on paper.

| Shift | Length | Flip | Spawn | New pressure |
|---|---|---|---|---|
| 4 | 60 s | 11 s | Picky customer (one type only, half patience) | TBD |
| 5 | 60 s | 10 s | Bulk customer (two items, one trip) | TBD |
| 6 | 65 s | 10 s | Browser (leaves in 6 s if unserved) | TBD |

## 6. Content

**Stock (6 types, two per tier):**

| Type | Tier | Value | Mass | Creep |
|---|---|---|---|---|
| Chips | cheap | 2 | light | 0.35 s |
| Soda | cheap | 3 | light | 0.35 s |
| Water | mid | 4 | medium | 0.45 s |
| Nuts | mid | 5 | medium | 0.45 s |
| Tonic | premium | 8 | heavy | 0.60 s |
| Elixir | premium | 10 | heavy | 0.60 s |

The v0 grey box ships with four (Chips, Soda, Water, Tonic). The other two land
on day 4.

**Customers (5):** regular, impatient (10 s patience), picky (one type, half
patience), bulk (wants two, pays 1.6×), browser (leaves after 6 s unserved).
VIP appears only in shift 8.

**Upgrades (between shifts, pick one of two offered):**

| Upgrade | Effect |
|---|---|
| Heavier clamps | Charge capacity 100 → 130 |
| Fast charge | Recharge 20 → 28 /s |
| Third rail | Three rows may be strapped at once |
| Reinforced glass | First crack each shift is ignored |
| Combo relay | Combo window 4 s → 5.5 s |

---

## 7. Onboarding, feedback, accessibility

**Teaching without text.** The danger column pulses oxide red during the warning
on every unstrapped row; strapping a row clears its red. A button glows ochre
when it can be pressed. The first crack is placed where the player is looking:
shift 1 starts with the cheapest item in the danger column, so the first loss is
small and legible.

**Feedback rules.** Every action answers within 100 ms: pickup scale, drop snap,
latch clack, charge bar drain, coin tick, combo pop. A refused action answers
with a different sound and a 60 ms shake of the target, never silence.

**States.** Every surface has default, hover, focus-visible, active, disabled;
the shift has loading (skeleton shelves), empty (machine stripped), error
(never in normal play) and results.

**Accessibility.** Mouse and keyboard parity (1/2/3 latches, tab focus visible,
Enter/Space activate). `prefers-reduced-motion` replaces shake with a flash and
particles with a fade. Contrast ≥ 4.5:1 for text and ≥ 3:1 for non-text. No
meaning carried by colour alone: cracks have shape, danger has a pulse plus an
arrow.

---

## 8. Art direction

**Direction.** A 1970s industrial control panel, printed on cheap stock and left
in a humid room: flat inks, mechanical labels, hazard iconography, no gloss, no
glow, no gradients, no glassmorphism.

**Reference class.** Soviet and GDR flight-deck instrumentation; Swiss railway
signage (Müller-Brockmann grids); screen-printed safety posters. Not a game.

**Palette. Six colours, fixed meanings.**

| Token | Hex | Meaning |
|---|---|---|
| Ink | `#17191A` | Background, negative space |
| Panel | `#24282A` | Machine surfaces |
| Steel | `#6B7A78` | Structure, dividers, disabled |
| Cream | `#EDE6D6` | Text and labels |
| Ochre | `#E3B23C` | Interactive, safe, payout |
| Oxide | `#C05B45` | Danger, loss, cracks |

Ochre and oxide never swap roles. If something can be touched it may be ochre;
if it will be lost it may be oxide; nothing else may use either.

**Type.** Two families, both OFL, self-hosted subsets under 60 KB total:
`Archivo 700` for display and labels, `IBM Plex Mono 500` for numbers. No third.

**Composition.** Asymmetry: the machine sits left of centre on a 12-column grid;
the customer queue is a narrow right rail; the HUD is an instrument strip across
the top, not floating cards. Generous negative space at the bottom for the
service tray and debris.

**Juice budget.** Pickup 1.05×; drop 60 ms overshoot; flip 120 ms shake (or flash
under reduced motion); glass 8 particles + 40 ms hit-stop; crack decal appears in
two frames; combo ticker pops 1.15× and settles. Nothing else animates without a
reason.

**Day 3 status (v1.0.3).** Implemented: the six-token palette and both fonts as
self-hosted woff2 subsets (29 KB total, no network); machine shell with rivets,
corner brackets, name plate, hazard strip and service tray; packaging shapes per
product (can, crimped bag, bottle, tall bottle) with a cream label band; slot
outlines, crack decals and VOID stamps; customer figures with want chips and
ticked patience bars; instrument-strip HUD and the gravity dial; results as a
printed shift ticket with coupons and a barcode; hazard-striped danger column.
Pending: the rest of the juice budget (drop overshoot, glass hit-stop), audio
(section 9), a reduced-motion switch, and a title screen.

---

## 9. Audio

Diegetic only. Compressor hum (loop), latch clack, shelf slide, glass shatter,
can pop, coin chime, walkout buzzer. No music. Customer barks are recorded via
ElevenLabs: three lines per archetype, 15 files total, under 400 KB.

Mix: hum −24 dB, effects −12 dB, barks −10 dB. Duck the hum 6 dB during the
warning so the tick is the loudest thing on screen.

**Day 5 status (v1.0.5).** Shipped as pure WebAudio synthesis, no files: pickup
blip, drop thud, refused-drop thump, flip whoosh (filtered noise), glass shatter
(noise burst + ping), two-tone serve chime that rises with combo, walkout buzz,
charge-empty saw, upgrade and shift-end tones. `M` mutes (HUD shows SOUND OFF,
`?mute=1` at load).

Mix, measured through an analyser on the master bus: two detuned sawtooths at
55 Hz through a 210 Hz low-pass, bed at 0.013 linear (about −37 dBFS) before the
master; it ducks to 0.3× inside the three-second warning and returns after the
flip. Everything runs into a 6:1 compressor (threshold −18 dB) and a 3.5× master;
a four-serve burst peaks at **0.59** and a single effect sits well under 0.2, so
nothing clips. Audio suspends when the tab is hidden.

**Customer barks are cut.** The plan called for fifteen ElevenLabs lines, but no
text-to-speech credential exists in this environment. Shipping a downloaded voice
or a fake vocal for the sake of the checklist would be worse than a clean diegetic
mix, so the barks are out and this line stays honest.

---

## 10. Technical plan

**Stack.** Static files. `index.html` + ES modules in `src/`. No framework, no
bundler, no build step. Canvas 2D at a fixed 960 × 600 logical resolution, scaled
to the viewport, `devicePixelRatio` capped at 2.

**Modules.** `state.js` (data), `rules.js` (pure functions: flip step, charge,
cracks, combo, scoring), `render.js`, `input.js`, `audio.js`, `content.js`
(JSON tables), `main.js` (loop, fixed 60 Hz accumulator).

**Rules are pure and tested.** `node --test` covers: cellular flip step, strap
charge drain/refill, crack placement, walkout-on-crack, combo chain and reset,
score rounding, shift end conditions.

**Persistence.** `localStorage` holds stars and upgrades only. No accounts.

**Budgets.** First frame < 1 s on a cold cache; total < 5 MB; audio < 500 KB;
fonts < 60 KB; zero network requests after load; frame < 4 ms on integrated
graphics at 1280 × 720; no allocation in the hot loop.

**Determinism.** Customer spawns use a seeded RNG stored per shift so a run can
be replayed from its seed for debugging.

---

## 11. Eight days

| Day | Build | Gate |
|---|---|---|
| 1 | M2 charge, M4 cracks, M6 combo in the grey box; rules tests | All three mechanics playable |
| 2 | Shift 1–3 content, results, upgrades | **Playtest gate** (section 12) |
| 3 | Polish the loop; fix what day 2 found; balance | Stranger test passes |
| 4 | Art pass: palette, type, machine, items, cracks, particles | Screenshots at three widths | (done early on day 3, v1.0.3) |
| 5 | Audio, barks, juice, reduced motion | Sound on, 60 fps |
| 6 | Shifts 4–8, upgrades, stars, persistence | Full run end to end |
| 7 | Page, tagline, cover, 30 s video, submit to sim + ElevenLabs + fal | Live and submitted |
| 8 | Buffer: only fixes found by a fresh player | No new features |

---

## 12. Acceptance criteria

Measurable, checked before the page goes live.

| # | Criterion | Bar |
|---|---|---|
| 1 | Non-gamer serves within 60 s untaught | 2 of 3 |
| 2 | Non-gamer straps a row before the first flip | 2 of 3 |
| 3 | Any tester calls the flip "random" | 0 of 3 |
| 4 | Veteran names a charge or crack decision from a later shift | yes |
| 5 | Dangerous flips and one delivery per shift | 2+ and 1 in shifts 1–3; 3+ from shift 4 |
| 6 | Frame time on integrated graphics | ≤ 16.7 ms p99 |
| 7 | Cold load to first frame | < 1 s |
| 8 | Console errors, failed requests | 0, 0 |
| 9 | Keyboard-only run of one shift | completes |
| 10 | Reduced-motion run | no shake, no particles |
| 11 | Contrast of text and non-text UI | ≥ 4.5:1, ≥ 3:1 |
| 12 | Bundle | < 5 MB |

---

## 13. Decision log

**D1 — The v0 grey box showed gravity was decorative.** Scripted telemetry: a
competent player lost 0–1 items per shift and scored 31–42 coins; strapping the
two valuable shelves removed almost all risk. Ruling: M3 and M4 exist to make the
flip cost something.

**D2 — Strap charge beats free toggles.** Panel vote 2–1 for a shared charge, and
the telemetry supports it: free toggles are set-and-forget. Ruling: M3.

**D3 — Falling cracks the slot and can cost a customer.** Adopted from the
"scarred slot" proposal; it converts a small money loss into a layout loss and a
life, which is the missing consequence. Ruling: M4.

**D4 — Combo adopted.** Highest vote-getter (3 of 3 ballots), 0.5 days, gives the
score a ceiling and rewards the skill the game already tests. Ruling: M6.

**D5 — Rejected: dynamic demand, crowd pressure, hand-occupied straps,
drop-height tips, shelf durability, static shatter, capacitor brake, emergency
re-anchor, volatile stock.** Each adds noise, a gotcha, or a second system where
one decision would do. Volatile stock drew two vetoes.

**D6 — Gravity acceleration folded into the shift curve** instead of being a
mechanic: it is pacing, not a decision.

**D7 — Economy is score-only inside a shift; upgrades happen between shifts.**
Panel unanimous (3–0). Mid-shift shopping breaks the 45-second loop.

**D8 — Art direction is 1970s industrial, not neon.** All five critiques
independently rejected neon/cyberpunk. Palette fixed in section 8.

**D9 — Cut the 30-second flip assumption.** A 60 s shift with 30 s flips has one
dangerous flip. Ruling: 15–25 s intervals for 60–90 s shifts.

**D10 — One crack-walkout per flip.** Day-1 testing showed a single unstrapped
flip could take all three lives before a new player had learned the rule. Capped
at one walkout per flip; the cracks still land on every fallen item. (v1.0.1)

**D11 — The flip charges the clamp, not just time.** Continuous drain alone was
gameable: strapping 0.1 s before a flip cost almost nothing. A row now spends 25
charge at the flip, which makes the budget a real constraint. (v1.0.1)

**D12 — Delivery on rest flips.** Measuring the day-1 build showed the shelves
emptying by mid-shift, which removed the thing the gravity threatens. Down flips
now deliver two items. (v1.0.1)

**D13 — Stars are coin bars, not served counts.** The v1.0.0 table set the win bar
in customers served, which the day-2 sim showed to be trivially low. Shifts 1–3
now use measured coin bars (14/30/42, 12/28/40, 16/32/46), provisional
until the playtest and 3 stars also
requires a clean shift. (v1.0.2)

**D16 — Cracks refuse drops, not slides.** Blocking creep at a cracked slot
dead-ended each row after one fall per direction, which killed the pressure by
mid-shift. Cracks now stop the player and the delivery from placing stock, while
creep carries stock across them. (v1.0.3)

**D15 — The pace rule was arithmetically wrong.** With a four-beat cycle (two
rests) a 45–55 s shift at 11–12 s contains three flips, so two are dangerous, not
three. Measured on shifts 1–3. The rule is now "two dangerous flips and one
delivery per shift, three or more from 60 s", and criterion 5 matches. (v1.0.2)

**D14 — The forecast upgrade is cut.** The dial already shows the next direction,
so an upgrade that reveals it adds nothing. Replaced by Combo Relay. Five
upgrades ship. (v1.0.2)

**Panel process.** Five model endpoints (gpt-oss-120b, qwen3.8-27b, gpt-oss-20b,
gemini-3.5-flash, gemini-3.6-flash) across eight rounds: generation, scoring, red
team, playtest simulation, head-to-head, originality audit, critique, and
adjudication. Forty-one outputs. Gemini key A is quota-exhausted and MiniMax
rejects its key, so the panel is five endpoints, not eight.

**D17 — The score measured attendance, not skill.** Simulated play across ten
seeds showed every shift landing at ~35 coins and 2 stars: shift 3 paid *more*
than shift 1 because it is longer and spawns faster, so thresholds were flat
while opportunity was not. Bars are now per-shift and scaled to opportunity
(18/28/36, 32/52/64, 42/70/84). (v1.0.6)

**D18 — Stock, not time, is the resource.** Serving was free and unlimited
because nothing ever left the shelf. Restock now falls 3 → 2 → 1 per delivery,
and 72 % of customers ask for something actually on the board, so scarcity bites
without becoming a dice roll. (v1.0.6)

**D19 — Catching is priced by value, not flat.** At a flat 12 the catch simply
replaced the strap: the bot caught everything and never cracked a slot. Pricing
it at `6 + 3 × value` keeps the strap as the plan and the catch as the emergency.
Measured: catches 34 → 25, cracks 0 → 1 per 30 shifts. (v1.0.6)

**D20 — Combo was dead code.** The window was 4 s and customers spawn every 6 s,
so no chain past two was possible and the multiplier never exceeded ×1.2. Window
is 6 s; chains of five (×2.0) now occur in every measured shift. (v1.0.6)

**D21 — Personality is the cheapest memorable thing.** A jam judge sees a
competent grey machine and forgets it. The same machine with opinions is
retellable in one sentence. The shift log costs no assets, no TTS and no
external requests, teaches the mechanics by commenting on them, and gives the
demo its voice inside the first ten seconds. (v1.0.7)

**D22 — The motif replaces the flip blip.** A single 0.16 s sine per flip is
sound, not music. Four notes on a fixed figure (0-7-3-10) give the flip an
identity, and dropping it to 147 Hz in overdrive signals the speed change
without a new asset. (v1.0.7)

**D27 — The game is drawn in 3D, not illustrated in 2D.** The scene is a
hand-rolled perspective renderer: one camera at z = 900, a projection `s = fov /
(camZ - z)`, and a `box3` primitive that paints a top face, one side face and a
front face in three shades of one colour. No library, no shader, no network; it
is 60 lines and it runs at 16.67 ms. The cabinet gains a cavity, shelves with
depth, a glass with two reflection bands, a hazard skirt and a service tray; the
stock becomes prisms standing on those shelves with contact shadows; the queue
becomes three lit niches behind a counter. Gameplay never leaves the z = 0
plane, so physics and hit-testing are unchanged: the pointer is inverse-
projected once and everything downstream keeps working in world units. (v1.1.0)

**D28 — Reference, not imitation.** *Arcade Paradise* earns its loop by making
the player do the chore before the reward and then letting the space visibly
grow; *Supermarket Simulator* makes every sale a visible step and keeps the
routine legible in low-poly 3D. Both lessons are applied as structure, not as
art: the bench sells fittings that change the machine you look at, and the
camera holds a lit, readable diorama so a stranger understands the scene in one
glance. Nothing is copied — the palette, type and voice remain this game's.
(v1.1.0)

**D29 — Teach in the machine's voice, once.** A first-time player gets three
lines in the shift log at 1.2 s, 6.5 s and 12.5 s — drag to serve, strap with
1/2/3, click a falling product. They fire only when `SAVE.runs === 0`, so they
never repeat, and they use the same deadpan register as everything else instead
of a modal tutorial. (v1.1.0)

**D25 — The panel is a document, not a dashboard.** The first service panel was a
dark rectangle with underlined tabs, a wide-tracked wordmark and a yellow CTA —
indistinguishable from any indie menu. It is now the machine's own work order: a
sheet of cream thermal paper clipped inside the service bay, numbered index tabs,
dotted leaders, rubber stamps, punch holes and a perforated bottom edge. The
language is the run report's, so the two surfaces rhyme instead of competing,
and the panel is legible as *this* game's paperwork. Ink on paper measures
14.19:1; the secondary grey 6.06:1; the oxide accent 6.01:1. (v1.0.9)

**D26 — The machine is lit.** Its interior was `#1D2021`, one step from the room,
so it read as a wireframe. It is now `#22282A` with a warm wash falling from the
top of the cabinet and a contact shadow under the base: the same drawing, read as
an object. (v1.0.9)

**D23 — Structure beats a longer single screen.** A judge who sees one canvas
reads a demo; one who sees PLAY / BENCH / LEDGER / CONFIG reads a game. The
panel is the kiosk's own maintenance interface, so the structure costs no new
identity. Tabs are real buttons with a roving tabindex, arrow-key support and a
visible focus ring, which a canvas menu could not have. (v1.0.8)

**D24 — Progression must be earned and visible.** Scrip is the coins you already
collect, banked at the end of a run and spent on permanent fittings; nothing is
granted. The PLAY sidebar always names the cheapest fitting you are missing and
how close your wallet is, so the next goal is never a mystery. (v1.0.8)

**D30 — The bars were placed on a player who never misreads.** The first
measurement bot picked the right product and the right customer every time and
clicked the item's centre: a slow hand with perfect eyes, which is not the player
who loses. Re-measured with a misgrab rate (a grab that lands on a neighbouring
slot), imprecise aim, and a second population carrying the whole bench, a good
player reached 3★ in 1 of 14 shift-1 attempts and the veteran was barely ahead of
the novice. The bars were re-placed by rule on that distribution (140/185/205,
150/195/215, 175/225/255) and now produce 0★/1★/2★/3★ = 38/29/22/12 % for a new
player and 25/12/25/38 % with the bench fitted. Same pass: `endShift()` is
idempotent, because a natural end followed by a forced one paid the run twice.
(2026-12-10)

---

## 14. Tuning ranges (no version bump inside these)

| Constant | Range | Current |
|---|---|---|
| Flip interval | 8–25 s | 12 s (prototype), 15–25 s (final) |
| Warning | 2.5–4 s | 3 s |
| Charge capacity | 80–140 | 100 |
| Clamp cost per row per flip | 20–35 | 25 |
| Charge drain per row | 1–4 /s | 2 /s |
| Charge refill | 1.5–4 /s | 2.5 /s |
| Refill delay | 0.4–1.0 s | 0.6 s |
| Restock per rest flip | 1–3 | 2 |
| Empty lockout | 1–3 s | 2 s |
| Patience | 12–18 s | 14 s |
| Risk drain | 1.5–2.0× | 1.8× |
| Combo window | 3.5–6 s | 4 s |
| Combo steps | 1.0–2.0 | 1.0/1.2/1.4/1.6/1.8/2.0 |
| Crack penalty | slot + walkout | slot + walkout |

---

**D28 — A fitting you buy is a fitting you can see.** The bench sells six
fittings, and every one of them now changes the machine's body: heavy clamps put
a steel bar with bolts across each shelf front, the third rail adds a rail with
three stops on the right frame, fast charge adds a charge column on the left
frame that fills as the clamp charges, reinforced glass adds a wire grid and
corner brackets, the combo relay is a box on the header with a pulsing LED, and
night pay is a sticker on the glass. The reason is *Arcade Paradise*: its loop
lands because the space visibly grows. A purchase that only changes a number is
not a purchase, it is a menu. The fittings are drawn from `SAVE.owned ∪ G.owned`
so a run pick shows immediately and a bench buy shows on the next run.

**D29 — The camera is not locked off.** The aim drifts up to six pixels with the
pointer and breathes on a slow sine. Under an aim change near objects barely
move, so the cabinet holds still while the room slides behind it: the scene has
motion without the input mapping ever moving under the player's hand. Reduced
motion turns the drift off entirely.

## 15. Open questions

| # | Question | Decide by | Default if undecided |
|---|---|---|---|
| Q1 | Does the combo read as reward or clutter? | end of day 3 | keep, shrink the ticker |
| Q2 | Is catch-in-air in? | end of day 4 | cut |
| Q3 | Is the third rail an upgrade or baseline? | after the day-2 test | upgrade |

Anything not in this file is out of scope until it is.
