<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDraft } from '../app/drafts'
import { useRoute, useRouter } from 'vue-router'
import { useSpace, draft, useFilter } from '../app/workspace'
import { format, fullName } from '../shared/domain'
import { readFile } from '../shared/file'
import { material, type Draft, type Material } from '../shared/schema'
import MaterialLink from '../modules/MaterialLink.vue'
import Filters from '../ui/Filters.vue'
import Dialog from '../ui/Dialog.vue'
import Actions from '../ui/Actions.vue'
import Heading from '../ui/Heading.vue'
import Icon from '../ui/Icon.vue'
import Pager from '../ui/Pager.vue'
const props = defineProps<{ studentId?: number }>()
const route = useRoute()
const router = useRouter()
const { write, busy, error, run, db, today, name } = useSpace()
const form = ref<Draft<'materials'>>(),
  id = ref<number>(),
  q = useFilter('material.q' + props.studentId, ''),
  category = useFilter('material.category' + props.studentId, ''),
  type = useFilter('material.type' + props.studentId, ''),
  assignee = useFilter<number>('material.assignee', 0),
  order = useFilter<string>('material.order' + props.studentId, 'recent'),
  loading = ref(false),
  page = ref(1)
let pending: Draft<'materials'> | undefined
const recovery = useDraft(
  'material.new.' + (props.studentId || 0),
  () => (id.value || !form.value ? undefined : { ...form.value, file: '', filename: '' }),
  (d) => {
    pending = d
  },
  () => null,
  { skipOpening: true },
)
const recipientQuery = ref('')
function removeRecipient(sid: number, markChanged: () => void) {
  if (!form.value) return
  form.value.studentIds = form.value.studentIds.filter((id) => id !== sid)
  markChanged()
}
const recipients = computed(() => {
  const term = recipientQuery.value.trim().toLowerCase()
  return db.value.students.filter((s) => fullName(s).toLowerCase().includes(term))
})
const types = ['Документ', 'Ссылка', 'Видео']
const library = ref(false)
const query = ref('')
const scope = computed(() => props.studentId || assignee.value)
const active = computed(
  () =>
    !!category.value ||
    !!type.value ||
    (!props.studentId && !!assignee.value) ||
    order.value !== 'recent',
)
function matches(m: Material, term: string) {
  const keyword = term.trim().toLowerCase()
  return (
    !keyword ||
    [m.title, m.category, m.filename, ...m.studentIds.map(name)].some((field) =>
      field.toLowerCase().includes(keyword),
    )
  )
}
const shown = computed(() =>
  db.value.materials
    .filter(
      (m) =>
        (scope.value === -1
          ? !m.studentIds.length
          : !scope.value || m.studentIds.includes(scope.value)) &&
        (!category.value || m.category === category.value) &&
        (!type.value || m.type === type.value) &&
        matches(m, q.value),
    )
    .sort((a, b) =>
      order.value === 'name'
        ? a.title.localeCompare(b.title, 'ru', { numeric: true })
        : b.date.localeCompare(a.date) || b.id - a.id,
    ),
)
const available = computed(() =>
  db.value.materials.filter((m) => props.studentId && !m.studentIds.includes(props.studentId)),
)
const choices = computed(() => available.value.filter((m) => matches(m, query.value)))
function reset() {
  category.value = type.value = ''
  if (!props.studentId) assignee.value = 0
  order.value = 'recent'
}
function clearSearch() {
  reset()
  q.value = ''
  page.value = 1
}
function openLibrary() {
  query.value = error.value = ''
  library.value = true
}
async function assign(m: Material) {
  const studentId = props.studentId
  if (!studentId || m.studentIds.includes(studentId)) return
  const { id, ...data } = m
  if (
    await run(
      (c) => c.save('materials', { ...data, studentIds: [...m.studentIds, studentId] }, id),
      'Материал назначен',
    )
  ) {
    clearSearch()
    const index = shown.value.findIndex((item) => item.id === id)
    if (index >= 0) page.value = 1 + Math.floor(index / 12)
    library.value = false
  }
}
watch([q, category, type, scope, order], () => (page.value = 1), { flush: 'sync' })
function open(m?: Material) {
  recipientQuery.value = ''
  error.value = ''
  id.value = m?.id
  form.value = m
    ? draft(m)
    : (pending ?? {
        title: '',
        type: 'Документ',
        category: 'Алгебра',
        url: '',
        file: '',
        filename: '',
        studentIds: scope.value > 0 ? [scope.value] : [],
        date: today.value,
      })
}
watch(
  () => route.query.create,
  (value, previous) => {
    if (value && write && !props.studentId) open()
    else if (previous && form.value && !props.studentId) close()
  },
  { immediate: true },
)
function close(discard = false) {
  if (!id.value) {
    if (discard) recovery.discard()
    pending =
      !discard && recovery.status.value && form.value
        ? { ...form.value, file: '', filename: '' }
        : undefined
  }
  form.value = undefined
  error.value = ''
  if (route.query.create && !props.studentId)
    router.replace({ query: { ...route.query, create: undefined } })
}
async function load(file?: File) {
  if (!file || !form.value || loading.value) return
  loading.value = true
  error.value = ''
  try {
    form.value.file = await readFile(file)
    delete form.value.attachment
    form.value.filename = file.name
    form.value.title ||= file.name
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
async function save() {
  if (loading.value || !form.value) return
  const data = form.value
  const result = material.safeParse({
    ...data,
    ...(data.type === 'Документ' ? { url: '' } : { file: '', filename: '', attachment: undefined }),
  })
  if (!result.success) {
    error.value = result.error.issues[0].message
    return
  }
  if (await run((c) => c.save('materials', result.data, id.value), 'Материал сохранён')) {
    close(true)
    clearSearch()
  }
}
</script>
<template>
  <Heading
    :nested="!!studentId"
    :title="studentId ? 'Назначенные материалы' : 'Материалы'"
    :subtitle="studentId ? name(studentId) : 'Документы, ссылки и видео для занятий'"
  >
    <div v-if="write" class="library-actions flex flex-wrap gap-2">
      <button v-if="studentId && available.length" class="btn secondary" @click="openLibrary">
        Назначить из библиотеки
      </button>
      <button class="btn primary" @click="open()">
        <Icon v-if="!recovery.status.value" name="plus" :size="17" />
        {{ recovery.status.value ? 'Продолжить черновик' : 'Добавить материал' }}
      </button>
    </div>
  </Heading>
  <div
    v-if="recovery.status.value && !form"
    class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--tint)] px-3 py-2"
  >
    <span>
      {{ recovery.status.value
      }}{{ pending?.type === 'Документ' ? ' · Файл нужно выбрать заново' : '' }}
    </span>
  </div>
  <div class="list-toolbar">
    <div class="search-field">
      <Icon name="search" />
      <input
        v-model="q"
        type="search"
        placeholder="Поиск"
        title="Название, категория, файл или ученик"
        aria-label="Поиск материалов"
      />
    </div>
    <Filters compact :active="active" @reset="reset">
      <select v-if="!studentId" v-model="assignee" aria-label="Назначение материала">
        <option :value="0">Все материалы</option>
        <option :value="-1">Не назначены</option>
        <option v-for="s in db.students" :key="s.id" :value="s.id">{{ fullName(s) }}</option>
      </select>
      <select v-model="category" aria-label="Категория">
        <option value="">Все категории</option>
        <option v-for="c in new Set(db.materials.map((m) => m.category))" :key="c">
          {{ c }}
        </option>
      </select>
      <select v-model="type" aria-label="Тип">
        <option value="">Все типы</option>
        <option v-for="t in types" :key="t">{{ t }}</option>
      </select>
      <select v-model="order" aria-label="Сортировка материалов">
        <option value="recent">Сначала новые</option>
        <option value="name">По названию</option>
      </select>
    </Filters>
  </div>
  <div class="flex flex-wrap items-center justify-between gap-x-3 mb-3 text-[var(--sub)]">
    <span role="status">
      Материалов: {{ shown.length }}{{ category ? ' · ' + category : '' }}{{ type ? ' · ' + type : ''
      }}{{ order === 'name' ? ' · По названию' : ''
      }}{{ !studentId && assignee ? ' · ' + (assignee === -1 ? 'Не назначены' : name(assignee)) : '' }}
    </span>
    <button
      v-if="shown.length && (active || q)"
      class="min-h-11 font-bold text-[var(--accent-ink)]"
      @click="clearSearch"
    >
      Сбросить поиск и фильтры
    </button>
  </div>
  <div class="material-grid large">
    <article v-for="m in shown.slice((page - 1) * 12, page * 12)" :key="m.id" class="material-card">
      <div class="material-icon" :class="m.type === 'Документ' ? 'pdf' : 'link'">
        {{ m.type === 'Документ' ? m.filename.split('.').pop()?.toUpperCase() : m.type }}
      </div>
      <button v-if="write" class="icon-btn" :aria-label="'Изменить: ' + m.title" @click="open(m)">
        <Icon name="more" />
      </button>
      <component :is="studentId ? 'h3' : 'h2'">
        <MaterialLink :material="m" />
      </component>
      <p>
        {{ m.category }} · Добавлен {{ format(m.date) }}
        <template v-if="m.attachment">
          · {{ Math.ceil(m.attachment.size / 1024).toLocaleString('ru-RU') }} КБ
        </template>
      </p>
      <span v-if="m.studentIds.length" class="assigned-to">
        {{ m.studentIds.map(name).join(', ') }}
      </span>
      <span v-else class="assigned-to">Не назначен</span>
    </article>
  </div>
  <div v-if="!shown.length" class="card empty-state">
    <template v-if="q || active">
      Материалы не найдены
      <button class="btn secondary mt-3" @click="clearSearch">Сбросить поиск и фильтры</button>
    </template>
    <template v-else>
      {{ studentId ? 'Ученику пока не назначены материалы.' : 'Библиотека пока пуста.' }}
      <p v-if="write">Добавьте документ, ссылку или видео для занятий.</p>
    </template>
  </div>
  <Pager v-model="page" :count="shown.length" :size="12" />
  <Dialog
    v-if="library && studentId"
    workspace
    title="Назначить из библиотеки"
    :busy="busy"
    :error="error"
    @close="library = false"
  >
    <p class="mb-3">{{ name(studentId) }} · Выберите материал</p>
    <div class="form-grid mb-3">
      <input
        v-model="query"
        type="search"
        class="full"
        aria-label="Поиск в библиотеке"
        placeholder="Название, файл, ученик"
      />
    </div>
    <button
      v-for="m in choices"
      :key="m.id"
      :disabled="busy"
      class="record grid-cols-[minmax(0,1fr)_auto]"
      @click="assign(m)"
    >
      <span>
        <strong>{{ m.title }}</strong>
        {{ m.category }} · {{ m.type }}
      </span>
      <span class="font-bold text-[var(--accent-ink)]">Назначить</span>
    </button>
    <p v-if="!choices.length" role="status">Материалы не найдены</p>
  </Dialog>
  <Dialog
    workspace
    v-if="form"
    v-slot="{ markChanged }"
    :guard="!!id"
    :title="id ? 'Изменить материал' : 'Добавить материал'"
    :busy="busy || loading"
    :error="error"
    @close="close()"
  >
    <form @submit.prevent="save">
      <small v-if="!id && recovery.status.value">
        {{ recovery.status.value }} · Файлы в черновик не входят
      </small>
      <label
        v-if="form.type === 'Документ'"
        class="upload-zone cursor-pointer"
        @dragover.prevent
        @drop.prevent="load($event.dataTransfer?.files[0])"
      >
        <Icon name="upload" />
        {{ loading ? 'Чтение файла…' : form.filename || 'Перетащите файл или выберите на компьютере' }}
        <input
          type="file"
          class="max-w-full"
          accept=".pdf,.docx,.png,.jpg,.jpeg"
          @change="load(($event.target as HTMLInputElement).files?.[0])"
        />
        PDF, DOCX, PNG, JPG до 20 МБ
      </label>
      <div class="form-grid">
        <label class="full">
          Название
          <input v-model.trim="form.title" maxlength="180" required />
        </label>
        <label>
          Категория
          <input v-model.trim="form.category" maxlength="180" required />
        </label>
        <label>
          Тип
          <select v-model="form.type">
            <option v-for="t in types" :key="t">{{ t }}</option>
          </select>
        </label>
        <label v-if="form.type !== 'Документ'" class="full">
          Ссылка
          <input v-model.trim="form.url" maxlength="2048" type="url" required placeholder="https://" />
        </label>
      </div>
      <fieldset v-if="db.students.length" class="mt-4">
        <legend>Назначить ученикам · Выбрано: {{ form.studentIds.length }}</legend>
        <div v-if="form.studentIds.length" class="flex flex-wrap gap-2 my-2">
          <button
            v-for="sid in form.studentIds"
            :key="sid"
            type="button"
            class="btn secondary"
            :aria-label="'Убрать из получателей: ' + name(sid)"
            @click="removeRecipient(sid, markChanged)"
          >
            {{ name(sid) }}
            <Icon name="close" :size="14" />
          </button>
        </div>
        <input
          v-model="recipientQuery"
          @input.stop
          @change.stop
          class="w-full my-2"
          type="search"
          aria-label="Поиск получателя"
          placeholder="Имя или фамилия ученика"
        />
        <p v-if="!recipients.length" role="status">Ученики не найдены</p>
        <div class="max-h-52 overflow-y-auto p-1">
          <label v-for="s in recipients" :key="s.id" class="flex items-center gap-2 min-h-11">
            <input v-model="form.studentIds" type="checkbox" :value="s.id" />
            {{ fullName(s) }}
          </label>
        </div>
      </fieldset>
      <Actions
        :id="id"
        kind="materials"
        :label="id ? 'Сохранить' : 'Добавить'"
        :cancel-label="!id && recovery.status.value ? 'Удалить черновик' : undefined"
        @cancel="close(true)"
        @deleted="close()"
      />
    </form>
  </Dialog>
</template>
<style scoped>
.list-toolbar select {
  max-width: min(100%, 220px);
}
@media (max-width: 620px) {
  .library-actions,
  .library-actions button {
    width: 100%;
  }
}
</style>
