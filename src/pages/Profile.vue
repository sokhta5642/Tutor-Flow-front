<script setup lang="ts">
import { computed, ref, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { draft, useSpace, useFilter } from '../app/workspace'
import { conducted, attendanceRate, format, fullName, initials, longDate } from '../shared/domain'
import { attendance, levels, type Student } from '../shared/schema'
import LearningSummary from '../modules/LearningSummary.vue'
import { useDraft } from '../app/drafts'
import { usePin } from '../app/pins'
import LessonForm from '../modules/LessonForm.vue'
import StudentForm from '../modules/StudentForm.vue'
import LessonList from '../modules/LessonList.vue'
import StatusFilter from '../ui/StatusFilter.vue'
import Dialog from '../ui/Dialog.vue'
import Panel from '../ui/Panel.vue'
import Badge from '../ui/Badge.vue'
import Icon from '../ui/Icon.vue'
import Materials from './Materials.vue'
const route = useRoute()
const router = useRouter()
const id = Number(route.params.id)
const { student, go, error, write, busy, run, today, statusOf, lessons, homework } = useSpace()
const s = computed(() => student(id))
const analyticsStudent = useFilter<number>('analytics.student', 0)
function showAnalytics() {
  analyticsStudent.value = id
  go('analytics')
}
const studentLessons = computed(() => lessons.value.filter((l) => l.studentId === id))
const upcoming = computed(() =>
  studentLessons.value.filter((l) => ['Запланирован', 'Перенесён'].includes(statusOf(l))),
)
const live = computed(() => studentLessons.value.filter((l) => statusOf(l) === 'Идёт сейчас'))
const current = computed(() => live.value[0] ?? upcoming.value[0])
const pending = computed(() =>
  studentLessons.value.filter((l) => statusOf(l) === 'Нужны итоги').reverse(),
)
const past = computed(() =>
  studentLessons.value.filter((l) => ['Завершён', 'Отменён'].includes(l.status)).reverse(),
)
const lessonGroup = ref<keyof typeof lessonGroups.value>('')
const lessonGroups = computed(() => ({
  '': [...live.value, ...pending.value, ...upcoming.value, ...past.value],
  Предстоящие: upcoming.value,
  'Нужны итоги': pending.value,
  История: past.value,
}))
const lessonOptions = computed(() =>
  Object.fromEntries(
    Object.entries(lessonGroups.value).map(([label, items]) => [
      label,
      (label || 'Все уроки') + ' (' + items.length + ')',
    ]),
  ),
)
const completed = computed(() => past.value.filter((l) => l.status === 'Завершён'))
const last = computed(() => completed.value.find((l) => l.notes))
const taskOrder = ['На проверке', 'Просрочено', 'В работе', 'Выполнено']
const tasks = computed(() =>
  homework.value
    .filter((h) => h.studentId === id)
    .sort(
      (a, b) => taskOrder.indexOf(a.status) - taskOrder.indexOf(b.status) || a.due.localeCompare(b.due),
    ),
)
const activeTasks = computed(() => tasks.value.filter((h) => h.status !== 'Выполнено'))
const topics = computed(
  () =>
    s.value?.progress.filter((p, i, list) => i === list.findIndex((x) => x.topic === p.topic)) || [],
)
const { pinned, togglePin, setPin } = usePin(id)
const goalCount = computed(() => s.value?.goals.filter((g) => g.done).length ?? 0)
const history = computed(() =>
  [
    ...past.value.map((l) => ({
      date: l.date,
      title: l.topic,
      kind: l.status,
      open: () => go('lesson', l.id),
    })),
    ...tasks.value.map((h) => ({
      date: h.assigned,
      title: h.title,
      kind: 'Выдано задание',
      open: () => go('homework', undefined, { edit: String(h.id) }),
    })),
    ...(s.value?.progress ?? []).map((p, index) => ({
      date: p.date,
      title: p.topic,
      kind: p.level,
      open: () => openHistoryEntry('Прогресс', 'progress-' + index),
    })),
    ...(write ? (s.value?.notes ?? []) : []).map((n, index) => ({
      date: n.date,
      title: n.body,
      kind: 'Заметка',
      open: () => openHistoryEntry('Заметки', 'note-' + index),
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)),
)
const primary = ['Обзор', 'Прогресс', 'Уроки']
const extra = ['Домашние задания', 'Материалы', ...(write ? ['Заметки'] : []), 'Хронология']
const tabs = ref<HTMLDivElement>()
const topicField = ref<HTMLInputElement>()
const noteField = ref<HTMLTextAreaElement>()
async function openHistoryEntry(section: string, entryId: string) {
  await selectTab(section)
  const entry = document.getElementById(entryId)
  entry?.focus({ preventScroll: true })
  entry?.scrollIntoView({ block: 'center' })
}
async function selectTab(value: string) {
  modal.value = ''
  await router.replace({ query: { ...route.query, tab: value === 'Обзор' ? undefined : value } })
  await nextTick()
  const active = tabs.value?.querySelectorAll<HTMLButtonElement>('.active')
  Array.from(active ?? [])
    .find((button) => button.offsetWidth)
    ?.focus({ preventScroll: true })
  if ((tabs.value?.getBoundingClientRect().top ?? 0) < 70)
    tabs.value?.scrollIntoView({ block: 'start' })
}
const tab = computed(() => [...primary, ...extra].find((t) => t === route.query.tab) ?? 'Обзор'),
  modal = ref(''),
  note = ref(''),
  goal = ref(''),
  edit = ref(-1)
const progress = ref<Student['progress'][number]>({
  topic: '',
  date: today.value,
  comment: '',
  level: 'Изучает',
})
const draftNote = useDraft(
  'note.' + id,
  () => ({ text: note.value, index: edit.value }),
  (d) => {
    note.value = d.text
    edit.value = d.index
  },
  () => s.value?.notes,
)
async function save(fields: Partial<Pick<Student, 'notes' | 'goals' | 'progress'>>) {
  if (!s.value) return false
  const data = { ...draft(s.value), ...fields }
  return run((c) => c.save('students', data, id))
}
const pendingEdit = ref<number>()
function resetNote() {
  modal.value = ''
  note.value = ''
  edit.value = -1
  draftNote.discard()
}
function editNote(index: number) {
  const item = s.value?.notes[index]
  if (!item) return
  if (
    index !== edit.value &&
    note.value &&
    note.value !== s.value?.notes[edit.value]?.body &&
    pendingEdit.value === undefined
  ) {
    pendingEdit.value = index
    return
  }
  pendingEdit.value = undefined
  if (edit.value !== index) {
    edit.value = index
    note.value = item.body
    draftNote.discard()
  }
  nextTick(() => noteField.value?.focus())
}
async function remove() {
  if (!s.value) return
  if (modal.value.startsWith('goal')) {
    if (await save({ goals: s.value.goals.filter((_, i) => modal.value !== 'goal' + i) }))
      modal.value = ''
    return
  }
  const index = Number(modal.value.slice(4))
  const wasPinned = s.value.notes[index] === pinned.value
  if (await save({ notes: s.value.notes.filter((_, i) => i !== index) })) {
    modal.value = ''
    if (wasPinned) setPin()
    if (edit.value === index) resetNote()
    else if (draftNote.status.value) {
      if (edit.value > index) edit.value--
      draftNote.persist()
    } else if (edit.value > index) {
      edit.value--
      draftNote.discard()
    }
  }
}
async function addGoal() {
  if (
    goal.value &&
    s.value &&
    (await save({ goals: [...s.value.goals, { title: goal.value, done: false }] }))
  )
    goal.value = ''
}
async function addNote() {
  if (!note.value || !s.value) return
  const notes = [...s.value.notes],
    item = { date: notes[edit.value]?.date ?? today.value, body: note.value }
  const wasPinned = edit.value >= 0 && notes[edit.value] === pinned.value
  if (edit.value < 0) notes.unshift(item)
  else notes[edit.value] = item
  if (await save({ notes })) {
    if (wasPinned) setPin(item)
    resetNote()
  }
}
const editingProgress = ref<number>()
function hasSourceLesson(item: Student['progress'][number]) {
  return !!item.lessonId && studentLessons.value.some((l) => l.id === item.lessonId)
}
function editProgress(item: Student['progress'][number]) {
  if (!s.value) return
  if (hasSourceLesson(item)) return go('lesson', item.lessonId)
  editingProgress.value = s.value.progress.indexOf(item)
  progress.value = { ...item }
  topicField.value?.focus()
}
function resetProgress() {
  editingProgress.value = undefined
  progress.value = { topic: '', comment: '', date: today.value, level: 'Изучает' }
}
async function saveProgress() {
  if (!s.value || !progress.value.topic) return
  const entries = [...s.value.progress]
  if (editingProgress.value === undefined) entries.unshift({ ...progress.value, date: today.value })
  else entries[editingProgress.value] = { ...progress.value }
  if (await save({ progress: entries })) resetProgress()
}
</script>
<template>
  <button class="back-link" @click="go('students')">‹ Все ученики</button>
  <template v-if="s">
    <section class="profile-hero card">
      <div class="profile-main">
        <div :data-avatar="id % 5" class="avatar">{{ initials(s) }}</div>
        <div>
          <div class="profile-title">
            <h1>{{ fullName(s) }}</h1>
            <Badge :label="s.status" />
          </div>
          <p>{{ s.subject }} · {{ s.grade }}</p>
          <div v-if="s.phone || s.email" class="flex flex-wrap gap-x-3 gap-y-1">
            <a
              v-if="s.phone && /^\+?[\d\s()-]+$/.test(s.phone)"
              :href="'tel:' + s.phone.replace(/[^+\d]/g, '')"
              class="underline"
            >
              {{ s.phone }}
            </a>
            <span v-else-if="s.phone">{{ s.phone }}</span>
            <a v-if="s.email" :href="'mailto:' + s.email" class="underline">{{ s.email }}</a>
          </div>
        </div>
      </div>
      <div v-if="write" class="profile-actions">
        <button class="btn secondary" @click="modal = 'student'">Редактировать</button>
        <button class="btn primary" @click="modal = 'lesson'">
          <Icon name="plus" />
          Создать урок
        </button>
      </div>
    </section>
    <div class="profile-sections">
      <div ref="tabs" class="tabs" role="group" aria-label="Разделы ученика">
        <button
          v-for="t in [...primary, ...extra]"
          :key="t"
          :class="{ active: tab === t, additional: extra.includes(t) }"
          :aria-pressed="tab === t"
          @click="selectTab(t)"
        >
          {{ t }}
        </button>
        <button
          class="more"
          :class="{ active: extra.includes(tab) }"
          :aria-pressed="extra.includes(tab)"
          aria-haspopup="dialog"
          @click="modal = 'sections'"
        >
          Ещё
          <Icon name="arrow" class="rotate-90" :size="14" />
        </button>
      </div>
    </div>
    <div v-if="tab === 'Обзор'" class="profile-grid">
      <div class="profile-column">
        <section v-if="current" class="card next-lesson">
          <div class="card-head">
            <div>
              <p class="eyebrow">{{ live.length ? 'ИДЁТ СЕЙЧАС' : 'СЛЕДУЮЩИЙ УРОК' }}</p>
              <h2>{{ longDate(current.date) }}, {{ current.time }}</h2>
            </div>
          </div>
          <h3>{{ current.topic }}</h3>
          <p>{{ current.duration }} мин · {{ s.subject }}</p>
          <button class="btn secondary" @click="go('lesson', current.id)">Открыть урок</button>
        </section>
        <Panel
          v-if="pending.length"
          title="Нужны итоги"
          :action="pending.length > 1 ? 'Все (' + pending.length + ')' : ''"
          @open="
            () => {
              lessonGroup = 'Нужны итоги'
              selectTab('Уроки')
            }
          "
        >
          <button class="record grid-cols-[minmax(0,1fr)_auto]" @click="go('lesson', pending[0].id)">
            <span>
              <strong>{{ pending[0].topic }}</strong>
              {{ format(pending[0].date) }} · {{ pending[0].time }}
            </span>
            <Icon name="arrow" />
          </button>
        </Panel>
        <Panel
          v-if="activeTasks.length"
          title="Задания в работе"
          :action="'Все (' + tasks.length + ')'"
          @open="selectTab('Домашние задания')"
        >
          <button
            v-for="h in activeTasks.slice(0, 2)"
            :key="h.id"
            class="record grid-cols-[minmax(0,1fr)_auto]"
            @click="go('homework', undefined, { edit: String(h.id) })"
          >
            <span>
              <strong>{{ h.title }}</strong>
              До {{ format(h.due) }}
            </span>
            <Badge :label="h.status" />
          </button>
        </Panel>
        <Panel
          title="Недавние темы"
          hint="Последние обновления прогресса"
          action="Прогресс"
          @open="selectTab('Прогресс')"
        >
          <button
            v-for="p in topics.slice(0, 3)"
            :key="p.topic"
            class="record grid-cols-[1fr_auto]"
            @click="selectTab('Прогресс')"
          >
            {{ p.topic }}
            <Badge :label="p.level" />
          </button>
          <p v-if="!topics.length" class="p-5">Нет отметок</p>
        </Panel>
        <Panel
          title="Цели обучения"
          :hint="
            s.goals.length ? 'Выполнено ' + goalCount + ' из ' + s.goals.length : 'Добавьте первую цель'
          "
        >
          <progress
            v-if="s.goals.length"
            class="goal-progress"
            aria-label="Выполнение целей"
            :max="s.goals.length"
            :value="goalCount"
          />
          <div v-for="(g, i) in s.goals" :key="i" class="goal">
            <label class="flex flex-1 items-center gap-2">
              <input
                type="checkbox"
                :checked="g.done"
                :disabled="!write || busy"
                @click.prevent="
                  save({ goals: s.goals.map((v, j) => (i === j ? { ...v, done: !g.done } : v)) })
                "
              />
              {{ g.title }}
            </label>
            <button v-if="write" class="icon-btn" aria-label="Удалить цель" @click="modal = 'goal' + i">
              <Icon name="close" />
            </button>
          </div>
          <form v-if="write" class="flex gap-2 p-4" @submit.prevent="addGoal">
            <input
              v-model.trim="goal"
              class="min-w-0 flex-1"
              required
              maxlength="180"
              aria-label="Новая цель"
              placeholder="Новая цель"
            />
            <button class="btn secondary" :disabled="busy">Добавить</button>
          </form>
        </Panel>
      </div>
      <div class="profile-column">
        <div class="mini-stats">
          <div>
            <strong>{{ completed.filter(conducted).length }}</strong>
            <span>Проведено</span>
          </div>
          <div>
            <strong>{{ attendanceRate(completed).rate }}</strong>
            <span>Посещение</span>
          </div>
          <div>
            <strong>{{ tasks.length }}</strong>
            <span>Задания</span>
          </div>
        </div>
        <Panel
          v-if="write && pinned"
          title="Закреплённая заметка"
          action="Все заметки"
          @open="selectTab('Заметки')"
        >
          <p class="note-text">{{ pinned.body }}</p>
        </Panel>
        <LearningSummary :student="s" :completed="completed" />
        <Panel
          title="Посещаемость"
          action="Статистика"
          @open="showAnalytics"
          :hint="'Завершённых уроков с отметкой: ' + attendanceRate(completed).marked"
        >
          <div v-for="a in attendance" :key="a" class="record grid-cols-[1fr_auto]">
            {{ a }}
            <strong>{{ completed.filter((l) => l.attendance === a).length }}</strong>
          </div>
        </Panel>
        <Panel v-if="write" title="Последняя заметка к уроку" :hint="last ? format(last.date) : ''">
          <p class="note-text">{{ last?.notes || 'Заметок пока нет' }}</p>
        </Panel>
        <Panel v-if="s.about" title="Об ученике">
          <p class="note-text">{{ s.about }}</p>
        </Panel>
      </div>
    </div>
    <div v-else-if="tab === 'Прогресс'" class="progress-layout">
      <Panel title="Карта знаний" :hint="s.subject + ' · ' + s.grade">
        <form v-if="write" class="form-grid p-4" @submit.prevent="saveProgress">
          <label>
            Тема
            <input ref="topicField" v-model.trim="progress.topic" required maxlength="180" />
          </label>
          <label>
            Уровень
            <select v-model="progress.level">
              <option v-for="l in levels" :key="l">{{ l }}</option>
            </select>
          </label>
          <label class="full">
            Комментарий
            <textarea v-model="progress.comment" maxlength="8000" />
          </label>
          <button class="btn primary" :disabled="busy">
            {{ editingProgress === undefined ? 'Сохранить' : 'Сохранить изменения' }}
          </button>
          <button
            v-if="editingProgress !== undefined"
            type="button"
            class="btn secondary"
            :disabled="busy"
            @click="resetProgress"
          >
            Отмена
          </button>
        </form>
        <div v-for="p in topics" :key="p.topic" class="record grid-cols-[1fr_auto]">
          <span>
            <strong>{{ p.topic }}</strong>
            {{ p.comment }}
          </span>
          <button
            class="min-h-11 flex items-center justify-between gap-2 text-[var(--accent-ink)]"
            :disabled="!write"
            @click="editProgress(p)"
          >
            <Badge :label="p.level" />
            {{ write ? (hasSourceLesson(p) ? 'К уроку' : 'Изменить') : '' }}
          </button>
        </div>
      </Panel>
      <LearningSummary :student="s" :completed="completed" chart />
      <Panel title="История изменений">
        <div
          v-for="(p, i) in s.progress"
          :key="i"
          :id="'progress-' + i"
          tabindex="-1"
          class="history-entry"
        >
          <span>{{ format(p.date) }}</span>
          <div>
            <strong>{{ p.topic }}</strong>
            <p>{{ p.level }} · {{ p.comment }}</p>
          </div>
        </div>
        <p v-if="!s.progress.length" class="p-4">Отметок пока нет</p>
      </Panel>
    </div>
    <template v-else-if="tab === 'Уроки'">
      <StatusFilter v-model="lessonGroup" label="Уроки ученика" :options="lessonOptions" />
      <LessonList
        :key="lessonGroup"
        :scope="id + '.' + lessonGroup"
        :items="lessonGroups[lessonGroup]"
      />
    </template>
    <Panel
      v-else-if="tab === 'Домашние задания'"
      title="Домашние задания"
      :hint="'Открыто заданий: ' + activeTasks.length + ' из ' + tasks.length"
      :action="write ? 'Выдать задание' : ''"
      @open="go('homework', undefined, { create: '1', student: String(id) })"
    >
      <p v-if="!tasks.length" class="p-5">У ученика пока нет домашних заданий.</p>
      <button
        v-for="h in tasks"
        :key="h.id"
        class="record grid-cols-[1fr_auto]"
        @click="go('homework', undefined, { edit: String(h.id) })"
      >
        <span>
          <strong>{{ h.title }}</strong>
          До {{ format(h.due) }} · {{ h.comment }}
        </span>
        <Badge :label="h.status" />
      </button>
    </Panel>
    <Materials v-else-if="tab === 'Материалы'" :student-id="s.id" />
    <Panel v-else-if="tab === 'Хронология'" title="Хронология">
      <button
        v-for="(item, i) in history"
        :key="i"
        class="record grid-cols-[5rem_minmax(0,1fr)_auto] w-full text-left"
        @click="item.open"
      >
        <span>{{ format(item.date) }}</span>
        <span>
          <strong>{{ item.title }}</strong>
          {{ item.kind }}
        </span>
        <Icon name="arrow" />
      </button>
      <p v-if="!history.length" class="p-5">Записей пока нет</p>
    </Panel>
    <section v-else class="card notes-panel">
      <h2>Личные заметки</h2>
      <p>Скрыты в режиме «Только просмотр»</p>
      <form v-if="write" @submit.prevent="addNote">
        <div v-if="draftNote.status.value" class="flex items-center justify-between">
          <span>{{ draftNote.status.value }}</span>
          <button type="button" class="underline" @click="modal = 'reset-note'">Сбросить</button>
        </div>
        <textarea
          ref="noteField"
          :disabled="busy"
          v-model.trim="note"
          aria-label="Текст заметки"
          rows="4"
          required
          maxlength="8000"
        />
        <button class="btn primary mt-2" :disabled="busy">
          {{ edit < 0 ? 'Добавить заметку' : 'Сохранить' }}
        </button>
      </form>
      <article v-for="(n, i) in s.notes" :key="i" :id="'note-' + i" tabindex="-1">
        <span>{{ longDate(n.date) }}</span>
        <p>{{ n.body }}</p>
        <div v-if="write" class="flex gap-3 flex-wrap items-center">
          <button class="btn secondary" :disabled="busy" @click="togglePin(n)">
            {{ pinned === n ? 'Открепить' : 'Закрепить' }}
          </button>
          <button class="btn secondary" :disabled="busy" @click="editNote(i)">Изменить</button>
          <button @click="modal = 'note' + i">Удалить</button>
        </div>
      </article>
    </section>
    <Dialog
      v-if="pendingEdit !== undefined"
      title="Заменить черновик заметки?"
      @close="pendingEdit = undefined"
    >
      <p>Если открыть другую заметку, несохранённый текст исчезнет.</p>
      <div class="modal-actions flex-wrap">
        <button class="btn secondary" @click="pendingEdit = undefined">Продолжить писать</button>
        <button class="btn destructive" @click="editNote(pendingEdit)">Заменить черновик</button>
      </div>
    </Dialog>
    <Dialog v-else-if="modal === 'reset-note'" title="Сбросить черновик заметки?" @close="modal = ''">
      <p>Несохранённый текст исчезнет. Сохранённые заметки останутся.</p>
      <div class="modal-actions flex-wrap">
        <button class="btn secondary" @click="modal = ''">Продолжить писать</button>
        <button class="btn destructive" @click="resetNote">Сбросить черновик</button>
      </div>
    </Dialog>
    <Dialog v-else-if="modal === 'sections'" title="Разделы ученика" @close="modal = ''">
      <div class="quick-list">
        <button v-for="t in extra" :key="t" :aria-pressed="tab === t" @click="selectTab(t)">
          {{ t }}
          <Icon v-if="tab === t" name="check" class="ml-auto" />
        </button>
      </div>
    </Dialog>
    <StudentForm v-else-if="modal === 'student'" :record="s" @close="modal = ''" />
    <LessonForm v-else-if="modal === 'lesson'" :student-id="id" @close="modal = ''" />
    <Dialog
      v-else-if="modal"
      :title="modal.startsWith('goal') ? 'Удалить цель?' : 'Удалить заметку?'"
      :error="error"
      @close="modal = ''"
    >
      <p class="mb-3">
        {{ fullName(s) }} ·
        {{
          modal.startsWith('goal')
            ? s.goals[Number(modal.slice(4))]?.title
            : s.notes[Number(modal.slice(4))]?.body
        }}
      </p>
      <p>Запись исчезнет из профиля ученика.</p>
      <p v-if="modal === 'note' + edit && draftNote.status.value">
        Несохранённые изменения этой заметки тоже удалятся.
      </p>
      <div class="modal-actions flex-wrap">
        <button class="btn secondary" @click="modal = ''">Оставить</button>
        <button class="btn destructive" :disabled="busy" @click="remove">Подтвердить удаление</button>
      </div>
    </Dialog>
  </template>
  <p v-else class="empty-state">Ученик не найден</p>
</template>
<style scoped>
.history-entry:focus,
.notes-panel article:focus {
  outline: 2px solid var(--accent-ink);
  outline-offset: -2px;
}
.history-entry > span {
  width: auto;
  white-space: nowrap;
}
.progress-layout > :first-child,
.profile-sections,
.profile-column {
  container-type: inline-size;
}
@container (max-width: 460px) {
  .progress-layout .record {
    grid-template-columns: minmax(0, 1fr);
  }
}
.profile-sections .more {
  display: none;
}
@container (max-width: 860px) {
  .profile-sections .tabs {
    display: grid;
    grid-template-columns: auto auto auto auto;
    gap: 0;
  }
  .profile-sections .tabs button {
    padding-inline: 3px;
  }
  .profile-sections .additional {
    display: none;
  }
  .profile-sections .more {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 3px;
  }
}
@container (max-width: 335px) {
  .mini-stats span {
    font-size: 12px;
  }
  .mini-stats div {
    padding: 12px 2px;
  }
}
@media (min-width: 901px) and (max-width: 1100px) {
  .profile-grid,
  .progress-layout {
    grid-template-columns: minmax(0, 1fr) minmax(280px, 1fr);
  }
}
.profile-title {
  flex-wrap: wrap;
}
@media (max-width: 620px) {
  .profile-hero .profile-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
    gap: 8px;
  }
  .profile-actions .btn {
    padding-inline: 3px;
    font-size: 13px;
  }
}
@media (max-width: 359px) {
  .profile-actions .btn svg {
    display: none;
  }
}
.goal-progress {
  display: block;
  width: calc(100% - 40px);
  margin: 0 20px 14px;
  accent-color: var(--action);
  height: 9px;
}
</style>
