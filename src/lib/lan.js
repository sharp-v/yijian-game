import { reactive, watch } from 'vue'
import { sha256 } from 'js-sha256'
import { P2PSession, supportsP2P } from './p2p'
import { PeerRoom } from './peer-room'
import { setLanPresence } from './lan-presence'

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
  hostName: null,
  selfName: null,
  maxPeers: 1,
  spectator: false,
  spectators: 0,
  latency: null,
  latencies: {},
  error: '',
})

watch(
  () => lanState.mode,
  (mode) => setLanPresence(Boolean(mode)),
  { immediate: true },
)

watch(
  () => lanState.mode,
  (mode) => {
    if (mode) startLatencyProbe()
    else stopLatencyProbe()
  },
)

const messageListeners = new Set()
const peerListeners = new Set()
const closeListeners = new Set()
let bound = false
let mobileEventHandler = null
let mobileSocket = null
let mobileLastJoin = null
let mobileResume = ''
let mobileClosing = false
let mobileRetryTimer = null
let mobileRetryAttempt = 0
let p2pRole = null
let p2pSessions = new Map()
let p2pGuestSession = null
let p2pInviteSession = null
let p2pInvitePeerId = null
let p2pPeerSeq = 0
let peerRoom = null
let latencyTimer = null
let latencySentAt = 0
let latencyNonce = ''
const latencyPending = new Map()

function nowMs() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

function transportSend(event, payload, peerId = null) {
  if (peerRoom) return sendPeer(event, payload, peerId)
  if (p2pRole) return sendP2P(event, payload, peerId)
  if (api?.send) return api.send({ event, payload, peerId })
  if (mobileApi) return mobileApi.send({ event, payload, peerId })
  return Promise.resolve({ ok: false, error: '联机未就绪' })
}

function stopLatencyProbe() {
  if (latencyTimer) clearInterval(latencyTimer)
  latencyTimer = null
  latencySentAt = 0
  latencyNonce = ''
  latencyPending.clear()
  lanState.latency = null
  lanState.latencies = {}
}

function pingHost() {
  if (lanState.mode !== 'guest') return
  latencyNonce = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  latencySentAt = nowMs()
  latencyPending.set('host', { nonce: latencyNonce, at: latencySentAt })
  const result = transportSend('_ping', { nonce: latencyNonce })
  if (result?.then) {
    result.then((reply) => {
      if (!reply?.ok) {
        latencyPending.delete('host')
        lanState.latency = null
      }
    }).catch(() => {
      latencyPending.delete('host')
      lanState.latency = null
    })
  }
}

function pingPeers() {
  if (lanState.mode !== 'host') return
  const live = new Set()
  for (const peer of lanState.peers) {
    const nonce = `${peer.peerId}-${Date.now()}-${Math.random().toString(36).slice(2)}`
    live.add(peer.peerId)
    latencyPending.set(peer.peerId, { nonce, at: nowMs() })
    transportSend('_ping', { nonce }, peer.peerId)
  }
  for (const peerId of Object.keys(lanState.latencies)) {
    if (!live.has(peerId)) delete lanState.latencies[peerId]
  }
}

function probeLatency() {
  if (lanState.mode === 'guest') pingHost()
  else pingPeers()
}

function startLatencyProbe() {
  stopLatencyProbe()
  probeLatency()
  latencyTimer = setInterval(probeLatency, 4000)
}

