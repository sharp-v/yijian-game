import { nextTick, onBeforeUnmount, onMounted, watch } from 'vue'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function focusables(container) {
  if (!container) return []
  return [...container.querySelectorAll(FOCUSABLE)].filter((element) => {
    const style = window.getComputedStyle(element)
    return style.display !== 'none' && style.visibility !== 'hidden'
  })
}

export function useFocusTrap(containerRef, { onEscape = null, active = null } = {}) {
  let previous = null
  let stopped = true
  let stopWatch = null

  function onKeydown(event) {
    if (event.key === 'Escape') {
      onEscape?.()
      return
    }
    if (event.key !== 'Tab') return
    const container = containerRef.value
    if (!container) return
    const items = focusables(container)
    if (!items.length) {
      event.preventDefault()
      container.focus()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const activeElement = document.activeElement
    if (event.shiftKey && (activeElement === first || !container.contains(activeElement))) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && (activeElement === last || !container.contains(activeElement))) {
      event.preventDefault()
      first.focus()
    }
  }

  function stop() {
    if (stopped) return
    stopped = true
    document.removeEventListener('keydown', onKeydown, true)
    previous?.focus?.()
    previous = null
  }

  async function start() {
    if (!stopped) return
    stopped = false
    previous = document.activeElement
    await nextTick()
    const container = containerRef.value
    if (!container) return
    container.focus()
    document.addEventListener('keydown', onKeydown, true)
  }

  onMounted(() => {
    if (!active) {
      start()
      return
    }
    stopWatch = watch(
      active,
      (value) => {
        if (value) start()
        else stop()
      },
      { immediate: true },
    )
  })

  onBeforeUnmount(() => {
    stopWatch?.()
    stop()
  })
}
