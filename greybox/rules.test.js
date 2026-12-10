const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./rules.js");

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
