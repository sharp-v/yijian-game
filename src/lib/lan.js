import { reactive } from 'vue'
import { sha256 } from 'js-sha256'

const api = typeof window !== 'undefined' ? window.yijian?.lan : null
const hasWebSocket = typeof window !== 'undefined' && typeof WebSocket !== 'undefined'

export const lanState = reactive({
  available: Boolean(api?.available || hasWebSocket),
  canHost: Boolean(api?.available),
  mode: null,
  status: 'idle',
  roomId: null,
  port: null,
  wsPort: null,
  addresses: [],
  peers: [],
  peerId: null,
  maxPeers: 1,
  error: '',
})

const messageListeners = new Set()
const peerListeners = new Set()
const closeListeners = new Set()
let bound = false
let mobileEventHandler = null
let mobileSocket = null

function resetState() {
  lanState.mode = null
  lanState.status = 'idle'
  lanState.roomId = null
  lanState.port = null
  lanState.wsPort = null
  lanState.addresses = []
  lanState.peers = []
  lanState.peerId = null
  lanState.maxPeers = 1
  lanState.error = ''
}

function notifyPeer(payload) {
  for (const listener of peerListeners) {
    try {
      listener(payload)
    } catch {
      /* noop */
    }
  }
}

function notifyClose(reason) {
  for (const listener of closeListeners) {
    try {
      listener(reason)
    } catch {
      /* noop */
    }
  }
}

function handleEvent(data) {
  if (!data || typeof data !== 'object') return
  if (data.type === 'hosting') {
    lanState.status = 'hosting'
    lanState.roomId = data.roomId ?? lanState.roomId
    lanState.port = data.port ?? lanState.port
    lanState.wsPort = data.wsPort ?? lanState.wsPort
    lanState.maxPeers = data.maxPeers ?? lanState.maxPeers
    return
  }
  if (data.type === 'peer-joined') {
    if (!lanState.peers.some((peer) => peer.peerId === data.peerId)) {
      lanState.peers.push({ peerId: data.peerId, name: data.name || '对手' })
    }
    notifyPeer({ type: 'joined', ...data })
    return
  }
  if (data.type === 'peer-left') {
    lanState.peers = lanState.peers.filter((peer) => peer.peerId !== data.peerId)
    notifyPeer({ type: 'left', ...data })
    return
  }
  if (data.type === 'message') {
    for (const listener of messageListeners) {
      try {
        listener(data)
      } catch {
        /* noop */
      }
    }
    return
  }
  if (data.type === 'closed') {
    const reason = data.reason || '联机已断开'
    resetState()
    notifyClose(reason)
    return
  }
  if (data.type === 'error') {
    lanState.error = data.message || '联机发生错误'
  }
}

function bind() {
  if (bound) return
  if (api?.onEvent) api.onEvent(handleEvent)
  else if (mobileApi) mobileApi.onEvent(handleEvent)
  bound = true
}

function mobileProof(password, room, salt) {
  const hmac = sha256.hmac.create(String(password))
  hmac.update(`${room}:${salt}`)
  return hmac.hex()
}

