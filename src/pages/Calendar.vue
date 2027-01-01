<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { vCalendarKeys } from '../app/calendarKeys'
import { useRoute } from 'vue-router'
import { z } from 'zod'
import { useSpace, useFilter } from '../app/workspace'
import {
  calendarDays,
  format,
  fromKey,
  shift,
  dayKey,
  fullName,
  tone,
  longDate,
  planned,
  clockTime,
  lessonStart,
  scheduleIndex,
  availability,
  minutes,
  stamp,
} from '../shared/domain'
import { statuses, type Lesson } from '../shared/schema'
import LessonForm from '../modules/LessonForm.vue'
import Heading from '../ui/Heading.vue'
import Icon from '../ui/Icon.vue'
import Dialog from '../ui/Dialog.vue'
import Filters from '../ui/Filters.vue'
const { db, go, today, write, lessons, name, now, statusOf } = useSpace()
const route = useRoute(),
  focus = useFilter<string>('calendar.date', today.value),
  host = ref<HTMLElement>(),
  width = ref(window.innerWidth)
const manual = useFilter<string>('calendar.view', ''),
  student = useFilter<number>('calendar.student', 0),
  status = useFilter<string>('calendar.status', '')
const phone = computed(() => width.value < 560)
const view = computed(
  () => manual.value || (phone.value ? 'День' : width.value < 860 ? '3 дня' : 'Неделя'),
)
let observer: ResizeObserver,
  frame = 0
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      width.value = entry.contentRect.width
    })
  })
  observer.observe(host.value!)
})
onUnmounted(() => {
  observer.disconnect()
  cancelAnimationFrame(frame)
})
const form = ref<{ date?: string; time?: string; lesson?: Lesson; change?: Partial<Lesson> }>()
const preview = ref<Lesson>()
const jumpDate = ref<string>()
function openDay() {
  if (!jumpDate.value) return
  showDay(jumpDate.value)
  jumpDate.value = undefined
}
const showSlots = ref(false)
function jump(date: string) {
  focus.value = date
  if (
    !db.value.settings.weekends &&
    ['Неделя', 'Месяц'].includes(view.value) &&
    [0, 6].includes(fromKey(date).getDay())
  )
    manual.value = 'День'
}
function reset() {
  student.value = 0
  status.value = ''
}
function reveal(date: string) {
  jump(date)
  reset()
}
watch(
  () => route.query.date,
  (d) => {
    if (z.iso.date().safeParse(d).success) reveal(String(d))
  },
  { immediate: true },
)
const days = computed(() =>
  view.value === '3 дня'
    ? [0, 1, 2].map((n) => shift(focus.value, n))
    : calendarDays(focus.value, view.value, db.value.settings.weekends),
)
const strip = computed(() => calendarDays(focus.value, 'Неделя', true))
const month = computed(() => view.value === 'Месяц')
const agenda = computed(() => phone.value || (days.value.length === 7 && width.value < 860))
const range = computed(() =>
  month.value
    ? format(focus.value, { month: 'long', year: 'numeric' })
    : view.value === 'День'
      ? focus.value.slice(0, 4) === today.value.slice(0, 4)
        ? format(focus.value, { day: 'numeric', month: 'long' })
        : longDate(focus.value)
      : format(days.value[0]) + ' — ' + format(days.value.at(-1)!),
)
function move(n: number) {
  const d = fromKey(focus.value)
  focus.value = month.value
    ? dayKey(new Date(d.getFullYear(), d.getMonth() + n, 1))
    : shift(focus.value, n * (view.value === 'Неделя' ? 7 : view.value === '3 дня' ? 3 : 1))
}
async function showDay(d: string) {
  focus.value = d
  manual.value = 'День'
  await nextTick()
  host.value?.querySelector<HTMLButtonElement>('.strip .selected')?.focus()
}
const filtered = computed(() =>
  lessons.value.filter(
    (l) =>
      (!student.value || l.studentId === student.value) &&
      (!status.value || status.value === statusOf(l)),
  ),
)
const visible = computed(() =>
  filtered.value.filter((l) =>
    month.value ? l.date.startsWith(focus.value.slice(0, 7)) : days.value.includes(l.date),
  ),
)
const filteredDays = computed(() => scheduleIndex(filtered.value))
const hiddenWeekends = computed(() =>
  month.value && !db.value.settings.weekends
    ? visible.value.filter((lesson) => !days.value.includes(lesson.date)).length
    : 0,
)
function entries(d: string) {
  return filteredDays.value.get(d) ?? []
}
function create(date: string, time?: string) {
  showSlots.value = false
  if (write) form.value = { date, time }
}
const first = computed(
  () =>
    Math.floor(
      Math.min(minutes(db.value.settings.start), ...visible.value.map((l) => minutes(l.time))) / 60,
    ) * 60,
)
const end = computed(
  () =>
    Math.ceil(
      Math.max(
        minutes(db.value.settings.end),
        ...visible.value.map((l) => minutes(l.time) + l.duration),
      ) / 60,
    ) * 60,
)
const hours = computed(() =>
  Array.from({ length: (end.value - first.value) / 60 }, (_, i) => first.value + i * 60),
)
const current = computed(() => now.value.getHours() * 60 + now.value.getMinutes())
const endLabel = (l: Lesson) => clockTime(lessonStart(l) + l.duration * 60000)
const label = (l: Lesson) =>
  [l.time, name(l.studentId), l.topic, statusOf(l), l.duration + ' мин', longDate(l.date)].join(', ')
