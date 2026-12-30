# 花蓮縣學校版全系統健檢與 Debug 驗收報告（v0.5.5）

> 檢核範圍：`d:\Antigravity\hualien-Od-helper`（`extension/`、`hualien/`、`test/`，本機未推送 GitHub）
> 檢核日期：2026-12-29

## 一、本輪（反重力指揮官全面健檢）抓到並修復之問題

| # | 問題 | 位置 | 修復方式 |
|---|---|---|---|
| 1 | **殘留桃園學校網址範例**（`smes.tyc.edu.tw`、`ltes.tyc.edu.tw`） | `extension/options.html` (L281, L315, L317) | 全數改為通用佔位網址 `https://貴校網址/modules/tadnews/post.php` 與花蓮 XOOPS TadNews 說明 |
| 2 | **小校常見「教導處」漏列於處室選單** | `extension/options.html` (L306) | 與 `edition.js` `chiefPreset.office = '教導處'` 對齊，補入 `<option>教導處</option>` |
| 3 | **PIN 碼 FAQ 仍描述舊版自動點擊「確定」行為** | `extension/options.html` (L552) | 更新為花蓮版真實行為：已移除 `debugger` 權限，遇憑證視窗強制暫停框紅、由人工手動按下「確定」 |
| 4 | **殘留桃園／NSS 說明文字** | `extension/options.html` (L532, L548, L569–L570) | 對齊花蓮 XOOPS TadNews 說明（保留對阿凱老師・石門國小之致謝） |
| 5 | **使用者介面禁用詞殘留** | `extension/options.html` (L397, L562)、`extension/options.js` (L1497)、`extension/edms.js` (L945) | 改為「各處室／主辦公文同仁／一般使用者身分」 |
| 6 | **過時註解提及 `chrome.debugger`** | `extension/edms-main.js` (L840) | 更新註解以符合花蓮無 `debugger` 權限實作 |
| 7 | **`hualien/` 文件版號不一致** | `README.md`、`security-checklist.md`、`linrong-pilot-guide.md`、`qa-report.md` | 同步對齊 `v0.4.1` 與實際權限／測試狀態 |

## 二、尚未修正、待後續決定之觀察建議

1. **`options.js` 一鍵安裝 Word 轉 PDF 指令（L1492）**：目前仍指向 `cagoooo/tw-school-gongwen-autofill` 上游 `extension/native/`，而 `edition.js` 將 `convertHost` 設為 `tw.edu.hualien.gw_convert`；若校內同仁需使用自動轉 PDF 本機元件，須確認安裝腳本註冊名稱是否對齊。
2. **`package-lock.json` 有 2 行未提交異動**（移除 `"peer": true`）：屬 `npm.cmd install` 產生，不影響執行，可視需要還原或連同下次提交處理。
3. **縣市通用化（封測完成後必做）**：`manifest.json` 仍鎖定測試校 `llps.hlc.edu.tw`／`flps.hlc.edu.tw`，並將其他 `*.hlc.edu.tw` 設為 `optional_host_permissions`；待雙校實測穩定後依 `hualien/README.md` 清單轉為全縣通用版。
4. **真人環境實測（「沒驗到」項目）**：ODIS 簽辦頁、歸檔核對頁、附件／轉寄區之真實行政帳號 DOM 結構與 TadNews 送出草稿流程，以及 DevTools Network 實測抓包，仍需校內測試同仁協助驗證。

## 三、靜態掃描與測試結果

- **語法檢查（`node --check`）**：`extension/*.js` 全數 **14 / 14 通過**。
- **資安與殘留掃描（排除未掛載之 `nss.js`）**：
  - `tycg.gov.tw`／`tyc.edu.tw`／`smes`／`ltes`／桃園商店 ID：**0 處**
  - `chrome.debugger` / `"debugger"` 呼叫：**0 處**（僅餘 `background.js:454` 說明已移除之註解）
  - `postMessage(..., '*')` 寫死萬用字元：**0 處**
  - `eval(` / `new Function(`：**0 處**
  - 外部 AI API（OpenAI／Gemini／Anthropic）：**0 處**
- **自動化測試（`test/*.js` 共 27 支）**：
  - **20 支通過**：`attachment-names.js`, `edition-defaults.js`, `edms-fileno.js`, `hualien-checks.js`, `incoming-time.js`, `odis-batch-archive.js`, `odis-batch-pagination.js`, `odis-note-approval.js`, `odis-sign-late.js`, `odis-signmenu-close.js`, `odis-toggle.js`, `pdfjs-vendor.js`, `peer-features.js`, `review-templates.js`, `school-news-fab.js`, `school-safety-guards.js`, `seo-geo.js`, `setup-fix.js`, `sw-sim.js`, `unit.js`
  - **3 支屬花蓮刻意移除設計（預期差異）**：`edms-send.js`（無 `debugger` 自動點確定）、`diag-copy.js`（不含 NSS `content_scripts`）、`nss-unit.js`（排除桃園 NSS）
  - **4 支為需本機檔案參數之輔助腳本**：`a11y-axe.js`, `compare-all.js`, `native-host.js`, `test-parser.js`
