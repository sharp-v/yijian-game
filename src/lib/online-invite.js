const ROOM_PATTERN = /^[A-Z0-9]{6}$/

/**
 * Read a P2P room code from a shared link like `#/gomoku?room=ABC123`.
 * The room parameter is removed from the URL so a refresh does not re-open
 * the join dialog after the player has left the room.
 */
export function readOnlineInvite() {
  if (typeof window === 'undefined') return ''
  const hash = window.location.hash || ''
  const queryIndex = hash.indexOf('?')
  if (queryIndex < 0) return ''
  const params = new URLSearchParams(hash.slice(queryIndex + 1))
  const code = String(params.get('room') || '').trim().toUpperCase()
  if (!ROOM_PATTERN.test(code)) return ''
  params.delete('room')
  const cleanHash = hash.slice(0, queryIndex) + (params.toString() ? `?${params.toString()}` : '')
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${cleanHash}`)
  return code
}
