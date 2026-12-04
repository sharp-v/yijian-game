<script setup>
import BaseModal from './BaseModal.vue'
import { sfx } from '../lib/audio'
import { t } from '../lib/i18n'
import { closeThemePicker, setTheme, THEMES, themeState } from '../lib/theme'

function choose(id) {
  setTheme(id)
  sfx('click')
}
</script>

<template>
  <BaseModal v-if="themeState.open" :title="t('theme.title')" eyebrow="APPEARANCE" compact @close="closeThemePicker">
    <p class="theme-intro">{{ t('theme.intro') }}</p>

    <div class="theme-grid">
      <button
        v-for="theme in THEMES"
        :key="theme.id"
        class="theme-card"
        :class="{ active: themeState.id === theme.id }"
        type="button"
        :aria-pressed="themeState.id === theme.id"
        @click="choose(theme.id)"
      >
        <span
          class="theme-preview"
          :style="{
            background: theme.bg,
            '--swatch-panel': theme.panel,
            '--swatch-accent': theme.accent,
            '--swatch-gold': theme.gold,
            '--swatch-text': theme.text,
          }"
        >
          <span class="swatch-bar"></span>
          <span class="swatch-body">
            <span class="swatch-title"></span>
            <span class="swatch-line"></span>
            <span class="swatch-line short"></span>
            <span class="swatch-chip"></span>
          </span>
          <span class="swatch-dot"></span>
        </span>
        <span class="theme-copy">
          <span class="theme-name">
            <strong>{{ t(`theme.${theme.id}`) }}</strong>
            <em>{{ theme.en }}</em>
          </span>
          <span class="theme-desc">{{ t(`theme.${theme.id}Desc`) }}</span>
        </span>
        <span v-if="themeState.id === theme.id" class="theme-active">{{ t('theme.active') }}</span>
      </button>
    </div>

    <div class="theme-note">
      <span class="theme-note-mark">◐</span>
      <span>{{ t('theme.note') }}</span>
    </div>

    <div class="theme-actions">
      <button class="btn" type="button" @click="closeThemePicker">{{ t('theme.done') }}</button>
    </div>
  </BaseModal>
</template>

<style scoped>
.theme-intro {
  margin-bottom: 16px;
  color: var(--text-soft);
  font-size: calc((12px) * var(--text-scale, 1));
  line-height: 1.8;
}

.theme-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 9px;
}

.theme-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.015);
  color: var(--text);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s, transform 0.15s;
}

.theme-card:hover {
  border-color: rgba(var(--accent-rgb), 0.35);
  transform: translateY(-1px);
}

.theme-card.active {
  border-color: var(--jade);
  background: rgba(var(--accent-rgb), 0.06);
}

.theme-preview {
  position: relative;
  display: block;
  height: 76px;
  overflow: hidden;
  border: 1px solid rgba(var(--line-rgb), 0.09);
  border-radius: 6px;
  color: var(--swatch-text);
}

.swatch-bar {
  display: block;
  height: 13px;
  background: color-mix(in srgb, var(--swatch-panel) 86%, #000);
  border-bottom: 1px solid rgba(var(--line-rgb), 0.08);
}

.swatch-body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 11px 12px;
}

.swatch-title {
  display: block;
  width: 38px;
  height: 5px;
  border-radius: 999px;
  background: var(--swatch-gold);
  opacity: 0.9;
}

.swatch-line {
  display: block;
  width: 74px;
  height: 3px;
  border-radius: 999px;
  background: var(--swatch-text);
  opacity: 0.42;
}

.swatch-line.short {
  width: 52px;
  opacity: 0.24;
}

.swatch-chip {
  display: block;
  width: 31px;
  height: 10px;
  margin-top: 2px;
  border: 1px solid var(--swatch-accent);
  border-radius: 3px;
  background: color-mix(in srgb, var(--swatch-accent) 14%, transparent);
}

.swatch-dot {
  position: absolute;
  right: 12px;
  bottom: 11px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--swatch-accent);
  box-shadow: 0 0 12px var(--swatch-accent);
}

.theme-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 4px 2px;
}

.theme-name {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 5px;
}

.theme-name strong {
  color: var(--text);
  font-family: var(--font-display);
  font-size: calc((17px) * var(--text-scale, 1));
  font-weight: 500;
}

.theme-name em {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
  font-style: normal;
  letter-spacing: 0.06em;
}

.theme-desc {
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.5;
}

.theme-active {
  position: absolute;
  top: 10px;
  right: 10px;
  padding: 2px 6px;
  border-radius: 999px;
  background: var(--jade);
  color: var(--bg);
  font-size: calc((8px) * var(--text-scale, 1));
  font-weight: 600;
}

.theme-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 16px;
  padding: 9px 10px;
  border: 1px solid var(--line);
  border-radius: 7px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.6;
}

.theme-note-mark {
  color: var(--gold);
  font-size: calc((13px) * var(--text-scale, 1));
  line-height: 1.2;
}

.theme-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

@media (max-width: 600px), (pointer: coarse) {
  .theme-intro,
  .theme-desc,
  .theme-note {
    display: none;
  }

  .theme-grid {
    gap: 6px;
  }

  .theme-card {
    gap: 5px;
    padding: 4px;
  }

  .theme-preview {
    height: 50px;
  }

  .swatch-bar {
    height: 10px;
  }

  .swatch-body {
    gap: 3px;
    padding: 7px 8px;
  }

  .swatch-title {
    width: 30px;
    height: 4px;
  }

  .swatch-line {
    width: 56px;
    height: 2px;
  }

  .swatch-line.short {
    width: 38px;
  }

  .swatch-chip {
    width: 24px;
    height: 8px;
  }

  .swatch-dot {
    right: 8px;
    bottom: 8px;
    width: 5px;
    height: 5px;
  }

  .theme-name strong {
    font-size: calc((14px) * var(--text-scale, 1));
  }

  .theme-name em {
    font-size: calc((6px) * var(--text-scale, 1));
  }

  .theme-active {
    top: 7px;
    right: 7px;
    padding: 1px 4px;
    font-size: calc((7px) * var(--text-scale, 1));
  }

  .theme-actions {
    position: sticky;
    bottom: -14px;
    margin-top: 9px;
    padding: 7px 0 0;
    background: var(--modal-bg);
  }

  .theme-actions .btn {
    width: 100%;
    min-height: 38px;
  }
}

@media (orientation: landscape) and (max-height: 500px) {
  .theme-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 5px;
  }

  .theme-preview {
    height: 42px;
  }

  .theme-copy {
    padding: 0 2px 1px;
  }
}
</style>
