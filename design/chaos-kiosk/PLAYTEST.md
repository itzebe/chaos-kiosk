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

## Calibration run, 10 December 2026 (after the supply fix)

The star targets had been set by eye. This pass replaced them with numbers taken
from a scripted player driving the real canvas.

Method: a bot dispatches real `pointerdown` / `pointerup` / `keydown` events at
canvas coordinates with a few pixels of jitter, pays a modelled reaction time and
drag time for every action, cannot act during a drag, and makes a mistake at a
stated rate (serve the wrong customer, strap the wrong row). Four skill levels:

| Skill | Reaction | Drag | Mistake rate |
|---|---|---|---|
| slow | 700 ms | 1.15 s | 20% |
| average | 500 ms | 0.85 s | 13% |
| good | 320 ms | 0.66 s | 6% |
| fast | 180 ms | 0.42 s | 2% |

24 shifts per skill level, full three-shift campaigns with both upgrades taken by
preference (third rail → heavier clamps → reinforced glass → fast charge → combo).

**What it found.** Before the fix, every walkout was a stock-out: the shelf held
0–6 items when the customer left, and `hadType` was false in 100% of sampled
walkouts. The player had no lever over stock, so strikes — and the three-strike
end — were partly a die roll. Two rules changed in response:

- every turn of the drum tops the shelf back up to a fill line (10 / 9 / 8 items,
  at most four a flip), instead of 1–3 items on the rest flip only;
- the queue asks for a kind the shelf can vend while two or more kinds remain.

**After the fix** (24 shifts per level, one draw):

| Skill | Shift 1 | Shift 2 | Shift 3 |
|---|---|---|---|
| slow | $80 | $90 | $165 |
| average | $146 | $201 | $194 |
| good | $208 | $212 | $237 |
| fast | $192 | $214 | $229 |

Walkouts after the fix are almost all *fair*: the wanted stock was on the shelf
and the player was too slow — 53 of 56 sampled, and 25 of 25 at the slow level.
Clean shifts (no walkout) are 3 of 18 at slow, 9 at average, 12 at fast and 14 at
good: the "no walkout" star is earned by playing well, not drawn.

Targets were then placed on the pooled distribution at roughly the 25th, 55th and
85th percentile, with 3★ also requiring a clean shift: **$130/$185/$210,
$135/$190/$215, $180/$230/$260**. 3★ lands at 21% / 33% / 12% of the shifts
measured here (and at 2–3 of 6 for the good level alone, per shift). That is the
intent: a run that is both profitable and clean should be earned, not automatic.

**Honest limits of this method.** The bot aims perfectly and never misreads the
UI; its only handicaps are reaction, travel time and a mistake rate. It is a model
of a player, not a player. It cannot say whether the game is *fun*, only whether
the bars sit where the code makes them reachable.

