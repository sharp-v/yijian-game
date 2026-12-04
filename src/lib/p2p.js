const P2P_PREFIX = 'YJ1:'
const ICE_TIMEOUT = 4500
const OPEN_TIMEOUT = 15000

export function supportsP2P() {
  return typeof window !== 'undefined' && typeof window.RTCPeerConnection === 'function'
}

export function encodeSignal(sdp, roomId = '') {
  return P2P_PREFIX + btoa(JSON.stringify({ v: 1, sdp, roomId }))
}

export function parseSignal(code) {
  const raw = String(code || '').replace(/\s+/g, '')
  if (!raw.startsWith(P2P_PREFIX)) throw new Error('配对码格式不正确')
  let parsed
  try {
    parsed = JSON.parse(atob(raw.slice(P2P_PREFIX.length)))
  } catch {
    throw new Error('配对码已损坏，请重新复制')
  }
  if (!parsed || parsed.v !== 1 || typeof parsed.sdp !== 'string' || !parsed.sdp.includes('v=0')) {
    throw new Error('配对码内容不完整')
  }
  return { sdp: parsed.sdp, roomId: typeof parsed.roomId === 'string' ? parsed.roomId : '' }
}

export function decodeSignal(code) {
  return parseSignal(code).sdp
}

function waitForIce(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise((resolve) => {
    let timer = null
    const done = () => {
      if (timer) clearTimeout(timer)
      pc.removeEventListener('icegatheringstatechange', check)
      resolve()
    }
    const check = () => {
      if (pc.iceGatheringState === 'complete') done()
    }
    pc.addEventListener('icegatheringstatechange', check)
    timer = setTimeout(done, ICE_TIMEOUT)
  })
}

function waitForOpen(channel) {
  if (channel?.readyState === 'open') return Promise.resolve()
  return new Promise((resolve, reject) => {
    if (!channel) {
      reject(new Error('数据通道未建立'))
      return
    }
    let timer = null
    const cleanup = () => {
      if (timer) clearTimeout(timer)
      channel.removeEventListener('open', onOpen)
      channel.removeEventListener('close', onClose)
    }
    const onOpen = () => {
      cleanup()
      resolve()
    }
    const onClose = () => {
      cleanup()
      reject(new Error('对方已断开连接'))
    }
    channel.addEventListener('open', onOpen)
    channel.addEventListener('close', onClose)
    timer = setTimeout(() => {
      cleanup()
      reject(new Error('连接超时，请确认两台设备在同一 Wi-Fi 下'))
    }, OPEN_TIMEOUT)
  })
}

export class P2PSession {
  constructor(role, handlers = {}, roomId = '') {
    this.role = role
    this.handlers = handlers
    this.roomId = roomId
    this.pc = null
    this.channel = null
    this.opened = false
    this.closed = false
  }

  get isOpen() {
    return this.channel?.readyState === 'open'
  }

  async createHost() {
    this.pc = new RTCPeerConnection({ iceServers: [] })
    this.channel = this.pc.createDataChannel('yijian', { ordered: true })
    this.bindChannel()
    const offer = await this.pc.createOffer()
    await this.pc.setLocalDescription(offer)
    await waitForIce(this.pc)
    this.assertCandidates()
    return encodeSignal(this.pc.localDescription.sdp, this.roomId)
  }

  async acceptOffer(offerCode) {
    const offer = parseSignal(offerCode)
    if (offer.roomId) this.roomId = offer.roomId
    this.pc = new RTCPeerConnection({ iceServers: [] })
    this.pc.ondatachannel = (event) => {
      this.channel = event.channel
      this.bindChannel()
    }
    await this.pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp })
    const answer = await this.pc.createAnswer()
    await this.pc.setLocalDescription(answer)
    await waitForIce(this.pc)
    this.assertCandidates()
    return encodeSignal(this.pc.localDescription.sdp, this.roomId)
  }

  async completeAnswer(answerCode) {
    if (!this.pc) throw new Error('当前没有待完成的连接')
    const answerSdp = decodeSignal(answerCode)
    await this.pc.setRemoteDescription({ type: 'answer', sdp: answerSdp })
    await waitForOpen(this.channel)
    return { ok: true }
  }

  send(event, payload) {
    if (!this.isOpen) return { ok: false, error: '手机直连尚未就绪' }
    try {
      this.channel.send(JSON.stringify({ event, payload }))
      return { ok: true }
    } catch {
      return { ok: false, error: '发送失败，连接可能已断开' }
    }
  }

  close(reason = '手机直连已断开') {
    if (this.closed) return
    this.closed = true
    try {
      this.channel?.close()
    } catch {
      /* noop */
    }
    try {
      this.pc?.close()
    } catch {
      /* noop */
    }
    this.handlers.onClose?.(reason)
  }

  assertCandidates() {
    const sdp = this.pc?.localDescription?.sdp || ''
    if (!sdp.includes('a=candidate')) {
      throw new Error('没有可用的局域网连接地址，请确认两台设备连接同一个 Wi-Fi')
    }
  }

  bindChannel() {
    if (!this.channel) return
    this.channel.onopen = () => {
      if (this.closed) return
      this.opened = true
      this.handlers.onOpen?.()
    }
    this.channel.onmessage = (event) => {
      if (this.closed) return
      let message = null
      try {
        message = JSON.parse(event.data)
      } catch {
        return
      }
      if (!message || typeof message !== 'object' || !message.event) return
      this.handlers.onMessage?.({ event: message.event, payload: message.payload })
    }
    this.channel.onclose = () => {
      if (!this.closed) this.close('对方已断开连接')
    }
    this.channel.onerror = () => {
      this.handlers.onError?.('手机直连发生错误')
    }
    this.pc.onconnectionstatechange = () => {
      if (this.closed) return
      if (this.pc.connectionState === 'failed') this.close('手机直连失败，请重新配对')
      else if (this.pc.connectionState === 'disconnected') {
        setTimeout(() => {
          if (!this.closed && this.pc?.connectionState === 'disconnected' && !this.opened) {
            this.close('手机直连失败，请重新配对')
          }
        }, 8000)
      }
    }
  }
}
