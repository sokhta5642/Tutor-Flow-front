<script setup lang="ts">
import { ref, computed, inject } from 'vue'
import Dialog from './Dialog.vue'
import { useSpace } from '../app/workspace'
import type { Entity } from '../shared/schema'
const props = defineProps<{ kind?: Entity; id?: number; label?: string; cancelLabel?: string }>()
const emit = defineEmits<{ cancel: []; deleted: [] }>()
const { run, busy, error, go, db, name } = useSpace()
const closeEdit = inject<() => void>('closeEditedDialog')
const markSaved = inject<() => void>('markDialogSaved')
const removing = computed(() => {
  const { kind, id } = props
  if (!kind || !id) return
  const item = db.value[kind].find((r) => r.id === id)
  if (!item) return
  if ('first' in item)
    return {
      title: 'Удалить ученика?',
      label: name(id),
      detail: 'Вместе с профилем удалятся цели, заметки и история прогресса.',
    }
  if ('topic' in item)
    return {
      title: 'Удалить урок?',
      label: name(item.studentId) + ' · ' + item.topic + ' · ' + item.date + ' ' + item.time,
      detail: 'Урок и его записи исчезнут из расписания и истории.',
    }
  if ('studentIds' in item)
    return {
      title: 'Удалить материал?',
      label: item.title,
      detail: 'Материал исчезнет из библиотеки и профилей всех назначенных учеников.',
    }
  return {
    title: 'Удалить задание?',
    label: name(item.studentId) + ' · ' + item.title,
    detail: 'Задание и комментарий исчезнут из профиля ученика.',
  }
})
const dependencies = computed(() => {
  if (props.kind !== 'students' || !props.id) return []
  const id = props.id
  return [
    { tab: 'Уроки', count: db.value.lessons.filter((l) => l.studentId === id).length },
    { tab: 'Домашние задания', count: db.value.homework.filter((h) => h.studentId === id).length },
    { tab: 'Материалы', count: db.value.materials.filter((m) => m.studentIds.includes(id)).length },
  ].filter((group) => group.count)
})
const linkedLessons = computed(() =>
  props.kind === 'materials' && props.id
    ? db.value.lessons.filter((l) => l.materialId === props.id)
    : [],
)
const confirm = ref(false)
async function remove() {
  const { kind, id } = props
  if (!kind || !id || !(await run((c) => c.remove(kind, id), 'Запись удалена'))) return
  markSaved?.()
  if (kind === 'students' || kind === 'lessons') go(kind)
  else emit('deleted')
}
</script>
<template>
  <div class="modal-actions flex-wrap">
    <button
      v-if="id && kind"
      type="button"
      class="text-red-800 mr-auto"
      :disabled="busy"
      @click="
        () => {
          confirm = true
          error = ''
        }
      "
    >
      Удалить
    </button>
    <button
      type="button"
      class="btn secondary"
      :disabled="busy"
      @click="id && closeEdit ? closeEdit() : emit('cancel')"
    >
      {{ cancelLabel || 'Отмена' }}
    </button>
    <button type="submit" class="btn primary" :disabled="busy">
      {{ busy ? 'Сохранение…' : label || 'Сохранить' }}
    </button>
  </div>
  <Dialog
    v-if="confirm"
    :title="
      linkedLessons.length
        ? 'Материал используется в уроках'
        : dependencies.length
          ? 'У ученика есть связанные записи'
          : removing?.title || 'Удалить запись?'
    "
    :error="error"
    :busy="busy"
    @close="
      () => {
        confirm = false
        error = ''
      }
    "
  >
    <strong>{{ removing?.label }}</strong>
    <template v-if="dependencies.length || linkedLessons.length">
      <p v-if="linkedLessons.length" class="my-2">
        Откройте каждый урок в новой вкладке. В разделе «План и материалы» выберите «Не выбран» и
        сохраните урок.
      </p>
      <p v-else class="my-2">Сначала разберите связанные записи. Разделы откроются в новой вкладке.</p>
      <RouterLink
        v-for="lesson in linkedLessons"
        :key="lesson.id"
        :to="{ name: 'lesson', params: { id: lesson.id } }"
        target="_blank"
        rel="noopener"
        class="flex items-center min-h-11 underline text-[var(--accent-ink)]"
      >
        {{ name(lesson.studentId) }} · {{ lesson.topic }} · {{ lesson.date }}, {{ lesson.time }}
      </RouterLink>
      <RouterLink
        v-for="group in dependencies"
        :key="group.tab"
        :to="{ name: 'student', params: { id }, query: { tab: group.tab } }"
        target="_blank"
        rel="noopener"
        class="flex items-center min-h-11 underline text-[var(--accent-ink)]"
      >
        {{ group.tab }} ({{ group.count }})
      </RouterLink>
      <div class="modal-actions">
        <button type="button" class="btn secondary" @click="confirm = false">
          {{ linkedLessons.length ? 'Вернуться к материалу' : 'Вернуться к профилю' }}
        </button>
      </div>
    </template>
    <template v-else>
      <p class="my-2">{{ removing?.detail }}</p>
      <p>Отменить действие будет невозможно.</p>
      <div class="modal-actions">
        <button
          type="button"
          class="btn secondary"
          :disabled="busy"
          @click="
            () => {
              confirm = false
              error = ''
            }
          "
        >
          Оставить
        </button>
        <button type="button" class="btn destructive" :disabled="busy" @click="remove">
          {{ busy ? 'Удаление…' : 'Подтвердить удаление' }}
        </button>
      </div>
    </template>
  </Dialog>
</template>
