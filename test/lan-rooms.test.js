import test from 'node:test'
import assert from 'node:assert/strict'
import {
  loadRecentRooms,
  removeRecentRoom,
  roomKey,
  saveRecentRoom,
} from '../src/lib/lan-rooms.js'

function installStorage() {
  const data = new Map()
  globalThis.localStorage = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  }
  return data
}

test('LAN room list persists, deduplicates and removes rooms', () => {
  installStorage()
  assert.deepEqual(loadRecentRooms(), [])
  assert.equal(roomKey({ type: 'join', host: '192.168.1.5', port: 8765 }), 'join:192.168.1.5:8765')
  assert.equal(roomKey({ type: 'peer', roomId: 'ABC123' }), 'peer:ABC123')

  saveRecentRoom({ type: 'join', gameId: 'gomoku', host: '192.168.1.5', port: 8765, password: '1234', name: '老周' })
  saveRecentRoom({ type: 'peer', gameId: 'gomoku', roomId: 'ABC123', name: '房间码直连' })
  saveRecentRoom({ type: 'join', gameId: 'gomoku', host: '192.168.1.5', port: 8765, password: '5678', name: '老周' })

  const rooms = loadRecentRooms()
  assert.equal(rooms.length, 2)
  assert.equal(rooms[0].password, '5678')
  assert.equal(rooms[0].name, '老周')

  const next = removeRecentRoom(roomKey(rooms[0]))
  assert.equal(next.length, 1)
  assert.equal(next[0].type, 'peer')
  delete globalThis.localStorage
})
