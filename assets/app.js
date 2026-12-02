/* 校園事件承辦手冊：畫面程式
   隱私：不寫任何瀏覽器儲存、不把輸入放進網址、只讀本站自己的 JSON。 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const D = window.Deadline;
  const S = {}; // 資料
  const st = { calcTrack: "gender", ext: 0, mapTrack: "gender", mapMode: null, open: "", trail: [] };

  async function load() {
    const get = (p) => fetch(p, { cache: "no-cache", credentials: "omit" }).then((r) => { if (!r.ok) throw new Error(p); return r.json(); });
    const [meta, laws, rulings, deadlines, triage, ng, nb, na] = await Promise.all(
      ["data/meta.json", "data/laws.json", "data/rulings.json", "data/deadlines.json", "data/triage.json", "data/nodes-gender.json", "data/nodes-bully.json", "data/nodes-appeal.json"].map(get));
    const hol = await Promise.all(meta.holidayYears.map((y) => get(`data/holidays/${y}.json`)));
    Object.assign(S, { meta, deadlines, triage, nodes: { gender: ng, bully: nb, appeal: na } });
    S.laws = Object.fromEntries(laws.map((l) => [l.id, l]));
    S.rulings = Object.fromEntries(rulings.map((r) => [r.id, r]));
    S.dl = Object.fromEntries(deadlines.map((d) => [d.id, d]));
    S.node = Object.fromEntries([...ng, ...nb, ...na].map((n) => [n.id, n]));
    S.cal = D.buildCalendar(hol);
  }

  /* ---------- 共用：三條線 ---------- */
  const TRACKS = ["gender", "bully", "appeal"];
  const TRACK_OF = { G: "gender", B: "bully", A: "appeal" };
  const LINE_CLASS = { gender: "", bully: " b", appeal: " a" };
  const NODE_RE = /^[GBA]\d\d$/;
  const pressTrack = (prefix, t) => TRACKS.forEach((x) => $(prefix + x[0])?.setAttribute("aria-pressed", x === t));

  /* ---------- 共用：條文與函 ---------- */
  const rocDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${y - 1911}年${m}月${d}日`; };
  function refText(r) {
    if (r.rulingId) {
      const x = S.rulings[r.rulingId];
      if (!x) return "";
      const [y, m, d] = x.date.split(".").map(Number);
      return `教育部${y}.${m}.${d}${esc(x.docNo)}${x.verified === "unverified" ? '<span class="pend" title="' + esc(x.note || "尚未核對原文") + '">待核</span>' : ""}`;
    }
    const l = S.laws[r.lawId];
    return l ? esc(l.name + r.article) : esc(r.article);
  }
  const refsText = (refs) => (refs || []).map(refText).filter(Boolean).join("；");
  function lawLink(lawId, article) {
    const l = S.laws[lawId];
    if (!l) return null;
    const m = /^第(\d+)條(?:之(\d+))?/.exec(article || "");
    if (l.articleUrl && m) return l.articleUrl.replace("{n}", m[2] ? `${m[1]}-${m[2]}` : m[1]);
    return l.sourceUrl;
  }
  const extA = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;

  /* ---------- 頁首、頁尾 ---------- */
  function renderMeta() {
    const m = S.meta;
    $("meta").innerHTML = `法規資料更新日期：<b>${rocDate(m.lawBaseDate)}</b>`;
    $("footmeta").textContent = `資料版本 ${m.dataVersion}`;
    if (m.status !== "release") {
      $("draft").hidden = false;
      $("draft").textContent = "試作版：條文尚未完成上線前核對，標「待核」的內容還沒對到原文。請勿作為正式依據。";
    }
  }

  /* ---------- 分流 ---------- */
  function renderTriage() {
    const T = S.triage, box = $("triage");
    const trail = st.trail; // [{q, i}]
    const cur = trail.length ? T.questions[trail[trail.length - 1].q].options[trail[trail.length - 1].i].next : T.start;
    const past = trail.map(({ q, i }) => `<li>${esc(T.questions[q].text)}　<b>${esc(T.questions[q].options[i].label)}</b></li>`).join("");
    let html = past ? `<ol class="qtrail" aria-label="已回答">${past}</ol>` : "";
    if (T.questions[cur]) {
      const q = T.questions[cur];
      html += `<div class="q"><span class="qno">第 ${trail.length + 1} 題</span><h3 id="qh" tabindex="-1">${esc(q.text)}</h3><p class="why">${esc(q.why)}</p>`;
      if (q.elements && q.elements.length) html += `<ul>${q.elements.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>`;
      html += `<p class="law">依據：${refsText(q.refs)}</p>`;
      if (q.note) html += `<p class="law">${esc(q.note)}</p>`;
      html += `<div class="opts">${q.options.map((o, i) => `<button type="button" class="btn" data-opt="${i}">${esc(o.label)}</button>`).join("")}</div>`;
      if (q.special) html += specialTable(q.special);
      html += `</div>`;
    } else html += resultHTML(T.results[cur]);
    if (trail.length) html += `<div class="go"><button type="button" class="btn sm" id="qback">回上一題</button><button type="button" class="btn sm" id="qreset">重新開始</button></div>`;
    box.innerHTML = html;
    box.querySelectorAll("[data-opt]").forEach((b) => b.addEventListener("click", () => { st.trail.push({ q: cur, i: +b.dataset.opt }); renderTriage(); focusQ(); }));
    $("qback")?.addEventListener("click", () => { st.trail.pop(); renderTriage(); focusQ(); });
    $("qreset")?.addEventListener("click", () => { st.trail = []; renderTriage(); focusQ(); });
  }
  const focusQ = () => ($("qh") || $("rh"))?.focus();
  function specialTable(list) {
    return `<details><summary>特殊情形（${list.length} 種）</summary><table class="special"><tbody>${list.map((s) => `<tr><th scope="row">${esc(s.situation)}</th><td>${esc(s.rule)}<br><span class="law">${refsText(s.refs)}</span></td></tr>`).join("")}</tbody></table></details>`;
  }
  function resultHTML(r) {
    const cls = r.type === "transfer" ? "res transfer" : "res" + (r.track === "bully" ? " bully" : r.track === "appeal" ? " appeal" : "");
    let h = `<div class="${cls}">`;
    if (r.type === "transfer" && r.track !== "appeal") h += `<span class="tag">轉出：本站未列後續流程</span>`;
    if (r.type === "transfer" && r.track === "appeal") h += `<span class="tag">注意</span>`;
    h += `<h3 id="rh" tabindex="-1">${esc(r.title)}</h3><ul>${r.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><p class="law">依據：${refsText(r.refs)}</p>`;
    if (r.type === "transfer" && r.track !== "appeal") h += `<p class="foot24">${esc(S.triage.transferFootnote)}（<a href="#${r.track === "gender" ? "G01" : "B01"}">${r.track === "gender" ? "G01" : "B01"} 知悉與 24 小時通報</a>）</p>`;
    if (r.links && r.links.length) h += `<p>相關節點：${r.links.map((id) => `<a href="#${id}">${id} ${esc(S.node[id]?.short || "")}</a>`).join("、")}</p>`;
    if (r.go) h += `<div class="go"><a class="btn seal" href="#${r.go}">前往 ${r.go} ${esc(S.node[r.go]?.short || "")}</a></div>`;
    if (r.track && r.type === "track") { const a = S.triage.acceptance[r.track]; h += acceptHTML(a); }
    return h + `</div>`;
  }
  function acceptHTML(a) {
    return `<details><summary>${esc(a.title)}</summary><ol>${a.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ol><p>${esc(a.process)}</p><p class="law">依據：${refsText(a.refs)}</p></details>`;
  }

  /* ---------- 計算器 ---------- */
  const dlist = () => S.deadlines.filter((d) => d.track === st.calcTrack);
  function calcOptions(selectId) {
    const list = dlist();
    $("dsel").innerHTML = list.map((d) => `<option value="${esc(d.id)}">${esc(d.nodeId)}｜${d.amount} ${D.UNIT[d.unit]}｜${esc(d.label)}</option>`).join("");
    if (selectId && list.some((d) => d.id === selectId)) $("dsel").value = selectId;
    st.ext = 0; syncCalc();
  }
  function setCalcTrack(t, selectId) {
    st.calcTrack = t;
    pressTrack("c", t);
    calcOptions(selectId);
  }
  const curRule = () => S.dl[$("dsel").value] || dlist()[0];
  function syncCalc() {
    const r = curRule(), inp = $("dstart"), h = r.unit === "hour";
    const want = h ? "datetime-local" : "date";
    inp.value = ""; if (inp.type !== want) inp.type = want; // 換期限就清空：起算點名稱不同，不沿用舊日期，也不替使用者補時間
    $("startLbl").textContent = "起算日：" + r.triggerLabel + (h ? "（含時間）" : "");
    const how = r.unit === "workDay" ? `僅計上班日，不含週末及國定假日；天然災害停班日未扣除；假日資料收錄至 ${rocDate(S.meta.holidayCoverage.to)}` : r.unit === "hour" ? "即時起算，遇假日不順延" : r.unit === "month" ? "以月計算，始日不計" : "以日計算，始日不計";
    let info = `<b>${r.amount} ${D.UNIT[r.unit]}</b>｜${how}<br>起算點：${esc(r.triggerNote)}<br>法源：${refsText(r.lawRefs)}`;
    if (r.extension) info += r.extension.totalOnly ? `<br>可延長，延長期間合計不得逾 ${r.extension.eachAmount} ${D.UNIT[r.extension.eachUnit]}；延長應通知：${esc(r.extension.notify.join("、"))}` : `<br>可延長，以 ${r.extension.maxTimes} 次為限，每次不得逾 ${r.extension.eachAmount} ${D.UNIT[r.extension.eachUnit]}；延長應通知：${esc(r.extension.notify.join("、"))}`;
    info += `<br><a href="#${esc(r.nodeId)}">檢視 ${esc(r.nodeId)} 查核卡</a>`;
    $("dinfo").innerHTML = info;
    renderCalc();
  }
  function renderCalc() {
    const r = curRule(), box = $("res");
    const res = D.compute(r, $("dstart").value, st.ext, S.cal);
    if (res.status === "empty" || res.status === "needTime") { box.innerHTML = `<p class="empty">請輸入「${esc(r.triggerLabel)}」${res.status === "needTime" ? "及時間" : ""}，以計算到期日。</p>`; return; }
    if (res.status === "invalid") { box.innerHTML = `<p class="empty">日期格式不正確。</p>`; return; }
    if (res.status === "outOfRange" && res.before) { box.innerHTML = `<p><b>國定假日資料自 ${esc(D.fmt.keyToAd(res.coverageStart))} 起收錄，本期限請自行計算。</b></p><p class="law">工作日須依假日資料計算，逾收錄範圍者不予計算。</p>`; return; }
    if (res.status === "outOfRange") {
      box.innerHTML = `<p><b>國定假日資料僅收錄至 ${D.fmt.roc(D.toT(+res.coverageEnd.slice(0, 4), +res.coverageEnd.slice(4, 6), +res.coverageEnd.slice(6)))}（${D.fmt.keyToAd(res.coverageEnd)}），本期限請自行計算。</b></p><p class="law">工作日須依假日資料計算，逾收錄範圍者不予計算。</p>`;
      return;
    }
    const notes = [];
    if (r.whoseDeadline === "party") notes.push(`<span class="party">本期限為當事人之期限</span>，學校應於通知書正確記載。`);
    const ro = res.rollover;
    if (ro && ro.unknown) notes.push("本日以後之假日資料尚未收錄，無法判斷是否得順延。");
    else if (ro) {
      notes.push(`本日為假日，依行政程序法第48條第4項得順延至 ${D.fmt.roc(ro.to)}${ro.saturday && !ro.multi ? "上午" : ""}。上列日期為未順延之末日。`);
      if (ro.multi) notes.push("遇連續假日之順延，請洽主管機關確認。");
    }
    if (res.ext) notes.push(`已延長 ${res.ext} 次（${res.steps.map((t, i) => `第 ${i + 1} 次到 ${D.fmt.roc(t)}`).join("；")}）。每次延長應通知：${esc(r.extension.notify.join("、"))}。`);
    const tag = D.dueText(res);
    const startTxt = res.unit === "hour" ? `${D.fmt.roc(res.start)} ${D.fmt.time(res.start)}` : D.fmt.roc(res.start);
    box.innerHTML = `<span class="stamp"><span class="t">${esc(r.nodeId)} ${esc(r.label)}｜到期</span><span class="big">${tag}</span><span class="ad">${D.fmt.ad(res.due)}${res.unit === "hour" ? " " + D.fmt.time(res.due) : ""}</span></span>
      <ul class="notes"><li>起算：${esc(r.triggerLabel)} ${startTxt}，${r.amount} ${D.UNIT[r.unit]}</li>${notes.map((n) => `<li>${n}</li>`).join("")}<li class="law">法源：${refsText(r.lawRefs)}</li></ul>
      <div class="go">${r.extension ? `<button type="button" class="btn" id="bx" ${res.ext >= r.extension.maxTimes ? "disabled" : ""}>${r.extension.totalOnly ? `延長到上限（+${r.extension.eachAmount} 日）` : `延長一次（${res.ext}/${r.extension.maxTimes}）`}</button>${res.ext ? '<button type="button" class="btn sm" id="bxr">取消延長</button>' : ""}` : ""}<button type="button" class="btn seal" id="bc">複製本行</button><span class="copied" id="cpm" role="status"></span></div>`;
    const line = D.copyLine(r, res);
    $("bc").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(line); $("cpm").textContent = "已複製"; }
      catch (e) { $("cpm").innerHTML = `無法自動複製，請手動選取：<output class="copybox">${esc(line)}</output>`; }
    });
    $("bx")?.addEventListener("click", () => { if (st.ext < r.extension.maxTimes) { st.ext++; renderCalc(); const b = $("bx"); (b && !b.disabled ? b : $("bxr"))?.focus(); } });
    $("bxr")?.addEventListener("click", () => { st.ext = 0; renderCalc(); });
  }

  /* ---------- 流程地圖、查核卡、文字版 ---------- */
  
  function cardHTML(n, idAttr) {
    const rows = [];
    rows.push(["應辦事項", `<ul>${n.todo.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`]);
    let dl = esc(n.deadlineText || "無法定天數");
    if (n.deadlineIds && n.deadlineIds.length) dl += ` ${n.deadlineIds.map((id) => `<button type="button" class="btn seal sm" data-calc="${esc(id)}">算 ${S.dl[id] ? esc(S.dl[id].label) : esc(id)}</button>`).join(" ")}`;
    rows.push(["期限", dl]);
    if (n.notify && n.notify.length) rows.push(["通知對象", `<ul>${n.notify.map((x) => `<li>${esc(x.who)}${x.written ? "；<b>書面</b>" : "；條文未規定須以書面"}${x.mustInclude && x.mustInclude.length ? `（應載明：${esc(x.mustInclude.join("、"))}）` : ""}</li>`).join("")}</ul>`]);
    if (n.confidentiality && n.confidentiality.length) rows.push(["保密迴避", `<ul>${n.confidentiality.map((c) => `<li>${esc(c.text)}<span class="law">（${refsText(c.refs)}）</span></li>`).join("")}</ul>`]);
    if (n.pitfalls && n.pitfalls.length) rows.push(["常見疏漏", `<ol>${n.pitfalls.map((p) => `<li>${esc(p.text)}<span class="law">（${refsText(p.refs)}）</span></li>`).join("")}</ol>`]);
    if (n.askLine) rows.push(["會議時可詢問", `<div class="ask">「${esc(n.askLine)}」</div>`]);
    rows.push(["法規依據", n.legal.map((l) => { const href = lawLink(l.lawId, l.article); const name = esc((S.laws[l.lawId]?.name || "") + l.article); return `<p class="lawp">${href ? extA(href, name) : name}${l.verified === "unverified" ? '<span class="pend">待核</span>' : ""}：${esc(l.summary)}</p>`; }).join("") + (n.rulings && n.rulings.length ? `<p class="lawp">相關函釋：${n.rulings.map((id) => refText({ rulingId: id }) + "（" + esc(S.rulings[id]?.subject || "") + "）").join("；")}</p>` : "")]);
    if (n.forms && n.forms.length) rows.push(["官方表件", `<ul>${n.forms.map((f) => `<li>${extA(f.url, esc(f.name))}${f.version ? `（${esc(f.version)} 版）` : ""}<span class="law">　${esc(f.source)}</span></li>`).join("")}</ul>`]);
    if (n.localCaveat) rows.push(["地方差異", esc(n.localCaveat)]);
    if (n.next && n.next.length) rows.push(["後續節點", n.next.map((id) => `<a href="#${id}">${id} ${esc(S.node[id]?.short || "")}</a>`).join("、")]);
    return `<div class="card"${idAttr ? ` id="${idAttr}"` : ""}><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl></div>`;
  }
  function stages(list) {
    const out = [];
    for (const n of list) { let s = out[out.length - 1]; if (!s || s.name !== n.stage) out.push(s = { name: n.stage, nodes: [] }); s.nodes.push(n); }
    return out;
  }
  const WIDE = window.matchMedia("(min-width: 1100px)");
  function drawMap() {
    const t = st.mapTrack, ko = $("keyonly").checked, mode = st.mapMode;
    pressTrack("m", t);
    $("vr").setAttribute("aria-pressed", mode === "route"); $("vt").setAttribute("aria-pressed", mode === "text");
    $("mapLead").textContent = {
      gender: "行為人為學生之校園性別事件，由事件管轄學校的性平會調查處理。實心節點為有法定期限者。",
      bully: "學生對學生之校園霸凌事件，由調查學校處理。實心節點為有法定期限者。",
      appeal: "學生或家長不服學校的懲處、措施或決議，向學校申評會提出申訴，不服再向主管機關再申訴。實心節點為有法定期限者。",
    }[t];
    $("accept").innerHTML = S.triage.acceptance[t] ? `<div class="accept">${acceptHTML(S.triage.acceptance[t])}</div>` : "";
    const hasDl = (n) => n.deadlineIds && n.deadlineIds.length > 0;
    const list = S.nodes[t].filter((n) => !ko || hasDl(n));
    const box = $("route");
    if (mode === "text") {
      $("mapgrid").classList.remove("two"); $("cardpane").hidden = true;
      box.className = "textv" + LINE_CLASS[t];
      let lastLane = "";
      box.innerHTML = stages(list).map((s) => `<section><h3>${esc(s.name)}</h3>${s.nodes.map((n) => {
        let pre = "";
        if (n.lane && n.lane !== "共用" && n.lane !== lastLane) pre = `<p class="lanehd"><b>${esc(n.lane)}程序</b>${n.laneNote ? `<span>${esc(n.laneNote)}</span>` : ""}</p>`;
        lastLane = n.lane || "";
        return pre + `<article id="t-${n.id}"><h4>${n.id} ${esc(n.title)}${hasDl(n) ? '<span class="k">法定期限</span>' : ""}</h4>${cardHTML(n)}</article>`;
      }).join("")}</section>`).join("");
    } else {
      const wide = WIDE.matches;
      $("mapgrid").classList.toggle("two", wide);
      const pane = $("cardpane");
      pane.hidden = !wide;
      if (wide) {
        const on = st.open && S.node[st.open] && S.node[st.open].track === t ? S.node[st.open] : null;
        pane.className = "cardpane" + LINE_CLASS[t];
        pane.innerHTML = on
          ? `<h3 class="paneh" id="paneh" tabindex="-1"><span class="code">${esc(on.id)}</span> ${esc(on.title)}</h3>${cardHTML(on, "card-" + on.id)}`
          : `<p class="empty">請點選左側節點以檢視查核卡。</p>`;
      }
      box.className = "route" + LINE_CLASS[t];
      const stn = (n) => `<button type="button" class="stn${hasDl(n) ? " key" : ""}" data-c="${n.id}" aria-expanded="${st.open === n.id}" aria-controls="card-${n.id}"><span class="code">${n.id}</span><span class="nm">${esc(n.short || n.title)}<span class="vh">${hasDl(n) ? "（有法定期限）" : ""}</span></span>${n.deadlineTag ? `<span class="dl">${esc(n.deadlineTag)}</span>` : "<span></span>"}</button>${st.open === n.id && !wide ? cardHTML(n, "card-" + n.id) : ""}`;
      box.innerHTML = stages(list).map((s) => {
        const head = `<div class="stage">${esc(s.name)}</div>`;
        if (!s.nodes.some((n) => n.lane)) return head + s.nodes.map(stn).join("");
        const shared = s.nodes.filter((n) => n.lane === "共用");
        const laneNames = [...new Set(s.nodes.filter((n) => n.lane && n.lane !== "共用").map((n) => n.lane))];
        const lanes = laneNames.map((ln) => {
          const ns = s.nodes.filter((n) => n.lane === ln);
          return `<div class="lane" role="group" aria-label="${esc(ln)}程序"><div class="lanehd"><b>${esc(ln)}程序</b></div>${ns.map(stn).join("")}</div>`;
        }).join("");
        const notes = laneNames.map((ln) => (S.nodes[t].find((n) => n.lane === ln && n.laneNote) || {}).laneNote).filter(Boolean);
        return head + shared.map(stn).join("") + `<div class="forkhd">雙方自由選擇調和或調查程序，擇一進行（第29條第1項）</div><div class="fork">${lanes}</div>${notes.length ? `<ul class="forknote">${notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`;
      }).join("");
      box.querySelectorAll(".stn").forEach((b) => b.addEventListener("click", () => {
        const id = b.dataset.c; st.open = st.open === id ? "" : id;
        drawMap();
        if (!(st.open && showPane())) box.querySelector(`[data-c="${id}"]`)?.focus();
      }));
    }
    $("mapgrid").querySelectorAll("[data-calc]").forEach((b) => b.addEventListener("click", () => {
      const r = S.dl[b.dataset.calc]; setCalcTrack(r.track, r.id); location.hash = "calc";
    }));
  }
  function showPane() {
    const pane = $("cardpane");
    if (!WIDE.matches || pane.hidden || !$("paneh")) return false;
    pane.scrollTop = 0;
    const top = pane.getBoundingClientRect().top;
    if (top < 12) window.scrollBy(0, top - 12);
    $("paneh").focus({ preventScroll: true });
    return true;
  }
  function setMapTrack(t) { st.mapTrack = t; st.open = ""; drawMap(); }

  /* ---------- 路由（網址只帶 #view 或 #節點代號） ---------- */
  function route(ev) {
    const h = (location.hash || "#now").slice(1);
    let v = h;
    if (NODE_RE.test(h) && S.node[h]) {
      v = "map"; st.mapTrack = TRACK_OF[h[0]]; st.open = h; drawMap();
    } else if (h === "map") drawMap();
    if (!["now", "calc", "map", "triage"].includes(v)) v = "now";
    ["now", "calc", "map", "triage"].forEach((x) => ($("v-" + x).hidden = x !== v));
    const navV = v === "triage" ? "map" : v;
    document.querySelectorAll("nav a").forEach((a) => (a.dataset.v === navV ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    if (NODE_RE.test(h) && S.node[h]) setTimeout(() => {
      const e = st.mapMode === "text" ? $("t-" + h)?.querySelector("h4") : document.querySelector(`#route [data-c="${h}"]`);
      if (e) { if (e.tagName === "H4") e.tabIndex = -1; e.scrollIntoView({ block: "start" }); if (!showPane()) e.focus({ preventScroll: true }); }
    }, 0);
    else { window.scrollTo(0, 0); if (ev) $("h-" + v)?.focus({ preventScroll: true }); }
  }

  async function init() {
    try { await load(); }
    catch (e) { $("main").insertAdjacentHTML("afterbegin", `<p class="draft">資料載入失敗，請重新整理。</p>`); return; }
    renderMeta();
    st.mapMode = window.matchMedia("(max-width: 760px)").matches ? "text" : "route";
    TRACKS.forEach((t) => $("c" + t[0]).addEventListener("click", () => setCalcTrack(t)));
    $("dsel").addEventListener("change", () => { st.ext = 0; syncCalc(); });
    $("dstart").addEventListener("input", () => { st.ext = 0; renderCalc(); });
    TRACKS.forEach((t) => $("m" + t[0]).addEventListener("click", () => setMapTrack(t)));
    $("vr").addEventListener("click", () => { st.mapMode = "route"; drawMap(); });
    $("vt").addEventListener("click", () => { st.mapMode = "text"; drawMap(); });
    $("keyonly").addEventListener("change", drawMap);
    WIDE.addEventListener("change", drawMap);
    document.querySelectorAll("[data-skip]").forEach((b) => b.addEventListener("click", () => { st.mapTrack = b.dataset.skip; st.open = ""; location.hash = "map"; }));
    setCalcTrack("gender");
    renderTriage();
    drawMap();
    window.addEventListener("hashchange", route);
    route();
  }
  document.addEventListener("DOMContentLoaded", init);
})();
