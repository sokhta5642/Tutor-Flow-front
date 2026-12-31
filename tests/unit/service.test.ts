import { describe, it, expect } from 'vitest'
import { seed } from '../../src/mocks/seed'
import { change, list } from '../../src/mocks/service'
import {
  availability,
  conducted,
  calendarDays,
  shift,
  attendanceRate,
  reportingPeriod,
  currentStatus,
  lessonStatus,
  isUpcoming,
  conflict,
} from '../../src/shared/domain'
import { homework, material } from '../../src/shared/schema'
describe('Расписание и задания', () => {
  it('учитывает уроки и выданные задания за 28 или 56 дней, включая сегодня', () => {
    const dates = ['2026-11-30', '2026-12-01', '2026-12-28', '2026-12-29', '2027-01-25', '2027-01-26']
    expect(dates.filter(reportingPeriod('2027-01-25', 4))).toEqual(['2026-12-29', '2027-01-25'])
    expect(dates.filter(reportingPeriod('2027-01-25', 8))).toEqual(dates.slice(1, 5))
  })
  it('считает текущее состояние по точным границам урока, включая смену дня', () => {
    const lesson = {
      ...seed('main').lessons[0],
      date: '2026-12-31',
      time: '23:30',
      status: 'Перенесён' as const,
    }
    const before = new Date('2026-12-31T23:29:59')
    const start = new Date('2026-12-31T23:30:00')
    const end = new Date('2027-01-01T00:30:00')
    expect(lessonStatus(lesson, before)).toBe('Перенесён')
    expect(isUpcoming(lesson, before)).toBe(true)
    expect(isUpcoming(lesson, start)).toBe(false)
    expect(lessonStatus(lesson, start)).toBe('Идёт сейчас')
    expect(lessonStatus(lesson, new Date(end.getTime() - 1))).toBe('Идёт сейчас')
    expect(lessonStatus(lesson, end)).toBe('Нужны итоги')
    for (const status of ['Завершён', 'Отменён'] as const) {
      expect(lessonStatus({ ...lesson, status }, start)).toBe(status)
      expect(isUpcoming({ ...lesson, status }, before)).toBe(false)
    }
  })
  it('различает пересечение, отмену и стык двух занятий', () => {
    const lesson = seed('main').lessons[0]
    expect(conflict({ ...lesson, time: '14:00' }, lesson)).toBe(false)
    expect(conflict({ ...lesson, time: '16:00' }, lesson)).toBe(false)
    expect(conflict({ ...lesson, time: '15:59' }, lesson)).toBe(true)
    expect(conflict({ ...lesson, status: 'Отменён' }, lesson)).toBe(false)
    expect(conflict(lesson, { ...lesson, status: 'Отменён' })).toBe(false)
  })
  it('не теряет дни в високосном году и на границе года', () => {
    expect(shift('2024-02-28', 1)).toBe('2024-02-29')
    expect(calendarDays('2025-01-01', 'Неделя', true)[0]).toBe('2024-12-30')
    expect(calendarDays('2025-01-01', 'Месяц', false)).toHaveLength(25)
  })
  it('проверяет срок и просрочку', () => {
    const h = seed('main').homework[1]
    expect(homework.safeParse({ ...h, due: '2020-01-01' }).success).toBe(false)
    expect(currentStatus(h, h.due)).toBe('В работе')
    expect(currentStatus({ ...h, status: 'Просрочено' }, shift(h.due, -1))).toBe('В работе')
    expect(currentStatus({ ...h, status: 'На проверке' }, shift(h.due, 1))).toBe('На проверке')
    expect(currentStatus(h, shift(h.due, 1))).toBe('Просрочено')
  })
  it('отклоняет небезопасную ссылку', () =>
    expect(
      material.safeParse({ ...seed('main').materials[0], url: 'javascript:alert(1)' }).success,
    ).toBe(false))
  it('завершает урок вместе с выдачей задания и прогрессом', () => {
    const db = seed('main')
    const { id, ...l } = db.lessons[0],
      { id: _id, ...assignment } = db.homework[0]
    const result = change(db, 'POST', 'finish', id, {
      lesson: { ...l, attendance: 'Присутствовал', status: 'Завершён', mastery: 'Изучает' },
      assignment,
    })
    expect(result.homework).toHaveLength(6)
    expect(result.students[0].progress[0].level).toBe('Изучает')
    expect(attendanceRate(result.lessons).rate).toBe('100%')
    const corrected = change(result, 'POST', 'finish', id, {
      lesson: { ...l, attendance: 'Отсутствовал', status: 'Завершён' },
    })
    expect(corrected.students[0].progress).toEqual(seed('main').students[0].progress)
    expect(attendanceRate(corrected.lessons).rate).toBe('67%')
    expect(corrected.lessons.filter(conducted)).toHaveLength(2)
  })
  it('исключает пропуски из прогресса даже при переданном уровне', () => {
    const db = seed('main')
    const { id, ...l } = db.lessons[0]
    const result = change(db, 'POST', 'finish', id, {
      lesson: { ...l, attendance: 'Предупредил заранее', status: 'Завершён', mastery: 'Изучает' },
    })
    expect(result.students[0].progress).toEqual(seed('main').students[0].progress)
    expect(result.lessons[0].mastery).toBeUndefined()
    expect(result.lessons.filter(conducted)).toHaveLength(2)
  })
  it('подбирает будущее окно с учётом полуночи, выходных и длительности', () => {
    const { settings, lessons } = seed('main')
    const now = new Date('2026-12-31T23:15:00')
    const busy = { ...lessons[0], date: '2026-12-31', time: '23:45' }
    expect(availability({ ...settings, start: '00:00' }, [busy], now).suggest()).toEqual({
      date: '2027-01-01',
      time: '00:45',
    })
    expect(availability({ ...settings, weekends: false }, [], now).suggest('2027-01-02')).toEqual({
      date: '2027-01-04',
      time: '14:00',
    })
    expect(availability({ ...settings, end: '14:45' }, [], now).suggest()).toBeUndefined()
  })
  it('запрещает удалять ученика со связями', () =>
    expect(() => change(seed('main'), 'DELETE', 'students', 1, null)).toThrow(/связи/))
  it('ищет, сортирует и разбивает выборку', () => {
    const result = list(seed('main'), 'students', new URLSearchParams('q=ов&sort=desc&page=2&size=1'))
    expect(result.total).toBeGreaterThan(1)
    expect(result.items).toHaveLength(1)
  })
})
