// npm test：期限測試（台北時區＋UTC-8，T16）＋資料與隱私檢查
"use strict";
const { spawnSync } = require("child_process");
const path = require("path");
let bad = 0;
for (const [label, file, env] of [
  ["期限 T1～T16（Asia/Taipei）", "deadline.test.js", { TZ: "Asia/Taipei" }],
  ["期限 T1～T16（America/Los_Angeles，T16）", "deadline.test.js", { TZ: "America/Los_Angeles" }],
  ["資料、用語、隱私檢查", "check.js", {}],
]) {
  console.log(`\n=== ${label}`);
  const r = spawnSync(process.execPath, [path.join(__dirname, file)], { stdio: "inherit", env: { ...process.env, ...env } });
  if (r.status !== 0) bad++;
}
console.log(bad ? `\n共 ${bad} 組不通過` : "\n全部通過");
process.exit(bad ? 1 : 0);
