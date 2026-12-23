# DocHarbor Frontend

DocHarbor 的獨立前端專案，採用 Vue 3、TypeScript、Vite、Pinia、Tiptap 與 Nginx，內建企業級後台風格與 6 組主題色票（預設深色夜晚 `dark`）。後端位於獨立專案 `doc-harbor-backend`。

## 本機開發（Vite）

```powershell
npm ci
npm run dev
```

- 開發伺服器預設監聽 `http://127.0.0.1:5180`，並將 `/api` 代理至 `DOC_HARBOR_API`（預設 `http://127.0.0.1:8088`）。
- 若要連到遠端後端開發，可在啟動前設定環境變數：

```powershell
$env:DOC_HARBOR_API = 'http://10.0.1.20:8088'
npm run dev
```

## 獨立容器部署（Docker Compose + Nginx）

```powershell
Copy-Item .env.example .env
docker compose up -d --build
```

開啟 `http://localhost:5180`。Nginx 會將 `/api/` 與 `/health` 代理至 `BACKEND_UPSTREAM`（預設 `http://host.docker.internal:8088`，不可加尾端 `/`），讓瀏覽器維持同源請求與嚴格 CSP。

### 與獨立後端（doc-harbor-backend）配合設定

- **同機部署**：`doc-harbor-backend` 啟動於 `8088`，本專案使用預設 `BACKEND_UPSTREAM=http://host.docker.internal:8088` 即可。
- **跨機器部署**：
  1. 在本專案 `.env` 設定 `BACKEND_UPSTREAM=http://<後端IP>:8088`（勿加尾端 `/`），以及對外監聽 `BIND_ADDRESS` 與 `HTTP_PORT`。
  2. 依公司內網需求調整 `deploy/nginx-allowlist.conf` 的來源 IP 白名單。
  3. 在後端 `doc-harbor-backend` 的 `.env` 同步設定對應的 `PUBLIC_ORIGIN`、`ALLOWED_HOSTS` 與 `TRUSTED_PROXY_CIDRS`（指向本前端 Nginx 主機 IP）。

## 測試、建置與離線預覽

```powershell
npm run typecheck
npm test
npm run build
npm run build:preview
```

- `npm run build:preview` 會在 `work/share-preview/DocHarbor前端畫面預覽.html` 產出免後端的單檔離線互動預覽。
- E2E 測試：`npm run test:e2e`（可透過 `DOC_HARBOR_E2E_URL` 指定目標位址，預設 `http://localhost:5180`）。
