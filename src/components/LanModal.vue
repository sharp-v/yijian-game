<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import BaseModal from './BaseModal.vue'
import { useLan } from '../lib/lan'
import { loadNickname, normalizeNickname, saveNickname } from '../lib/nickname'
import { GAME_TIME_OPTIONS, MOVE_TIME_OPTIONS, onlineOptions, saveOnlineOptions } from '../lib/online-options'
import { MAHJONG_VARIANTS } from '../games/mahjong'
import { loadRecentRooms, removeRecentRoom, roomKey, saveRecentRoom } from '../lib/lan-rooms'

const props = defineProps({
  game: { type: Object, required: true },
  maxPeers: { type: Number, default: 1 },
  initialRoom: { type: String, default: '' },
})

const emit = defineEmits(['close', 'start'])
const lan = useLan()
const p2pAvailable = computed(() => lan.canP2P)
const p2pTabLabel = computed(() => (lan.canHost ? '房间码直连' : '手机开房'))

function randomPassword() {
  return String(Math.floor(100000 + Math.random() * 900000))
}

const nickname = ref(loadNickname())

const inviteCode = String(props.initialRoom || '').trim().toUpperCase()

function persistNickname() {
  const saved = saveNickname(nickname.value)
  if (saved) nickname.value = saved
}

onMounted(persistNickname)
onBeforeUnmount(persistNickname)
const tab = ref(inviteCode ? 'p2p' : (lan.canHost ? 'host' : (p2pAvailable.value ? 'p2p' : 'join')))
const port = ref('8765')
const password = ref(randomPassword())
const joinHost = ref('')
const joinPort = ref(lan.canHost ? '8765' : '8766')
const joinPassword = ref('')
const spectateMode = ref(false)
const busy = ref(false)
const localError = ref('')
const copied = ref('')
const p2pMode = ref(inviteCode ? 'join' : null)
const p2pOffer = ref('')
const p2pAnswer = ref('')
const p2pInput = ref('')
const p2pAnswerInput = ref('')
const peerCodeInput = ref(inviteCode)
const recentRooms = ref([])
const discoveredRooms = ref([])
const scanning = ref(false)
const scannedOnce = ref(false)

onMounted(() => {
  persistNickname()
  recentRooms.value = loadRecentRooms().filter((room) => !room.gameId || room.gameId === props.game.id)
})

const hosting = computed(() => lan.state.mode === 'host' && lan.state.status === 'hosting')
const joined = computed(() => lan.state.mode === 'guest' && lan.state.status === 'joined')
const p2pHosting = computed(() => lan.state.transport === 'p2p' && lan.state.mode === 'host')
const p2pAllReady = computed(() => p2pHosting.value && lan.state.peers.length >= props.maxPeers)
const p2pGuestSignaling = computed(
  () => lan.state.transport === 'p2p' && lan.state.mode === 'guest' && lan.state.status === 'signaling',
)
const peerHosting = computed(() => lan.state.transport === 'peer' && lan.state.mode === 'host')
const peerGuestSignaling = computed(
  () => lan.state.transport === 'peer' && lan.state.mode === 'guest' && lan.state.status === 'signaling',
)
const peerAllReady = computed(() => peerHosting.value && lan.state.peers.length >= props.maxPeers)
const peerReady = computed(() => lan.state.peers.length >= props.maxPeers)
const errorText = computed(() => localError.value || lan.state.error)
const hostAddress = computed(() => {
  const item = lan.state.addresses?.[0]
  return item ? `${item.address}:${lan.state.port}` : `本机IP:${lan.state.port ?? port.value}`
})
const phonePort = computed(() => lan.state.wsPort ?? (lan.state.port ? Number(lan.state.port) + 1 : '—'))
const phoneAddress = computed(() => {
  const item = lan.state.addresses?.[0]
  return item ? `${item.address}:${phonePort.value}` : `本机IP:${phonePort.value}`
})
const roomPlayers = computed(() => {
  if (lan.state.mode === 'host') {
    return [
      { key: 'self', name: `${lan.state.selfName || '房主'}（房主）`, latency: null, self: true },
      ...lan.state.peers.map((peer) => ({
        key: peer.peerId,
        name: peer.name || '玩家',
        latency: lan.state.latencies?.[peer.peerId] ?? null,
        self: false,
      })),
    ]
  }
  if (lan.state.mode === 'guest') {
    return [
      { key: 'host', name: lan.state.hostName || '房主', latency: lan.state.latency, self: false },
      {
        key: 'self',
        name: `${lan.state.selfName || '你'}${lan.state.spectator ? '（观战）' : ''}`,
        latency: null,
        self: true,
      },
    ]
  }
  return []
})

const roomSeats = computed(() => {
  const players = roomPlayers.value
  const total = Math.max(players.length, props.maxPeers + 1)
  return Array.from({ length: total }, (_, index) => (
    players[index] ?? { key: `empty-${index}`, empty: true }
  ))
})

const shareUrl = computed(() => {
  if (typeof window === 'undefined') return ''
  const suffix = lan.state.roomId ? `?room=${encodeURIComponent(lan.state.roomId)}` : ''
  return `${window.location.origin}${window.location.pathname}#/${props.game.id}${suffix}`
})

const inviteText = computed(
  () => `来弈间一起玩「${props.game.name}」！打开链接会自动填入房间码 ${lan.state.roomId}：${shareUrl.value}`,
)

