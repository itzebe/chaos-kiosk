const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../greybox/rules.js");

const A = { id: "a" }, B = { id: "b" }, C = { id: "c" }, D = { id: "d" };
const N = [false, false, false, false];

test("creep left: edge item falls, the rest shift one slot", () => {
  const p = R.creepRow([A, B, C, D], -1, N);
  assert.equal(p.fell, A);
  assert.equal(p.fellFrom, 0);
  assert.deepEqual(p.row, [B, C, D, null]);
  assert.equal(p.moves.length, 3);
});

test("creep right: edge item falls, the rest shift one slot", () => {
  const p = R.creepRow([A, B, C, D], 1, N);
  assert.equal(p.fell, D);
  assert.deepEqual(p.row, [null, A, B, C]);
});

test("creep respects gaps: items do not leapfrog", () => {
  const p = R.creepRow([A, null, C, D], -1, N);
  assert.equal(p.fell, A);
  assert.deepEqual(p.row, [null, C, D, null]);
});

test("creep is blocked by a cracked slot", () => {
  const p = R.creepRow([null, null, A, B], -1, [false, true, false, false]);
  assert.equal(p.fell, null);
  assert.deepEqual(p.row, [null, null, A, B]);
  assert.equal(p.moves.length, 0);
});

test("creep never moves an item into an occupied slot", () => {
  const p = R.creepRow([A, B, C, D], 1, N);
  const dests = p.moves.map(m => m.to).sort();
  assert.deepEqual(dests, [1, 2, 3]);
});

test("charge drains at 2 per second per engaged row", () => {
  const s = R.chargeTick({ charge: 100, delay: 0, lock: 0 }, 1, 2);
  assert.equal(s.charge, 96);
  assert.equal(s.delay, R.REFILL_DELAY);
});

test("charge refills at 2.5 per second when nothing is engaged", () => {
  const s = R.chargeTick({ charge: 50, delay: 0, lock: 0 }, 1, 0);
  assert.equal(s.charge, 52.5);
});

test("refill waits for the delay before starting", () => {
  const s = R.chargeTick({ charge: 50, delay: 0.6, lock: 0 }, 0.6, 0);
  assert.equal(s.charge, 50);
  assert.equal(s.delay, 0);
});

test("charge never exceeds the cap and never goes negative", () => {
  assert.equal(R.chargeTick({ charge: 99, delay: 0, lock: 0 }, 5, 0).charge, 100);
  const empty = R.chargeTick({ charge: 1, delay: 0, lock: 0 }, 1, 1);
  assert.equal(empty.charge, 0);
  assert.equal(empty.lock, R.EMPTY_LOCKOUT);
});

test("a locked clamp cannot be engaged", () => {
  assert.equal(R.canEngage({ charge: 100, lock: 1 }, 0, 2), false);
  assert.equal(R.canEngage({ charge: 100, lock: 0 }, 2, 2), false);
  assert.equal(R.canEngage({ charge: 5, lock: 0 }, 0, 2), false);
  assert.equal(R.canEngage({ charge: 50, lock: 0 }, 1, 2), true);
});

test("combo climbs to 2.0 and caps", () => {
  let st = { count: 0, window: 0 };
  const seen = [];
  for (let i = 0; i < 8; i++) {
    seen.push(R.comboMultiplier(st.count));
    st = R.comboStep(st, 0, true, false);
  }
  assert.deepEqual(seen, [1, 1.2, 1.4, 1.6, 1.8, 2, 2, 2]);
});

test("combo resets when the window expires", () => {
  assert.deepEqual(R.comboStep({ count: 3, window: 1 }, 2, false, false), { count: 0, window: 0 });
});

test("combo survives inside the window", () => {
  const s = R.comboStep({ count: 3, window: 4 }, 1, false, false);
  assert.equal(s.count, 3);
  assert.equal(s.window, 3);
});

test("a walkout resets the combo immediately", () => {
  assert.deepEqual(R.comboStep({ count: 4, window: 3 }, 0, false, true), { count: 0, window: 0 });
});

