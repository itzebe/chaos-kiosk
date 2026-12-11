# Chaos Kiosk — day-two playtest kit

Goal: decide, with four people and forty minutes, whether this is a game or a
toy. Nothing here needs art. Run it before any visual work starts.

## Setup

1. Serve the repo root (`python3 -m http.server 12000`) and open the grey box on
   the tester's machine, full screen, sound on.
2. Prepare four links with participant codes and both conditions:

   | Code | Session A (slow) | Session B (fast) |
   |---|---|---|
   | P1 | `?blind=1&p=P1&flip=12` | `?blind=1&p=P1&flip=8` |
   | P2 | `?blind=1&p=P2&flip=12` | `?blind=1&p=P2&flip=8` |
   | P3 | `?blind=1&p=P3&flip=12` | `?blind=1&p=P3&flip=8` |
   | V1 (veteran) | `?blind=1&p=V1&flip=12` | `?blind=1&p=V1&flip=8` |

   Counterbalance the order: P1 and V1 play A then B; P2 and P3 play B then A.
   `?blind=1` removes the start card, so the first five seconds are the real test.
3. Observer sits behind and to the side. No second screen, no hints, no pointing.
4. Record the whole session if the tester agrees; otherwise take notes live.

## Script (say exactly this, nothing more)

> "This is a three-round game, about three minutes. Play it however you like. I
> won't answer questions while you play. Afterwards I'll ask you three things."

Then start the timer. Do not explain the straps. Do not explain the gravity.
If they ask what to do: "What do you think you should do?" Then silence.

After two minutes or the results screen:

1. "What is this game about?"
2. "What did you do differently the second time?"
3. "Would you play another round? Why?"

## Observer sheet (one per participant per condition)

| Field | A | B |
|---|---|---|
| Start time | | |
| Time to first pickup (s) | | |
| Time to first serve (s) | | |
| First action: drag / click latch / random click | | |
| Strapped a row before flip 1 (Y/N) | | |
| Time to first strap (s) | | |
| Flips seen | | |
| Items lost | | |
| Walkouts | | |
| Shift finished or ended early (time) | | |
| Shifts reached (1–3) | | |
| Upgrade chosen | | |
| Where they looked first (dial / shelves / customers) | | |
| First confusion (timestamp + what) | | |
| Quotes | | |
| Wanted another round (Y/N) | | |

Press `E` on the results screen to export the session log. It downloads
`chaos-kiosk-<code>-<timestamp>.csv` with every event and a summary row. Keep the
files in `design/chaos-kiosk/sessions/`.

## Scoring table

Score each participant after both conditions. Pass = 2 of 3 non-gamers unless
stated otherwise.

| # | Measure | Pass bar | P1 | P2 | P3 | V1 |
|---|---|---|---|---|---|---|
| 1 | Serves a customer within 60 s, untaught | 2 of 3 | | | | |
| 2 | Straps a row before the first flip, unprompted | 2 of 3 | | | | |
| 3 | Calls the flip "random" or "unfair" | 0 of 3 | | | | |
| 4 | Explains the game correctly in one sentence | 2 of 3 | | | | |
| 5 | Names a decision that changed between rounds | veteran only | | | | |
| 6 | Wants another round | 2 of 3 | | | | |
| 7 | Walkouts in the first shift | ≤ 1 for 2 of 3 | | | | |

Condition comparison (same participant, A vs B):

| Question | A (12 s) | B (8 s) |
|---|---|---|
| Served | | |
| Items lost | | |
| Walkouts | | |
| Understood the warning? | | |
| Felt frantic / bored / right | | |

## What the results mean

| Pattern | Diagnosis | Change before art |
|---|---|---|
| Few reach a serve in 60 s | Onboarding or drag target is wrong | Bigger hit areas, cursor already added; consider auto-pickup on click, and make the first customer want the item nearest the glass |
| Nobody straps unprompted | The red column is not reading as danger | Strengthen the red column, add a one-frame flash at the first flip, or make the first flip cost a cheap item next to the label |
| Anyone says "random" | Telegraph is too weak | Longer warning (4 s), a countdown on the dial, and a preview arrow along the shelf |
| Veterans call it shallow | Depth is cosmetic | Make straps per-shelf a scarce choice (cap 1) and add the forecast upgrade before content |
| Everyone finishes with items left and no pressure | Pace too slow | Ship 8 s flips; the real game should target 3–4 dangerous flips per shift |
| Everyone loses everything | Pace too fast or straps too weak | 12 s flips, cap 2; add restock between segments |
| B is clearly more fun and not more confusing | Pace found | Use 8 s as the default and re-run once to confirm |

## What the scripted runs showed (v1.0.6)

Ten seeds × three shifts, a policy that serves every match, straps what is about
to fall and catches what it can:

| | catch off | catch on |
|---|---|---|
| avg coins / shift | 60.9 | 64.7 |
| cracks, 30 shifts | 2 | 1 |
| catches | 0 | 25 |
| longest combo | ×2.0 | ×2.0 |
| overdrive fired | 30/30 | 30/30 |

Before this pass every shift landed at ~35 coins and 2 stars, shift 3 paid more
than shift 1, and no combo past two was possible. The bot is near-perfect play
(instant serving, perfect aim), so its 7/7/6 three-star rate is a ceiling, not a
human expectation.

## Baseline numbers (v0, no humans, scripted policies)

> Re-measure after the day-1 rebuild (charge, cracks, combo). The bars in the
> scoring table do not change; the expected values do.