function seatInitial(name) {
  return (name || '?').replace(/[（(].*$/, '').trim().slice(0, 1).toUpperCase() || '?'
}

function seatName(seat) {
  return String(seat?.name || '').replace(/（房主）$/, '')
}

async function shareInvite() {
  if (!lan.state.roomId) return
  try {
    if (navigator.share) {
      await navigator.share({ title: `弈间 · ${props.game.name}`, text: inviteText.value })
      return
    }
  } catch (error) {
    if (error?.name === 'AbortError') return
  }
  await copyText(inviteText.value)
  copied.value = 'invite'
  window.setTimeout(() => {
    if (copied.value === 'invite') copied.value = ''
  }, 1800)
}

function latencyText(player) {
  if (player.self) return '本机'
  if (!player.latency) return '探测中'
  return `${player.latency}ms`
}

function latencyTone(player) {
  if (!player.latency) return ''
  return player.latency >= 150 ? 'slow' : player.latency >= 80 ? 'mid' : 'fast'
}

function validatePort(value) {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1024 || parsed > 65535) {
    localError.value = '端口需要在 1024–65535 之间'
    return null
  }
  return parsed
}

function nicknameValid() {
  const value = normalizeNickname(nickname.value)
  if (!value) {
    localError.value = '昵称需要 2–12 个字符'
    return false
  }
  nickname.value = saveNickname(value)
  return true
}

async function startHosting() {
  localError.value = ''
  if (!nicknameValid()) return
  const targetPort = validatePort(port.value)
  if (targetPort === null) return
  if (password.value.trim().length < 4) {
    localError.value = '口令至少需要 4 位'
    return
  }
  busy.value = true
  const result = await lan.host({
    port: targetPort,
    password: password.value.trim(),
    maxPeers: props.maxPeers,
    name: nickname.value,
    gameId: props.game.id,
  })
  busy.value = false
  if (!result.ok) localError.value = result.error
}

async function joinHosting() {
  localError.value = ''
  if (!nicknameValid()) return
  const targetPort = validatePort(joinPort.value)
  if (targetPort === null) return
  if (!joinHost.value.trim()) {
    localError.value = '请填写房主的局域网 IP'
    return
  }
  if (joinPassword.value.trim().length < 4) {
    localError.value = '请填写房主提供的口令'
    return
  }
  busy.value = true
  const result = await lan.join({
    host: joinHost.value.trim(),
    port: targetPort,
    password: joinPassword.value.trim(),
    name: nickname.value,
    spectator: spectateMode.value,
  })
  busy.value = false
  if (!result.ok) {
    localError.value = result.error
    return
  }
  if (spectateMode.value) return
  recentRooms.value = saveRecentRoom({
    type: 'join',
    gameId: props.game.id,
    host: joinHost.value.trim(),
    port: targetPort,
    password: joinPassword.value.trim(),
    name: result.hostName || lan.state.hostName || '局域网房间',
  })
}

function resetP2PFields() {
  p2pMode.value = null
  p2pOffer.value = ''
  p2pAnswer.value = ''
  p2pInput.value = ''
  p2pAnswerInput.value = ''
  peerCodeInput.value = ''
}

async function createPeerRoom() {
  localError.value = ''
  if (!nicknameValid()) return
  p2pMode.value = 'host'
  busy.value = true
  const result = await lan.peerHost({ maxPeers: props.maxPeers, name: nickname.value })
  busy.value = false
  if (!result.ok) localError.value = result.error
}

async function joinPeerRoom() {
  localError.value = ''
  if (!nicknameValid()) return
  const code = peerCodeInput.value.trim().toUpperCase()
  if (!/^[A-Z2-9]{4,8}$/.test(code)) {
    localError.value = '请输入 4–8 位房间码'
    return
  }
  p2pMode.value = 'join'
  busy.value = true
  const result = await lan.peerJoin({ code, name: nickname.value })
  busy.value = false
  if (!result.ok) {
    localError.value = result.error
    return
  }
  recentRooms.value = saveRecentRoom({
    type: 'peer',
    gameId: props.game.id,
    roomId: code,
    name: '房间码直连',
  })
}

function recentDescription(room) {
  if (room.type === 'peer') return `房间码 ${room.roomId}`
  return `${room.host}:${room.port}${room.name ? ` · ${room.name}` : ''}`
}

function usingRecentRoom(room) {
  if (room.type === 'peer') {
    tab.value = 'p2p'
    p2pMode.value = 'join'
    peerCodeInput.value = room.roomId
    joinPeerRoom()
    return
  }
  tab.value = 'join'
  joinHost.value = room.host
  joinPort.value = String(room.port)
  joinPassword.value = room.password || ''
  joinHosting()
}

function forgetRecentRoom(room) {
  recentRooms.value = removeRecentRoom(roomKey(room))
}

async function scanRooms() {
  if (!lan.canDiscover || scanning.value) return
  scanning.value = true
  localError.value = ''
  const result = await lan.discoverRooms({ gameId: props.game.id, timeout: 1400 })
  scanning.value = false
  scannedOnce.value = true
  if (!result.ok) localError.value = result.error
  else discoveredRooms.value = result.rooms || []
}

function useDiscoveredRoom(room) {
  tab.value = 'join'
  joinHost.value = room.host
  joinPort.value = String(room.port)
  joinPassword.value = ''
  localError.value = ''
}

async function createP2PRoom() {
  localError.value = ''
  p2pMode.value = 'host'
  p2pOffer.value = ''
  busy.value = true
  const result = await lan.p2pHost({ maxPeers: props.maxPeers })
  busy.value = false
  if (!result.ok) localError.value = result.error
  else p2pOffer.value = result.offer
}

async function inviteNextPlayer() {
  localError.value = ''
  p2pAnswerInput.value = ''
  busy.value = true
  const result = await lan.p2pInviteNext()
  busy.value = false
  if (!result.ok) localError.value = result.error
  else p2pOffer.value = result.offer
}

async function acceptP2PRoom() {
  localError.value = ''
  if (!p2pInput.value.trim()) {
    localError.value = '请先粘贴另一台手机的配对码'
    return
  }
  busy.value = true
  const result = await lan.p2pAcceptOffer(p2pInput.value)
  busy.value = false
  if (!result.ok) localError.value = result.error
  else {
    p2pAnswer.value = result.answer
    p2pInput.value = ''
  }
}

