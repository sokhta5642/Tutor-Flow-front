<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { api, message } from '../shared/api'
import { useMedia } from '../app/media'
import Filters from '../ui/Filters.vue'
import { useSpace, useFilter } from '../app/workspace'
import { initials, format, fullName } from '../shared/domain'
import Heading from '../ui/Heading.vue'
import Icon from '../ui/Icon.vue'
import Badge from '../ui/Badge.vue'
import Pager from '../ui/Pager.vue'
import StudentForm from '../modules/StudentForm.vue'
const { spaceId, db, write, go, next, lessons, today } = useSpace()
const phone = useMedia('(max-width:620px)')
const add = ref(false),
  q = useFilter<string>('students.q', ''),
  subject = useFilter<string>('students.subject', ''),
  sort = useFilter<'name' | 'next'>('students.sort', 'name'),
  page = useFilter<number>('students.page', 1)
const term = ref(q.value.trim())
watch(q, (input, _, cleanup) => {
  const handle = setTimeout(() => (term.value = input.trim()), 220)
  cleanup(() => clearTimeout(handle))
})
watch([term, subject, sort], () => (page.value = 1))
const params = computed(() => ({
  q: term.value,
  subject: subject.value,
  page: page.value,
  size: 10,
  orderBy: sort.value,
}))
const { data, error, refetch } = useQuery({
  queryKey: computed(() => ['space', spaceId, 'students', params.value] as const),
  queryFn: ({ signal, queryKey }) => api.space(spaceId).students(queryKey[3], signal),
})
const shown = computed(
  () =>
    data.value?.items.map((s) => ({
      s,
      next: next(s.id),
      total: lessons.value.filter((l) => l.studentId === s.id).length,
    })) || [],
)
</script>
<template>
  <Heading
    title="Ученики"
    :subtitle="'Всего учеников: ' + db.students.length"
    :action="write ? 'Добавить ученика' : ''"
    @create="add = true"
  />
  <div class="list-toolbar">
    <div class="search-field">
      <Icon name="search" />
      <input v-model="q" aria-label="Поиск ученика по имени" placeholder="Поиск по имени" />
    </div>
    <Filters
      :active="!!subject || sort !== 'name'"
      @reset="
        () => {
          subject = ''
          sort = 'name'
        }
      "
    >
      <select v-model="subject" aria-label="Предмет">
        <option value="">Все предметы</option>
        <option v-for="s in new Set(db.students.map((s) => s.subject))" :key="s">{{ s }}</option>
      </select>
      <select v-model="sort" aria-label="Сортировка учеников">
        <option value="name">По имени</option>
        <option value="next">По дате урока</option>
      </select>
    </Filters>
  </div>
  <div class="table-card">
    <div class="student-table table-head-row">
      <span>Ученик</span>
      <span>Предмет и класс</span>
      <span>Следующий урок</span>
      <span>Всего уроков</span>
      <span>Статус</span>
      <span />
    </div>
    <template v-if="!phone">
      <button
        v-for="{ s, next: n, total } in shown"
        :key="s.id"
        class="student-table table-row"
        @click="go('student', s.id)"
      >
        <div class="person">
          <div class="avatar" :data-avatar="s.id % 5">{{ initials(s) }}</div>
          <strong>{{ fullName(s) }}</strong>
        </div>
        <div>
          <strong>{{ s.subject }}</strong>
          <span>{{ s.grade }}</span>
        </div>
        <div>
          <strong>{{ n ? format(n.date) + ', ' + n.time : 'Не запланирован' }}</strong>
        </div>
        <div>
          <strong>{{ total }}</strong>
        </div>
        <Badge :label="s.status" />
        <Icon name="arrow" />
      </button>
    </template>
    <template v-else>
      <button
        v-for="{ s, next: n, total } in shown"
        :key="'mobile' + s.id"
        class="mobile-student"
        @click="go('student', s.id)"
      >
        <span class="avatar small" :data-avatar="s.id % 5">{{ initials(s) }}</span>
        <span>
          <strong>{{ fullName(s) }}</strong>
          <small>{{ s.subject }} · {{ s.grade }}</small>
          <small>{{ s.status }} · Уроков: {{ total }}</small>
        </span>
        <span class="when">
          <strong>{{ n?.time || 'Нет планов' }}</strong>
          <small v-if="n">{{ n.date === today ? 'Сегодня' : format(n.date) }}</small>
        </span>
      </button>
    </template>
    <div v-if="error" role="alert" class="empty-state">
      {{ message(error) }}
      <button class="btn secondary" @click="refetch()">Повторить</button>
    </div>
    <p v-else-if="!data" role="status" class="empty-state skeleton">Загрузка учеников…</p>
    <div v-else-if="!shown.length" class="empty-state">
      <strong>{{ db.students.length ? 'Ученики не найдены' : 'Список учеников пуст' }}</strong>
      <button
        v-if="q || subject"
        class="btn secondary"
        @click="
          () => {
            q = ''
            subject = ''
          }
        "
      >
        Сбросить фильтры
      </button>
    </div>
  </div>
  <Pager v-if="data" v-model="page" :count="data.total" :size="10" />
  <StudentForm v-if="add" @close="add = false" />
</template>
