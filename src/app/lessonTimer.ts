import { computed, onUnmounted, ref, watch, type Ref } from 'vue'
import { useSpace } from './workspace'

// Сохраняем только переходы таймера. После фоновой вкладки время считаем по часам.
export function useLessonTimer(id: number, active: Ref<boolean>) {
  const { spaceId, userId } = useSpace()
  const key = 'tf.timer.' + userId + '.' + encodeURIComponent(spaceId) + '.' + id
  const start = ref(0)
  const paused = ref(0)
  const now = ref(Date.now())
  let interval: ReturnType<typeof setInterval> | undefined
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (active.value && Number.isSafeInteger(saved?.start) && Number.isSafeInteger(saved?.paused)) {
      start.value = saved.start
      paused.value = saved.paused
    }
  } catch {
    // При недоступном хранилище таймер продолжает работать на странице.
  }
  const elapsed = computed(() =>
    Math.max(0, Math.floor((paused.value + (start.value ? now.value - start.value : 0)) / 1000)),
  )
  function sync() {
    clearInterval(interval)
    if (start.value) interval = setInterval(() => (now.value = Date.now()), 500)
    try {
      if (start.value || paused.value)
        sessionStorage.setItem(key, JSON.stringify({ start: start.value, paused: paused.value }))
      else sessionStorage.removeItem(key)
    } catch {
      /* Хранилище недоступно */
    }
  }
  function toggleTimer() {
    now.value = Date.now()
    if (start.value) {
      paused.value += now.value - start.value
      start.value = 0
    } else start.value = now.value
    sync()
  }
  function resetTimer() {
    start.value = paused.value = 0
    sync()
  }
  watch(active, (enabled) => {
    if (!enabled) resetTimer()
  })
  sync()
  onUnmounted(() => clearInterval(interval))
  return { start, elapsed, toggleTimer, resetTimer }
}
