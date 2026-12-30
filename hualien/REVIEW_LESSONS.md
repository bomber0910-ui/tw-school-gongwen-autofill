# 外部審閱與實測抓蟲教訓紀錄（Review Lessons）

> 本檔記錄阿凱老師、上游 Issue #1/#6、豐裡國小主任與實測過程抓過的真實盲點，作為每次改版自我審查的具體反例庫。

| 日期 | 來源 | 抓到的問題／盲點 | 修正版本 | 永久防呆位置 |
|---|---|---|---|---|
| 2026-12-29 | 彰化教師／阿凱老師 | 研習代碼或日期剛好換行落在頂／底行，被 `isJunkLine()` 當成頁碼刪除 | `v0.4.1` | `parser.js` 改用字級＋位置判斷、`hualien-checks.js` #7 & #11 |
| 2026-12-29 | 阿凱老師 Issue #6 | `hlc-news.js`「加日曆」抓到「依據…號函」舊公文發文日；`<br>` 換行黏成同一段 | `v0.4.1` | `hlc-news.js`、`hualien-checks.js` #14 |
| 2026-12-29 | 上游 Issue #1 | `isMainDocName` 未檢查 `.pdf` 可能導致 `readPdf` 失敗；批示否定句不可變綠標 | `v0.4.1` | `background.js`、`odis.js`、`hualien-checks.js` #15 |
| 2026-12-30 | 系統總體檢 | `install-converter.ps1` 仍為 `tw.edu.smes.gw_convert` 且殘留桃園商店 ID | `v0.4.2` | `install-converter.ps1`、`options.js`、`hualien-checks.js` #17 |
| 2026-12-30 | 阿凱老師／實測 | 轉寄 Email「加入日曆」走 `parser.js`，同一段含 `辦理／研習` 時繞過跳過規則誤抓發文日 | `v0.4.2` | `parser.js` 逐句拆分、`hualien-checks.js` #16 |
| 2026-12-30 | 豐裡國小主任 | 需 `e.isTrusted` 真人點擊、`GDMS_LOGIN` 登出偵測、獨立 `flpsAI` 開關＋背景 `allowFlps()` 雙重鎖＋即時銷毀 session＋匯出剔除 `flpsAI` | `v0.5.4` | `edms-main.js`、`odis.js`、`background.js`、`local-ai.js`、`sign-templates.js`、`options.js`、`hualien-checks.js` #19–#20 |
| 2026-12-30 | 林榮實測影片 | 花蓮 EDMS 檔號設定視窗找不到 `#rtbcFILE_FK`，且表格多出第 1 欄「分類表」造成 `cells[0]` 位移 | `v0.5.5` | `edms-main.js` `findFileNoCols()` + 遞迴 `fileFrame()`、`hualien-checks.js` #21 |
| 2026-12-30 | 阿凱老師審閱 `v0.5.5` | ①「送到校務站」屬外部傳輸，與 `PRIVACY.md` 不符 ② 漏攔 9 組法定／校務敏感詞 ③ 需對齊行政院生成式 AI 參考指引 | `v0.5.7` | `flps-review.js`、`PRIVACY.md`、`options.html`、`hualien-checks.js` #23 |
