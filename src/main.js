import { createApp } from 'vue'
import App from './App.vue'
import { initDisplay } from './lib/display'
import { initLocale } from './lib/i18n'
import { initTheme } from './lib/theme'
import './styles.css'

initTheme()
initDisplay()
initLocale()
createApp(App).mount('#app')

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* PWA cache is optional; file:// and some WebViews do not support it. */
    })
  })
}
