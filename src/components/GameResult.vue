<script setup>
import { computed, ref, watch } from 'vue'
import { t } from '../lib/i18n'
import { tapFeedback } from '../lib/haptics'
import { useFocusTrap } from '../lib/focus-trap'

const props = defineProps({
  show: { type: Boolean, default: false },
  tone: { type: String, default: 'win' },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  lines: { type: Array, default: () => [] },
  primaryLabel: { type: String, default: '' },
  homeLabel: { type: String, default: '' },
})

const emit = defineEmits(['restart', 'home'])
const cardRef = ref(null)

useFocusTrap(cardRef, {
  active: computed(() => props.show),
  onEscape: () => emit('home'),
})

const primaryText = computed(() => props.primaryLabel || t('result.again'))
const homeText = computed(() => props.homeLabel || t('result.home'))

const seal = computed(() => {
  if (props.tone === 'loss') return '负'
  if (props.tone === 'draw') return '和'
  return '胜'
})

watch(
  () => props.show,
  (show) => {
    if (!show) return
    tapFeedback(props.tone === 'win' ? [18, 36, 24] : 18)
  },
)
</script>

<template>
  <Teleport to="#app">
    <Transition name="result" appear>
      <div v-if="show" class="result-mask">
        <div ref="cardRef" class="result-card" tabindex="-1" :class="`tone-${tone}`" role="dialog" aria-modal="true" :aria-label="title">
          <div class="result-rays" aria-hidden="true"></div>
          <span v-for="n in 10" :key="n" class="spark" :style="{ '--i': n }" aria-hidden="true"></span>

          <div class="result-body">
            <div class="result-seal">{{ seal }}</div>
            <span class="eyebrow">{{ tone === 'win' ? 'VICTORY' : tone === 'loss' ? 'DEFEAT' : 'DRAW' }}</span>
            <h2>{{ title }}</h2>
            <p v-if="subtitle">{{ subtitle }}</p>

            <div v-if="lines.length" class="result-lines">
              <div v-for="line in lines" :key="line.label" class="result-line">
                <span>{{ line.label }}</span>
                <strong>{{ line.value }}</strong>
              </div>
            </div>
          </div>

          <div class="result-actions">
            <button class="btn btn-primary" type="button" @click="$emit('restart')">{{ primaryText }}</button>
            <button class="btn" type="button" @click="$emit('home')">{{ homeText }}</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.result-mask {
  position: fixed;
  inset: 0;
  z-index: 140;
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--modal-mask);
  backdrop-filter: blur(10px);
}

.result-card {
  position: relative;
  width: min(400px, 100%);
  overflow: hidden;
  padding: 34px 34px 28px;
  border: 1px solid rgba(var(--line-rgb), 0.14);
  border-radius: 24px;
  background:
    radial-gradient(340px 220px at 50% 0%, rgba(var(--accent-rgb), 0.13), transparent 72%),
    linear-gradient(170deg, #15231c, #0c1511);
  box-shadow: 0 50px 120px rgba(0, 0, 0, 0.65);
  text-align: center;
}

.tone-loss {
  background:
    radial-gradient(340px 220px at 50% 0%, rgba(217, 113, 100, 0.12), transparent 72%),
    linear-gradient(170deg, #201613, #130e0c);
}

.tone-draw {
  background:
    radial-gradient(340px 220px at 50% 0%, rgba(var(--gold-rgb), 0.1), transparent 72%),
    linear-gradient(170deg, #1d1b14, #12110d);
}

.result-seal {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 62px;
  height: 62px;
  margin: 0 auto 16px;
  border: 1px solid rgba(var(--accent-rgb), 0.45);
  border-radius: 18px;
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--jade);
  font-family: var(--font-display);
  font-size: calc((31px) * var(--text-scale, 1));
  line-height: 1;
  box-shadow: inset 0 0 24px rgba(var(--accent-rgb), 0.08), 0 0 40px rgba(var(--accent-rgb), 0.08);
  animation: seal-pop 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.25) both;
}

@keyframes seal-pop {
  from {
    opacity: 0;
    transform: scale(0.62) rotate(-7deg);
  }
  to {
    opacity: 1;
    transform: scale(1) rotate(0);
  }
}

.tone-loss .result-seal {
  border-color: rgba(217, 113, 100, 0.4);
  background: rgba(217, 113, 100, 0.07);
  color: #e29388;
  box-shadow: inset 0 0 24px rgba(217, 113, 100, 0.08);
}

.tone-draw .result-seal {
  border-color: rgba(var(--gold-rgb), 0.4);
  background: rgba(var(--gold-rgb), 0.07);
  color: var(--gold);
}

.result-card .eyebrow {
  position: relative;
  z-index: 1;
  justify-content: center;
  font-size: calc((8px) * var(--text-scale, 1));
}

.result-card .eyebrow::after {
  content: "";
  width: 16px;
  height: 1px;
  background: currentColor;
  opacity: 0.6;
}

.result-card h2 {
  position: relative;
  z-index: 1;
  margin: 9px 0 6px;
  font-size: calc((30px) * var(--text-scale, 1));
  font-weight: 500;
  letter-spacing: 0.06em;
}

.result-card > p {
  position: relative;
  z-index: 1;
  color: var(--muted);
  font-size: calc((12px) * var(--text-scale, 1));
  line-height: 1.7;
}

.result-body {
  position: relative;
}

.result-body > p {
  position: relative;
  z-index: 1;
  color: var(--muted);
  font-size: calc((12px) * var(--text-scale, 1));
  line-height: 1.7;
}

.result-lines {
  position: relative;
  z-index: 1;
  margin: 20px 0 22px;
  padding: 6px 16px;
  border-top: 1px dashed rgba(var(--line-rgb), 0.09);
  border-bottom: 1px dashed rgba(var(--line-rgb), 0.09);
}

.result-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 0;
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
  animation: result-line-in 0.3s ease both;
}

