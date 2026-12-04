<script setup>
import { onBeforeUnmount, onMounted } from 'vue'

defineProps({
  title: { type: String, default: '' },
  eyebrow: { type: String, default: 'RULES' },
  compact: { type: Boolean, default: false },
  wide: { type: Boolean, default: false },
})

const emit = defineEmits(['close'])

function onKeydown(event) {
  if (event.key === 'Escape') emit('close')
}

let previousOverflow = ''

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = previousOverflow
})
</script>

<template>
  <Teleport to="#app">
    <Transition name="modal" appear>
      <div class="modal-mask" @click.self="emit('close')">
        <div class="modal-card" :class="{ 'is-compact': compact, 'is-wide': wide }" role="dialog" aria-modal="true" :aria-label="title">
          <div class="modal-head">
            <div>
              <span class="eyebrow">{{ eyebrow }}</span>
              <h3>{{ title }}</h3>
            </div>
            <button class="modal-close" type="button" aria-label="关闭" @click="emit('close')">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="m2.5 2.5 7 7m0-7-7 7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
              </svg>
            </button>
          </div>
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
