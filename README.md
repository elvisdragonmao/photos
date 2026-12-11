# Photos

由 Astro 伺服器端渲染的 Immich 活動相簿。

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm build
```

## 資料同步

複製 [.env.example](.env.example) 的設定到執行環境，將 `IMMICH_LIBRARY_ID` 設成 Immich 的活動照片外部相片庫 UUID。在 Immich 主機執行 `pnpm sync`。同步器以唯讀交易查詢 Immich 3.4 的 PostgreSQL 結構，匯出獲准公開的照片和具名人物。應用程式從 `PHOTOS_DATA_DIR` 讀取目錄與 WebP 圖片。圖片轉檔時移除 EXIF 等原始中繼資料。

每個活動資料夾的 `.albumprops` 使用 YAML。只有明確設定布林值 `public: true`，且 Immich 相簿名稱與該檔案的 `override_name`（未設定時為資料夾名稱）相符，照片才會納入公開網站。

```yaml
override_name: "20261030 獸無限 2026"
public: true
```

缺少檔案、缺少 `public` 或設定為 `false` 時，該資料夾的照片與人物標記就會從網站排除。同名相簿有歧義時也會排除。變更在下次成功同步後生效，可用 `sudo systemctl start photos-sync.service` 立即更新。 `IMMICH_PHOTOS_DIR` 是主機上放有 `.albumprops` 的相片庫根目錄，`IMMICH_IMPORT_PATH` 是它在 Immich 容器裡的路徑。

開發環境可使用另外指定的本機目錄。正式環境用 Node 啟動 `dist/server/entry.mjs`，並在公開網域就緒時設定 `SITE_URL`。

## 部署到 emfox

將 Git 版本展開到 `/srv/photos/releases/<commit>`，在該目錄執行 `pnpm install --frozen-lockfile` 和 `pnpm build`，再更新 `/srv/photos/current` 符號連結。資料保留在共用的 `/srv/photos/data`。

首次部署時，將 `/srv/photos/node` 連到 Node.js 22.23.4 或更新版執行檔。將三個 [systemd 單元](deploy/) 安裝至 `/etc/systemd/system`，並建立 `/etc/photos.env`。同步服務的執行帳號需能讀取 Immich 預覽圖並透過 Docker 執行唯讀查詢。網站服務以獨立的 DynamicUser 執行。

```sh
sudo systemctl daemon-reload
sudo systemctl start photos-sync.service
sudo systemctl enable --now photos.service photos-sync.timer
curl -fsS http://127.0.0.1:4327/
```

更新版本後執行 `sudo systemctl restart photos.service`。公開時，將反向代理指到 `127.0.0.1:4327`，在 `/etc/photos.env` 設定有效的 HTTPS `SITE_URL`，再重啟網站。公開站提供 `/robots.txt` 和含圖像網址的 `/sitemap.xml`。在未設定網址的預覽階段，可用 SSH 轉送同一個埠。
