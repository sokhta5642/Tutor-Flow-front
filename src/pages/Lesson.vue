<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { useLessonTimer } from '../app/lessonTimer'
import { useRoute } from 'vue-router'
import { draft, useSpace, useUi } from '../app/workspace'
import { attendance, levels, homework as homeworkSchema, type Lesson } from '../shared/schema'
import { useDraft } from '../app/drafts'
import { conducted, longDate, shift, lessonStart, format } from '../shared/domain'
import MaterialLink from '../modules/MaterialLink.vue'
import LessonForm from '../modules/LessonForm.vue'
import Dialog from '../ui/Dialog.vue'
import Badge from '../ui/Badge.vue'
import Icon from '../ui/Icon.vue'
const { lessons, go, name, run, write, busy, today, error, db, homework, student, statusOf } =
  useSpace()
const id = Number(useRoute().params.id)
const ui = useUi()
const original = computed(() => lessons.value.find((l) => l.id === id))
const form = ref(original.value ? draft(original.value) : null)
const material = computed(() => db.value.materials.find((m) => m.id === form.value?.materialId))
const defaultDue = ref(shift(today.value, 7))
const edit = ref(false),
  title = ref(''),
  due = ref(defaultDue.value),
  description = ref('')
const hasHomework = computed(
  () => !!title.value || !!description.value.trim() || due.value !== defaultDue.value,
)
const homeworkBlock = ref<HTMLDetailsElement>()
const titleInput = ref<HTMLInputElement>()
const dueInput = ref<HTMLInputElement>()
const invalidField = ref<'title' | 'due'>()
const confirmation = ref(false)
const confirmReset = ref(false)
const confirmClearHomework = ref(false)
const absent = computed(() => form.value?.attendance && form.value.attendance !== 'Присутствовал')
function lessonData(l: NonNullable<typeof form.value>) {
  const data = { ...l }
  if (absent.value) {
    data.covered = ''
    delete data.mastery
    delete data.progressNote
  }
  return data
}
const saving = ref(false)
const marked = ref(false)
watch([title, due, description], () => (invalidField.value = undefined))
if (form.value) {
  form.value.attendance ??= 'Присутствовал'
  form.value.covered ??= form.value.topic
  form.value.plan ??= form.value.topic
  form.value.activities ??= []
}
const done = computed(() => original.value?.status === 'Завершён')
const previous = computed(() =>
  lessons.value
    .filter(
      (l) =>
        l.studentId === form.value?.studentId &&
        l.id !== id &&
        conducted(l) &&
        lessonStart(l) < lessonStart(form.value!),
    )
    .at(-1),
)
const tasks = computed(() =>
  homework.value.filter((h) => h.studentId === form.value?.studentId && h.status !== 'Выполнено'),
)
const automatic = computed(() => {
  const l = original.value
  if (!l || done.value || l.status === 'Отменён') return 'Итоги'
  const status = statusOf(l)
  return status === 'Нужны итоги' ? 'Итоги' : status === 'Идёт сейчас' ? 'Во время' : 'Подготовка'
})
const { start, elapsed, toggleTimer, resetTimer } = useLessonTimer(
  id,
  computed(() => !!original.value && !done.value && original.value.status !== 'Отменён'),
)
const override = ref(start.value || elapsed.value ? 'Во время' : '')
const mode = computed(() => override.value || automatic.value)
const parts = computed(() => {
  if (!write) return mode.value === 'Итоги' ? ['outcome', 'plan'] : ['plan', 'outcome']
  if (mode.value === 'Итоги') return ['outcome', 'notes', 'plan']
  if (mode.value === 'Во время') return ['notes', 'plan', 'outcome']
  return ['plan', 'notes', 'outcome']
})
const saveActions = computed(() => {
  const finish = { label: done.value ? 'Сохранить изменения' : 'Завершить урок', finish: true }
  const plan = { label: 'Сохранить без завершения', finish: false }
  if (done.value) return [finish]
  // При смене режима по таймеру кнопки должны оставаться на своих местах.
  return [plan, finish]
})
const planOpen = ref(mode.value !== 'Итоги'),
  notesOpen = ref(mode.value === 'Во время')