async function finishP2P() {
  localError.value = ''
  if (!p2pAnswerInput.value.trim()) {
    localError.value = '请粘贴对方返回的应答码'
    return
  }
  busy.value = true
  const result = await lan.p2pCompleteAnswer(p2pAnswerInput.value)
  busy.value = false
  if (!result.ok) localError.value = result.error
  else {
    p2pAnswerInput.value = ''
    p2pOffer.value = ''
  }
}

function startGame() {
  if (!hosting.value || !peerReady.value) return
  emit('start')
}

async function leaveRoom() {
  await lan.leave()
  localError.value = ''
  resetP2PFields()
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const field = document.createElement('textarea')
    field.value = text
    field.style.position = 'fixed'
    field.style.opacity = '0'
    document.body.appendChild(field)
    field.select()
    try {
      document.execCommand('copy')
    } finally {
      field.remove()
    }
  }
  copied.value = text
  window.setTimeout(() => {
    if (copied.value === text) copied.value = ''
  }, 1600)
}

function close() {
  emit('close')
}
</script>

<template>
  <BaseModal :title="`${game.name} · 局域网联机`" eyebrow="LAN PLAY" @close="close">
    <div v-if="!lan.available" class="lan-unavailable">
      <span class="lan-unavailable-icon">⌁</span>
      <h4>需要在桌面版中联机</h4>
      <p>浏览器无法在局域网里开放端口。请使用 Electron 桌面版（<code>npm run dev</code> 或安装包）创建 / 加入房间。</p>
      <button class="btn" type="button" @click="close">知道了</button>
    </div>

    <template v-else>
      <div v-if="!hosting && !joined && !p2pHosting && !p2pGuestSignaling && !peerHosting && !peerGuestSignaling" class="lan-nickname">
        <label>
          <span>我的昵称</span>
          <input v-model="nickname" type="text" maxlength="12" autocomplete="off" placeholder="2–12 个字符" @input="persistNickname" @change="nicknameValid" />
        </label>
        <span class="lan-nickname-hint">联机时其他玩家会看到这个名字，自动保存在本机</span>
      </div>

      <div v-if="!hosting && !joined && !p2pHosting && !p2pGuestSignaling && !peerHosting && !peerGuestSignaling" class="lan-tabs">
        <button v-if="lan.canHost" type="button" :class="{ active: tab === 'host' }" @click="tab = 'host'; localError = ''">创建房间</button>
        <button v-if="p2pAvailable" type="button" :class="{ active: tab === 'p2p' }" @click="tab = 'p2p'; localError = ''">{{ p2pTabLabel }}</button>
        <button type="button" :class="{ active: tab === 'join' }" @click="tab = 'join'; localError = ''">加入房间</button>
      </div>

      <div
        v-if="recentRooms.length && !hosting && !joined && !p2pHosting && !p2pGuestSignaling && !peerHosting && !peerGuestSignaling"
        class="recent-rooms"
      >
        <div class="recent-rooms-head">
          <strong>最近房间</strong>
          <span>仅保存在本机</span>
        </div>
        <div v-for="room in recentRooms" :key="roomKey(room)" class="recent-room">
          <button class="recent-room-main" type="button" @click="usingRecentRoom(room)">
            <span class="recent-room-name">{{ room.name || '局域网房间' }}</span>
            <span class="recent-room-desc">{{ recentDescription(room) }}</span>
          </button>
          <button class="recent-room-remove" type="button" title="从列表移除" @click="forgetRecentRoom(room)">×</button>
        </div>
      </div>

      <p v-if="tab === 'p2p' && !hosting && !joined && !p2pHosting && !p2pGuestSignaling && !peerHosting && !peerGuestSignaling" class="lan-mobile-only">
        手机不能像电脑一样监听局域网端口。这里用点对点房间码开房：创建 6 位房间码，其他设备输入即可加入；配对阶段需要联网，连上后牌局数据点对点传输。
      </p>

      <template v-if="tab === 'p2p' && p2pAvailable && !peerHosting && !peerGuestSignaling && !joined">
        <template v-if="!p2pMode">
          <div class="p2p-choice">
            <button class="p2p-choice-btn" type="button" @click="createPeerRoom">
              <span class="p2p-choice-icon">◌</span>
              <strong>{{ lan.canHost ? '创建直连房间' : '创建手机房间' }}</strong>
              <em>生成 6 位房间码{{ lan.canHost ? '' : '，需要联网配对' }}</em>
            </button>
            <button class="p2p-choice-btn" type="button" @click="p2pMode = 'join'; localError = ''">
              <span class="p2p-choice-icon">⌁</span>
              <strong>加入直连房间</strong>
              <em>输入房主的房间码</em>
            </button>
          </div>
        </template>
        <template v-else-if="p2pMode === 'join'">
          <p class="lan-desc">输入房主屏幕上的房间码，点击加入。不需要复制长配对码。</p>
          <input
            v-model="peerCodeInput"
            class="peer-code-input"
            type="text"
            maxlength="8"
            autocomplete="off"
            autocapitalize="characters"
            placeholder="例如 7K2M9Q"
            @input="peerCodeInput = peerCodeInput.toUpperCase().replace(/[^A-Z2-9]/g, '')"
            @keyup.enter="joinPeerRoom"
          />
          <button class="btn btn-primary lan-submit" type="button" :disabled="busy || !peerCodeInput.trim()" @click="joinPeerRoom">
            {{ busy ? '正在加入…' : '加入房间' }}
          </button>
          <button class="btn lan-submit" type="button" @click="p2pMode = null; localError = ''">返回</button>
        </template>
        <template v-else>
          <p class="lan-desc">正在向配对服务器申请房间码，请保持网络连接。</p>
          <button class="btn btn-primary lan-submit" type="button" :disabled="busy" @click="createPeerRoom">
            {{ busy ? '正在创建…' : '重新创建房间' }}
          </button>
          <button class="btn lan-submit" type="button" @click="p2pMode = null; localError = ''">返回</button>
        </template>
      </template>

      <template v-else-if="peerHosting">
        <div class="online-config">
          <div class="online-config-title">联机规则</div>
          <label v-if="props.game.id === 'mahjong'" class="online-config-wide">
            <span>麻将玩法</span>
            <select v-model="onlineOptions.mahjongVariant" @change="saveOnlineOptions">
              <option v-for="variant in MAHJONG_VARIANTS" :key="variant.id" :value="variant.id">{{ variant.name }} · {{ variant.short }}</option>
            </select>
          </label>
          <label v-if="props.game.id !== 'mahjong'">
            <span>步时</span>
            <select v-model.number="onlineOptions.moveSeconds" @change="saveOnlineOptions">
              <option v-for="item in MOVE_TIME_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label v-if="props.game.id !== 'mahjong'">
            <span>局时</span>
            <select v-model.number="onlineOptions.gameSeconds" @change="saveOnlineOptions">
              <option v-for="item in GAME_TIME_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label v-if="props.game.id !== 'mahjong'" class="online-config-check">
            <input v-model="onlineOptions.allowUndo" type="checkbox" @change="saveOnlineOptions" />
            <span>允许悔棋（需对方同意）</span>
          </label>
        </div>

        <div class="lan-room-head">
          <span class="status-dot" :class="{ thinking: !peerAllReady }"></span>
          <div>
            <strong>{{ peerAllReady ? '房间码直连已连接' : lan.canHost ? '直连房间已创建' : '手机房间已创建' }}</strong>
            <span>房间码 {{ lan.state.roomId }} · 点对点直连</span>
          </div>
        </div>

        <div class="lan-seats">
          <div
            v-for="seat in roomSeats"
            :key="seat.key"
            class="lan-seat"
            :class="{ empty: seat.empty, self: seat.self }"
          >
            <span class="lan-seat-avatar">{{ seat.empty ? '+' : seatInitial(seat.name) }}</span>
            <div class="lan-seat-info">
              <strong>{{ seat.empty ? '等待玩家加入' : seatName(seat) }}</strong>
              <small>{{ seat.empty ? '空位' : seat.self ? '房主 · 本机' : '已连接' }}</small>
            </div>
            <em v-if="!seat.empty" :class="latencyTone(seat)">{{ latencyText(seat) }}</em>
          </div>
        </div>

        <template v-if="!peerAllReady">
          <p class="lan-desc lan-room-desc">把这个 6 位房间码告诉其他玩家，他们输入后即可加入。</p>
          <div class="peer-code-display">{{ lan.state.roomId }}</div>
          <div class="lan-invite-actions">
            <button class="mini-action p2p-copy" type="button" @click="copyText(lan.state.roomId)">
              {{ copied === lan.state.roomId ? '已复制' : '复制房间码' }}
            </button>
            <button class="mini-action p2p-copy" type="button" @click="shareInvite">
              {{ copied === 'invite' ? '已复制邀请' : '分享邀请' }}
            </button>
          </div>
          <div class="lan-waiting">
            <span class="waiting-line ready"><i class="status-dot"></i>{{ lan.state.peers.length }}/{{ props.maxPeers }} 位玩家已连接 · 共 {{ roomSeats.length }} 席</span>
          </div>
          <div class="lan-actions">
            <button class="btn" type="button" @click="leaveRoom">关闭房间</button>
          </div>
        </template>

        <template v-else>
          <div class="lan-waiting">
            <span class="waiting-line ready"><i class="status-dot"></i>{{ lan.state.peers.length }} 位玩家已连接，可以开始</span>
          </div>
          <div class="lan-actions">
            <button class="btn" type="button" @click="leaveRoom">关闭房间</button>
            <button class="btn btn-primary" type="button" @click="startGame">开始对局</button>
          </div>
        </template>
      </template>

      <template v-else-if="peerGuestSignaling">
        <div class="lan-room-head">
          <span class="status-dot thinking"></span>
          <div>
            <strong>正在加入房间</strong>
            <span>房间码 {{ lan.state.roomId }}</span>
          </div>
        </div>
        <p class="lan-desc">正在和房主建立点对点连接…</p>
        <div class="lan-actions">
          <button class="btn" type="button" @click="leaveRoom">取消</button>
        </div>
      </template>

      <template v-else-if="tab === 'host' && !hosting && !joined">
        <p class="lan-desc">在局域网内开一个房间。电脑玩家连接 PC 端口，手机玩家连接手机端口；两个端口使用同一口令。</p>
        <div class="lan-form">
          <label>
            <span>监听端口</span>
            <input v-model="port" inputmode="numeric" type="number" min="1024" max="65535" />
          </label>
          <label>
            <span>房间口令</span>
            <div class="inline-field">
              <input v-model="password" type="text" maxlength="64" autocomplete="off" />
              <button class="mini-action" type="button" @click="password = randomPassword()">换一个</button>
            </div>
          </label>
        </div>
        <p class="lan-note">口令至少 4 位，不会以明文发送；仅限可信局域网使用。</p>
        <button class="btn btn-primary lan-submit" type="button" :disabled="busy" @click="startHosting">
          {{ busy ? '正在创建…' : '创建房间' }}
        </button>
      </template>

      <template v-else-if="tab === 'join' && !hosting && !joined">
        <p class="lan-desc">输入房主屏幕上的局域网 IP、端口和口令。电脑版填 PC 端口；手机 / 平板填手机端口。</p>
        <div v-if="lan.canDiscover" class="lan-discovery">
          <div class="lan-discovery-head">
            <span>局域网房间</span>
            <button class="mini-action" type="button" :disabled="scanning" @click="scanRooms">
              {{ scanning ? '扫描中…' : '扫描' }}
            </button>
          </div>
          <div v-if="discoveredRooms.length" class="lan-discovery-list">
            <button
              v-for="room in discoveredRooms"
              :key="room.key || `${room.host}:${room.port}`"
              type="button"
              class="lan-discovery-room"
              @click="useDiscoveredRoom(room)"
            >
              <span>{{ room.hostName }}</span>
              <em>{{ room.host }}:{{ room.port }} · 房间 {{ room.roomId }}</em>
            </button>
          </div>
          <p v-else-if="scannedOnce" class="lan-discovery-empty">没有发现房间。确认房主已创建房间，且在同一局域网。</p>
          <p v-else class="lan-discovery-empty">点击扫描，查找同一局域网里正在开房的设备。</p>
        </div>
        <div class="lan-form">
          <label>
            <span>房主 IP</span>
            <input v-model="joinHost" type="text" placeholder="例如 192.168.1.23" autocomplete="off" />
          </label>
          <div class="lan-inline-row">
            <label>
              <span>端口</span>
              <input v-model="joinPort" inputmode="numeric" type="number" min="1" max="65535" />
            </label>
            <label>
              <span>口令</span>
              <input v-model="joinPassword" type="password" maxlength="64" autocomplete="off" placeholder="房主提供的口令" />
            </label>
          </div>
        </div>
        <label v-if="['gomoku', 'xiangqi', 'connect4', 'reversi', 'tictactoe', 'checkers', 'mahjong', 'doudizhu'].includes(props.game.id)" class="spectate-toggle">
          <input v-model="spectateMode" type="checkbox" />
          <span>以观战身份加入（只读棋盘，不占玩家座位）</span>
        </label>
        <button class="btn btn-primary lan-submit" type="button" :disabled="busy" @click="joinHosting">
          {{ busy ? '正在连接…' : spectateMode ? '加入观战' : '加入房间' }}
        </button>
      </template>

      <template v-else-if="hosting">
        <div class="online-config">
          <div class="online-config-title">联机规则</div>
          <label v-if="props.game.id === 'mahjong'" class="online-config-wide">
            <span>麻将玩法</span>
            <select v-model="onlineOptions.mahjongVariant" @change="saveOnlineOptions">
              <option v-for="variant in MAHJONG_VARIANTS" :key="variant.id" :value="variant.id">{{ variant.name }} · {{ variant.short }}</option>
            </select>
          </label>
          <label v-if="props.game.id !== 'mahjong'">
            <span>步时</span>
            <select v-model.number="onlineOptions.moveSeconds" @change="saveOnlineOptions">
              <option v-for="item in MOVE_TIME_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label v-if="props.game.id !== 'mahjong'">
            <span>局时</span>
            <select v-model.number="onlineOptions.gameSeconds" @change="saveOnlineOptions">
              <option v-for="item in GAME_TIME_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label v-if="props.game.id !== 'mahjong'" class="online-config-check">
            <input v-model="onlineOptions.allowUndo" type="checkbox" @change="saveOnlineOptions" />
            <span>允许悔棋（需对方同意）</span>
          </label>
        </div>

        <div class="lan-room-head">
          <span class="status-dot"></span>
          <div>
            <strong>房间已创建</strong>
            <span>房间号 {{ lan.state.roomId }}</span>
          </div>
          <button class="mini-action" type="button" @click="copyText(`${hostAddress} 口令 ${password}；手机端口 ${phonePort}`)">
            {{ copied ? '已复制' : '复制信息' }}
          </button>
        </div>

        <div class="lan-roster">
          <span v-for="player in roomPlayers" :key="player.key" class="lan-roster-player">
            <i class="status-dot" :class="{ thinking: !player.self && !player.latency }"></i>
            <span class="lan-roster-name">{{ player.name }}</span>
            <em :class="latencyTone(player)">{{ latencyText(player) }}</em>
          </span>
        </div>

        <div class="lan-addresses">
          <span class="lan-section-label">把这个地址告诉对手</span>
          <button
            v-for="item in lan.state.addresses"
            :key="item.address"
            class="lan-address"
            type="button"
            @click="copyText(`${item.address}:${lan.state.port}`)"
          >
            <span class="lan-address-icon">⌂</span>
            <span class="lan-address-main">
              <strong>{{ item.address }}:{{ lan.state.port }}</strong>
              <em>{{ item.name }}</em>
            </span>
            <span class="lan-copy">{{ copied === `${item.address}:${lan.state.port}` ? '已复制' : '复制' }}</span>
          </button>
        </div>

        <div class="lan-credential">
          <span>PC 端口 <strong>{{ lan.state.port }}</strong></span>
          <span>手机端口 <strong>{{ phonePort }}</strong></span>
          <span>口令 <strong>{{ password }}</strong></span>
          <span>人数 <strong>{{ lan.state.peers.length }}/{{ props.maxPeers }}</strong></span>
          <span>观众 <strong>{{ lan.state.spectators }}</strong></span>
        </div>

        <div class="lan-mobile-hint">
          <span>手机 / 平板加入：<strong>{{ phoneAddress }}</strong></span>
          <span>电脑加入：<strong>{{ hostAddress }}</strong></span>
        </div>

        <div class="lan-waiting">
          <span v-if="!peerReady" class="waiting-line"><i class="status-dot thinking"></i>等待玩家加入房间…（{{ lan.state.peers.length }}/{{ props.maxPeers }}）</span>
          <span v-else class="waiting-line ready"><i class="status-dot"></i>{{ lan.state.peers.length }} 位玩家已加入，可以开始</span>
        </div>

        <div class="lan-actions">
          <button class="btn" type="button" @click="leaveRoom">关闭房间</button>
          <button class="btn btn-primary" type="button" :disabled="!peerReady" @click="startGame">开始对局</button>
        </div>
      </template>

      <template v-else-if="joined">
        <div class="lan-room-head">
          <span class="status-dot"></span>
          <div>
            <strong>已加入房间</strong>
            <span>房间号 {{ lan.state.roomId }}</span>
          </div>
        </div>
        <div class="lan-roster">
          <span v-for="player in roomPlayers" :key="player.key" class="lan-roster-player">
            <i class="status-dot" :class="{ thinking: !player.self && !player.latency }"></i>
            <span class="lan-roster-name">{{ player.name }}</span>
            <em :class="latencyTone(player)">{{ latencyText(player) }}</em>
          </span>
        </div>
        <div class="lan-waiting guest">
          <span class="waiting-line"><i class="status-dot thinking"></i>等待房主开始对局…</span>
          <p>房主开始后，棋盘会自动同步。</p>
        </div>
        <div class="lan-actions">
          <button class="btn" type="button" @click="leaveRoom">断开连接</button>
        </div>
      </template>

      <p v-if="errorText" class="lan-error">{{ errorText }}</p>
      <p v-if="!hosting && !joined" class="lan-security">
        {{ tab === 'p2p' ? '电脑和手机都需要联网完成配对；棋局数据点对点传输，房间码只发给一起对局的人。' : '仅在同一局域网内使用；请勿把口令发给不可信的人。' }}
      </p>
    </template>
  </BaseModal>
