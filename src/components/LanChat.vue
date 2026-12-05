<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { lanState, useLan } from '../lib/lan'

const lan = useLan()
const open = ref(false)
const draft = ref('')
const messages = ref([])
const listRef = ref(null)
const connected = ref(true)
const unread = ref(0)
const seen = new Set()
let offMessage = null
let offClosed = null
let offPeer = null
let lastSent = 0

const visible = computed(() => Boolean(lanState.mode))
const canSend = computed(() => connected.value && draft.value.trim().length > 0 && draft.value.trim().length <= 60)
const sessionText = computed(() => {
  if (!connected.value) return '连接已断开'
  const role = lanState.mode === 'host' ? '房主' : lanState.spectator ? '观战' : '玩家'
  const players = lanState.mode === 'guest' && lanState.spectator ? lanState.peers.length : lanState.peers.length + 1
  let latency = ''
  if (lanState.mode === 'guest') {
    latency = ` · ${lanState.latency ? `${lanState.latency}ms` : '延迟 --'}`
  } else if (lanState.mode === 'host') {
    const values = Object.values(lanState.latencies ?? {})
    if (values.length) {
      const avg = Math.round(values.reduce((total, value) => total + value, 0) / values.length)
      latency = ` · 延迟 ${avg}ms`
    }
  }
  return `${role} · ${players} 人 · 房间 ${lanState.roomId || '----'}${latency}`
})
const quick = ['好棋', '漂亮', '快点', '再来一局', 'GG', '👍']

function messageId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function scrollToEnd() {
  nextTick(() => {
    if (listRef.value) listRef.value.scrollTop = listRef.value.scrollHeight
  })
}

function pushMessage(payload) {
  const text = String(payload?.text ?? '').trim().slice(0, 60)
  const id = String(payload?.id ?? '')
  if (!text || !id || seen.has(id)) return
  seen.add(id)
  if (seen.size > 100) seen.delete(seen.values().next().value)
  const mine = payload?.name === lanState.selfName
  messages.value.push({
    id,
    text,
    name: String(payload?.name ?? '玩家').slice(0, 16),
    mine,
  })
  if (messages.value.length > 8) messages.value.shift()
  if (!open.value && !mine) unread.value += 1
  scrollToEnd()
}

async function send(text) {
  if (!connected.value) return
  const body = String(text ?? '').trim().slice(0, 60)
  if (!body) return
  const now = Date.now()
  if (now - lastSent < 700) return
  lastSent = now
  const payload = {
    id: messageId(),
    text: body,
    name: lanState.selfName || (lanState.mode === 'host' ? '房主' : '玩家'),
  }
  pushMessage(payload)
  draft.value = ''
  await lan.send('chat', payload)
}

function onKey(event) {
  if (event.key === 'Enter') {
    event.preventDefault()
    send(draft.value)
  }
}

function handleMessage(payload) {
  if (payload?.event !== 'chat') return
  pushMessage(payload.payload)
  if (lanState.mode === 'host') lan.send('chat', payload.payload)
}

function toggleChat() {
  open.value = !open.value
  if (open.value) unread.value = 0
}

