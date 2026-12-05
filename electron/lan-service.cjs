const net = require('node:net')
const os = require('node:os')
const dgram = require('node:dgram')
const crypto = require('node:crypto')
const { EventEmitter } = require('node:events')
const { WebSocketServer } = require('ws')

const PROTOCOL_VERSION = 1
const MAX_FRAME_BYTES = 512 * 1024
const AUTH_TIMEOUT_MS = 10_000
const CONNECT_TIMEOUT_MS = 10_000
const MIN_PASSWORD_LENGTH = 4
const MAX_PASSWORD_LENGTH = 64
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const DISCOVERY_PORT = 41234
const DISCOVERY_REQUEST = { t: 'yijian-lan-discover', v: 1 }
const RESUME_GRACE_MS = 8000

function randomRoomId() {
  let id = ''
  const bytes = crypto.randomBytes(6)
  for (const byte of bytes) id += ROOM_ALPHABET[byte % ROOM_ALPHABET.length]
  return id
}

function proofFor(password, roomId, salt) {
  return crypto.createHmac('sha256', String(password)).update(`${roomId}:${salt}`).digest('hex')
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a))
  const right = Buffer.from(String(b))
  if (left.length !== right.length) return false
  return crypto.timingSafeEqual(left, right)
}

function parseDiscoveryRoom(message) {
  if (!message || typeof message !== 'object') return null
  if (message.t !== 'yijian-lan-room' || message.v !== 1) return null
  const roomId = typeof message.roomId === 'string' ? message.roomId.slice(0, 12) : ''
  const port = Number(message.port)
  if (!roomId || !Number.isInteger(port) || port < 1 || port > 65535) return null
  return {
    roomId,
    port,
    wsPort: Number.isInteger(Number(message.wsPort)) ? Number(message.wsPort) : null,
    maxPeers: Math.max(1, Math.min(7, Number(message.maxPeers) || 1)),
    hostName: typeof message.hostName === 'string' ? message.hostName.slice(0, 24) : '房主',
    gameId: typeof message.gameId === 'string' ? message.gameId.slice(0, 32) : '',
  }
}

function networkAddresses() {
  const result = []
  for (const [name, entries] of Object.entries(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family !== 'IPv4' || entry.internal) continue
      result.push({ name, address: entry.address })
    }
  }
  if (!result.length) result.push({ name: 'loopback', address: '127.0.0.1' })
  return result
}

function normalizePort(port) {
  const value = Number(port)
  if (!Number.isInteger(value) || value < 0 || value > 65535) return null
  return value
}

function writeFrame(socket, message) {
  if (!socket || socket.destroyed) return false
  try {
    socket.write(`${JSON.stringify(message)}\n`)
    return true
  } catch {
    return false
  }
}

function writeWs(socket, message) {
  if (!socket || socket.readyState !== 1) return false
  try {
    socket.send(JSON.stringify(message))
    return true
  } catch {
    return false
  }
}

function readFrames(socket, onMessage) {
  let buffer = ''
  socket.setEncoding('utf8')
  socket.on('data', (chunk) => {
    buffer += chunk
    if (Buffer.byteLength(buffer, 'utf8') > MAX_FRAME_BYTES) {
      socket.destroy()
      return
    }
    let index = buffer.indexOf('\n')
    while (index >= 0) {
      const line = buffer.slice(0, index).trim()
      buffer = buffer.slice(index + 1)
      if (line) {
        try {
          const parsed = JSON.parse(line)
          if (parsed && typeof parsed === 'object') onMessage(parsed)
        } catch {
          socket.destroy()
          return
        }
      }
      index = buffer.indexOf('\n')
    }
  })
}

class LanService extends EventEmitter {
  constructor() {
    super()
    this.mode = 'idle'
    this.server = null
    this.socket = null
    this.roomId = null
    this.salt = null
    this.port = null
    this.wsServer = null
    this.wsPort = null
    this.wsPeers = new Map()
    this.wsPending = new Set()
    this.expectedProof = null
    this.peers = new Map()
    this.pending = new Set()
    this.maxPeers = 1
    this.peerId = null
    this.hostName = '房主'
    this.peerSequence = 0
    this.intentionalClose = false
    this.guestConnected = false
    this.discoverySocket = null
    this.gameId = ''
    this.guestJoinInfo = null
    this.guestResume = ''
    this.guestReconnectTimer = null
    this.guestReconnectAttempt = 0
    this.spectator = false
    this.wsSpectators = new Map()
    this.spectators = new Map()
    this.spectatorSequence = 0
    this.maxSpectators = 4
  }

