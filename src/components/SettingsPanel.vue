<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import BaseModal from './BaseModal.vue'
import { audio, setMusicVolume, setSfxVolume, toggleAudio, toggleMusic, sfx } from '../lib/audio'
import { displayState, resetDisplay, setAllowZoom, setAutoFullscreen, setGamepad, setTextScale, setUiScale, TEXT_SCALES, UI_SCALES } from '../lib/display'
import { localeState, setLocale, t } from '../lib/i18n'
import { loadNickname, saveNickname } from '../lib/nickname'
import { APP_VERSION, currentAppVersion, checkAppUpdate, downloadAppUpdate, installAppUpdate, selectChecksumAsset, selectWindowsUpdateAsset } from '../lib/app-update'

const open = ref(false)
const nicknameDraft = ref(loadNickname())
const version = ref(APP_VERSION)
const checkingUpdate = ref(false)
const updateState = ref({ kind: 'idle', message: '', url: '', asset: null })
const downloading = ref(false)
const updatePath = ref('')
const updatePercent = ref(0)
let stopUpdateProgress = null

onMounted(async () => {
  version.value = await currentAppVersion()
  if (typeof window !== 'undefined' && typeof window.yijian?.onUpdateProgress === 'function') {
    stopUpdateProgress = window.yijian.onUpdateProgress(({ received, total }) => {
      updatePercent.value = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0
    })
  }
})

onBeforeUnmount(() => {
  stopUpdateProgress?.()
})

async function checkUpdate() {
  if (checkingUpdate.value) return
  checkingUpdate.value = true
  updateState.value = { kind: 'checking', message: t('settings.checking'), url: '' }
  const result = await checkAppUpdate({ current: version.value })
  checkingUpdate.value = false
  if (!result.ok) {
    updateState.value = { kind: 'error', message: result.error, url: '' }
    return
  }
  if (result.hasUpdate) {
    const asset = selectWindowsUpdateAsset(result.release.assets)
    const checksum = selectChecksumAsset(result.release.assets)
    updateState.value = {
      kind: 'update',
      message: `${t('settings.newVersion')} ${result.latest}`,
      url: result.url,
      asset,
      checksum,
    }
  } else {
    updateState.value = { kind: 'latest', message: t('settings.latest'), url: result.url, asset: null, checksum: null }
  }
}

async function downloadUpdate() {
  if (!updateState.value.asset || downloading.value) return
  const confirmed = window.confirm(t('settings.updateWarning'))
  if (!confirmed) return
  downloading.value = true
  updatePercent.value = 0
  updateState.value = { ...updateState.value, message: t('settings.downloading') }
  const result = await downloadAppUpdate(updateState.value.asset, updateState.value.checksum)
  downloading.value = false
  if (!result.ok) {
    updateState.value = { ...updateState.value, message: result.error }
    return
  }
  updatePath.value = result.path
  updatePercent.value = 100
  updateState.value = {
    ...updateState.value,
    message: result.verified ? t('settings.downloadedVerified') : t('settings.downloaded'),
  }
}

async function installUpdate() {
  if (!updatePath.value) return
  const confirmed = window.confirm(t('settings.installHint'))
  if (!confirmed) return
  const result = await installAppUpdate(updatePath.value)
  if (!result.ok) updateState.value = { ...updateState.value, message: result.error }
}

function persistNickname() {
  const saved = saveNickname(nicknameDraft.value)
  if (saved) nicknameDraft.value = saved
}

function show() {
  nicknameDraft.value = loadNickname()
  open.value = true
}

function close() {
  open.value = false
}

function chooseLocale(locale) {
  setLocale(locale)
  sfx('click')
}

function chooseUiScale(value) {
  setUiScale(value)
  sfx('tick')
}

function chooseTextScale(value) {
  setTextScale(value)
  sfx('tick')
}

function restoreDisplay() {
  resetDisplay()
  sfx('click')
}

function enableElderMode() {
  setUiScale(125)
  setTextScale(130)
  sfx('tick')
}

defineExpose({ show })
</script>