function handleInternalMessage(data) {
  if (data.event === '_ping') {
    if (data.peerId) transportSend('_pong', data.payload, data.peerId)
    else if (lanState.mode === 'guest') transportSend('_pong', data.payload)
    return true
  }
  if (data.event === '_pong') {
    const nonce = data.payload?.nonce
    if (!nonce) return true
    let matched = null
    for (const [key, pending] of latencyPending) {
      if (pending.nonce === nonce) {
        matched = key
        break
      }
    }
    if (matched) {
      const pending = latencyPending.get(matched)
      const value = Math.max(1, Math.round(nowMs() - pending.at))
      if (lanState.mode === 'host') lanState.latencies = { ...lanState.latencies, [matched]: value }
      else lanState.latency = value
      latencyPending.delete(matched)
    }
    return true
  }
  return false
}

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
  lanState.hostName = null
  lanState.selfName = null
  lanState.maxPeers = 1
  lanState.spectator = false
  lanState.spectators = 0
  lanState.latency = null
  lanState.latencies = {}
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
    lanState.spectators = 0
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
  if (data.type === 'spectator-joined' || data.type === 'spectator-left') {
    if (data.type === 'spectator-joined') lanState.spectators += 1
    else lanState.spectators = Math.max(0, lanState.spectators - 1)
    notifyPeer({ ...data, type: data.type === 'spectator-joined' ? 'spectator-joined' : 'spectator-left' })
    return
  }
  if (data.type === 'message') {
    if (handleInternalMessage(data)) return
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
      join({ host, port, password, name = '玩家', timeout = 10000, silentReconnect = false, spectator = false } = {}) {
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
          if (!silentReconnect) {
            mobileRetryAttempt = 0
            mobileClosing = false
            if (mobileRetryTimer) window.clearTimeout(mobileRetryTimer)
            mobileRetryTimer = null
          }
          mobileLastJoin = { host: targetHost, port: targetPort, password, name, spectator }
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
              ws.send(JSON.stringify({
                t: 'auth',
                v: 1,
                proof,
                name,
                resume: mobileResume || undefined,
                spectator: spectator || undefined,
              }))
              return
            }
            if (message.t === 'welcome') {
              joined = true
              settled = true
              mobileResume = typeof message.resume === 'string' ? message.resume : mobileResume
              mobileRetryAttempt = 0
              window.clearTimeout(timer)
              resolve({
                ok: true,
                roomId: message.room,
                peerId: message.peerId,
                hostName: message.name || '房主',
                spectator: Boolean(message.spectator),
              })
              return
            }
            if (message.t === 'error') {
              finish({ ok: false, error: message.message || '连接失败' })
              return
            }
            if (message.t === 'closed') {
              joined = false
              mobileClosing = true
              mobileLastJoin = null
              mobileResume = ''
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
              if (mobileSocket === ws) mobileSocket = null
              if (!mobileClosing && mobileLastJoin) {
                scheduleMobileReconnect()
                return
              }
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
        mobileClosing = true
        mobileLastJoin = null
        mobileResume = ''
        if (mobileRetryTimer) window.clearTimeout(mobileRetryTimer)
        mobileRetryTimer = null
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

function scheduleMobileReconnect() {
  if (mobileClosing || !mobileLastJoin) return
  if (mobileRetryTimer) window.clearTimeout(mobileRetryTimer)
  if (mobileRetryAttempt >= 5) {
    mobileLastJoin = null
    mobileEventHandler?.({ type: 'closed', reason: '与房主的连接已断开' })
    return
  }
  const delays = [350, 900, 1600, 2600, 3800]
  const delay = delays[Math.min(mobileRetryAttempt, delays.length - 1)]
  mobileRetryAttempt += 1
  mobileRetryTimer = window.setTimeout(async () => {
    mobileRetryTimer = null
    if (mobileClosing || !mobileLastJoin) return
    const result = await mobileApi.join({ ...mobileLastJoin, silentReconnect: true, timeout: 6000 })
    if (!result.ok) scheduleMobileReconnect()
  }, delay)
}

function p2pRoomId() {
  return `P2P-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
}

function p2pPeerId() {
  p2pPeerSeq += 1
  return `p2p-${p2pPeerSeq}`
}

function closeP2P(reason = '房间码直连已断开') {
  const sessions = new Set()
  for (const session of p2pSessions.values()) sessions.add(session)
  if (p2pGuestSession) sessions.add(p2pGuestSession)
  if (p2pInviteSession) sessions.add(p2pInviteSession)
  p2pRole = null
  p2pSessions = new Map()
  p2pGuestSession = null
  p2pInviteSession = null
  p2pInvitePeerId = null
  for (const session of sessions) session.close(reason)
}

function p2pHandlers(role, peerId, name) {
  return {
    onOpen() {
      if (role === 'host') {
        if (!lanState.peers.some((peer) => peer.peerId === peerId)) {
          lanState.peers.push({ peerId, name })
        }
        lanState.status = 'hosting'
        notifyPeer({ type: 'joined', peerId, name })
      } else {
        lanState.status = 'joined'
        lanState.peers = [{ peerId: 'host', name: '房主' }]
        notifyPeer({ type: 'joined', peerId: 'host', name: '房主' })
      }
    },
    onMessage({ event, payload }) {
      handleEvent({
        type: 'message',
        peerId: role === 'host' ? peerId : 'host',
        event,
        payload,
      })
    },
    onClose() {
      if (role === 'host') {
        const wasPeer = lanState.peers.some((peer) => peer.peerId === peerId)
        p2pSessions.delete(peerId)
        if (p2pInvitePeerId === peerId) {
          p2pInviteSession = null
          p2pInvitePeerId = null
        }
        lanState.peers = lanState.peers.filter((peer) => peer.peerId !== peerId)
        if (lanState.peers.length) lanState.status = 'hosting'
        else lanState.status = 'signaling'
        if (wasPeer) notifyPeer({ type: 'left', peerId, name })
      } else {
        p2pGuestSession = null
        if (p2pRole === 'guest' && lanState.transport === 'p2p') {
          p2pRole = null
          handleEvent({ type: 'closed', reason: '房间码直连已断开' })
        }
      }
    },
    onError(message) {
      lanState.error = message
    },
  }
}

async function createP2PHost(options = {}) {
  if (!p2pSupported) return { ok: false, error: '当前设备不支持房间码直连' }
  closePeer()
  closeP2P()
  resetState()
  lanState.error = ''
  const maxPeers = Math.max(1, Math.min(3, Number(options.maxPeers) || 1))
  const roomId = p2pRoomId()
  const peerId = p2pPeerId()
  const name = `玩家 ${p2pPeerSeq}`
  const session = new P2PSession('host', p2pHandlers('host', peerId, name), roomId)
  p2pRole = 'host'
  p2pSessions.set(peerId, session)
  p2pInviteSession = session
  p2pInvitePeerId = peerId
  try {
    const offer = await session.createHost()
    lanState.mode = 'host'
    lanState.status = 'signaling'
    lanState.transport = 'p2p'
    lanState.roomId = roomId
    lanState.maxPeers = maxPeers
    return { ok: true, offer, roomId, peerId }
  } catch (error) {
    session.close('创建配对码失败')
    p2pSessions.delete(peerId)
    p2pInviteSession = null
    p2pInvitePeerId = null
    p2pRole = null
    lanState.error = error?.message || '创建直连房间失败'
    return { ok: false, error: lanState.error }
  }
}

async function inviteNextP2P() {
  if (p2pRole !== 'host' || lanState.transport !== 'p2p') {
    return { ok: false, error: '当前没有房主房间' }
  }
  if (lanState.peers.length >= lanState.maxPeers) {
    return { ok: false, error: '玩家已经到齐' }
  }
  if (p2pInviteSession) {
    return { ok: false, error: '请先完成当前邀请' }
  }
  lanState.error = ''
  const peerId = p2pPeerId()
  const name = `玩家 ${p2pPeerSeq}`
  const session = new P2PSession('host', p2pHandlers('host', peerId, name), lanState.roomId)
  p2pSessions.set(peerId, session)
  p2pInviteSession = session
  p2pInvitePeerId = peerId
  try {
    const offer = await session.createHost()
    return { ok: true, offer, peerId }
  } catch (error) {
    session.close('创建邀请失败')
    p2pSessions.delete(peerId)
    p2pInviteSession = null
    p2pInvitePeerId = null
    lanState.error = error?.message || '生成下一位邀请码失败'
    return { ok: false, error: lanState.error }
  }
}

async function acceptP2POffer(offerCode) {
  if (!p2pSupported) return { ok: false, error: '当前设备不支持房间码直连' }
  closePeer()
  closeP2P()
  resetState()
  lanState.error = ''
  const roomId = p2pRoomId()
  const session = new P2PSession('guest', p2pHandlers('guest'))
  p2pRole = 'guest'
  p2pGuestSession = session
  try {
    const answer = await session.acceptOffer(offerCode)
    lanState.mode = 'guest'
    lanState.status = 'signaling'
    lanState.transport = 'p2p'
    lanState.roomId = session.roomId || roomId
    lanState.maxPeers = 3
    return { ok: true, answer, roomId: lanState.roomId }
  } catch (error) {
    session.close('生成应答码失败')
    p2pGuestSession = null
    p2pRole = null
    lanState.error = error?.message || '无法读取配对码'
    return { ok: false, error: lanState.error }
  }
}

async function completeP2PAnswer(answerCode) {
  if (p2pRole !== 'host' || lanState.mode !== 'host' || !p2pInviteSession) {
    return { ok: false, error: '当前没有待完成的邀请' }
  }
  lanState.error = ''
  const session = p2pInviteSession
  try {
    await session.completeAnswer(answerCode)
    if (p2pInviteSession === session) {
      p2pInviteSession = null
      p2pInvitePeerId = null
    }
    return { ok: true }
  } catch (error) {
    lanState.error = error?.message || '房间码直连失败'
    return { ok: false, error: lanState.error }
  }
}

function sendP2P(event, payload, peerId = null) {
  if (p2pRole === 'guest') {
    if (!p2pGuestSession) return Promise.resolve({ ok: false, error: '房间码直连未就绪' })
    return Promise.resolve(p2pGuestSession.send(event, payload))
  }
  if (p2pRole !== 'host') return Promise.resolve({ ok: false, error: '房间码直连未就绪' })
  if (peerId) {
    const session = p2pSessions.get(peerId)
    if (!session) return Promise.resolve({ ok: false, error: '该玩家已断开' })
    return Promise.resolve(session.send(event, payload))
  }
  const sessions = [...p2pSessions.values()].filter((session) => session.isOpen)
  if (!sessions.length) return Promise.resolve({ ok: false, error: '还没有玩家连接' })
  let ok = true
  for (const session of sessions) {
    const result = session.send(event, payload)
    if (!result.ok) ok = false
  }
  return Promise.resolve(ok ? { ok: true } : { ok: false, error: '部分玩家发送失败' })
}

function closePeer(reason = '房间码直连已断开') {
  if (!peerRoom) return
  const room = peerRoom
  peerRoom = null
  room.close(reason)
}

function peerHandlers(role) {
  return {
    onPeerOpen({ peerId, name }) {
      if (!lanState.peers.some((peer) => peer.peerId === peerId)) {
        lanState.peers.push({ peerId, name })
      }
      lanState.status = 'hosting'
      notifyPeer({ type: 'joined', peerId, name })
    },
    onPeerName({ peerId, name }) {
      const peer = lanState.peers.find((item) => item.peerId === peerId)
      if (peer) peer.name = name
    },
    onHostOpen({ hostName }) {
      lanState.status = 'joined'
      lanState.hostName = hostName || '房主'
      lanState.peers = [{ peerId: 'host', name: lanState.hostName }]
      notifyPeer({ type: 'joined', peerId: 'host', name: lanState.hostName })
    },
    onHostName(name) {
      lanState.hostName = name
      const host = lanState.peers.find((peer) => peer.peerId === 'host')
      if (host) host.name = name
    },
    onPeerClose(peerId) {
      if (role === 'host') {
        const wasPeer = lanState.peers.some((peer) => peer.peerId === peerId)
        lanState.peers = lanState.peers.filter((peer) => peer.peerId !== peerId)
        if (lanState.peers.length) lanState.status = 'hosting'
        else lanState.status = 'signaling'
        if (wasPeer) notifyPeer({ type: 'left', peerId })
      } else if (lanState.transport === 'peer') {
        handleEvent({ type: 'closed', reason: '房主已断开连接' })
      }
    },
    onMessage({ peerId, event, payload }) {
      handleEvent({ type: 'message', peerId, event, payload })
    },
    onClose(reason) {
      if (lanState.transport === 'peer') handleEvent({ type: 'closed', reason })
    },
    onError(message) {
      lanState.error = message
    },
  }
}

async function createPeerHost(options = {}) {
  if (!p2pSupported) return { ok: false, error: '当前设备不支持房间码直连' }
  closePeer()
  closeP2P()
  resetState()
  lanState.error = ''
  const maxPeers = Math.max(1, Math.min(3, Number(options.maxPeers) || 1))
  lanState.selfName = options.name?.trim()?.slice(0, 20) || '房主'
  const room = new PeerRoom('host', {
    name: options.name || '房主',
    maxPeers,
    handlers: peerHandlers('host'),
  })
  peerRoom = room
  try {
    const code = await room.host()
    lanState.mode = 'host'
    lanState.status = 'signaling'
    lanState.transport = 'peer'
    lanState.roomId = code
    lanState.maxPeers = maxPeers
    return { ok: true, code, roomId: code }
  } catch (error) {
    lanState.transport = null
    room.close('创建房间失败')
    peerRoom = null
    lanState.error = error?.message || '创建直连房间失败'
    return { ok: false, error: lanState.error }
  }
}

async function joinPeerRoom({ code, name = '玩家' } = {}) {
  if (!p2pSupported) return { ok: false, error: '当前设备不支持房间码直连' }
  const roomCode = String(code || '').trim().toUpperCase()
  if (!/^[A-Z2-9]{4,8}$/.test(roomCode)) return { ok: false, error: '请输入 4–8 位房间码' }
  closePeer()
  closeP2P()
  resetState()
  lanState.error = ''
  lanState.mode = 'guest'
  lanState.status = 'signaling'
  lanState.transport = 'peer'
  lanState.roomId = roomCode
  const room = new PeerRoom('guest', {
    name,
    maxPeers: 1,
    handlers: peerHandlers('guest'),
  })
  lanState.selfName = name?.trim()?.slice(0, 20) || '玩家'
  peerRoom = room
  try {
    await room.join(roomCode)
    if (lanState.status === 'signaling') {
      lanState.status = 'joined'
      lanState.peers = [{ peerId: 'host', name: room.hostName || '房主' }]
      notifyPeer({ type: 'joined', peerId: 'host', name: room.hostName || '房主' })
    }
    return { ok: true, code: roomCode }
  } catch (error) {
    lanState.transport = null
    room.close('加入房间失败')
    peerRoom = null
    lanState.error = error?.message || '加入直连房间失败'
    return { ok: false, error: lanState.error }
  }
}

function sendPeer(event, payload, peerId = null) {
  if (!peerRoom) return Promise.resolve({ ok: false, error: '房间码直连未就绪' })
  return Promise.resolve(peerRoom.send(event, payload, peerId))
}

export function useLan() {
  bind()

  async function host(options) {
    bind()
    if (!api) return { ok: false, error: '当前网页端请使用房间码直连，或加入电脑房间' }
    closePeer()
    closeP2P()
    lanState.error = ''
    lanState.selfName = options?.name?.trim()?.slice(0, 20) || '房主'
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
    closePeer()
    closeP2P()
    lanState.selfName = options?.name?.trim()?.slice(0, 20) || '玩家'
    if (api) {
      lanState.error = ''
      try {
        const result = await api.join(options)
        if (result.ok) {
          lanState.mode = 'guest'
          lanState.status = 'joined'
          lanState.roomId = result.roomId
          lanState.peerId = result.peerId
          lanState.hostName = result.hostName || '房主'
          lanState.spectator = Boolean(result.spectator)
          lanState.peers = [{ peerId: 'host', name: lanState.hostName }]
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
        lanState.hostName = result.hostName || '房主'
        lanState.spectator = Boolean(result.spectator)
        lanState.peers = [{ peerId: 'host', name: lanState.hostName }]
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
    closePeer()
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
    return transportSend(event, payload, peerId)
  }

  function sendSpectators(event, payload) {
    if (api?.sendSpectators) return api.sendSpectators({ event, payload })
    return Promise.resolve({ ok: false, sent: 0 })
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

  async function discoverRooms(options = {}) {
    if (!api?.discoverRooms) {
      return { ok: false, rooms: [], error: '当前环境不支持自动发现房间' }
    }
    try {
      return await api.discoverRooms(options)
    } catch {
      return { ok: false, rooms: [], error: '扫描房间失败' }
    }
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
    canDiscover: Boolean(api?.discoverRooms),
    host,
    join,
    leave,
    send,
    sendSpectators,
    discoverRooms,
    peerHost: createPeerHost,
    peerJoin: joinPeerRoom,
    canPeer: p2pSupported,
    p2pHost: createP2PHost,
    p2pInviteNext: inviteNextP2P,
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
