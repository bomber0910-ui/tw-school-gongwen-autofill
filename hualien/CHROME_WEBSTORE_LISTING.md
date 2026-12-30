# Chrome 線上應用程式商店送審文案與檢核表（花蓮縣公文自動填入小幫手）

> 用途：直接複製貼入 Chrome Web Store Developer Dashboard。
> 上架策略：**先設為「不公開（Unlisted）」** 給林榮、豐裡實測「自動更新零撞卡」1–2 週，穩定後再切換為 **「公開（Public）」**。

---

## 一、商店基本資料（Store Listing）

- **名稱（Name）**：`花蓮縣公文自動填入小幫手`
- **簡短說明（Summary，132 字內）**：
  `協助花蓮縣國中小簡化公文簽辦、存檔命名、無障礙校網公告、處務公告轉草稿與本機 Email 轉寄。全程本機執行，不接外部 AI。`
- **類別（Category）**：`Productivity`（生產力工具）
- **主要語言（Language）**：`繁體中文（台灣）`
- **隱私權政策網址（Privacy Policy URL）**：
  `https://github.com/bomber0910-ui/tw-school-gongwen-autofill/blob/hualien/hualien/PRIVACY.md`
  *(※ 請先確認已將 `hualien/PRIVACY.md` 推上公開 GitHub 分支，並在無痕視窗確認可免登入開啟。)*
- **支援網站／原始碼網址**：
  `https://github.com/bomber0910-ui/tw-school-gongwen-autofill/tree/hualien`

### 詳細說明（Description）
```text
花蓮縣公文自動填入小幫手是專為花蓮縣各國中小行政同仁設計的非官方開源輔助工具（改作自桃園市石門國小阿凱老師之 tw-school-gongwen-autofill，MIT 授權）。

【核心功能】
1. 簽辦與會辦範本填入：一鍵帶入常用擬辦文字、檔號與決行層級，絕不自動送出。
2. 存檔與附件中文命名：解析本文 PDF，自動整理為易讀檔名並提供 4 種資料夾命名格式。
3. 無障礙校網公告草稿：將公文 PDF 或花蓮縣教育處處務公告（news.hlc.edu.tw）轉換為乾淨無障礙 HTML，帶入 XOOPS TadNews（/modules/tadnews/post.php），絕不自動發布。
4. 純本機 Email 轉寄草稿與 Google 日曆連結：整理重點與附件，自動跳過舊公文發文日。
5. 決行存查批次歸檔核對：預設全部不勾選，僅整句「如擬」標綠燈；遇自然人憑證視窗一律停下由人工點擊確認。
6. 處務公告 LINE 懶人包與防災／停班停課優先警示。

【資安與隱私原則】
- 100% 瀏覽器本機執行，不串接任何外部 AI 或第三方伺服器。
- 已移除 debugger 權限，不讀取內容、不儲存、不代填自然人憑證 PIN 碼。
- 無廣告、無追蹤，所有設定僅存於本機瀏覽器。
- 如遇系統改版或異常，可隨時於擴充功能管理頁關閉停用。

※ 本工具非花蓮縣政府或教育處官方資訊系統，公文送出、公告發布與歸檔確定前，請務必由使用者親自核對。
```

---

## 二、單一用途與權限審查理由（Privacy Practices）

### 單一用途說明（Single Purpose Description）
- **中文**：協助花蓮縣各國中小行政人員在縣屬公文系統與校網公告系統上，於本機端自動整理與填入表單草稿、檔名與無障礙公告內容，所有送出與發布動作皆由使用者人工確認。
- **English (Recommended for faster review)**：
  `Locally assists Hualien County (Taiwan) K-12 school staff with official document workflows: filling signing/announcement drafts, renaming downloaded attachments, converting public education announcements to accessible HTML, and preparing local email drafts. All final submissions require manual user confirmation.`

### 權限理由（Permission Justifications）

| 權限／主機 | English Justification (貼進後台) |
|---|---|
| `storage` | Stores user preferences locally (office, title, filing codes, reusable templates, UI toggles) and short-lived draft handoff metadata between local tabs. No data leaves the browser. |
| `downloads` | Saves renamed official document PDFs and attachments into the user's local `Downloads/公文` folder only when the user explicitly clicks the "Save" button. |
| `nativeMessaging` | Optional bridge to a user-installed local Windows converter (`tw.edu.hualien.gw_convert`) that converts Office attachments (.doc/.xls) to PDF using local LibreOffice/Office for web accessibility compliance. Never triggered if not installed. |
| `https://odis.hl.gov.tw/*` | Required to render helper buttons on Hualien County's Official Document Information System (ODIS) and fetch same-origin document attachments when triggered by the user. |
| `https://edms.hl.gov.tw/*` | Required to fill user-configured signing templates, filing codes, and show manual confirmation prompts in Hualien County's document editor (EDMS). |
| `https://news.hlc.edu.tw/*` | Required to extract public Hualien County Education Department announcements into accessible HTML drafts, LINE summaries, and Google Calendar links. |
| `https://*.hlc.edu.tw/*` | Required to inject the assistant drawer on Hualien County school websites running XOOPS TadNews (`/modules/tadnews/post.php`) so users can review and manually publish accessible announcement drafts. |

### 資料使用勾選（Data Usage Disclosure）
- 是否收集或傳輸使用者資料：**全部不勾選**（不收集個資、健康、財務、認證、通訊、位置、瀏覽紀錄或網站內容至遠端伺服器）。
- 下方三項認證聲明（不出售資料、不作無關用途、不作信用評估）：**全部勾選確認**。

---

## 三、商店視覺素材檢核表（送審前備妥）

- [x] **圖示（128×128 PNG）**：`extension/icons/icon128.png`
- [x] **截圖（已完成 3 張，精準 `1280×800` PNG，全數去識別化）**：
  1. `hualien/store-assets/store-screenshot-1-options.png`（設定頁總覽與一鍵環境檢查）
  2. `hualien/store-assets/store-screenshot-2-features.png`（6 大核心功能與花蓮獨家亮點）
  3. `hualien/store-assets/store-screenshot-3-security.png`（四條資安紅線與隱私承諾）
- [ ] **小型宣傳圖塊（Small promo tile，`440×280`）**：選填，建議準備。

---

## 四、送審前最後檢查（Pre-Submission Checklist）

1. 執行 `tools\build-store-zip.ps1` 產生純淨送審包 `release\hualien-Od-helper-STORE-v<版號>.zip`。
2. 確認腳本印出 `Audit : PASS`（無 `nss.js`、無 `flps-intake.js`、無 `flps-agent.cjs`、無 `debugger`、無單校網域）。
3. 先將 `hualien/PRIVACY.md` 推上公開 GitHub `hualien` 分支，用無痕視窗確認打得開。
4. 開發者後台「發布對象（Visibility）」先選 **「不公開（Unlisted）」** 送審；通過後請林榮、豐裡同仁實測一次**自動更新零撞卡**，再切換為 **「公開（Public）」**。