const scale = computed(() => (view.value === 'День' ? 1.6 : 2.2))
function lanes(d: string) {
  const grouped: Lesson[][] = []
  let until = -1
  for (const l of entries(d)) {
    const start = minutes(l.time)
    if (start >= until) grouped.push([])
    grouped.at(-1)!.push(l)
    until = Math.max(until, start + l.duration)
  }
  return grouped.flatMap((group) =>
    group.map((l, i) => ({
      l,
      count: group.length,
      style: {
        top: (minutes(l.time) - first.value) * scale.value + 'px',
        height: l.duration * scale.value - 2 + 'px',
        width: 100 / group.length + '%',
        left: (100 * i) / group.length + '%',
      },
    })),
  )
}
const columns = computed(() =>
  days.value.map((date) => {
    const slots = lanes(date)
    const count = Math.max(1, ...slots.map((slot) => slot.count))
    return { date, slots, size: 'minmax(' + count * 114 + 'px, ' + count + 'fr)' }
  }),
)
const slotsFor = computed(() => availability(db.value.settings, lessons.value, now.value))
const timesByDate = computed(
  () => new Map(days.value.map((date) => [date, slotsFor.value.freeTimes(date)])),
)
const openings = computed(() =>
  days.value
    .filter((date) => !month.value || date.startsWith(focus.value.slice(0, 7)))
    .map((date) => ({ date, times: timesByDate.value.get(date) ?? [] }))
    .filter((day) => day.times.length),
)
let startX = 0,
  startY = 0
