import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import { router } from './app/router'
import { mock } from './shared/config'
import App from './App.vue'
import './index.css'
import './app/preferences'
import './app/install'
import './interface.css'
function updateViewport() {
  const v = window.visualViewport
  if (!v) return
  document.documentElement.style.setProperty('--visible-height', v.height + 'px')
  document.documentElement.style.setProperty('--visible-top', v.offsetTop + 'px')
}
window.visualViewport?.addEventListener('resize', updateViewport)
window.visualViewport?.addEventListener('scroll', updateViewport)
updateViewport()
async function main() {
  if (
    (import.meta.env.DEV ||
      import.meta.env.MODE === 'mock' ||
      import.meta.env.MODE === 'development' ||
      import.meta.env.VITE_USE_MOCK === 'true') &&
    mock
  )
    await (await import('./mocks/browser')).startMock()
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30000, refetchOnWindowFocus: false, networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  })
  createApp(App).use(createPinia()).use(router).use(VueQueryPlugin, { queryClient }).mount('#root')
}
main().catch(() => {
  document.getElementById('root')!.textContent =
    'Ошибка запуска. Для Mock API откройте приложение через localhost или HTTPS и разрешите Service Worker.'
})
