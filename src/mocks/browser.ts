import { setupWorker } from 'msw/browser'
import { delay, http, HttpResponse } from 'msw'
import { get, set, createStore } from 'idb-keyval'
import { ZodError } from 'zod'
import { base } from '../shared/config'
import { migrate, download, saveMaterial } from './attachments'
import { login, type Mutation, type Workspace } from '../shared/schema'
import { seed, account } from './seed'
import { change, collection, Failure, list } from './service'

const store = createStore('tutorflow-mock-v1', 'spaces')
const ttl = Number(import.meta.env.VITE_MOCK_SESSION_MS ?? 3600000)
const expires = 'tutorflow.demo.expires'
function start() {
  sessionStorage.setItem(expires, String(Date.now() + ttl))
}
if (!sessionStorage.getItem(expires)) start()

async function handle(request: Request) {
  const { pathname, searchParams } = new URL(request.url)
  const path = pathname.slice(new URL(base, location.origin).pathname.length + 1)
  const { method } = request
  await delay(Number(import.meta.env.VITE_MOCK_DELAY ?? 150))
  if (path === 'session' && method === 'POST') {
    const data = login.parse(await request.json())
    if (data.email !== 'anna@example.org' || data.password !== 'demo')
      throw new Failure(401, 'Проверьте почту и пароль')
    start()
  }
  if (path === 'session' && method === 'DELETE') {
    sessionStorage.setItem(expires, '0')
    return new HttpResponse(null, { status: 204 })
  }
  if (Number(sessionStorage.getItem(expires)) <= Date.now())
    throw new Failure(401, 'Сессия истекла. Войдите снова.')
  if (path === 'session') {
    const workspaces = await Promise.all(
      account.workspaces.map(async (w) => ({
        ...w,
        name: (await get<Workspace>(w.id, store))?.settings.name ?? w.name,
      })),
    )
    return HttpResponse.json({ ...account, workspaces })
  }
  const [prefix, key, kind, rawId, action, ...rest] = path.split('/')
  const access = account.workspaces.find((w) => w.id === key)
  if (prefix !== 'workspaces' || !access || (access.role !== 'owner' && method !== 'GET'))
    throw new Failure(403, 'Нет доступа к рабочему пространству')
  if (
    rest.length ||
    (action &&
      !(kind === 'materials' && action === 'file' && method === 'GET') &&
      !(kind === 'lessons' && action === 'finish' && method === 'POST')) ||
    (rawId && !/^\d+$/.test(rawId))
  )
    throw new Failure(404, 'Адрес не найден')
  const fault = import.meta.env.VITE_MOCK_ERROR
  if (fault === 'network') return HttpResponse.error()
  if (fault) throw new Failure(Number(fault), 'Тестовая ошибка сервера')
  const input = method === 'POST' || method === 'PUT' ? await request.json() : undefined
  return navigator.locks.request('tutorflow:' + key, async () => {
    const saved = await get<Workspace>(key, store)
    const db = saved ?? seed(key)
    await migrate(store, key, db)
    if (method === 'GET') {
      if (!saved) await set(key, db, store)
      if (!kind) return HttpResponse.json(db)
      if (kind === 'settings') return HttpResponse.json(db.settings)
      const entity = collection(kind)
      if (!rawId) return HttpResponse.json(list(db, entity, searchParams))
      const item = db[entity].find((r) => r.id === Number(rawId))
      if (!item) throw new Failure(404, 'Запись не найдена')
      if (action === 'file' && 'filename' in item) return download(store, key, item)
      return HttpResponse.json(item)
    }
    const id = rawId ? Number(rawId) : undefined
    const old = kind === 'materials' ? db.materials.find((m) => m.id === id) : undefined
    const homeworkCount = db.homework.length
    const result = change(db, method, action || kind, id, input)
    const changes: Mutation['changes'] = {}
    const patch: Mutation = { changes }
    if (kind === 'settings') changes.settings = result.settings
    else {
      const entity = collection(kind)
      const row = id ? result[entity].find((r) => r.id === id) : result[entity].at(-1)
      if (kind === 'materials')
        await saveMaterial(store, key, result, old, row && 'filename' in row ? row : undefined)
      if (row) Object.assign(changes, { [entity]: [row] })
      else if (id) patch.removed = { kind: entity, id }
      if (action === 'finish' && row && 'studentId' in row) {
        changes.students = result.students.filter((s) => s.id === row.studentId)
        if (result.homework.length > homeworkCount)
          changes.homework = result.homework.slice(homeworkCount)
      }
    }
    if (kind !== 'materials') await set(key, result, store)
    return HttpResponse.json(patch, { status: method === 'POST' && !action ? 201 : 200 })
  })
}
const worker = setupWorker(
  http.all(base + '/*', async ({ request }) => {
    try {
      return await handle(request)
    } catch (error) {
      const status =
        error instanceof Failure
          ? error.status
          : error instanceof ZodError
            ? 422
            : error instanceof SyntaxError
              ? 400
              : 500
      const message =
        error instanceof Failure
          ? error.message
          : error instanceof ZodError
            ? 'Проверьте поля: ' +
              error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', ')
            : 'Не удалось обработать запрос'
      return HttpResponse.json({ status, message }, { status })
    }
  }),
)
export const startMock = () =>
  worker.start({
    quiet: true,
    onUnhandledRequest: 'bypass',
    serviceWorker: { url: import.meta.env.BASE_URL + 'mockServiceWorker.js' },
  })
