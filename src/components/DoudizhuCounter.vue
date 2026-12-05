<script setup>
defineProps({
  items: { type: Array, default: () => [] },
  open: { type: Boolean, default: true },
})

const emit = defineEmits(['update:open'])
</script>

<template>
  <div class="counter-float" :class="{ collapsed: !open }">
    <button v-if="!open" class="counter-reopen" type="button" @click="emit('update:open', true)">
      记牌器
    </button>
    <template v-else>
      <div class="counter-head">
        <span>记牌器</span>
        <button type="button" @click="emit('update:open', false)">收起</button>
      </div>
      <div class="counter-chips">
        <span v-for="item in items" :key="item.rank" class="counter-chip" :class="{ empty: item.count === 0 }">
          {{ item.label }}<b>{{ item.count }}</b>
        </span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.counter-float {
  position: absolute;
  top: 10px;
  right: 12px;
  z-index: 8;
  width: min(340px, 45%);
  padding: 6px 8px;
  border: 1px solid rgba(var(--gold-rgb), 0.18);
  border-radius: 10px;
  background: rgba(6, 18, 12, 0.62);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.22);
  backdrop-filter: blur(8px);
}

.counter-float.collapsed {
  width: auto;
  padding: 4px 7px;
}

.counter-reopen {
  border: 0;
  background: transparent;
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  cursor: pointer;
}

.counter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.counter-head button {
  border: 0;
  background: transparent;
  color: var(--faint);
  font-size: inherit;
  cursor: pointer;
}

.counter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 4px;
  margin-top: 4px;
}

.counter-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 24px;
  padding: 1px 4px;
  border: 1px solid rgba(var(--line-rgb), 0.08);
  border-radius: 4px;
  color: var(--text-soft);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.counter-chip b {
  color: var(--gold);
  font-weight: 600;
}

.counter-chip.empty {
  opacity: 0.35;
}

@media (orientation: landscape) and (max-height: 500px) {
  .counter-float {
    top: 22px;
    right: 8px;
    width: 300px;
    padding: 4px 6px;
  }

  .counter-chips {
    gap: 2px 3px;
  }
}
</style>
