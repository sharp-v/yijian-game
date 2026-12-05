import { reactive } from 'vue'

// Kept separate from lan.js so the app shell can observe LAN presence
// without pulling PeerJS/WebRTC into the initial bundle.
export const lanPresence = reactive({ online: false })

export function setLanPresence(online) {
  lanPresence.online = Boolean(online)
}
