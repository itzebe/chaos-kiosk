#!/usr/bin/env node
// Assemble the demo video from the capture in tools/demo.mjs and the cards in
// tools/cards.mjs.
//
//   node tools/make-video.mjs --demo /tmp/demo --cards /tmp/demo/cards --out /tmp/chaos-kiosk.mp4
//
// Title card, then the captured gameplay with captions burned in, then the end
// card. The game's own soundtrack runs under all of it, offset past the title.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > -1 ? process.argv[i + 1] : d; };
const DEMO = resolve(arg("demo", "/tmp/demo"));
const CARDS = resolve(arg("cards", join(DEMO, "cards")));
const OUT = resolve(arg("out", "/tmp/chaos-kiosk.mp4"));
const WORK = join(DEMO, "build");
mkdirSync(WORK, { recursive: true });

const tl = JSON.parse(readFileSync(join(DEMO, "timeline.json"), "utf8"));
const FPS = tl.fps;
const TITLE = 3.2;
const ENDCARD = 5.6;
const GAME = tl.frames / FPS;
const TOTAL = TITLE + GAME + ENDCARD;

// captions live on the gameplay clock; the frame is a title card in front of it
const CAPTIONS = [
  { id: "turn", from: 3.0, to: 8.6 },
  { id: "strap", from: 8.6, to: 14.6 },
  { id: "catch", from: 15.0, to: 20.0 },
  { id: "report", from: 31.3, to: 34.6 },
  { id: "fittings", from: 34.6, to: 38.0 },
  { id: "faster", from: 46.4, to: 51.2 }
];

const run = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: ["ignore", "inherit", "inherit"] });
const V = ["-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-r", String(FPS), "-g", String(FPS * 2)];

// ---- 1. title card, held still, fading up from black
run([
  "-loop", "1", "-t", String(TITLE), "-i", join(CARDS, "title.png"),
  "-vf", `scale=1920:1080,fade=t=in:st=0:d=0.5,fade=t=out:st=${TITLE - 0.25}:d=0.25,format=yuv420p`,
  ...V, join(WORK, "a-title.mp4")
]);

// ---- 2. gameplay: 1728x1080 inside a 1920x1080 ink frame, captions over it
const capInputs = [];
const capFilters = [];
CAPTIONS.forEach((c, i) => {
  capInputs.push("-loop", "1", "-t", String(GAME), "-i", join(CARDS, `caption-${c.id}.png`));
  const prev = i === 0 ? "base" : `v${i}`;
  const out = `v${i + 1}`;
  capFilters.push(`[${prev}][${i + 1}:v]overlay=0:0:enable='between(t,${c.from},${c.to})'[${out}]`);
});
run([
  "-framerate", String(FPS), "-i", join(DEMO, "frames", "%05d.jpg"),
  ...capInputs,
  "-filter_complex",
  [
    "[0:v]scale=1728:1080:flags=lanczos,pad=1920:1080:96:0:0x0b0b0d,setsar=1[base]",
    ...capFilters,
    `[v${CAPTIONS.length}]fade=t=in:st=0:d=0.3,format=yuv420p[out]`
  ].join(";"),
  "-map", "[out]", ...V, join(WORK, "b-game.mp4")
]);

// ---- 3. end card
run([
  "-loop", "1", "-t", String(ENDCARD), "-i", join(CARDS, "end.png"),
  "-vf", `scale=1920:1080,fade=t=in:st=0:d=0.4,fade=t=out:st=${ENDCARD - 0.6}:d=0.6,format=yuv420p`,
  ...V, join(WORK, "c-end.mp4")
]);

// ---- 4. join them
writeFileSync(join(WORK, "list.txt"), ["a-title.mp4", "b-game.mp4", "c-end.mp4"].map(f => `file '${join(WORK, f)}'`).join("\n"));
run(["-f", "concat", "-safe", "0", "-i", join(WORK, "list.txt"), "-c", "copy", join(WORK, "silent.mp4")]);

// ---- 5. the soundtrack, pushed past the title card
const pad = Math.round(TITLE * 44100);
run([
  "-f", "lavfi", "-t", String(TITLE), "-i", "anullsrc=r=44100:cl=mono",
  "-i", join(DEMO, "audio.wav"),
  "-f", "lavfi", "-t", String(ENDCARD), "-i", "anullsrc=r=44100:cl=mono",
  "-filter_complex", "[0:a][1:a][2:a]concat=n=3:v=0:a=1,"
    + "dynaudnorm=f=300:g=5:p=0.85:m=8,"
    + "afade=t=out:st=" + (TOTAL - 1.2).toFixed(2) + ":d=1.2,"
    + "alimiter=limit=0.95,"
    + "loudnorm=I=-19:TP=-2:LRA=11[a]",
  "-map", "[a]", "-ar", "44100", "-ac", "1", join(WORK, "sound.wav")
]);

run(["-i", join(WORK, "silent.mp4"), "-i", join(WORK, "sound.wav"), "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", OUT]);

const probe = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate,channels,sample_rate", "-of", "json", OUT]).toString();
const info = JSON.parse(probe);
console.log(JSON.stringify({ out: OUT, seconds: +Number(info.format.duration).toFixed(2), mb: +(info.format.size / 1048576).toFixed(1), streams: info.streams }, null, 1));
