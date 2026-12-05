import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkAppUpdate,
  checksumForFile,
  compareVersions,
  isAllowedUpdateUrl,
  normalizeRelease,
  parseChecksumFile,
  parseVersion,
  selectChecksumAsset,
  selectWindowsUpdateAsset,
} from '../src/lib/app-update.js'

test('version parsing and comparison', () => {
  assert.deepEqual(parseVersion('v0.2.8'), [0, 2, 8])
  assert.deepEqual(parseVersion('1.10.0-beta.1'), [1, 10, 0])
  assert.equal(compareVersions('0.2.8', '0.2.7'), 1)
  assert.equal(compareVersions('0.2.7', '0.2.8'), -1)
  assert.equal(compareVersions('v0.2.8', '0.2.8'), 0)
  assert.equal(compareVersions('1.0', '0.9.9'), 1)
})

test('release normalization and update check', async () => {
  const release = normalizeRelease({
    tag_name: 'v0.3.0',
    name: '0.3.0',
    html_url: 'https://example.com/release',
    body: '更新内容',
  })
  assert.equal(release.tag, 'v0.3.0')
  assert.equal(release.notes, '更新内容')

  const update = await checkAppUpdate({
    current: '0.2.8',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ tag_name: 'v0.3.0', html_url: 'https://example.com', body: 'notes' }),
    }),
  })
  assert.equal(update.ok, true)
  assert.equal(update.latest, '0.3.0')
  assert.equal(update.hasUpdate, true)

  const current = await checkAppUpdate({
    current: '0.2.8',
    fetchImpl: async () => ({ ok: true, json: async () => ({ tag_name: 'v0.2.8' }) }),
  })
  assert.equal(current.hasUpdate, false)

  const failed = await checkAppUpdate({
    current: '0.2.8',
    fetchImpl: async () => ({ ok: false, status: 503 }),
  })
  assert.equal(failed.ok, false)
})

test('update assets are filtered to trusted Windows installers', () => {
  const assets = normalizeRelease({
    tag_name: 'v0.3.6',
    assets: [
      { name: 'SHA256SUMS.txt', browser_download_url: 'https://github.com/a/b', size: 10 },
      { name: 'Yijian-0.3.6-Setup.exe', browser_download_url: 'https://github.com/releases/download/x/Yijian-0.3.6-Setup.exe', size: 100 },
      { name: 'Yijian-0.3.6-Portable.zip', browser_download_url: 'https://github.com/x', size: 50 },
    ],
  }).assets
  assert.equal(assets.length, 3)
  const setup = selectWindowsUpdateAsset(assets)
  assert.equal(setup.name, 'Yijian-0.3.6-Setup.exe')
  assert.equal(isAllowedUpdateUrl(setup.url), true)
  assert.equal(isAllowedUpdateUrl('https://evil.example.com/Yijian-0.3.6-Setup.exe'), false)
  assert.equal(isAllowedUpdateUrl('http://github.com/x'), false)
})

test('checksum files are parsed and selected', () => {
  const text = [
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  Yijian-0.4.2-Setup.exe',
    'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb *Yijian-0.4.2-Portable.zip',
    'not-a-checksum  file.exe',
  ].join('\r\n')
  const entries = parseChecksumFile(text)
  assert.equal(entries.size, 2)
  assert.equal(checksumForFile(text, 'Yijian-0.4.2-Setup.exe'), 'a'.repeat(64))
  assert.equal(checksumForFile(text, 'Yijian-0.4.2-Portable.zip'), 'b'.repeat(64))
  assert.equal(checksumForFile(text, 'missing.exe'), null)
  const asset = selectChecksumAsset([
    { name: 'Yijian-0.4.2-Setup.exe', url: 'https://github.com/x/Yijian-0.4.2-Setup.exe' },
    { name: 'SHA256SUMS-0.4.2.txt', url: 'https://github.com/x/SHA256SUMS-0.4.2.txt' },
  ])
  assert.equal(asset.name, 'SHA256SUMS-0.4.2.txt')
  assert.equal(selectChecksumAsset([{ name: 'SHA256SUMS.txt', url: 'https://evil.example/x' }]), null)
})