</template>

<style scoped>
.lan-tabs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  gap: 3px;
  margin-bottom: 18px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.018);
}

.lan-tabs button {
  height: 31px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.2s;
}

.lan-tabs button.active {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--jade);
}

.lan-desc {
  margin-bottom: 16px;
  color: var(--text-soft);
  font-size: calc((12px) * var(--text-scale, 1));
  line-height: 1.8;
}

.lan-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.lan-form label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}

.lan-form label > span {
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.lan-form input {
  width: 100%;
  height: 38px;
  padding: 0 11px;
  border: 1px solid var(--line-strong);
  border-radius: 7px;
  outline: none;
  background: var(--field-bg);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((12px) * var(--text-scale, 1));
  letter-spacing: 0.04em;
  transition: border-color 0.2s, background 0.2s;
}

.lan-form input:focus {
  border-color: rgba(var(--accent-rgb), 0.48);
  background: var(--field-bg-focus);
}

.lan-form input::placeholder {
  color: var(--faint);
  font-family: var(--font-sans);
  letter-spacing: 0.02em;
}

.inline-field {
  display: flex;
  gap: 6px;
}

.inline-field input {
  flex: 1;
}

.mini-action {
  flex: 0 0 auto;
  height: 38px;
  padding: 0 11px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.2s;
}

.mini-action:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--text-soft);
}

