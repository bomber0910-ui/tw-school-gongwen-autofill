# 花蓮縣公文自動填入小幫手 — 專案規範與 8 條鐵律

> 本檔為 `d:\Antigravity\hualien-Od-helper` 專屬永久規範。每次修改、打包、推送前**必須逐條自檢並盡全力主動找錯 Debug**，絕不再等外部老師抓蟲。

## 每次改版／打包／推送前必檢「8 條鐵律」

1. **隱私政策與程式行為 100% 一致（言行合一）**
   - 任何檔案只要存在外部 `postMessage`、外部網址、Native Host 或選配雲端行為，**即使預設關閉**，也必須在 `hualien/PRIVACY.md` 與設定頁如實揭露實際資料流向。
   - 必須清楚區分「純淨商店版（`tools/build-store-zip.ps1`）」與「GitHub 封測選配功能」。
2. **遵循行政院《使用生成式 AI 參考指引》**
   - 未經機關同意公開之資訊不得提供給雲端生成式 AI。
   - 優先使用 Chrome 內建本地模型（Gemini Nano）；所有 AI／外送入口必須先過 `flps-review.js` 本機攔截，且敏感詞清單須涵蓋**法定全稱與校務簡稱**（如性別事件、性騷擾、性侵害、家庭暴力、兒童及少年保護、校安通報、輔導紀錄、特殊教育學生鑑定、中輟等）。
3. **日期與文字解析必須跳過引用句、處理 `<br>` 與換行邊界**
   - 所有日曆／日期擷取（含 `parser.js` 與 `hlc-news.js`）必須逐句拆分，排除 `依據／字第／號函／函示／函知／函轉／發文日期／收文日期／奉核`。
   - 單句混寫引用日與活動日時，**寧可回傳 `null` 也絕不誤抓發文日**。
   - 公告段落解析必先將 `<br>` 換成 `\n`；頁碼／騎縫章過濾必須依字級與座標，不得誤刪換行研習代碼或日期。
4. **批示與狀態判斷採嚴格白名單、遇 `unknown` 必停**
   - 「如擬」等同意判斷一律整句嚴格比對，排除否定與條件句（如「不同意」「不可」「礙難同意」「請修正後如擬」）。
   - 批次歸檔／傳送未收到明確成功回報時一律暫停、**絕不自動重送**。
   - 關鍵操作確認必須檢查 `e.isTrusted`，防止程式誤觸。
5. **不亂猜別縣市／別處室預設值、零殘留**
   - 禁用或殘留檢查：`debugger` 權限、`tycg.gov.tw`、`tyc.edu.tw`、`smes`、`ltes`、桃園商店 ID `mgngigfchifffeiajgekeeadcoglcfbe`。
   - `edition.js` `convertHost` 與 `native/install-converter.ps1` `$name` 必須完全一致（`tw.edu.hualien.gw_convert`）。
   - 找不到處室編號時不得猜 `department_id=2`；`isMainDocName` 一律搭配 `.pdf` 副檔名檢查。
6. **最小權限、防禦性程式與 Null 安全**
   - 權限維持 `["storage", "downloads", "nativeMessaging"]`（零 `debugger`）。
   - 任何跨環境檔案（如 `local-ai.js`、`flps-review.js`）存取 `addEventListener` / DOM API 前必先做存在性判斷。
   - 讀取 `rtbcPIN_CODE` / `rtbcCASE_NO` / `RadButtonOK` 必做 null 安全防呆。
   - 選配開關（如 `flpsAI`）必須獨立命名、預設 `false`、背景 Service Worker 雙重驗證、匯出設定時自動剔除。
7. **用語規範與去識別化**
   - 正式名稱固定為「**花蓮縣公文自動填入小幫手**」。
   - 面向使用者的 UI、文件、截圖與通知，一律禁用「戰情室／戰情」「承辦」「系統管理員／管理員」。
   - 嚴禁提交真實公文主旨、文號、學校內網截圖或個人信箱。
8. **強制驗證閘門（先自己抓錯再交付）**
   - 每次修改後必跑：`node --check extension/*.js`（含 `native/flps-agent.cjs`）、`node test/hualien-checks.js`、`node test/unit.js` 及受影響模組測試。
   - 改到商店打包相關檔案時，必跑 `tools/build-store-zip.ps1` 並確認 `Audit : PASS`。
   - 對任何宣稱「沒問題」的功能，主動用**反例／極端值／缺欄／登出／否定句**自測一遍再回報。
