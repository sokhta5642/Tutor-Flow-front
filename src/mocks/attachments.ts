import { get, promisifyRequest, type UseStore } from 'idb-keyval'
import type { Material, Workspace } from '../shared/schema'
import { Failure } from './service'

// Keep the previous binary only for the short undo window, outside the reactive workspace.
const previous = new Map<string, Blob>()
const fileKey = (space: string, id: number) => 'file:' + space + ':' + id
function unpack(m: Material) {
  const [header, data] = m.file.split(',')
  const raw = atob(data)
  if (!raw.length || raw.length > 20 * 1024 * 1024) throw new Failure(422, 'Проверьте размер документа')
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  const blob = new Blob([bytes], { type: header.slice(5, -7) })
  m.attachment = { version: crypto.randomUUID(), size: blob.size }
  m.file = ''
  return blob
}
async function commit(store: UseStore, key: string, db: Workspace, files: Map<string, Blob | null>) {
  await store('readwrite', (os) => {
    os.put(db, key)
    for (const [id, file] of files) {
      if (file) os.put(file, id)
      else os.delete(id)
    }
    return promisifyRequest(os.transaction)
  })
}
export async function migrate(store: UseStore, key: string, db: Workspace) {
  const files = new Map<string, Blob>()
  for (const m of db.materials) if (m.file) files.set(fileKey(key, m.id), unpack(m))
  if (files.size) await commit(store, key, db, files)
}
export async function download(store: UseStore, key: string, m: Material) {
  const blob = await get<Blob>(fileKey(key, m.id), store)
  if (!blob || !m.attachment) throw new Failure(404, 'Документ не найден')
  return new Response(blob, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(m.filename),
      'Cache-Control': 'private, no-store',
    },
  })
}
export async function saveMaterial(
  store: UseStore,
  key: string,
  db: Workspace,
  old?: Material,
  current?: Material,
) {
  const id = fileKey(key, (old ?? current)!.id)
  const files = new Map<string, Blob | null>()
  if (current?.file) files.set(id, unpack(current))
  else if (current?.attachment) {
    if (current.attachment.version !== old?.attachment?.version) {
      const restored = previous.get(id + ':' + current.attachment.version)
      if (!restored) throw new Failure(409, 'Файл изменился. Обновите библиотеку.')
      files.set(id, restored)
    }
  } else if (old?.attachment) files.set(id, null)
  if (files.size && old?.attachment && current) {
    const blob = await get<Blob>(id, store)
    if (blob) {
      const version = id + ':' + old.attachment.version
      previous.set(version, blob)
      setTimeout(() => previous.delete(version), 15000)
    }
  }
  await commit(store, key, db, files)
}
