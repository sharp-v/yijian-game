const FALLBACK_VERSION = '0.2.8'

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : FALLBACK_VERSION
export const RELEASE_REPO = 'sharp-v/yijian-game'
export const RELEASE_PAGE = `https://github.com/${RELEASE_REPO}/releases`

export function parseVersion(value) {
  const text = String(value ?? '').trim().replace(/^v/i, '').split(/[+-]/)[0]
  const parts = text.split('.').map((part) => Number.parseInt(part, 10) || 0)
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0]
}

export function compareVersions(a, b) {
  const left = parseVersion(a)
  const right = parseVersion(b)
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] > right[index] ? 1 : -1
  }
  return 0
}

export function normalizeRelease(release) {
  if (!release || typeof release !== 'object') return null
  return {
    tag: String(release.tag_name || release.name || ''),
    name: String(release.name || release.tag_name || ''),
    url: String(release.html_url || RELEASE_PAGE),
    notes: String(release.body || '').slice(0, 1200),
    publishedAt: release.published_at || null,
  }
}

export async function fetchLatestRelease({ fetchImpl = globalThis.fetch, timeout = 8000 } = {}) {
  if (typeof fetchImpl !== 'function') return { ok: false, error: '当前环境不支持网络请求' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetchImpl(`https://api.github.com/repos/${RELEASE_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    })
    if (!response.ok) return { ok: false, error: `更新服务返回 ${response.status}` }
    const release = normalizeRelease(await response.json())
    if (!release) return { ok: false, error: '没有可用的发布信息' }
    return { ok: true, release }
  } catch (error) {
    return { ok: false, error: error?.name === 'AbortError' ? '检查更新超时' : '暂时无法连接更新服务' }
  } finally {
    clearTimeout(timer)
  }
}

export async function checkAppUpdate({ current = APP_VERSION, fetchImpl, timeout } = {}) {
  if (!fetchImpl && typeof window !== 'undefined' && typeof window.yijian?.checkUpdate === 'function') {
    try {
      const result = await window.yijian.checkUpdate()
      if (!result?.ok) return { ok: false, error: result?.error || '检查更新失败', current }
      const latest = String(result.latest || '').replace(/^v/i, '')
      return {
        ok: true,
        current,
        latest,
        hasUpdate: compareVersions(latest, current) > 0,
        release: {
          tag: result.latest || latest,
          name: result.name || latest,
          url: result.url || RELEASE_PAGE,
          notes: result.notes || '',
        },
        url: result.url || RELEASE_PAGE,
      }
    } catch {
      return { ok: false, error: '检查更新失败', current }
    }
  }
  const result = await fetchLatestRelease({ fetchImpl, timeout })
  if (!result.ok) return { ...result, current }
  const release = result.release
  const latest = release.tag.replace(/^v/i, '') || current
  return {
    ok: true,
    current,
    latest,
    hasUpdate: compareVersions(latest, current) > 0,
    release,
    url: release.url,
  }
}

export async function currentAppVersion() {
  if (typeof window !== 'undefined' && typeof window.yijian?.appVersion === 'function') {
    try {
      return await window.yijian.appVersion()
    } catch {
      return APP_VERSION
    }
  }
  return APP_VERSION
}
