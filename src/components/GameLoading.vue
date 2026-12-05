<template>
  <div class="game-loading" role="status" aria-live="polite">
    <div class="game-loading-glow"></div>
    <div class="game-loading-card">
      <span class="game-loading-spinner" aria-hidden="true"></span>
      <span class="eyebrow">PREPARING TABLE</span>
      <strong>正在布置游戏桌</strong>
      <p>棋盘、牌堆和对手马上就位。</p>
      <span class="game-loading-bar" aria-hidden="true"></span>
    </div>
  </div>
</template>

<style scoped>
.game-loading {
  position: relative;
  display: grid;
  place-items: center;
  min-height: calc(100dvh - 120px);
  padding: 32px 24px;
  overflow: hidden;
}

.game-loading-glow {
  position: absolute;
  width: min(560px, 80vw);
  height: min(560px, 80vw);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(143, 214, 148, 0.08), transparent 66%);
  pointer-events: none;
}

.game-loading-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: min(360px, 86vw);
  padding: 30px 28px 26px;
  border: 1px solid rgba(var(--line-rgb), 0.16);
  border-radius: 16px;
  background: rgba(9, 22, 15, 0.62);
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.2);
  text-align: center;
  backdrop-filter: blur(14px);
}

.game-loading-spinner {
  width: 26px;
  height: 26px;
  margin-bottom: 4px;
  border: 2px solid rgba(var(--line-rgb), 0.22);
  border-top-color: var(--gold);
  border-radius: 50%;
  animation: game-loading-spin 0.9s linear infinite;
}

.game-loading-card strong {
  color: var(--text);
  font-family: var(--font-display);
  font-size: calc((20px) * var(--text-scale, 1));
  font-weight: 500;
  letter-spacing: 0.04em;
}

.game-loading-card p {
  margin: 0;
  color: var(--faint);
  font-size: calc((10px) * var(--text-scale, 1));
}

.game-loading-bar {
  width: 100%;
  height: 2px;
  margin-top: 10px;
  overflow: hidden;
  border-radius: 2px;
  background: rgba(var(--line-rgb), 0.12);
}

.game-loading-bar::after {
  display: block;
  width: 42%;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, transparent, var(--gold), transparent);
  animation: game-loading-sweep 1.2s ease-in-out infinite;
  content: '';
}

@keyframes game-loading-spin {
  to { transform: rotate(360deg); }
}

@keyframes game-loading-sweep {
  0% { transform: translateX(-120%); }
  100% { transform: translateX(300%); }
}
</style>