.lan-inline-row {
  display: flex;
  gap: 10px;
}

.lan-note,
.lan-security {
  margin-top: 12px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.7;
}

.lan-submit {
  width: 100%;
  margin-top: 18px;
}

.spectate-toggle {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 10px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.spectate-toggle input {
  width: 15px;
  height: 15px;
  accent-color: var(--gold);
}

.recent-rooms {
  margin-top: 14px;
  padding: 9px 10px;
  border: 1px solid rgba(var(--gold-rgb), 0.14);
  border-radius: 8px;
  background: rgba(var(--gold-rgb), 0.035);
}

.lan-discovery {
  margin-bottom: 12px;
  padding: 9px 10px;
  border: 1px solid rgba(var(--jade-rgb, 127, 214, 173), 0.16);
  border-radius: 8px;
  background: rgba(127, 214, 173, 0.04);
}

.lan-discovery-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--text-soft);
  font-size: calc((9px) * var(--text-scale, 1));
}

.lan-discovery-head .mini-action {
  height: 25px;
}

.lan-discovery-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: 7px;
}

.lan-discovery-room {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 7px 8px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: transparent;
  color: var(--text-soft);
  text-align: left;
  cursor: pointer;
}

.lan-discovery-room:hover {
  border-color: rgba(var(--gold-rgb), 0.3);
}