<template>
  <BaseModal v-if="open" :title="t('settings.title')" eyebrow="SETTINGS" compact wide @close="close">
    <p class="settings-intro">{{ t('settings.intro') }}</p>

    <div class="settings-body">
    <section class="settings-section">
      <div class="settings-label">{{ t('settings.language') }}</div>
      <div class="lang-switch">
        <button type="button" :class="{ active: localeState.locale === 'zh' }" @click="chooseLocale('zh')">
          {{ t('settings.chinese') }}
        </button>
        <button type="button" :class="{ active: localeState.locale === 'en' }" @click="chooseLocale('en')">
          {{ t('settings.english') }}
        </button>
      </div>
    </section>

    <section class="settings-section">
      <div class="settings-label">{{ t('settings.nickname') }}</div>
      <div class="nickname-setting">
        <input
          v-model="nicknameDraft"
          type="text"
          maxlength="12"
          autocomplete="off"
          :placeholder="t('settings.nicknamePlaceholder')"
          :aria-label="t('settings.nickname')"
          @input="persistNickname"
          @change="persistNickname"
        />
        <span>{{ t('settings.nicknameSaved') }}</span>
      </div>
      <small class="nickname-hint">{{ t('settings.nicknameHint') }}</small>
    </section>

    <section class="settings-section">
      <div class="settings-label">{{ t('settings.display') }}</div>

      <div class="display-setting ui-scale-setting">
        <div class="display-heading">
          <span>{{ t('settings.uiScale') }}</span>
          <em>{{ displayState.uiScale }}%</em>
        </div>
        <div class="scale-options" role="group" :aria-label="t('settings.uiScale')">
          <button
            v-for="option in UI_SCALES"
            :key="option"
            type="button"
            :class="{ active: displayState.uiScale === option }"
            :aria-pressed="displayState.uiScale === option"
            @click="chooseUiScale(option)"
          >
            {{ option }}%
          </button>
        </div>
        <small>{{ t('settings.uiHint') }}</small>
      </div>

      <div class="display-setting">
        <div class="display-heading">
          <span>{{ t('settings.textScale') }}</span>
          <em>{{ displayState.textScale }}%</em>
        </div>
        <div class="scale-options" role="group" :aria-label="t('settings.textScale')">
          <button
            v-for="option in TEXT_SCALES"
            :key="option"
            type="button"
            :class="{ active: displayState.textScale === option }"
            :aria-pressed="displayState.textScale === option"
            @click="chooseTextScale(option)"
          >
            {{ option }}%
          </button>
        </div>
        <small>{{ t('settings.textHint') }}</small>
      </div>

      <div class="display-actions">
        <button class="display-elder" type="button" @click="enableElderMode">
          {{ t('settings.elderMode') }}
        </button>
        <button class="display-reset" type="button" @click="restoreDisplay">
          {{ t('settings.resetDisplay') }}
        </button>
      </div>

      <div class="mobile-display-toggles">
        <div class="mobile-toggle-row">
          <span>{{ t('settings.autoFullscreen') }}</span>
          <button
            class="sound-switch"
            type="button"
            :class="{ on: displayState.autoFullscreen }"
            :aria-pressed="displayState.autoFullscreen"
            :aria-label="t('settings.autoFullscreen')"
            @click="setAutoFullscreen(!displayState.autoFullscreen)"
          >
            <i></i>
          </button>
        </div>
        <div class="mobile-toggle-row">
          <span>{{ t('settings.allowZoom') }}</span>
          <button
            class="sound-switch"
            type="button"
            :class="{ on: displayState.allowZoom }"
            :aria-pressed="displayState.allowZoom"
            :aria-label="t('settings.allowZoom')"
            @click="setAllowZoom(!displayState.allowZoom)"
          >
            <i></i>
          </button>
        </div>
        <div class="mobile-toggle-row">
          <span>{{ t('settings.gamepad') }}</span>
          <button
            class="sound-switch"
            type="button"
            :class="{ on: displayState.gamepad }"
            :aria-pressed="displayState.gamepad"
            :aria-label="t('settings.gamepad')"
            @click="setGamepad(!displayState.gamepad)"
          >
            <i></i>
          </button>
        </div>
      </div>
    </section>

    <section class="settings-section">
      <div class="settings-label">{{ t('settings.sound') }}</div>
      <div class="sound-toggle-row">
        <span>{{ audio.enabled ? t('settings.soundOn') : t('settings.soundOff') }}</span>
        <button class="sound-switch" type="button" :class="{ on: audio.enabled }" :aria-pressed="audio.enabled" :aria-label="audio.enabled ? t('settings.soundOn') : t('settings.soundOff')" @click="toggleAudio">
          <i></i>
        </button>
      </div>

      <label class="volume-row">
        <span class="volume-label">
          <span>{{ t('settings.sfx') }}</span>
          <em>{{ Math.round(audio.sfxVolume * 100) }}%</em>
        </span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          :value="audio.sfxVolume"
          :aria-label="t('settings.sfx')"
          @input="setSfxVolume($event.target.value)"
        />
        <small>{{ t('settings.sfxHint') }}</small>
      </label>

      <div class="sound-toggle-row music-row">
        <span>{{ audio.musicEnabled ? t('settings.musicOn') : t('settings.musicOff') }}</span>
        <button class="sound-switch" type="button" :class="{ on: audio.musicEnabled }" :aria-pressed="audio.musicEnabled" :aria-label="audio.musicEnabled ? t('settings.musicOn') : t('settings.musicOff')" @click="toggleMusic">
          <i></i>
        </button>
      </div>

      <label class="volume-row">
        <span class="volume-label">
          <span>{{ t('settings.music') }}</span>
          <em>{{ Math.round(audio.musicVolume * 100) }}%</em>
        </span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          :value="audio.musicVolume"
          :aria-label="t('settings.music')"
          @input="setMusicVolume($event.target.value)"
        />
        <small>{{ t('settings.musicHint') }}</small>
      </label>
    </section>

    <section class="settings-section update-section">
      <div class="settings-label">{{ t('settings.about') }}</div>
      <div class="update-row">
        <span>{{ t('settings.currentVersion') }} <em>v{{ version }}</em></span>
        <button class="btn btn-sm" type="button" :disabled="checkingUpdate" @click="checkUpdate">
          {{ checkingUpdate ? t('settings.checking') : t('settings.checkUpdate') }}
        </button>
      </div>
      <p v-if="updateState.kind !== 'idle'" class="update-message" :class="updateState.kind">
        {{ updateState.message }}
      </p>
      <div v-if="downloading" class="update-progress">
        <div class="update-progress-track"><i :style="{ width: `${updatePercent}%` }"></i></div>
        <span>{{ updatePercent }}%</span>
      </div>
      <div v-if="updateState.kind === 'update'" class="update-actions">
        <button v-if="updateState.asset" class="btn btn-sm primary-soft" type="button" :disabled="downloading" @click="downloadUpdate">
          {{ downloading ? t('settings.downloading') : t('settings.downloadUpdate') }}
        </button>
        <button v-if="updatePath" class="btn btn-sm primary-soft" type="button" @click="installUpdate">
          {{ t('settings.installUpdate') }}
        </button>
        <a :href="updateState.url" target="_blank" rel="noreferrer">{{ t('settings.download') }}</a>
      </div>
      <p class="update-note">{{ t('settings.updateNote') }}</p>
    </section>

    <div class="settings-actions">
      <button class="btn" type="button" @click="close">{{ t('settings.done') }}</button>
    </div>
    </div>
  </BaseModal>
