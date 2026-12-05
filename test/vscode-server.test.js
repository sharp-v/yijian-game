import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const { createGameServer } = require('../vscode-extension/server.js')

test('vscode static server serves dist and blocks traversal', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'yijian-vscode-'))
  const server = createGameServer(root)
  try {
    await mkdir(path.join(root, 'assets'), { recursive: true })
    await writeFile(path.join(root, 'index.html'), '<!doctype html><title>弈间</title>')
    await writeFile(path.join(root, 'assets/app.js'), 'console.log("ok")')
    await writeFile(path.join(path.dirname(root), 'secret.txt'), 'secret')
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    const base = `http://127.0.0.1:${server.address().port}`

    const index = await fetch(`${base}/`)
    assert.equal(index.status, 200)
    assert.match(index.headers.get('content-type'), /text\/html/)
    assert.match(await index.text(), /弈间/)

    const asset = await fetch(`${base}/assets/app.js`)
    assert.equal(asset.status, 200)
    assert.match(asset.headers.get('content-type'), /javascript/)
    assert.equal(await asset.text(), 'console.log("ok")')

    const missing = await fetch(`${base}/missing.js`)
    assert.equal(missing.status, 404)

    const traversal = await fetch(`${base}/%2e%2e%2fsecret.txt`)
    assert.equal(traversal.status, 403)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    await rm(root, { recursive: true, force: true })
  }
})