.lan-discovery-room span {
  font-size: calc((10px) * var(--text-scale, 1));
}

.lan-discovery-room em {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
}

.lan-discovery-empty {
  margin-top: 6px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  line-height: 1.6;
}

.recent-rooms-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.recent-rooms-head strong {
  color: var(--text-soft);
  font-weight: 500;
}

.recent-rooms-head span {
  font-size: calc((8px) * var(--text-scale, 1));
}

.recent-room {
  display: flex;
  align-items: stretch;
  gap: 6px;
  margin-top: 6px;
}

.recent-room-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: var(--text-soft);
  text-align: left;
  cursor: pointer;
}

.recent-room-main:hover {
  border-color: rgba(var(--gold-rgb), 0.3);
}

.recent-room-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: calc((10px) * var(--text-scale, 1));
}

.recent-room-desc {
  flex: 0 0 auto;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.recent-room-remove {
  flex: 0 0 26px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: var(--faint);
  cursor: pointer;
}

.p2p-choice {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.p2p-choice-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  min-height: 108px;
  padding: 14px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.018);
  color: var(--text);
  text-align: left;
  cursor: pointer;
  transition: 0.2s;
}

.p2p-choice-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.05);
}

.p2p-choice-icon {
  color: var(--jade);
  font-size: calc((20px) * var(--text-scale, 1));
  line-height: 1;
}

.p2p-choice-btn strong {
  font-size: calc((12px) * var(--text-scale, 1));
  font-weight: 500;
}

.p2p-choice-btn em {
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  font-style: normal;
}

