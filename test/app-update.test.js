import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkAppUpdate,
  compareVersions,
  normalizeRelease,
  parseVersion,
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
