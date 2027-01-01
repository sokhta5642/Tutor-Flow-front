<script setup lang="ts">
import type { Lesson } from '../shared/schema'
import { useSpace, useFilter } from '../app/workspace'
import { format, initials } from '../shared/domain'
import Icon from '../ui/Icon.vue'
import Badge from '../ui/Badge.vue'
import Pager from '../ui/Pager.vue'
const props = defineProps<{ items: Lesson[]; scope: string }>()
const { student, name, go, statusOf, today } = useSpace()
const page = useFilter<number>('lesson-page.' + props.scope, 1)
</script>
<template>
  <div class="table-card lesson-list">
    <button
      v-for="l in items.slice((page - 1) * 10, page * 10)"
      :key="l.id"
      @click="go('lesson', l.id)"
    >
      <div class="date-box">
        <strong>{{ Number(l.date.slice(8)) }}</strong>
        <span>{{ format(l.date, { month: 'short' }).toUpperCase() }}</span>
      </div>
      <div class="person">
        <div v-if="student(l.studentId)" :data-avatar="l.studentId % 5" class="avatar small">
          {{ initials(student(l.studentId)!) }}
        </div>
        <div>
          <strong>{{ name(l.studentId) }}</strong>
          <span>{{ student(l.studentId)?.subject }}</span>
        </div>
      </div>
      <div>
        <strong>
          <template v-if="!l.date.startsWith(today.slice(0, 4))">
            {{ l.date.slice(0, 4) }} г. ·
          </template>
          {{ l.time }} · {{ l.duration }} мин
        </strong>
        <span>{{ l.topic }}</span>
        <span v-if="l.status === 'Завершён' && l.attendance">{{ l.attendance }}</span>
      </div>
      <Badge :label="statusOf(l)" />
      <Icon name="arrow" />
    </button>
    <p v-if="!items.length" class="empty-state">Уроков пока нет</p>
  </div>
  <Pager v-model="page" :count="items.length" :size="10" />
</template>
<style scoped>
@media (max-width: 620px) {
  .lesson-list > button {
    grid-template-columns: 48px minmax(0, 1fr) 18px;
    gap: 4px 12px;
    padding: 14px 12px;
  }
  .lesson-list .date-box {
    align-self: start;
    grid-row: 1/4;
  }
  .lesson-list .person :is(.avatar, span) {
    display: none;
  }
  .lesson-list > button > svg {
    grid-row: 1/4;
  }
  .lesson-list button > div:nth-child(3) span {
    margin-top: 2px;
  }
  .lesson-list .badge {
    margin-top: 2px;
  }
}
</style>
