import { z } from 'zod'
const required = z
  .string()
  .trim()
  .min(1, 'Заполните это поле')
  .max(180, 'Допустимо не более 180 символов')
const text = z.string().max(8000, 'Допустимо не более 8000 символов')
const email = z.union([z.literal(''), z.email('Проверьте адрес почты')])
const id = z.int().positive()
const date = z.iso.date()
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const duration = z.union([z.literal(45), z.literal(60), z.literal(90)])
export const levels = [
  'Не изучено',
  'Изучает',
  'Нужно повторить',
  'Понимает',
  'Уверенно владеет',
] as const
export const statuses = ['Запланирован', 'Завершён', 'Перенесён', 'Отменён'] as const
export const attendance = ['Присутствовал', 'Отсутствовал', 'Предупредил заранее'] as const
export const stages = ['В работе', 'На проверке', 'Выполнено', 'Просрочено'] as const
const mastery = z.enum(levels)
const contact = {
  first: required,
  last: required,
  email,
  phone: z.string().max(60, 'Допустимо не более 60 символов'),
}
export const student = z.strictObject({
  ...contact,
  subject: required,
  grade: required,
  status: required,
  about: text,
  goals: z.array(z.object({ title: required, done: z.boolean() })),
  notes: z.array(z.object({ date, body: text.trim().min(1) })),
  progress: z.array(
    z.object({ lessonId: id.optional(), date, topic: required, level: mastery, comment: text }),
  ),
})
export const lesson = z
  .strictObject({
    studentId: id,
    date,
    time,
    duration,
    topic: required,
    status: z.enum(statuses),
    attendance: z.enum(attendance).optional(),
    notes: text.optional(),
    covered: text.optional(),
    wentWell: text.optional(),
    revisit: text.optional(),
    plan: text.optional(),
    objective: text.optional(),
    materialId: id.optional(),
    activities: z.array(required).optional(),
    mastery: mastery.optional(),
    progressNote: text.optional(),
  })
  .refine((l) => l.status !== 'Завершён' || l.attendance, 'Отметьте посещаемость')
export const homework = z
  .strictObject({
    studentId: id,
    title: required,
    description: text,
    assigned: date,
    due: date,
    status: z.enum(stages),
    comment: text,
  })
  .refine((h) => h.due >= h.assigned, { message: 'Срок раньше даты выдачи', path: ['due'] })
export const material = z
  .strictObject({
    title: required,
    category: required,
    date,
    studentIds: z.array(id),
    type: z.enum(['Документ', 'Ссылка', 'Видео']),
    url: z.string().max(2048, 'Ссылка длиннее 2048 символов'),
    filename: z.string().max(255, 'Имя файла длиннее 255 символов'),
    file: z.string().max(27962100, 'Выберите файл до 20 МБ'),
    attachment: z
      .object({
        version: z.string().uuid(),
        size: z
          .int()
          .positive()
          .max(20 * 1024 * 1024),
      })
      .optional(),
  })
  .refine(
    (m) =>
      m.type === 'Документ'
        ? /^[^/\\]+\.(pdf|docx|png|jpe?g)$/i.test(m.filename) &&
          ((m.attachment && !m.file) ||
            /^data:(application\/(pdf|vnd.openxmlformats-officedocument.wordprocessingml.document)|image\/(png|jpeg));base64,[A-Za-z0-9+/]+=*$/.test(
              m.file,
            ))
        : !m.attachment && z.url({ protocol: /^https?$/ }).safeParse(m.url).success,
    'Добавьте файл или укажите ссылку http(s)',
  )
export const settings = z
  .strictObject({
    ...contact,
    name: required,
    about: text,
    photo: z
      .string()
      .max(2800000)
      .regex(/^(?:data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+=*)?$/),
    duration,
    start: time,
    end: time,
    weekends: z.boolean(),
    highlight: z.boolean(),
    remind: z.boolean(),
    review: z.boolean(),
    late: z.boolean(),
  })
  .refine((s) => s.start < s.end, 'Конец дня должен быть позже начала')
export const entities = { students: student, lessons: lesson, homework, materials: material }
export const session = z.object({
  userId: id,
  workspaces: z.array(
    z.object({
      id: z.string().regex(/^[a-z0-9-]+$/),
      name: required,
      role: z.enum(['owner', 'reader']),
    }),
  ),
})
export const login = z.object({ email: z.email(), password: z.string().min(1) })
export const finish = z.strictObject({ lesson, assignment: homework.optional() })
export const records = {
  students: student.safeExtend({ id }),
  lessons: lesson.safeExtend({ id }),
  homework: homework.safeExtend({ id }),
  materials: material.safeExtend({ id }),
}
export const workspace = z.object({
  students: z.array(records.students),
  lessons: z.array(records.lessons),
  homework: z.array(records.homework),
  materials: z.array(records.materials),
  settings,
})
export const mutation = z.object({
  changes: workspace.partial(),
  removed: z.object({ kind: z.enum(['students', 'lessons', 'homework', 'materials']), id }).optional(),
})
export type Mutation = z.infer<typeof mutation>
export type Workspace = z.infer<typeof workspace>
export type Entity = keyof typeof entities
export type Student = Workspace['students'][number]
export type Lesson = Workspace['lessons'][number]
export type Homework = Workspace['homework'][number]
export type Material = Workspace['materials'][number]
export type Settings = Workspace['settings']
export type Session = z.infer<typeof session>
export type Draft<K extends Entity> = z.infer<(typeof entities)[K]>
