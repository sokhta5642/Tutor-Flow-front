import type { Student, Lesson, Homework, Settings } from './schema'
export const fullName = (s: Pick<Student, 'first' | 'last'>) => s.first + ' ' + s.last
export const initials = (s: Pick<Student, 'first' | 'last'>) =>
  (s.first.slice(0, 1) + s.last.slice(0, 1)).toUpperCase()
export const dayKey = (d = new Date()) =>
  [
    String(d.getFullYear()).padStart(4, '0'),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
export const fromKey = (key: string) => new Date(key + 'T12:00:00')
export function shift(key: string, n: number) {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}
const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })
export const format = (key: string, opts?: Intl.DateTimeFormatOptions) =>
  opts ? fromKey(key).toLocaleDateString('ru-RU', opts) : shortDate.format(fromKey(key))
export const longDate = (key: string) => format(key, { day: 'numeric', month: 'long', year: 'numeric' })
export function reportingPeriod(today: string, weeks: number) {
  const first = shift(today, 1 - weeks * 7)
  return (date: string) => date >= first && date <= today
}
export const compare = (a: Lesson, b: Lesson) => (a.date + a.time).localeCompare(b.date + b.time)
export function lessonStart(l: Pick<Lesson, 'date' | 'time'>) {
  return new Date(l.date + 'T' + l.time).getTime()
}
export function clockTime(timestamp: number) {
  return new Date(timestamp).toTimeString().slice(0, 5)
}
export function conflict(a: Pick<Lesson, 'date' | 'time' | 'duration' | 'status'>, b: Lesson) {
  if (a.status === 'Отменён' || b.status === 'Отменён') return false
  return (
    lessonStart(a) < lessonStart(b) + b.duration * 60000 &&
    lessonStart(b) < lessonStart(a) + a.duration * 60000
  )
}
export const planned = (l: Lesson) => l.status === 'Запланирован' || l.status === 'Перенесён'
// Временные состояния предназначены только для отображения. В API остаётся исходный статус.
export function lessonStatus(l: Lesson, now: Date) {
  if (!planned(l)) return l.status
  const elapsed = now.getTime() - lessonStart(l)
  if (elapsed < 0) return l.status
  return elapsed < l.duration * 60000 ? 'Идёт сейчас' : 'Нужны итоги'
}
export function isUpcoming(l: Lesson, now: Date) {
  const status = lessonStatus(l, now)
  return status === 'Запланирован' || status === 'Перенесён'
}
export const currentStatus = (h: Homework, today: string): Homework['status'] =>
  h.status === 'В работе' || h.status === 'Просрочено'
    ? h.due < today
      ? 'Просрочено'
      : 'В работе'
    : h.status

export const conducted = (l: Lesson) => l.status === 'Завершён' && l.attendance === 'Присутствовал'

export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
export const stamp = (t: number) =>
  String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')

// Включаем вчерашние занятия, которые могли закончиться после полуночи.
export function scheduleIndex(items: Lesson[]) {
  const map = new Map<string, Lesson[]>()
  for (const lesson of items) {
    if (!map.has(lesson.date)) map.set(lesson.date, [])
    map.get(lesson.date)!.push(lesson)
  }
  return map
}
export function availability(settings: Settings, lessons: Lesson[], now: Date) {
  const byDay = scheduleIndex(lessons)
  const today = dayKey(now)
  const start = minutes(settings.start),
    end = minutes(settings.end)
  const duration = settings.duration
  function available(date: string, t: number) {
    if (date < today || t < start || t + duration > end) return false
    const slot = { date, time: stamp(t), duration, status: 'Запланирован' as const }
    const timestamp = lessonStart(slot)
    if (timestamp <= now.getTime() || clockTime(timestamp) !== slot.time) return false
    return ![date, shift(date, -1)].some((day) => byDay.get(day)?.some((l) => conflict(slot, l)))
  }
  function freeTimes(date: string) {
    const times: number[] = []
    for (let t = start; t + duration <= end;) {
      if (available(date, t)) {
        times.push(t)
        t += duration
      } else t += 15
    }
    return times
  }
  function suggest(from = today) {
    if (start + duration > end) return
    let date = from < today ? today : from
    // Каждое занятие занимает не больше двух дат. Запас учитывает выходные.
    for (let i = 0; i < lessons.length * 4 + 14; i++, date = shift(date, 1)) {
      if (!settings.weekends && [0, 6].includes(fromKey(date).getDay())) continue
      const first = freeTimes(date)[0]
      if (first !== undefined) return { date, time: stamp(first) }
    }
  }
  return { available, freeTimes, suggest }
}
export const tone = (s: string) =>
  [
    'Завершён',
    'Выполнено',
    'Активен',
    'Идёт сейчас',
    'Стабильный прогресс',
    'Уверенно владеет',
    'Присутствовал',
  ].includes(s)
    ? 'green'
    : ['Просрочено', 'Отменён', 'Отсутствовал'].includes(s)
      ? 'red'
      : [
            'Нужны итоги',
            'Перенесён',
            'На проверке',
            'Требует внимания',
            'Нужно повторение',
            'Нужно повторить',
            'Предупредил заранее',
          ].includes(s)
        ? 'amber'
        : 'blue'
export function attendanceRate(lessons: Lesson[]) {
  const marked = lessons.filter((l) => l.status === 'Завершён' && l.attendance)
  const present = marked.filter((l) => l.attendance === 'Присутствовал').length
  return {
    marked: marked.length,
    present,
    rate: marked.length ? Math.round((present * 100) / marked.length) + '%' : '—',
  }
}
export function calendarDays(key: string, view: string, weekends: boolean) {
  if (view === 'День') return [key]
  const month = view === 'Месяц',
    start = month ? key.slice(0, 8) + '01' : key,
    d = fromKey(start)
  const offset = (d.getDay() + 6) % 7
  const count = month
    ? 7 * Math.ceil((offset + new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()) / 7)
    : 7
  return Array.from({ length: count }, (_, i) => shift(start, i - offset)).filter(
    (_, i) => weekends || i % 7 < 5,
  )
}
