import { computed, inject, provide, ref, onUnmounted, type InjectionKey, type Ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { api, message, ApiError } from '../shared/api'
import { fullName, compare, currentStatus, dayKey, isUpcoming, lessonStatus } from '../shared/domain'
import { entities } from '../shared/schema'
import type { Workspace, Session, Lesson } from '../shared/schema'
import { defineStore } from 'pinia'
export const useUi = defineStore('ui', {
  state: () => ({ menu: false, toast: '', filters: {} as Record<string, string | number> }),
})
export function useFilter<T extends number | string>(key: string, initial: T) {
  const ui = useUi()
  return computed<T>({
    get: () => (ui.filters[key] ?? initial) as T,
    set: (v) => {
      ui.filters[key] = v
    },
  })
}
type Client = ReturnType<typeof api.space>
type Operation = (client: Client) => Promise<Workspace>
export type Access = Session['workspaces'][number]
const key: InjectionKey<ReturnType<typeof setup>> = Symbol('workspace')
function setup(access: Access, db: Readonly<Ref<Workspace>>, userId: number) {
  const cache = useQueryClient(),
    router = useRouter(),
    ui = useUi()
  const today = ref(dayKey()),
    error = ref(''),
    now = ref(new Date())
  let clock: ReturnType<typeof setTimeout>
  function updateClock() {
    clearTimeout(clock)
    now.value = new Date()
    today.value = dayKey(now.value)
    clock = setTimeout(updateClock, 60000 - (now.value.getTime() % 60000))
  }
  updateClock()
  document.addEventListener('visibilitychange', updateClock)
  let timer: ReturnType<typeof setTimeout>,
    alive = true
  onUnmounted(() => {
    alive = false
    clearTimeout(clock)
    document.removeEventListener('visibilitychange', updateClock)
    clearTimeout(timer)
    ui.$reset()
  })
  const write = access.role === 'owner'
  const undo = ref<Operation>()
  const { mutateAsync, isPending: busy } = useMutation({
    mutationFn: (op: Operation) => op(api.space(access.id, () => db.value)),
    retry: false,
  })
  const lessons = computed(() => [...db.value.lessons].sort(compare))
  const homework = computed(() =>
    db.value.homework.map((h) => ({ ...h, status: currentStatus(h, today.value) })),
  )
  const studentsById = computed(() => new Map(db.value.students.map((s) => [s.id, s])))
  const student = (id: number) => studentsById.value.get(id)
  const name = (id: number) => {
    const s = student(id)
    return s ? fullName(s) : 'Ученик не найден'
  }
  const statusOf = (l: Lesson) => lessonStatus(l, now.value)
  const upcoming = computed(() => lessons.value.filter((l) => isUpcoming(l, now.value)))
  const next = (id: number) => upcoming.value.find((l) => l.studentId === id)
  function go(name: string, id?: number, query: Record<string, string> = {}) {
    ui.menu = false
    return router.push({ name, params: { workspace: access.id, ...(id && { id }) }, query })
  }
  async function run(op: Operation, success = 'Изменения сохранены') {
    if (!write || busy.value) return false
    error.value = ''
    try {
      let reverse: Operation | undefined
      const reversing = op === undo.value
      const result = await mutateAsync((client) =>
        op({
          ...client,
          async save(kind, data, id) {
            const old = db.value[kind].find((r) => r.id === id)
            const result = await client.save(kind, data, id)
            if (old) {
              const updated = result[kind].find((r) => r.id === id)
              reverse = async (c) => {
                const current = (await c.read())[kind].find((r) => r.id === id)
                if (!current || JSON.stringify(current) !== JSON.stringify(updated))
                  throw new ApiError(409, 'Запись уже изменилась. Обновите страницу для проверки.')
                return c.save(kind, entities[kind].parse(draft(old)) as typeof data, id)
              }
            }
            return result
          },
        }),
      )
      if (!alive) return false
      const refreshStudents =
        result.students !== db.value.students || result.lessons !== db.value.lessons
      cache.setQueryData(['space', access.id], result)
      if (refreshStudents) await cache.invalidateQueries({ queryKey: ['space', access.id, 'students'] })
      if (!alive) return false
      if (result.settings.name !== access.name) void cache.invalidateQueries({ queryKey: ['session'] })
      clearTimeout(timer)
      undo.value = reversing ? undefined : reverse
      ui.toast = success
      timer = setTimeout(
        () => {
          ui.toast = ''
          undo.value = undefined
        },
        undo.value ? 7000 : 2700,
      )
      return true
    } catch (e) {
      error.value = message(e)
      return false
    }
  }
  return {
    spaceId: access.id,
    userId,
    undo,
    db,
    go,
    write,
    busy,
    run,
    error,
    today,
    now,
    lessons,
    statusOf,
    upcoming,
    homework,
    student,
    name,
    next,
  }
}
export function provideWorkspace(access: Access, db: Readonly<Ref<Workspace>>, userId: number) {
  const value = setup(access, db, userId)
  provide(key, value)
  return value
}
export function useSpace() {
  const value = inject(key)
  if (!value) throw Error('Missing workspace')
  return value
}
export function draft<T extends { id: number }>(record: T) {
  const { id: _id, ...data } = JSON.parse(JSON.stringify(record)) as T
  return data
}
