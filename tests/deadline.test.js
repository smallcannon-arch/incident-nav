// 規格書第十一章 11.2 期限計算測試 T1～T16
// 執行：node tests/deadline.test.js（npm test 會另以 TZ=America/Los_Angeles 再跑一次，對應 T16）
"use strict";
const assert = require("assert");
const path = require("path");
const D = require("../assets/deadline.js");
const root = path.join(__dirname, "..");
const rules = Object.fromEntries(require(path.join(root, "data/deadlines.json")).map((r) => [r.id, r]));
const cal = D.buildCalendar([2026, 2027].map((y) => require(path.join(root, `data/holidays/${y}.json`))));
const ad = (t) => D.fmt.ad(t);
const wk = (t) => "日一二三四五六"[new Date(t).getUTCDay()];

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log("  過  " + name); }
  catch (e) { fail++; console.log("  不過 " + name + "\n       " + e.message); }
}
const run = (id, input, ext = 0, c = cal) => D.compute(rules[id], input, ext, c);

console.log(`時區 ${Intl.DateTimeFormat().resolvedOptions().timeZone}（offset ${new Date().getTimezoneOffset()} 分）`);

t("T1 G04 20日 接獲2026-12-02 → 2026-12-22（二），無順延", () => {
  const r = run("G04", "2026-12-02");
  assert.strictEqual(ad(r.due), "2026-12-22"); assert.strictEqual(wk(r.due), "二");
  assert.strictEqual(r.rollover, null);
});
t("T2 G04 20日 接獲2026-12-06 → 2026-12-26（六），可順延至 12-28（一）上午", () => {
  const r = run("G04", "2026-12-06");
  assert.strictEqual(ad(r.due), "2026-12-26"); assert.strictEqual(wk(r.due), "六");
  assert.strictEqual(ad(r.rollover.to), "2026-12-28"); assert.ok(r.rollover.saturday); assert.ok(!r.rollover.multi);
  const line = D.copyLine(rules.G04, r);
  assert.ok(line.includes("115/12/28（一）上午"), line);
});
t("T3 B05 20工作日 接獲2026-12-14 → 2027-01-13（三）跨年", () => {
  const r = run("B05", "2026-12-14");
  assert.strictEqual(ad(r.due), "2027-01-13"); assert.strictEqual(wk(r.due), "三");
});
t("T4 B03 3工作日 接獲2027-02-03 → 2027-02-15（一）春節", () => {
  const r = run("B03", "2027-02-03");
  assert.strictEqual(ad(r.due), "2027-02-15"); assert.strictEqual(wk(r.due), "一");
});
t("T5 G07 2個月 發文2026-12-30 → 2027-02-28（日），可順延至03-02並註連續假日", () => {
  const r = run("G07", "2026-12-30");
  assert.strictEqual(ad(r.due), "2027-02-28"); assert.strictEqual(wk(r.due), "日");
  assert.strictEqual(ad(r.rollover.to), "2027-03-02"); assert.ok(r.rollover.multi);
});
t("T6 G07 2個月 發文2026-12-31（起算日為月之始日）→ 2027-02-28", () => {
  const r = run("G07", "2026-12-31");
  assert.strictEqual(ad(r.due), "2027-02-28");
  assert.strictEqual(ad(r.rollover.to), "2027-03-02"); assert.ok(r.rollover.multi);
});
t("T7 B12 2個月＋延長兩次 第一次會議2027-01-15", () => {
  const r0 = run("B12", "2027-01-15", 0);
  assert.strictEqual(ad(r0.due), "2027-03-15"); assert.strictEqual(wk(r0.due), "一");
  const r1 = run("B12", "2027-01-15", 1);
  assert.strictEqual(ad(r1.due), "2027-04-15"); assert.strictEqual(wk(r1.due), "四");
  const r2 = run("B12", "2027-01-15", 2);
  assert.strictEqual(ad(r2.due), "2027-05-15"); assert.strictEqual(wk(r2.due), "六");
  assert.strictEqual(ad(r2.rollover.to), "2027-05-17"); assert.ok(r2.rollover.saturday); assert.ok(!r2.rollover.multi);
  const r3 = run("B12", "2027-01-15", 3); // 第三次按延長鈕無效
  assert.strictEqual(r3.ext, 2); assert.strictEqual(ad(r3.due), "2027-05-15");
});
t("T8 B16 30日（次日起）收受2027-01-29 → 2027-02-28（日），可順延至03-02", () => {
  const r = run("B16", "2027-01-29");
  assert.strictEqual(ad(r.due), "2027-02-28"); assert.strictEqual(ad(r.rollover.to), "2027-03-02");
});
t("T9 B09 1個月 2027-01-30 與 2027-01-31 → 皆 2027-02-28", () => {
  for (const s of ["2027-01-30", "2027-01-31"]) {
    const r = run("B09", s);
    assert.strictEqual(ad(r.due), "2027-02-28", s); assert.strictEqual(ad(r.rollover.to), "2027-03-02", s);
  }
});
t("T10 B14 15工作日 決議2027-03-10 → 03-31（三）；B15 再算 → 04-16（五）", () => {
  const r = run("B14", "2027-03-10");
  assert.strictEqual(ad(r.due), "2027-03-31"); assert.strictEqual(wk(r.due), "三");
  const r2 = run("B15", ad(r.due));
  assert.strictEqual(ad(r2.due), "2027-04-16"); assert.strictEqual(wk(r2.due), "五");
});
t("T11 G01 24小時 知悉2026-12-31 16:30 → 2027-01-01 16:30，不順延", () => {
  const r = run("G01", "2026-12-31T16:30");
  assert.strictEqual(ad(r.due), "2027-01-01"); assert.strictEqual(D.fmt.time(r.due), "16:30");
  assert.strictEqual(r.rollover, null);
});
t("T12 B05 20工作日 接獲2027-12-20 → 不給結果（假日資料只到2027-12-31）", () => {
  const r = run("B05", "2027-12-20");
  assert.strictEqual(r.status, "outOfRange"); assert.strictEqual(r.coverageEnd, "20271231");
});
t("T13 G13a 30日 收到2027-12-15 → 2028-01-14，註假日資料未涵蓋", () => {
  const r = run("G13a", "2027-12-15");
  assert.strictEqual(r.status, "ok"); assert.strictEqual(ad(r.due), "2028-01-14");
  assert.ok(r.rollover && r.rollover.unknown);
});
t("T14 B07 5工作日 測試假資料：週六設補班日 → 計入工作日", () => {
  // 2027-03-06（六）設為補班日，其他照真實資料
  const fake = require(path.join(root, "data/holidays/2027.json")).map((d) => d.date === "20270306" ? { ...d, isHoliday: false } : d);
  const c2 = D.buildCalendar([require(path.join(root, "data/holidays/2026.json")), fake]);
  // 決議 2027-03-03（三）：3/4 四、3/5 五、3/6 六（補班）、3/8 一、3/9 二 → 3/9
  const r = run("B07", "2027-03-03", 0, c2);
  assert.strictEqual(ad(r.due), "2027-03-09");
  const rReal = run("B07", "2027-03-03"); // 真實資料無補班 → 3/10
  assert.strictEqual(ad(rReal.due), "2027-03-10");
});
t("T15 起算日空白 → 不計算、不報錯", () => {
  for (const id of Object.keys(rules)) assert.strictEqual(run(id, "").status, "empty");
});
t("T16 時區不影響日期（同 T1）", () => {
  const r = run("G04", "2026-12-02");
  assert.strictEqual(ad(r.due), "2026-12-22");
});
// 補充
t("申訴 A08a 15 日＋延長一次 10 日（日曆日延長）", () => {
  const r0 = run("A08a", "2027-03-01", 0); assert.strictEqual(ad(r0.due), "2027-03-16");
  const r1 = run("A08a", "2027-03-01", 1); assert.strictEqual(ad(r1.due), "2027-03-26");
  assert.strictEqual(run("A08a", "2027-03-01", 2).ext, 1);
});
t("申訴 A01a 40 日（次日起）收受 2026-12-02 → 2027-01-11", () => {
  assert.strictEqual(ad(run("A01a", "2026-12-02").due), "2027-01-11");
});
t("補充 起算日早於假日資料（工作日）→ 不給結果並標明資料起日", () => {
  const r = run("B05", "2025-06-01");
  assert.strictEqual(r.status, "outOfRange"); assert.ok(r.before); assert.strictEqual(r.coverageStart, "20260101");
});
t("補充 小時制只有日期沒有時間 → needTime，不自動補時間", () => {
  assert.strictEqual(run("G01", "2026-12-02").status, "needTime");
});
t("補充 每條期限規則都能算出結果（2026-12-02）", () => {
  for (const [id, rule] of Object.entries(rules)) {
    const r = run(id, rule.unit === "hour" ? "2026-12-02T09:00" : "2026-12-02");
    assert.strictEqual(r.status, "ok", id);
  }
});
t("補充 非延長期限按延長無效", () => {
  assert.strictEqual(run("G04", "2026-12-02", 2).ext, 0);
});
t("補充 不合法日期回 invalid", () => {
  assert.strictEqual(run("G04", "2027-02-30").status, "invalid");
});

console.log(`\n通過 ${pass}，不通過 ${fail}`);
process.exit(fail ? 1 : 0);
