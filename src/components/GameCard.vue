<script setup>
import { computed } from 'vue'
import GameArt from './GameArt.vue'
import { localeState, t } from '../lib/i18n'
import { gameStat } from '../lib/stats'

const props = defineProps({
  game: { type: Object, required: true },
  index: { type: Number, default: 0 },
  favorite: { type: Boolean, default: false },
})

const emit = defineEmits(['open', 'favorite'])

const stat = computed(() => gameStat(props.game.id))
const playLabel = computed(() => {
  localeState.locale
  if (!stat.value.plays) return t('card.notPlayed')
  return t('card.plays', { n: stat.value.plays })
})

function activate() {
  emit('open', props.game.id)
}
</script>

<template>
  <article
    class="game-card"
    :style="{ '--accent': game.accent, '--accent-soft': game.accentSoft }"
    role="button"
    tabindex="0"
    :aria-label="t('card.start', { name: game.name })"
    @click="activate"
    @keydown.enter="activate"
    @keydown.space.prevent="activate"
  >
    <div class="card-art">
      <div class="art-glow"></div>
      <GameArt :id="game.id" class="art" />
      <span class="card-index">{{ String(index + 1).padStart(2, '0') }}</span>
      <span v-if="game.lan" class="card-lan">LAN</span>
      <span class="card-category">{{ game.category }}</span>
      <button
        class="card-favorite"
        :class="{ active: favorite }"
        type="button"
        :aria-label="favorite ? t('card.unfavorite', { name: game.name }) : t('card.favorite', { name: game.name })"
        :aria-pressed="favorite"
        @click.stop="emit('favorite', game.id)"
        @keydown.enter.stop.prevent="emit('favorite', game.id)"
        @keydown.space.stop.prevent="emit('favorite', game.id)"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="m10 2.8 2.15 4.36 4.81.7-3.48 3.39.82 4.79L10 13.8l-4.3 2.26.82-4.79L3.04 7.86l4.81-.7L10 2.8Z" />
        </svg>
      </button>
      <span class="card-record">{{ playLabel }}</span>
      <span class="card-enter">
        {{ t('card.open') }}
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3 8h9M9 4.5 12.5 8 9 11.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </span>
    </div>

    <div class="card-body">
      <div class="card-heading">
        <div>
          <span class="card-en">{{ game.en }}</span>
          <h3>{{ game.name }}</h3>
        </div>
        <svg class="card-arrow" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M5.5 14.5 14.5 5.5M7 5.5h7.5V13" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>
      <p class="card-desc">{{ game.tagline }}</p>
      <div class="card-foot">
        <span class="card-tags">
          <em v-for="tag in game.tags.slice(0, 2)" :key="tag">{{ tag }}</em>
        </span>
        <span class="card-players">{{ game.players }}</span>
      </div>
    </div>
  </article>
</template>

<style scoped>
.game-card {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--card-bg);
  cursor: pointer;
  transition:
    transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1),
    border-color 0.3s,
    box-shadow 0.3s;
}

.game-card::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(130deg, var(--accent-soft), transparent 36%);
  opacity: 0;
  transition: opacity 0.35s;
}

.game-card:hover,
.game-card:focus-visible {
  transform: translateY(-5px);
  border-color: color-mix(in srgb, var(--accent) 33%, transparent);
  box-shadow:
    0 24px 60px rgba(0, 0, 0, 0.35),
    0 0 0 1px color-mix(in srgb, var(--accent) 8%, transparent);
  outline: none;
}

.game-card:hover::after,
.game-card:focus-visible::after {
  opacity: 1;
}

.card-art {
  position: relative;
  height: 172px;
  overflow: hidden;
  border-bottom: 1px solid rgba(var(--line-rgb), 0.055);
  background:
    radial-gradient(280px 170px at 65% 45%, var(--accent-soft), transparent 70%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.018), transparent);
}

