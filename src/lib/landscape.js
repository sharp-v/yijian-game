import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { Capacitor } from '@capacitor/core'

export function useLandscapeMode() {
  const portrait = ref(typeof window !== 'undefined' && window.matchMedia('(orientation: portrait)').matches)
  const mobile = ref(
    typeof window !== 'undefined' &&
      window.matchMedia('(pointer: coarse)').matches &&
      window.innerWidth <= 1100,
  )
  const locked = ref(false)
  const dismissed = ref(false)
  const error = ref('')
  const ready = ref(false)
  let fullscreenOwned = false
  let mounted = false

  const needsRotate = computed(() => ready.value && mobile.value && portrait.value && !locked.value && !dismissed.value)

  function update() {
    if (typeof window === 'undefined') return
    portrait.value = window.matchMedia('(orientation: portrait)').matches
    mobile.value = window.matchMedia('(pointer: coarse)').matches && window.innerWidth <= 1100
  }

  async function cleanupFullscreen() {
    if (!fullscreenOwned || !document.fullscreenElement) return
    fullscreenOwned = false
    try {
      await document.exitFullscreen()
    } catch {
      /* noop */
    }
  }

  async function lockLandscape() {
    if (typeof window === 'undefined') return false
    update()
    error.value = ''
    if (!mobile.value || !portrait.value) {
      locked.value = true
      return true
    }
    try {
      if (Capacitor.isNativePlatform()) {
        const { ScreenOrientation } = await import('@capacitor/screen-orientation')
        await ScreenOrientation.lock({ orientation: 'landscape' })
      } else if (window.screen?.orientation?.lock) {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen()
          fullscreenOwned = true
        }
        await window.screen.orientation.lock('landscape')
      } else {
        error.value = '需要点击按钮授权全屏；如果仍然无法旋转，请手动把手机横过来。'
        return false
      }
      locked.value = true
      dismissed.value = false
      update()
      return true
    } catch {
      await cleanupFullscreen()
      error.value = '需要点击按钮授权全屏；如果仍然无法旋转，请手动把手机横过来。'
      return false
    }
  }

  async function unlockLandscape() {
    if (!locked.value) {
      await cleanupFullscreen()
      return
    }
    locked.value = false
    try {
      if (Capacitor.isNativePlatform()) {
        const { ScreenOrientation } = await import('@capacitor/screen-orientation')
        await ScreenOrientation.unlock()
      } else {
        window.screen?.orientation?.unlock?.()
      }
    } catch {
      /* noop */
    }
    await cleanupFullscreen()
  }

  function continuePortrait() {
    dismissed.value = true
    locked.value = false
    cleanupFullscreen()
  }

  function onRotate() {
    update()
    if (!portrait.value) locked.value = false
  }

  onMounted(() => {
    mounted = true
    update()
    window.addEventListener('resize', onRotate)
    window.addEventListener('orientationchange', onRotate)
    nextTick(async () => {
      if (mounted && mobile.value && portrait.value) await lockLandscape()
      ready.value = true
    })
  })

  onBeforeUnmount(() => {
    mounted = false
    window.removeEventListener('resize', onRotate)
    window.removeEventListener('orientationchange', onRotate)
    unlockLandscape()
  })

  return {
    portrait,
    mobile,
    locked,
    dismissed,
    error,
    ready,
    needsRotate,
    lockLandscape,
    unlockLandscape,
    continuePortrait,
  }
}