.p2p-code {
  width: 100%;
  min-height: 88px;
  padding: 9px 10px;
  border: 1px solid var(--line-strong);
  border-radius: 7px;
  outline: none;
  background: var(--field-bg);
  color: var(--text-soft);
  font-family: var(--font-mono);
  font-size: calc((10px) * var(--text-scale, 1));
  line-height: 1.55;
  resize: vertical;
}

.p2p-code:focus {
  border-color: rgba(var(--accent-rgb), 0.48);
  background: var(--field-bg-focus);
}

.p2p-code::placeholder {
  color: var(--faint);
  font-family: var(--font-sans);
}

.p2p-copy {
  width: 100%;
  margin-top: 7px;
}

.p2p-answer-label {
  margin-top: 15px;
}

.lan-room-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 14px;
  border-bottom: 1px dashed rgba(var(--line-rgb), 0.08);
}

.lan-room-head > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
}

.lan-room-head strong {
  color: var(--text);
  font-size: calc((13px) * var(--text-scale, 1));
  font-weight: 500;
}

.lan-room-head span:not(.status-dot) {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.06em;
}

.lan-roster {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 0;
  border-bottom: 1px dashed rgba(var(--line-rgb), 0.08);
}

.lan-roster-player {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
}

.lan-roster-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--text-soft);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lan-roster-player em {
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
}

