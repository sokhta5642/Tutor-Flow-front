import type { components, paths } from './generated'
import { base } from './config'
import { session, workspace, mutation, type Workspace, type Entity, type Draft } from './schema'
export type StudentParams = NonNullable<
  paths['/workspaces/{workspace}/students']['get']['parameters']['query']
>
type DTO = components['schemas']
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
async function request(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(base + path, {
      method,
      signal,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(0, 'Не удалось связаться с сервером. Проверьте подключение.')
  }
  if (response.status === 204) return
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const failure = new ApiError(
      response.status,
      data?.message || 'Ошибка сервера (' + response.status + ')',
    )
    if (response.status === 401 && path !== '/session')
      window.dispatchEvent(new Event('session-expired'))
    throw failure
  }
  return data
}
export const api = {
  async session(signal?: AbortSignal) {
    return session.parse(await request('/session', 'GET', undefined, signal))
  },
  async login(data: DTO['login']) {
    return session.parse(await request('/session', 'POST', data))
  },
  logout: () => request('/session', 'DELETE'),
  space(id: string, snapshot?: () => Workspace) {
    const root = '/workspaces/' + encodeURIComponent(id)
    async function write(path: string, method: string, body?: unknown) {
      const response = await request(root + '/' + path, method, body)
      if (!response || typeof response !== 'object' || !('changes' in response))
        return workspace.parse(response)
      const { changes, removed } = mutation.parse(response)
      if (!snapshot) return workspace.parse(await request(root))
      const next = { ...snapshot() }
      function merge<K extends Entity>(kind: K) {
        const edits = changes[kind]
        if (!edits && removed?.kind !== kind) return
        const rows = new Map(next[kind].map((row) => [row.id, row]))
        if (removed?.kind === kind) rows.delete(removed.id)
        edits?.forEach((row) => rows.set(row.id, row))
        next[kind] = [...rows.values()] as Workspace[K]
      }
      merge('students')
      merge('lessons')
      merge('homework')
      merge('materials')
      if (changes.settings) next.settings = changes.settings
      return next
    }
    return {
      fileUrl: (id: number) => base + root + '/materials/' + id + '/file',
      async students(params: StudentParams, signal: AbortSignal) {
        const query = new URLSearchParams()
        for (const [key, value] of Object.entries(params))
          if (value !== undefined && value !== '') query.set(key, String(value))
        const response = (await request(
          root + '/students?' + query,
          'GET',
          undefined,
          signal,
        )) as DTO['studentsList']
        return { ...response, items: workspace.shape.students.parse(response.items) }
      },
      read: async (signal?: AbortSignal) =>
        workspace.parse(await request(root, 'GET', undefined, signal)),
      save: <K extends Entity>(kind: K, data: Draft<K>, id?: number) =>
        write(kind + (id ? '/' + id : ''), id ? 'PUT' : 'POST', data),
      remove: (kind: Entity, id: number) => write(kind + '/' + id, 'DELETE'),
      finish: (id: number, data: DTO['finish']) => write('lessons/' + id + '/finish', 'POST', data),
      settings: (data: DTO['settings']) => write('settings', 'PUT', data),
    }
  },
}
export const message = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Не удалось обработать данные. Проверьте формат ответа сервера.'
