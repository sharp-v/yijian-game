const { app, BrowserWindow, ipcMain, shell } = require('electron')
const path = require('node:path')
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
