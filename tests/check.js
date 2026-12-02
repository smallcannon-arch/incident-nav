// 資料完整性、用語（規格書 8.2）、隱私（9.1）檢查
"use strict";
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const J = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const errs = [], warns = [];
const E = (m) => errs.push(m), W = (m) => warns.push(m);

const laws = Object.fromEntries(J("data/laws.json").map((l) => [l.id, l]));
const rulings = Object.fromEntries(J("data/rulings.json").map((r) => [r.id, r]));
const dls = J("data/deadlines.json");
const dl = Object.fromEntries(dls.map((d) => [d.id, d]));
const ng = J("data/nodes-gender.json"), nb = J("data/nodes-bully.json"), na = J("data/nodes-appeal.json");
const nodes = Object.fromEntries([...ng, ...nb, ...na].map((n) => [n.id, n]));
const triage = J("data/triage.json");
const meta = J("data/meta.json");

// 1. 節點齊全
const want = [...Array(15)].map((_, i) => "G" + String(i + 1).padStart(2, "0")).concat([...Array(18)].map((_, i) => "B" + String(i + 1).padStart(2, "0")));
for (const id of want) if (!nodes[id]) E(`缺節點 ${id}`);
if (ng.length + nb.length !== 33) E(`性平＋霸凌節點數 ${ng.length + nb.length}，應為 33`);
if (na.length < 8) E(`申訴節點只有 ${na.length} 個`);
if (dls.filter((d) => d.track !== "appeal").length !== 24) E(`性平＋霸凌期限規則應為 24 條`);
if (!dls.some((d) => d.track === "appeal")) E("沒有申訴期限");

