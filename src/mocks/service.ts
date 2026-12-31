import { entities, finish, settings, workspace, type Entity, type Workspace } from '../shared/schema'
import { dayKey, currentStatus, fullName, compare, isUpcoming } from '../shared/domain'
export class Failure extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
export function collection(value: string): Entity {
  if (!Object.hasOwn(entities, value)) throw new Failure(404, 'Раздел не найден')
  return value as Entity
}
export function list(db: Workspace, key: Entity, q: URLSearchParams) {
  const page = Number(q.get('page') ?? 1),
    size = Number(q.get('size') ?? 20),
    sort = q.get('sort') ?? 'asc'
  if (
    (q.has('orderBy') && !['name', 'next'].includes(q.get('orderBy')!)) ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isInteger(size) ||
    size < 1 ||
    size > 100 ||
    !['asc', 'desc'].includes(sort)
  )
    throw new Failure(422, 'Проверьте параметры списка')
  const title = (x: Workspace[Entity][number]) =>
    'first' in x ? fullName(x) : 'topic' in x ? x.date + x.time + ' ' + x.topic : x.title
  const dates = new Map<number, string>()
  const now = new Date()
  if (key === 'students' && q.get('orderBy') === 'next')
    for (const l of [...db.lessons].sort(compare)) {
      if (isUpcoming(l, now) && !dates.has(l.studentId)) dates.set(l.studentId, l.date + l.time)
    }
  const rows = db[key]
    .filter(
      (x) =>
        (!q.get('subject') || ('subject' in x && q.get('subject') === x.subject)) &&
        title(x)
          .toLowerCase()
          .includes((q.get('q') || '').trim().toLowerCase()) &&
        (!q.get('studentId') ||
          ('studentId' in x
            ? x.studentId === Number(q.get('studentId'))
            : 'studentIds' in x && x.studentIds.includes(Number(q.get('studentId'))))) &&
        (!q.get('status') ||
          ('status' in x && ('due' in x ? currentStatus(x, dayKey()) : x.status) === q.get('status'))),
    )
    .sort(
      (a, b) =>
        ((dates.get(a.id) ?? 'Z').localeCompare(dates.get(b.id) ?? 'Z') ||
          title(a).localeCompare(title(b), 'ru')) * (sort === 'asc' ? 1 : -1),
    )
  return { items: rows.slice((page - 1) * size, page * size), total: rows.length, page, size }
}
export function change(
  db: Workspace,
  method: string,
  resource: string,
  id: number | undefined,
  input: unknown,
) {
  if (resource === 'settings' && method === 'PUT' && !id) {
    db.settings = settings.parse(input)
    return db
  }
  const complete = resource === 'finish' && method === 'POST'
  const key = collection(complete ? 'lessons' : resource)
  const rows: Workspace[Entity][number][] = db[key]
  const index = rows.findIndex((r) => r.id === id)
  if (id !== undefined && index < 0) throw new Failure(404, 'Запись не найдена')
  if (method === 'DELETE' && id) rows.splice(index, 1)
  else {
    if (!((method === 'PUT' && id) || (method === 'POST' && !id) || (complete && id)))
      throw new Failure(400, 'Недопустимый запрос')
    const result = complete ? finish.parse(input) : undefined
    const data = entities[key].parse(result ? result.lesson : input)
    if (result) {
      const { lesson: l, assignment } = result
      const s = db.students.find((s) => s.id === l.studentId)
      const old = db.lessons.find((o) => o.id === id)
      if (
        !s ||
        !old ||
        old.studentId !== l.studentId ||
        l.status !== 'Завершён' ||
        (assignment && assignment.studentId !== l.studentId)
      )
        throw new Failure(422, 'Проверьте ученика и статус занятия')
      if (l.attendance !== 'Присутствовал' && 'topic' in data) {
        data.covered = ''
        delete data.mastery
        delete data.progressNote
      }
      if (!l.mastery || l.attendance !== 'Присутствовал') {
        s.progress = s.progress.filter((entry) => entry.lessonId !== id)
      }
      if (assignment) db.homework.push({ ...assignment, id: Date.now() })
      if (
        l.attendance === 'Присутствовал' &&
        l.mastery &&
        (old.status !== 'Завершён' ||
          old.mastery !== l.mastery ||
          old.progressNote !== l.progressNote ||
          old.topic !== l.topic)
      ) {
        s.progress = s.progress.filter((entry) => entry.lessonId !== id)
        s.progress.unshift({
          lessonId: id,
          date: l.date,
          topic: l.topic,
          level: l.mastery,
          comment: l.progressNote || '',
        })
      }
    }
    const value = { ...data, id: id ?? Date.now() }
    if (index < 0) rows.push(value)
    else rows[index] = value
  }
  const hasStudent = (id: number) => db.students.some((x) => x.id === id)
  if (
    db.lessons.some(
      (l) =>
        !hasStudent(l.studentId) || (l.materialId && !db.materials.some((m) => m.id === l.materialId)),
    ) ||
    db.homework.some((h) => !hasStudent(h.studentId)) ||
    db.materials.some((m) => !m.studentIds.every(hasStudent))
  )
    throw new Failure(
      409,
      'Проверьте связи с учеником, уроками, заданиями и материалами. Сначала удалите связи.',
    )
  return workspace.parse(db)
}
