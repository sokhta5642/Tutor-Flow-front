import { ref, watch } from 'vue'
// Раньше «sage» сохранялся автоматически. Новый ключ отличает явный выбор «Шалфея».
export const palettes = {
  racing: 'British Racing Green',
  'sage-green': 'Шалфей',
  blue: 'Черника',
  plum: 'Слива',
}
export const modes = { light: 'Светлая', dark: 'Тёмная', auto: 'Как на устройстве' }
function preference(key: string, options: Record<string, string>, fallback: string) {
  const k = 'tutorflow.' + key
  let stored
  try {
    stored = localStorage.getItem(k)
  } catch {
    /* Настройки останутся в памяти */
  }
  const value = ref(stored && Object.hasOwn(options, stored) ? stored : fallback)
  watch(
    value,
    (v) => {
      document.documentElement.dataset[key] = v
      try {
        localStorage.setItem(k, v)
      } catch {
        /* Приватный режим */
      }
    },
    { immediate: true },
  )
  return value
}
export const palette = preference('palette', palettes, 'racing')
export const mode = preference('mode', modes, 'light')
export const rail = preference('rail', { full: '', small: '' }, 'full')
watch(
  palette,
  () => {
    const primary = getComputedStyle(document.documentElement).getPropertyValue('--forest').trim()
    if (primary) document.querySelector('meta[name=theme-color]')?.setAttribute('content', primary)
  },
  { immediate: true, flush: 'post' },
)
export function toggleRail() {
  rail.value = rail.value === 'full' ? 'small' : 'full'
}