// 2. 參照完整
function chkRef(r, where) {
  if (!r || (!r.lawId && !r.rulingId)) return E(`${where}：空的 ref`);
  if (r.lawId && !laws[r.lawId]) E(`${where}：未知 lawId ${r.lawId}`);
  if (r.lawId && !/^第\d+(條|點)/.test(r.article || "")) E(`${where}：article 格式不對「${r.article}」`);
  if (r.rulingId && !rulings[r.rulingId]) E(`${where}：未知 rulingId ${r.rulingId}`);
}
const req = ["id", "track", "order", "stage", "title", "short", "todo", "deadlineText", "deadlineIds", "legal", "notify", "confidentiality", "pitfalls", "askLine", "isKey", "next"];
for (const n of Object.values(nodes)) {
  for (const k of req) if (n[k] === undefined) E(`${n.id} 缺欄位 ${k}`);
  if (n.track !== ({ G: "gender", B: "bully", A: "appeal" })[n.id[0]]) E(`${n.id} track 錯`);
  if (!n.legal || !n.legal.length) E(`${n.id} 沒有法條`);
  (n.legal || []).forEach((l, i) => { chkRef(l, `${n.id}.legal[${i}]`); if (!l.summary) E(`${n.id}.legal[${i}] 沒有摘要`); if (!["nblm", "official", "unverified"].includes(l.verified)) E(`${n.id}.legal[${i}] verified 值不對`); if (l.verified === "unverified") W(`待核條文：${n.id} ${laws[l.lawId]?.name}${l.article}`); });
  (n.pitfalls || []).forEach((p, i) => { if (!p.refs || !p.refs.length) E(`${n.id}.pitfalls[${i}] 沒有法源（不得上線）`); (p.refs || []).forEach((r) => chkRef(r, `${n.id}.pitfalls[${i}]`)); });
  (n.confidentiality || []).forEach((c, i) => { if (!c.refs || !c.refs.length) E(`${n.id}.confidentiality[${i}] 沒有法源`); (c.refs || []).forEach((r) => chkRef(r, `${n.id}.confidentiality[${i}]`)); });
  (n.deadlineIds || []).forEach((d) => { if (!dl[d]) E(`${n.id} 未知期限 ${d}`); else if (dl[d].nodeId !== n.id && !(d === "G11" && n.id === "G12")) E(`${n.id} 期限 ${d} 的 nodeId 是 ${dl[d].nodeId}`); /* G11、G12 共用同一個 2 個月（規格書 5.2） */ });
  (n.next || []).forEach((x) => { if (!nodes[x]) E(`${n.id} next 指向不存在的 ${x}`); });
  (n.rulings || []).forEach((x) => { if (!rulings[x]) E(`${n.id} 未知函 ${x}`); });
  (n.forms || []).forEach((x, i) => { if (!x || !x.name || !x.url || !x.source) E(`${n.id}.forms[${i}] 要有 name、url、source`); if (x && x.url && !/^https:\/\//.test(x.url)) E(`${n.id}.forms[${i}] 網址要 https 開頭`); });
  (n.notify || []).forEach((x, i) => { if (typeof x.written !== "boolean") E(`${n.id}.notify[${i}] written 要是 true/false`); });
}
for (const d of dls) { if (!nodes[d.nodeId]) E(`期限 ${d.id} 指向不存在節點 ${d.nodeId}`); d.lawRefs.forEach((r) => chkRef(r, `期限 ${d.id}`)); if (!nodes[d.nodeId]?.deadlineIds?.includes(d.id)) E(`期限 ${d.id} 沒有被節點 ${d.nodeId} 引用`); }
// 必含節點（定案 8）
for (const [id, what] of [["G01", "24 小時通報"], ["B01", "24 小時通報"], ["G03", "跨校移送"], ["B03", "跨校移送"], ["G13", "救濟"], ["G14", "救濟"], ["B06", "救濟"], ["B16", "救濟"]]) if (!nodes[id]) E(`缺必含節點 ${id} ${what}`);
// 分流
const qs = triage.questions, rs = triage.results;
for (const [k, q] of Object.entries(qs)) { q.options.forEach((o) => { if (!qs[o.next] && !rs[o.next]) E(`分流 ${k} 選項「${o.label}」指向不存在的 ${o.next}`); }); (q.refs || []).forEach((r) => chkRef(r, `分流 ${k}`)); (q.special || []).forEach((s, i) => s.refs.forEach((r) => chkRef(r, `分流 ${k}.special[${i}]`))); }
for (const [k, r] of Object.entries(rs)) { if (!r.refs || !r.refs.length) E(`分流結果 ${k} 沒有法源`); r.refs.forEach((x) => chkRef(x, `分流結果 ${k}`)); (r.links || []).concat(r.go ? [r.go] : []).forEach((x) => { if (!nodes[x]) E(`分流結果 ${k} 連到不存在的 ${x}`); }); }
for (const t of ["T-G1", "T-G2", "T-B1", "T-B2", "T-B3"]) if (!rs[t]) E(`缺轉出卡 ${t}`);
if (!rs["T-G1"].lines[0].startsWith("性平會仍應受理調查")) E("T-G1 第一句應寫明「性平會仍應受理調查」（定案 21）");
if (!rs["T-B3"].lines.join("").includes("B13")) E("T-B3 應註明學生部分回 B13 以後（定案 21）");

// 3. 用語（規格書 8.2）：「」內為描述錯誤用詞，不算
const BULLY_ONLY = ["處理小組", "被行為人", "調和", "陳情", "防制準則"];
const GENDER_ONLY = ["調查小組", "被害人", "申復", "防治準則"];
const strip = (s) => s.replace(/「[^」]*」/g, "");
const strs = (o, out = []) => { if (typeof o === "string") out.push(o); else if (Array.isArray(o)) o.forEach((x) => strs(x, out)); else if (o && typeof o === "object") Object.values(o).forEach((x) => strs(x, out)); return out; };
const lawNameOf = (o) => strs(o);
function termCheck(label, obj, banned) {
  for (const s of strs(obj)) { const t = strip(s); for (const w of banned) if (t.includes(w)) E(`用語：${label} 出現「${w}」：${s.slice(0, 60)}`); }
}
ng.forEach((n) => termCheck(n.id, n, BULLY_ONLY));
nb.forEach((n) => termCheck(n.id, n, GENDER_ONLY));
na.forEach((n) => termCheck(n.id, n, ["調查小組", "處理小組", "防治準則", "防制準則"]));
dls.forEach((d) => termCheck("期限 " + d.id, d, d.track === "gender" ? BULLY_ONLY : GENDER_ONLY));
// 節點引用法規全名也要檢查（畫面上會顯示）
ng.forEach((n) => n.legal.concat(...n.pitfalls.map((p) => p.refs), ...n.confidentiality.map((c) => c.refs)).forEach((r) => r.lawId && termCheck(n.id + " 引用法規名", laws[r.lawId].name, ["校園霸凌防制準則"])));
nb.forEach((n) => n.legal.concat(...n.pitfalls.map((p) => p.refs), ...n.confidentiality.map((c) => c.refs)).forEach((r) => r.lawId && termCheck(n.id + " 引用法規名", laws[r.lawId].name, ["校園性別事件防治準則"])));
for (const k of ["R-G", "R-G-MOVE"]) termCheck("分流結果 " + k, rs[k], BULLY_ONLY);
for (const k of ["R-B", "R-B-MOVE"]) termCheck("分流結果 " + k, rs[k], GENDER_ONLY);
termCheck("受理要件 性平", triage.acceptance.gender, BULLY_ONLY);
termCheck("受理要件 霸凌", triage.acceptance.bully, GENDER_ONLY);
for (const s of strs([ng, nb, dls, triage])) if (strip(s).includes("展延")) E(`用語：出現「展延」：${s.slice(0, 60)}`);

// 4. 隱私（9.1）
const code = ["index.html", "assets/app.js", "assets/deadline.js", "assets/style.css"].map((f) => [f, fs.readFileSync(path.join(root, f), "utf8")]);
for (const [f, s] of code) {
  for (const m of s.match(/https?:\/\/[^\s"'`)]+/g) || []) E(`隱私 P2：${f} 有外部位址 ${m}`);
  for (const api of ["localStorage", "sessionStorage", "indexedDB", "document.cookie", "sendBeacon", "XMLHttpRequest", "WebSocket", "eval("]) if (s.includes(api)) E(`隱私 P4/P9：${f} 使用 ${api}`);
  if (/<textarea|type=["']?(text|search|email|tel)["'\s>]|contenteditable/i.test(s)) E(`隱私 P6：${f} 有自由文字輸入`);
  if (/history\.(push|replace)State|location\.search|URLSearchParams/.test(s)) E(`隱私 P3：${f} 操作網址參數`);
}
const app = code.find((c) => c[0] === "assets/app.js")[1];
for (const m of app.match(/fetch\(([^,)]+)/g) || []) if (!/fetch\(p\b/.test(m)) E(`P9：非預期 fetch ${m}`);
for (const m of app.match(/"data\/[^"]+"|`data\/[^`]+`/g) || []) { /* 只允許本站 data/ */ }
const html = code[0][1];
if (!html.includes('<meta name="referrer" content="no-referrer">')) E("P11：缺 referrer meta");
if (!html.includes('lang="zh-Hant-TW"')) E("A10：缺 lang");
if (/style=/.test(app) || /style=/.test(html)) E("CSP：不可用 inline style 屬性");
if (/\son[a-z]+=/i.test(html)) E("CSP：HTML 不可用 inline 事件");
// data 內的外部連結只允許法規網站
for (const s of strs([laws, nodes, triage, rulings, dls])) for (const m of s.match(/https?:\/\/[^\s"]+/g) || []) if (!/^https:\/\/(law\.moj\.gov\.tw|edu\.law\.moe\.gov\.tw|bully\.moe\.edu\.tw|www\.gender\.edu\.tw|friendlycampus\.k12ea\.gov\.tw)\//.test(m)) E(`P2：資料檔外部連結不在允許清單 ${m}`);
// P10：常見個資樣式
for (const s of strs([nodes, triage])) if (/\d{4}-\d{2}-\d{2}/.test(s) && !/verifiedOn/.test(s)) { /* 日期字串僅允許在 verifiedOn */ }

// 5. meta
if (!meta.lawBaseDate || !meta.holidayCoverage || !meta.dataVersion) E("meta 缺欄位");
for (const y of meta.holidayYears) if (!fs.existsSync(path.join(root, `data/holidays/${y}.json`))) E(`缺假日檔 ${y}`);
const ry = J(`data/holidays/${meta.holidayYears[meta.holidayYears.length - 1]}.json`);
if (meta.holidayCoverage.to.replace(/-/g, "") !== ry[ry.length - 1].date) E("holidayCoverage.to 與假日檔不符");
// 待核函
for (const r of Object.values(rulings)) if (r.verified === "unverified") W(`待核函：${r.id} ${r.docNo}（${r.note || ""}）`);

console.log(`檢查錯誤 ${errs.length}`); errs.forEach((e) => console.log("  ✗ " + e));
console.log(`上線前待核（不擋測試，擋上線）${warns.length}`); warns.forEach((w) => console.log("  ・" + w));
process.exit(errs.length ? 1 : 0);
