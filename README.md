# たびログ TABI LOG

填需求 → AI 規劃（每項都有備案）→ 自由調整 → 在地圖標出地點的旅行規劃網頁 app。
React + TypeScript + Vite + Tailwind + shadcn/ui + lucide-react + zustand + react-router。

## 在自己電腦執行

```bash
npm install
npm run dev
```

## 部署到 GitHub Pages

1. 在 GitHub 建立新的 repository（例如 `trip-notes`），把這個資料夾的內容推上去：
   ```bash
   git init
   git add .
   git commit -m "init"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/trip-notes.git
   git push -u origin main
   ```
2. 到 repository 的 **Settings → Pages**，把 **Source** 設成 **GitHub Actions**。
3. 到 **Actions** 分頁，等「Deploy to GitHub Pages」跑完（約 1–2 分鐘）。
   網址會是 `https://<你的帳號>.github.io/trip-notes/`。
4. 之後每次 push 到 `main` 都會自動重新部署。

### 加上 Google 地圖（選填）

1. 到 Google Cloud Console 啟用 **Maps JavaScript API**，建立 API 金鑰。
2. 金鑰的「網站限制」設成 `https://<你的帳號>.github.io/*`，API 限制只勾 Maps JavaScript API。
3. 到 repository 的 **Settings → Secrets and variables → Actions → New repository secret**，
   名稱 `VITE_GOOGLE_MAPS_API_KEY`，值貼上金鑰。
4. 到 **Actions** 重新執行部署（或 push 任何修改）。

### 交通時間估算（選填，用同一把地圖金鑰）

交通項目會用 Google 估算開車（含路況）與大眾運輸的移動時間，出發前 30 分鐘內會重新估算，並依預估抵達時間順延後面的項目；比計畫晚 15 分鐘以上或路況壅塞時顯示紅色提醒。
1. Google Cloud Console 啟用 **Routes API**。
2. 地圖金鑰的「API 限制」加勾 **Routes API**。

### 地點照片（選填，用同一把地圖金鑰）

每個景點／餐廳／住宿方案展開後會顯示 Google 地圖上的地點照片。
1. Google Cloud Console →「API 和服務 → 程式庫」啟用 **Places API (New)**。
2. 到地圖金鑰的「API 限制」，除了 Maps JavaScript API，再勾 **Places API (New)**。
照片只在展開方案時載入，並在瀏覽器快取 7 天，以節省用量。

沒有金鑰時會用 SVG 示意地圖，並可用「Google 地圖開啟」連結或匯出 KML 到 Google 我的地圖。

## Google Drive 同步

行程會存成你雲端硬碟裡的「行程手帖 trip-notes.json」，手機和電腦登入同一個 Google 帳號就會自動同步（以每個旅程最後修改的為準，刪除也會同步）。
只使用 `drive.file` 權限：app 只能存取它自己建立的檔案，看不到雲端硬碟的其他內容。

一次性設定（約 10 分鐘）：

1. 到 [Google Cloud Console](https://console.cloud.google.com/) 建立專案（名稱隨意，例如 trip-notes）。
2. 「API 和服務 → 程式庫」搜尋 **Google Drive API** → 啟用。
3. 「Google Auth Platform」（舊名「OAuth 同意畫面」）→ 開始設定：
   - 應用程式名稱：行程手帖；使用者支援電子郵件：你的 Gmail
   - 目標對象：**外部**
   - 完成後到「目標對象 → 測試使用者」加入你自己（和家人）的 Gmail。
4. 「用戶端 → 建立用戶端」→ 應用程式類型 **網頁應用程式** →「已授權的 JavaScript 來源」加入：
   - `https://<你的帳號>.github.io`
   - `http://localhost:5173`（本機開發用，選填）
5. 複製「用戶端 ID」（結尾 `.apps.googleusercontent.com`），二選一：
   - 到 repository 的 Settings → Secrets and variables → Actions 新增 `VITE_GOOGLE_CLIENT_ID`，重新部署；或
   - 打開網站，按右上角雲朵按鈕直接貼上（只存在那台裝置的瀏覽器）。
6. 按雲朵 →「連線 Google Drive」→ 選帳號。出現「Google 尚未驗證這個應用程式」是因為 app 是你自己建立的，按「繼續」。

Google 授權約 1 小時過期，過期後雲朵會出現黃點，按「重新連線」即可；期間的修改先存在本機，連線後自動合併。

## 從雲端硬碟讀取 Gemini 產生的行程

1. Google Cloud Console 啟用 **Google Picker API**，並在地圖金鑰的「API 限制」加勾它（Google Drive API 在設定同步時已啟用）。
2. 在 Gemini 貼上提示詞，回覆下方按「分享與匯出 → 匯出至文件」。
3. 回到たびログ：「交給 AI 規劃」第 3 步，或首頁「匯入行程檔」，按「從雲端硬碟讀取」選那份文件即可。
app 只會讀你在選擇器裡選的那一個檔案。

## 天氣預報

出發前 7 天起到回程日，每天顯示天氣（Open-Meteo，免金鑰），每天第一次開啟時自動更新。

## 資料

從首頁進入「資料管理」，或在旅程的更多動作中開啟「版本紀錄與資料管理」。

- 新版首次啟動會在同一個網站和瀏覽器讀取原有 `trip-notes`，逐筆寫入 IndexedDB 並核對。舊資料會保留在 localStorage，之後的修改只寫入新庫。升級前請關閉其他舊版分頁，避免新舊版分開編輯。
- 「備份全部旅程」下載目前所有旅程，含勾選、備案、班次、費用與備註。還原會建立新副本，已連線時也會同步到 Drive。旅程選單的分享 JSON 只用於交換行程。
- 編輯前自動保存版本，連續編輯每 10 分鐘合併一次。匯入取代、重設和雲端取代前會另存。每趟保留最近 20 版，刪除後的旅程另放入回收桶 30 天。版本與回收桶僅存本機，請定期將備份檔存到其他裝置。
- 正式建置首次連線可快取程式，待資料管理顯示已快取後，可離線開啟、修改並在重新連線時嘗試同步。外部照片、天氣與即時交通需要網路。
- 雲端沿用 v2 單檔和原有小工具。以整趟旅程的修改時間決定版本，避免在手機與電腦同時編輯同一趟。發現內容有差異時可到版本紀錄尋找先前的副本。

建置前自動執行測試，亦可單獨執行 `npm test`。詳見 [功能與架構](docs/tabilog.md)。
