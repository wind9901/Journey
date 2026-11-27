# 行程手帖 TRIP NOTES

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

沒有金鑰時會用 SVG 示意地圖，並可用「Google 地圖開啟」連結或匯出 KML 到 Google 我的地圖。

## 天氣預報

出發前 7 天起到回程日，每天顯示天氣（Open-Meteo，免金鑰），每天第一次開啟時自動更新。

## 資料

所有資料存在瀏覽器的 localStorage，請用「匯出 JSON」備份；手機和電腦之間不會自動同步，可用匯出／匯入搬移。
