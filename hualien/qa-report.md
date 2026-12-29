# 第一波驗收報告（QA Report — 只挑刺、不幹活）

> 檢核範圍：`d:\Antigravity\hualien-Od-helper`（第 1、2、3 路成果）
> 檢核日期：2026-12-29

| # | 檢查項目 | 結果 | 說明 |
|---|---|---|---|
| 1 | `manifest.json` JSON 格式與權限 | **過** | `permissions` 僅 `storage`、`downloads`、`nativeMessaging`，**已移除 `debugger`**；`host_permissions` 鎖定 `https://www.llps.hlc.edu.tw/*` 與 `https://odis.hl.gov.tw/*`；`optional_host_permissions` 設為 `https://*.hlc.edu.tw/*` |
| 2 | `chrome.debugger` 呼叫 | **過** | 全 `extension/*.js` 掃描無任何實際呼叫（僅註解文字說明已移除） |
| 3 | 外部 AI API 連線 | **過** | 掃描 `api.openai` / `generativelanguage` / `anthropic` 皆為 0 筆 |
| 4 | JS 語法檢查（`node --check`） | **過** | `extension/background.js`、`extension/edition.js`、`tools/dom-scout-redacted.js` 皆通過 |
| 5 | 與「花蓮縣教育處行動平台」隔離 | **過** | 未修改 `d:\Antigravity\Director of Education` 任何檔案 |
| 6 | 檔案與規則一致性 | **留意** | 上游 `edms-main.js` 仍含舊的註解提及 `chrome.debugger` 與 `rtbcPIN_CODE`（目前**未掛載**於 `manifest.json`），待第 4 路收到偵察結構後決定移除或改寫 |
| 7 | 真實系統（`odis.hl.gov.tw` / `www.llps.hlc.edu.tw`）實測 | **沒驗到** | 需由林榮國小登入後執行 `tools/dom-scout-redacted.js` 貼回結構 JSON，才能進入第 4 路對接與實測 |
