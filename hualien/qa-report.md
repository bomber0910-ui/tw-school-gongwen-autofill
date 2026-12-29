# 花蓮縣學校版驗收報告（v0.1.2 QA Report — 只挑刺、不幹活）

> 檢核範圍：`d:\Antigravity\hualien-Od-helper`（`v0.1.2` 架構盤點與修正）
> 檢核日期：2026-12-29

| # | 檢查項目 | 結果 | 說明 |
|---|---|---|---|
| 1 | `manifest.json` JSON 格式與權限 | **過** | v0.1.2；`permissions` 僅 `storage`、`downloads`、`nativeMessaging`（**無 `debugger`**）；`host_permissions` 含 `odis.hl.gov.tw`、`edms.hl.gov.tw` 與兩所封測校；`optional_host_permissions` 預留 `https://*.hlc.edu.tw/*` |
| 2 | TadNews 網址處理一致性 | **過** | 已修復 `options.js` 與 `background.js` 漏判問題，皆保留 `/modules/tadnews/post.php`，不再誤導向桃園 `/modules/school/` |
| 3 | 單校殘留與桃園網域清理 | **過** | `test/hualien-checks.js` 掃描全部 13 支 JS 檔：**0 筆**桃園網域殘留、**0 筆**寫死 `llps.hlc.edu.tw` / `flps.hlc.edu.tw` |
| 4 | `chrome.debugger` 死碼與 `postMessage` 加固 | **過** | 已移除 `edms-main.js` / `edms.js` 的 `GW_TRUSTED_CLICK` 死碼與誤導性「PIN 已記住」文案；全 `extension/*.js` **0 筆** `postMessage(..., '*')` |
| 5 | 外部 AI API 與 `innerHTML` 稽核 | **過** | **0 筆**外部 AI API；28 處 `.innerHTML =` 皆為靜態常數、已跳脫 `esc(...)` 或本機 `parser.js` 輸出，未見直接注入外部 `fetch` 文字之 Blue Argon 破口 |
| 6 | 全檔案 JS 語法檢查 | **過** | 13 支 `extension/*.js` 全數通過 `node --check` |
| 7 | 打包瘦身 | **過** | `release/hualien-Od-helper-v0.1.2.zip`（762,273 bytes）已排除未使用之 `nss.js`（約減少 15.5 KB） |
| 8 | 與「花蓮縣教育處行動平台」隔離 | **過** | 未修改 `d:\Antigravity\Director of Education` 任何檔案 |
| 9 | 真實簽辦／會辦／歸檔實機測試 | **沒驗到** | 需由林榮國小、豐裡國小行政同仁於有待辦公文時實測驗證 |
