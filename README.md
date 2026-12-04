# 弈间 · Yijian Game Hall

> 一室清风，几局闲棋。

一个用 **Electron + Vue 3** 做的单机游戏合集，同时支持 PC / 手机局域网联机、三人斗地主和四人麻将。不需要账号，不需要互联网，没有广告和弹窗，打开就能玩。当前收录二十二款小游戏，先把「一个人也能安静玩一局」这件事做好，再加几张局域网牌桌。

![弈间游戏大厅](docs/screenshots/home.png)

## 已收录

| 游戏 | 类型 | 模式 | 完成度 |
| --- | --- | --- | --- |
| 五子棋 | 棋类 | 人机 / 双人同屏 / 局域网 1v1 | 15 路棋盘、三档 AI、悔棋、棋谱 |
| 中国象棋 | 棋类 | 人机 / 双人同屏 / 局域网 1v1 | 完整走子与将军判定、三档 AI、棋谱、悔棋 |
| 斗地主 | 牌类 | 单机 + 2 AI / 局域网 3 人 | 叫地主、完整牌型、AI 出牌、炸弹倍数、出牌记录、三人手牌隔离 |
| 麻将 | 牌类 | 单机 + 3 AI / 局域网 4 人 | 136 张推倒胡、吃碰杠胡、自摸点炮、七对、流局、四人手牌隔离 |
| 四子棋 | 棋类 | 人机 / 同屏 / 局域网 1v1 | 7×6 棋盘、三档 AI、四子连珠判定 |
| 黑白棋 | 棋类 | 人机 / 同屏 / 局域网 1v1 | 8×8 棋盘、夹子翻转、跳过与终局判定 |
| 井字棋 | 棋类 | 人机 / 同屏 / 局域网 1v1 | 3×3 棋盘、三档 AI、快速一局 |
| 数独 | 益智 | 单人 | 三档难度、唯一解生成、提示、计时与最佳成绩 |
| 打地鼠 | 休闲 | 单人 | 45 秒、连击、命中率、最高分 |
| 太空射击 | 休闲 | 单人 | 自动开火、敌机波次、生命、等级与最高分 |
| 俄罗斯方块 | 休闲 | 单人 | 七种方块、消行、等级加速、暂存、最高分 |
| 打砖块 | 休闲 | 单人 | 挡板反弹、砖块关卡、生命、最高分 |
| 数字华容道 | 益智 | 单人 | 4×4 滑块、保证有解、步数 / 计时 |
| 2048 | 休闲 | 单人 | 方向键 / 滑动、撤销、最高分 |
| 贪吃蛇 | 休闲 | 单人 | 20×20 棋盘、加速、暂停、触屏方向键 |
| 翻牌记忆 | 益智 | 单人 | 三种难度、计时、最佳步数 |
| 扫雷 | 益智 | 单人 | 三种难度、首次安全、右键插旗、双击翻格 |
| 海战棋 | 棋类 | 单人 + AI | 10×10 海图、随机布阵、五艘战舰、命中 / 击沉提示 |
| 点灯 | 益智 | 单人 | 5×5 灯阵、十字翻转、步数 / 计时 / 最佳成绩 |
| 猜色 | 益智 | 单人 | 四色排列、黑 / 白反馈、十次机会、最佳成绩 |
| 独立钻石棋 | 益智 | 单人 | 十字棋盘、跳吃、可落点提示、剩余棋子 |
| 国际象棋 | 棋类 | 人机 / 双人同屏 | 完整走子、将军 / 将死、王车易位、吃过路兵、升变 |

![斗地主](docs/screenshots/doudizhu.png)

![斗地主三人联机](docs/screenshots/doudizhu-online.png)

![麻将四人联机](docs/screenshots/mahjong-online.png)

## 技术栈

