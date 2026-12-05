const { app, BrowserWindow, ipcMain, shell } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const https = require('node:https')
const crypto = require('node:crypto')
const { pathToFileURL } = require('node:url')
const { LanService } = require('./lan-service.cjs')

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL)
const hasSingleInstanceLock = app.requestSingleInstanceLock()
const lan = new LanService()
let mainWindow = null

app.setAppUserModelId('com.yijian.gamehall')

lan.on('event', (data) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('lan:event', data)
})

function fromAppWindow(event) {
  return mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents
}

function isAllowedUpdateUrl(url) {
  return /^https:\/\/(github\.com|objects\.githubusercontent\.com)\//i.test(String(url || ''))
}

function fetchText(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (!isAllowedUpdateUrl(url)) {
      reject(new Error('不信任的校验地址'))
      return
    }
    if (redirects > 5) {
      reject(new Error('校验文件重定向过多'))
      return
    }
    const request = https.get(url, {
      headers: { 'User-Agent': 'Yijian-Game-Hall', Accept: 'text/plain' },
      timeout: 20000,
    }, (response) => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
        const location = response.headers.location
        response.resume()
        if (!location) {
          reject(new Error('校验地址无效'))
          return
        }
        fetchText(new URL(location, url).href, redirects + 1).then(resolve, reject)
        return
      }
      if (response.statusCode !== 200) {
        response.resume()
        reject(new Error(`校验文件下载失败：HTTP ${response.statusCode}`))
        return
      }
      const chunks = []
      let size = 0
      response.on('data', (chunk) => {
        size += chunk.length
        if (size > 256 * 1024) {
          request.destroy()
          reject(new Error('校验文件过大'))
          return
        }
        chunks.push(chunk)
      })
      response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    })
    request.on('timeout', () => request.destroy(new Error('校验文件读取超时')))
    request.on('error', reject)
  })
}

function expectedChecksum(text, fileName) {
  for (const line of String(text).split(/\r?\n/)) {
    const match = line.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i)
    if (match && match[2].trim() === fileName) return match[1].toLowerCase()
  }
  return null
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256')
    const stream = fs.createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolve(hash.digest('hex')))
    stream.on('error', reject)
  })
}

