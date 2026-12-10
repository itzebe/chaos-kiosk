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

  /**
   * The bench: permanent fittings bought with scrip between runs.
   * Prices are in scrip; a run pays roughly 100-250.
   */
  const BENCH = {
    cap:    { price: 60,  name: "HEAVY CLAMPS",     desc: "+30 clamp charge" },
    combo:  { price: 80,  name: "COMBO RELAY",      desc: "combo window +1.5 s" },
    charge: { price: 100, name: "FAST CHARGE",      desc: "+60% clamp refill" },
    glass:  { price: 110, name: "REINFORCED GLASS", desc: "first crack ignored" },
    pay:    { price: 130, name: "NIGHT PAY",        desc: "+20% on every sale" },
    rail:   { price: 150, name: "THIRD RAIL",       desc: "strap three rows" }
  };

  function blankSave() {
    return { v: 1, wallet: 0, owned: [], best: [0, 0, 0], history: [], runs: 0, serves: 0, catches: 0, walkouts: 0 };
  }

  const int = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(n) || 0)));

  /** Accepts anything from storage and returns a save the game can trust. */
  function migrate(raw) {
    const out = blankSave();
    if (!raw || typeof raw !== "object") return out;
    out.wallet = int(raw.wallet, 0, 1e9);
    out.runs = int(raw.runs, 0, 1e9);
    out.serves = int(raw.serves, 0, 1e9);
    out.catches = int(raw.catches, 0, 1e9);
    out.walkouts = int(raw.walkouts, 0, 1e9);
    if (Array.isArray(raw.best)) {
      for (let i = 0; i < 3; i++) out.best[i] = int(raw.best[i], 0, 3);
    }
    if (Array.isArray(raw.owned)) {
      out.owned = [...new Set(raw.owned)].filter(k => Object.prototype.hasOwnProperty.call(BENCH, k));
    }
    if (Array.isArray(raw.history)) {
      out.history = raw.history.slice(0, 12).map(h => ({
        coins: int(h && h.coins, 0, 1e9),
        stars: [0, 1, 2].map(i => int(h && h.stars && h.stars[i], 0, 3))
      }));
    }
    return out;
  }

  function buy(save, key) {
    const item = BENCH[key];
    if (!item) return { ok: false, why: "unknown", save };
    if (save.owned.includes(key)) return { ok: false, why: "owned", save };
    if (save.wallet < item.price) return { ok: false, why: "funds", save };
    return {
      ok: true,
      why: "",
      save: Object.assign({}, save, { wallet: save.wallet - item.price, owned: save.owned.concat(key) })
    };
  }

  function earn(save, coins, stats) {
    const s = stats || {};
    const next = Object.assign({}, save, {
      wallet: save.wallet + int(coins, 0, 1e9),
      runs: save.runs + 1,
      serves: save.serves + int(s.serves, 0, 1e9),
      catches: save.catches + int(s.catches, 0, 1e9),
      walkouts: save.walkouts + int(s.walkouts, 0, 1e9)
    });
    next.best = save.best.slice();
    if (Array.isArray(s.best)) {
      for (let i = 0; i < 3; i++) next.best[i] = Math.max(next.best[i] || 0, int(s.best[i], 0, 3));
    }
    next.history = [{
      coins: int(coins, 0, 1e9),
      stars: [0, 1, 2].map(i => int(s.best && s.best[i], 0, 3))
    }].concat(save.history || []).slice(0, 12);
    return next;
  }

  function totalStars(save) {
    return (save.best || []).reduce((a, b) => a + b, 0);
  }

  /**
   * How much the delivery sends this flip: whatever is missing up to the
   * shift's fill line, no more than `cap` in one go. Never negative.
   */
  function fillCount(stocked, fill, cap) {
    return Math.min(cap, Math.max(0, int(fill, 0, 12) - int(stocked, 0, 12)));
  }

  /**
   * The type the next customer asks for. The queue asks for what the machine
   * can vend: with two or more kinds on the shelf the pick is always one of
   * them, so a customer is never stranded by chance. A thin shelf falls back
   * to any type.
   */
  function askType(pool, inStock, rnd) {
    const r = typeof rnd === "number" ? rnd : Math.random();
    const stocked = Array.isArray(inStock) ? inStock.filter(t => pool.includes(t)) : [];
    const from = stocked.length >= 2 ? stocked : pool;
    return from[Math.min(from.length - 1, Math.floor(r * from.length))];
  }

  function payout(value, patienceFrac, multiplier) {
    const p = Math.max(0, Math.min(1, patienceFrac));
    return Math.round(value * (0.5 + 0.5 * p) * multiplier);
  }

  return {
    BENCH,
    blankSave,
    migrate,
    buy,
    earn,
    totalStars,
    creepRow,
    armClamps,
    chargeTick,
    canEngage,
    comboStep,
    comboMultiplier,
    starsFor,
    fillCount,
    askType,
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