  getAddresses() {
    return networkAddresses()
  }

  status() {
    return {
      mode: this.mode,
      roomId: this.roomId,
      port: this.port,
      wsPort: this.wsPort,
      peerId: this.peerId,
      peerCount: this.peers.size + this.wsPeers.size,
      maxPeers: this.maxPeers,
      addresses: networkAddresses(),
    }
  }

  async host({ port = 8765, password, maxPeers = 1, name = '房主', gameId = '' } = {}) {
    this.closeSilently()
    this.gameId = typeof gameId === 'string' ? gameId.slice(0, 32) : ''
    const listenPort = normalizePort(port)
    if (listenPort === null || (listenPort !== 0 && listenPort < 1024)) {
      return { ok: false, error: '端口需要在 1024–65535 之间' }
    }
    if (listenPort >= 65535) {
      return { ok: false, error: '手机联机需要端口 + 1，请使用 65534 或更小的端口' }
    }
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      return { ok: false, error: `口令至少需要 ${MIN_PASSWORD_LENGTH} 位` }
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      return { ok: false, error: '口令过长' }
    }

    this.mode = 'host'
    this.roomId = randomRoomId()
    this.salt = crypto.randomBytes(16).toString('hex')
    this.expectedProof = proofFor(password, this.roomId, this.salt)
    this.maxPeers = Math.max(1, Math.min(7, Number(maxPeers) || 1))
    this.hostName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 20) : '房主'
    this.peerId = 'host'
    this.intentionalClose = false

    const server = net.createServer({ allowHalfOpen: false }, (socket) => this.handleHostSocket(socket, name))
    this.server = server
    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          server.off('listening', onListening)
          reject(error)
        }
        const onListening = () => {
          server.off('error', onError)
          resolve()
        }
        server.once('error', onError)
        server.once('listening', onListening)
        server.listen({ port: listenPort, host: '0.0.0.0' })
      })
    } catch (error) {
      const message =
        error.code === 'EADDRINUSE'
          ? `端口 ${listenPort} 已被占用，换一个端口试试`
          : `无法监听端口：${error.message}`
      this.closeSilently()
      return { ok: false, error: message }
    }

    this.port = server.address().port
    server.on('error', (error) => {
      this.emitEvent({ type: 'error', message: error.message })
    })

    const phonePort = this.port + 1
    if (phonePort > 65535) {
      this.closeSilently()
      return { ok: false, error: '手机联机端口不可用，请换一个端口' }
    }
    try {
      const wsServer = new WebSocketServer({ port: phonePort, host: '0.0.0.0', maxPayload: MAX_FRAME_BYTES })
      this.wsServer = wsServer
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          wsServer.off('listening', onListening)
          reject(error)
        }
        const onListening = () => {
          wsServer.off('error', onError)
          resolve()
        }
        wsServer.once('error', onError)
        wsServer.once('listening', onListening)
      })
      this.wsPort = phonePort
      wsServer.on('error', (error) => {
        this.emitEvent({ type: 'error', message: `手机联机端口：${error.message}` })
      })
      wsServer.on('connection', (socket) => this.handleWsConnection(socket, name))
    } catch (error) {
      this.closeSilently()
      const message =
        error.code === 'EADDRINUSE'
          ? `手机联机端口 ${phonePort} 已被占用，换一个端口试试`
          : `无法启动手机联机端口：${error.message}`
      return { ok: false, error: message }
    }

    this.emitEvent({
      type: 'hosting',
      roomId: this.roomId,
      port: this.port,
      wsPort: this.wsPort,
      maxPeers: this.maxPeers,
    })
    this.startDiscovery()

    return {
      ok: true,
      roomId: this.roomId,
      port: this.port,
      wsPort: this.wsPort,
      addresses: networkAddresses(),
      maxPeers: this.maxPeers,
    }
  }

  async join({ host, port, password, name = '挑战者', timeout = CONNECT_TIMEOUT_MS, silentReconnect = false, spectator = false } = {}) {
    if (!silentReconnect && this.guestReconnectTimer) {
      clearTimeout(this.guestReconnectTimer)
      this.guestReconnectTimer = null
      this.guestReconnectAttempt = 0
    }
    this.closeSilently()
    if (!host || typeof host !== 'string') return { ok: false, error: '请填写房主 IP' }
    const targetPort = normalizePort(port)
    if (targetPort === null || targetPort < 1) return { ok: false, error: '端口不正确' }
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      return { ok: false, error: '请填写房间口令' }
    }
    this.guestJoinInfo = { host, port: targetPort, password, name, spectator }
    this.guestSilentReconnect = silentReconnect
    this.spectator = Boolean(spectator)

    this.mode = 'guest'
    this.intentionalClose = false
    this.guestConnected = false

    return new Promise((resolve) => {
      let settled = false
      let challenge = null
      const socket = net.connect({ host, port: targetPort })
      this.socket = socket
      socket.setNoDelay(true)
      socket.setKeepAlive(true, 15_000)

      const timer = setTimeout(() => finish({ ok: false, error: '连接超时，请检查 IP、端口和防火墙' }), timeout)

      const finish = (result) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (!result.ok) {
          this.socket = null
          this.intentionalClose = true
          socket.destroy()
          this.mode = 'idle'
        }
        resolve(result)
      }

      readFrames(socket, (message) => {
        if (message.t === 'challenge') {
          challenge = message
          const answer = proofFor(password, message.room, message.salt)
          writeFrame(socket, {
            t: 'auth',
            v: PROTOCOL_VERSION,
            proof: answer,
            name,
            resume: this.guestResume || undefined,
            spectator: spectator || undefined,
          })
          return
        }
        if (message.t === 'welcome') {
          this.roomId = message.room
          this.peerId = message.peerId
          this.guestConnected = true
          this.spectator = Boolean(message.spectator)
          if (typeof message.resume === 'string') this.guestResume = message.resume
          this.guestReconnectAttempt = 0
          finish({
            ok: true,
            roomId: this.roomId,
            peerId: this.peerId,
            hostName: message.name || '房主',
            spectator: this.spectator,
          })
          if (!silentReconnect) {
            this.emitEvent({ type: 'connected', roomId: this.roomId, peerId: this.peerId })
          }
          return
        }
        if (message.t === 'error') {
          finish({ ok: false, error: message.message || '连接失败' })
          return
        }
        if (message.t === 'closed') {
          clearTimeout(this.guestReconnectTimer)
          this.guestReconnectTimer = null
          this.guestJoinInfo = null
          this.guestResume = ''
          this.emitEvent({ type: 'closed', reason: message.reason || '房主已断开连接' })
          if (this.socket === socket) {
            this.socket = null
            socket.destroy()
          }
          this.closeSilently()
          return
        }
        if (message.t === 'msg') {
          this.emitEvent({
            type: 'message',
            peerId: 'host',
            event: message.event,
            payload: message.payload,
          })
          return
        }
        if (message.t === 'ping') writeFrame(socket, { t: 'pong' })
      })

      socket.on('error', (error) => {
        if (!settled) {
          finish({ ok: false, error: `连接失败：${error.message}` })
        } else {
          this.handleGuestDisconnect('网络连接已断开')
        }
      })
      socket.on('close', () => {
        if (this.socket !== socket) return
        if (!settled) {
          this.socket = null
          finish({ ok: false, error: '无法连接到房主，请检查 IP、端口和口令' })
          return
        }
        this.socket = null
        if (this.intentionalClose) return
        this.handleGuestDisconnect('与房主的连接已断开')
      })
    })
  }

  handleGuestDisconnect(reason) {
    if (this.intentionalClose || this.guestReconnectTimer) return
    if (!this.guestJoinInfo) {
      this.emitEvent({ type: 'closed', reason })
      this.mode = 'idle'
      return
    }
    this.scheduleGuestReconnect(0, reason)
  }

  scheduleGuestReconnect(attempt, reason) {
    const delays = [350, 900, 1600, 2600, 3800]
    if (attempt >= 5 || !this.guestJoinInfo) {
      this.guestJoinInfo = null
      this.guestResume = ''
      this.emitEvent({ type: 'closed', reason })
      this.mode = 'idle'
      return
    }
    this.guestReconnectAttempt = attempt + 1
    this.guestReconnectTimer = setTimeout(async () => {
      this.guestReconnectTimer = null
      if (!this.guestJoinInfo) return
      const info = this.guestJoinInfo
      const result = await this.join({
        ...info,
        timeout: 6000,
        silentReconnect: true,
      })
      if (!result.ok) this.scheduleGuestReconnect(attempt + 1, reason)
    }, delays[Math.min(attempt, delays.length - 1)])
  }

  startDiscovery() {
    this.stopDiscovery()
    if (!this.roomId || !this.port) return
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
    this.discoverySocket = socket
    socket.on('error', () => {
      this.stopDiscovery()
    })
    socket.on('message', (buffer, rinfo) => {
      let message = null
      try {
        message = JSON.parse(buffer.toString('utf8'))
      } catch {
        return
      }
      if (!message || message.t !== DISCOVERY_REQUEST.t) return
      const payload = Buffer.from(JSON.stringify({
        t: 'yijian-lan-room',
        v: 1,
        roomId: this.roomId,
        port: this.port,
        wsPort: this.wsPort,
        maxPeers: this.maxPeers,
        hostName: this.hostName,
        gameId: this.gameId,
      }))
      try {
        socket.send(payload, rinfo.port, rinfo.address)
      } catch {
        /* noop */
      }
    })
    try {
      socket.bind(DISCOVERY_PORT, () => {
        try {
          socket.setBroadcast(true)
        } catch {
          /* noop */
        }
      })
    } catch {
      this.stopDiscovery()
    }
  }

  stopDiscovery() {
    if (!this.discoverySocket) return
    const socket = this.discoverySocket
    this.discoverySocket = null
    try {
      socket.close()
    } catch {
      /* noop */
    }
  }

  discoverRooms({ timeout = 1400, gameId = '' } = {}) {
    return new Promise((resolve) => {
      const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
      const rooms = new Map()
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        try {
          socket.close()
        } catch {
          /* noop */
        }
        resolve({ ok: true, rooms: [...rooms.values()] })
      }
      const timer = setTimeout(finish, Math.max(300, Math.min(5000, Number(timeout) || 1400)))
      socket.on('error', () => {
        clearTimeout(timer)
        if (!settled) {
          settled = true
          resolve({ ok: false, error: '无法扫描局域网房间', rooms: [] })
        }
      })
      socket.on('message', (buffer, rinfo) => {
        let message = null
        try {
          message = JSON.parse(buffer.toString('utf8'))
        } catch {
          return
        }
        const room = parseDiscoveryRoom(message)
        if (!room) return
        if (gameId && room.gameId && room.gameId !== gameId) return
        room.host = rinfo.address
        room.key = `${room.roomId}:${room.port}`
        const existing = rooms.get(room.key)
        if (!existing) rooms.set(room.key, room)
        else if (existing.host === '127.0.0.1' && room.host !== '127.0.0.1') rooms.set(room.key, room)
      })
      try {
        socket.bind(0, () => {
          try {
            socket.setBroadcast(true)
            const payload = Buffer.from(JSON.stringify(DISCOVERY_REQUEST))
            socket.send(payload, DISCOVERY_PORT, '255.255.255.255')
            socket.send(payload, DISCOVERY_PORT, '127.0.0.1')
          } catch {
            clearTimeout(timer)
            finish()
          }
        })
      } catch {
        clearTimeout(timer)
        finish()
      }
    })
  }

  handleHostSocket(socket, fallbackName) {
    socket.setNoDelay(true)
    socket.setKeepAlive(true, 15_000)
    let pending = {
      socket,
      peerId: null,
      name: fallbackName,
      timer: null,
      alive: true,
      spectator: false,
      resume: crypto.randomBytes(8).toString('hex'),
      disconnectTimer: null,
    }
    this.pending.add(pending)

    const authTimer = setTimeout(() => {
      if (!pending.peerId) {
        writeFrame(socket, { t: 'error', message: '认证超时' })
        socket.destroy()
      }
    }, AUTH_TIMEOUT_MS)
    pending.timer = authTimer

    writeFrame(socket, {
      t: 'challenge',
      v: PROTOCOL_VERSION,
      room: this.roomId,
      salt: this.salt,
    })

    readFrames(socket, (message) => {
      if (!pending.peerId) {
        if (message.t !== 'auth' || !safeEqual(message.proof, this.expectedProof)) {
          writeFrame(socket, { t: 'error', message: '口令不正确' })
          socket.destroy()
          return
        }
        clearTimeout(authTimer)
        if (message.spectator === true) {
          if (this.spectators.size >= this.maxSpectators) {
            writeFrame(socket, { t: 'error', message: '观战人数已满' })
            socket.destroy()
            return
          }
          this.pending.delete(pending)
          this.spectatorSequence += 1
          const spectatorId = `s${this.spectatorSequence}`
          pending.peerId = spectatorId
          pending.spectator = true
          pending.name = typeof message.name === 'string' ? message.name.slice(0, 24) : '观众'
          this.spectators.set(spectatorId, pending)
          writeFrame(socket, {
            t: 'welcome',
            v: PROTOCOL_VERSION,
            peerId: spectatorId,
            room: this.roomId,
            name: this.hostName,
            spectator: true,
          })
          this.emitEvent({ type: 'spectator-joined', peerId: spectatorId, name: pending.name })
          return
        }
        const activeTcpPeers = [...this.peers.values()].filter((peer) => peer.socket).length
        const otherPending = [...this.pending].filter((item) => item !== pending).length
        if (activeTcpPeers + otherPending >= this.maxPeers) {
          writeFrame(socket, { t: 'error', message: '房间人数已满' })
          socket.destroy()
          return
        }
        const resume = typeof message.resume === 'string' ? message.resume : ''
        let resumed = null
        if (resume) {
          for (const peer of this.peers.values()) {
            if (peer.resume === resume && peer.peerId) {
              resumed = peer
              break
            }
          }
        }
        if (resumed) {
          this.pending.delete(pending)
          clearTimeout(resumed.disconnectTimer)
          resumed.socket = socket
          resumed.disconnectTimer = null
          resumed.name = typeof message.name === 'string' ? message.name.slice(0, 24) : resumed.name
          pending = resumed
          writeFrame(socket, {
            t: 'welcome',
            v: PROTOCOL_VERSION,
            peerId: resumed.peerId,
            room: this.roomId,
            name: this.hostName,
            resume: resumed.resume,
            resumed: true,
          })
          return
        }
        this.pending.delete(pending)
        this.peerSequence += 1
        const peerId = `p${this.peerSequence}`
        pending.peerId = peerId
        pending.name = typeof message.name === 'string' ? message.name.slice(0, 24) : fallbackName
        this.peers.set(peerId, pending)
        writeFrame(socket, {
          t: 'welcome',
          v: PROTOCOL_VERSION,
          peerId,
          room: this.roomId,
          name: this.hostName,
          resume: pending.resume,
        })
        this.emitEvent({ type: 'peer-joined', peerId, name: pending.name })
        return
      }

      if (pending.spectator) {
        if (message.t === 'ping') writeFrame(socket, { t: 'pong' })
        else if (message.t === 'bye') {
          this.spectators.delete(pending.peerId)
          this.emitEvent({ type: 'spectator-left', peerId: pending.peerId, name: pending.name })
          socket.destroy()
        }
        return
      }

      if (message.t === 'msg') {
        this.emitEvent({
          type: 'message',
          peerId: pending.peerId,
          event: String(message.event || ''),
          payload: message.payload,
        })
      } else if (message.t === 'ping') {
        writeFrame(socket, { t: 'pong' })
      } else if (message.t === 'bye') {
        clearTimeout(pending.disconnectTimer)
        if (pending.peerId && this.peers.get(pending.peerId) === pending) {
          this.peers.delete(pending.peerId)
          this.emitEvent({ type: 'peer-left', peerId: pending.peerId, name: pending.name })
        }
        socket.destroy()
      }
    })

    socket.on('close', () => {
      clearTimeout(authTimer)
      this.pending.delete(pending)
      if (pending.spectator) {
        if (this.spectators.get(pending.peerId) === pending) {
          this.spectators.delete(pending.peerId)
          this.emitEvent({ type: 'spectator-left', peerId: pending.peerId, name: pending.name })
        }
        return
      }
      if (pending.peerId && this.peers.get(pending.peerId) === pending) {
        if (pending.socket && pending.socket !== socket) return
        pending.socket = null
        clearTimeout(pending.disconnectTimer)
        pending.disconnectTimer = setTimeout(() => {
          if (this.peers.get(pending.peerId) !== pending) return
          this.peers.delete(pending.peerId)
          this.emitEvent({ type: 'peer-left', peerId: pending.peerId, name: pending.name })
        }, RESUME_GRACE_MS)
      }
    })
    socket.on('error', () => {
      // 'close' handles cleanup and notification.
    })
  }

  handleWsConnection(socket, fallbackName) {
    let pending = {
      socket,
      peerId: null,
      name: fallbackName,
      timer: null,
      spectator: false,
      resume: crypto.randomBytes(8).toString('hex'),
      disconnectTimer: null,
    }
    this.wsPending.add(pending)
    const authTimer = setTimeout(() => {
      if (!pending.peerId) {
        writeWs(socket, { t: 'error', message: '认证超时' })
        socket.close()
      }
    }, AUTH_TIMEOUT_MS)
    pending.timer = authTimer

    writeWs(socket, {
      t: 'challenge',
      v: PROTOCOL_VERSION,
      room: this.roomId,
      salt: this.salt,
    })

    socket.on('message', (raw) => {
      let message = null
      try {
        message = JSON.parse(raw.toString())
      } catch {
        socket.close()
        return
      }
      if (!message || typeof message !== 'object') return

      if (!pending.peerId) {
        if (message.t !== 'auth' || !safeEqual(message.proof, this.expectedProof)) {
          writeWs(socket, { t: 'error', message: '口令不正确' })
          socket.close()
          return
        }
        clearTimeout(authTimer)
        if (message.spectator === true) {
          if (this.wsSpectators.size >= this.maxSpectators) {
            writeWs(socket, { t: 'error', message: '观战人数已满' })
            socket.close()
            return
          }
          this.wsPending.delete(pending)
          this.spectatorSequence += 1
          const spectatorId = `s${this.spectatorSequence}`
          pending.peerId = spectatorId
          pending.spectator = true
          pending.name = typeof message.name === 'string' ? message.name.slice(0, 24) : '观众'
          this.wsSpectators.set(spectatorId, pending)
          writeWs(socket, {
            t: 'welcome',
            v: PROTOCOL_VERSION,
            peerId: spectatorId,
            room: this.roomId,
            name: this.hostName,
            spectator: true,
          })
          this.emitEvent({ type: 'spectator-joined', peerId: spectatorId, name: pending.name })
          return
        }
        const activeWsPlayers = [...this.wsPeers.values()].filter((peer) => peer.socket).length
        if (this.peers.size + activeWsPlayers + this.pending.size >= this.maxPeers) {
          writeWs(socket, { t: 'error', message: '房间人数已满' })
          socket.close()
          return
        }
        const resume = typeof message.resume === 'string' ? message.resume : ''
        let resumed = null
        if (resume) {
          for (const peer of this.wsPeers.values()) {
            if (peer.resume === resume && peer.peerId) {
              resumed = peer
              break
            }
          }
        }
        if (resumed) {
          this.wsPending.delete(pending)
          clearTimeout(resumed.disconnectTimer)
          resumed.socket = socket
          resumed.disconnectTimer = null
          resumed.name = typeof message.name === 'string' ? message.name.slice(0, 24) : resumed.name
          pending = resumed
          writeWs(socket, {
            t: 'welcome',
            v: PROTOCOL_VERSION,
            peerId: resumed.peerId,
            room: this.roomId,
            name: this.hostName,
            resume: resumed.resume,
            resumed: true,
          })
          return
        }
        this.wsPending.delete(pending)
        this.peerSequence += 1
        const peerId = `p${this.peerSequence}`
        pending.peerId = peerId
        pending.name = typeof message.name === 'string' ? message.name.slice(0, 24) : fallbackName
        this.wsPeers.set(peerId, pending)
        writeWs(socket, {
          t: 'welcome',
          v: PROTOCOL_VERSION,
          peerId,
          room: this.roomId,
          name: this.hostName,
          resume: pending.resume,
        })
        this.emitEvent({ type: 'peer-joined', peerId, name: pending.name })
        return
      }

      if (pending.spectator) {
        if (message.t === 'ping') writeWs(socket, { t: 'pong' })
        else if (message.t === 'bye') {
          this.wsSpectators.delete(pending.peerId)
          this.emitEvent({ type: 'spectator-left', peerId: pending.peerId, name: pending.name })
          socket.close()
        }
        return
      }

      if (message.t === 'msg') {
        this.emitEvent({
          type: 'message',
          peerId: pending.peerId,
          event: String(message.event || ''),
          payload: message.payload,
        })
      } else if (message.t === 'ping') {
        writeWs(socket, { t: 'pong' })
      } else if (message.t === 'bye') {
        clearTimeout(pending.disconnectTimer)
        if (pending.peerId && this.wsPeers.get(pending.peerId) === pending) {
          this.wsPeers.delete(pending.peerId)
          this.emitEvent({ type: 'peer-left', peerId: pending.peerId, name: pending.name })
        }
        socket.close()
      }
    })

    socket.on('close', () => {
      clearTimeout(authTimer)
      this.wsPending.delete(pending)
      if (pending.spectator) {
        if (this.wsSpectators.get(pending.peerId) === pending) {
          this.wsSpectators.delete(pending.peerId)
          this.emitEvent({ type: 'spectator-left', peerId: pending.peerId, name: pending.name })
        }
        return
      }
      if (pending.peerId && this.wsPeers.get(pending.peerId) === pending) {
        if (pending.socket && pending.socket !== socket) return
        pending.socket = null
        clearTimeout(pending.disconnectTimer)
        pending.disconnectTimer = setTimeout(() => {
          if (this.wsPeers.get(pending.peerId) !== pending) return
          this.wsPeers.delete(pending.peerId)
          this.emitEvent({ type: 'peer-left', peerId: pending.peerId, name: pending.name })
        }, RESUME_GRACE_MS)
      }
    })
    socket.on('error', () => {
      // 'close' handles cleanup and notification.
    })
  }

  send(event, payload, peerId = null) {
    const message = { t: 'msg', event, payload }
    if (this.mode === 'host') {
      let sent = 0
      if (peerId) {
        const peer = this.peers.get(peerId)
        if (peer?.socket) {
          writeFrame(peer.socket, message)
          sent += 1
        }
        const wsPeer = this.wsPeers.get(peerId)
        if (wsPeer?.socket) {
          writeWs(wsPeer.socket, message)
          sent += 1
        }
      } else {
        for (const peer of this.peers.values()) {
          if (peer.socket) writeFrame(peer.socket, message)
          sent += 1
        }
        for (const spectator of this.spectators.values()) {
          if (spectator.socket) writeFrame(spectator.socket, message)
          sent += 1
        }
        for (const peer of this.wsPeers.values()) {
          if (peer.socket) writeWs(peer.socket, message)
          sent += 1
        }
        for (const spectator of this.wsSpectators.values()) {
          if (spectator.socket) writeWs(spectator.socket, message)
          sent += 1
        }
      }
      return { ok: true, peers: this.peers.size + this.wsPeers.size, sent }
    }
    if (this.mode === 'guest' && this.socket) {
      return { ok: writeFrame(this.socket, message) }
    }
    return { ok: false, error: '当前没有联机连接' }
  }

  sendSpectators(event, payload) {
    if (this.mode !== 'host') return { ok: false, sent: 0 }
    const message = { t: 'msg', event, payload }
    let sent = 0
    for (const spectator of this.spectators.values()) {
      if (spectator.socket) {
        writeFrame(spectator.socket, message)
        sent += 1
      }
    }
    for (const spectator of this.wsSpectators.values()) {
      if (spectator.socket) {
        writeWs(spectator.socket, message)
        sent += 1
      }
    }
    return { ok: true, sent }
  }

  kick(peerId, reason = '已被房主移出房间') {
    if (this.mode !== 'host') return { ok: false }
    const peer = this.peers.get(peerId)
    if (peer?.socket) {
      writeFrame(peer.socket, { t: 'error', message: reason })
      peer.socket.destroy()
      return { ok: true }
    }
    const wsPeer = this.wsPeers.get(peerId)
    if (wsPeer?.socket) {
      writeWs(wsPeer.socket, { t: 'error', message: reason })
      wsPeer.socket.close()
      return { ok: true }
    }
    return { ok: false }
  }

  leave(reason = '联机已结束') {
    clearTimeout(this.guestReconnectTimer)
    this.guestReconnectTimer = null
    this.guestJoinInfo = null
    this.guestResume = ''
    if (this.mode === 'host') {
      for (const peer of this.peers.values()) {
        if (peer.socket) {
          writeFrame(peer.socket, { t: 'closed', reason })
          peer.socket.destroy()
        }
      }
      for (const spectator of this.spectators.values()) {
        if (spectator.socket) {
          writeFrame(spectator.socket, { t: 'closed', reason: '房主已关闭观战' })
          spectator.socket.destroy()
        }
      }
      for (const peer of this.wsPeers.values()) {
        if (peer.socket) {
          writeWs(peer.socket, { t: 'closed', reason })
          peer.socket.close()
        }
      }
      for (const spectator of this.wsSpectators.values()) {
        if (spectator.socket) {
          writeWs(spectator.socket, { t: 'closed', reason: '房主已关闭观战' })
          spectator.socket.close()
        }
      }
    } else if (this.mode === 'guest' && this.socket) {
      const socket = this.socket
      this.socket = null
      writeFrame(socket, { t: 'bye' })
      socket.destroy()
    }
    const wasActive = this.mode !== 'idle'
    this.closeSilently()
    return { ok: true, wasActive }
  }

  closeSilently() {
    this.intentionalClose = true
    this.stopDiscovery()
    for (const pending of this.pending) {
      clearTimeout(pending.timer)
      pending.socket.destroy()
    }
    this.pending.clear()
    for (const peer of this.peers.values()) {
      clearTimeout(peer.disconnectTimer)
      if (peer.socket) peer.socket.destroy()
    }
    this.peers.clear()
    for (const spectator of this.spectators.values()) {
      if (spectator.socket) spectator.socket.destroy()
    }
    this.spectators.clear()
    for (const pending of this.wsPending) {
      clearTimeout(pending.timer)
      pending.socket.terminate()
    }
    this.wsPending.clear()
    for (const peer of this.wsPeers.values()) {
      clearTimeout(peer.disconnectTimer)
      if (peer.socket) peer.socket.terminate()
    }
    this.wsPeers.clear()
    for (const spectator of this.wsSpectators.values()) {
      if (spectator.socket) spectator.socket.terminate()
    }
    this.wsSpectators.clear()
    if (this.wsServer) {
      try {
        this.wsServer.close()
      } catch {
        /* noop */
      }
      this.wsServer = null
    }
    if (this.server) {
      this.server.close()
      this.server = null
    }
    if (this.socket) {
      const socket = this.socket
      this.socket = null
      socket.destroy()
    }
    this.mode = 'idle'
    this.roomId = null
    this.salt = null
    this.port = null
    this.wsPort = null
    this.expectedProof = null
    this.peerId = null
    this.peerSequence = 0
    this.guestConnected = false
    this.spectator = false
    this.maxPeers = 1
    this.intentionalClose = false
    this.gameId = ''
  }

  emitEvent(data) {
    this.emit('event', data)
  }
}

module.exports = { LanService, networkAddresses, proofFor, parseDiscoveryRoom, DISCOVERY_PORT }
