/*
 * Chaos Kiosk — pure rules. No DOM, no canvas, no globals beyond the export.
 * Loaded by the page with a plain <script> and by node:test with require().
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.KioskRules = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const COMBO_STEPS = [1, 1.2, 1.4, 1.6, 1.8, 2];
  const CAP = 100;
  const DRAIN = 2;         // per engaged row, per second
  const REFILL = 2.5;      // per second
  const REFILL_DELAY = 0.6;
  const EMPTY_LOCKOUT = 2; // seconds locked after the charge empties
  const MIN_ENGAGE = 10;
  const CLAMP_COST = 25;   // charge spent by one row for one flip

  /**
   * One cellular step for a single shelf row.
   * row:     array of 4 (item | null), index 0 = left
   * dir:     -1 left, +1 right
   * blocked: array of 4 booleans, cracked slots cannot receive items
   * returns { row, fell, fellFrom, moves }
   */
  function creepRow(row, dir, blocked) {
    const next = row.slice();
    const block = blocked || [false, false, false, false];
    const edge = dir === -1 ? 0 : 3;
    const fell = next[edge] || null;
    const fellFrom = edge;
    if (fell) next[edge] = null;

    const moves = [];
    const order = dir === -1 ? [1, 2, 3] : [2, 1, 0];
    for (const c of order) {
      const it = next[c];
      if (!it) continue;
      const tc = c + dir;
      if (tc < 0 || tc > 3) continue;
      if (next[tc] || block[tc]) continue;
      next[tc] = it;
      next[c] = null;
      moves.push({ item: it, from: c, to: tc });
    }
    return { row: next, fell, fellFrom, moves };
  }

  /**
   * st: { charge, delay, lock }
   * engaged: number of rows currently strapped
   */
  function chargeTick(st, dt, engaged, opts) {
    const o = Object.assign(
      { cap: CAP, drain: DRAIN, refill: REFILL, delay: REFILL_DELAY, lockout: EMPTY_LOCKOUT },
      opts || {}
    );
    let charge = st.charge;
    let delay = st.delay;
    let lock = Math.max(0, st.lock - dt);

    if (engaged > 0 && lock <= 0) {
      charge -= o.drain * engaged * dt;
      delay = o.delay;
      if (charge <= 0) {
        charge = 0;
        lock = o.lockout;
      }
    } else if (delay > 0) {
      delay = Math.max(0, delay - dt);
    } else {
      charge = Math.min(o.cap, charge + o.refill * dt);
    }
    return { charge, delay, lock };
  }

  /**
   * Spend the clamp charge for the rows engaged at the moment of a flip.
   * A row that cannot pay pops open and is not protected by this flip.
   * returns { charge, strapped, fired, failed }
   */
  function armClamps(charge, strapped, cost) {
    const price = cost == null ? CLAMP_COST : cost;
    const out = strapped.slice();
    let left = charge;
    const fired = [], failed = [];
    for (let s = 0; s < out.length; s++) {
      if (!out[s]) continue;
      if (left >= price) { left -= price; fired.push(s); }
      else { out[s] = false; failed.push(s); }
    }
    return { charge: left, strapped: out, fired, failed };
  }

  function canEngage(st, engaged, max) {
    return st.lock <= 0 && engaged < max && st.charge >= MIN_ENGAGE;
  }

  /**
   * st: { count, window }
   * served / walkout: events this frame
   */
  function comboStep(st, dt, served, walkout, windowSec) {
    const win = windowSec == null ? 4 : windowSec;
    if (walkout) return { count: 0, window: 0 };
    if (served) return { count: Math.min(st.count + 1, COMBO_STEPS.length - 1), window: win };
    if (st.window <= 0) return { count: 0, window: 0 };
    const w = Math.max(0, st.window - dt);
    return w === 0 ? { count: 0, window: 0 } : { count: st.count, window: w };
  }

  function comboMultiplier(count) {
    return COMBO_STEPS[Math.min(Math.max(0, count), COMBO_STEPS.length - 1)];
  }

  function starsFor(coins, walkouts, cfg) {
    if (coins >= cfg.three && walkouts === 0) return 3;
    if (coins >= cfg.two) return 2;
    if (coins >= cfg.win) return 1;
    return 0;
  }

  function payout(value, patienceFrac, multiplier) {
    const p = Math.max(0, Math.min(1, patienceFrac));
    return Math.round(value * (0.5 + 0.5 * p) * multiplier);
  }

  return {
    creepRow,
    armClamps,
    chargeTick,
    canEngage,
    comboStep,
    comboMultiplier,
    starsFor,
    payout,
    COMBO_STEPS,
    CLAMP_COST,
    CAP,
    DRAIN,
    REFILL,
    REFILL_DELAY,
    EMPTY_LOCKOUT,
    MIN_ENGAGE
  };
});
