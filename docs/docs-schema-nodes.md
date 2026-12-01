# nodes-gender.json / nodes-bully.json 欄位（本 repo 實作版，依規格書第七章 7.3）

陣列，每個元素一個節點：
{
  "id": "G04",                  // G01…G15 或 B01…B18
  "track": "gender",            // gender | bully
  "order": 4,
  "stage": "知悉與受理",          // 階段名（見下）
  "title": "20 日內書面通知是否受理", // 規格書第四章「名稱」
  "short": "書面通知是否受理",     // 路線圖上的短名（10 字內）
  "deadlineTag": "20 日",        // 路線圖上的期限摘要，沒有就 ""
  "todo": ["…", "…"],           // 要做的事，拆成 1～5 句，保留法律用語
  "deadlineText": "20 日內（日曆日），自接獲申請或檢舉起算，當天不算。", // 期限欄白話；無法定天數寫「無法定天數」
  "deadlineIds": ["G04"],       // 對應 deadlines.json id；可空陣列
  "legal": [                    // 法條：條號＋白話摘要
    {"lawId":"L01","article":"第32條第1項","summary":"…","verified":"nblm","verifiedOn":"2026-12-02"}
  ],
  "rulings": ["R04"],           // 這個節點引用的函（rulings.json id），可空
  "forms": [],                  // 第一版：性平一律空陣列；霸凌只放已確認存在官方檔的表件名稱字串
  "notify": [ {"who":"申請人、被害人或檢舉人","written":true,"mustInclude":["是否受理","不受理理由","申復期限及受理單位"]} ],
  "confidentiality": [ {"text":"…","refs":[{"lawId":"L01","article":"第23條第2項"}]} ],
  "pitfalls": [ {"text":"…","refs":[{"lawId":"L01","article":"第32條第3項"}, {"rulingId":"R04"}]} ],
  "askLine": "受理通知哪一天發的？檢舉案的話，被害人那一份發了嗎？",
  "isKey": true,
  "localCaveat": null,          // 可能有地方差異時的提醒字串，否則 null
  "next": ["G05","G06"]
}

規則
- article 一律寫中文全稱：「第32條第1項」「第24條第7款」「第43條第1項第1款」「第3條第3款第3目」；條文本身是「第32條之1」寫「第32條之1」。行政規則要點寫「第5點第4項」。
- refs 每筆不可空；pitfalls 每條至少一筆 ref（無依據的不得放）。
- notify.written 只有條文明寫「書面」才 true（例：延長通知只寫「應通知」→ false）。
- verified：只有你親自讀過 NBLM 本機 md 原文、確認條次與摘要相符才填 "nblm"；沒對到填 "unverified"。
- 用語：性平節點不得出現「處理小組、被行為人、調和、陳情、防制準則」；霸凌節點不得出現「調查小組、被害人、申復、防治準則」。例外：描述錯誤用詞時放在「」內（例：寫成「申復」）。
- 不寫任何個案、學校名、人名。「延長」不寫「展延」（描述錯誤時可寫在「」內）。
- 白話摘要保留法律用語（如「書面」「應」「得」「以二次為限」），不改變條文義務強度。
