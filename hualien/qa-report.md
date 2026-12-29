# 花蓮縣學校版全系統 Debug 驗收報告（v0.1.3）

> 檢核範圍：`d:\Antigravity\hualien-Od-helper`（本機未推送 GitHub）
> 檢核日期：2026-12-29

## 一、本輪抓到並修復之真實 Bug

| # | 問題 | 根因 | 修復方式 |
|---|---|---|---|
| 1 | **研習代碼／日期換行被誤刪**（彰化教師回報同款 Bug） | `extension/parser.js` 的 `isJunkLine()` 無條件刪除 `/^\d+$/` 與 `/^\d{2,3}\/\d{1,2}\/\d{1,2}/` | 改為依頁面座標判斷（僅於頁首／頁尾 `y < 11%` / `y > 90%` 或右側 `x > 58%` 視為頁碼／收文章過濾），內文區換行數字與日期一律保留 |
| 2 | **`options.js` 漏認 TadNews 完整網址** | `hasFullNewsParams` 與 `createUrl` 保留條件只認 `op=school_content_create` | 補上 `/modules/tadnews/post.php` 辨識與完整保留 |
| 3 | **`school-news-fab.js` 未支援 TadNews** | 僅偵測桃園 `modules/school` 連結 | 新增 TadNews 偵測（`post.php` 不重複顯示；其他 `tadnews` 列表頁指向 `post.php`） |
| 4 | **`manifest.json` 注入範圍過寬** | `*modules/*` 把 `pdf.min.js` 注入全站非公告頁 | 收斂 `panel.js` / `bridge-main.js` 至 `*/modules/tadnews/post.php*`、`school-news-fab.js` 至 `*/modules/tadnews/*` |
| 5 | **`postMessage(..., location.origin)` 在 `null` origin 拋出 `DOMException`** | 在 `jsdom` / 沙盒 `iframe` 下 `location.origin === 'null'` | 在 `edms-main.js` 與 `edms.js` 新增安全常數 `POST_ORIGIN`（真實網址仍 100% 鎖定 `location.origin`） |
| 6 | **死碼清理** | 移除 `GW_TRUSTED_CLICK` 後殘留未使用的 `okPoint()` 與 `clickAllowed` | 乾淨移除 |

## 二、全套 23 支自動化測試結果

- **通過（20 / 23）**：
  `attachment-names.js`, `edition-defaults.js`, `edms-fileno.js`, `hualien-checks.js`, `incoming-time.js`, `odis-batch-archive.js`, `odis-batch-pagination.js`, `odis-note-approval.js`, `odis-sign-late.js`, `odis-signmenu-close.js`, `odis-toggle.js`, `pdfjs-vendor.js`, `peer-features.js`, `review-templates.js`, `school-news-fab.js`, `school-safety-guards.js`, `seo-geo.js`, `setup-fix.js`, `sw-sim.js`, `unit.js`
- **僅 3 支因花蓮「刻意移除桃園設計」而預期未過（非 Bug）**：
  1. `edms-send.js`：僅最後一項斷言「自動按確定完成歸檔」未過（因花蓮版刻意移除 `debugger` 權限、改由人工點擊「確定」）
  2. `diag-copy.js`：僅斷言 `content_scripts === 4`（含 NSS）未過（花蓮版刻意移除 NSS，為 `3`）
  3. `nss-unit.js`：花蓮版刻意移除桃園 NSS 模組（`/nss/*`）

## 三、打包產出

- **最新本機測試包**：`release/hualien-Od-helper-v0.1.3.zip`（762,203 bytes，已排除 `nss.js`）
- **GitHub 狀態**：依指示**尚未推送** `hualien` 分支，待確認後再推送。
