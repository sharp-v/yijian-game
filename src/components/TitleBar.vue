<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { audio, toggleAudio } from '../lib/audio'
import { t, localeState } from '../lib/i18n'
import { openThemePicker } from '../lib/theme'
import SettingsPanel from './SettingsPanel.vue'
import ThemeSwitcher from './ThemeSwitcher.vue'

defineProps({
  game: { type: Object, default: null },
})

const emit = defineEmits(['home'])
const desktop = typeof window !== 'undefined' && Boolean(window.yijian)
const maximized = ref(false)
const settingsRef = ref(null)
let dispose = null

onMounted(async () => {
  if (!desktop) return
  maximized.value = await window.yijian.isMaximized()
  dispose = window.yijian.onMaximized((value) => {
    maximized.value = value
  })
})

onBeforeUnmount(() => dispose?.())

function minimize() {
  window.yijian?.minimize()
}

async function toggleMaximize() {
  if (!desktop) return
  maximized.value = await window.yijian.toggleMaximize()
}

function closeWindow() {
  window.yijian?.close()
}

function onDoubleClick(event) {
  if (!desktop) return
  if (event.target.closest('button')) return
  toggleMaximize()
}
</script>

<template>
  <header class="titlebar" :class="{ 'is-desktop': desktop, 'is-game': Boolean(game) }" @dblclick="onDoubleClick">
    <div class="titlebar-left">
      <button class="seal" type="button" :title="t('nav.backHall')" @click="emit('home')">弈</button>
      <div class="wordmark">
        <span class="wordmark-cn">{{ localeState.locale === 'en' ? 'Yijian' : '弈间' }}</span>
        <span class="wordmark-en">YIJIAN&nbsp;GAME&nbsp;HALL</span>
      </div>
      <nav class="crumb" aria-label="位置">
        <span class="crumb-sep">/</span>
        <span>{{ game ? game.name : t('nav.hall') }}</span>
      </nav>
    </div>

    <div class="titlebar-right">
      <span class="offline-pill"><i></i>{{ t('nav.local') }}</span>
      <button
        class="tb-button settings-button"
        type="button"
        :title="t('nav.settings')"
        :aria-label="t('nav.settings')"
        @click="settingsRef?.show()"
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="3.1" stroke="currentColor" stroke-width="1.35" />
          <path d="M19.3 13.3a7.7 7.7 0 0 0 0-2.6l1.7-1.3-1.9-3.3-2 .8a7.5 7.5 0 0 0-2.2-1.3l-.3-2.1h-3.8l-.3 2.1a7.5 7.5 0 0 0-2.2 1.3l-2-.8-1.9 3.3 1.7 1.3a7.7 7.7 0 0 0 0 2.6l-1.7 1.3 1.9 3.3 2-.8a7.5 7.5 0 0 0 2.2 1.3l.3 2.1h3.8l.3-2.1a7.5 7.5 0 0 0 2.2-1.3l2 .8 1.9-3.3-1.7-1.3Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" />
        </svg>
      </button>
      <button
        class="tb-button theme-button"
        type="button"
        :title="t('nav.theme')"
        :aria-label="t('nav.theme')"
        @click="openThemePicker"
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3.2a8.8 8.8 0 1 0 0 17.6h1.2a1.9 1.9 0 0 0 1.2-3.4 1.9 1.9 0 0 1 1.2-3.4h1.9A3.3 3.3 0 0 0 20.8 11 8.2 8.2 0 0 0 12 3.2Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round" />
          <circle cx="7.7" cy="11.2" r="1.05" fill="currentColor" />
          <circle cx="9.8" cy="7.7" r="1.05" fill="currentColor" />
          <circle cx="14" cy="7.2" r="1.05" fill="currentColor" />
          <circle cx="17" cy="10.2" r="1.05" fill="currentColor" />
        </svg>
      </button>
      <button
        class="tb-button sound-button"
        type="button"
        :title="audio.enabled ? t('nav.soundOn') : t('nav.soundOff')"
        :aria-label="audio.enabled ? t('nav.soundOn') : t('nav.soundOff')"
        @click="toggleAudio"
      >
        <svg v-if="audio.enabled" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 9.5v5h3.2l4.3 3.5V6L7.2 9.5H4Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M15 9a4 4 0 0 1 0 6M17.6 6.8a7.2 7.2 0 0 1 0 10.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 9.5v5h3.2l4.3 3.5V6L7.2 9.5H4Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
          <path d="m15.5 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>

      <template v-if="desktop">
        <div class="window-controls">
          <button class="win-btn" type="button" aria-label="最小化" title="最小化" @click="minimize">
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6h7" stroke="currentColor" stroke-width="1.2" /></svg>
          </button>
          <button class="win-btn" type="button" :aria-label="maximized ? '还原' : '最大化'" :title="maximized ? '还原' : '最大化'" @click="toggleMaximize">
            <svg v-if="!maximized" viewBox="0 0 12 12" aria-hidden="true">
              <rect x="2.6" y="2.6" width="6.8" height="6.8" rx="0.6" stroke="currentColor" stroke-width="1.1" fill="none" />
            </svg>
            <svg v-else viewBox="0 0 12 12" aria-hidden="true">
              <rect x="2.2" y="3.6" width="6.2" height="6.2" rx="0.6" stroke="currentColor" stroke-width="1.1" fill="none" />
              <path d="M4.2 3.5V2.4h5.4v5.3H8.4" stroke="currentColor" stroke-width="1.1" fill="none" />
            </svg>
          </button>
          <button class="win-btn close-btn" type="button" aria-label="关闭" title="关闭" @click="closeWindow">
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.7 2.7 6.6 6.6m0-6.6L2.7 9.3" stroke="currentColor" stroke-width="1.2" /></svg>
          </button>
        </div>
      </template>
      <span v-else class="preview-pill">WEB PREVIEW</span>
    </div>
  </header>
  <SettingsPanel ref="settingsRef" />
  <ThemeSwitcher />