watch(mode, (m) => {
  planOpen.value = m !== 'Итоги'
  notesOpen.value = m === 'Во время'
})
const timerLabel = computed(
  () =>
    String(Math.floor(elapsed.value / 60)).padStart(2, '0') +
    ':' +
    String(elapsed.value % 60).padStart(2, '0'),
)
function schedule(l: Lesson) {
  return { date: l.date, time: l.time, topic: l.topic, duration: l.duration, status: l.status }
}
const {
  status: localStatus,
  discard,
  persist,
} = useDraft(
  'lesson.' + id,
  () => ({
    lesson: form.value,
    title: title.value,
    due: due.value,
    defaultDue: defaultDue.value,
    description: description.value,
    marked: marked.value,
  }),
  (d) => {
    if (!d.lesson || !original.value || d.lesson.studentId !== original.value.studentId) return
    form.value = { ...d.lesson, ...schedule(original.value) }
    defaultDue.value = d.defaultDue ?? defaultDue.value
    marked.value = d.marked ?? false
    title.value = d.title
    due.value = d.due
    description.value = d.description
  },
  () => original.value,
  // Перенос в календаре не должен стирать записи, сделанные во время урока.
  {
    compatible: (base) => {
      const current = original.value
      if (!current || !base || typeof base !== 'object' || !('status' in base)) return false
      if ((base.status === 'Завершён') !== done.value) return false
      return JSON.stringify({ ...base, ...schedule(current) }) === JSON.stringify(current)
    },
  },
)
function clearHomework() {
  confirmClearHomework.value = false
  title.value = ''
  defaultDue.value = shift(today.value, 7)
  due.value = defaultDue.value
  description.value = ''
  invalidField.value = undefined
}
function resetDraft() {
  if (!original.value) return
  const l = draft(original.value)
  form.value = {
    ...l,
    attendance: l.attendance ?? 'Присутствовал',
    covered: l.covered ?? l.topic,
    plan: l.plan ?? l.topic,
    activities: l.activities ?? [],
  }
  clearHomework()
  marked.value = false
  error.value = ''
  discard()
}
watch(original, (l, old) => {
  if (!l || !old || !form.value) return
  if (
    l.status !== old.status ||
    l.date !== old.date ||
    l.time !== old.time ||
    l.duration !== old.duration
  )
    override.value = ''
  if (!localStatus.value) {
    resetDraft()
    return
  }
  Object.assign(form.value, schedule(l))
})
async function showHomeworkError(field: 'title' | 'due') {
  invalidField.value = field
  if (homeworkBlock.value) homeworkBlock.value.open = true
  await nextTick()
  const input = field === 'title' ? titleInput.value : dueInput.value
  input?.focus({ preventScroll: true })
  input?.scrollIntoView({ block: 'center' })
}
async function save(finish: boolean, confirmed = false) {
  const l = form.value
  if (!l || !write || busy.value || saving.value || l.status === 'Отменён') return
  error.value = ''
  if (!finish) {
    const plan = lessonData(l)
    // Предвыбранное значение не является отметкой посещения будущего занятия.
    if (!marked.value && !original.value?.attendance && l.attendance === 'Присутствовал')
      delete plan.attendance
    saving.value = true
    const saved = await run((c) => c.save('lessons', plan, id), 'Урок сохранён без завершения')
    saving.value = false
    if (saved) {
      if (!hasHomework.value) discard()
      else if (persist()) ui.toast += '. Задание осталось в черновике на устройстве'
      else
        error.value = 'Задание не сохранено на устройстве. Скопируйте текст перед уходом со страницы.'
    }
    return
  }
  const result = hasHomework.value
    ? homeworkSchema.safeParse({
        studentId: l.studentId,
        title: title.value,
        due: due.value,
        description: description.value,
        status: 'В работе',
        assigned: today.value,
        comment: '',
      })
    : undefined
  if (result && !result.success) {
    return showHomeworkError(!title.value.trim() ? 'title' : 'due')
  }
  const future = lessonStart(l) > Date.now()
  if (!done.value && !confirmed && (future || (!marked.value && !original.value?.attendance))) {
    confirmation.value = true
    return
  }
  confirmation.value = false
  saving.value = true
  const action = done.value ? 'Изменения сохранены' : 'Урок завершён'
  const saved = await run(
    (c) => c.finish(id, { lesson: { ...lessonData(l), status: 'Завершён' }, assignment: result?.data }),
    result ? action + '. Домашнее задание создано' : action,
  )
  saving.value = false
  if (saved) {
    resetTimer()
    discard()
    go('student', l.studentId)
  }
}
</script>
<template>
  <div class="lesson-links flex items-center justify-between gap-2 mb-3">
    <button class="back-link" @click="go('lessons')">‹ Все уроки</button>
    <button v-if="form && write" class="back-link change-time" @click="edit = true">
      <Icon name="calendar" :size="17" />
      Изменить расписание
    </button>
  </div>
  <template v-if="form && original">
    <div class="mb-4 border-b border-[var(--border)] pb-2">
      <div>
        <div class="mb-2 flex flex-wrap items-center gap-2 text-[var(--sub)]">
          <Badge :label="statusOf(original)" />
          {{ longDate(form.date) }} · {{ form.time }} · {{ form.duration }} мин
        </div>
        <h1 class="text-2xl font-extrabold tracking-tight">{{ form.topic }}</h1>
        <button
          class="mt-2 flex min-h-11 items-center gap-2 font-bold text-[var(--accent-ink)]"
          @click="go('student', form.studentId)"
        >
          {{ name(form.studentId) }}
          <Icon name="arrow" />
        </button>
      </div>
    </div>
    <div v-if="!done && form.status !== 'Отменён'" class="lesson-modes segmented mb-4">
      <button
        v-for="m in ['Подготовка', 'Во время', 'Итоги']"
        :key="m"
        type="button"
        :aria-pressed="mode === m"
        :class="{ active: mode === m }"
        @click="override = m"
      >
        {{ m }}
      </button>
    </div>
    <section v-if="mode === 'Подготовка'" class="card preparation">
      <h2>Перед занятием</h2>
      <p v-if="previous">
        В прошлый раз · {{ format(previous.date) }} — {{ previous.covered || previous.topic }}
      </p>
      <p v-if="previous?.revisit">Повторить · {{ previous.revisit }}</p>
      <p v-if="!previous">Первое занятие с учеником</p>
      <button
        v-for="h in tasks"
        :key="h.id"
        class="min-h-11 text-left"
        @click="go('homework', undefined, { edit: String(h.id) })"
      >
        {{ h.title }} · {{ h.status }}&nbsp;›
      </button>
      <p v-if="student(form.studentId)?.goals.some((g) => !g.done)">
        Цель · {{ student(form.studentId)?.goals.find((g) => !g.done)?.title }}
      </p>
    </section>
    <section v-if="mode === 'Во время'" class="card preparation">
      <div class="flex flex-wrap gap-3 items-center">
        <Icon name="clock" />
        <strong role="timer" aria-label="Время занятия" class="tabular-nums text-xl">
          {{ timerLabel }}
        </strong>
        / {{ form.duration }} мин
        <button class="btn secondary" @click="toggleTimer">
          {{ start ? 'Пауза' : elapsed ? 'Продолжить' : 'Запустить таймер' }}
        </button>
        <button v-if="elapsed" class="btn secondary" @click="resetTimer">Сбросить</button>
      </div>
      <p v-if="form.objective">{{ form.objective }}</p>
    </section>
    <div v-if="material" class="card flex flex-wrap items-center px-4 py-1 gap-x-3 mb-4">
      <Icon name="folder" :size="17" />
      <span class="text-[var(--sub)]">
        {{ material.type === 'Документ' ? 'Скачать материал' : 'Открыть материал' }}
      </span>
      <MaterialLink :key="material.id" :material="material" />
    </div>
    <div class="lesson-work grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <form id="outcome" class="card min-w-0" @submit.prevent="!done && save(false)">
        <fieldset class="parts" :disabled="!write || busy || form.status === 'Отменён'">
          <template v-for="part in parts" :key="part">
            <section v-if="part === 'outcome'" class="space-y-4 p-4 sm:p-5">
              <h2 class="text-base font-extrabold">Итоги урока</h2>
              <fieldset>
                <legend class="mb-2 font-bold">Посещаемость</legend>
                <div class="attendance-options grid gap-2">
                  <label
                    v-for="a in attendance"
                    :key="a"
                    class="flex items-center gap-2 rounded-lg border p-3"
                    :class="
                      form.attendance === a
                        ? 'bg-[var(--tint)] border-[var(--accent-ink)]'
                        : 'border-[var(--border)]'
                    "
                  >
                    <input
                      v-model="form.attendance"
                      type="radio"
                      name="attendance"
                      :value="a"
                      @change="marked = true"
                    />
                    {{ a }}
                  </label>
                  <button v-if="!done" type="button" class="btn secondary" @click="edit = true">
                    Перенести
                  </button>
                </div>
              </fieldset>
              <p v-if="absent" class="px-5 py-3 text-[var(--sub)]" role="status">
                При сохранении пропуска тема и оценка освоения не попадут в прогресс. Урок останется в
                истории.
              </p>
              <div class="form-grid">
                <label v-if="!absent" class="full">
                  Пройденные темы
                  <input maxlength="8000" v-model="form.covered" />
                </label>
                <label>
                  Что получилось
                  <textarea maxlength="8000" v-model="form.wentWell" rows="2" />
                </label>
                <label>
                  Что повторить
                  <textarea maxlength="8000" v-model="form.revisit" rows="2" />
                </label>
              </div>
            </section>
            <details v-else-if="part === 'notes'" class="quick-notes" :open="notesOpen">
              <summary>
                Личные заметки
                <small>Скрыты в режиме «Только просмотр»</small>
              </summary>
              <div class="form-grid">
                <label class="full">
                  Наблюдения
                  <textarea maxlength="8000" v-model="form.notes" rows="3" />
                </label>
              </div>
            </details>
            <details v-else class="plan" :open="planOpen">
              <summary>
                План и материалы
                <small>Темы, цели и подготовка</small>
              </summary>
              <div class="form-grid">
                <label>
                  Планируемые темы
                  <input maxlength="8000" v-model="form.plan" />
                </label>
                <label>
                  Цель урока
                  <input maxlength="8000" v-model="form.objective" />
                </label>
                <label class="full">
                  Материал из библиотеки
                  <select v-model="form.materialId">
                    <option :value="undefined">Не выбран</option>
                    <option v-for="m in db.materials" :key="m.id" :value="m.id">{{ m.title }}</option>
                  </select>
                </label>
              </div>
              <div class="activities flex flex-wrap gap-x-4 px-5 pb-4">
                <label
                  v-for="a in ['Проверить домашнее задание', 'Повторить теорию', 'Разобрать задачи']"
                  :key="a"
                >
                  <input v-model="form.activities" type="checkbox" :value="a" />
                  {{ a }}
                </label>
              </div>
            </details>
          </template>
          <details ref="homeworkBlock">
            <summary>
              Домашнее задание
              <small>
                {{
                  hasHomework
                    ? 'Черновик задания · ' +
                      (title || 'Без названия') +
                      '. Будет создано при сохранении итогов.'
                    : 'Новое задание будет выдано при сохранении итогов'
                }}
              </small>
            </summary>
            <div class="form-grid">
              <label>
                Название
                <input
                  ref="titleInput"
                  v-model.trim="title"
                  maxlength="180"
                  :aria-invalid="invalidField === 'title'"
                  :aria-describedby="invalidField === 'title' ? 'title-error' : undefined"
                />
                <span
                  v-if="invalidField === 'title'"
                  id="title-error"
                  role="alert"
                  class="text-red-800"
                >
                  Укажите название задания или очистите его поля.
                </span>
              </label>
              <label>
                Срок выполнения
                <input
                  ref="dueInput"
                  v-model="due"
                  type="date"
                  :aria-invalid="invalidField === 'due'"
                  :aria-describedby="invalidField === 'due' ? 'due-error' : undefined"
                />
                <span v-if="invalidField === 'due'" id="due-error" role="alert" class="text-red-800">
                  {{
                    due
                      ? 'Срок раньше даты выдачи. Выберите сегодня или более позднюю дату.'
                      : 'Укажите срок выполнения.'
                  }}
                </span>
              </label>
              <label class="full">
                Описание
                <textarea v-model="description" maxlength="8000" />
              </label>
              <button
                v-if="hasHomework"
                type="button"
                class="underline min-h-11"
                @click="confirmClearHomework = true"
              >
                Очистить задание
              </button>
            </div>
          </details>
          <details v-if="!absent">
            <summary>
              Прогресс по теме
              <small>{{ form.mastery || form.topic }}</small>
            </summary>
            <div class="form-grid">
              <label>
                Уровень освоения
                <select v-model="form.mastery">
                  <option :value="undefined">Без отметки</option>
                  <option v-for="a in levels" :key="a">{{ a }}</option>
                </select>
              </label>
              <label>
                Комментарий
                <textarea maxlength="8000" v-model="form.progressNote" />
              </label>
            </div>
          </details>
        </fieldset>
      </form>
      <aside
        v-if="write && form.status !== 'Отменён'"
        class="save-lesson sticky bottom-0 z-10 rounded-lg border border-[var(--border)] bg-white p-3 lg:top-22 lg:bottom-auto lg:p-4"
      >
        <h2 class="hidden text-base font-extrabold lg:block">Сохранение урока</h2>
        <p class="my-3 hidden text-[var(--sub)] lg:block">
          {{
            done
              ? 'Результаты доступны в истории ученика.'
              : 'План, заметки и итоги можно сохранить сейчас. Задание будет выдано при завершении урока.'
          }}
        </p>
        <div v-if="localStatus" class="flex items-center justify-between flex-wrap text-xs gap-1">
          <span role="status">{{ localStatus }}</span>
          <button class="underline min-h-11" :disabled="busy" @click="confirmReset = true">
            Сбросить черновик
          </button>
        </div>
        <p v-if="error && !edit" role="alert" class="mb-2 text-red-800">{{ error }}</p>
        <div class="flex gap-2 lg:flex-col">
          <button
            v-for="action in saveActions"
            :key="action.label"
            class="btn w-full h-auto whitespace-normal py-2"
            :type="action.finish ? 'button' : 'submit'"
            :form="action.finish ? undefined : 'outcome'"
            :class="action.finish === (done || mode === 'Итоги') ? 'primary' : 'secondary'"
            :disabled="busy"
            @click="action.finish && save(true)"
          >
            {{ action.label }}
          </button>
        </div>
      </aside>
    </div>
    <LessonForm v-if="edit" :lesson="original" @close="edit = false" />
    <Dialog v-if="confirmClearHomework" title="Очистить задание?" @close="confirmClearHomework = false">
      <p>Название и описание исчезнут, срок выполнения сбросится. Записи урока останутся.</p>
      <div class="modal-actions flex-wrap">
        <button class="btn secondary" @click="confirmClearHomework = false">Оставить задание</button>
        <button class="btn destructive" @click="clearHomework">Очистить задание</button>
      </div>
    </Dialog>
    <Dialog v-if="confirmReset" title="Сбросить черновик урока?" @close="confirmReset = false">
      <p>
        Несохранённые изменения плана, итогов, заметок и домашнего задания будут удалены. Сохранённые
        данные урока останутся.
      </p>
      <div class="modal-actions flex-wrap">
        <button class="btn secondary" @click="confirmReset = false">Оставить черновик</button>
        <button
          class="btn destructive"
          @click="
            () => {
              resetDraft()
              confirmReset = false
            }
          "
        >
          Удалить черновик
        </button>
      </div>
    </Dialog>
    <Dialog
      v-if="confirmation"
      :title="lessonStart(form) > Date.now() ? 'Завершить будущий урок?' : 'Подтвердите посещение'"
      :busy="saving"
      @close="confirmation = false"
    >
      <p>{{ name(form.studentId) }} · {{ longDate(form.date) }}, {{ form.time }}</p>
      <p class="mt-2">
        {{ lessonStart(form) > Date.now() ? 'Урок ещё не начался.' : 'Посещение не отмечено вручную.' }}
        В историю попадёт отметка «{{ form.attendance }}».{{
          hasHomework ? ' Задание будет создано сразу.' : ''
        }}
        Вернуть урок в работу нельзя.
      </p>
      <div class="modal-actions flex-wrap">
        <button class="btn secondary" :disabled="saving" @click="confirmation = false">
          Вернуться
        </button>
        <button class="btn primary" :disabled="busy" @click="save(true, true)">
          Подтвердить завершение
        </button>
      </div>
    </Dialog>
  </template>
  <p v-else class="empty-state">Урок не найден</p>
