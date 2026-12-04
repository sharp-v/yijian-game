<script setup>
import { ref } from 'vue'
import BaseModal from './BaseModal.vue'
import { audio, setMusicVolume, setSfxVolume, toggleAudio, toggleMusic, sfx } from '../lib/audio'
import { localeState, setLocale, t } from '../lib/i18n'

const open = ref(false)

function show() {
  open.value = true
}

function close() {
  open.value = false
}

function chooseLocale(locale) {
  setLocale(locale)
  sfx('click')
}

defineExpose({ show })
</script>

<template>
  <BaseModal v-if="open" :title="t('settings.title')" eyebrow="SETTINGS" @close="close">
    <p class="settings-intro">{{ t('settings.intro') }}</p>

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

    <div class="settings-actions">
      <button class="btn" type="button" @click="close">{{ t('settings.done') }}</button>
    </div>
  </BaseModal>
</template>

<style scoped>
.settings-intro {
  margin-bottom: 16px;
  color: var(--text-soft);
  font-size: 12px;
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
  font-size: 8px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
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
  font-size: 11px;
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
  font-size: 11px;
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
  font-size: 11px;
}

.volume-label em {
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: 9px;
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
  font-size: 9px;
}

.settings-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 18px;
}

@media (max-width: 520px) {
  .settings-actions .btn {
    width: 100%;
  }
}
</style>
