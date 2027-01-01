import { computed, ref } from 'vue'
import type { Student } from '../shared/schema'
import { useSpace } from './workspace'
type Note = Student['notes'][number]
// В API у заметки пока нет id. Храним только локальную метку без текста.
function marker(n: Note) {
  let value = 0
  for (const c of n.body) value = (Math.imul(value, 31) + c.charCodeAt(0)) | 0
  return n.date + '.' + n.body.length + '.' + value
}
export function usePin(id: number) {
  const { userId, spaceId, student, write } = useSpace()
  const key = 'tf.pin.' + userId + '.' + spaceId + '.' + id
  const value = ref('')
  try {
    value.value = localStorage.getItem(key) ?? ''
  } catch {
    /* in memory */
  }
  const pinned = computed(() =>
    value.value ? student(id)?.notes.find((n) => marker(n) === value.value) : undefined,
  )
  function setPin(note?: Note) {
    if (!write) return
    value.value = note ? marker(note) : ''
    try {
      localStorage.setItem(key, value.value)
    } catch {
      /* in memory */
    }
  }
  function togglePin(note: Note) {
    setPin(pinned.value === note ? undefined : note)
  }
  return { pinned, togglePin, setPin }
}
