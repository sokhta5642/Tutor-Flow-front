<script setup lang="ts">
import { ref, computed } from 'vue'
import { useSpace, useFilter } from '../app/workspace'
import { conducted, format, initials, lessonStart } from '../shared/domain'
import { useMedia } from '../app/media'
import Spotlight from '../modules/Spotlight.vue'
import LessonForm from '../modules/LessonForm.vue'
import StudentForm from '../modules/StudentForm.vue'
import Badge from '../ui/Badge.vue'
import Icon from '../ui/Icon.vue'
import Panel from '../ui/Panel.vue'
const {
  db,
  userId,
  spaceId,
  go,
  write,
  lessons,
  homework,
  today,
  name,
  student,
  now,
  statusOf,
  upcoming: pending,
} = useSpace()
const homeworkTab = useFilter<string>('homework.tab', '')
function openHomework(filter = '') {
  homeworkTab.value = filter
  go('homework')
}
const create = ref(false)
const addStudent = ref(false)
const guideKey = 'tutorflow.guide.' + userId + '.' + spaceId
const hidden = ref(false)
try {
  hidden.value = localStorage.getItem(guideKey) === 'hidden'
} catch {
  /* Доступно только в этой вкладке */
}
function toggleGuide() {
  hidden.value = !hidden.value
  try {
    localStorage.setItem(guideKey, hidden.value ? 'hidden' : 'visible')
  } catch {
    /* Доступно только в этой вкладке */
  }
}
const starting = computed(() => write && !lessons.value.length)
function start() {
  if (db.value.students.length) create.value = true
  else addStudent.value = true
}
const lessonTab = useFilter<string>('lessons.tab', '')
function openLessons(filter = '') {
  lessonTab.value = filter
  go('lessons')
}
const todays = computed(() => lessons.value.filter((l) => l.date === today.value))
const upcoming = computed(() =>
  pending.value.filter((l) => l.date > today.value && l.id !== featured.value?.next.id).slice(0, 3),
)
const month = computed(() => lessons.value.filter((l) => l.date.startsWith(today.value.slice(0, 7))))
const review = computed(() =>
  homework.value.filter((h) => ['На проверке', 'Просрочено'].includes(h.status)),
)
const priorities = computed(() => {
  const results = lessons.value.filter(
    (l) => statusOf(l) === 'Нужны итоги' && l.id !== featured.value?.next.id,
  )
  const rows = []
  if (results.length) {
    const first = results[0]
    rows.push({
      label: 'Нужны итоги',
      count: results.length,
      title: first.topic,
      subtitle: name(first.studentId) + ' · ' + format(first.date) + ', ' + first.time,
      open: () => go('lesson', first.id),
      all: () => openLessons('Нужны итоги'),
    })
  }
  for (const label of ['На проверке', 'Просрочено']) {
    const items = review.value
      .filter((h) => h.status === label)
      .sort((a, b) => a.due.localeCompare(b.due))
    if (!items.length) continue
    const first = items[0]
    rows.push({
      label,
      count: items.length,
      title: first.title,
      subtitle: name(first.studentId) + ' · до ' + format(first.due),
      open: () => go('homework', undefined, { edit: String(first.id) }),
      all: () => openHomework(label),
    })
  }
  return rows
})
const attention = computed(() =>
  db.value.students.flatMap((s) => {
    const reason = review.value.some((h) => h.studentId === s.id && h.status === 'Просрочено')
      ? 'Просрочено домашнее задание'
      : s.status === 'Требует внимания'
        ? 'Стоит обсудить прогресс'
        : ''
    return reason ? [{ s, reason }] : []
  }),
)
const featured = computed(() => {
  const t = now.value.getTime()
  const live = lessons.value.find((l) => statusOf(l) === 'Идёт сейчас')
  const next =
    live ??
    pending.value.find((l) => l.date === today.value) ??
    todays.value.find((l) => statusOf(l) === 'Нужны итоги') ??
    pending.value[0]
  if (!next) return
  const wait = Math.ceil((lessonStart(next) - t) / 60000)
  const label =
    statusOf(next) !== next.status
      ? statusOf(next)
      : next.date !== today.value
        ? format(next.date)
        : wait < 60
          ? 'Через ' + wait + ' мин'
          : 'Сегодня'
  return { next, label }
})
const phone = useMedia('(max-width:620px)')
const dailyList = computed(() =>
  todays.value.filter((l) => featured.value?.next.id !== l.id && statusOf(l) !== 'Нужны итоги'),
)
const studentsQuery = useFilter<string>('students.q', '')
const studentsSubject = useFilter<string>('students.subject', '')
const studentsPage = useFilter<number>('students.page', 1)
function openMetric(page: string) {
  if (page === 'students') {
    studentsQuery.value = studentsSubject.value = ''
    studentsPage.value = 1
  }
  if (page === 'homework') return openHomework('На проверке')
  if (page === 'lessons') {
    lessonTab.value = ''
    return go('lessons', undefined, { month: today.value.slice(0, 7) })
  }
  if (page === 'calendar')
    return go('calendar', undefined, { date: pending.value[0]?.date ?? today.value })
  return go(page)
}
const metrics = computed(() => [
  {
    label: 'Ученики',
    value: db.value.students.length,
    note: 'В вашем списке',
    icon: 'users',
    page: 'students',
  },
  {
    label: 'Уроки в этом месяце',
    value: month.value.length,
    note: 'Проведено: ' + month.value.filter(conducted).length,
    icon: 'book',
    page: 'lessons',
  },
  {
    label: 'Предстоящие уроки',
    value: pending.value.length,
    note: 'Сегодня: ' + pending.value.filter((l) => l.date === today.value).length,
    icon: 'calendar',
    page: 'calendar',
  },
  {
    label: 'Ждут проверки',
    value: review.value.filter((h) => h.status === 'На проверке').length,
    note: 'Просрочено: ' + review.value.filter((h) => h.status === 'Просрочено').length,
    icon: 'check',
    page: 'homework',
  },
])
</script>
<template>
  <div class="dashboard">
    <div class="dash-head">
      <div>
        <p class="mb-1.5 text-sm font-bold text-[var(--sub)] first-letter:uppercase">
          {{ format(today, { weekday: 'long', day: 'numeric', month: 'long' }) }}
        </p>
        <h1 class="text-3xl font-extrabold tracking-tight text-[var(--slate)]">
          Здравствуйте, {{ db.settings.first }}
        </h1>
      </div>
      <button
        v-if="write && (!starting || hidden) && db.students.length"
        class="btn primary"
        @click="start"
      >
        <Icon name="plus" :size="17" />
        Создать урок
      </button>
    </div>
    <button
      v-if="starting && hidden"
      class="justify-self-start min-h-11 font-bold text-[var(--accent-ink)]"
      @click="toggleGuide"
    >
      Как начать
    </button>
    <div class="dash-panels">
      <div class="dash-column">
        <Spotlight v-if="featured" :featured="featured" />
        <Spotlight
          v-else-if="starting && !hidden"
          :has-student="!!db.students.length"
          @start="start"
          @hide="toggleGuide"
        />
        <Panel
          v-if="dailyList.length || !todays.length"
          :title="dailyList.length < todays.length ? 'Другие уроки сегодня' : 'Расписание на сегодня'"
          :hint="
            phone || !dailyList.length
              ? undefined
              : dailyList.length +
                ' в расписании · ' +
                dailyList.reduce((sum, l) => sum + l.duration, 0) +
                ' мин'
          "
          action="Календарь"
          @open="go('calendar', undefined, { date: today })"
        >
          <button
            v-for="l in dailyList"
            :key="l.id"
            class="record grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:grid-cols-[4rem_auto_minmax(0,1fr)_auto_auto]"
            @click="go('lesson', l.id)"
          >
            <span>
              <strong>{{ l.time }}</strong>
              <span>{{ l.duration }} мин</span>
            </span>
            <span class="hidden sm:block">
              <span v-if="student(l.studentId)" class="avatar small" :data-avatar="l.studentId % 5">
                {{ initials(student(l.studentId)!) }}
              </span>
            </span>
            <span>
              <strong>{{ name(l.studentId) }}</strong>
              <span>{{ l.topic }}</span>
              <span class="block sm:hidden">{{ statusOf(l) }}</span>
            </span>
            <span class="hidden sm:block">
              <Badge :label="statusOf(l)" />
            </span>
            <Icon name="arrow" :size="16" />
          </button>
          <p v-if="!todays.length" class="p-5">На сегодня уроков нет.</p>
        </Panel>
      </div>
      <div class="dash-column">
        <Panel v-if="priorities.length" title="В первую очередь" hint="Итоги уроков и домашние задания">
          <div v-for="row in priorities" :key="row.label" class="priority">
            <button class="record grid-cols-[minmax(0,1fr)_auto]" @click="row.open">
              <span>
                <Badge :label="row.label" />
                <strong>{{ row.title }}</strong>
                {{ row.subtitle }}
              </span>
              <Icon name="arrow" :size="16" />
            </button>
            <button
              v-if="row.count > 1"
              class="px-5 min-h-11 font-bold text-[var(--accent-ink)]"
              :aria-label="row.label + ' — показать все ' + row.count"
              @click="row.all"
            >
              Показать все ({{ row.count }})
            </button>
          </div>
        </Panel>
        <Panel v-if="attention.length" title="Требуют внимания" hint="Поводы связаться с учеником">
          <button
            v-for="{ s, reason } in attention"
            :key="s.id"
            class="record grid-cols-[auto_minmax(0,1fr)_auto]"
            @click="go('student', s.id)"
          >
            <span class="avatar small" :data-avatar="s.id % 5">{{ initials(s) }}</span>
            <span>
              <strong>{{ name(s.id) }}</strong>
              {{ reason }}
            </span>
            <Icon name="arrow" />
          </button>
        </Panel>
      </div>
      <Panel v-if="upcoming.length" class="later" title="Ближайшие уроки" hint="После сегодняшнего дня">
        <button
          v-for="l in upcoming"
          :key="l.id"
          class="record grid-cols-[5rem_minmax(0,1fr)_auto]"
          @click="go('lesson', l.id)"
        >
          <span>
            <strong>{{ format(l.date) }}</strong>
            {{ l.time }}
          </span>
          <span>
            <strong>{{ name(l.studentId) }}</strong>
            {{ l.topic }}{{ l.status === 'Перенесён' ? ' · Перенесён' : '' }}
          </span>
          <Icon name="arrow" :size="16" />
        </button>
      </Panel>
    </div>
    <div v-if="!starting" class="dash-metrics card">
      <button v-for="m in metrics" :key="m.page" class="min-w-0 text-left" @click="openMetric(m.page)">
        <span class="flex items-start gap-2 font-bold text-[var(--slate)]">
          <Icon class="mt-0.5 shrink-0 text-[var(--accent-ink)]" :name="m.icon" :size="17" />
          {{ m.label }}
        </span>
        <strong class="metric-number">
          {{ m.value }}
        </strong>
        <span class="mt-2 block text-[var(--sub)]">{{ m.note }}</span>
      </button>
    </div>
  </div>
  <StudentForm v-if="addStudent" @close="addStudent = false" />
  <LessonForm
    v-if="create"
    :student-id="starting && db.students.length === 1 ? db.students[0].id : undefined"
    @close="create = false"
  />
