#!/usr/bin/env node
// Read a session exported from the game (CONFIG > EXPORT, or the E key) and say
// what the session shows. Answers the questions a balance bot cannot: did the
// player understand the game, and where did they lose it?
//
//   node tools/session.mjs chaos-kiosk-ana-2026-12-10-18-04-11.csv [more.csv ...]
//
// The CSV comes from the page itself (window.__kiosk.csv()), so nothing has to be
// instrumented on the player's machine and nothing leaves it: the file is
// downloaded locally and handed to whoever is running the study.
//
// This cannot tell you whether a session was fun. It tells you whether the player
// was confused (long idle stretches, no straps, no catches), where the run died,
// and whether the walkouts were their fault.

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function analyse(file) {
  const rows = parseCsv(readFileSync(file, "utf8"));
  const head = rows.shift();
  const events = rows.filter(r => r.length >= head.length && r[0]).map(r => {
    let data = {};
    try { data = JSON.parse(r[4] || "{}"); } catch { /* keep it empty */ }
    return { participant: r[0], session: r[1], at: Number(r[2]) || 0, kind: r[3], data };
  });
  const summary = events.find(e => e.kind === "summary");
  const shifts = events.filter(e => e.kind === "shift_start");
  const serves = events.filter(e => e.kind === "serve");
  const walkouts = events.filter(e => e.kind === "walkout" || e.kind === "crack_walkout");
  const straps = events.filter(e => e.kind === "strap");
  const catches = events.filter(e => e.kind === "catch");
  const first = events.find(e => e.kind === "first_pickup");

  const span = events.length ? events[events.length - 1].at - events[0].at : 0;
  const gaps = [];
  for (let i = 1; i < events.length; i++) gaps.push(events[i].at - events[i - 1].at);
  gaps.sort((a, b) => b - a);

  return {
    file,
    participant: events[0]?.participant || "?",
    spanMs: span,
    minutes: +(span / 60000).toFixed(1),
    shifts: shifts.length,
    serves: serves.length,
    servesPerMin: span ? +((serves.length / span) * 60000).toFixed(1) : 0,
    walkouts: walkouts.length,
    unfairWalkouts: walkouts.filter(w => w.data && w.data.hadType === false).length,
    unknownWalkouts: walkouts.filter(w => !w.data || w.data.hadType === undefined).length,
    straps: straps.length,
    catches: catches.length,
    longestGapS: gaps.length ? +(gaps[0] / 1000).toFixed(1) : 0,
    firstPickupS: first ? +(first.at / 1000).toFixed(1) : null,
    ended: summary ? summary.data : null
  };
}

export function formatSession(s) {
  const flags = [];
  if (s.longestGapS > 20) flags.push("long idle stretch — confusion or a lost run");
  if (s.serves === 0) flags.push("never served anyone");
  if (s.straps === 0 && s.shifts > 0) flags.push("never strapped a row");
  if (s.unfairWalkouts > 0) flags.push(`${s.unfairWalkouts} walkout(s) the player could not prevent`);
  if (s.firstPickupS !== null && s.firstPickupS > 12) flags.push("slow to act on the first shift");
  if (!flags.length) flags.push("no comprehension red flags");

  const length = s.spanMs < 60000 ? `${(s.spanMs / 1000).toFixed(0)} s` : `${s.minutes} min`;
  const unknown = s.unknownWalkouts ? `, ${s.unknownWalkouts} unknown` : "";
  const lines = [`${s.participant}  ${s.file}`];
  lines.push(`  ${length} · ${s.shifts} shift(s) · ${s.serves} served (${s.servesPerMin}/min) · ` +
             `${s.walkouts} walkout(s) (${s.unfairWalkouts} unfair${unknown}) · ${s.straps} straps · ${s.catches} catches`);
  if (s.ended) {
    lines.push(`  ended at shift ${s.ended.shift} with $${s.ended.coins}, ${s.ended.stars} star(s), ` +
               `${s.ended.cracks} cracked slot(s), best combo ${s.ended.maxCombo}`);
  }
  lines.push("  " + flags.join("; "));
  return lines.join("\n");
}

export function formatPool(out) {
  const mean = k => (out.reduce((a, s) => a + s[k], 0) / out.length).toFixed(1);
  return `across ${out.length} sessions: ${mean("serves")} served, ${mean("walkouts")} walkouts ` +
         `(${mean("unfairWalkouts")} unfair), ${mean("straps")} straps, ${mean("longestGapS")}s longest gap\n` +
         "Read it as comprehension, not as fun: fun needs the players' own words.";
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error("usage: node tools/session.mjs <session.csv> [more.csv ...]");
    process.exit(2);
  }
  const out = files.map(analyse);
  for (const s of out) console.log(formatSession(s) + "\n");
  if (out.length > 1) console.log(formatPool(out));
}
