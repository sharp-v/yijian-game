<script setup>
import { useLandscapeMode } from '../lib/landscape'

defineProps({
  gameName: { type: String, default: '这个游戏' },
})

const { needsRotate, error, lockLandscape, continuePortrait } = useLandscapeMode()
</script>

<template>
  <Teleport to="body">
    <Transition name="landscape-gate">
      <div v-if="needsRotate" class="landscape-gate" role="dialog" aria-modal="true" aria-label="横屏提示">
        <div class="landscape-card">
          <div class="landscape-phone" aria-hidden="true">
            <span></span>
          </div>
          <span class="landscape-eyebrow">LANDSCAPE MODE</span>
          <h2>{{ gameName }}建议横屏</h2>
          <p>横屏能同时看清牌桌、对手和自己的手牌，操作空间也更宽。</p>
          <p v-if="error" class="landscape-error">{{ error }}</p>
          <div class="landscape-actions">
            <button class="btn btn-primary" type="button" @click="lockLandscape">横屏全屏</button>
            <button class="btn" type="button" @click="continuePortrait">继续竖屏</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.landscape-gate {
  position: fixed;
  inset: 0;
  z-index: 500;
  display: grid;
  place-items: center;
  padding: 24px;
  background:
    radial-gradient(500px 360px at 50% 22%, rgba(56, 125, 94, 0.2), transparent 70%),
    rgba(5, 10, 8, 0.94);
  backdrop-filter: blur(14px);
}

.landscape-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: min(420px, 100%);
  padding: 30px 26px 24px;
  border: 1px solid rgba(var(--gold-rgb), 0.22);
  border-radius: 20px;
  background: linear-gradient(160deg, rgba(23, 39, 31, 0.98), rgba(11, 20, 15, 0.99));
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.5);
  text-align: center;
}

.landscape-phone {
  position: relative;
  width: 52px;
  height: 30px;
  margin-bottom: 18px;
  border: 2px solid var(--gold);
  border-radius: 7px;
  transform: rotate(-90deg);
  opacity: 0.8;
}

.landscape-phone::after {
  content: "";
  position: absolute;
  top: 50%;
  right: -7px;
  width: 3px;
  height: 9px;
  border-radius: 2px;
  background: var(--gold);
  transform: translateY(-50%);
}

.landscape-eyebrow {
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.12em;
}

.landscape-card h2 {
  margin-top: 7px;
  color: var(--text);
  font-family: var(--font-display);
  font-size: calc((25px) * var(--text-scale, 1));
  font-weight: 500;
  letter-spacing: 0.04em;
}

.landscape-card p {
  max-width: 330px;
  margin-top: 10px;
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
  line-height: 1.8;
}

.landscape-card .landscape-error {
  color: var(--gold);
}

.landscape-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  width: 100%;
  margin-top: 20px;
}

.landscape-actions .btn {
  width: 100%;
  min-height: 42px;
}

@media (orientation: landscape) {
  .landscape-gate {
    display: none;
  }
}
</style>
