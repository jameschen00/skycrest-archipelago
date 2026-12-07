# 天際群島 · Skycrest Archipelago

一款免建置、免安裝相依套件、直接使用 Three.js CDN Import Map 打造的 3D 滑翔翼探索網頁遊戲。  
A zero-build, zero-install 3D glider exploration game powered by Three.js CDN Import Map.

- **線上遊玩 / Live Demo**：https://jameschen00.github.io/skycrest-archipelago/

## 特色功能 / Features

- **群島與天空之島世界**：6 座海島、動態波浪海洋、松樹與岩石、漂移雲朵，以及 **4 座可降落的浮空天空之島**。
- **三種即時切換天空預設（`T` 鍵）**：
  - `Daylight / 白晝`
  - `Golden Sunset / 金色夕陽`
  - `Starlight / 星光`
- **滑翔翼物理與雙視角鏡頭**：支援跳躍、滑翔、能量加速（可飛上天空之島）、島嶼降落、貼地跟隨鏡頭（Chase）與可切換環繞鏡頭（Orbit）。
- **8 顆天際結晶與 Web Audio 合成音效**：無外部音檔依賴，收集水晶與飛行動態皆配有即時合成音效與毛玻璃風格 HUD。
- **開箱即用的 GitHub Pages 部署**：純靜態檔案架構（含 `.nojekyll`），直接從 `main` 分支根目錄發佈至 GitHub Pages。

## 操作方式 / Controls

| 按鍵 Key | 功能 Action |
| --- | --- |
| `W A S D` / `↑ ↓ ← →` | 移動與滑翔轉向 |
| `Space` | 跳躍／空中展開滑翔翼 |
| `Shift` | 地面衝刺／空中加速與升力推進 |
| `T` | 切換天空預設（白晝／金色夕陽／星光） |
| `C` | 切換鏡頭模式（跟隨 Chase／環繞 Orbit） |
| `M` | 切換音效靜音 |

## 上架到 GitHub Pages / Deploy to GitHub Pages

1. 在 GitHub 建立一個新的公開 Repository（例如 `skycrest-archipelago`）。
2. 在本機專案目錄推送程式碼：
   ```bash
   git remote add origin https://github.com/<你的帳號>/skycrest-archipelago.git
   git push -u origin main
   ```
3. 前往 GitHub Repository 的 **Settings → Pages**：
   - **方式 A（推薦，自動跑測試並部署）**：將 **Build and deployment → Source** 設為 **GitHub Actions**，推送後即會自動執行 `Deploy Skycrest Archipelago to GitHub Pages` 工作流程。
   - **方式 B（分支直接部署）**：將 **Source** 設為 **Deploy from a branch**，選擇 `main` 分支與 `/ (root)` 目錄。
4. 部署完成後，即可透過 `https://<你的帳號>.github.io/skycrest-archipelago/` 線上遊玩。

## 本機預覽與測試 / Local Development & Testing

```bash
# 執行地形、島嶼與水晶數學單元測試
node --test tests/world_math.test.mjs

# 啟動本機靜態伺服器預覽
python3 -m http.server 8765
```

接著在瀏覽器開啟 `http://localhost:8765`。

## 專案結構 / Project Structure

```text
.
├── .nojekyll                     # 停用 Jekyll，直接提供靜態 ES Modules
├── index.html                    # Three.js Import Map、行內 SVG 圖示與毛玻璃 HUD
├── src/
│   ├── terrain_math.js           # 純數學高度場、島嶼、天空之島與水晶座標
│   ├── world.js                  # 3D 世界場景與三種天空預設
│   ├── player.js                 # 滑翔翼物理、島嶼降落與雙鏡頭系統
│   ├── gameplay.js               # 8 顆發光水晶與 Web Audio 合成音效
│   └── main.js                   # 主迴圈、按鍵綁定與 HUD 更新
└── tests/
    └── world_math.test.mjs       # Node 內建測試套件單元測試
```

## License

MIT
