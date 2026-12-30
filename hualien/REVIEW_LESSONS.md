# 外部審閱與實測抓蟲教訓紀錄（Review Lessons）

> 本檔記錄阿凱老師、上游 Issue #1/#6、封測學校與實測過程抓過的真實盲點，作為每次改版自我診斷的具體反例庫。
> 模式標籤：`M1` 上下游漏改｜`M2` 僅靠字串斷言未跑行為模擬｜`M3` 危險 fallback｜`M4` 敏感詞未測同義說法｜`M5` 文件與程式脫節。

| 日期 | 來源 | 模式 | 抓到的問題／盲點 | 修正版本 | 永久防呆位置 |
|---|---|---|---|---|---|
| 2026-12-29 | 彰化教師／阿凱老師 | M2 | 研習代碼或日期剛好換行落在頂／底行，被 `isJunkLine()` 當成頁碼刪除 | `v0.4.1` | `parser.js` 改用字級＋位置判斷、`hualien-checks.js` #7 & #11 |
| 2026-12-29 | 阿凱老師 Issue #6 | M4 | `hlc-news.js`「加日曆」抓到「依據…號函」舊公文發文日；`<br>` 換行黏成同一段 | `v0.4.1` | `hlc-news.js`、`hualien-checks.js` #14 |
| 2026-12-29 | 上游 Issue #1 | M3 | `isMainDocName` 未檢查 `.pdf` 可能導致 `readPdf` 失敗；批示否定句不可變綠標 | `v0.4.1` | `background.js`、`odis.js`、`hualien-checks.js` #15 |
| 2026-12-30 | 系統總體檢 | M5 | `install-converter.ps1` 仍為 `tw.edu.smes.gw_convert` 且殘留桃園商店 ID | `v0.4.2` | `install-converter.ps1`、`options.js`、`hualien-checks.js` #17 |
| 2026-12-30 | 阿凱老師／實測 | M1 | 轉寄 Email「加入日曆」走 `parser.js`，同一段含 `辦理／研習` 時繞過跳過規則誤抓發文日 | `v0.4.2` | `parser.js` 逐句拆分、`hualien-checks.js` #16 |
| 2026-12-30 | 封測回饋 | M3 | 需 `e.isTrusted` 真人點擊、`GDMS_LOGIN` 登出偵測與安全隔離 | `v0.5.4` | `edms-main.js`、`odis.js`、`local-ai.js`、`hualien-checks.js` #19–#20 |
| 2026-12-30 | 封測實測影片 | M2 | 花蓮 EDMS 檔號設定視窗找不到 `#rtbcFILE_FK`，且表格多出第 1 欄「分類表」造成 `cells[0]` 位移 | `v0.5.5` | `edms-main.js` `findFileNoCols()` + 遞迴 `fileFrame()`、`hualien-checks.js` #21 |
| 2026-12-30 | 阿凱老師審閱 `v0.5.5` | M4/M5 | ① 外部傳輸與 `PRIVACY.md` 不符 ② 漏攔 9 組法定／校務敏感詞 ③ 需對齊行政院生成式 AI 參考指引 | `v0.5.7` | `sensitive-review.js`、`PRIVACY.md`、`hualien-checks.js` #23 |
| 2026-12-30 | 封測實測 | M1 | 花蓮三段式便簽支援時 `readIncomingForMemo()` 須排除便簽自身框架，並保留內聯 `主旨：`／`說明：` 前綴 | `v0.5.9` | `edms-main.js`、`hualien-checks.js` #25–#26、`edms-memo-sim.js` 情境 6 |
| 2026-12-30 | 校長實測截圖 | M1 | `hasSignEditable()` 未跟進三段式便簽，且校長批示應填入上方「決行」浮動視窗之「意見：」欄 | `v0.5.10` | `edms-main.js` `fillDecisionOpinion()`、`hualien-checks.js` #27 |
| 2026-12-30 | 校長實測 | M1 | 校長免填檔號時 `sign-templates.js` 提早 `return` 漏更新 `GW_PROFILE`，導致校長模式辨識失效 | `v0.5.11` | `sign-templates.js`、`edms.js`、`options.js`、`hualien-checks.js` #28 |
| 2026-12-30 | 使用者回報 | M4 | 漏攔「學生自我傷害、教師考核會、學生名單、性別平等教育委員會會議紀錄」→ 升級 8 大類最嚴謹矩陣 | `v0.5.12` | `sensitive-review.js`、`hualien-checks.js` #29 |
| 2026-12-30 | 架構收斂 | M5 | 統一為花蓮縣公版（`*.hlc.edu.tw`）、移除單校選項與外部校務站、改名 `sensitive-review.js` | `v0.5.13` | `manifest.json`、`PRIVACY.md`、`build-store-zip.ps1`、`hualien-checks.js` #19 |
| 2026-12-30 | 校網安全強化 | M3 | 送校網前新增公開範圍二次攔截與 30 分鐘同標題 SHA-256 防重複發文提醒 | `v0.5.14` | `sensitive-review.js`、`panel.js`、`hualien-checks.js` #30 |
| 2026-12-30 | 阿凱老師 Issue #6 | M1/M2/M3/M4 | ① `signParas()` 未跟進三段式便簽導致覆蓋確認與 `aiDraft` 失效 ② 找不到 `擬辦` 退回填 `主旨` ③ 漏 10 個同義敏感詞 ④ 校網提醒未列出命中字詞 | `v0.5.15` | `edms-main.js`、`sensitive-review.js`、`panel.js`、`hualien-checks.js` #31–#32、`test/edms-memo-sim.js` |
| 2026-12-30 | 阿凱視角自診 | M1/M2/M4/M5 | ① `setContent()` 寫入花蓮三段式內聯 `擬辦：` 時會洗掉前綴 ② `密等：密` 觸發警告但 `hits` 空白、漏攔 `0912-345-678` ③ `panel.js` 離線 `div.innerHTML` 解析 ④ 缺少敏感詞／本地 AI 行為紅隊測試 | `v0.5.16` | `edms-main.js`、`sensitive-review.js`、`panel.js`、`hualien-checks.js` #33、`test/akai-redteam.js`、`test/edms-memo-sim.js` 情境 7 |
| 2026-12-30 | 阿凱視角複檢 | M1/M3/M4/M5 | ① `密等及解密條件：密` 漏攔 ② `+886-912-345-678` 國際手機格式未攔 ③ `inspect()` 與 `local-ai.js` 未攔 `NO_PUBLIC_RE` ④ 處務公告 `hlcNewsDraft` 兩條接手路徑缺覆蓋確認與公開風險／防重複閘門 | `v0.5.17` | `sensitive-review.js`、`local-ai.js`、`panel.js`、`test/akai-redteam.js`、`test/hualien-checks.js` |