- **Electron 45.6.1**：桌面壳、无边框窗口、自定义标题栏、最小化 / 最大化 / 关闭 IPC。
- **Vue 3.5**：Composition API + `<script setup>`，按游戏拆分为异步加载的视图。
- **Vite 7**：开发服务器与生产构建，`base: './'` 以适配 Electron 的 `file://` 加载。
- **Node.js `net` + `ws`**：主进程里的局域网房间服务。电脑端走 TCP，手机 / 平板走 WebSocket；IP + 端口 + HMAC 口令握手。
- **PWA / Capacitor**：同一套 Vue 代码可安装为手机网页应用，也可用 Capacitor 打包 Android / iOS。
- **Canvas 2D**：五子棋棋盘、贪吃蛇和场景绘制，避免引入图片资源。
- **原生 CSS**：整套视觉系统、四套主题变量、动画、响应式布局，无 UI 框架。
- **中英文 i18n**：轻量文案层 + 英文游戏目录，不依赖第三方国际化库。
- **Web Audio API**：合成点击、落子、翻牌、胜负音效，以及可调音量的环境背景音乐，没有外部音频文件。
- **localStorage**：保存累计对局、胜率、各游戏最佳成绩、最近玩过的游戏和界面主题。

## 快速开始

环境要求：**Node.js 22.12+**、npm 10+。Windows 10/11 可直接运行。

```bash
npm install
npm run dev
```

`npm install` 会通过 `postinstall` 自动准备 Electron 运行时；`npm run dev` 会同时启动 Vite 开发服务器和 Electron 窗口，修改 Vue 代码会自动热更新。

Windows 下也可以直接双击项目根目录的：

- `启动游戏.lnk`（推荐）：直接调用本机 Node 启动开发服务器和 Electron，不经过批处理解析。
- `启动游戏.bat`：效果相同；如果 Windows 弹出「无法验证发布者」的安全警告，点击「运行」即可。
- `启动网页版.lnk` / `启动网页版.bat`：启动 Vite 网页预览（可加入电脑房间，不能创建房间）。

> 如果 Electron 进程被系统安全策略拦截，开发脚本会保留 Vite，并自动打开浏览器预览。此时可以正常玩单机部分，但局域网联机必须等 Electron 桌面版成功启动。
>
> 部分 Windows 机器需要右键 `启动游戏.lnk` → **以管理员身份运行**，Electron 才能创建窗口。

### Electron 下载较慢时

