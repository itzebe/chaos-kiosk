# Design and process

The game is `greybox/`. This folder is the paper trail that came before it and
the record of how it was checked — the jam asks for both.

| File | What it is |
|---|---|
| [`chaos-kiosk/BLUEPRINT.md`](chaos-kiosk/BLUEPRINT.md) | The design before any code: loop, mechanics, difficulty curve, art direction, audio plan, schedule, and a decision log (D1–D16) that records what changed and why. |
| [`chaos-kiosk/DESIGN.md`](chaos-kiosk/DESIGN.md) | The visual system: palette, type, spacing, composition, and the rules the screens follow. |
| [`chaos-kiosk/GREYBOX.md`](chaos-kiosk/GREYBOX.md) | The playable grey box — every mechanic tested before any art. |
| [`chaos-kiosk/PLAYTEST.md`](chaos-kiosk/PLAYTEST.md) | The human session protocol, and how to run it with one command. |
| [`chaos-kiosk/SUBMISSION.md`](chaos-kiosk/SUBMISSION.md) | The jam submission copy: description, requirement check, AI process disclosure, credits. |
| [`screens/`](screens/) | Captures of the shipped build, used by the README. |

The tools that produce the numbers quoted in the README live in
[`tools/`](../tools/): `playbot.mjs` (balance), `perf.mjs` (frame cost),
`audio.mjs` (voices), `verify.mjs` (browser checks), `playtest.mjs` (human
sessions), `cards.mjs` + `demo.mjs` + `make-video.mjs` (the demo video).
`AGENTS.md` at the root explains how to run them and what each proves.