function touch(e: TouchEvent) {
  startX = e.touches[0].clientX
  startY = e.touches[0].clientY
}
function swipe(e: TouchEvent) {
  const timetable = (e.target as Element).closest('.timetable')
  if (timetable && timetable.scrollWidth > timetable.clientWidth) return
  const dx = e.changedTouches[0].clientX - startX,
    dy = e.changedTouches[0].clientY - startY
  if (Math.abs(dx) > 65 && Math.abs(dx) > 2 * Math.abs(dy) && !resizing.value) move(dx < 0 ? 1 : -1)
}
const dragging = ref<Lesson>()
function drag(e: DragEvent, l: Lesson) {
  dragging.value = l
  e.dataTransfer?.setData('text/plain', String(l.id))
}
function drop(e: DragEvent, d: string) {
  const l = dragging.value
  if (!l || !write || !planned(l)) return
  const offset = e.clientY - (e.currentTarget as HTMLElement).getBoundingClientRect().top
  const t = Math.max(0, Math.min(1425, Math.round((first.value + offset / scale.value) / 15) * 15))
  form.value = { lesson: l, change: { date: d, time: stamp(t) } }
  dragging.value = undefined
}
const resizing = ref<{ id: number; y: number; duration: Lesson['duration'] }>()
function resizeStart(e: PointerEvent, l: Lesson) {
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  resizing.value = { id: l.id, y: e.clientY, duration: l.duration }
}
function resizeMove(e: PointerEvent, l: Lesson) {
  const r = resizing.value
  if (!r || r.id !== l.id) return
  const size = l.duration + (e.clientY - r.y) / scale.value
  r.duration = size < 52.5 ? 45 : size < 75 ? 60 : 90
}
function resizeEnd(l: Lesson) {
  if (resizing.value && resizing.value.duration !== l.duration)
    form.value = { lesson: l, change: { duration: resizing.value.duration } }
  resizing.value = undefined
}
</script>
<template>
  <div ref="host" class="calendar">
    <Heading
      title="Календарь"
      :subtitle="
        write
          ? agenda || month
            ? 'Выберите день или откройте урок для изменения расписания.'
            : 'Перетащите урок для переноса или откройте быстрый просмотр для изменения расписания.'
          : 'Выберите занятие для просмотра.'
      "
      :action="write ? 'Создать урок' : ''"
      @create="create(focus)"
    />
    <div class="period">
      <div class="period-controls">
        <button class="icon-btn" aria-label="Предыдущий период" @click="move(-1)">
          <Icon name="arrow" class="rotate-180" />
        </button>
        <h2 aria-live="polite">
          <button
            class="date-jump"
            :aria-label="'Выбрать дату, ' + range"
            aria-haspopup="dialog"
            title="Перейти к дню"
            @click="jumpDate = focus"
          >
            {{ range }}
            <Icon name="arrow" class="rotate-90 shrink-0" :size="14" />
          </button>
        </h2>
        <button class="icon-btn" aria-label="Следующий период" @click="move(1)">
          <Icon name="arrow" />
        </button>
        <button class="btn secondary" @click="jump(today)">Сегодня</button>
      </div>
      <div class="segmented" role="group" aria-label="Вид календаря">
        <button
          v-for="v in ['Месяц', 'Неделя', '3 дня', 'День']"
          :key="v"
          :class="{ active: v === view }"
          :aria-pressed="v === view"
          @click="manual = v"
        >
          {{ v }}
        </button>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2 my-3">
      <button v-if="write && (!agenda || month)" class="btn secondary" @click="showSlots = true">
        <Icon name="clock" :size="16" />
        Свободные окна
      </button>
      <Filters :active="!!student || !!status" @reset="reset">
        <select v-model="student" aria-label="Фильтр по ученику">
          <option :value="0">Все ученики</option>
          <option v-for="s in db.students" :key="s.id" :value="s.id">{{ fullName(s) }}</option>
        </select>
        <select v-model="status" aria-label="Фильтр по статусу">
          <option value="">Все статусы</option>
          <option v-for="s in [...statuses, 'Идёт сейчас', 'Нужны итоги']" :key="s">{{ s }}</option>
        </select>
      </Filters>
      <span role="status" class="text-[var(--sub)]">
        Уроков: {{ visible.length }}
        <template v-if="hiddenWeekends">· Из них скрыто в выходные: {{ hiddenWeekends }}</template>
      </span>
    </div>
    <button v-if="student || status" class="clear-filters" @click="reset">
      {{ [student ? name(student) : '', status].filter(Boolean).join(' · ') }} · Сбросить фильтры
      <Icon name="close" :size="15" />
    </button>
    <p v-if="phone" class="mb-2 text-xs text-[var(--sub)]">
      Листайте для смены периода.
      <span v-if="view === 'День'">Точка отмечает дни с уроками.</span>
    </p>
    <p v-if="month || !agenda" id="calendar-help" class="calendar-help">
      {{
        month
          ? 'Стрелки переключают даты. Shift и стрелки выбирают действия дня.'
          : 'Стрелки влево и вправо переключают дни, вверх и вниз выбирают время и действия урока.'
      }}
      Enter открывает выбранный пункт.
    </p>
    <section aria-label="Расписание" @touchstart.passive="touch" @touchend.passive="swipe">
      <div
        v-if="month"
        v-calendar-keys
        role="group"
        aria-label="Дни месяца"
        aria-describedby="calendar-help"
        :data-columns="db.settings.weekends ? 7 : 5"
        class="month card"
        :style="{ gridTemplateColumns: 'repeat(' + (db.settings.weekends ? 7 : 5) + ',minmax(0,1fr))' }"
      >
        <strong v-for="d in days.slice(0, db.settings.weekends ? 7 : 5)" :key="'day' + d">
          {{ format(d, { weekday: 'short' }) }}
        </strong>
        <div
          v-for="d in days"
          :key="d"
          :data-day="d"
          :class="{ outside: d.slice(0, 7) !== focus.slice(0, 7) }"
        >
          <button
            class="number"
            :class="{ selected: d === today }"
            :aria-label="longDate(d) + ', занятий: ' + entries(d).length"
            @click="showDay(d)"
          >
            {{ fromKey(d).getDate() }}
            <i v-if="phone && entries(d).length" />
          </button>
          <template v-if="!phone">
            <button
              v-for="l in entries(d)"
              :key="l.id"
              class="month-event badge"
              :class="tone(statusOf(l))"
              :aria-label="label(l)"
              :title="label(l)"
              @click="go('lesson', l.id)"
            >
              {{ l.time }} · {{ name(l.studentId) }}
            </button>
            <button
              v-if="write"
              class="add-day"
              :aria-label="'Создать урок: ' + longDate(d)"
              @click="create(d)"
            >
              <Icon name="plus" :size="16" />
            </button>
          </template>
        </div>
      </div>
      <template v-else>
        <div v-if="view === 'День'" v-calendar-keys class="strip" role="group" aria-label="Дни недели">
          <button
            v-for="d in strip"
            :data-day="d"
            :key="d"
            :class="{ selected: focus === d }"
            :aria-pressed="focus === d"
            :aria-label="longDate(d) + ', занятий: ' + entries(d).length"
            @click="focus = d"
          >
            {{ format(d, { weekday: 'short' }) }}
            <b>{{ fromKey(d).getDate() }}</b>
            <i :class="{ invisible: !entries(d).length }" />
          </button>
        </div>
        <div v-if="agenda" class="agenda">
          <div v-for="d in days" :key="d">
            <button class="day-title" @click="showDay(d)">
              {{ format(d, { weekday: 'long', day: 'numeric', month: 'long' }) }}
              {{ d === today ? '· Сегодня' : '' }}
            </button>
            <div v-for="l in entries(d)" :key="l.id" class="card appointment">
              <button class="open-entry" :aria-label="label(l)" @click="go('lesson', l.id)">
                <span>
                  {{ l.time }}
                  <small>{{ endLabel(l) }}</small>
                </span>
                <span>
                  {{ name(l.studentId) }}
                  <small>{{ l.topic }}</small>
                  <span class="badge" :class="tone(statusOf(l))">{{ statusOf(l) }}</span>
                </span>
              </button>
              <button
                class="icon-btn"
                :aria-label="'Быстрый просмотр: ' + l.topic + ', ' + longDate(l.date)"
                @click="preview = l"
              >
                <Icon name="more" />
              </button>
            </div>
            <p v-if="!entries(d).length" class="text-[var(--sub)] py-2">
              {{ student || status ? 'По этим фильтрам занятий нет' : 'Нет занятий' }}
            </p>
            <details v-if="write && d >= today" :open="db.settings.highlight">
              <summary>
                Свободные окна · {{ db.settings.duration }} мин ({{ timesByDate.get(d)?.length }})
              </summary>
              <div class="slots">
                <button v-for="t in timesByDate.get(d)" :key="t" @click="create(d, stamp(t))">
                  + {{ stamp(t) }}
                </button>
                <button @click="create(d)">Другое время</button>
              </div>
            </details>
          </div>
        </div>
        <div
          v-else
          v-calendar-keys
          role="group"
          aria-label="Сетка занятий"
          aria-describedby="calendar-help"
          class="timetable card"
          :class="{ single: view === 'День' }"
          :style="{ gridTemplateColumns: '3.4rem ' + columns.map((c) => c.size).join(' ') }"
        >
          <div></div>
          <button
            v-for="d in days"
            :key="'header' + d"
            :data-day="d"
            :class="{ today: d === today }"
            class="day-title"
            @click="showDay(d)"
          >
            {{ format(d, { weekday: 'short', day: 'numeric', month: 'short' }) }}
          </button>
          <div class="hour-list">
            <div v-for="t in hours" :key="t" :style="{ height: 60 * scale + 'px' }">
              {{ stamp(t % 1440) }}
            </div>
          </div>
          <div
            v-for="{ date: d, slots } in columns"
            :key="d"
            class="day-column"
            :data-day="d"
            :class="{ today: d === today }"
            @dragover.prevent
            @drop.prevent="drop($event, d)"
          >
            <div v-for="t in hours" :key="t" class="hour" :style="{ height: 60 * scale + 'px' }">
              <button
                v-if="
                  write &&
                  t < 1440 &&
                  !entries(d).some((l) => minutes(l.time) <= t && minutes(l.time) + l.duration > t)
                "
                :data-minute="t"
                :aria-label="'Создать урок: ' + format(d) + ', ' + stamp(t)"
                :class="{ free: db.settings.highlight && slotsFor.available(d, t) }"
                @click="create(d, stamp(t))"
              >
                <Icon name="plus" />
              </button>
            </div>
            <div
              v-for="{ l, style } in slots"
              :key="l.id"
              class="slot"
              :class="{ short: l.duration === 45 }"
              :data-minute="minutes(l.time)"
              :style="style"
            >
              <button
                class="event-card badge"
                :class="tone(statusOf(l))"
                :aria-label="label(l)"
                :title="label(l)"
                :draggable="write && planned(l)"
                @dragstart="drag($event, l)"
                @dragend="dragging = undefined"
                @click="go('lesson', l.id)"
              >
                <strong>{{ l.time }}–{{ endLabel(l) }}</strong>
                <span class="event-name">{{ name(l.studentId) }}</span>
                <span class="event-topic">{{ l.topic }}</span>
                <span class="event-status">{{ statusOf(l) }}</span>
              </button>
              <button
                class="peek"
                :aria-label="'Быстрый просмотр: ' + l.topic + ', ' + longDate(l.date)"
                @click="preview = l"
              >
                <Icon name="more" :size="16" />
              </button>
              <button
                v-if="write && planned(l)"
                class="resize"
                :aria-label="'Изменить длительность: ' + l.topic + ', ' + longDate(l.date)"
                @pointerdown.prevent="resizeStart($event, l)"
                @pointermove="resizeMove($event, l)"
                @pointerup="resizeEnd(l)"
                @pointercancel="resizing = undefined"
                @click="!$event.detail && (form = { lesson: l })"
              >
                <b v-if="resizing?.id === l.id">{{ resizing.duration }} мин</b>
              </button>
            </div>
            <div
              v-if="d === today && current >= first && current < end"
              class="now"
              :style="{ top: (current - first) * scale + 'px' }"
            ></div>
          </div>
        </div>
      </template>
    </section>
  </div>
  <Dialog v-if="jumpDate !== undefined" title="Выбрать дату" @close="jumpDate = undefined">
    <div>
      <form class="form-grid" @submit.prevent="openDay">
        <label class="full">
          Дата
          <input v-model="jumpDate" type="date" min="0001-01-01" max="9999-12-31" required />
        </label>
        <button class="btn primary full">Перейти к дню</button>
      </form>
    </div>
  </Dialog>
  <Dialog v-if="showSlots" title="Свободные окна" @close="showSlots = false">
    <p>{{ range }} · {{ db.settings.duration }} мин</p>
    <p class="mt-1 text-[var(--sub)]">
      Учитываются все занятия с {{ db.settings.start }} до {{ db.settings.end }}.
    </p>
    <div v-for="{ date, times } in openings" :key="date" class="mt-4">
      <h3 class="font-bold mb-2">{{ longDate(date) }}</h3>
      <div class="slots" role="group" :aria-label="longDate(date)">
        <button v-for="t in times" :key="t" @click="create(date, stamp(t))">{{ stamp(t) }}</button>
      </div>
    </div>
    <p v-if="!openings.length" class="mt-4">На выбранные даты свободных окон не осталось.</p>
  </Dialog>
  <Dialog v-if="preview" title="Об уроке" class="lesson-preview" @close="preview = undefined">
    <h3 class="text-xl">{{ name(preview.studentId) }}</h3>
    <p class="my-2">{{ preview.topic }}</p>
    <p>{{ longDate(preview.date) }} · {{ preview.time }} – {{ endLabel(preview) }}</p>
    <p class="my-4">{{ statusOf(preview) }} · {{ preview.duration }} мин</p>
    <p v-if="preview.objective" class="mb-4">{{ preview.objective }}</p>
    <div class="grid gap-3">
      <button class="btn primary" @click="go('lesson', preview.id)">Открыть урок</button>
      <button
        v-if="write"
        class="btn secondary"
        @click="
          () => {
            form = { lesson: preview }
            preview = undefined
          }
        "
      >
        Изменить расписание
      </button>
    </div>
  </Dialog>
  <LessonForm
    v-if="form"
    v-bind="form"
    :student-id="student || undefined"
    @saved="reveal($event.date)"
    @close="form = undefined"
  />
