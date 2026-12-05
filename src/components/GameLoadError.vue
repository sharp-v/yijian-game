<script setup>
defineProps({
  error: { type: Error, default: null },
})

const emit = defineEmits(['retry'])

function goHome() {
  window.location.hash = '#/'
}
</script>

<template>
  <div class="game-load-error" role="alert">
    <div class="game-load-error-card">
      <span class="game-load-error-mark">!</span>
      <span class="eyebrow">TABLE UNAVAILABLE</span>
      <strong>游戏桌没有摆好</strong>
      <p>游戏模块加载失败，可能是网络波动或静态资源暂时不可用。</p>
      <code v-if="error">{{ error.message || String(error) }}</code>
      <div class="game-load-error-actions">
        <button class="btn btn-primary" type="button" @click="emit('retry')">重新加载</button>
        <button class="btn" type="button" @click="goHome">返回大厅</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.game-load-error {
  display: grid;
  place-items: center;
  min-height: calc(100dvh - 120px);
  padding: 32px 24px;
}

.game-load-error-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: min(390px, 88vw);
  padding: 30px 28px 26px;
  border: 1px solid rgba(var(--gold-rgb), 0.2);
  border-radius: 16px;
  background: rgba(22, 15, 10, 0.62);
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.22);
  text-align: center;
  backdrop-filter: blur(14px);
}

.game-load-error-mark {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  margin-bottom: 2px;
  border: 1px solid rgba(var(--gold-rgb), 0.35);
  border-radius: 50%;
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: 15px;
}

.game-load-error-card strong {
  color: var(--text);
  font-family: var(--font-display);
  font-size: calc((20px) * var(--text-scale, 1));
  font-weight: 500;
}

.game-load-error-card p {
  margin: 0;
  color: var(--faint);
  font-size: calc((10px) * var(--text-scale, 1));
  line-height: 1.7;
}

.game-load-error-card code {
  max-width: 100%;
  overflow: hidden;
  color: rgba(217, 139, 114, 0.85);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  text-overflow: ellipsis;
  white-space: nowrap;
}

.game-load-error-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
</style>