</template>

<style scoped>
.settings-intro {
  margin-bottom: 16px;
  color: var(--text-soft);
  font-size: calc((12px) * var(--text-scale, 1));
  line-height: 1.8;
}

.settings-section {
  margin-top: 15px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}

.settings-label {
  margin-bottom: 9px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.nickname-setting {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nickname-setting input {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 9px;
  border: 1px solid var(--line-strong);
  border-radius: 5px;
  outline: none;
  background: var(--field-bg);
  color: var(--text);
  font-size: calc((11px) * var(--text-scale, 1));
}

.nickname-setting input:focus {
  border-color: rgba(var(--accent-rgb), 0.5);
}

.nickname-setting > span {
  flex: 0 0 auto;
  color: var(--jade);
  font-size: calc((8px) * var(--text-scale, 1));
  white-space: nowrap;
}

.nickname-hint {
  display: block;
  margin-top: 5px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  line-height: 1.6;
}

.display-setting {
  margin-top: 11px;
}

@media (pointer: coarse) {
  .ui-scale-setting {
    display: none;
  }
}

.display-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
  color: var(--text-soft);
  font-size: calc((11px) * var(--text-scale, 1));
}

.display-heading em {
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
  font-style: normal;
}

.scale-options {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
}

.scale-options button {
  height: 32px;
  min-width: 0;
  padding: 0 2px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--button-bg);
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.18s;
}

.scale-options button:hover {
  border-color: var(--line-strong);
  color: var(--text-soft);
}

.scale-options button.active {
  border-color: rgba(var(--accent-rgb), 0.45);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--jade);
}

.display-setting small {
  display: block;
  margin-top: 5px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  line-height: 1.6;
}

.display-actions {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 6px;
  margin-top: 12px;
}