</template>
<style scoped>
.date-jump,
.clear-filters {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: var(--target);
  color: var(--accent-ink);
  font-weight: 800;
}
.date-jump:hover,
.clear-filters:hover {
  text-decoration: underline;
}
.clear-filters {
  margin-top: -8px;
  margin-bottom: 4px;
}
.calendar {
  min-width: 0;
  container-type: inline-size;
}
.period,
.period-controls,
.appointment,
.open-entry,
.slots {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.period,
.appointment {
  justify-content: space-between;
}
.period h2,
.day-title,
.month > strong {
  font-weight: 800;
  text-transform: capitalize;
}
.month,
.timetable,
.strip {
  display: grid;
  overflow: hidden;
}
.month > strong,
.day-title {
  min-height: 44px;
  display: grid;
  place-items: center;
}
.month > div {
  min-height: 118px;
  border: 1px solid var(--shade);
  padding: 4px;
  position: relative;
}
.outside {
  background: var(--shade);
  color: var(--sub);
}
.number,
.add-day,
.slots button {
  min-height: 44px;
  min-width: 44px;
  border-radius: 10px;
  font-weight: 700;
}
.add-day {
  position: absolute;
  right: 2px;
  top: 3px;
  display: grid;
  place-items: center;
}
.month .month-event {
  display: block;
  width: 100%;
  margin-bottom: 4px;
  text-align: left;
  overflow-wrap: anywhere;
}
.strip {
  grid-template-columns: repeat(7, minmax(0, 1fr));
  margin-bottom: 10px;
}
.strip button,
.number {
  display: grid;
  place-items: center;
  padding: 6px 0;
  gap: 3px;
  text-transform: capitalize;
}
.strip b {
  font-size: 16px;
}
i {
  border-radius: 50%;
  width: 5px;
  height: 5px;
  background: currentColor;
}
.selected {
  background: var(--forest);
  color: var(--on-action);
  border-radius: 12px;
}
.calendar-help {
  font-size: var(--type-caption);
  color: var(--sub);
  margin-bottom: 10px;
}
@media (pointer: coarse) {
  .calendar-help:not(:has(+ section :focus-visible)) {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
}
.timetable {
  font-size: 13px;
  overflow: auto;
}
.today {
  background: color-mix(in srgb, var(--tint) 48%, var(--white));
}
.day-title.today {
  color: var(--accent-ink);
  box-shadow: inset 0 -3px var(--action);
}
.day-column {
  position: relative;
  border-left: 1px solid var(--border);
}
.hour,
.hour-list > div {
  border-top: 1px solid var(--border);
}
.hour-list > div {
  padding: 5px;
  color: var(--sub);
  font-variant-numeric: tabular-nums;
}
.hour button {
  height: 100%;
  width: 100%;
  display: grid;
  place-items: center;
  color: transparent;
}
.hour button:is(.free, :hover, :focus-visible),
.slots button {
  background: var(--tint);
  color: var(--accent-ink);
}
.now {
  position: absolute;
  left: 0;
  right: 0;
  border-top: 2px solid var(--red);
  pointer-events: none;
}
.now:before {
  content: '';
  position: absolute;
  top: -5px;
  left: -4px;
  width: 8px;
  height: 8px;
  background: var(--red);
  border-radius: 50%;
}
.slot {
  position: absolute;
  min-width: 0;
  padding: 1px;
  container-type: inline-size;
}
.slot .event-card.badge {
  width: 100%;
  height: 100%;
  overflow: hidden;
  white-space: normal;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: flex-start;
  padding: 6px;
  line-height: 1.25;
}
.slot .event-card span {
  margin-top: 2px;
  width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  flex-shrink: 0;
}
.slot .event-card :is(strong, span) {
  pointer-events: none;
}
.slot .event-card strong {
  max-width: calc(100% - 20px);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.slot .event-card .event-topic {
  white-space: normal;
  font-weight: 500;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.slot .event-card .event-status {
  font-weight: 700;
}
@container (min-width: 360px) {
  .single .slot .event-card.badge {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 2px 12px;
    padding-right: 50px;
    align-content: start;
  }
  .single .slot .event-card strong {
    max-width: 100%;
  }
  .single .event-topic {
    grid-area: 2 / 2;
  }
  .single .event-status {
    grid-area: 2 / 1;
  }
}
.slot .event-card[draggable='true'] {
  cursor: grab;
}
.peek,
.resize {
  position: absolute;
  display: grid;
  place-items: center;
  color: var(--text);
  border-radius: 6px;
}
.peek {
  top: 0;
  right: 0;
  width: 36px;
  height: 36px;
}
.peek:hover,
.resize:hover {
  background: var(--control-hover);
}
.resize {
  left: 10%;
  width: 80%;
  bottom: 0;
  height: 20px;
  cursor: ns-resize;
  touch-action: none;
}
@media (pointer: coarse) {
  .peek {
    width: var(--target);
    height: var(--target);
  }
  .resize {
    display: none;
  }
}
@container (max-width: 359px) {
  .slot .event-card.badge {
    padding: 5px;
  }
  .slot.short .event-card .event-topic,
  .single .slot .event-card .event-topic {
    -webkit-line-clamp: 1;
  }
  .single .slot.short .event-card .event-topic {
    display: none;
  }
}
@container (min-width: 360px) {
  .single .slot.short .event-card .event-topic {
    -webkit-line-clamp: 1;
  }
}
.resize:after {
  content: '';
  height: 3px;
  opacity: 0.5;
  width: 22px;
  border-radius: 3px;
  background: currentColor;
}
.resize b {
  position: absolute;
  bottom: 10px;
  z-index: 3;
  background: var(--forest);
  color: var(--on-action);
  padding: 5px;
  border-radius: 6px;
}
.agenda .day-title {
  color: var(--accent-ink);
}
.agenda > div {
  margin-bottom: 12px;
}
.appointment {
  padding: 12px;
  margin-bottom: 8px;
  flex-wrap: nowrap;
}
.open-entry {
  flex: 1;
  min-width: 0;
  text-align: left;
  font-weight: 800;
  align-items: start;
  gap: 18px;
  flex-wrap: nowrap;
}
.open-entry small {
  display: block;
  font-size: 13px;
  color: var(--sub);
  font-weight: 500;
  margin: 3px 0;
}
summary {
  padding: 12px 0;
  font-weight: 700;
  cursor: pointer;
}
.slots button {
  padding: 0 12px;
}
@container (max-width:859px) {
  .period {
    flex-direction: column;
    align-items: stretch;
  }
  .period-controls {
    justify-content: space-between;
    gap: 0;
  }
  .segmented button {
    flex: 1;
  }
  .month .add-day {
    position: static;
  }
}
@container (max-width:559px) {
  .period h2 {
    flex: 1;
    font-size: 13px;
  }
  .period-controls .btn,
  .period .segmented button {
    padding-inline: 6px;
    font-size: 13px;
  }
  .month > div {
    min-height: 52px;
    padding: 1px;
  }
  .number {
    width: 100%;
    min-width: 0;
  }
  .strip button {
    font-size: 12px;
  }
}
@media (min-width: 621px) {
  .app-shell .lesson-preview[open] {
    margin: 0 0 0 auto;
    height: 100dvh;
    max-height: 100dvh;
    width: min(410px, 95vw);
    border-radius: 18px 0 0 18px;
  }
}
</style>
