<script setup lang="ts">
import { useDraft } from '../app/drafts'
import { useForm } from 'vee-validate'
import { student, type Student, type Draft } from '../shared/schema'
import { draft, useSpace } from '../app/workspace'
import Dialog from '../ui/Dialog.vue'
import Actions from '../ui/Actions.vue'
const { record } = defineProps<{ record?: Student }>()
const emit = defineEmits<{ close: [] }>()
const { run, busy, error } = useSpace()
error.value = ''
const { defineField, handleSubmit, values, setValues } = useForm<Draft<'students'>>({
  initialValues: record
    ? draft(record)
    : {
        first: '',
        last: '',
        grade: '',
        subject: '',
        status: 'Активен',
        email: '',
        phone: '',
        about: '',
        notes: [],
        goals: [],
        progress: [],
      },
})
const [first] = defineField('first'),
  [last] = defineField('last'),
  [email] = defineField('email'),
  [phone] = defineField('phone'),
  [subject] = defineField('subject'),
  [grade] = defineField('grade'),
  [about] = defineField('about'),
  [status] = defineField('status')
const recovery = useDraft(
  record ? '' : 'student.new',
  () => values,
  (data) => setValues(data, false),
  () => null,
)
function close() {
  error.value = ''
  emit('close')
}
function cancel() {
  recovery.discard()
  close()
}
const save = handleSubmit(async (data) => {
  const result = student.safeParse(data)
  if (!result.success) {
    error.value = result.error.issues[0].message
    return
  }
  if (
    await run(
      (c) => c.save('students', result.data, record?.id),
      record ? 'Ученик обновлён' : 'Ученик добавлен',
    )
  ) {
    recovery.discard()
    emit('close')
  }
})
</script>
<template>
  <Dialog
    workspace
    :guard="!!record"
    :title="record ? 'Редактировать ученика' : 'Новый ученик'"
    :busy="busy"
    :error="error"
    @close="close"
  >
    <form @submit="save">
      <small role="status" v-if="recovery.status.value">{{ recovery.status.value }}</small>
      <div class="form-grid">
        <label>
          Имя
          <input v-model="first" required maxlength="180" placeholder="Иван" />
        </label>
        <label>
          Фамилия
          <input v-model="last" required maxlength="180" placeholder="Петров" />
        </label>
        <label>
          Предмет
          <input
            v-model="subject"
            required
            maxlength="180"
            placeholder="Например, математика"
            list="subjects"
          />
          <datalist id="subjects">
            <option>Математика</option>
            <option>Физика</option>
            <option>Подготовка к ОГЭ</option>
          </datalist>
        </label>
        <label>
          Класс
          <input
            v-model="grade"
            required
            maxlength="180"
            placeholder="Например, 5 класс"
            list="grades"
          />
          <datalist id="grades">
            <option v-for="n in 11" :key="n">{{ n }} класс</option>
          </datalist>
        </label>
        <label>
          Телефон
          <input v-model="phone" type="tel" maxlength="60" />
        </label>
        <label>
          Email
          <input v-model="email" type="email" />
        </label>
        <label v-if="record" class="full">
          Статус
          <select v-model="status">
            <option
              v-for="s in [
                'Активен',
                'Стабильный прогресс',
                'Нужно повторение',
                'Хороший темп',
                'Высокий результат',
                'Требует внимания',
              ]"
              :key="s"
            >
              {{ s }}
            </option>
          </select>
        </label>
        <label class="full">
          Об ученике
          <textarea
            v-model="about"
            rows="3"
            maxlength="8000"
            placeholder="Цели, особенности обучения..."
          />
        </label>
      </div>
      <Actions
        :id="record?.id"
        kind="students"
        :label="record ? 'Сохранить' : 'Добавить ученика'"
        :cancel-label="recovery.status.value ? 'Удалить черновик' : undefined"
        @cancel="cancel"
      />
    </form>
  </Dialog>
</template>
