<script setup lang="ts">
import { useDraft } from '../app/drafts'
import { reactive, computed, ref, watch } from 'vue'
import type { Lesson, Draft } from '../shared/schema'
import {
  availability,
  fullName,
  planned,
  conflict,
  longDate,
  lessonStart,
  clockTime,
} from '../shared/domain'
import { draft, useSpace } from '../app/workspace'
import Dialog from '../ui/Dialog.vue'
import Actions from '../ui/Actions.vue'
const props = defineProps<{
  lesson?: Lesson
  date?: string
  time?: string
  studentId?: number
  change?: Partial<Pick<Lesson, 'date' | 'time' | 'duration'>>
}>()
const emit = defineEmits<{ close: []; saved: [data: Draft<'lessons'>] }>()
const { name, lessons, db, go, run, error, busy, today } = useSpace()
error.value = ''
const original = props.lesson
const nextSlot =
  original || props.time
    ? undefined
    : availability(db.value.settings, lessons.value, new Date()).suggest(props.date)
const suggested = !props.date || props.date === nextSlot?.date ? nextSlot : undefined
const initial = {
  date: suggested?.date ?? props.date ?? today.value,
  time: props.time ?? suggested?.time ?? '',
  studentId: props.studentId || 0,
  topic: '',
  duration: db.value.settings.duration,
  status: 'Запланирован' as const,
}
const pendingDraft = ref<Draft<'lessons'>>()
const form = reactive<Draft<'lessons'>>(original ? draft(original) : { ...initial })
if (props.change) Object.assign(form, props.change)
const recovery = useDraft(
  original
    ? ''
    : 'new-lesson.' + (props.studentId || 0) + '.' + (props.date || '') + '.' + (props.time || ''),
  () => form,
  (data) => {
    if (
      (props.date && data.date !== initial.date) ||
      (props.time && data.time !== props.time) ||
      (props.studentId && data.studentId !== props.studentId)
    )
      pendingDraft.value = data
    else Object.assign(form, data)
  },
  () => null,
)
function restore(choice: 'selected' | 'saved' | 'new') {
  if (!pendingDraft.value) return
  const saved = pendingDraft.value
  pendingDraft.value = undefined
  if (choice === 'new') {
    recovery.discard()
    return
  }
  Object.assign(
    form,
    saved,
    choice === 'selected'
      ? {
          date: initial.date,
          time: initial.time,
          duration: initial.duration,
          studentId: props.studentId || saved.studentId,
        }
      : {},
  )
  recovery.persist()
}
function close() {
  error.value = ''
  emit('close')
}
function cancel() {
  recovery.discard()
  close()
}
const clashes = computed(() => lessons.value.filter((l) => l.id !== original?.id && conflict(form, l)))
const confirmOverlap = ref(false)
watch(clashes, () => {
  confirmOverlap.value = false
})
async function save(confirmed = false) {
  if (busy.value) return
  if (!db.value.students.some((s) => s.id === form.studentId)) {
    error.value = 'Выберите ученика'
    return
  }
  if (clashes.value.length && !confirmed) {
    confirmOverlap.value = true
    return
  }
  confirmOverlap.value = false
  const data = { ...form }
  if (
    original &&
    planned(original) &&
    form.status !== 'Отменён' &&
    (original.date !== form.date || original.time !== form.time)
  )
    data.status = 'Перенесён'
  if (
    await run(
      (c) => c.save('lessons', data, original?.id),
      original ? 'Расписание обновлено' : 'Урок добавлен в календарь',
    )
  ) {
    emit('saved', data)
    cancel()
    if (!original) go('calendar', undefined, { date: data.date })
  }
}
</script>
<template>
  <Dialog
    workspace
    :guard="!!original"
    :title="original ? 'Изменить расписание' : 'Запланировать урок'"
    :error="error"
    :busy="busy"
    @close="close"
  >
    <div v-if="pendingDraft" class="grid gap-3">
      <h3 class="font-bold">Найден другой черновик</h3>
      <p>
        Выбрано — {{ longDate(initial.date) }}, {{ initial.time || 'время не задано' }} ·
        {{ initial.duration }} мин {{ props.studentId ? ' · ' + name(props.studentId) : '' }}
      </p>
      <p>
        Черновик — {{ pendingDraft.date ? longDate(pendingDraft.date) : 'без даты' }},
        {{ pendingDraft.time || 'без времени' }} · {{ pendingDraft.duration }} мин
        {{ pendingDraft.studentId ? ' · ' + name(pendingDraft.studentId) : '' }} ·
        {{ pendingDraft.topic || 'без темы' }}
      </p>
      <button class="btn primary" @click="restore('selected')">Использовать выбранное время</button>
      <button class="btn secondary" @click="restore('saved')">Восстановить весь черновик</button>
      <button class="min-h-11 text-[var(--red)]" @click="restore('new')">
        Удалить черновик и начать заново
      </button>
    </div>
    <div v-else-if="!db.students.length">
      <p>Сначала добавьте ученика.</p>
      <button class="btn primary mt-4" @click="go('students')">Перейти к ученикам</button>
    </div>
    <form v-else @submit.prevent="save()">
      <small role="status" v-if="recovery.status.value">{{ recovery.status.value }}</small>
      <p v-if="!original && !recovery.status.value && !props.time" class="mb-3 text-[var(--sub)]">
        {{
          suggested
            ? 'Ближайшее свободное время — ' + longDate(suggested.date) + ', ' + suggested.time
            : props.date
              ? 'На выбранный день нет свободных окон. Укажите время вручную или измените дату.'
              : 'В расписании нет подходящего окна. Укажите время вручную.'
        }}
      </p>
      <fieldset class="form-grid" :disabled="busy">
        <label class="full">
          Ученик
          <select v-model="form.studentId" required :disabled="!!original">
            <option disabled :value="0">Выберите ученика</option>
            <option v-for="s in db.students" :key="s.id" :value="s.id">
              {{ fullName(s) }} · {{ s.subject }}
            </option>
          </select>
        </label>
        <label class="full">
          Тема урока
          <input
            v-model.trim="form.topic"
            required
            maxlength="180"
            placeholder="Например, квадратные уравнения"
          />
        </label>
        <label>
          Дата
          <input v-model="form.date" type="date" required />
        </label>
        <label>
          Время
          <input v-model="form.time" type="time" required />
        </label>
        <label>
          Длительность
          <select v-model="form.duration">
            <option v-for="n in [45, 60, 90]" :key="n" :value="n">{{ n }} минут</option>
          </select>
        </label>
        <label v-if="original && original.status !== 'Завершён'">
          Статус
          <select v-model="form.status">
            <option>Запланирован</option>
            <option>Перенесён</option>
            <option>Отменён</option>
          </select>
        </label>
      </fieldset>
      <p v-if="clashes.length" class="clash" role="status">
        В это время есть другие занятия. Для сохранения потребуется подтверждение.
        <span class="block" v-for="l in clashes" :key="l.id">
          {{ l.time }} · {{ name(l.studentId) }} · {{ l.topic }}
        </span>
      </p>
      <Actions
        kind="lessons"
        :id="original?.id"
        :label="original ? 'Сохранить изменения' : 'Запланировать'"
        :cancel-label="recovery.status.value ? 'Удалить черновик' : undefined"
        @cancel="cancel"
      />
    </form>
    <Dialog v-if="confirmOverlap" title="Занятия пересекаются" @close="confirmOverlap = false">
      <p>
        {{ name(form.studentId) }} · {{ longDate(form.date) }},
        <span class="whitespace-nowrap">
          {{ form.time }}–{{ clockTime(lessonStart(form) + form.duration * 60000) }}
        </span>
      </p>
      <div class="clash">
        <strong>В это время уже запланировано</strong>
        <p v-for="l in clashes" :key="l.id" class="mt-1">
          {{ longDate(l.date) }},
          <span class="whitespace-nowrap">
            {{ l.time }}–{{ clockTime(lessonStart(l) + l.duration * 60000) }}
          </span>
          · {{ name(l.studentId) }} · {{ l.topic }}
        </p>
      </div>
      <div class="modal-actions flex-wrap">
        <button type="button" class="btn secondary" @click="confirmOverlap = false">
          Изменить время
        </button>
        <button type="button" class="btn primary" :disabled="busy" @click="save(true)">
          Сохранить с пересечением
        </button>
      </div>
    </Dialog>
  </Dialog>
</template>
<style scoped>
.clash {
  padding: 12px;
  background: var(--caution);
  color: var(--amber);
  margin-top: 12px;
  border-radius: 10px;
}
</style>
