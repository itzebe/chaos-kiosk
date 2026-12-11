#!/usr/bin/env node
// Deploy greybox/ to Vercel production, then prove the alias serves exactly
// those bytes. Dev-only; nothing here ships.
//
//   VERCEL_TOKEN=... node tools/deploy.mjs            # deploy and verify
//   VERCEL_TOKEN=... node tools/deploy.mjs --check    # verify only
//
// The project is NOT git-connected (`gitProviderOptions.createDeployments` is
// `disabled` on it), so merging to main deploys nothing. This script is the
// deploy path. It uploads the *contents* of greybox/ as the deployment root,
// which is why the game lives at /index.html and /greybox/index.html is a 404.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const TOKEN = process.env.VERCEL_TOKEN;
const TEAM = process.env.VERCEL_TEAM_ID || "team_YDYQYJAzEGUCpDAmQaUavowW";
const PROJECT = process.env.VERCEL_PROJECT_ID || "prj_MCQN04T8efxjcCu4v1opt9r0j0EW";
const SITE = process.env.SITE || "https://chaos-kiosk.vercel.app";
const BUILD = "greybox";

if (!TOKEN) {
  console.error("SKIP: VERCEL_TOKEN is not set. A deploy needs it; nothing was changed.");
  process.exit(2);
}

const sha = buf => createHash("sha256").update(buf).digest("hex");
const local = {
  "index.html": readFileSync(join(BUILD, "index.html")),
  "rules.js": readFileSync(join(BUILD, "rules.js")),
  "robots.txt": readFileSync(join(BUILD, "robots.txt")),
  "sitemap.xml": readFileSync(join(BUILD, "sitemap.xml")),
  // the repository's own llms.txt is the site's copy: one file, no drift
  "llms.txt": readFileSync("llms.txt")
};

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

async function api(path, init) {
  const res = await fetch("https://api.vercel.com" + path, {
    ...init,
    headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json", ...(init && init.headers) }
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${init?.method || "GET"} ${path} -> ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
  return body;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function liveHashes() {
  const get = async p => {
    const res = await fetch(SITE + p, { cache: "no-store" });
    return res.ok ? sha(Buffer.from(await res.arrayBuffer())) : null;
  };
  return {
    index: await get("/index.html"),
    rules: await get("/rules.js"),
    robots: await get("/robots.txt"),
    sitemap: await get("/sitemap.xml"),
    llms: await get("/llms.txt"),
    nested: await get("/greybox/index.html")
  };
}

async function deploy() {
  const files = walk(BUILD).map(p => ({
    file: relative(BUILD, p).split("\\").join("/"),
    data: readFileSync(p).toString("base64"),
    encoding: "base64"
  }));
  if (!files.some(f => f.file === "llms.txt")) {
    files.push({ file: "llms.txt", data: local["llms.txt"].toString("base64"), encoding: "base64" });
  }
  const dep = await api(`/v13/deployments?teamId=${TEAM}&forceNew=1`, {
    method: "POST",
    body: JSON.stringify({
      name: "chaos-kiosk",
      project: PROJECT,
      target: "production",
      files,
      projectSettings: { framework: null, outputDirectory: null, buildCommand: null, installCommand: null }
    })
  });
  console.log(`deployed ${dep.id} (${files.length} files) -> ${dep.url}`);
  for (let i = 0; i < 40; i++) {
    const d = await api(`/v13/deployments/${dep.id}?teamId=${TEAM}`);
    if (d.readyState === "READY") return dep.id;
    if (d.readyState === "ERROR" || d.readyState === "CANCELED") throw new Error("deployment " + d.readyState);
    await sleep(3000);
  }
  throw new Error("deployment did not become READY in 2 minutes");
}

async function verify() {
  const want = {
    index: sha(local["index.html"]),
    rules: sha(local["rules.js"]),
    robots: sha(local["robots.txt"]),
    sitemap: sha(local["sitemap.xml"]),
    llms: sha(local["llms.txt"])
  };
  for (let i = 0; i < 20; i++) {
    const got = await liveHashes();
    const same = Object.keys(want).every(k => got[k] === want[k]);
    if (same) {
      if (got.nested !== null) throw new Error("/greybox/index.html answers; the deployment root is not the build folder");
      const type = (await fetch(SITE + "/llms.txt", { cache: "no-store" })).headers.get("content-type") || "";
      if (!type.startsWith("text/plain")) throw new Error("/llms.txt is served as " + type + ", not text/plain");
      console.log("production serves the build byte for byte");
      for (const [name, file] of [["index", "/index.html"], ["rules", "/rules.js"], ["robots", "/robots.txt"], ["sitemap", "/sitemap.xml"], ["llms", "/llms.txt"]]) {
        console.log(`  ${file.padEnd(14)} ${want[name].slice(0, 16)}…  200`);
      }
      console.log(`  /llms.txt content-type  ${type}`);
      console.log("  /greybox/index.html  404  (expected: the build folder is the site root)");
      return;
    }
    await sleep(5000);
  }
  throw new Error("production does not serve this build yet (alias still on an older deployment)");
}

try {
  if (!process.argv.includes("--check")) await deploy();
  await verify();
} catch (err) {
  console.error("FAILED: " + err.message);
  process.exit(1);
}