.result-line:nth-child(2) {
  animation-delay: 0.05s;
}

.result-line:nth-child(3) {
  animation-delay: 0.1s;
}

.result-line:nth-child(4) {
  animation-delay: 0.15s;
}

@keyframes result-line-in {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.result-line strong {
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((12px) * var(--text-scale, 1));
  font-weight: 500;
}

.result-actions {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 9px;
}

.result-actions .btn {
  height: 40px;
}

.result-rays {
  position: absolute;
  top: -90px;
  left: 50%;
  width: 260px;
  height: 260px;
  transform: translateX(-50%);
  border-radius: 50%;
  background: repeating-conic-gradient(from 0deg, rgba(var(--accent-rgb), 0.07) 0deg 3deg, transparent 3deg 18deg);
  mask-image: radial-gradient(circle, #000, transparent 68%);
  animation: rotate-rays 40s linear infinite;
}

.tone-loss .result-rays {
  background: repeating-conic-gradient(from 0deg, rgba(217, 113, 100, 0.05) 0deg 3deg, transparent 3deg 18deg);
}

@keyframes rotate-rays {
  to {
    transform: translateX(-50%) rotate(360deg);
  }
}

.spark {
  position: absolute;
  top: 30%;
  left: 50%;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--jade);
  opacity: 0;
  transform: rotate(calc(var(--i) * 36deg)) translateY(calc(-70px - var(--i) * 8px));
  animation: sparkle 2.8s ease-in-out infinite;
  animation-delay: calc(var(--i) * 0.16s);
}

.tone-loss .spark {
  background: #d9897d;
  display: none;
}

@keyframes sparkle {
  0%,
  100% {
    opacity: 0;
    transform: rotate(calc(var(--i) * 36deg)) translateY(-80px) scale(0.4);
  }
  40% {
    opacity: 0.55;
  }
  70% {
    opacity: 0;
    transform: rotate(calc(var(--i) * 36deg)) translateY(calc(-110px - var(--i) * 4px)) scale(1);
  }
}

.result-enter-active,
.result-leave-active {
  transition: opacity 0.25s ease;
}

.result-enter-active .result-card,
.result-leave-active .result-card {
  transition: transform 0.32s cubic-bezier(0.2, 0.9, 0.3, 1.2), opacity 0.25s ease;
}

.result-enter-from,
.result-leave-to {
  opacity: 0;
}

.result-enter-from .result-card,
.result-leave-to .result-card {
  opacity: 0;
  transform: translateY(16px) scale(0.96);
}

@media (pointer: coarse), (max-width: 600px) {
  .result-mask {
    padding: 12px;
    padding-bottom: calc(12px + env(safe-area-inset-bottom));
  }

  .result-card {
    display: flex;
    flex-direction: column;
    width: min(420px, 100%);
    max-height: calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    padding: 0;
    overflow: hidden;
    border-radius: 18px;
  }

  .result-body {
    min-height: 0;
    padding: 18px 16px 6px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .result-seal {
    width: 50px;
    height: 50px;
    margin-bottom: 10px;
    border-radius: 14px;
    font-size: calc((26px) * var(--text-scale, 1));
  }

  .result-card h2 {
    margin: 6px 0 4px;
    font-size: calc((24px) * var(--text-scale, 1));
  }

  .result-body > p {
    font-size: calc((10px) * var(--text-scale, 1));
    line-height: 1.6;
  }

  .result-lines {
    margin: 12px 0 8px;
    padding: 4px 8px;
  }

  .result-line {
    padding: 5px 0;
    font-size: calc((10px) * var(--text-scale, 1));
  }

  .result-line strong {
    font-size: calc((11px) * var(--text-scale, 1));
  }

  .result-actions {
    flex: 0 0 auto;
    grid-template-columns: 1fr;
    gap: 7px;
    padding: 8px 16px calc(14px + env(safe-area-inset-bottom));
    background: linear-gradient(transparent, rgba(10, 17, 13, 0.96) 28%);
  }

  .result-actions .btn {
    height: 44px;
    min-height: 44px;
  }

  .result-rays {
    top: -72px;
    width: 210px;
    height: 210px;
  }

  .spark {
    display: none;
  }
}

@media (orientation: landscape) and (max-height: 500px) {
  .result-mask {
    padding: 8px;
  }

  .result-card {
    width: min(640px, 100%);
    max-height: calc(100dvh - 16px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  }

  .result-body {
    padding: 10px 16px 4px;
  }

  .result-seal {
    width: 38px;
    height: 38px;
    margin-bottom: 6px;
    border-radius: 11px;
    font-size: calc((20px) * var(--text-scale, 1));
  }

  .result-card h2 {
    margin: 3px 0 2px;
    font-size: calc((22px) * var(--text-scale, 1));
  }

  .result-body > p {
    display: none;
  }

  .result-lines {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 18px;
    margin: 6px 0 8px;
    padding: 2px 6px;
  }

  .result-line {
    padding: 4px 0;
  }

  .result-actions {
    grid-template-columns: 1fr 1fr;
    gap: 7px;
    padding: 6px 16px calc(10px + env(safe-area-inset-bottom));
    background: transparent;
  }

  .result-actions .btn {
    height: 38px;
    min-height: 38px;
  }
}
</style>
