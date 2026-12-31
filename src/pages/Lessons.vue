<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSpace, useFilter } from '../app/workspace'
import Heading from '../ui/Heading.vue'
import StatusFilter from '../ui/StatusFilter.vue'
import LessonList from '../modules/LessonList.vue'
import LessonForm from '../modules/LessonForm.vue'
const { lessons, write, statusOf } = useSpace()
const create = ref(false),
  tab = useFilter<string>('lessons.tab', '')
const items = computed(() => {
  const live = [],
    pending = [],
    upcoming = [],
    history = []
  for (const lesson of lessons.value) {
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
  <LessonList :key="tab" :scope="'all.' + tab" :items="items" />
  <LessonForm v-if="create" @close="create = false" />
</template>
