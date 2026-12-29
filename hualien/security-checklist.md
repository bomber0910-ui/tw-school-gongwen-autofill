# 四條資安紅線自評表（花蓮林榮國小封閉測試版）

> 檢核對象：`d:\Antigravity\hualien-Od-helper\extension`（v0.4.1 封閉測試版）
> 上游基準：`https://github.com/cagoooo/tw-school-gongwen-autofill`（MIT 開源授權）
> 檢核原則：任一紅線未通過，**不得進入校內同仁實測階段**。

---

## 一、四條資安紅線檢核

| # | 資安紅線 | 檢查方式 | 狀態 | 備註 |
|---|---|---|---|---|
| 1 | **100% 本機運行、不接外部 AI** | 搜尋 `extension/` 內 `fetch`／`XMLHttpRequest` 與 DevTools `Network` 面板，確認無第三方 AI 或未知網域連線 | 🟡 靜態通過，待實測抓包複核 | 靜態掃描零 OpenAI／Gemini／Anthropic 端點 |
| 2 | **嚴禁碰觸自然人憑證 PIN 碼** | 確認無任何針對 `type="password"` 或憑證輸入框之讀取、暫存或自動填入；歸檔遇到憑證視窗必須自動暫停 | 🟡 靜態通過，待行政帳號實測 | 已修正 `options.html` 說明文字與花蓮無 `debugger` 行為一致 |
| 3 | **保留人工最後確認** | 確認送校網（`www.llps.hlc.edu.tw` / `www.flps.hlc.edu.tw`）不自動點擊發布／儲存；公文送出、退回、決行與歸檔最終「確定」皆由人工點擊 | 🟡 靜態通過，待雙校實測 | `edms-main.js` 改框紅提示人工點擊「確定」 |
| 4 | **最小權限與安全 DOM 渲染** | 確認 `manifest.json` 已 **移除 `debugger` 權限**，僅宣告雙測試校、`odis.hl.gov.tw`、`edms.hl.gov.tw`、`news.hlc.edu.tw`（`*.hlc.edu.tw` 列為可選權限）；外部文字禁用 `innerHTML` 直接注入 | ✅ 靜態通過 | `hlc-news.js` 零 `innerHTML`；`postMessage` 已鎖定 `POST_ORIGIN` |

---

## 二、權限清單備查（`extension/manifest.json`）

- **`permissions`**：`storage`、`downloads`、`nativeMessaging`（**已移除 `debugger`**）
- **`host_permissions`**：`https://www.llps.hlc.edu.tw/*`、`https://www.flps.hlc.edu.tw/*`、`https://odis.hl.gov.tw/*`、`https://edms.hl.gov.tw/*`、`https://news.hlc.edu.tw/*`
- **`optional_host_permissions`**：`https://*.hlc.edu.tw/*`（供未來其他自願試用之花蓮學校按需授權）

---

## 三、緊急停用步驟

若測試期間發現任何異常，或遇 `odis.hl.gov.tw` 系統改版：
1. 開啟 `chrome://extensions/`。
2. 將 **「公文自動填入小幫手（花蓮封閉測試版）」** 右下角開關切換為 **關閉**（或點選「移除」）。
3. 立即回歸 `odis.hl.gov.tw` 與校網原生介面手動操作。

---

## 四、自評簽核（校內封閉留存）

- 檢核日期：＿＿＿＿年＿＿月＿＿日
- 檢核人員（資訊組長／自願參與同仁）：＿＿＿＿＿＿＿＿
- 結論：☐ 通過，可進入 2–3 人封閉實測　☐ 暫停，待修正後重驗
