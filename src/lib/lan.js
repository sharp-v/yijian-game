import { reactive } from 'vue'
import { sha256 } from 'js-sha256'
import { P2PSession, supportsP2P } from './p2p'

const api = typeof window !== 'undefined' ? window.yijian?.lan : null
const hasWebSocket = typeof window !== 'undefined' && typeof WebSocket !== 'undefined'
const p2pSupported = supportsP2P()

export const lanState = reactive({
  available: Boolean(api?.available || hasWebSocket || p2pSupported),
  canHost: Boolean(api?.available),
  mode: null,
  status: 'idle',
  transport: null,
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
let p2pSession = null

function resetState() {
  lanState.mode = null
  lanState.status = 'idle'
  lanState.transport = null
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

function p2pRoomId() {
  return `P2P-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
}

function closeP2P() {
  if (!p2pSession) return
  const session = p2pSession
  p2pSession = null
  session.close('手机直连已断开')
}

function p2pHandlers(role) {
  return {
    onOpen() {
      if (role === 'host') {
        lanState.status = 'hosting'
        if (!lanState.peers.length) {
          lanState.peers = [{ peerId: 'phone-peer', name: '手机玩家' }]
        }
        notifyPeer({ type: 'joined', peerId: 'phone-peer', name: '手机玩家' })
      } else {
        lanState.status = 'joined'
        lanState.peers = [{ peerId: 'host', name: '手机房主' }]
        notifyPeer({ type: 'joined', peerId: 'host', name: '手机房主' })
      }
    },
    onMessage({ event, payload }) {
      handleEvent({
        type: 'message',
        peerId: role === 'host' ? 'phone-peer' : 'host',
        event,
        payload,
      })
    },
    onClose(reason) {
      if (p2pSession) p2pSession = null
      if (lanState.transport === 'p2p') {
        handleEvent({ type: 'closed', reason })
      }
    },
    onError(message) {
      lanState.error = message
    },
  }
}

async function createP2PHost() {
  if (!p2pSupported) return { ok: false, error: '当前浏览器不支持手机直连' }
  closeP2P()
  resetState()
  lanState.error = ''
  const roomId = p2pRoomId()
  const session = new P2PSession('host', p2pHandlers('host'), roomId)
  p2pSession = session
  try {
    const offer = await session.createHost()
    lanState.mode = 'host'
    lanState.status = 'signaling'
    lanState.transport = 'p2p'
    lanState.roomId = roomId
    lanState.maxPeers = 1
    return { ok: true, offer, roomId }
  } catch (error) {
    session.close('创建配对码失败')
    p2pSession = null
    lanState.error = error?.message || '创建手机房间失败'
    return { ok: false, error: lanState.error }
  }
}

async function acceptP2POffer(offerCode) {
  if (!p2pSupported) return { ok: false, error: '当前浏览器不支持手机直连' }
  closeP2P()
  resetState()
  lanState.error = ''
  const roomId = p2pRoomId()
  const session = new P2PSession('guest', p2pHandlers('guest'))
  p2pSession = session
  try {
    const answer = await session.acceptOffer(offerCode)
    lanState.mode = 'guest'
    lanState.status = 'signaling'
    lanState.transport = 'p2p'
    lanState.roomId = session.roomId || roomId
    lanState.maxPeers = 1
    return { ok: true, answer, roomId: lanState.roomId }
  } catch (error) {
    session.close('生成应答码失败')
    p2pSession = null
    lanState.error = error?.message || '无法读取配对码'
    return { ok: false, error: lanState.error }
  }
}

async function completeP2PAnswer(answerCode) {
  if (!p2pSession || lanState.mode !== 'host' || lanState.transport !== 'p2p') {
    return { ok: false, error: '当前没有待完成的手机房间' }
  }
  lanState.error = ''
  try {
    await p2pSession.completeAnswer(answerCode)
    return { ok: true }
  } catch (error) {
    lanState.error = error?.message || '手机直连失败'
    return { ok: false, error: lanState.error }
  }
}

function sendP2P(event, payload) {
  if (!p2pSession) return Promise.resolve({ ok: false, error: '手机直连未就绪' })
  return Promise.resolve(p2pSession.send(event, payload))
}

export function useLan() {
  bind()

  async function host(options) {
    bind()
    if (!api) return { ok: false, error: '手机端请使用手机直连，或加入电脑房间' }
    closeP2P()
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
    closeP2P()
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
    closeP2P()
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
    if (p2pSession) return sendP2P(event, payload)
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
    available: Boolean(api || mobileApi || p2pSupported),
    canHost: Boolean(api),
    canP2P: p2pSupported,
    host,
    join,
    leave,
    send,
    p2pHost: createP2PHost,
    p2pAcceptOffer: acceptP2POffer,
    p2pCompleteAnswer: completeP2PAnswer,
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
