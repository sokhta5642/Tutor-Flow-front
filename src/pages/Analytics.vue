<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSpace, useFilter } from '../app/workspace'
import { conducted, shift, format, fullName, attendanceRate, reportingPeriod } from '../shared/domain'
import StudentForm from '../modules/StudentForm.vue'
import LessonForm from '../modules/LessonForm.vue'
import Dialog from '../ui/Dialog.vue'
import Icon from '../ui/Icon.vue'
import Panel from '../ui/Panel.vue'
import Heading from '../ui/Heading.vue'
import Badge from '../ui/Badge.vue'
const { lessons, homework, today, name, db, go, statusOf, write } = useSpace()
const create = ref('')
const student = useFilter<number>('analytics.student', 0)
const matches = (item: { studentId: number }) => !student.value || item.studentId === student.value
const weeks = useFilter<number>('analytics.weeks', 4)
const period = computed(
  () =>
    format(shift(today.value, 1 - weeks.value * 7)) +
    ' — ' +
    format(today.value, { day: 'numeric', month: 'long', year: 'numeric' }),
)
const inPeriod = computed(() => reportingPeriod(today.value, weeks.value))
const periodLessons = computed(() => lessons.value.filter((l) => matches(l) && inPeriod.value(l.date)))
const finalized = computed(() => periodLessons.value.filter((l) => l.status === 'Завершён'))
const completed = computed(() => finalized.value.filter(conducted))
const breakdown = computed(() => [
  [
    'Запланировано',
    periodLessons.value.filter((l) => ['Запланирован', 'Перенесён'].includes(statusOf(l))).length,
  ],
  ['Нужны итоги', periodLessons.value.filter((l) => statusOf(l) === 'Нужны итоги').length],
  ['Идёт сейчас', periodLessons.value.filter((l) => statusOf(l) === 'Идёт сейчас').length],
  ['Проведено', completed.value.length],
  ['Пропущено', finalized.value.length - completed.value.length],
  ['Отменено', periodLessons.value.filter((l) => l.status === 'Отменён').length],
])
const comparison = computed(() => {
  const previous = reportingPeriod(shift(today.value, -weeks.value * 7), weeks.value)
  const before = lessons.value.filter((l) => matches(l) && conducted(l) && previous(l.date)).length
  if (!before && !completed.value.length)
    return 'Для сравнения нужен хотя бы один проведённый урок за два периода'
  const difference = completed.value.length - before
  const change = difference
    ? 'На ' + Math.abs(difference) + (difference > 0 ? ' больше' : ' меньше')
    : 'Столько же'
  return (
    change +
    (difference ? ', чем за предыдущие ' : ', сколько за предыдущие ') +
    (weeks.value === 4 ? '4 недели' : '8 недель')
  )
})
const attendance = computed(() => attendanceRate(finalized.value))
const assigned = computed(() => homework.value.filter((h) => matches(h) && inPeriod.value(h.assigned)))
const reviewed = computed(() => assigned.value.filter((h) => h.status === 'Выполнено').length)
const bands = computed(() =>
  Array.from({ length: weeks.value }, (_, i) => {
    const start = shift(today.value, 1 - (weeks.value - i) * 7)
    const end = shift(start, 6)
    const items = completed.value.filter((l) => l.date >= start && l.date <= end)
    return {
      items,
      label: format(start),
      range: format(start) + ' – ' + format(end),
      count: items.length,
    }
  }),
)
const selected = ref<(typeof bands.value)[number]>()
const max = computed(() => Math.max(1, ...bands.value.map((b) => b.count)))
const topics = computed(() => {
  const map = new Map<string, number>()
  for (const l of completed.value) {
    const t = l.covered || l.topic
    map.set(t, (map.get(t) || 0) + 1)
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1])
})
const progress = computed(() => completed.value.filter((l) => l.mastery).reverse())
</script>
<template>
  <Heading title="Статистика" :subtitle="period">
    <div class="report-filters">
      <select v-model="student" aria-label="Ученик для статистики">
        <option :value="0">Все ученики</option>
        <option v-for="s in db.students" :key="s.id" :value="s.id">{{ fullName(s) }}</option>
      </select>
      <select v-model="weeks" aria-label="Период статистики">
        <option :value="4">Последние 4 недели</option>
        <option :value="8">Последние 8 недель</option>
      </select>
    </div>
  </Heading>
  <section v-if="!lessons.length && !homework.length" class="card empty-state">
    <h2>Пока нет данных для статистики</h2>
    <p class="my-3">Здесь появятся проведённые уроки, посещаемость и результаты заданий.</p>
    <button
      v-if="write"
      class="btn primary"
      @click="create = db.students.length ? 'lesson' : 'student'"
    >
      {{ db.students.length ? 'Создать урок' : 'Добавить ученика' }}
    </button>
    <StudentForm v-if="create === 'student'" @close="create = ''" />
    <LessonForm v-if="create === 'lesson'" @close="create = ''" />
  </section>
  <template v-else>
    <div
      class="mb-5 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--border)] sm:grid-cols-3"
    >
      <div
        v-for="[label, value, note] in [
          ['Проведено уроков', completed.length, comparison],
          [
            'Посещаемость',
            attendance.rate,
            attendance.present + ' из ' + attendance.marked + ' с отметкой',
          ],
          [
            'Домашние задания',
            assigned.length ? Math.round((reviewed / assigned.length) * 100) + '%' : '—',
            'Выдано за период — ' + assigned.length + ', выполнено — ' + reviewed,
          ],
        ]"
        :key="label"
        class="metric bg-white p-4"
      >
        <strong>{{ label }}</strong>
        <span class="my-2 block text-3xl font-extrabold">{{ value }}</span>
        <span class="text-[var(--sub)]">{{ note }}</span>
      </div>
    </div>
    <div class="flex flex-wrap gap-x-5 gap-y-2 mb-5 text-[var(--sub)]">
      <span v-for="[label, value] in breakdown" :key="label">
        {{ label }}
        <strong class="text-[var(--text)]">{{ value }}</strong>
      </span>
    </div>
    <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Panel
        title="Проведённые уроки"
        hint="Учитываются занятия с присутствием ученика. Выберите неделю для просмотра."
      >
        <div class="weekly">
          <div class="bar-chart" role="list" aria-label="Проведено за неделю">
            <div
              v-for="b in bands"
              :key="b.label"
              role="listitem"
              :title="b.range"
              :style="{ '--ratio': b.count / max }"
            >
              <button
                class="week-button"
                :aria-label="b.range + ', проведено уроков: ' + b.count"
                aria-haspopup="dialog"
                @click="selected = b"
              ></button>
              <small aria-hidden="true">
                <span class="date-short">{{ b.label }}</span>
                <span class="date-long">{{ b.range }}</span>
              </small>
              <strong aria-hidden="true">{{ b.count }}</strong>
              <i aria-hidden="true" />
            </div>
          </div>
        </div>
      </Panel>
      <Panel title="Темы занятий" hint="По проведённым урокам">
        <div v-for="[topic, n] in topics" :key="topic" class="record grid-cols-[1fr_auto]">
          {{ topic }}
          <strong>{{ n }}</strong>
        </div>
        <p v-if="!topics.length" class="p-5">Нет проведённых уроков</p>
      </Panel>
      <Panel
        :title="student ? 'Прогресс ученика' : 'Прогресс учеников'"
        hint="Отметки уровня из проведённых уроков"
      >
        <button
          v-for="l in progress"
          :key="l.id"
          class="record grid-cols-[1fr_auto]"
          @click="go('lesson', l.id)"
        >
          <span>
            <strong>{{ name(l.studentId) }}</strong>
            {{ l.topic }} · {{ format(l.date) }}
          </span>
          <Badge :label="l.mastery!" />
        </button>
        <p v-if="!progress.length" class="p-5">Нет отметок за период</p>
      </Panel>
    </div>
    <Dialog v-if="selected" :title="selected.range" @close="selected = undefined">
      <p class="mb-3">
        {{ student ? name(student) : 'Все ученики' }} · Проведено уроков: {{ selected.count }}
      </p>
      <button
        v-for="l in selected.items"
        :key="l.id"
        class="record grid-cols-[minmax(0,1fr)_auto]"
        @click="go('lesson', l.id)"
      >
        <span>
          <strong>{{ name(l.studentId) }} · {{ format(l.date) }}, {{ l.time }}</strong>
          {{ l.topic }} · {{ l.duration }} мин
        </span>
        <Icon name="arrow" />
      </button>
      <p v-if="!selected.count">За эту неделю нет проведённых уроков.</p>
    </Dialog>
  </template>