Electron 安装包体积较大，国内网络可以在安装前设置镜像：

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm install
```

如果只想在浏览器里预览界面和玩：

```bash
npm run dev:web
# 打开终端里显示的 http://127.0.0.1:5173
```

### 常用脚本

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | Vite + Electron 开发模式 |
| `npm run dev:web` | 只启动浏览器预览 |
| `npm run dev:mobile` | 启动局域网可访问的 Vite，手机同网段可打开 |
| `npm run serve:lan` | 构建后用局域网 IP 提供静态预览 |
| `npm run mobile:sync` | 构建并同步到 Capacitor 原生工程 |
| `npm run build` | 构建到 `dist/` |
| `npm start` | 用 Electron 加载已构建的 `dist/` |
| `npm run preview` | 用本地静态服务器预览 `dist/`（默认 4173 端口） |
| `npm test` | 运行游戏规则测试 |
| `npm run pack` | 打包为未安装的 Electron 程序（`release/win-unpacked`） |
| `npm run dist` | 打包 Windows NSIS 安装程序到 `release/` |

> `npm start` 和 `npm run dev` 会自动清除 `ELECTRON_RUN_AS_NODE` 环境变量，避免在某些 IDE / Agent 终端里 Electron 被当成 Node 启动。

## 手机 / 平板

同一套 Vue 页面已经做了移动端布局，并增加了 PWA 清单、Service Worker 和 Capacitor 配置。

![手机端](docs/screenshots/mobile.png)

### 手机浏览器 / PWA

```bash
npm run dev:mobile
# 手机与电脑同一 Wi-Fi，打开 http://电脑局域网IP:5173/
```

生产预览：

```bash
npm run serve:lan
# 手机打开 http://电脑局域网IP:4173/
```

手机端可以正常单机玩，也可以在「局域网联机」里**加入电脑创建的房间**。所有联机游戏还支持**手机之间直接配对**，不需要电脑。PWA 的“安装到主屏幕”和离线缓存需要 HTTPS 或 localhost；局域网 HTTP 下游戏可以运行，但浏览器不会注册 Service Worker。

### 手机直连（无需电脑）

五子棋、中国象棋、井字棋、四子棋、黑白棋支持 1v1；斗地主支持 3 人、麻将支持 4 人，都可以由一台手机当房主：

1. 所有手机打开同一款游戏 → 局域网联机 → 手机直连
2. 房主点「创建手机房间」，生成第一位玩家的配对码
3. 对方加入并生成应答码；房主粘贴后点「完成连接」
4. 斗地主 / 麻将房主继续点「邀请下一位玩家」，依次连接剩下 2–3 台手机
5. 玩家到齐后，房主点「开始对局」

配对基于 WebRTC DataChannel，不经过电脑和服务器，所有手机需要在同一个 Wi-Fi 下。房主手机负责校验对局，其他手机接收自己的棋局 / 手牌快照。

![手机直连](docs/screenshots/mobile-p2p.png)

### Capacitor 原生壳

Android 工程已经生成在 `android/`，iOS 工程已经生成在 `ios/`。

Android：

```bash
npm run build
npm run mobile:sync       # 构建并同步到原生工程
npx cap open android      # 用 Android Studio 打开
```

如果要从头生成 Android 工程：

```bash
npx cap add android       # 仅在 android/ 不存在时执行
```

iOS（需要 macOS + Xcode）：

```bash
npm run build
npx cap sync ios
cd ios/App
pod install
open App.xcworkspace
```

如果要从头生成 iOS 工程：

```bash
npx cap add ios           # 仅在 ios/ 不存在时执行
```

原生工程生成后，Android 需要允许局域网明文 WebSocket（`android:usesCleartextTraffic="true"`）；iOS 需要本地网络权限与 ATS 例外：

```xml
<!-- iOS Info.plist -->
<key>NSLocalNetworkUsageDescription</key>
<string>用于加入同一局域网内的游戏房间</string>
<key>NSAppTransportSecurity</key>
<dict>
  <key>NSAllowsLocalNetworking</key>
  <true/>
  <key>NSAllowsArbitraryLoadsInWebContent</key>
  <true/>
