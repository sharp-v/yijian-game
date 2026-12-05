# 弈间浏览器版

这是一个纯静态站点包，不依赖 Electron，可部署到任意 HTTP 静态服务器。

## 本地运行

解压后进入目录，任选一种：

```bash
npx serve .
# 或
python -m http.server 8080
```

浏览器打开终端提示的地址（例如 `http://127.0.0.1:3000/`）。

> 不要直接双击 `index.html` 用 `file://` 打开；Vite 产物需要通过 HTTP 服务访问。

## 部署

把解压后的所有文件原样上传到静态托管即可：

- GitHub Pages
- Gitee Pages
- Cloudflare Pages
- Nginx / Apache 静态目录
- NAS Web 服务

站点使用相对路径和 hash 路由，不需要额外的服务端 rewrite 配置。

## 联机能力

浏览器版可以：

- 加入 Electron 电脑版创建的局域网房间（WebSocket）
- 加入或创建 P2P 房间码房间（需要联网配对）
- 与手机版互相联机

浏览器版不能：

- 创建电脑版那种监听 TCP / WebSocket 端口的局域网房间
- 像 Electron 桌面版一样离线创建局域网 IP 房间

## 数据

最高分、收藏、设置保存在浏览器 `localStorage`，不同域名/端口的数据互不相通。