const mobileApi = !api && hasWebSocket
  ? {
      available: true,
      canHost: false,
      onEvent(handler) {
        mobileEventHandler = handler
      },
      async host() {
        return { ok: false, error: '手机端请由电脑创建房间，手机加入即可' }
      },
      join({ host, port, password, name = '手机玩家', timeout = 10000 } = {}) {
        return new Promise((resolve) => {
          const targetHost = String(host || '').trim().replace(/^wss?:\/\//, '').replace(/\/.*$/, '')
          const targetPort = Number(port)
          if (!targetHost) {
            resolve({ ok: false, error: '请填写房主 IP' })
            return
          }
          if (!Number.isInteger(targetPort) || targetPort < 1 || targetPort > 65535) {
            resolve({ ok: false, error: '端口不正确' })
            return
          }
          const url = `ws://${targetHost}:${targetPort}`
          let settled = false
          let joined = false
          const ws = new WebSocket(url)
          mobileSocket = ws
          const timer = window.setTimeout(() => {
            if (settled && !joined) return
            settled = true
            try {
              ws.close()
            } catch {
              /* noop */
            }
            resolve({ ok: false, error: '连接超时，请检查 IP、手机端口和防火墙' })
          }, timeout)

          const finish = (result) => {
            if (settled) return
            settled = true
            window.clearTimeout(timer)
            if (!result.ok) {
              try {
                ws.close()
              } catch {
                /* noop */
              }
              if (mobileSocket === ws) mobileSocket = null
            }
            resolve(result)
          }

          ws.addEventListener('message', (event) => {
            let message = null
            try {
              message = JSON.parse(event.data)
            } catch {
              return
            }
            if (!message || typeof message !== 'object') return
            if (message.t === 'challenge') {
              const proof = mobileProof(password, message.room, message.salt)
              ws.send(JSON.stringify({ t: 'auth', v: 1, proof, name }))
              return
            }
            if (message.t === 'welcome') {
              joined = true
              settled = true
              window.clearTimeout(timer)
              resolve({ ok: true, roomId: message.room, peerId: message.peerId })
              return
            }
            if (message.t === 'error') {
              finish({ ok: false, error: message.message || '连接失败' })
              return
            }
            if (message.t === 'closed') {
              joined = false
              mobileEventHandler?.({ type: 'closed', reason: message.reason || '房主已断开连接' })
              try {
                ws.close()
              } catch {
                /* noop */
              }
              return
            }
            if (message.t === 'msg') {
              mobileEventHandler?.({
                type: 'message',
                peerId: 'host',
                event: message.event,
                payload: message.payload,
              })
            }
          })

          ws.addEventListener('error', () => {
            finish({ ok: false, error: '连接失败，请检查 IP、手机端口和口令' })
          })
          ws.addEventListener('close', () => {
            if (!joined && !settled) {
              finish({ ok: false, error: '无法连接到房主，请检查 IP、手机端口和口令' })
              return
            }
            if (joined) {
              joined = false
              mobileEventHandler?.({ type: 'closed', reason: '与房主的连接已断开' })
            }
            if (mobileSocket === ws) mobileSocket = null
          })
        })
      },
      send({ event, payload }) {
        if (!mobileSocket || mobileSocket.readyState !== 1) {
          return Promise.resolve({ ok: false, error: '联机连接未就绪' })
        }
        mobileSocket.send(JSON.stringify({ t: 'msg', event, payload }))
        return Promise.resolve({ ok: true })
      },
      async leave() {
        if (!mobileSocket) return
        const socket = mobileSocket
        mobileSocket = null
        try {
          if (socket.readyState === 1) socket.send(JSON.stringify({ t: 'bye' }))
          socket.close()
        } catch {
          /* noop */
        }
      },
      async addresses() {
        return []
      },
    }
  : null

export function useLan() {
  bind()

  async function host(options) {
    bind()
    if (!api) return { ok: false, error: '手机端请由电脑创建房间，手机加入即可' }
    lanState.error = ''
    lanState.peers = []
    try {
      const result = await api.host(options)
      if (result.ok) {
        lanState.mode = 'host'
        lanState.status = 'hosting'
        lanState.roomId = result.roomId
        lanState.port = result.port
        lanState.wsPort = result.wsPort ?? (result.port ? result.port + 1 : null)
        lanState.addresses = result.addresses ?? []
        lanState.maxPeers = result.maxPeers ?? options.maxPeers ?? 1
      } else {
        lanState.error = result.error ?? '创建房间失败'
      }
      return result
    } catch (error) {
      lanState.error = error?.message || '创建房间失败'
      return { ok: false, error: lanState.error }
    }
  }

  async function join(options) {
    bind()
    if (api) {
      lanState.error = ''
      try {
        const result = await api.join(options)
        if (result.ok) {
          lanState.mode = 'guest'
          lanState.status = 'joined'
          lanState.roomId = result.roomId
          lanState.peerId = result.peerId
          lanState.peers = [{ peerId: 'host', name: '房主' }]
        } else {
          lanState.error = result.error ?? '连接失败'
        }
        return result
      } catch (error) {
        lanState.error = error?.message || '连接失败'
        return { ok: false, error: lanState.error }
      }
    }
    if (!mobileApi) return { ok: false, error: '当前环境不支持局域网联机' }
    lanState.error = ''
    try {
      const result = await mobileApi.join(options)
      if (result.ok) {
        lanState.mode = 'guest'
        lanState.status = 'joined'
        lanState.roomId = result.roomId
        lanState.peerId = result.peerId
        lanState.peers = [{ peerId: 'host', name: '房主' }]
      } else {
        lanState.error = result.error ?? '连接失败'
      }
      return result
    } catch (error) {
      lanState.error = error?.message || '连接失败'
      return { ok: false, error: lanState.error }
    }
  }

  async function leave() {
    if (api?.leave) {
      try {
        await api.leave()
      } catch {
        /* noop */
      }
    } else if (mobileApi) {
      await mobileApi.leave()
    }
    resetState()
  }

  function send(event, payload, peerId = null) {
    if (api?.send) return api.send({ event, payload, peerId })
    if (mobileApi) return mobileApi.send({ event, payload, peerId })
    return Promise.resolve({ ok: false, error: '联机未就绪' })
  }

  async function getAddresses() {
    if (api?.addresses) {
      try {
        return await api.addresses()
      } catch {
        return []
      }
    }
    return []
  }

  function onMessage(callback) {
    bind()
    messageListeners.add(callback)
    return () => messageListeners.delete(callback)
  }

  function onPeer(callback) {
    bind()
    peerListeners.add(callback)
    return () => peerListeners.delete(callback)
  }

  function onClosed(callback) {
    bind()
    closeListeners.add(callback)
    return () => closeListeners.delete(callback)
  }

  return {
    state: lanState,
    available: Boolean(api || mobileApi),
    canHost: Boolean(api),
    host,
    join,
    leave,
    send,
    getAddresses,
    onMessage,
    onPeer,
    onClosed,
  }
}

export function formatLanAddress(peer) {
  if (!peer) return ''
  return `${peer.address}:${peer.port ?? ''}`
}
