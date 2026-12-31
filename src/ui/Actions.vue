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
    :title="removing?.title || 'Удалить запись?'"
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
    <p class="my-2">{{ removing?.detail }}</p>
    <p>Отменить действие будет невозможно.</p>
    <div class="modal-actions">
      <button
        type="button"
        class="btn secondary"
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
        Подтвердить удаление
      </button>
    </div>
  </Dialog>
</template>
