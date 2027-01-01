import { ref, watch } from 'vue'
import { useSpace } from './workspace'

// Сверяем исходное состояние, чтобы не восстановить правки поверх новой версии.
export function useDraft<T>(
  key: string,
  read: () => T,
  restore: (data: T) => void,
  baseline: () => unknown,
  options: { compatible?: (saved: unknown) => boolean; skipOpening?: boolean } = {},
) {
  const { userId, spaceId, write } = useSpace()
  const storageKey = 'tf.draft.' + userId + '.' + spaceId + '.' + key
  const status = ref('')
  function discard() {
    if (!write || !key) return
    try {
      localStorage.removeItem(storageKey)
    } catch {
      /* storage disabled */
    }
    status.value = ''
  }
  function persist(data: T) {
    if (!write || !key || data === undefined) return false
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ data, base: baseline(), until: Date.now() + 7 * 86400000 }),
      )
      status.value = 'Черновик на устройстве'
      return true
    } catch {
      status.value = 'Не удалось сохранить черновик на устройстве'
      return false
    }
  }
  if (write && key) {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const saved = JSON.parse(raw)
        if (
          saved.until > Date.now() &&
          (JSON.stringify(saved.base) === JSON.stringify(baseline()) ||
            options.compatible?.(saved.base))
        ) {
          restore(saved.data)
          status.value = 'Черновик восстановлен'
        } else discard()
      }
    } catch {
      discard()
    }
    watch(
      read,
      (data, old) => {
        if (options.skipOpening && old === undefined) return
        persist(data)
      },
      { deep: true, flush: 'sync' },
    )
  }
  return { status, discard, persist: () => persist(read()) }
}