</template>

<style scoped>
.titlebar {
  position: sticky;
  top: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 46px;
  padding: 0 10px 0 18px;
  background: var(--titlebar-bg);
  border-bottom: 1px solid rgba(var(--line-rgb), 0.1);
  backdrop-filter: blur(18px);
  user-select: none;
}

.is-desktop {
  -webkit-app-region: drag;
}

.titlebar-left,
.titlebar-right {
  display: flex;
  align-items: center;
  min-width: 0;
}

.titlebar-left {
  gap: 11px;
}

.titlebar-right {
  gap: 10px;
}

button {
  -webkit-app-region: no-drag;
}

.seal {
  display: grid;
  place-items: center;
  width: 25px;
  height: 25px;
  padding: 0;
  border: 1px solid rgba(var(--accent-rgb), 0.45);
  border-radius: 7px;
  background: linear-gradient(145deg, rgba(var(--accent-rgb), 0.18), rgba(var(--accent-rgb), 0.03));
  color: var(--jade-bright);
  font-family: var(--font-display);
  font-size: calc((15px) * var(--text-scale, 1));
  line-height: 1;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}

.seal:hover {
  border-color: rgba(var(--accent-rgb), 0.8);
  background: rgba(var(--accent-rgb), 0.15);
}

.wordmark {
  display: flex;
  align-items: baseline;
  gap: 8px;
  white-space: nowrap;
}

.wordmark-cn {
  font-family: var(--font-display);
  font-size: calc((14px) * var(--text-scale, 1));
  letter-spacing: 0.18em;
  color: var(--text);
}

.wordmark-en {
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.16em;
  color: var(--faint);
}

.crumb {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.crumb-sep {
  color: var(--faint);
}

.offline-pill,
.preview-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.14em;
  color: var(--faint);
}

.offline-pill i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #6bc79a;
  box-shadow: 0 0 7px rgba(107, 199, 154, 0.8);
}

.preview-pill {
  padding: 3px 7px;
  border: 1px solid rgba(var(--line-rgb), 0.08);
  border-radius: 4px;
  font-size: calc((8px) * var(--text-scale, 1));
}

.tb-button {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
}

.tb-button:hover {
  background: rgba(var(--line-rgb), 0.06);
  color: var(--text);
}

.tb-button svg {
  width: 17px;
  height: 17px;
}

.window-controls {
  display: flex;
  align-self: stretch;
  margin: 0 -10px 0 2px;
}

.win-btn {
  display: grid;
  place-items: center;
  width: 44px;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.win-btn svg {
  width: 12px;
  height: 12px;
}

.win-btn:hover {
  background: rgba(255, 255, 255, 0.07);
  color: var(--text);
}

.close-btn:hover {
  background: #b8443c;
  color: #fff;
}

@media (max-width: 640px) {
  .wordmark-en,
  .crumb,
  .offline-pill,  .preview-pill {
    display: none;
  }

  .titlebar {
    height: calc(46px + env(safe-area-inset-top));
    padding-top: env(safe-area-inset-top);
    padding-left: 12px;
  }

  .seal {
    width: 30px;
    height: 30px;
    font-size: calc((12px) * var(--text-scale, 1));
  }

  .wordmark-cn {
    font-size: calc((13px) * var(--text-scale, 1));
  }

  .titlebar-right {
    gap: 4px;
  }
}
</style>
