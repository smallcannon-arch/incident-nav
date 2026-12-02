# 校園事件承辦手冊（incident-nav）

給高級中等以下學校承辦人的校園性別事件、校園霸凌事件程序與期限對照。純靜態頁面：沒有後端、不登入、不存任何輸入、零第三方請求。

- 頁面：`index.html`＋`assets/`（`deadline.js` 期限計算核心、`app.js` 畫面、`style.css`）
- 資料：`data/`（meta、laws、rulings、deadlines、triage、nodes-gender、nodes-bully、holidays/{年}.json）
- 假日資料：複製自 ruyut/TaiwanCalendar，涵蓋範圍見 `data/meta.json`
- 測試：`npm test`（期限 T1～T16，含 UTC-8 時區；資料完整性、用語、隱私檢查）
- 本機預覽：`npm run serve` 後開 http://localhost:8765/
- 正式網址：https://incident-nav.pages.dev/（Cloudflare Pages，學校 Cloudflare 帳號）；部署：`npm run deploy`（先跑測試再上傳）。GitHub 只放原始碼，GitHub Pages 只做轉址。

本工具為程序參考，實際依主管機關與現行法規為準。
