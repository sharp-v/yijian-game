import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { parseDiscoveryRoom, DISCOVERY_PORT } = require('../electron/lan-service.cjs')

test('LAN discovery room beacons are parsed and validated', () => {
  assert.equal(DISCOVERY_PORT, 41234)
  const room = parseDiscoveryRoom({
    t: 'yijian-lan-room',
    v: 1,
    roomId: 'ABC123',
    port: 8765,
    wsPort: 8766,
    maxPeers: 3,
    hostName: '老周',
    gameId: 'mahjong',
  })
  assert.equal(room.roomId, 'ABC123')
  assert.equal(room.port, 8765)
  assert.equal(room.maxPeers, 3)
  assert.equal(room.gameId, 'mahjong')
  assert.equal(parseDiscoveryRoom({ t: 'wrong' }), null)
  assert.equal(parseDiscoveryRoom({ t: 'yijian-lan-room', v: 1, roomId: '', port: 0 }), null)
})
