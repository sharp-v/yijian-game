import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { LanService, proofFor } = require('../electron/lan-service.cjs')
const { WebSocket } = require('ws')

function waitFor(predicate, timeout = 4000, label = 'event') {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const tick = () => {
      try {
        const value = predicate()
        if (value) {
          resolve(value)
          return
        }
      } catch {
        /* noop */
      }
      if (Date.now() - started > timeout) {
        reject(new Error(`timeout waiting for ${label}`))
        return
      }
      setTimeout(tick, 25)
    }
    tick()
  })
}

test('LAN service authenticates and relays messages both ways', async () => {
  const host = new LanService()
  const guest = new LanService()
  const hostEvents = []
  const guestEvents = []
  host.on('event', (event) => hostEvents.push(event))
  guest.on('event', (event) => guestEvents.push(event))

  const hosted = await host.host({ port: 0, password: 'yijian-lan', maxPeers: 1, name: 'Alice' })
  assert.equal(hosted.ok, true)
  assert.ok(hosted.port > 0)
  assert.match(hosted.roomId, /^[A-Z2-9]{6}$/)

  const joined = await guest.join({ host: '127.0.0.1', port: hosted.port, password: 'yijian-lan', name: 'Bob' })
  assert.equal(joined.ok, true)
  assert.equal(joined.roomId, hosted.roomId)
  assert.equal(joined.hostName, 'Alice')
  const joinedEvent = await waitFor(() => hostEvents.find((event) => event.type === 'peer-joined'), 4000, 'peer joined')
  assert.equal(joinedEvent.name, 'Bob')

  host.send('hello', { value: 1 })
  const incoming = await waitFor(
    () => guestEvents.find((event) => event.type === 'message' && event.event === 'hello'),
    4000,
    'host message',
  )
  assert.deepEqual(incoming.payload, { value: 1 })

  guest.send('answer', { value: 2 })
  const reply = await waitFor(
    () => hostEvents.find((event) => event.type === 'message' && event.event === 'answer'),
    4000,
    'guest message',
  )
  assert.deepEqual(reply.payload, { value: 2 })

  guest.leave()
  await waitFor(() => hostEvents.find((event) => event.type === 'peer-left'), 4000, 'peer left')
  host.leave()
})

test('host accepts two guests for a three-player room and targets messages', async () => {
  const host = new LanService()
  const first = new LanService()
  const second = new LanService()
  const hostEvents = []
  const firstEvents = []
  const secondEvents = []
  host.on('event', (event) => hostEvents.push(event))
  first.on('event', (event) => firstEvents.push(event))
  second.on('event', (event) => secondEvents.push(event))

  const hosted = await host.host({ port: 0, password: 'three-players', maxPeers: 2 })
  assert.equal(hosted.ok, true)

  const one = await first.join({ host: '127.0.0.1', port: hosted.port, password: 'three-players' })
  const two = await second.join({ host: '127.0.0.1', port: hosted.port, password: 'three-players' })
  assert.equal(one.ok, true)
  assert.equal(two.ok, true)

  const joined = await waitFor(
    () => (hostEvents.filter((event) => event.type === 'peer-joined').length >= 2
      ? hostEvents.filter((event) => event.type === 'peer-joined')
      : null),
    4000,
    'two peers joined',
  )
  const target = joined[0].peerId
  host.send('private', { seat: 1 }, target)
  const incoming = await waitFor(
    () => firstEvents.find((event) => event.type === 'message' && event.event === 'private'),
    4000,
    'targeted message',
  )
  assert.deepEqual(incoming.payload, { seat: 1 })
  assert.equal(secondEvents.some((event) => event.type === 'message' && event.event === 'private'), false)

  first.leave()
  second.leave()
  host.leave()
})

test('mobile WebSocket guest can join a PC room and exchange messages', async () => {
  const host = new LanService()
  const hostEvents = []
  host.on('event', (event) => hostEvents.push(event))
  const hosted = await host.host({ port: 0, password: 'mobile-pass', maxPeers: 1 })
  assert.equal(hosted.ok, true)
  assert.ok(hosted.wsPort > 0)

  const socket = new WebSocket(`ws://127.0.0.1:${hosted.wsPort}`)
  const messages = []
  let welcome = null
  let challenge = null

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('mobile websocket timeout')), 5000)
    socket.on('message', (raw) => {
      const message = JSON.parse(raw.toString())
      if (message.t === 'challenge') {
        challenge = message
        socket.send(JSON.stringify({
          t: 'auth',
          v: 1,
          proof: proofFor('mobile-pass', message.room, message.salt),
          name: '手机玩家',
        }))
      } else if (message.t === 'welcome') {
        welcome = message
        clearTimeout(timer)
        resolve()
      } else if (message.t === 'msg') {
        messages.push(message)
      }
    })
    socket.on('error', reject)
  })

  assert.equal(challenge.room, hosted.roomId)
  assert.equal(welcome.room, hosted.roomId)
  assert.equal(welcome.name, '房主')
  const joined = await waitFor(() => hostEvents.find((event) => event.type === 'peer-joined'))
  assert.equal(joined.name, '手机玩家')

  host.send('hello-mobile', { value: 7 }, welcome.peerId)
  await waitFor(() => (messages.some((message) => message.event === 'hello-mobile') ? true : null))
  const incoming = messages.find((message) => message.event === 'hello-mobile')
  assert.deepEqual(incoming.payload, { value: 7 })

  socket.send(JSON.stringify({ t: 'msg', event: 'from-phone', payload: { value: 8 } }))
  const reply = await waitFor(
    () => hostEvents.find((event) => event.type === 'message' && event.event === 'from-phone'),
  )
  assert.deepEqual(reply.payload, { value: 8 })

  socket.close()
  host.leave()
})

test('wrong passphrase is rejected', async () => {
  const host = new LanService()
  const guest = new LanService()
  const hosted = await host.host({ port: 0, password: 'correct-pass', maxPeers: 1 })
  assert.equal(hosted.ok, true)

  const joined = await guest.join({ host: '127.0.0.1', port: hosted.port, password: 'wrong-pass' })
  assert.equal(joined.ok, false)
  assert.match(joined.error, /口令|连接/)

  host.leave()
  guest.leave()
})

test('host enforces the player limit', async () => {
  const host = new LanService()
  const first = new LanService()
  const second = new LanService()
  const hosted = await host.host({ port: 0, password: 'full-room', maxPeers: 1 })
  const one = await first.join({ host: '127.0.0.1', port: hosted.port, password: 'full-room' })
  assert.equal(one.ok, true)
  const two = await second.join({ host: '127.0.0.1', port: hosted.port, password: 'full-room' })
  assert.equal(two.ok, false)
  assert.match(two.error, /人数已满|连接/)

  first.leave()
  second.leave()
  host.leave()
})