.art {
  position: absolute;
  inset: 14px 22px 8px;
  width: calc(100% - 44px);
  height: calc(100% - 22px);
  transition: transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.game-card:hover .art {
  transform: scale(1.045) translateY(-2px);
}

.art-glow {
  position: absolute;
  top: 38%;
  left: 58%;
  width: 130px;
  height: 130px;
  border-radius: 50%;
  background: var(--accent);
  opacity: 0.05;
  filter: blur(38px);
}

.card-index {
  position: absolute;
  top: 14px;
  left: 17px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.1em;
}

.card-category {
  position: absolute;
  top: 13px;
  right: 15px;
  padding: 2px 7px;
  border: 1px solid var(--line);
  border-radius: 4px;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.1em;
}

.card-lan {
  position: absolute;
  top: 13px;
  right: 53px;
  padding: 2px 6px;
  border: 1px solid rgba(var(--accent-rgb), 0.22);
  border-radius: 4px;
  color: var(--jade);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.card-favorite {
  position: absolute;
  right: 10px;
  bottom: 9px;
  z-index: 4;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: 7px;
  background: rgba(5, 12, 8, 0.52);
  color: var(--faint);
  cursor: pointer;
  transition: 0.18s;
}

.card-favorite svg {
  width: 15px;
  height: 15px;
}

.card-favorite svg path {
  fill: transparent;
  stroke: currentColor;
  stroke-width: 1.35;
  stroke-linejoin: round;
  transition: 0.18s;
}

.card-favorite:hover {
  border-color: rgba(var(--gold-rgb), 0.5);
  color: var(--gold);
}

.card-favorite.active {
  border-color: rgba(var(--gold-rgb), 0.48);
  background: rgba(var(--gold-rgb), 0.13);
  color: var(--gold);
}

.card-favorite.active svg path {
  fill: currentColor;
}

.card-record {
  position: absolute;
  bottom: 12px;
  left: 17px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.06em;
}

.card-enter {
  position: absolute;
  right: 45px;
  bottom: 11px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 8%, transparent);
  color: var(--accent);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.06em;
  opacity: 0;
  transform: translateX(5px);
  transition: 0.3s;
}

.card-enter svg {
  width: 12px;
  height: 12px;
}

.game-card:hover .card-enter {
  opacity: 1;
  transform: translateX(0);
}

.card-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: 15px 17px 16px;
}

.card-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.card-en {
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.16em;
  opacity: 0.7;
}

.card-heading h3 {
  margin-top: 1px;
  color: var(--text);
  font-size: calc((21px) * var(--text-scale, 1));
  font-weight: 500;
  letter-spacing: 0.08em;
}

.card-arrow {
  width: 17px;
  height: 17px;
  color: var(--faint);
  transition: 0.25s;
}

.game-card:hover .card-arrow {
  color: var(--accent);
  transform: translate(2px, -2px);
}

.card-desc {
  margin-top: 5px;
  overflow: hidden;
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
  line-height: 1.65;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 14px;
}

.card-tags {
  display: flex;
  gap: 5px;
  overflow: hidden;
}

.card-tags em {
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.035);
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  font-style: normal;
  letter-spacing: 0.03em;
  white-space: nowrap;
}

.card-players {
  flex: 0 0 auto;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
}

@supports not (color: color-mix(in srgb, red, blue)) {
  .game-card:hover {
    border-color: var(--accent);
  }
}

@media (max-width: 700px) {
  .game-card {
    border-radius: 13px;
  }

  .card-art {
    height: 108px;
  }

  .card-index,
  .card-record,
  .card-enter {
    display: none;
  }

  .card-category,
  .card-lan {
    top: 9px;
    font-size: calc((8px) * var(--text-scale, 1));
  }

  .card-category {
    right: 9px;
    padding: 1px 5px;
  }

  .card-lan {
    right: 42px;
    padding: 1px 4px;
  }

  .card-favorite {
    right: 8px;
    bottom: 7px;
    width: 26px;
    height: 26px;
    border-radius: 6px;
  }

  .card-favorite svg {
    width: 13px;
    height: 13px;
  }

  .card-body {
    padding: 9px 10px 10px;
  }

  .card-en {
    font-size: calc((7px) * var(--text-scale, 1));
  }

  .card-heading h3 {
    margin-top: 2px;
    font-size: calc((15px) * var(--text-scale, 1));
  }

  .card-arrow {
    display: none;
  }

  .card-desc {
    display: -webkit-box;
    margin-top: 4px;
    overflow: hidden;
    font-size: calc((9px) * var(--text-scale, 1));
    line-height: 1.45;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 1;
  }

  .card-foot {
    display: none;
  }
}
</style>