.lan-roster-player em.fast { color: var(--jade, #7fd6ad); }
.lan-roster-player em.mid { color: var(--gold); }
.lan-roster-player em.slow { color: #d98b72; }

.lan-seats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(142px, 1fr));
  gap: 7px;
  padding: 10px 0 12px;
  border-bottom: 1px dashed rgba(var(--line-rgb), 0.08);
}

.lan-seat {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: 9px;
  background: rgba(var(--accent-rgb), 0.045);
}

.lan-seat.empty {
  border-style: dashed;
  border-color: rgba(var(--line-rgb), 0.16);
  background: transparent;
}

.lan-seat.self {
  border-color: rgba(var(--gold-rgb), 0.28);
  background: rgba(var(--gold-rgb), 0.04);
}

.lan-seat-avatar {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 27px;
  height: 27px;
  border-radius: 50%;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--jade, #7fd6ad);
  font-family: var(--font-display);
  font-size: calc((13px) * var(--text-scale, 1));
}

.lan-seat.empty .lan-seat-avatar {
  background: transparent;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((15px) * var(--text-scale, 1));
}

.lan-seat.self .lan-seat-avatar {
  background: rgba(var(--gold-rgb), 0.1);
  color: var(--gold);
}

.lan-seat-info {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.lan-seat-info strong {
  overflow: hidden;
  color: var(--text-soft);
  font-size: calc((10px) * var(--text-scale, 1));
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lan-seat.empty .lan-seat-info strong {
  color: var(--faint);
  font-weight: 400;
}

.lan-seat-info small {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
  letter-spacing: 0.04em;
}

.lan-seat em {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
  font-style: normal;
}

.lan-seat em.fast { color: var(--jade, #7fd6ad); }
.lan-seat em.mid { color: var(--gold); }
.lan-seat em.slow { color: #d98b72; }

.lan-invite-actions {
  display: flex;
  gap: 7px;
}

.lan-invite-actions .p2p-copy {
  flex: 1;
  width: auto;
  margin-top: 0;
}

.lan-addresses {
  margin-top: 16px;
}

.lan-section-label {
  display: block;
  margin-bottom: 7px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.lan-address {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  margin-bottom: 5px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.018);
  color: var(--text);
  text-align: left;
  cursor: pointer;
  transition: 0.2s;
}

.lan-address:hover {
  border-color: rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.05);
}

.lan-address-icon {
  color: var(--jade);
  font-size: calc((14px) * var(--text-scale, 1));
}

.lan-address-main {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 1px;
}

.lan-address-main strong {
  font-family: var(--font-mono);
  font-size: calc((11px) * var(--text-scale, 1));
  font-weight: 400;
}

.lan-address-main em {
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
}

.lan-copy {
  color: var(--jade);
  font-size: calc((9px) * var(--text-scale, 1));
}

.lan-credential {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 14px;
  padding: 10px 11px;
  border: 1px solid rgba(var(--gold-rgb), 0.14);
  border-radius: 7px;
  background: rgba(var(--gold-rgb), 0.035);
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.lan-credential strong {
  margin-left: 4px;
  color: var(--gold);
  font-family: var(--font-mono);
  font-weight: 400;
}

.lan-mobile-hint {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-top: 8px;
  padding: 7px 9px;
  border-radius: 6px;
  background: rgba(var(--accent-rgb), 0.04);
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
}

.lan-mobile-hint strong {
  color: var(--jade);
  font-family: var(--font-mono);
  font-weight: 400;
}

.lan-mobile-only {
  margin: 0 0 12px;
  padding: 8px 10px;
  border-radius: 6px;
  background: rgba(var(--accent-rgb), 0.05);
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.6;
}

.lan-waiting {
  margin-top: 14px;
}

.waiting-line {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
}

.waiting-line.ready {
  color: var(--jade);
}

.lan-waiting.guest {
  min-height: 98px;
  padding: 18px 0;
}

.lan-waiting.guest p {
  margin-top: 7px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.lan-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}

.lan-actions .btn {
  min-width: 92px;
}

.lan-error {
  margin-top: 12px;
  padding: 8px 10px;
  border: 1px solid rgba(211, 92, 78, 0.28);
  border-radius: 6px;
  background: rgba(211, 92, 78, 0.07);
  color: #e29b90;
  font-size: calc((10px) * var(--text-scale, 1));
  line-height: 1.6;
}

.lan-unavailable {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px 0 2px;
  text-align: center;
}

.lan-unavailable-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-bottom: 12px;
  border: 1px solid rgba(var(--gold-rgb), 0.22);
  border-radius: 50%;
  color: var(--gold);
  font-size: calc((20px) * var(--text-scale, 1));
}

.lan-unavailable h4 {
  color: var(--text);
  font-size: calc((18px) * var(--text-scale, 1));
  font-weight: 500;
}

.lan-unavailable p {
  margin: 6px 0 16px;
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
  line-height: 1.8;
}

.lan-unavailable code {
  color: var(--jade);
  font-family: var(--font-mono);
  font-size: calc((10px) * var(--text-scale, 1));
}

@media (max-width: 520px) {
  .lan-inline-row,
  .lan-actions,
  .p2p-choice {
    flex-direction: column;
  }
  .lan-actions .btn,
  .lan-submit {
    width: 100%;
  }

  .lan-credential {
    flex-wrap: wrap;
  }

  .p2p-choice {
    display: flex;
    flex-direction: column;
  }

  .p2p-choice-btn {
    min-height: 82px;
  }

  .p2p-code {
    font-size: calc((16px) * var(--text-scale, 1));
  }
}
.online-config {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px 10px;
  margin-bottom: 12px;
  padding: 9px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgba(var(--accent-rgb), 0.025);
}

.online-config-title {
  width: 100%;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.online-config label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
}

.online-config select {
  height: 27px;
  padding: 0 5px;
  border: 1px solid var(--line-strong);
  border-radius: 4px;
  outline: none;
  background: var(--field-bg);
  color: var(--text);
  font-size: calc((9px) * var(--text-scale, 1));
}

.online-config-check {
  width: 100%;
}

.online-config-wide {
  width: 100%;
}

.online-config-wide select {
  flex: 1;
  min-width: 0;
}

.online-config-check input {
  accent-color: var(--jade);
}

.lan-nickname {
  margin-bottom: 13px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgba(var(--accent-rgb), 0.025);
}

.lan-nickname label {
  display: flex;
  align-items: center;
  gap: 10px;
}

.lan-nickname label > span {
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
  white-space: nowrap;
}

.lan-nickname input {
  flex: 1;
  min-width: 0;
  height: 30px;
  padding: 0 9px;
  border: 1px solid var(--line-strong);
  border-radius: 5px;
  outline: none;
  background: var(--field-bg);
  color: var(--text);
  font-size: calc((11px) * var(--text-scale, 1));
}

.lan-nickname input:focus {
  border-color: rgba(var(--accent-rgb), 0.5);
}

.lan-nickname-hint {
  display: block;
  margin-top: 5px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
}

.peer-code-input {
  width: 100%;
  height: 54px;
  margin-bottom: 10px;
  padding: 0 12px;
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: 8px;
  outline: none;
  background: var(--field-bg);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((24px) * var(--text-scale, 1));
  font-weight: 600;
  letter-spacing: 0.24em;
  text-align: center;
  text-transform: uppercase;
}

.peer-code-input:focus {
  border-color: var(--jade);
  box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.1);
}

.peer-code-input::placeholder {
  color: var(--faint);
  font-size: calc((13px) * var(--text-scale, 1));
  font-weight: 400;
  letter-spacing: 0.08em;
}

.peer-code-display {
  margin: 4px 0 9px;
  padding: 14px 10px;
  border: 1px solid rgba(var(--accent-rgb), 0.28);
  border-radius: 9px;
  background: var(--field-bg);
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: calc((clamp(27px, 8vw, 38px)) * var(--text-scale, 1));
  font-weight: 600;
  letter-spacing: 0.22em;
  text-align: center;
}

@media (orientation: landscape) and (max-height: 500px) {
  .lan-tabs {
    margin-bottom: 8px;
  }

  .lan-desc {
    margin-bottom: 8px;
    font-size: calc((10px) * var(--text-scale, 1));
    line-height: 1.55;
  }

  .lan-nickname-hint,
  .lan-mobile-only,
  .lan-security {
    display: none;
  }

  .p2p-choice-btn {
    min-height: 76px;
    padding: 9px 10px;
  }

  .p2p-choice-icon {
    font-size: calc((15px) * var(--text-scale, 1));
  }

  .lan-submit {
    margin-top: 8px;
  }

  .lan-room-desc {
    display: none;
  }

  .modal-card .lan-seats {
    grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
    gap: 4px;
    padding: 5px 0 6px;
  }

  .modal-card .lan-seat {
    gap: 5px;
    min-width: 0;
    padding: 5px 7px;
  }

  .modal-card .lan-seat-avatar {
    width: 21px;
    height: 21px;
    font-size: calc((10px) * var(--text-scale, 1));
  }

  .modal-card .lan-seat-info strong {
    font-size: calc((9px) * var(--text-scale, 1));
  }

  .modal-card .lan-seat-info small,
  .modal-card .lan-seat em {
    font-size: calc((6px) * var(--text-scale, 1));
  }

  .modal-card .online-config {
    margin-bottom: 4px;
    padding: 4px 8px;
  }

  .modal-card .online-config-title {
    display: none;
  }

  .modal-card .online-config label {
    font-size: calc((9px) * var(--text-scale, 1));
  }

  .modal-card .online-config select {
    height: 26px;
  }

  .modal-card .lan-room-head {
    padding-bottom: 6px;
  }

  .modal-card .lan-room-head strong {
    font-size: calc((11px) * var(--text-scale, 1));
  }

  .modal-card .lan-room-head span:not(.status-dot) {
    font-size: calc((7px) * var(--text-scale, 1));
  }

  .modal-card .peer-code-display {
    margin: 3px 0 6px;
    padding: 6px 8px;
    font-size: calc((24px) * var(--text-scale, 1));
  }

  .modal-card .lan-waiting {
    margin-top: 4px;
  }

  .modal-card .lan-actions {
    margin-top: 5px;
  }

  .modal-card .lan-actions .btn {
    height: 32px;
    min-height: 32px;
  }
}
</style>
