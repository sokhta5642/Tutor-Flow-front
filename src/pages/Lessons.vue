<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { format } from '../shared/domain'
import { useSpace, useFilter } from '../app/workspace'
import Heading from '../ui/Heading.vue'
import StatusFilter from '../ui/StatusFilter.vue'
import LessonList from '../modules/LessonList.vue'
import LessonForm from '../modules/LessonForm.vue'
const { lessons, write, statusOf } = useSpace()
const create = ref(false),
  tab = useFilter<string>('lessons.tab', '')
const route = useRoute()
const router = useRouter()
const month = computed(() => {
  const m = route.query.month
  return typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : ''
})
function reset() {
  tab.value = ''
  if (month.value) router.replace({ query: {} })
}
const items = computed(() => {
  const live = [],
    pending = [],
    upcoming = [],
    history = []
  for (const lesson of lessons.value) {
    if (month.value && !lesson.date.startsWith(month.value)) continue
    const status = statusOf(lesson)
    if (tab.value && status !== tab.value) continue
    if (status === 'Идёт сейчас') live.push(lesson)
    else if (status === 'Нужны итоги') pending.push(lesson)
    else if (status === 'Завершён' || status === 'Отменён') history.push(lesson)
    else upcoming.push(lesson)
  }
  return [...live, ...pending.reverse(), ...upcoming, ...history.reverse()]
})
</script>
<template>
  <Heading
    title="Уроки"
    subtitle="Планы, результаты и история занятий"
    :action="write ? 'Создать урок' : ''"
    @create="create = true"
  />
  <button v-if="month" class="clear-filters" @click="reset">
    {{ format(month + '-01', { month: 'long', year: 'numeric' }) }} · Сбросить фильтры
  </button>
  <StatusFilter
    v-model="tab"
    label="Статус урока"
    :options="{
      '': 'Все уроки',
      'Идёт сейчас': 'Идёт сейчас',
      'Нужны итоги': 'Нужны итоги',
      Запланирован: 'Запланированные',
      Перенесён: 'Перенесённые',
      Завершён: 'Завершённые',
      Отменён: 'Отменённые',
    }"
  />
  <div v-if="!items.length && (tab || month)" class="card empty-state">
    <p role="status">
      {{
        tab === 'Идёт сейчас'
          ? 'Сейчас занятий нет'
          : tab
            ? 'Нет уроков со статусом «' + tab + '»'
            : 'В этом месяце уроков нет'
      }}
    </p>
    <button class="btn secondary mt-3" @click="reset">Показать все уроки</button>
  </div>
  <LessonList v-else :key="month + tab" :scope="'all.' + month + tab" :items="items" />
  <LessonForm v-if="create" @close="create = false" />
</template>
