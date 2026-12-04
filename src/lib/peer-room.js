import Peer from 'peerjs'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const ID_PREFIX = 'yijian-hall-'
const OPEN_TIMEOUT = 16000

export function makeRoomCode(length = 6) {
  let code = ''
  for (let index = 0; index < length; index += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  }
  return code
}

function peerIdFor(code) {
  return ID_PREFIX + code.toUpperCase()
}

function waitPeerOpen(peer) {
  if (peer.open) return Promise.resolve()
  return new Promise((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => finish(new Error('连接配对服务器超时，请检查网络后重试')), OPEN_TIMEOUT)
    function finish(error) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      peer.removeListener('open', onOpen)
      peer.removeListener('error', onError)
      if (error) reject(error)
      else resolve()
    }
    function onOpen() {
      finish()
    }
    function onError(error) {
      finish(error)
    }
    peer.once('open', onOpen)
    peer.once('error', onError)
  })
}

function waitConnectionOpen(conn) {
  if (conn.open) return Promise.resolve()
  return new Promise((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => finish(new Error('对方没有及时响应，请确认房间码正确')), OPEN_TIMEOUT)
    function finish(error) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      conn.off('open', onOpen)
      conn.off('error', onError)
      if (error) reject(error)
      else resolve()
    }
    function onOpen() {
      finish()
    }
    function onError(error) {
      finish(error)
    }
    conn.once('open', onOpen)
    conn.once('error', onError)
  })
}

function friendlyPeerError(error) {
  const type = error?.type ?? ''
  if (type === 'peer-unavailable') return '没有找到这个房间，请检查房间码'
  if (type === 'unavailable-id') return '房间码已被占用，请重新创建'
  if (type === 'network' || type === 'server-error' || type === 'socket-error') {
    return '配对服务器连接失败，请检查网络后重试'
  }
  if (type === 'browser-incompatible') return '当前浏览器不支持 WebRTC 联机'
  return error?.message || '房间码直连失败'
}

export class PeerRoom {
  constructor(role, { name = '玩家', maxPeers = 1, handlers = {} } = {}) {
    this.role = role
    this.name = name
    this.maxPeers = maxPeers
    this.handlers = handlers
    this.peer = null
    this.connections = new Map()
    this.hostConnection = null
    this.hostName = '房主'
    this.code = null
    this.closed = false
  }

  async host() {
    this.code = makeRoomCode()
    this.peer = new Peer(peerIdFor(this.code), { debug: 0 })
    this.peer.on('connection', (connection) => {
      if (this.closed) {
        connection.close()
        return
      }
      if (this.connections.size >= this.maxPeers) {
        connection.on('open', () => connection.close())
        return
      }
      this.attach(connection)
    })
    this.peer.on('error', (error) => {
      if (this.closed) return
      this.handlers.onError?.(friendlyPeerError(error))
    })
    await waitPeerOpen(this.peer)
    return this.code
  }

  async join(code) {
    this.code = String(code || '').trim().toUpperCase()
    this.peer = new Peer({ debug: 0 })
    this.peer.on('error', (error) => {
      if (this.closed) return
      this.handlers.onError?.(friendlyPeerError(error))
    })
    await waitPeerOpen(this.peer)
    const connection = this.peer.connect(peerIdFor(this.code), {
      reliable: true,
      serialization: 'json',
    })
    this.hostConnection = connection
    this.attach(connection, true)
    await waitConnectionOpen(connection)
    return this.code
  }

  attach(connection, isHostConnection = false) {
    const peerId = connection.peer
    if (this.role === 'host') this.connections.set(peerId, connection)
    connection.on('open', () => {
      if (this.closed) return
      connection.send({ type: 'hello', name: this.name, role: this.role })
      if (this.role === 'host') {
        this.handlers.onPeerOpen?.({ peerId, name: '玩家' })
      } else {
        this.hostConnection = connection
        this.handlers.onHostOpen?.({ hostName: '房主' })
      }
    })
    connection.on('data', (data) => {
      if (!data || typeof data !== 'object') return
      if (data.type === 'hello') {
        const remoteName = String(data.name || '').trim().slice(0, 20) || (this.role === 'host' ? '玩家' : '房主')
        if (this.role === 'host') {
          this.handlers.onPeerName?.({ peerId, name: remoteName })
        } else {
          this.hostName = remoteName
          this.handlers.onHostName?.(remoteName)
        }
        return
      }
      if (data.type === 'game' && data.event) {
        this.handlers.onMessage?.({
          peerId: this.role === 'host' ? peerId : 'host',
          event: data.event,
          payload: data.payload,
        })
      }
    })
    connection.on('close', () => {
      if (this.role === 'host') this.connections.delete(peerId)
      this.handlers.onPeerClose?.(peerId)
    })
    connection.on('error', () => {
      this.handlers.onError?.('房间码直连发生错误')
    })
    if (isHostConnection) this.hostConnection = connection
  }

  send(event, payload, peerId = null) {
    const encoded = { type: 'game', event, payload }
    if (this.role === 'guest') {
      if (!this.hostConnection?.open) return { ok: false, error: '房间码直连尚未就绪' }
      this.hostConnection.send(encoded)
      return { ok: true }
    }
    if (peerId) {
      const connection = this.connections.get(peerId)
      if (!connection?.open) return { ok: false, error: '该玩家已断开' }
      connection.send(encoded)
      return { ok: true }
    }
    let ok = false
    for (const connection of this.connections.values()) {
      if (!connection.open) continue
      connection.send(encoded)
      ok = true
    }
    return ok ? { ok: true } : { ok: false, error: '还没有玩家连接' }
  }

  close(reason = '房间码直连已断开') {
    if (this.closed) return
    this.closed = true
    for (const connection of this.connections.values()) {
      try {
        connection.close()
      } catch {
        /* noop */
      }
    }
    this.connections.clear()
    try {
      this.hostConnection?.close()
    } catch {
      /* noop */
    }
    try {
      this.peer?.destroy()
    } catch {
      /* noop */
    }
    this.handlers.onClose?.(reason)
  }
}