test("payout scales with patience and multiplier, rounded", () => {
  assert.equal(R.payout(8, 1, 1), 8);
  assert.equal(R.payout(8, 0, 1), 4);
  assert.equal(R.payout(8, 1, 1.2), 10);
  assert.equal(R.payout(3, 0.5, 1.4), 3);
});

test("two engaged rows cost 25 each at the flip", () => {
  const a = R.armClamps(100, [true, true, false], 25);
  assert.equal(a.charge, 50);
  assert.deepEqual(a.fired, [0, 1]);
  assert.deepEqual(a.failed, []);
  assert.deepEqual(a.strapped, [true, true, false]);
});

test("a row that cannot pay pops and is not protected", () => {
  const a = R.armClamps(30, [true, true, false], 25);
  assert.equal(a.charge, 5);
  assert.deepEqual(a.fired, [0]);
  assert.deepEqual(a.failed, [1]);
  assert.deepEqual(a.strapped, [true, false, false]);
});

test("the delivery sends what is missing up to the fill line, never more than four", () => {
  assert.equal(R.fillCount(10, 10, 4), 0);
  assert.equal(R.fillCount(3, 10, 4), 4);
  assert.equal(R.fillCount(0, 8, 4), 4);
  assert.equal(R.fillCount(7, 9, 4), 2);
  assert.equal(R.fillCount(12, 8, 4), 0, "a shelf over its fill line is not emptied");
});

test("the queue asks for stock the machine can vend", () => {
  const pool = ["cola", "chips", "water", "tonic"];
  for (const r of [0, 0.2, 0.5, 0.8, 0.999]) {
    assert.ok(["water", "tonic"].includes(R.askType(pool, ["water", "tonic"], r)));
  }
});

test("a shelf with one kind left falls back to any kind", () => {
  const pool = ["cola", "chips", "water", "tonic"];
  const seen = new Set([0, 0.3, 0.6, 0.9].map(r => R.askType(pool, ["tonic"], r)));
  assert.ok(seen.size > 1, "a nearly empty shelf still sends people in for what is not there");
  for (const t of seen) assert.ok(pool.includes(t));
});

test("a single row is sustainable, two rows are a burst", () => {
  let charge = 100;
  let fired = 0;
  for (let flip = 0; flip < 4; flip++) {
    const a = R.armClamps(charge, [true, false, false], 25);
    charge = a.charge + 30; // one 12 s gap of refill
    fired += a.fired.length;
  }
  assert.equal(fired, 4);
});

test("payout clamps patience outside 0..1", () => {
  assert.equal(R.payout(8, 2, 1), 8);
  assert.equal(R.payout(8, -1, 1), 4);
});

test("stars: 3 needs the top bar and a clean shift", () => {
  const cfg = { win: 12, two: 24, three: 34 };
  assert.equal(R.starsFor(11, 0, cfg), 0);
  assert.equal(R.starsFor(12, 0, cfg), 1);
  assert.equal(R.starsFor(24, 2, cfg), 2);
  assert.equal(R.starsFor(34, 0, cfg), 3);
  assert.equal(R.starsFor(34, 1, cfg), 2);
});

test("the slot a fall vacates is not refilled by the same creep", () => {
  const blocked = [true, false, false, false];
  const p = R.creepRow([A, B, C, D], -1, blocked);
  assert.equal(p.fell, A);
  assert.deepEqual(p.row, [null, B, C, D]);
  assert.equal(p.moves.length, 0);
});

test("bench: a purchase spends scrip and records the fitting", () => {
  const save = Object.assign(R.blankSave(), { wallet: 300 });
  const r = R.buy(save, "cap");
  assert.equal(r.ok, true);
  assert.equal(r.save.wallet, 300 - R.BENCH.cap.price);
  assert.deepEqual(r.save.owned, ["cap"]);
  assert.equal(r.save.owned.length, 1);
});

test("bench: a purchase is refused without the scrip", () => {
  const save = Object.assign(R.blankSave(), { wallet: 10 });
  const r = R.buy(save, "rail");
  assert.equal(r.ok, false);
  assert.equal(r.why, "funds");
  assert.equal(r.save.wallet, 10);
  assert.deepEqual(r.save.owned, []);
});

