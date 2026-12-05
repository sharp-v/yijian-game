# 弈间游戏厅 for VS Code

在 VS Code 的 Simple Browser 里打开弈间游戏厅。

## 使用

1. 安装扩展 `yijian.yijian-game-hall`（`.vsix`）
2. 命令面板执行 **“弈间: 打开游戏厅”**
3. 游戏会在 VS Code 的 Simple Browser 标签页中打开

## 说明

- 扩展会在 `127.0.0.1` 启动一个仅本机可访问的静态服务器，服务停止时自动关闭
- 单机游戏、AI 对战、P2P/局域网加入功能可用
- 浏览器环境不能监听局域网端口，所以不能在 VS Code 内创建“电脑 IP + 端口”房间
- 支持 28 款游戏：五子棋、中国象棋、麻将、斗地主、国际象棋、跳棋、接龙、拼图、坦克大战、丛林突击、乒乓球等

## 开发

```bash
npm run vscode:package
```

生成的 `.vsix` 位于 `release/Yijian-<version>.vsix`。
