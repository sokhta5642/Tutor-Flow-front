<script setup lang="ts">
import { computed, ref } from 'vue'
import { levels, type Student, type Lesson } from '../shared/schema'
import { format, longDate, shift } from '../shared/domain'
import { useSpace } from '../app/workspace'
import Panel from '../ui/Panel.vue'
const props = defineProps<{ student: Student; completed: Lesson[]; chart?: boolean }>()
const { today } = useSpace()
const days = computed(() =>
  Array.from({ length: 28 }, (_, i) => {
    const date = shift(today.value, i - 27)
    const events = props.completed.filter((l) => l.date === date)
    const present = events.filter((l) => l.attendance === 'Присутствовал').length
    return {
      date,
      present,
      n: events.length,
      title:
        longDate(date) +
        ' · ' +
        (events.map((l) => l.topic + ' — ' + (l.attendance || 'Без отметки')).join(', ') ||
          'Нет занятий'),
    }
  }),
)
const topics = computed(() => Array.from(new Set(props.student.progress.map((x) => x.topic))))
const selected = ref('')
const selectedDay = ref('')
const detail = computed(() => days.value.find((d) => d.date === selectedDay.value))
const series = computed(() =>
  props.student.progress
    .filter((x) => x.topic === (selected.value || topics.value[0]))
    .reverse()
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-8),
)
</script>
<template>
  <Panel
    v-if="!chart"
    title="Посещения за 4 недели"
    :hint="format(days[0].date) + ' — ' + format(today)"
  >
    <div class="heat">
      <component
        :is="d.n ? 'button' : 'span'"
        v-for="d in days"
        :key="d.date"
        :title="d.title"
        :aria-label="d.title"
        :role="d.n ? undefined : 'img'"
        :aria-pressed="d.n ? selectedDay === d.date : undefined"
        @click="d.n && (selectedDay = selectedDay === d.date ? '' : d.date)"
        :class="{
          all: d.n && d.n === d.present,
          miss: d.n && !d.present,
          mixed: d.n && d.present && d.present < d.n,
        }"
      >
        {{ d.date.slice(-2) }}{{ d.n ? (d.present === d.n ? '✓' : d.present ? '±' : '−') : '' }}
      </component>
    </div>
    <p class="text-xs px-4 pb-4 text-[var(--sub)]">✓ Был · − Пропуск · ± Частично</p>
    <p v-if="detail" class="px-4 pb-4" role="status">{{ detail.title }}</p>
  </Panel>
  <Panel v-if="chart && topics.length" title="Динамика освоения">
    <div class="px-4 pb-4">
      <select
        class="w-full min-w-0 truncate"
        aria-label="Тема графика"
        :value="selected || topics[0]"
        @change="selected = ($event.target as HTMLSelectElement).value"
      >
        <option v-for="t in topics" :key="t">{{ t }}</option>
      </select>
      <div v-for="(p, i) in series" :key="i" class="mt-4">
        <div class="flex flex-wrap justify-between gap-1 text-sm">
          <span>{{ format(p.date) }}</span>
          <strong>{{ p.level }}</strong>
        </div>
        <div class="scale">
          <i v-for="n in 5" :key="n" :class="{ marked: n <= levels.indexOf(p.level) + 1 }" />
        </div>
      </div>
      <p v-if="series.length === 1" class="text-xs mt-3 text-[var(--sub)]">
        Пока одна отметка по этой теме
      </p>
    </div>
  </Panel>
</template>
<style scoped>
.heat {
  padding: 0 16px 12px;
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}
.heat > * {
  background: var(--shade);
  padding: 7px 0;
  text-align: center;
  border-radius: 6px;
  color: var(--sub);
  font-size: 12px;
  display: grid;
  align-items: center;
  min-height: 36px;
  font-weight: 700;
}
.heat button[aria-pressed='true'] {
  box-shadow: inset 0 0 0 2px var(--accent-ink);
}
@media (pointer: coarse) {
  .heat > * {
    min-height: 44px;
  }
}
.heat .all {
  background: var(--positive);
  color: var(--green);
}
.heat .miss {
  background: var(--danger);
  color: var(--red);
}
.heat .mixed {
  background: var(--caution);
  color: var(--amber);
}
.scale {
  display: flex;
  gap: 4px;
  margin-top: 6px;
}
.scale i {
  height: 7px;
  border-radius: 3px;
  flex: 1;
  background: var(--shade);
}
.scale .marked {
  background: var(--accent-ink);
}
</style>