test("bench: the same fitting cannot be bought twice", () => {
  const save = Object.assign(R.blankSave(), { wallet: 999, owned: ["cap"] });
  const r = R.buy(save, "cap");
  assert.equal(r.ok, false);
  assert.equal(r.why, "owned");
  assert.equal(r.save.wallet, 999);
});

test("bench: an unknown fitting is refused, not priced at zero", () => {
  const save = Object.assign(R.blankSave(), { wallet: 999 });
  const r = R.buy(save, "laser");
  assert.equal(r.ok, false);
  assert.equal(r.why, "unknown");
});

test("bench: every fitting has a name, a description and a positive price", () => {
  for (const [key, item] of Object.entries(R.BENCH)) {
    assert.ok(item.name && item.name.length > 2, key + " name");
    assert.ok(item.desc && item.desc.length > 2, key + " desc");
    assert.ok(item.price > 0, key + " price");
  }
});

test("earn: a run credits the wallet, the counters and the best stars", () => {
  const save = R.blankSave();
  const next = R.earn(save, 140, { serves: 21, catches: 4, walkouts: 1, best: [3, 2, 3] });
  assert.equal(next.wallet, 140);
  assert.equal(next.runs, 1);
  assert.equal(next.serves, 21);
  assert.equal(next.catches, 4);
  assert.equal(next.walkouts, 1);
  assert.deepEqual(next.best, [3, 2, 3]);
  assert.equal(R.totalStars(next), 8);
});

test("earn: best stars only ever go up", () => {
  const save = Object.assign(R.blankSave(), { best: [3, 3, 3] });
  const next = R.earn(save, 10, { best: [1, 0, 2] });
  assert.deepEqual(next.best, [3, 3, 3]);
});

test("earn: a negative or hostile payout cannot mint scrip", () => {
  const next = R.earn(R.blankSave(), -500, { serves: -3, catches: NaN, walkouts: "lots", best: [9, -1, 2] });
  assert.equal(next.wallet, 0);
  assert.equal(next.serves, 0);
  assert.equal(next.catches, 0);
  assert.equal(next.walkouts, 0);
  assert.deepEqual(next.best, [3, 0, 2]);
});

test("migrate: garbage in storage becomes a blank save, not a crash", () => {
  for (const junk of [null, undefined, 42, "nope", [], { wallet: "x" }, { owned: "cap" }]) {
    const s = R.migrate(junk);
    assert.equal(s.wallet, 0);
    assert.deepEqual(s.owned, []);
    assert.deepEqual(s.best, [0, 0, 0]);
  }
});

test("migrate: unknown fittings are dropped and duplicates collapse", () => {
  const s = R.migrate({ wallet: 500, owned: ["cap", "cap", "laser", "rail"], best: [3, 9, -2] });
  assert.deepEqual(s.owned, ["cap", "rail"]);
  assert.deepEqual(s.best, [3, 3, 0]);
  assert.equal(s.wallet, 500);
});

test("migrate: a round trip through JSON keeps the save intact", () => {
  const save = R.earn(R.blankSave(), 175, { serves: 9, catches: 2, walkouts: 0, best: [2, 3, 1] });
  const back = R.migrate(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(back, save);
});

test("history: each run is logged newest first and capped at twelve", () => {
  let save = R.blankSave();
  for (let i = 1; i <= 20; i++) save = R.earn(save, i * 10, { best: [1, 1, 1] });
  assert.equal(save.history.length, 12);
  assert.equal(save.history[0].coins, 200);
  assert.equal(save.history[11].coins, 90);
  assert.deepEqual(save.history[0].stars, [1, 1, 1]);
});

test("history: a hostile entry cannot smuggle bad numbers into the ledger", () => {
  const s = R.migrate({ history: [{ coins: -5, stars: [9, "x", 2] }, null, "nope", { coins: 12 }] });
  assert.equal(s.history.length, 4);
  assert.equal(s.history[0].coins, 0);
  assert.deepEqual(s.history[0].stars, [3, 0, 2]);
  assert.equal(s.history[1].coins, 0);
  assert.equal(s.history[3].coins, 12);
});
