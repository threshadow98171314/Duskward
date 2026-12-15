# Duskward 暮守

以 doublespeak games 的《[Gridland](https://github.com/doublespeakgames/gridland)》為基礎改作的網頁遊戲。白天消除方塊來蒐集資源、蓋房子，晚上則要靠消除方塊對抗怪物。

> 太陽正被名為「蝕日者」的黑暗一口一口啃食，白晝一天比一天短。你是餘暉谷最後一位守暮人：白天重建村落，夜晚在燈火下守住山谷，直到把太陽奪回來。

介面預設是繁體中文，可以在選單的「語言」切換成英文。完整的世界觀、玩法和美術規劃請見[設計文件](docs/DESIGN.md)，程式架構的改寫計畫請見[架構規劃](docs/ARCHITECTURE.md)。

## 線上試玩

https://threshadow98171314.github.io/Duskward/

每次推送到 `main`，GitHub Actions 會先跑型別檢查、程式檢查、測試和建置，全部通過才部署到 GitHub Pages（見 `.github/workflows/pages.yml`）。線上版不含左上角的除錯按鈕。

線上版可以裝在裝置上：在設定面板按「安裝到裝置」，iPhone 和 iPad 則用 Safari 的「分享 → 加入主畫面」。打開過一次之後，沒有網路也能玩；聲音在第一次播放時存下。

## 在本機執行

需要 Node.js 20.19 以上（建議 22）。第一次先安裝套件：

```bash
npm install
```

接著啟動開發伺服器：

```bash
npm run dev
```

然後打開 http://localhost:8140 。修改程式後，畫面會自動更新。

開發版左上角的紅色方塊是原作留下的除錯按鈕，點一下可以切換白天和黑夜。

### 常用指令

| 指令 | 用途 |
|---|---|
| `npm run dev` | 開發伺服器 |
| `npm run build` | 建置到 `dist/` |
| `npm run preview` | 在 http://localhost:8141 預覽建置結果 |
| `npm test` | 執行測試 |
| `npm run typecheck` | TypeScript 型別檢查 |
| `npm run lint` | ESLint 檢查 |
| `npm run check` | 依序執行型別檢查、ESLint 和測試 |

`tests/__snapshots__/simulation.test.ts.snap` 是盤面模擬的統計（連鎖長度、收穫、燈籠與日輪出現的頻率），以及每種怪物的單挑報表（要打多久、主角掉多少血）。改了規則或數值後，這個快照的差異就是改動的影響；確定要這樣改，再用 `npx vitest run -u` 更新。

## 專案結構

| 路徑 | 內容 |
|---|---|
| `index.html` | 遊戲頁面，也是 Vite 的進入點 |
| `src/app/` | 遊戲邏輯（ES 模組）。`engine` 是主流程，`gameboard` 是三消盤面，`world` 管世界與建築，`gamecontent` 存放資源和建築的資料，`story` 負責劇情，`tutorial` 是第一天的教學，`hints` 是閒置提示 |
| `src/app/locale/` | 語系檔（`zh-TW`、`en`），介面文字和劇情文字都在這裡 |
| `src/core/` | 規則核心（TypeScript）：盤面、時間、收穫、成長、戰鬥數值、戰場（主角與怪物的移動和戰鬥）、可指定種子的亂數和模擬，不碰畫面 |
| `src/content/` | 遊戲內容的資料：資源、建築、道具、法術與暮光技、怪物，以及美術工具寫出的精靈圖清單，載入時會檢查 |
| `src/render/` | 新的繪製層（TypeScript、canvas）：盤面、天空、建築、角色、特效與兩個魔王 |
| `src/platform/` | 用 TypeScript 新寫的平台層：存檔版本與升級、離線用的 service worker（建置時由 `vite.config.ts` 填進檔案清單），以及安裝成應用程式 |
| `src/ui/` | 新的介面元件（TypeScript）：狀態列、道具與法術按鈕、標題畫面、選單、劇情與抉擇、教學的光圈、滑鼠提示、錯誤復原畫面、畫面縮放（手機直拿時盤面填滿寬度），以及照精靈圖清單產生的介面圖示樣式 |
| `src/vendor/` | 沿用的第三方程式：Base64 |
| `public/` | 原樣發布的 CSS、圖片和音效 |
| `tests/` | Vitest 測試 |
| `docs/` | 設計文件和架構規劃 |
| `tools/brandgen.py` | 產生標題圖、徽章、favicon 和安裝用的圖示（`public/icons/`） |
| `tools/art/` | 美術工具：用 `python tools/art/build.py` 組裝精靈圖，`legacy/` 保留原作的圖和原始檔 |
| `.github/workflows/pages.yml` | 檢查並部署到 GitHub Pages 的流程 |

美術工具需要 Python 3，只用到標準函式庫。

## 與原作的差異

- 改名為 Duskward（暮守），並換上新的標題圖、徽章和 favicon
- 全新的「餘暉谷」世界觀：開場故事、燈守瑟菈的晨間日誌和事件劇情
- 繁體中文介面，可切換英文
- 新玩法：黃昏與結界、燈火資源、燈籠和日輪特殊方塊、影縛、連鎖與暮光技
- 怪物重新上色並改名，新增影魅、燈蛾、暮鴉三種怪物；每種怪物第一次出現時，瑟菈會在日誌裡介紹
- 墮落晨龍成為中魔王，打倒後留下晨光之心；最終魔王蝕日者只能用燈火的光擊敗，打倒後播放結局，可以接著玩新遊戲＋
- 黃昏抉擇：每天黃昏從瑟菈提出的三種祝福中挑一種，效果越強代價越重；祭壇三級後每晚只能帶兩個暮光技
- 夜晚導演：每晚依天數和主角強度出現不同的預兆（濃霧、流星雨、鴉群、影潮、無月之夜），在黃昏時先告訴玩家
- 劇情引擎：章節依條件觸發、對話有頭像與選項，選單可以重讀守暮日誌、查看怪物圖鑑
- 選擇有後果：收留旅人、拒絕或接受蝕教的交易，會影響當晚或整局；早上可以選擇先蓋哪一棟建築
- 三種結局：擊敗蝕日者後決定晨光之心的處置；太陽會隨天數被啃食，夜裡村莊亮著燈火
- 重玩價值：30 個成就（整台裝置共用）；開始新遊戲＋時可以立下誓約，讓整局更難、經驗更多；每天一場「今日挑戰」，同一天每個人的開局都一樣，撐過三夜計分，成績可以複製分享
- 平衡調整：長連鎖會逐漸收斂，動畫越連越快、點盤面可快轉；白天一步收齊四種以上資源會觸發豐收加成
- 新建築：守夜燈塔、黎明祭壇（各 3 級）
- 全新的彩色像素美術：暖色介面、天空與遠山、資源方塊、主角、所有建築與介面圖示
- 手機直拿時盤面放大到整個寬度，狀態排在盤面下方；可以安裝成應用程式，離線也能玩；音樂改在開始遊戲後才下載
- 建置改用 Vite 和 ES 模組，加入自動測試；存檔加上版本號，匯入代碼會先檢查
- 圖片和音效改讀 repo 內的檔案，不再依賴原作的 CDN
- 移除 Google Analytics 追蹤碼、分享按鈕、捐款連結和 doublespeak logo

## 授權與致謝

- 原作《Gridland》© doublespeak games，程式、遊戲設計與美術由 Michael Townsend 製作
- 音樂：Vince Nitro（http://rule2.the-back-row.com）
- 本專案沿用原作的 [Mozilla Public License 2.0](LICENSE)，修改過的原有檔案仍採用 MPL-2.0。「Gridland」以及 doublespeak games 的名稱和標誌不在授權範圍內。