.display-elder,
.display-reset {
  width: 100%;
  min-height: 34px;
  padding: 4px 6px;
  border: 1px dashed var(--line-strong);
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.display-elder {
  border-style: solid;
  border-color: rgba(var(--gold-rgb), 0.35);
  color: var(--gold);
}

.display-elder:hover,
.display-reset:hover {
  color: var(--text-soft);
  border-color: var(--line-strong);
}

.mobile-display-toggles {
  margin-top: 9px;
  padding-top: 7px;
  border-top: 1px dashed var(--line);
}

.mobile-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 30px;
  color: var(--text-soft);
  font-size: calc((10px) * var(--text-scale, 1));
}

.lang-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.015);
}

.lang-switch button {
  height: 34px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.2s;
}

.lang-switch button.active {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--jade);
}

.sound-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--text-soft);
  font-size: calc((11px) * var(--text-scale, 1));
}

.music-row {
  margin-top: 16px;
  padding-top: 13px;
  border-top: 1px dashed var(--line);
}

.sound-switch {
  position: relative;
  width: 38px;
  height: 21px;
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.03);
  cursor: pointer;
  transition: 0.2s;
}

.sound-switch i {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: var(--faint);
  transition: 0.2s;
}

.sound-switch.on {
  border-color: rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.12);
}

.sound-switch.on i {
  left: 20px;
  background: var(--jade);
}

.volume-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 13px;
}

.volume-label {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  color: var(--text-soft);
  font-size: calc((11px) * var(--text-scale, 1));
}

.volume-label em {
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
  font-style: normal;
}

input[type='range'] {
  width: 100%;
  height: 16px;
  accent-color: var(--jade);
  cursor: pointer;
}

.volume-row small {
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.update-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: var(--text-soft);
  font-size: calc((10px) * var(--text-scale, 1));
}

.update-row em {
  color: var(--gold);
  font-family: var(--font-mono);
  font-style: normal;
}

.update-message {
  margin-top: 7px;
  color: var(--text-soft);
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.6;
}

.update-message a {
  margin-left: 5px;
  color: var(--gold);
  text-decoration: underline;
}

.update-message.error {
  color: #e29a8e;
}

.update-message.update {
  color: var(--gold);
}

.update-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

.update-actions a {
  color: var(--gold);
  font-size: calc((9px) * var(--text-scale, 1));
  text-decoration: underline;
}

.update-progress {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.update-progress-track {
  flex: 1;
  height: 5px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(var(--line-rgb), 0.18);
}

.update-progress-track i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--gold);
  transition: width 0.2s ease;
}

.update-note {
  margin-top: 5px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  line-height: 1.6;
}

.settings-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 18px;
}

@media (max-width: 600px), (pointer: coarse) {
  .settings-intro {
    display: none;
  }

  .settings-section {
    margin-top: 8px;
    padding-top: 8px;
  }

  .settings-label {
    margin-bottom: 6px;
  }

  .lang-switch button {
    height: 31px;
  }

  .nickname-setting input {
    height: 32px;
  }

  .nickname-hint,
  .display-setting small,
  .volume-row small {
    display: none;
  }

  .display-setting {
    margin-top: 7px;
  }

  .display-heading {
    margin-bottom: 4px;
  }

  .scale-options {
    gap: 3px;
  }

  .scale-options button {
    height: 28px;
  }

  .display-actions {
    gap: 4px;
    margin-top: 7px;
  }

  .display-elder,
  .display-reset {
    min-height: 30px;
    padding: 2px 4px;
  }

  .sound-toggle-row {
    font-size: calc((10px) * var(--text-scale, 1));
  }

  .music-row {
    margin-top: 8px;
    padding-top: 8px;
  }

  .volume-row {
    gap: 3px;
    margin-top: 7px;
  }

  .settings-actions {
    position: sticky;
    bottom: -14px;
    margin-top: 9px;
    padding: 7px 0 0;
    background: var(--modal-bg);
  }

  .settings-actions .btn {
    width: 100%;
    min-height: 38px;
  }
}

@media (orientation: landscape) and (max-height: 500px) {
  .settings-body {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: start;
    gap: 0 14px;
  }

  .settings-section {
    margin: 0;
    padding: 0;
    border-top: 0;
  }

  .settings-section:nth-child(3),
  .settings-section:nth-child(4) {
    margin-top: 7px;
    padding-top: 7px;
    border-top: 1px solid var(--line);
  }

  .settings-actions {
    position: static;
    grid-column: 1 / -1;
    margin-top: 5px;
    padding-top: 5px;
  }
}
</style>
