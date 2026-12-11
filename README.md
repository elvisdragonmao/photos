# Photos

以 Astro 伺服器端渲染的 Immich 活動相簿。網站使用同步後的公開目錄與圖片，可依活動和人物瀏覽。

## 本機預覽

使用 Node.js 22.23.4 或更新版本，以及 `package.json` 指定的 pnpm 版本。

```sh
pnpm install --frozen-lockfile
cp .env.example .env
node --env-file=.env node_modules/astro/bin/astro.mjs dev
```

未同步照片時也可預覽網站。上線前可執行 `pnpm test` 和 `pnpm build`。

## 網站設定

在 `.env` 或伺服器的環境設定檔中填入所需欄位。修改後重新啟動網站。

| 環境變數                                  | 用途                                                                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `SITE_URL`                                | 公開的 HTTPS 網址，例如 `https://photos.example.com`。網站用它產生 canonical、分享網址和圖片 sitemap。留空時禁止搜尋引擎索引。 |
| `SITE_NAME`、`SITE_BRAND`                 | 網頁標題與頁首品牌，預設為「活動相簿」與「PHOTOS」。                                                                           |
| `SITE_CREATOR`、`SITE_SOURCE_URL`         | 頁尾的製作者姓名與開放原始碼連結。各欄位可獨立設定。                                                                           |
| `PHOTO_LICENSE_NAME`、`PHOTO_LICENSE_URL` | 照片授權的顯示名稱與條款網址，兩項一起設定。兩項皆留空時隱藏授權區。                                                           |
| `PHOTO_LICENSE_NOTE`                      | 授權旁的簡短補充文字。                                                                                                         |
| `PHOTO_LICENSE_MARKER`                    | 若設定，只對 Immich 相簿描述中含有此文字的相簿顯示授權。比對不分大小寫。留空時，已設定的授權會套用至所有公開相簿。             |
| `PHOTO_PHOTOGRAPHER`、`PHOTO_CREDIT_TEXT` | 攝影者姓名與相簿署名，亦納入照片的搜尋中繼資料。署名文字可省略，網站會使用攝影者姓名產生。                                     |
| `UMAMI_SCRIPT_URL`、`UMAMI_WEBSITE_ID`    | Umami 的完整腳本網址與網站 UUID。兩項與 `SITE_URL` 皆已設定時才載入追蹤。                                                      |

若只要對相簿描述含有 `CC BY 4.0` 的相簿顯示同名授權，可使用以下設定。

```dotenv
PHOTO_LICENSE_NAME="CC BY 4.0"
PHOTO_LICENSE_URL=https://creativecommons.org/licenses/by/4.0/
PHOTO_LICENSE_MARKER="CC BY 4.0"
PHOTO_PHOTOGRAPHER="攝影者姓名"
```

## 資料同步

將 `IMMICH_LIBRARY_ID` 設成活動照片的 Immich 外部相片庫 UUID，並填好資料庫容器、預覽圖和照片目錄。`IMMICH_PHOTOS_DIR` 為主機上包含各活動資料夾的相片庫目錄，`IMMICH_IMPORT_PATH` 是同一個目錄在 Immich 容器中的路徑。在 Immich 主機執行同步。

```sh
node --env-file=.env --import tsx scripts/sync-immich.ts
```

同步器以唯讀交易查詢 Immich 3.4 的 PostgreSQL 結構，從獲准公開的相簿匯出照片和可見的具名、未命名人物。網站從 `PHOTOS_DATA_DIR` 讀取目錄、WebP 預覽與原尺寸 JPG。JPG 下載保留原始 JPEG 影像資料、色彩描述和方向，移除定位等中繼資料。更新至支援 JPG 下載的版本後，執行一次同步就會產生下載檔。

每個活動資料夾有一個 YAML 格式的 `.albumprops`。只有明確設定布林值 `public: true`，且 Immich 相簿名稱與 `override_name` 相符，照片才會納入公開網站。若省略 `override_name`，比對資料夾名稱。