</template>
<style scoped>
.lesson-links .back-link {
  margin-bottom: 0;
  display: flex;
  align-items: center;
  gap: 6px;
}
.parts > :not(:first-child) {
  border-top: 1px solid var(--border);
}
summary {
  padding: 16px 20px;
  cursor: pointer;
  font-weight: 700;
}
small {
  display: block;
  color: var(--sub);
  font-size: 14px;
  font-weight: 400;
}
details .form-grid {
  padding: 0 20px 20px;
}
.parts {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.activities label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}
#outcome {
  container-type: inline-size;
}
@container (min-width: 380px) {
  .attendance-options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container (min-width: 800px) {
  .attendance-options {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.preparation {
  padding: 16px 20px;
  margin-bottom: 16px;
  display: grid;
  gap: 6px;
  color: var(--sub);
}
.preparation h2,
.preparation button {
  font-weight: 800;
  color: var(--accent-ink);
}
.lesson-modes {
  width: fit-content;
  max-width: 100%;
}
.lesson-modes button {
  flex: 1;
  white-space: nowrap;
}
@media (max-width: 620px) {
  h1 {
    font-size: clamp(22px, 1.5rem, 32px);
  }
  .lesson-links .back-link {
    font-size: 13px;
  }
  .lesson-work:has(.save-lesson) {
    padding-bottom: 64px;
    animation: none;
  }
  .lesson-work .save-lesson {
    position: fixed;
    inset: auto 0 0;
    padding: 8px 12px calc(8px + env(safe-area-inset-bottom));
    border-radius: 0;
    max-height: 40dvh;
    overflow: auto;
    box-shadow: var(--shadow-dock);
  }
  .save-lesson .btn,
  .lesson-modes button {
    padding-inline: 6px;
    font-size: 13px;
  }
  .lesson-modes {
    width: 100%;
  }
  .preparation {
    padding: 13px;
  }
}
@media (max-height: 440px) {
  .lesson-work .save-lesson {
    position: static;
    max-height: none;
  }
}
</style>
