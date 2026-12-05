const vscode = require('vscode')
const path = require('node:path')
const { createGameServer } = require('./server')

let server = null
let opening = false

async function startServer() {
  if (server) return server.address().port
  server = createGameServer(path.join(__dirname, 'dist'))
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  return server.address().port
}

async function openGameHall() {
  if (opening) return
  opening = true
  try {
    const port = await startServer()
    const url = `http://127.0.0.1:${port}/`
    try {
      await vscode.commands.executeCommand('simpleBrowser.show', url)
    } catch {
      await vscode.env.openExternal(vscode.Uri.parse(url))
    }
  } catch (error) {
    vscode.window.showErrorMessage(`弈间启动失败：${error?.message || error}`)
  } finally {
    opening = false
  }
}

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand('yijian.openGameHall', openGameHall),
  )
  context.subscriptions.push({
    dispose() {
      if (server) {
        server.close()
        server = null
      }
    },
  })
}

function deactivate() {
  if (server) {
    server.close()
    server = null
  }
}

module.exports = { activate, deactivate }
