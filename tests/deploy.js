// 部署到 Cloudflare Pages（incident-nav.pages.dev）：node tests/deploy.js
// 只上傳網站檔案（index.html、assets、data），不上傳 tests、docs。部署前先跑 npm test。
"use strict";
const { execSync } = require("child_process");
const fs = require("fs"), path = require("path"), os = require("os");
const root = path.join(__dirname, "..");
execSync("node tests/run-all.js", { cwd: root, stdio: "inherit" });
const dist = fs.mkdtempSync(path.join(os.tmpdir(), "incident-nav-"));
for (const f of ["index.html", "assets", "data"]) fs.cpSync(path.join(root, f), path.join(dist, f), { recursive: true });
execSync(`npx --yes wrangler pages deploy "${dist}" --project-name incident-nav --branch main --commit-dirty=true`, { cwd: os.tmpdir(), stdio: "inherit" });
fs.rmSync(dist, { recursive: true, force: true });
