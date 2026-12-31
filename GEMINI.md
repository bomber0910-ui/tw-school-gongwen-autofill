# 花蓮縣公文自動填入小幫手 — 專案規範與 9 條鐵律

> 本檔為 `d:\Antigravity\hualien-Od-helper`（**花蓮縣公版，統一 `https://*.hlc.edu.tw/*`**）專屬永久規範。每次修改、打包、推送前**必須逐條自檢並先用真實行為測試抓錯**，絕不再等外部老師抓蟲。

## 每次改版／打包／推送前必檢「9 條鐵律」

1. **隱私政策與程式行為 100% 一致（言行合一）**
   - 花蓮縣公版維持 **100% 瀏覽器本機執行、零外部上傳、無單校選項**（已移除 `flps-intake.js`、`flps-agent.cjs`、`flpsAI`）。
   - `hualien/PRIVACY.md`、`extension/manifest.json` 與 `tools/build-store-zip.ps1` 必須完全一致；任何新增的儲存鍵（如 `hlRecentPosts`）只存必要摘要（如 SHA-256），不存明文敏感內容。
2. **遵循行政院《使用生成式 AI 參考指引》**
   - 未經機關同意公開之資訊不得提供給雲端生成式 AI。
   - 僅在瀏覽器支援時使用 Chrome 內建本地模型（Gemini Nano）；所有 AI 與校網公開發布前入口皆須先過 `sensitive-review.js` 8 大類敏感詞矩陣與 `checkPublicRisk()`。
   - 新增敏感詞時，必同步測試「**法定全稱＋簡稱＋口語替代說法＋夾空白斷行**」，並在提醒訊息列出**命中字詞**（個資數字自動遮蔽）。
3. **日期與文字解析必須跳過引用句、處理 `<br>` 與換行邊界**
   - 所有日曆／日期擷取（含 `parser.js` 與 `hlc-news.js`）必須逐句拆分，排除 `依據／字第／號函／函示／函知／函轉／發文日期／收文日期／奉核`。
   - 單句混寫引用日與活動日時，**寧可回傳 `null` 也絕不誤抓發文日**。
   - 公告段落解析必先將 `<br>` 換成 `\n`；頁碼／騎縫章過濾必須依字級與座標，不得誤刪換行研習代碼或日期。
4. **批示與狀態判斷採嚴格白名單、遇 `unknown` 必停**
   - 「如擬」等同意判斷一律整句嚴格比對，排除否定與條件句（如「不同意」「不可」「礙難同意」「請修正後如擬」）。
   - 批次歸檔／傳送未收到明確成功回報時一律暫停、**絕不自動重送**。
   - 關鍵操作確認必須檢查 `e.isTrusted`，防止程式誤觸。
5. **不亂猜別縣市／單校預設值、零殘留**
   - 禁用或殘留檢查：`debugger` 權限、`tycg.gov.tw`、`tyc.edu.tw`、`smes`、`ltes`、桃園商店 ID `mgngigfchifffeiajgekeeadcoglcfbe`、`豐裡`、`flps`、`llps`、`校務站`。
   - `edition.js` `convertHost` 與 `native/install-converter.ps1` `$name` 必須完全一致（`tw.edu.hualien.gw_convert`）。
   - 找不到處室編號時不得猜 `department_id=2`；`isMainDocName` 一律搭配 `.pdf` 副檔名檢查。
6. **最小權限、防禦性程式與 Null 安全**
   - 權限維持 `["storage", "downloads", "nativeMessaging"]`（零 `debugger`）。
   - 任何跨環境檔案存取 `addEventListener` / DOM API 前必先做存在性判斷。
   - 讀取 `rtbcPIN_CODE` / `rtbcCASE_NO` / `RadButtonOK` 必做 null 安全防呆。
   - 找不到目標寫入欄位（如花蓮三段式「擬辦」）時**必須安全停下提醒**，絕不退而覆蓋「主旨」或「說明」。
7. **用語規範與去識別化**
   - 正式名稱固定為「**花蓮縣公文自動填入小幫手**」。
   - 面向使用者的 UI、文件、截圖與通知，一律禁用「戰情室／戰情」「承辦」「系統管理員／管理員」。
   - 嚴禁提交真實公文主旨、文號、學校內網截圖或個人信箱。
8. **強制驗證閘門（先自己抓錯再交付）**
   - 每次修改後優先執行平行快速總檢：`node test/fast-check.js`（平行跑完 `akai-redteam.js`、`edms-memo-sim.js`、`hualien-checks.js`、`edms-fileno.js`、`unit.js` 與單校殘留掃描）；避免把 5 個以上步驟與打包指令塞進同一條長指令串，以免超過 10 秒掉進背景或遇重啟中斷。
   - 改到打包／權限／公版檔案時，必跑 `tools/build-store-zip.ps1` 並確認 `Audit : PASS` 與 `EXTENSION_AUDIT_ZERO_RESIDUALS`。
9. **阿凱式對稱性與行為模擬自診（防重複盲點）**
   - **改定位必全掃讀寫判空**：凡修改欄位或視窗定位邏輯（如 `findSignContentTarget`、`fileFrame`、`sendNextFrame`），必同步檢查所有相關函式（偵測、判空、覆蓋確認、寫入、清除）。
   - **能模擬行為就絕不只寫字串斷言**：對 DOM、CKEditor、分類／敏感詞邏輯，優先在 `test/edms-memo-sim.js` 或單元測試中以假 DOM／反例資料**實際執行**並驗證結果。

## 每次更新／推送／打包前強制閘門：「阿凱老師式檢核（含 Claude 視角紅隊）」

> **硬規則**：無論修正大小，**未完成下列 4 項檢核並於回覆中列出檢核結果前，嚴禁升版、打包 `.zip` 或推上 GitHub**。

1. **自動總檢**：每次改完必跑 `node test/fast-check.js`（涵蓋敏感詞變體、AI mock、多入口對稱、便簽／決行行為模擬與殘留掃描）。
2. **本次改動之「虛構資料／邊界反例」實測**：針對這次 `git diff` 碰到的每個函式，用**虛構公文／假 DOM／邊界輸入**實際跑一遍（例：全形／半形／換行 `\r\n`／缺欄位／重複前綴／已有原稿時是否會靜默覆蓋／空值與 HTML 跳脫），不可只跑舊測項就過關。
3. **獨立視角審查 `git diff`**：專查 5 類盲點——上下游多入口是否漏改（如 `confirmOverwrite`／`templateLooks`／`signText` 等對稱函式）、是否靜默覆蓋或危險退路、敏感詞與解析變體、文件／提示文字與程式行為是否言行合一、有無殘留單校／禁用詞／PIN 讀取。
4. **新反例永久入庫**：凡本次檢核或外部審查抓到的問題，第一時間補進 `test/akai-redteam.js` 或 `test/edms-memo-sim.js`，並於回覆簡列「過／修掉／未實機測」三項結果後再升版、打包與推送。
