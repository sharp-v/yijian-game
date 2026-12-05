# 弈间 QA 报告

日期：2026-12-05  
版本：0.4.4  
环境：Windows + Chromium 移动视口（390×844 / 900×520），Vite dev server

## 全部游戏路由

对 25 个游戏路由做移动端加载冒烟测试：

- 页面运行时错误：0
- Vite 编译错误：0
- 空页面：0

覆盖路由：

```text
gomoku xiangqi mahjong doudizhu tictactoe sudoku whack connect4
reversi space tetris breakout fifteen game2048 snake memory
minesweeper battleship lightsout mastermind pegsolitaire chess
checkers solitaire jigsaw
```

## 局域网观战入口

8 款联机游戏全部检查：

| 游戏 | 联机按钮 | 观战勾选框 | 运行时错误 |
| --- | --- | --- | --- |
| 五子棋 | 局域网联机 | 有 | 无 |
| 中国象棋 | 局域网联机 | 有 | 无 |
| 四子棋 | 局域网联机 | 有 | 无 |
| 黑白棋 | 局域网联机 | 有 | 无 |
| 井字棋 | 局域网联机 | 有 | 无 |
| 跳棋 | 局域网联机 | 有 | 无 |
| 麻将 | 四人联机 | 有 | 无 |
| 斗地主 | 三人联机 | 有 | 无 |

## 观战链路

已实测：

- 手机 WebSocket 观众认证返回 `spectator=true`
- 观众不增加玩家 peer 数
- 主机广播快照能被观众收到
- 麻将观众显示房主 14 张手牌
- 斗地主观众显示房主 17 张手牌
- 跳棋挑战者加入后显示「挑战者 · 你执黑棋」
- 桌面 TCP 观众加入、快照同步
- 观众人数事件与顶栏徽标接入

## 构建与测试

- `npm run build` 通过
- `npm test` 108/108 通过
- Android debug APK：versionCode 34 / 0.4.4
- Android release dev APK：apksigner 验证通过
- Windows Setup：开发自签名（非受信任）
- Windows Portable：文件数 74，已排除 Android 构建缓存

## 顶栏观众徽标

运行时验证：

- 在五子棋页面设置 `lan.state.mode='host'`、`lan.state.spectators=3`
- GameShell 顶栏渲染 `观众 3`
- 无运行时错误

说明主机顶栏能读取并响应观众人数状态。

## 已知限制

- Windows / Android 均使用开发签名材料，不是正式受信任发布
- 斗地主 / 麻将观众为房主视角，不是全家手牌上帝视角
- 接龙为单机游戏，无联机观战
- 正式签名需要外部 CA 证书和 release keystore