function downloadUpdate(url, destination, redirects = 0, onProgress = null) {
  return new Promise((resolve, reject) => {
    if (!isAllowedUpdateUrl(url)) {
      reject(new Error('不信任的更新地址'))
      return
    }
    if (redirects > 5) {
      reject(new Error('更新下载重定向过多'))
      return
    }
    const request = https.get(url, {
      headers: { 'User-Agent': 'Yijian-Game-Hall', Accept: 'application/octet-stream' },
      timeout: 30000,
    }, (response) => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
        const location = response.headers.location
        response.resume()
        if (!location) {
          reject(new Error('更新下载地址无效'))
          return
        }
        downloadUpdate(new URL(location, url).href, destination, redirects + 1, onProgress).then(resolve, reject)
        return
      }
      if (response.statusCode !== 200) {
        response.resume()
        reject(new Error(`下载失败：HTTP ${response.statusCode}`))
        return
      }
      const length = Number(response.headers['content-length']) || 0
      if (length > 320 * 1024 * 1024) {
        response.resume()
        reject(new Error('更新包过大，已停止下载'))
        return
      }
      const stream = fs.createWriteStream(destination)
      let received = 0
      let lastReportedAt = 0
      const report = () => {
        if (typeof onProgress !== 'function') return
        const now = Date.now()
        if (now - lastReportedAt < 250 && received !== length) return
        lastReportedAt = now
        onProgress(received, length)
      }
      response.on('data', (chunk) => {
        received += chunk.length
        if (received > 320 * 1024 * 1024) {
          request.destroy()
          stream.destroy()
          fs.rm(destination, { force: true }, () => {})
          reject(new Error('更新包过大，已停止下载'))
          return
        }
        report()
      })
      response.pipe(stream)
      stream.on('finish', () => {
        stream.close(() => {
          report()
          resolve({ path: destination, size: received })
        })
      })
      stream.on('error', (error) => {
        fs.rm(destination, { force: true }, () => {})
        reject(error)
      })
    })
    request.on('timeout', () => request.destroy(new Error('更新下载超时')))
    request.on('error', reject)
  })
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 980,
    minHeight: 700,
    show: false,
    frame: false,
    roundedCorners: true,
    backgroundColor: '#0a0f0e',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '../build/icon-256.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    mainWindow.loadURL(pathToFileURL(path.join(__dirname, '../dist/index.html')).href)
  }

  mainWindow.once('ready-to-show', () => mainWindow.show())

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const current = mainWindow?.webContents.getURL() ?? ''
    if (url !== current) {
      event.preventDefault()
      if (/^https?:/i.test(url)) shell.openExternal(url)
    }
  })

  mainWindow.on('maximize', () => mainWindow.webContents.send('window:maximized', true))
  mainWindow.on('unmaximize', () => mainWindow.webContents.send('window:maximized', false))
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })

  app.whenReady().then(() => {
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.on('window:minimize', () => mainWindow?.minimize())
ipcMain.handle('window:toggle-maximize', () => {
  if (!mainWindow) return false
  if (mainWindow.isMaximized()) mainWindow.unmaximize()
  else mainWindow.maximize()
  return mainWindow.isMaximized()
})
ipcMain.on('window:close', () => mainWindow?.close())
ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false)
ipcMain.handle('app:version', () => app.getVersion())
ipcMain.handle('app:check-update', async (event) => {
  if (!fromAppWindow(event)) return { ok: false, error: '无效的调用来源' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch('https://api.github.com/repos/sharp-v/yijian-game/releases/latest', {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Yijian-Game-Hall' },
      signal: controller.signal,
    })
    if (!response.ok) return { ok: false, error: `更新服务返回 ${response.status}` }
    const release = await response.json()
    return {
      ok: true,
      latest: String(release.tag_name || '').replace(/^v/i, ''),
      name: release.name || release.tag_name || '',
      url: release.html_url || 'https://github.com/sharp-v/yijian-game/releases',
      notes: String(release.body || '').slice(0, 1200),
      assets: Array.isArray(release.assets)
        ? release.assets.map((asset) => ({
          name: asset.name,
          url: asset.browser_download_url,
          size: Number(asset.size) || 0,
        }))
        : [],
    }
  } catch (error) {
    return {
      ok: false,
      error: error?.name === 'AbortError' ? '检查更新超时' : '暂时无法连接更新服务',
    }
  } finally {
    clearTimeout(timer)
  }
})

ipcMain.handle('app:download-update', async (event, options) => {
  if (!fromAppWindow(event)) return { ok: false, error: '无效的调用来源' }
  const url = String(options?.url || '')
  const name = path.basename(String(options?.name || 'Yijian-Update-Setup.exe'))
  if (!/^Yijian-.*-Setup\.exe$/i.test(name)) return { ok: false, error: '更新包名称不正确' }
  if (!isAllowedUpdateUrl(url)) return { ok: false, error: '更新地址不受信任' }
  const destination = path.join(app.getPath('temp'), name)
  try {
    await fs.promises.rm(destination, { force: true })
    let expected = null
    const checksumUrl = String(options?.checksumUrl || '')
    if (checksumUrl) {
      if (!isAllowedUpdateUrl(checksumUrl)) return { ok: false, error: '校验地址不受信任' }
      const checksumText = await fetchText(checksumUrl)
      expected = expectedChecksum(checksumText, name)
      if (!expected) return { ok: false, error: '校验文件中没有该安装包' }
    }
    const result = await downloadUpdate(url, destination, 0, (received, total) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('app:update-progress', { received, total })
      }
    })
    if (expected) {
      const actual = await sha256File(result.path)
      if (actual !== expected) {
        await fs.promises.rm(destination, { force: true })
        return { ok: false, error: 'SHA256 校验失败，已删除下载文件' }
      }
    }
    return { ok: true, path: result.path, size: result.size, name, verified: Boolean(expected) }
  } catch (error) {
    await fs.promises.rm(destination, { force: true }).catch(() => {})
    return { ok: false, error: error?.message || '下载更新失败' }
  }
})
ipcMain.handle('app:install-update', async (event, filePath) => {
  if (!fromAppWindow(event)) return { ok: false, error: '无效的调用来源' }
  const resolved = path.resolve(String(filePath || ''))
  const tempRoot = path.resolve(app.getPath('temp'))
  if (!resolved.startsWith(tempRoot) || !/\.exe$/i.test(resolved)) {
    return { ok: false, error: '更新包路径不正确' }
  }
  try {
    await fs.promises.access(resolved, fs.constants.R_OK)
    const error = await shell.openPath(resolved)
    if (error) return { ok: false, error }
    setTimeout(() => app.quit(), 1200)
    return { ok: true }
  } catch {
    return { ok: false, error: '找不到已下载的更新包' }
  }
})

ipcMain.handle('lan:host', (event, options) => {
  if (!fromAppWindow(event)) return { ok: false, error: '无效的调用来源' }
  return lan.host(options)
})
ipcMain.handle('lan:join', (event, options) => {
  if (!fromAppWindow(event)) return { ok: false, error: '无效的调用来源' }
  return lan.join(options)
})
ipcMain.handle('lan:send', (event, payload) => {
  if (!fromAppWindow(event)) return { ok: false, error: '无效的调用来源' }
  return lan.send(payload?.event, payload?.payload, payload?.peerId ?? null)
})
ipcMain.handle('lan:send-spectators', (event, payload) => {
  if (!fromAppWindow(event)) return { ok: false, error: '无效的调用来源' }
  return lan.sendSpectators(payload?.event, payload?.payload)
})
ipcMain.handle('lan:kick', (event, payload) => {
  if (!fromAppWindow(event)) return { ok: false, error: '无效的调用来源' }
  return lan.kick(payload?.peerId, payload?.reason)
})
ipcMain.handle('lan:leave', () => lan.leave('联机已结束'))
ipcMain.handle('lan:status', () => lan.status())
ipcMain.handle('lan:addresses', () => lan.getAddresses())
ipcMain.handle('lan:discover', (event, options) => {
  if (!fromAppWindow(event)) return { ok: false, rooms: [], error: '无效的调用来源' }
  return lan.discoverRooms(options)
})

app.on('before-quit', () => {
  lan.leave('应用即将关闭')
})
