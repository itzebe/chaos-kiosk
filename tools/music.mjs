#!/usr/bin/env node
// A score for the demo, synthesised offline in the same palette as the game:
// sine and triangle voices, one filtered noise, no samples and no licences.
//
//   node tools/music.mjs --seconds 55.8 --out /tmp/demo/music.wav
//
// 96 BPM in A minor, so a bar is 2.5 s and the 45 s of gameplay is exactly 18
// bars. Three sections: the title, the shift, the ticket. The end card holds one
// last chord and lets it ring. make-video.mjs ducks this under the game's own
// sounds, so it is a bed, not a soundtrack the game has to fight.

import { writeFileSync } from "node:fs";

export const SR = 44100;
const BPM = 96;
const BEAT = 60 / BPM;          // 0.625 s
const BAR = BEAT * 4;           // 2.5 s

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > -1 ? process.argv[i + 1] : d; };

// ---- the tune -------------------------------------------------------------
// Two bars per chord: Am, F, C, G, twice through, then Am to land on.
const PROG = [
  { bass: 55.00, pad: [110.00, 130.81, 164.81], bell: [440.00, 523.25, 659.26, 523.25] }, // Am
  { bass: 43.65, pad: [87.31, 110.00, 130.81], bell: [349.23, 440.00, 523.25, 440.00] }, // F
  { bass: 65.41, pad: [130.81, 164.81, 196.00], bell: [523.25, 659.26, 783.99, 659.26] }, // C
  { bass: 49.00, pad: [98.00, 123.47, 146.83], bell: [392.00, 493.88, 587.33, 493.88] }, // G
];
const ORDER = [0, 1, 2, 3, 0, 1, 2, 3, 0];   // 9 chords x 2 bars = 18 bars

// ---- voices ---------------------------------------------------------------
const env = (t, a, d, s, r, dur) => {
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * (t - a) / d;
  if (t < dur - r) return s;
  return s * Math.max(0, (dur - t) / r);
};
const sine = (ph) => Math.sin(2 * Math.PI * ph);
const tri = (ph) => 2 / Math.PI * Math.asin(Math.sin(2 * Math.PI * ph));

// a one-pole lowpass, so nothing above the machine's own range is harsh
const pole = (fc) => { const a = Math.exp(-2 * Math.PI * fc / SR); return { a, z: 0, run(v) { this.z = v * (1 - this.a) + this.z * this.a; return this.z; } }; };

const write = (buf, t0, dur, fn) => {
  const i0 = Math.round(t0 * SR), n = Math.round(dur * SR);
  for (let i = 0; i < n; i++) {
    const j = i0 + i;
    if (j < 0 || j >= buf.length) continue;
    buf[j] += fn(i / SR, i);
  }
};

