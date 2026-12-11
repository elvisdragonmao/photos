# Photos

由 Astro 伺服器端渲染的 Immich 活動相簿。

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm build
```

## 資料同步

複製 [.env.example](.env.example) 的設定到執行環境，將 `IMMICH_LIBRARY_ID` 設成 Immich 的活動照片外部相片庫 UUID。在 Immich 主機執行 `pnpm sync`。同步器以唯讀交易查詢 Immich 3.4 的 PostgreSQL 結構，匯出相簿裡可見的照片和具名人物。應用程式從 `PHOTOS_DATA_DIR` 讀取目錄與 WebP 圖片。圖片轉檔時移除 EXIF 等原始中繼資料。

開發環境可使用另外指定的本機目錄。正式環境用 Node 啟動 `dist/server/entry.mjs`，並在公開網域就緒時設定 `SITE_URL`。
