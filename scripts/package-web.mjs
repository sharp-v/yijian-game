import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { path7za } = require('7zip-bin')

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const version = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version
const stage = path.join(root, '.cache/web-stage')
const output = path.join(root, 'release', `Yijian-${version}-Web.zip`)

rmSync(stage, { recursive: true, force: true })
mkdirSync(stage, { recursive: true })
mkdirSync(path.join(root, 'release'), { recursive: true })
cpSync(path.join(root, 'dist'), stage, { recursive: true })
cpSync(path.join(root, 'docs/BROWSER.md'), path.join(stage, 'README.md'))

rmSync(output, { force: true })
const result = spawnSync(path7za, ['a', '-tzip', '-mx=5', output, '.'], {
  cwd: stage,
  stdio: 'inherit',
})
if (result.status !== 0) throw new Error(`web packaging failed with exit code ${result.status}`)
console.log(`Web build: ${output}`)