```yaml
override_name: "20261201 範例活動"
public: true
```

缺少檔案、缺少 `public`、設定為 `false`，或 Immich 有同名相簿時，同步會排除該資料夾中的照片與人物標記。變更在下一次成功同步後生效。

## 部署到私人伺服器

### Docker Compose

從 GitHub Releases 下載同一版本的原始碼與 Docker 映像。Intel 或 AMD 主機選 `linux-amd64`，ARM 主機選 `linux-arm64`。可用一同發布的 `SHA256SUMS` 檢查下載檔案。解開原始碼後，將映像載入 Docker 並準備設定檔。

```sh
docker load -i /path/to/photos-v1.0.2-linux-amd64.tar.gz
cp .env.example .env
```

將 `.env` 裡的 `PHOTOS_DATA_DIR` 改成要存放相簿資料的主機目錄，例如 `./data`，並建立該目錄。網站容器以唯讀方式掛載它，同步容器則寫入同一份資料。若目錄由不同帳號管理，可設定 `PHOTOS_UID` 和 `PHOTOS_GID`。網站預設綁在 `127.0.0.1:4327`，可用 `PHOTOS_HTTP_PORT` 調整主機連接埠。

```sh
mkdir -p ./data
docker compose up -d photos
```

若要同步 Immich，在 Immich 主機填好 `IMMICH_PHOTOS_DIR`、`IMMICH_THUMBS_DIR` 和 `IMMICH_IMPORT_PATH`，再給腳本 PostgreSQL 容器名稱和外部相片庫 UUID。腳本會在主機向 Immich 的 PostgreSQL 執行唯讀查詢，並把結果傳給一次性同步容器。可用 cron 定期執行下列命令。

```sh
bash deploy/docker-sync.sh immich_postgres YOUR_LIBRARY_UUID
```

若網站與 Immich 部署在不同主機，可把同步產生的 `PHOTOS_DATA_DIR` 傳到網站主機，並維持其目錄結構。也可從原始碼建置映像，以 `docker build -t photos:1.0.2 .` 取代下載步驟。

### Node.js 與 systemd

網站可用 Node.js 常駐執行。可以和 Immich 放在同一台主機，也可以分開部署，讓網站讀取同步主機產生的 `PHOTOS_DATA_DIR`。

```sh
pnpm install --frozen-lockfile
pnpm build
node --env-file=.env dist/server/entry.mjs
```

Linux 主機可使用 [systemd 範例](deploy/)。範例從 `/srv/photos/current` 執行，從 `/etc/photos.env` 讀取環境變數，將 `/srv/photos/node` 指向 Node.js 執行檔，並把資料留在 `/srv/photos/data`。安裝前依主機調整路徑和帳號。同步服務預設使用 `photos-sync` 帳號，需要能讀取 Immich 預覽圖及相片庫、寫入 `PHOTOS_DATA_DIR`，並能透過 Docker 執行資料庫的唯讀查詢。網站服務以獨立帳號讀取同步結果。

將三個單元安裝到 `/etc/systemd/system` 後，啟用網站及每約 10 分鐘執行一次的同步計時器。

```sh
sudo systemctl daemon-reload
sudo systemctl start photos-sync.service
sudo systemctl enable --now photos.service photos-sync.timer
curl -fsS http://127.0.0.1:4327/
```

### 上線建議

- 將 Node.js 綁定到內部介面，由 Caddy、Nginx 等反向代理處理 HTTPS。若使用公開網域，填入 `SITE_URL` 並驗證 `/robots.txt`、`/sitemap.xml` 與分享連結。
- 先在內網驗證一個測試相簿，確認公開清單、人物標記和授權符合預期，再讓外部訪客存取。授權只套用部分相簿時，設定 `PHOTO_LICENSE_MARKER`。
- 把部署設定與建置版本分開保存，並備份環境設定檔和 `.albumprops`。更新後可用 `journalctl -u photos-sync.service` 檢查同步結果，並以 `sudo systemctl restart photos.service` 重新啟動站點。
