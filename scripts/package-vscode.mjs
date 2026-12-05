import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { path7za } = require('7zip-bin')

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const version = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version
const stage = path.join(root, '.cache/vscode-stage')
const extensionDir = path.join(stage, 'extension')
const sourceDir = path.join(root, 'vscode-extension')
const output = path.join(root, 'release', `Yijian-${version}.vsix`)

rmSync(stage, { recursive: true, force: true })
mkdirSync(extensionDir, { recursive: true })
mkdirSync(path.join(root, 'release'), { recursive: true })

const manifest = `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="yijian-game-hall" Version="${version}" Publisher="yijian" />
    <DisplayName>弈间游戏厅</DisplayName>
    <Description>在 VS Code 里打开弈间：25 款单机小游戏与局域网联机。</Description>
    <Categories>Other</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="^1.85.0" />
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
  </Assets>
</PackageManifest>
`

const contentTypes = `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="json" ContentType="application/json" />
  <Default Extension="js" ContentType="application/javascript" />
  <Default Extension="html" ContentType="text/html" />
  <Default Extension="css" ContentType="text/css" />
  <Default Extension="svg" ContentType="image/svg+xml" />
  <Default Extension="png" ContentType="image/png" />
  <Default Extension="ico" ContentType="image/x-icon" />
  <Default Extension="webmanifest" ContentType="application/manifest+json" />
  <Default Extension="woff2" ContentType="font/woff2" />
  <Default Extension="map" ContentType="application/json" />
  <Override PartName="/extension.vsixmanifest" ContentType="text/xml" />
</Types>
`

writeFileSync(path.join(stage, 'extension.vsixmanifest'), manifest)
writeFileSync(path.join(stage, '[Content_Types].xml'), contentTypes)

for (const file of ['extension.js', 'server.js', 'README.md', 'icon.png']) {
  cpSync(path.join(sourceDir, file), path.join(extensionDir, file))
}
const sourcePackage = JSON.parse(readFileSync(path.join(sourceDir, 'package.json'), 'utf8'))
sourcePackage.version = version
writeFileSync(path.join(extensionDir, 'package.json'), JSON.stringify(sourcePackage, null, 2))
cpSync(path.join(root, 'dist'), path.join(extensionDir, 'dist'), { recursive: true })

rmSync(output, { force: true })
const result = spawnSync(path7za, ['a', '-tzip', '-mx=5', output, '.'], {
  cwd: stage,
  stdio: 'inherit',
})
if (result.status !== 0) throw new Error(`vsix packaging failed with exit code ${result.status}`)
console.log(`VSIX: ${output}`)
