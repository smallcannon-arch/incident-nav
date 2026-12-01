// 本機預覽用靜態伺服器（只聽 127.0.0.1）：node tests/serve.js [port]
"use strict";
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), port = +process.argv[2] || 8765;
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8" };
http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
  const f = path.join(root, path.normalize(p));
  if (!f.startsWith(root) || /[\\/](\.git|tests|node_modules)[\\/]/.test(f)) { s.writeHead(403); return s.end(); }
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); return s.end("404"); } s.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); s.end(b); });
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}/`));
