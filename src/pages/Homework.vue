<script setup lang="ts">
import { nextTick, ref, computed, watch } from 'vue'
import { useDraft } from '../app/drafts'
import { useRoute, useRouter } from 'vue-router'
import { draft, useSpace, useFilter } from '../app/workspace'
import { currentStatus, format, shift, fullName, initials } from '../shared/domain'
import { stages, homework as schema, type Homework, type Draft } from '../shared/schema'
import Heading from '../ui/Heading.vue'
import StatusFilter from '../ui/StatusFilter.vue'
import Dialog from '../ui/Dialog.vue'
import Actions from '../ui/Actions.vue'
import Badge from '../ui/Badge.vue'
import Pager from '../ui/Pager.vue'
const { db, homework, go, write, run, error, busy, today, student, name } = useSpace()
const router = useRouter()
const emptyState = ref<HTMLElement>()
const grid = ref<HTMLElement>()
const route = useRoute(),
  page = ref(1),
  tab = useFilter<string>('homework.tab', ''),
  form = ref<Draft<'homework'>>(),
  id = ref<number>()
const issue = ref('')
const reason = ref('')
const editableStages = stages.filter((s) => s !== 'Просрочено')
const late = computed(
  () => form.value && currentStatus({ ...form.value, id: id.value || 0 }, today.value) === 'Просрочено',
)
function validation(field: string) {
  return field === issue.value ? { 'aria-invalid': true, 'aria-describedby': 'assignment-error' } : {}
}
let pending: Draft<'homework'> | undefined
// При переходе из профиля используем отдельный черновик этого ученика.
const recipient = route.query.create && student(Number(route.query.student))?.id
const recovery = useDraft(
  recipient ? 'homework.new.' + recipient : 'homework.new',
  () => (id.value ? undefined : form.value),
  (d) => {
    pending = d
  },
  () => null,
  { skipOpening: true },
)
const shown = computed(() => homework.value.filter((h) => !tab.value || h.status === tab.value))
const filters = computed(() => ({
  '': 'Все (' + homework.value.length + ')',
  ...Object.fromEntries(stages.map((s) => [s, s])),
}))
watch(tab, () => (page.value = 1))
function open(h?: Homework) {
  issue.value = error.value = ''
  id.value = h?.id
  form.value = h
    ? draft(h)
    : (pending ?? {
        studentId: recipient || 0,
        title: '',
        assigned: today.value,
        due: shift(today.value, 7),
        description: '',
        status: 'В работе',
        comment: '',
      })
  if (form.value.status === 'Просрочено') form.value.status = 'В работе'
}
watch(
  () => route.query.edit,
  (value) => {
    if (value) {
      const h = homework.value.find((h) => h.id === Number(value))
      if (h) open(h)
      else error.value = 'Задание не найдено'
    } else form.value = undefined
  },
  { immediate: true },
)
watch(
  () => route.query.create,
  (value, previous) => {
    if (value && write) open()
    else if (previous && form.value && !route.query.edit) void close()
  },
  { immediate: true },
)
async function close(discard = false) {
  if (!id.value) {
    if (discard) recovery.discard()
    pending = !discard && recovery.status.value ? form.value : undefined
  }
  form.value = undefined
  error.value = ''
  await nextTick()
  if (route.query.edit || route.query.create) {
    const back = router.options.history.state.back
    if (typeof back === 'string') {
      const source = router.resolve(back)
      if (
        source.params.workspace === route.params.workspace &&
        ['student', 'lesson', 'dashboard'].includes(String(source.name))
      ) {
        router.back()
        return
      }
    }
    await router.replace({ name: 'homework', params: route.params })
  }
}
async function save() {
  const previousIndex = shown.value.findIndex((h) => h.id === id.value)
  const result = schema.safeParse(form.value)
  if (!result.success) {
    const problem = result.error.issues[0]
    issue.value = String(problem.path[0] || 'due')
    reason.value = issue.value === 'studentId' ? 'Выберите ученика' : problem.message
    await nextTick()
    const field = document.querySelector<HTMLElement>('dialog [aria-invalid=true]')
    field?.focus()
    field?.scrollIntoView({ block: 'center' })
    return
  }
  if (
    await run(
      (c) => c.save('homework', result.data, id.value),
      id.value ? 'Задание обновлено' : 'Задание создано',
    )
  ) {
    const fromLink = route.query.edit || route.query.create
    if (!id.value && !recipient) {
      tab.value = ''
      await nextTick()
      page.value = Math.max(1, Math.ceil(homework.value.length / 9))
    }
    const index = Math.max(0, Math.min(previousIndex, shown.value.length - 1))
    if (id.value && !fromLink) page.value = 1 + Math.floor(index / 9)
    await close(true)
    if (id.value && !fromLink) {
      const next = grid.value?.querySelectorAll<HTMLButtonElement>('.homework-card .btn')[index % 9]
      ;(next ?? emptyState.value)?.focus()
    }
  }
}
</script>
<template>
  <Heading
    title="Домашние задания"
    subtitle="Проверяйте работы и отслеживайте сроки"
    :action="write ? 'Создать задание' : ''"
    @create="open()"
  />
  <StatusFilter v-model="tab" label="Статус задания" :options="filters" />
  <div ref="grid" class="homework-grid">
    <article v-for="h in shown.slice((page - 1) * 9, page * 9)" :key="h.id" class="homework-card">
      <div class="homework-top">
        <Badge :label="h.status" />
      </div>
      <h2>{{ h.title }}</h2>
      <p>{{ h.description }}</p>
      <button class="person-line" @click="go('student', h.studentId)">
        <span v-if="student(h.studentId)" :data-avatar="h.studentId % 5" class="avatar small">
          {{ initials(student(h.studentId)!) }}
        </span>
        <strong>{{ name(h.studentId) }}</strong>
      </button>
      <div class="deadline">
        <span>Выдано {{ format(h.assigned) }}</span>
        <span>До {{ format(h.due) }}</span>
      </div>
      <button
        class="btn secondary"
        :aria-label="'Открыть задание: ' + h.title + ' · ' + name(h.studentId)"
        @click="open(h)"
      >
        Открыть задание
      </button>
    </article>
  </div>
  <div v-if="!shown.length" ref="emptyState" tabindex="-1" class="card empty-state">
    <p role="status">
      {{
        !homework.length
          ? 'Заданий пока нет'
          : tab === 'На проверке'
            ? 'Нет работ на проверке'
            : 'Нет заданий с этим статусом'
      }}
    </p>
    <button v-if="tab" class="btn secondary mt-3" @click="tab = ''">Все задания</button>
  </div>
  <Pager v-model="page" :count="shown.length" :size="9" />
  <Dialog
    workspace
    v-if="form"
    :guard="!!id"
    :title="id ? 'Домашнее задание' : 'Новое домашнее задание'"
    :busy="busy"
    :error="error"
    @close="close"
  >
    <button v-if="!db.students.length" class="btn primary" @click="go('students')">
      Сначала добавьте ученика
    </button>
    <form v-else @submit.prevent="save" @input="issue = ''">
      <small v-if="!id && recovery.status.value">{{ recovery.status.value }}</small>
      <fieldset class="form-grid" :disabled="!write || busy">
        <label class="full">
          Ученик
          <select v-model="form.studentId" :disabled="!!recipient" v-bind="validation('studentId')">
            <option :value="0" disabled>Выберите ученика</option>
            <option v-for="s in db.students" :key="s.id" :value="s.id">{{ fullName(s) }}</option>
          </select>
          <span
            v-if="issue === 'studentId'"
            id="assignment-error"
            role="alert"
            class="text-[var(--red)]"
          >
            {{ reason }}
          </span>
        </label>
        <label class="full">
          Название
          <input v-model.trim="form.title" v-bind="validation('title')" required />
          <span v-if="issue === 'title'" id="assignment-error" role="alert" class="text-[var(--red)]">
            {{ reason }}
          </span>
          <small
            v-else-if="form.title.length >= 160"
            :class="{ 'text-[var(--red)]': form.title.length > 180 }"
          >
            {{ form.title.length }} из 180 символов
          </small>
        </label>
        <label class="full">
          Описание
          <textarea
            v-model="form.description"
            v-bind="validation('description')"
            maxlength="8000"
            rows="3"
          />
          <span
            v-if="issue === 'description'"
            id="assignment-error"
            role="alert"
            class="text-[var(--red)]"
          >
            {{ reason }}
          </span>
        </label>
        <label>
          Срок выполнения
          <input
            v-model="form.due"
            v-bind="validation('due')"
            type="date"
            :min="form.assigned"
            required
          />
          <span v-if="issue === 'due'" id="assignment-error" role="alert" class="text-[var(--red)]">
            {{ reason }}
          </span>
        </label>
        <label>
          Статус
          <select v-model="form.status" v-bind="validation('status')">
            <option v-for="s in editableStages" :key="s">{{ s }}</option>
          </select>
          <small v-if="late" class="text-[var(--red)]" role="status">
            Просрочено. Перенесите срок или измените статус.
          </small>
          <span v-if="issue === 'status'" id="assignment-error" role="alert" class="text-[var(--red)]">
            {{ reason }}
          </span>
        </label>
        <label class="full">
          Комментарий преподавателя
          <textarea v-model="form.comment" v-bind="validation('comment')" maxlength="8000" />
          <span v-if="issue === 'comment'" id="assignment-error" role="alert" class="text-[var(--red)]">
            {{ reason }}
          </span>
        </label>
      </fieldset>
      <Actions
        v-if="write"
        kind="homework"
        :id="id"
        :label="id ? 'Сохранить изменения' : 'Создать'"
        :cancel-label="!id && recovery.status.value ? 'Удалить черновик' : undefined"
        @cancel="close(true)"
        @deleted="close"
      />
    </form>
  </Dialog>
</template>