function pushSystem(text) {
  messages.value.push({
    id: `system-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    name: '系统',
    mine: false,
    system: true,
  })
  if (messages.value.length > 8) messages.value.shift()
  if (!open.value) unread.value += 1
  scrollToEnd()
}

function handlePeerEvent(payload) {
  if (!payload) return
  if (payload.type === 'joined' && lanState.mode === 'host') {
    pushSystem(`${payload.name || '玩家'} 加入房间`)
  } else if (payload.type === 'left') {
    pushSystem(`${payload.name || '玩家'} 离开房间`)
  } else if (payload.type === 'spectator-joined') {
    pushSystem('一名观众加入')
  } else if (payload.type === 'spectator-left') {
    pushSystem('一名观众离开')
  }
}

function handleClosed() {
  if (!connected.value) return
  connected.value = false
  pushSystem('与房主的连接已断开')
}

onMounted(() => {
  offMessage = lan.onMessage(handleMessage)
  offClosed = lan.onClosed(handleClosed)
  offPeer = lan.onPeer(handlePeerEvent)
})

onBeforeUnmount(() => {
  offMessage?.()
  offClosed?.()
  offPeer?.()
})
</script>

<template>
  <Teleport to="#app">
    <div v-if="visible" class="lan-chat">
      <button class="lan-chat-toggle" type="button" :aria-label="open ? '收起聊天' : '联机聊天'" @click="toggleChat">
        {{ open ? '×' : '💬' }}
        <i v-if="unread && !open" class="lan-chat-dot">{{ unread > 9 ? '9+' : unread }}</i>
      </button>

      <div v-if="open" class="lan-chat-panel">
        <div class="lan-chat-head">
          <span>联机聊天</span>
          <span>{{ sessionText }}</span>
        </div>
        <div ref="listRef" class="lan-chat-list">
          <p v-if="!messages.length" class="lan-chat-empty">发个快捷消息，或在下面输入。</p>
          <div v-for="message in messages" :key="message.id" class="lan-chat-message" :class="{ mine: message.mine, system: message.system }">
            <span class="lan-chat-name">{{ message.mine ? '你' : message.name }}</span>
            <span class="lan-chat-text">{{ message.text }}</span>
          </div>
        </div>
        <div class="lan-chat-quick">
          <button v-for="text in quick" :key="text" type="button" :disabled="!connected" @click="send(text)">{{ text }}</button>
        </div>
        <div class="lan-chat-input">
          <input
            v-model="draft"
            maxlength="60"
            type="text"
            :disabled="!connected"
            :placeholder="connected ? '输入消息…' : '连接已断开'"
            @keydown="onKey"
          />
          <button type="button" :disabled="!canSend" @click="send(draft)">发送</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.lan-chat {
  position: fixed;
  right: 12px;
  top: 50%;
  z-index: 130;
  transform: translateY(-50%);
  font-size: calc((11px) * var(--text-scale, 1));
}

.lan-chat-toggle {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 1px solid rgba(var(--line-rgb), 0.24);
  border-radius: 50%;
  background: rgba(10, 24, 16, 0.86);
  color: var(--text-soft);
  font-size: 17px;
  cursor: pointer;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(10px);
}

.lan-chat-dot {
  position: absolute;
  top: -3px;
  right: -3px;
  display: grid;
  place-items: center;
  min-width: 15px;
  height: 15px;
  padding: 0 3px;
  border-radius: 8px;
  background: var(--gold);
  color: #102016;
  font-family: var(--font-mono);
  font-size: 8px;
  font-style: normal;
  font-weight: 700;
  line-height: 1;
}

.lan-chat-panel {
  position: absolute;
  right: 48px;
  top: 50%;
  display: flex;
  flex-direction: column;
  width: min(300px, calc(100vw - 76px));
  max-height: min(390px, calc(100dvh - 70px));
  overflow: hidden;
  border: 1px solid rgba(var(--line-rgb), 0.22);
  border-radius: 12px;
  background: rgba(8, 20, 14, 0.94);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.42);
  transform: translateY(-50%);
  backdrop-filter: blur(14px);
}

.lan-chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-bottom: 1px solid rgba(var(--line-rgb), 0.12);
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.12em;
}

.lan-chat-head span:last-child {
  max-width: 72%;
  overflow: hidden;
  color: var(--muted);
  font-family: var(--font-body, inherit);
  letter-spacing: 0;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lan-chat-list {
  flex: 1;
  min-height: 88px;
  max-height: 210px;
  overflow-y: auto;
  padding: 8px 10px;
}

.lan-chat-empty {
  margin: 0;
  padding: 18px 4px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  text-align: center;
}

.lan-chat-message {
  display: flex;
  gap: 6px;
  padding: 3px 0;
  color: var(--text-soft);
  line-height: 1.5;
}

.lan-chat-message.mine { color: var(--gold); }
.lan-chat-message.system { color: var(--faint); font-size: calc((9px) * var(--text-scale, 1)); }
.lan-chat-name { flex: 0 0 auto; color: var(--faint); }
.lan-chat-message.mine .lan-chat-name { color: var(--gold); opacity: 0.75; }
.lan-chat-message.system .lan-chat-name { color: #d98b72; }
.lan-chat-text { word-break: break-word; }

.lan-chat-quick {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 6px 9px;
  border-top: 1px solid rgba(var(--line-rgb), 0.1);
}

.lan-chat-quick button {
  border: 1px solid rgba(var(--line-rgb), 0.18);
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  padding: 2px 7px;
  font-size: calc((8px) * var(--text-scale, 1));
  cursor: pointer;
}

.lan-chat-quick button:hover { color: var(--gold); border-color: rgba(var(--gold-rgb), 0.3); }
.lan-chat-quick button:disabled { opacity: 0.35; cursor: default; }

.lan-chat-input {
  display: flex;
  gap: 5px;
  padding: 7px 9px 9px;
}

.lan-chat-input input {
  flex: 1;
  min-width: 0;
  height: 28px;
  border: 1px solid rgba(var(--line-rgb), 0.18);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.035);
  color: var(--text);
  padding: 0 8px;
  font-size: calc((10px) * var(--text-scale, 1));
  outline: none;
}

.lan-chat-input input:focus { border-color: rgba(var(--gold-rgb), 0.35); }
.lan-chat-input input:disabled { opacity: 0.55; }

.lan-chat-input button {
  height: 28px;
  border: 1px solid rgba(var(--gold-rgb), 0.3);
  border-radius: 6px;
  background: rgba(var(--gold-rgb), 0.08);
  color: var(--gold);
  padding: 0 9px;
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.lan-chat-input button:disabled { opacity: 0.4; cursor: default; }

@media (max-width: 700px) {
  .lan-chat { right: 8px; }
  .lan-chat-panel { right: 44px; }
}
</style>
