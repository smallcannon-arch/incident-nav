/* 期限計算核心（純函式，瀏覽器與 Node 測試共用）
   規則依規格書第五章 5.1：
   1. 小時：即時起算，假日照算（行政程序法第48條第1項）
   2. 日、月、工作日：始日不計，從起算事件次日開始數（第48條第2項）
   3. 月：起算日非月之始日者，以最後之月與起算日相當日之前一日為末日；無相當日者以該月末日（第48條第3項）
   4. 工作日：只數 isHoliday=false 的日子（補班日算工作日）；碰到假日資料沒涵蓋的日子就不給結果
   5. 日曆日與月的末日遇假日：主顯示不順延日，另註可順延日（第48條第4項）
   日期一律用 {y,m,d} 整數運算（Date.UTC），不受裝置時區影響。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Deadline = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const DAY = 864e5;
  const WK = "日一二三四五六";
  const p2 = (n) => String(n).padStart(2, "0");

  const toT = (y, m, d) => Date.UTC(y, m - 1, d); // m 為 1～12
  const fromT = (t) => {
    const x = new Date(t);
    return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate(), w: x.getUTCDay() };
  };
  const keyOf = (t) => { const o = fromT(t); return o.y + p2(o.m) + p2(o.d); };
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

  /* holidaySets：陣列，每個元素是 ruyut/TaiwanCalendar 某一年的原始陣列 */
  function buildCalendar(holidaySets) {
    const off = new Map(); // key -> isHoliday
    let min = null, max = null;
    for (const arr of holidaySets) for (const d of arr) {
      off.set(d.date, !!d.isHoliday);
      if (min === null || d.date < min) min = d.date;
      if (max === null || d.date > max) max = d.date;
    }
    return {
      min, max,
      has: (t) => off.has(keyOf(t)),
      isOff: (t) => off.get(keyOf(t)) === true,
      isWork: (t) => off.get(keyOf(t)) === false,
    };
  }

  function parseDate(s) {
    if (typeof s !== "string") return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(s.trim());
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) return null;
    let t = toT(y, mo, d);
    const hasTime = m[4] !== undefined;
    if (hasTime) t += ((+m[4]) * 60 + (+m[5])) * 6e4;
    return { t, hasTime };
  }

  /* 月期間：ev 為起算事件日（不算），回傳末日 */
  function addMonths(evT, n) {
    const s = fromT(evT + DAY); // 起算日＝事件日次日
    if (s.d === 1) {
      const em = s.m - 1 + n - 1; // 期間最後一個月（0 起）
      const y = s.y + Math.floor(em / 12), m = (em % 12) + 1;
      return toT(y, m, daysIn(y, m));
    }
    const tm = s.m - 1 + n;
    const y = s.y + Math.floor(tm / 12), m = (tm % 12) + 1;
    if (s.d > daysIn(y, m)) return toT(y, m, daysIn(y, m));
    return toT(y, m, s.d) - DAY;
  }

  /* 末日遇假日的順延資訊 */
  function rollover(dueT, cal) {
    if (!cal.has(dueT)) return { unknown: true };
    if (!cal.isOff(dueT)) return null;
    const w = fromT(dueT).w;
    let x = dueT, steps = 0;
    do {
      x += DAY; steps++;
      if (!cal.has(x)) return { unknown: true };
    } while (cal.isOff(x));
    const saturday = w === 6;
    const multi = saturday ? steps > 2 : steps > 1;
    return { to: x, saturday, multi };
  }

  /* rule：deadlines.json 的一筆；input：日期字串（小時制含時間）；ext：已延長次數 */
  function compute(rule, input, ext, cal) {
    if (!input) return { status: "empty" };
    const p = parseDate(input);
    if (!p) return { status: "invalid" };
    const start = p.t;
    if (cal.min && keyOf(start) < cal.min && rule.unit === "workDay") return { status: "outOfRange", before: true, start, coverageStart: cal.min, coverageEnd: cal.max };
    if (rule.unit === "hour") {
      if (!p.hasTime) return { status: "needTime" };
      return { status: "ok", unit: "hour", start, due: start + rule.amount * 36e5, rollover: null, ext: 0 };
    }
    const evT = toT(fromT(start).y, fromT(start).m, fromT(start).d);
    let due;
    if (rule.unit === "calendarDay") due = evT + rule.amount * DAY;
    else if (rule.unit === "month") due = addMonths(evT, rule.amount);
    else if (rule.unit === "workDay") {
      let t = evT, k = 0;
      while (k < rule.amount) {
        t += DAY;
        if (!cal.has(t)) return { status: "outOfRange", start: evT, coverageEnd: cal.max };
        if (cal.isWork(t)) k++;
      }
      due = t;
    } else return { status: "invalid" };

    const maxExt = rule.extension ? rule.extension.maxTimes : 0;
    const used = Math.max(0, Math.min(ext || 0, maxExt));
    const steps = [];
    for (let i = 0; i < used; i++) {
      due = rule.extension.eachUnit === "calendarDay" ? due + rule.extension.eachAmount * DAY : addMonths(due, rule.extension.eachAmount);
      steps.push(due);
    }
    const ro = rule.holidayRollover === "showNote" ? rollover(due, cal) : null;
    return { status: "ok", unit: rule.unit, start: evT, due, rollover: ro, ext: used, maxExt, steps };
  }

  const fmt = {
    roc(t) { const o = fromT(t); return `${o.y - 1911}/${p2(o.m)}/${p2(o.d)}（${WK[o.w]}）`; },
    rocLong(t) { const o = fromT(t); return `${o.y - 1911}年${o.m}月${o.d}日（星期${WK[o.w]}）`; },
    ad(t) { const o = fromT(t); return `${o.y}-${p2(o.m)}-${p2(o.d)}`; },
    time(t) { const x = new Date(t); return `${p2(x.getUTCHours())}:${p2(x.getUTCMinutes())}`; },
    keyToAd(k) { return `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`; },
  };

  const UNIT = { hour: "小時", calendarDay: "日", workDay: "個工作日", month: "個月" };
  const TRACK = { gender: "性平", bully: "霸凌", appeal: "申訴" };

  function dueText(res) {
    return res.unit === "hour" ? `${fmt.roc(res.due)} ${fmt.time(res.due)}` : fmt.roc(res.due);
  }

  /* 「複製這行」：只組合節點資料與日期，不含任何自填文字 */
  function copyLine(rule, res) {
    const startTxt = res.unit === "hour" ? `${fmt.roc(res.start)} ${fmt.time(res.start)}` : fmt.roc(res.start);
    let s = `【${TRACK[rule.track]} ${rule.id} ${rule.label}】${rule.triggerLabel} ${startTxt}，${rule.amount} ${UNIT[rule.unit]}`;
    if (res.ext) s += `（延長 ${res.ext} 次）`;
    s += `，到期日 ${dueText(res)}`;
    const ro = res.rollover;
    if (ro && ro.to) s += `；依行政程序法第48條第4項得順延至 ${fmt.roc(ro.to)}${ro.saturday && !ro.multi ? "上午" : ""}${ro.multi ? "（連續假日請向主管機關確認）" : ""}`;
    if (ro && ro.unknown) s += "；本日以後之假日資料尚未收錄，無法判斷是否得順延";
    s += `（${rule.lawText}）`;
    return s;
  }

  return { buildCalendar, parseDate, addMonths, rollover, compute, fmt, copyLine, dueText, UNIT, TRACK, DAY, toT };
});
