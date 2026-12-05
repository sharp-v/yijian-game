<script setup>
import { ref } from 'vue'
import BaseModal from './BaseModal.vue'
import { t } from '../lib/i18n'

defineProps({
  game: { type: Object, required: true },
  audience: { type: Number, default: 0 },
})

defineEmits(['back'])

const rulesOpen = ref(false)
</script>

<template>
  <main class="game-screen" :style="{ '--accent': game.accent, '--accent-soft': game.accentSoft }">
    <header class="game-head">
      <button class="back-link" type="button" @click="$emit('back')">
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M11.5 4.5 6 10l5.5 5.5M6.5 10H17" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>{{ t('shell.back') }}</span>
      </button>

      <div class="heading">
        <div class="heading-meta">
          <span class="cat">{{ game.category }}</span>
          <span class="en">{{ game.en }}</span>
        </div>
        <h1>{{ game.name }}</h1>
        <p>{{ game.tagline }}</p>
      </div>

      <div class="toolbar">
        <span v-if="audience > 0" class="audience-chip" :title="`${audience} 位观众正在观战`">
          <i></i>观众 {{ audience }}
        </span>
        <slot name="actions" />
        <button class="btn btn-sm rules-btn" type="button" @click="rulesOpen = true">
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="10" cy="10" r="7.2" stroke="currentColor" stroke-width="1.2" />
            <path d="M8.2 7.8a1.9 1.9 0 1 1 2.6 1.8c-.5.25-.8.7-.8 1.3v.3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
            <circle cx="10" cy="13.9" r="0.75" fill="currentColor" />
          </svg>
          {{ t('shell.rules') }}
        </button>
      </div>
    </header>

    <div class="game-content">
      <slot />
    </div>

    <footer class="game-footer">
      <span><i></i>{{ t('shell.local') }}</span>
      <span>{{ t('shell.saved') }}</span>
    </footer>

    <BaseModal v-if="rulesOpen" :title="t('shell.rulesTitle', { name: game.name })" eyebrow="HOW TO PLAY" @close="rulesOpen = false">
      <ul class="rule-list">
        <li v-for="rule in game.rules" :key="rule">{{ rule }}</li>
      </ul>
      <div class="modal-tip">{{ t('shell.rulesTip') }}</div>
    </BaseModal>
  </main>
</template>

<style scoped>
.game-screen {
  flex: 1;
  padding: 24px 40px 26px;
}

.game-head {
  display: grid;
  grid-template-columns: 160px 1fr auto;
  align-items: center;
  gap: 20px;
  max-width: 1240px;
  margin: 0 auto 20px;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  justify-self: start;
  padding: 7px 12px 7px 7px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.02);
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.2s;
}

.back-link svg {
  width: 17px;
  height: 17px;
}

.back-link:hover {
  border-color: rgba(var(--accent-rgb), 0.28);
  color: var(--text);
  background: rgba(var(--accent-rgb), 0.05);
}

.heading {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-width: 0;
}

.heading-meta {
  display: flex;
  flex-direction: column;
  gap: 1px;
  flex: 0 0 auto;
}

.cat {
  color: var(--accent, var(--jade));
  font-size: calc((10px) * var(--text-scale, 1));
  letter-spacing: 0.16em;
}

.en {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.1em;
}

.heading h1 {
  color: var(--text);
  font-size: calc((34px) * var(--text-scale, 1));
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: 0.05em;
  white-space: nowrap;
}

.heading p {
  overflow: hidden;
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
  letter-spacing: 0.04em;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.heading p::before {
  content: "·";
  margin-right: 9px;
  color: var(--faint);
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
}

.audience-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border: 1px solid rgba(var(--gold-rgb), 0.24);
  border-radius: 999px;
  background: rgba(var(--gold-rgb), 0.06);
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.audience-chip i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--gold);
  box-shadow: 0 0 6px rgba(var(--gold-rgb), 0.7);
}

.rules-btn svg {
  width: 14px;
  height: 14px;
}

.game-content {
  max-width: 1240px;
  margin: 0 auto;
}

.game-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 1240px;
  margin: 18px auto 0;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.game-footer span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.game-footer i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--jade-deep);
}

@media (max-width: 900px) {
  .game-screen {
    padding: 18px 20px 22px;
  }

  .game-head {
    grid-template-columns: auto 1fr;
    gap: 12px;
  }

  .back-link {
    grid-column: 1;
  }

  .heading {
    grid-column: 2;
  }

  .heading p,
  .heading-meta {
    display: none;
  }

  .heading h1 {
    font-size: calc((28px) * var(--text-scale, 1));
  }

  .toolbar {
    grid-column: 1 / -1;
    flex-wrap: wrap;
    justify-content: flex-start;
    row-gap: 6px;
  }
}

@media (max-width: 600px) {
  .game-screen {
    padding: 14px 12px 18px;
  }

  .game-head {
    margin-bottom: 13px;
  }

  .heading h1 {
    font-size: calc((24px) * var(--text-scale, 1));
  }

  .game-footer {
    display: none;
  }
}
</style>