export function renderScore({ seconds, gameStart = 2.0, gameEnd = 47.0, ticketEnd = 52.6 }) {
  const N = Math.round(seconds * SR);
  const out = new Float32Array(N);
  const bellBus = new Float32Array(N);

  // pad: two detuned triangles a chord, slow in and out, very low
  const pad = (t0, dur, freqs, gain) => {
    for (const f of freqs) {
      const lp = pole(900);
      write(out, t0, dur, (t) => {
        const e = env(t, 0.9, 0.4, 0.85, 1.4, dur);
        const v = tri((f * 0.997) * t) + tri((f * 1.003) * t);
        return lp.run(v) * e * gain;
      });
    }
  };

  // bass: a soft square on the root, short, with the octave on the third beat
  const bass = (t0, dur, f, gain) => {
    const lp = pole(700);
    write(out, t0, dur, (t) => {
      const e = env(t, 0.006, 0.18, 0.55, 0.10, dur);
      const v = Math.tanh(2.2 * sine(f * t)) + 0.30 * sine(2 * f * t);
      return lp.run(v) * e * gain;
    });
  };

  // bell: two partials, a fast decay, sent to the delay bus
  const bell = (t0, f, gain) => {
    write(bellBus, t0, 1.6, (t) => {
      const e = Math.exp(-t / 0.32);
      return (sine(f * t) + 0.28 * sine(f * 2.76 * t)) * e * gain;
    });
  };

  // thump: the machine settling, 70 Hz down to 42
  const thump = (t0, gain) => {
    write(out, t0, 0.22, (t) => {
      const f = 70 - 28 * Math.min(1, t / 0.16);
      return sine(f * t) * Math.exp(-t / 0.07) * gain;
    });
  };

  // chuff: a puff of air, band-limited noise
  const chuff = (t0, gain) => {
    const hp = pole(2400), lp = pole(600);
    let seed = 12345;
    write(out, t0, 0.12, (t) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const n = (seed / 0x3fffffff) - 1;
      const v = n - hp.run(n);
      return lp.run(v) * Math.exp(-t / 0.035) * gain;
    });
  };

  // tick: a relay closing
  const tick = (t0, gain) => {
    const hp = pole(5000);
    let seed = 777;
    write(out, t0, 0.02, (t) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const n = (seed / 0x3fffffff) - 1;
      return (n - hp.run(n)) * Math.exp(-t / 0.004) * gain;
    });
  };

  // ---- the title: one chord, one bell, no clock
  pad(0.05, gameStart + 0.3, PROG[0].pad, 0.020);
  bell(0.45, PROG[0].bell[0], 0.050);
  thump(0.10, 0.06);

  // ---- the shift: 18 bars, from the first frame of play
  const bars = Math.round((gameEnd - gameStart) / BAR);
  for (let b = 0; b < bars; b++) {
    const t = gameStart + b * BAR;
    const chord = PROG[ORDER[Math.floor(b / 2) % ORDER.length]];
    const pair = Math.floor(b / 2);          // one motif per two bars

    if (b % 2 === 0) pad(t, BAR * 2 + 0.4, chord.pad, 0.021);

    for (const beat of [0, 0.75, 1.5, 2, 3, 3.5]) {
      const oct = beat === 3 ? 2 : 1;
      bass(t + beat * BEAT, BEAT * 0.55, chord.bass * oct, 0.048);
    }

    thump(t, 0.055);
    thump(t + 2 * BEAT, 0.040);
    chuff(t, 0.020);
    if (b % 2 === 1) chuff(t + 2.5 * BEAT, 0.015);

    if (b % 4 !== 3) for (const beat of [0.5, 1.5, 2.5, 3.5]) tick(t + beat * BEAT, 0.006);

    const hits = b % 2 === 0 ? [0, 2.5, 4, 6.5] : [1.5, 3, 5, 7];
    hits.forEach((beat, i) => {
      const note = chord.bell[(i + pair) % 4];
      bell(t + beat * BEAT, note, 0.046);
    });
  }

  // ---- the ticket: the clock stops, the chord holds, the bell answers
  const settle = PROG[ORDER[Math.floor((bars - 1) / 2) % ORDER.length]];
  pad(gameEnd - 0.2, ticketEnd - gameEnd + 1.4, settle.pad, 0.019);
  bass(gameEnd, 1.4, settle.bass, 0.045);
  bell(gameEnd + 0.1, settle.bell[0], 0.045);
  bell(gameEnd + 1.25, settle.bell[2], 0.030);

  // ---- the end card: one last chord, left to ring
  pad(ticketEnd, seconds - ticketEnd + 0.2, PROG[0].pad, 0.020);
  bell(ticketEnd + 0.05, PROG[0].bell[0] * 2, 0.040);
  thump(ticketEnd, 0.05);

  // ---- the bell's own echo: an eighth note, twice, quieter each time
  const d = Math.round(BEAT / 2 * SR);
  for (let k = 1; k <= 3; k++) {
    const g = [0, 0.34, 0.16, 0.07][k];
    for (let i = 0; i < N; i++) {
      const j = i + d * k;
      if (j < N) out[j] += bellBus[i] * g;
    }
  }

  // ---- a room, three short delays, so the bells sit in a space
  for (const [ms, g] of [[17, 0.16], [23, 0.12], [29, 0.09]]) {
    const s = Math.round(ms / 1000 * SR);
    for (let i = s; i < N; i++) out[i] += out[i - s] * g;
  }

  // ---- soft clip and normalise; the mix scales it down from here
  let peak = 0;
  for (let i = 0; i < N; i++) { out[i] = Math.tanh(out[i] * 1.2); peak = Math.max(peak, Math.abs(out[i])); }
  const g = peak > 0 ? 0.5 / peak : 1;
  for (let i = 0; i < N; i++) out[i] *= g;
  return out;
}

export function writeWav(path, samples) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  writeFileSync(path, buf);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const seconds = Number(arg("seconds", 55.8));
  const out = resolve(arg("out", "/tmp/music.wav"));
  const score = renderScore({ seconds });
  writeWav(out, score);
  let peak = 0, sum = 0;
  for (const v of score) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  console.log(JSON.stringify({ out, seconds, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / score.length).toFixed(4) }));
}

import { resolve } from "node:path";