</template>
<style scoped>
.priority .record strong {
  margin-block: 6px 2px;
}
@container (min-width:841px) {
  .dash-panels:has(.dash-column:nth-child(2):empty) {
    grid-template-columns: minmax(0, 1fr);
  }
}
.dashboard {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
  container-type: inline-size;
}
.dash-head {
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: space-between;
}
.dash-head h1 {
  font-size: var(--type-page);
}
.dash-head button {
  flex-shrink: 0;
}
.dash-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  overflow: hidden;
}
.dash-metrics button {
  padding: 18px;
  border-right: 1px solid var(--border);
}
.dash-metrics button:hover {
  background: var(--tint);
}
.metric-number {
  display: block;
  font-size: 24px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.dash-panels {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
  align-items: start;
  gap: 20px;
}
.dash-column {
  display: grid;
  gap: 20px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
}
@container (min-width:841px) {
  .dash-panels:has(.later) {
    grid-template-rows: max-content 1fr;
  }
  .dash-column:nth-child(2) {
    grid-area: 1 / 2 / 3;
  }
}
@container (max-width:840px) {
  .dash-panels {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
  .dash-column {
    display: contents;
  }

  .dash-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .dash-metrics button {
    padding: 12px;
  }
}
@media (max-width: 620px) {
  .dashboard {
    gap: 14px;
  }
  .dash-head button {
    display: none;
  }
  .dash-head h1 {
    font-size: 22px;
  }
  .dash-head p {
    font-size: 13px;
    margin: 0;
  }
}
</style>
