// A tiny static server for the dev tools. The game needs an http origin for
// localStorage; file:// has no usable storage, so the bots and the playtest
// runner serve greybox/ from here.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};

export async function startStaticServer(rootDir, { port = 0, host = "127.0.0.1" } = {}) {
  const root = resolve(rootDir);
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent((req.url || "/").split("?")[0])).replace(/^(\.\.[/\\])+/, "");
    const file = join(root, path === "/" ? "index.html" : path);
    if (!file.startsWith(root)) { res.writeHead(403).end("no"); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404).end("not found");
    }
  });
  await new Promise(r => server.listen(port, host, r));
  const actual = server.address().port;
  return {
    port: actual,
    origin: `http://${host}:${actual}`,
    url: path => `http://${host}:${actual}${path}`,
    close: () => new Promise(r => server.close(r))
  };
}