</dict>
```

Capacitor 配置已开启 `server.cleartext` 和 `allowMixedContent`。

### 跨端联机

- **电脑创建房间**：电脑端打开游戏 → 局域网联机 → 创建房间。
- 电脑房主的面板会显示两个端口：
  - **PC 端口**：电脑端加入时填写。
  - **手机端口**：电脑端口 + 1，手机 / 平板加入时填写。
- 手机端打开同一款游戏 → 局域网联机 → 加入房间 → 填电脑 IP、手机端口、口令。
- 电脑房主统一校验对局，手机只接收自己的手牌 / 棋局快照；断线结束本局。
- 电脑式局域网房间由电脑创建；手机可以加入，也可以由手机使用「手机直连」创建 1v1 / 三人斗地主 / 四人麻将房间。浏览器和手机 WebView 不能监听电脑式 WebSocket 端口，但手机直连使用 WebRTC，不需要监听端口。

## 界面风格

标题栏右上角的调色盘按钮可以切换四套主题，切换会立即生效，**不会中断正在进行的对局**，也不会重置棋盘或手牌。选择会保存到 `localStorage`，下次打开自动恢复。

| 主题 | 风格 |
| --- | --- |
| 墨玉 | 深青棋室，暖金点缀（默认） |
| 夜航 | 深蓝夜色，冷光如星 |
| 朱砂 | 暖红旧纸，灯下对弈 |
| 宣纸 | 浅米纸色，墨绿清雅，适合白天 |

![界面风格](docs/screenshots/mobile-themes.png)

主题通过 `html[data-theme]` 和 CSS 变量实现；标题栏、游戏面板、弹窗、按钮、输入框、底部操作栏会同步换色。WebRTC / 局域网对局状态保存在 Vue 内，不依赖主题，因此可以在对局中随时切换。

## 自动托管

斗地主和麻将支持本机玩家托管：

- 游戏顶部点「托管」后，轮到该玩家时会自动叫分 / 出牌，或自动摸打、吃碰杠胡
- 再点「取消托管」立即恢复手动操作
- 单机、四人麻将、三人斗地主、电脑房间、手机直连都可用
- 托管只操作本机玩家，不代替其他玩家；联机时仍由房主校验每一步
- 托管期间仍可随时取消，不会跳过对局结算

## 声音与语言

标题栏新增设置入口（齿轮）：

- **界面语言**：中文 / English，立即生效并记住选择
- **音效音量**：落子、按钮、结果提示音独立调节
- **背景音乐**：默认关闭，可单独开启并调节音量；使用 Web Audio 生成低音量环境音乐，不需要音频文件
- 设置保存在本机，不会因为切换主题或开始新对局而重置

中英文目前覆盖标题栏、大厅、游戏目录、规则、主题、设置和通用结果弹窗；部分对局内的动态状态文案仍以中文为主，后续可以继续补齐。

## 局域网联机

**当前支持：五子棋 1v1、中国象棋 1v1、四子棋 1v1、黑白棋 1v1、井字棋 1v1、斗地主 3 人、麻将 4 人。** 玩家在同一局域网内，不需要账号，也不需要外网或中转服务器。

### 创建房间

1. 打开五子棋、中国象棋、四子棋、黑白棋、井字棋、斗地主或麻将，点击右上角「局域网联机」。
2. 选择「创建房间」，设置监听端口（默认 `8765`）和至少 4 位口令。
3. 创建后，把界面上的 **本机局域网 IP + 端口 + 口令** 发给其他玩家。
4. 对手打开同一款游戏，点击「局域网联机」→「加入房间」，填入三项信息。
5. 棋类满 1 位对手、斗地主满 2 位、麻将满 3 位后，房主点击「开始对局」。

### 网络说明

- 房主监听 `0.0.0.0:<端口>`，对方通过局域网 IP 直连；数据只经过这两台机器。
- 口令不会以明文传输：服务端发出随机 challenge，双方用 **HMAC-SHA256** 计算证明，再通过恒定时间比较校验。
- 棋局数据本身没有额外加密，仅建议在可信家庭 / 办公局域网内使用。
- 房间人数：棋类 1 名对手；斗地主 2 名；麻将 3 名。房主关闭窗口、点击「断开联机」或离开游戏页面时房间自动关闭。
- 斗地主和麻将由房主统一发牌、校验操作，只把每位玩家自己的手牌发给对应设备，其他玩家只能看到剩余张数。
- Windows 首次创建房间时可能弹出防火墙提示，请允许「专用网络」访问。
- 如果连接失败，依次检查：双方在同一网段、IP 是否正确、端口是否被占用、防火墙是否放行、口令是否一致。
- 浏览器预览和手机端可以加入电脑房间；创建电脑式房间需要 Electron 桌面版。
- 手机之间可以用「手机直连」直接配对，1v1 和三人斗地主 / 四人麻将都不需要电脑。

> 斗地主和麻将都已支持多人联机：斗地主为房主 + 两位挑战者，麻将为房主 + 三位挑战者。叫分、吃碰杠胡、自摸点炮和结算都由房主同步；任意一端断线本局结束。

## 构建与打包

```bash
npm run build
npm start          # 先确认构建后的应用能打开
npm run dist       # 需要 electron-builder
```

安装包输出到 `release/`，Windows 版本为 NSIS 安装程序。`package.json` 中的 `build.electronDist` 指向本地 `node_modules/electron/dist`，避免打包时重复下载 Electron。

### 已生成的打包产物

| 文件 | 用途 |
| --- | --- |
| `release/Yijian-0.1.1-Setup.exe` | Windows NSIS 安装包 |
| `release/Yijian-0.1.1-Portable.zip` | 免安装版，解压后运行 `弈间.exe` |
| `release/Yijian-0.1.1-iOS-Source.zip` | iOS Capacitor 工程，需 macOS + Xcode 签名 |
| `release/Yijian-0.1.1-Android-Source.zip` | Android Capacitor 工程，需 Android Studio / JDK |

Windows 包未做代码签名，首次运行可能出现 SmartScreen 提示；免安装版可绕过安装流程。iOS 无法在当前 Windows 环境产出 IPA，需要把 `iOS-Source.zip` 解压到 macOS，执行 `pod install` 后在 Xcode 里签名归档。Android 当前环境没有 JDK / Android SDK，因此提供已同步的 Android Studio 工程，不直接生成 APK。

## 测试

```bash
npm test
```

目前包含 **76 个规则 / 网络测试**：

- 五子棋胜负检测、AI 立即取胜 / 堵四、AI 不落已占位置。
- 中国象棋初始 44 步、马腿 / 象眼 / 炮架、帅将照面、将死判定、记谱、双方 AI 连续对弈。
- 斗地主 54 张牌完整性、17/17/17/3 发牌、全部牌型识别、非法牌型、压牌比较、AI 完整对局。
- 麻将 136 张牌完整性、14/13/13/13 发牌、标准胡 / 七对、吃碰杠、自摸结算、补杠、牌型文案。
- 四子棋落子 / 胜负判定 / AI 取胜；黑白棋初始布局、合法落子、翻转与 AI 选点。
- 数独唯一解生成与求解、冲突检测；井字棋胜负、满盘与 AI 堵三。
- 俄罗斯方块七种方块、移动 / 旋转 / 消行、暂存、计分；数字华容道可解打乱与移动；打砖块砖块生成、发球、挡板反弹与边界。
- 2048 合并规则、四个方向、不能移动判定、生成方块、胜负检测。
- 海战棋五舰布阵 / 边界 / 重叠、重复开火、击沉与整队判胜；点灯十字翻转与解谜判定；猜色黑 / 白反馈与重复颜色计分；独立钻石棋初始 32 子、合法跳吃与剩余计数。
- 国际象棋初始 20 步、兵走两格、将死、王车易位、吃过路兵、升变与 AI 合法走子。
- 局域网服务：正确口令握手、双向消息、错误口令拒绝、房间人数上限、三人房定向消息、手机 WebSocket 加入。
- 手机直连：配对码编解码、房间号传递、损坏配对码拒绝、非浏览器环境不支持检测。

测试不依赖浏览器，直接运行在 Node.js 上。

## 项目结构

```text
game-hall/
├─ electron/
│  ├─ main.cjs              # 主进程：窗口、菜单、IPC、单实例
│  ├─ preload.cjs           # 安全暴露窗口控制与联机 API
│  └─ lan-service.cjs       # 局域网 TCP + WebSocket 房间、HMAC 口令、消息转发
├─ scripts/
│  ├─ dev.mjs               # 启动 Vite + Electron
│  ├─ start.mjs             # 加载 dist 启动 Electron
│  ├─ serve.mjs             # 本地静态预览
│  └─ make-icon.py          # 生成应用图标
├─ src/
│  ├─ components/           # 标题栏、设置、风格选择、游戏外壳、卡牌、联机弹窗等
│  ├─ data/games.js         # 游戏目录、分类与规则文案
│  ├─ games/
│  │  ├─ gomoku.js          # 五子棋规则与启发式 AI
│  │  ├─ xiangqi.js         # 中国象棋规则、检查与 Alpha-Beta AI
│  │  ├─ doudizhu.js        # 斗地主牌型、叫分、出牌与 AI
│  │  ├─ mahjong.js         # 麻将牌墙、吃碰杠胡、和牌与 AI 选牌
│  │  ├─ connect4.js        # 四子棋落子、胜负判定与 AI
│  │  ├─ reversi.js         # 黑白棋翻转、终局与 AI
│  │  ├─ tictactoe.js       # 井字棋胜负与 AI
│  │  ├─ sudoku.js          # 数独生成、求解与冲突检测
│  │  ├─ tetris.js          # 俄罗斯方块方块、旋转、消行与计分
│  │  ├─ breakout.js        # 打砖块关卡、球与砖块碰撞
│  │  ├─ fifteen.js         # 数字华容道打乱与移动
│  │  └─ game2048.js        # 2048 移动与合并
│  ├─ lib/
│  │  ├─ lan.js             # 联机状态、Electron IPC / 手机 WebSocket 桥
│  │  ├─ p2p.js             # WebRTC 手机直连、配对码编解码
│  │  ├─ theme.js           # 四套主题、切换与持久化
│  │  ├─ i18n.js            # 中英文文案、游戏目录本地化
│  │  ├─ audio.js           # Web Audio 音效、背景音乐与音量
│  │  └─ stats.js           # 本地统计
│  ├─ views/                # 游戏视图（含三人斗地主 / 四人麻将联机牌桌）
│  ├─ App.vue               # 大厅 / 游戏路由（hash）
│  └─ styles.css            # 设计系统与公共样式
├─ public/                  # favicon、PWA manifest、Service Worker、图标
├─ android/                 # Capacitor Android 原生工程
├─ capacitor.config.json    # Capacitor Android / iOS 壳配置
├─ test/                    # Node 原生 test runner
├─ build/                   # 应用图标
└─ index.html
```

## 设计说明

- **单机优先**：不联机时所有游戏逻辑都在本地，AI 不会请求远端服务；联机时数据只在房主与对手两台机器之间传输，没有中转服务器。
- **安静一点**：深墨绿、旧木色、宣纸色，留白多，不做弹窗广告式的视觉刺激。
- **桌面优先**：针对 1380×900 的 Electron 窗口做了布局，同时保留 980px 最小宽度和移动端单列布局。
- **状态可恢复**：每款游戏的对局进度保存在组件内；累计对局、胜率、最佳分数保存在 localStorage。
- **联机以房主为准**：房主负责校验落子 / 出牌 / 吃碰杠胡并广播快照；斗地主和麻将只向每位玩家发送自己的手牌，其他玩家只能看到剩余张数。
- **AI 不追求棋圣**：五子棋是棋形评分 + 两层预判，中国象棋是 Alpha-Beta 三层搜索，斗地主是牌型枚举 + 手牌结构评分，麻将是向听 / 邻牌评分。目标是「有来有回」，不是碾压。

## 本地数据

| Key | 内容 |
| --- | --- |
| `yijian.stats.v1` | 总对局、胜负、各游戏统计、最近玩过 |
| `yijian.audio.v1` | 音效开关 |
| `yijian.2048.best.v1` | 2048 最高分 |
| `yijian.snake.best.v1` | 贪吃蛇最高分 |
| `yijian.memory.best.<难度>` | 翻牌记忆最佳步数 |
| `yijian.minesweeper.best.<难度>` | 扫雷最佳用时 |

不需要账号，也不会同步到任何地方。

## 后续可以慢慢做

- [ ] 五子棋加入禁手规则与更强的大师 AI。
- [ ] 中国象棋加入悔棋多步、局面评估提示、残局模式。
- [ ] 斗地主增加记牌器、加倍/春天规则、AI 难度分档。
- [ ] 麻将增加番种、花牌、庄家轮转和更细的听牌提示。
- [ ] 局域网房间支持观战、重新连接和房间列表。
- [ ] 更多游戏：跳棋、拼图、纸牌接龙。
- [ ] 更细腻的落子、发牌、翻牌动画与音效。
- [ ] 本地双人键盘操作、手柄支持。
- [ ] 应用自动更新与代码签名。

## License

[MIT](LICENSE)