</template>
<style scoped>
.report-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-width: 100%;
}
.report-filters select {
  max-width: min(100%, 260px);
  flex: 1 1 auto;
  min-width: 0;
}
.bar-chart > div {
  position: relative;
}
.week-button {
  position: absolute;
  inset: 0;
  border-radius: var(--control-radius);
  z-index: 1;
}
.week-button:hover {
  background: color-mix(in srgb, var(--accent-ink) 8%, transparent);
}
@media (max-width: 620px) {
  .report-filters {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    width: 100%;
  }
  .report-filters select {
    width: 100%;
    max-width: none;
  }
}
.weekly {
  container-type: inline-size;
}
.bar-chart {
  font-variant-numeric: tabular-nums;
}
.date-long {
  display: none;
}
@container (max-width: 620px) {
  .date-short {
    display: none;
  }
  .date-long {
    display: inline;
  }
  .bar-chart {
    display: grid;
    height: auto;
    gap: 4px;
    padding: 0 14px 14px;
  }
  .bar-chart > div {
    display: grid;
    grid-template-columns: minmax(0, 9rem) minmax(48px, 1fr) auto;
    gap: 8px;
    min-height: 44px;
  }
  .bar-chart small {
    order: 0;
    white-space: normal;
  }
  .bar-chart i {
    width: calc(100% * var(--ratio));
    max-width: none;
    height: 14px;
    border-radius: 0 4px 4px 0;
  }
  .bar-chart strong {
    order: 1;
    min-width: 2ch;
    text-align: right;
  }
}
@media (max-width: 639px) {
  .metric {
    display: grid;
    grid-template-columns: 1fr auto;
    column-gap: 8px;
    padding: 12px 14px;
  }
  .metric span:first-of-type {
    grid-area: 1 / 2 / 3;
    align-self: center;
    font-size: 24px;
    margin: 0;
  }
}
</style>
