# 花蓮縣公文自動填入小幫手（封閉測試中）

改作自阿凱老師（桃園市龍潭區石門國民小學）的 [tw-school-gongwen-autofill](https://github.com/cagoooo/tw-school-gongwen-autofill)，MIT 授權。
架構比照 [臺中版（taichung）](https://github.com/jung915st/tw-school-gongwen-autofill/tree/taichung) 與 [彰化版（changhua）](https://github.com/hspsICT/tw-school-gongwen-autofill/tree/changhua) 社群分支格式整理。

適用花蓮縣公文整合資訊系統 `https://odis.hl.gov.tw/`（`/HOME/Home_Splitter.aspx`，GDMS 架構）與公文製作 `https://edms.hl.gov.tw/DocEditorHome`，校網公告對接 **XOOPS TadNews**（`/modules/tadnews/post.php`）。

> **非官方開源輔助工具聲明**
> 本工具為基層教育夥伴自發改裝與維護之開源輔助工具，**非花蓮縣政府或教育處官方資訊系統**，不採強制安裝。填寫與轉檔結果請由使用者自行檢核後再儲存、傳送或發布。若遇系統改版或瀏覽器更新導致異常，請於 `chrome://extensions/` 立即關閉停用並回歸原系統手動操作。

---

## 目前進度（v0.5.6 — 林榮國小／豐裡國小封閉測試中）

| 功能 | 目前狀態 |
| :--- | :--- |
| `manifest.json` 網域對齊（`odis.hl.gov.tw`、`edms.hl.gov.tw`、`news.hlc.edu.tw`） | ✅ 已完成（實測確認網址路徑） |
| 資安強化：移除 `debugger` 權限 | ✅ 已完成（靜態驗證通過，零 `chrome.debugger` 呼叫） |
| 校網公告（XOOPS TadNews `/modules/tadnews/post.php`） | 🟡 已依林榮國小偵察結構對接（`#news_title_input`、`editor_news_content`、`#end_day`、`#upform`），雙校實測中 |
| 處務公告（`news.hlc.edu.tw`）一鍵轉 TadNews 草稿＋無障礙 HTML | ✅ 已完成（v0.4.0 新增、v0.4.1 依阿凱老師 Issue #6 實測修正 `<br>` 換行與發文日過濾） |
| 花蓮特色工具：💬 LINE 懶人包／📅 加日曆／⚠️ 防災停班課優先警示 | ✅ 已完成（純本機產生、零外部 API、保留人工最後確認） |
| 純本機 8 類初審與智慧範本置頂（`flps-review.js` + `local-ai.js`） | ✅ 已完成（v0.5.4 強化：獨立 `flpsAI` 選配開關、背景 `allowFlps()` 雙重鎖、即時銷毀 session） |
| 豐裡選用校務站預覽與 `win-agy-cli` 橋接（`flps-intake.js` + `native/flps-agent.cjs`） | ✅ 已納入（預設關閉、不隨匯出移轉；至「我的設定」勾選「AI 與校務站（豐裡專用）」即可啟用） |
| 📥 存檔：本文與附件自動命名 | 🟡 封閉測試中（林榮／豐裡） |
| ✉ 轉寄：純本機 Email 草稿／Google 日曆 | 🟡 封閉測試中（林榮／豐裡） |
| ✍ 簽辦／會辦：便簽範本填入 | 🟡 封閉測試中（待行政同仁有待辦公文時實測與對照 DOM） |
| 🗄 歸檔核對（決行存查） | 🟡 封閉測試中（遇自然人憑證視窗強制暫停，由人工輸入 PIN 碼與按確定） |
| 跨校擴充（其他 `*.hlc.edu.tw` 學校） | ⏳ 預留 `optional_host_permissions`，待兩校穩定後開放 |

---

## 資安與隱私原則

1. **100% 瀏覽器本機執行，不接外部 AI**：公文內容不傳送至任何第三方伺服器。
2. **已移除 `debugger` 權限**：本版本僅宣告 `storage`、`downloads`、`nativeMessaging` 三項權限。
3. **不觸碰自然人憑證 PIN 碼**：絕不讀取、儲存或代填 PIN 碼，遇簽章視窗強制暫停等待人工操作。
4. **保留人工最後點擊**：送校網公告、公文傳送與歸檔「確定」皆由使用者親自確認。

---

## 安裝步驟（封閉測試版）

1. 下載封閉測試版 `.zip` 壓縮檔並解壓縮（**解壓縮後的資料夾請保留勿刪除**）。
2. Chrome 網址列開啟 `chrome://extensions/` → 打開右上角「**開發人員模式**」。
3. 點擊左上角「**載入未封裝項目**」→ 選取解壓縮後的資料夾（內含 `manifest.json`）。
4. 確認清單出現「**花蓮縣公文自動填入小幫手**」（`v0.5.6`）。
5. 在自動開啟的「我的設定」填寫：處室與職稱、貴校校網公告頁網址（例如 `https://學校網址/modules/tadnews/post.php`）、常用檔號與案次號、擬辦範本 → 按「**💾 儲存並套用**」。

*(※ 公開下載 Release 將於林榮國小與豐裡國小兩校封閉測試確認無誤後再行發布。)*

---

## 相關文件與偵察工具

- [互動式離線教學手冊](./花蓮縣公文自動填入小幫手_教學手冊.html)
- 封測 LINE 資訊圖表：[4 項重點確認](./assets/pilot-checklist-card1.jpg)、[更新 5 步驟＆四條資安紅線](./assets/pilot-update-security-card2.jpg)
- [林榮國小封閉測試說明](./linrong-pilot-guide.md)
- [四條資安紅線自評表](./security-checklist.md)
- [全系統 Debug 驗收報告](./qa-report.md)
- [去識別化 DOM 偵察腳本](../tools/dom-scout-redacted.js)（不含任何公文主旨、文號、姓名或輸入值）
- 已收集之去識別化結構：[主畫面](./scout-home.json)、[TadNews 公告頁](./scout-llps-tadnews.json)

---

## 正式發布前檢核（轉為「花蓮縣國中小通用版」）

> **待辦提醒**：目前為林榮國小／豐裡國小封閉測試期；兩校測試確認無誤、回報阿凱老師加入全國開源地圖前，**必須先完成以下通用化調整**：
> 1. **`manifest.json` 通用化**：將名稱維持為「花蓮縣公文自動填入小幫手」，移除測試校專屬網域（林榮／豐裡），並將校網網域改為花蓮縣通用規則（`https://*.hlc.edu.tw/*` 採 `host_permissions` 或 `optional_host_permissions` 策略一次定案）。
> 2. **說明與範例去單校化**：`edition.js`、`options.js`、`options.html`、`edms.js`、`odis.js` 內的範例信箱與網址改為通用佔位字（如 `a@school.hlc.edu.tw`、`https://貴校網址/modules/tadnews/post.php`）。
> 3. **去識別化複查**：確認無任何個人信箱、校內轉寄名單、真實檔號或含個資截圖。
> 4. **發布正式 Release**：打包通用版 `.zip` 上架 GitHub Releases，再回報 [上游專案](https://github.com/cagoooo/tw-school-gongwen-autofill)。

---

## 回報問題

回報時請僅描述「**哪一頁／哪個按鈕**」異常或附上經目視確認不含個資的偵察 JSON，**切勿上傳真實公文內容、文號、姓名或截圖**。