From a headless run of the grey box at 60 Hz, 45 s shift, one seed:

| Policy | Shift ends | Served | Items lost | Walkouts | Coins |
|---|---|---|---|---|---|
| Do nothing | 20.5 s (3 strikes) | 0 | 3 | 3 | 0 |
| Serve only, no straps | 45 s | 7–8 | 2–3 | 0–1 | 28–38 |
| Serve + strap two shelves | 45 s | 8–9 | 1–2 | 0 | 32–39 |

Day-1 rebuild (charge + cracks + combo + delivery), flip 12 s / 8 s:

| Policy | Served | Lost | Cracks | Walkouts | Clamp fails | Coins |
|---|---|---|---|---|---|---|
| Serve + strap two shelves, 12 s | 9 | 2 | 2 | 0 | 2 | 33 |
| Serve + strap two shelves, 8 s | 7 | 4 | 4 | 1 | 0 | 32 |

Read it as a floor and a ceiling: doing nothing ends the shift in 20 seconds;
competent play completes it with 7–8 customers served. If a human lands below the
"serve only" row, the problem is comprehension, not balance.

## Honest limits of this test

Three non-gamers and one veteran is directional evidence, not statistics. It can
kill a bad idea and catch a broken first minute; it cannot prove the game is fun
for an hour. That question needs the content pass.

## Calibration run, 10 December 2026 (second pass)

The star targets had been set by eye, then re-set once against a bot that aimed
perfectly. This pass fixed two holes in that method and re-placed the bars.

**What was wrong with the first bot.** It never misread the screen: it picked the
right product and the right customer every time and clicked the item's exact
centre. That models a player with perfect perception and a slow hand, which is
not the player who loses. It also played as a new player, while every returning
player has bench fittings, and nobody had checked what those do to the ladder.

**The player model now** (`tools/playbot.mjs`) adds two handicaps and one
population:

| Skill | Reaction | Drag | Wrong customer / row | Wrong product | Aim |
|---|---|---|---|---|---|
| slow | 700 ms | 1.15 s | 20% | 10% | ±10 px |
| average | 500 ms | 0.85 s | 13% | 6% | ±6 px |
| good | 320 ms | 0.66 s | 6% | 3% | ±4 px |
| fast | 180 ms | 0.42 s | 2% | 1% | ±2 px |

A *wrong product* is a grab that lands on a neighbouring slot in the same row —
the misread that costs a whole drag. `--save all` seeds `localStorage` with every
bench fitting before the page boots, so the same player can be measured as a
veteran. 14 shifts per cell as a novice, 10 as a veteran, pooled over two runs
(28 and 20 per cell).

**What it found.** The bars were too high at the top: a good player reached 3★ in
1 of 14 shift-1 attempts, and the *veteran* was only marginally better than the
novice because the old bars had been placed on a bot that never misread. The
cliff was real, not noise: coins are bimodal, because three walkouts end a shift
early, so a slow hand collapses rather than declines.

**The bars now** are placed by rule, not by eye: 1★ between the average player's
30th and 40th percentile, 2★ at the good player's median, 3★ at the good player's
80th percentile, and 3★ still requires a clean shift.

| Shift | 1★ | 2★ | 3★ |
|---|---|---|---|
| 01 | $140 | $185 | $205 |
| 02 | $150 | $195 | $215 |
| 03 | $175 | $225 | $255 |

**What that produces** (pooled over the three shifts, coins measured, stars
computed with the shipped `starsFor`):

| Population | 0★ | 1★ | 2★ | 3★ |
|---|---|---|---|---|
| novice, slow | 83% | 15% | 1% | 0% |
| novice, average | 38% | 38% | 19% | 5% |
| novice, good | 17% | 37% | 29% | 18% |
| novice, fast | 13% | 25% | 38% | 24% |
| veteran, pooled | 25% | 12% | 25% | 38% |

Fittings roughly triple the 3★ rate (12% → 38%) without making it automatic, and
speed alone does not beat accuracy: `fast` and `good` land within a few points of
each other, while `slow` almost never clears even 1★.

**Honest limits of this method.** It is still a model. The reaction times, error
rates and aim jitter are assumptions about people, not measurements of them. It
can show that a bar is reachable, that skill pays and that fittings pay; it
cannot show that a shift is *fun*, and it cannot tell whether a real player
misreads the screen the way this bot does.

## Recording a human session

The game logs its own events and exports them, so a session can be read back
without instrumenting the player's machine. One command runs the whole session:

```bash
node tools/playtest.mjs --players ana,ben,cam
```

It serves `greybox/`, prints one link per player (the `?p=` name tags every row),
and watches `playtests/`. Per player:

1. Open the link, click START RUN.
2. Play one run: three shifts, then the results card.
3. Press **E**, or CONFIG → SESSION LOG → EXPORT. The browser downloads
   `chaos-kiosk-<name>-<session>.csv`. Nothing is uploaded.
4. Move that file into `playtests/`.
5. Answer out loud: "what was confusing, and what was boring?"

The session is analysed within a second of the file landing: serves per minute,
walkouts and how many of them the shelf could have prevented, straps, catches,
the longest idle stretch, time to the first pickup, and where the run died.
Ctrl-C prints the pooled summary across players.

`playtests/` is gitignored. Those files are people, not fixtures.

The analyser flags comprehension, not taste: a long idle stretch, no straps in a
whole session, a walkout that was not the player's fault, or a slow first action.
Whether the session was fun still has to be asked in words.
