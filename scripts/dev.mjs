import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import electron from 'electron'

const server = await createServer({
  server: { host: '127.0.0.1' },
})
await server.listen()
server.printUrls()

const url = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5173/'
const env = { ...process.env, VITE_DEV_SERVER_URL: url }
delete env.ELECTRON_RUN_AS_NODE
const child = spawn(electron, ['--no-sandbox', '.'], {
  stdio: 'inherit',
  env,
})

let shuttingDown = false

function shutdown(code = 0) {
  if (shuttingDown) return
  shuttingDown = true
  try {
    child.kill()
  } catch {
    /* noop */
  }
  server.close().finally(() => process.exit(code))
}

child.on('error', (error) => {
  console.error(`\nElectron 启动失败：${error.message}`)
  console.error(`Vite 仍在运行：${url}`)
})

child.on('close', async (code) => {
  if (shuttingDown) return
  if (code === 0) {
    shuttingDown = true
    await server.close()
    process.exit(0)
  }
  console.error(`\nElectron 已退出（退出码 ${code ?? 'unknown'}）。`)
  console.error('Vite 开发服务器仍在运行，仅供排查 / 浏览器备用：')
  console.error(`  ${url}`)
  console.error('局域网联机需要 Electron 桌面版；按 Ctrl+C 结束后台服务器。')
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => shutdown(0))
}

