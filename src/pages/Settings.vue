<script setup lang="ts">
import { ref, nextTick, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useSpace, type Access } from '../app/workspace'
import { settings } from '../shared/schema'
import { readFile } from '../shared/file'
import { initials } from '../shared/domain'
import { palette, palettes, mode, modes } from '../app/preferences'
import { install, installApp } from '../app/install'
import { useDraft } from '../app/drafts'
import Heading from '../ui/Heading.vue'
import Icon from '../ui/Icon.vue'
defineProps<{ spaces: Access[]; access: Access }>()
defineEmits<{ switch: [id: string]; logout: [] }>()
const { write, busy, run, error, db, go } = useSpace()
const form = ref({ ...db.value.settings }),
  reading = ref(false)
const recovery = useDraft(
  'settings',
  () => form.value,
  (d) => {
    form.value = d
  },
  () => db.value.settings,
)
function resetSettings() {
  form.value = { ...db.value.settings }
  recovery.discard()
  invalid.value = error.value = ''
}
const sections = [
  'Профиль',
  'Оформление',
  'Расписание',
  'Уведомления',
  'Календарь',
  'Интеграции',
  'Рабочее пространство',
]
const route = useRoute()
const selected = computed(() => sections.find((s) => s === route.query.section))
const section = computed(() => selected.value ?? 'Профиль')
const panelTitle = ref<HTMLElement>()
const list = ref<HTMLElement>()
watch(
  selected,
  (current, previous) => {
    if (current) panelTitle.value?.focus({ preventScroll: true })
    else list.value?.querySelectorAll('button')[sections.indexOf(previous || '')]?.focus()
  },
  { flush: 'post' },
)
const invalid = ref('')
watch(section, () => {
  invalid.value = ''
})
const validationMessage = ref('')
async function report(field: string, message: string) {
  const target = ['start', 'end', 'duration'].includes(field)
    ? 'Расписание'
    : field === 'name'
      ? 'Рабочее пространство'
      : 'Профиль'
  if (selected.value !== target) await go('settings', undefined, { section: target })
  invalid.value = field
  validationMessage.value = message
  await nextTick()
  const control = document.querySelector<HTMLElement>('.settings-panel [aria-invalid="true"]')
  control?.focus({ preventScroll: true })
  control?.scrollIntoView({ block: 'center' })
}
function validation(field: string) {
  return invalid.value === field ? { 'aria-invalid': true, 'aria-describedby': 'settings-error' } : {}
}
const options = {
  Уведомления: {
    remind: 'Напоминание за 30 минут до урока',
    review: 'Новые домашние задания на проверке',
    late: 'Просроченные задания',
  },
  Календарь: { weekends: 'Показывать выходные', highlight: 'Выделять свободные окна' },
} as const
async function photo(file?: File) {
  if (!file) return
  try {
    reading.value = true
    form.value.photo = await readFile(file, true)
    error.value = ''
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    reading.value = false
  }
}
async function save() {
  invalid.value = ''
  error.value = ''
  const result = settings.safeParse(form.value)
  if (!result.success) {
    const issue = result.error.issues[0]
    return report(String(issue.path[0] ?? 'end'), issue.message)
  }
  if (await run((c) => c.settings(result.data), 'Настройки сохранены')) resetSettings()
}
</script>
<template>
  <Heading title="Настройки" subtitle="Персонализация рабочего пространства" />
  <div
    v-if="recovery.status.value"
    class="flex flex-wrap gap-2 justify-between items-center mb-3 text-[var(--sub)]"
  >
    <span role="status">{{ recovery.status.value }} · Изменения ещё не применены</span>
    <button class="min-h-11 font-bold text-[var(--accent-ink)]" :disabled="busy" @click="resetSettings">
      Вернуть сохранённые настройки
    </button>
  </div>
  <div class="settings-layout" :class="{ 'has-section': selected }">
    <aside ref="list" class="settings-nav" aria-label="Разделы настроек">
      <button
        v-for="s in sections"
        :key="s"
        :class="{ active: s === section }"
        :aria-pressed="s === section"
        @click="go('settings', undefined, { section: s })"
      >
        {{ s }}
        <Icon name="arrow" :size="17" />
      </button>
      <button class="sign-out" :disabled="busy" @click="$emit('logout')">Выйти</button>
    </aside>
    <form class="card settings-panel" @submit.prevent="save" @input="invalid = ''">
      <button type="button" class="back-link" @click="go('settings')">
        <Icon name="arrow" class="rotate-180" :size="16" />
        Все настройки
      </button>
      <h2 ref="panelTitle" tabindex="-1">{{ section }}</h2>
      <section v-if="section === 'Оформление'">
        <p class="mb-4 text-[var(--sub)]">
          Настройки оформления сохраняются в этом браузере для всех пространств.
        </p>
        <h3>Палитра</h3>
        <div class="palette-options">
          <button
            type="button"
            v-for="(label, key) in palettes"
            :key="key"
            :class="key"
            :aria-pressed="palette === key"
            @click="palette = key"
          >
            <i aria-hidden="true" />
            {{ label }} {{ palette === key ? '✓' : '' }}
            <small v-if="key === 'racing'" class="font-normal text-[var(--sub)]">
              British Racing Green
            </small>
          </button>
        </div>
        <label class="grid gap-2 font-bold">
          Тема
          <select v-model="mode" aria-label="Тема">
            <option v-for="(label, key) in modes" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <h3 class="mt-6 mb-2">TutorFlow на главном экране</h3>
        <button v-if="install" type="button" class="btn primary" @click="installApp">
          Установить TutorFlow
        </button>
        <p v-else class="text-[var(--sub)]">
          В меню браузера выберите «Добавить на главный экран». На iPhone откройте «Поделиться» → «На
          экран Домой». Для работы с сервером потребуется подключение.
        </p>
      </section>
      <fieldset v-else-if="section === 'Профиль'" :disabled="!write">
        <div class="edit-avatar">
          <div class="teacher-avatar large">
            <img v-if="form.photo" :src="form.photo" alt="" />
            <template v-else>{{ initials(form) }}</template>
          </div>
          <label class="btn secondary cursor-pointer focus-within:ring-2">
            Изменить фото
            <input
              type="file"
              class="sr-only"
              accept=".jpg,.jpeg,.png"
              @change="photo(($event.target as HTMLInputElement).files?.[0])"
            />
          </label>
        </div>
        <div class="form-grid">
          <label>
            Имя
            <input v-model.trim="form.first" v-bind="validation('first')" maxlength="180" required />
            <span v-if="invalid === 'first'" id="settings-error" role="alert" class="text-red-800">
              {{ validationMessage }}
            </span>
          </label>
          <label>
            Фамилия
            <input v-model.trim="form.last" v-bind="validation('last')" maxlength="180" required />
            <span v-if="invalid === 'last'" id="settings-error" role="alert" class="text-red-800">
              {{ validationMessage }}
            </span>
          </label>
          <label>
            Email
            <input v-model.trim="form.email" v-bind="validation('email')" type="email" required />
            <span v-if="invalid === 'email'" id="settings-error" role="alert" class="text-red-800">
              {{ validationMessage }}
            </span>
          </label>
          <label>
            Телефон
            <input v-model="form.phone" v-bind="validation('phone')" maxlength="60" />
            <span v-if="invalid === 'phone'" id="settings-error" role="alert" class="text-red-800">
              {{ validationMessage }}
            </span>
          </label>
          <label class="full">
            О себе
            <textarea v-model="form.about" v-bind="validation('about')" maxlength="8000" rows="4" />
            <span v-if="invalid === 'about'" id="settings-error" role="alert" class="text-red-800">
              {{ validationMessage }}
            </span>
          </label>
        </div>
      </fieldset>
      <fieldset v-else-if="section === 'Расписание'" :disabled="!write" class="form-grid">
        <label>
          Длительность урока
          <select v-model="form.duration" v-bind="validation('duration')">
            <option v-for="n in [45, 60, 90]" :key="n" :value="n">{{ n }} минут</option>
          </select>
          <span v-if="invalid === 'duration'" id="settings-error" role="alert" class="text-red-800">
            {{ validationMessage }}
          </span>
        </label>
        <label>
          Начало рабочего дня
          <input v-model="form.start" v-bind="validation('start')" type="time" required />
          <span v-if="invalid === 'start'" id="settings-error" role="alert" class="text-red-800">
            {{ validationMessage }}
          </span>
        </label>
        <label>
          Конец рабочего дня
          <input v-model="form.end" v-bind="validation('end')" type="time" required />
          <span v-if="invalid === 'end'" id="settings-error" role="alert" class="text-red-800">
            {{ validationMessage }}
          </span>
        </label>
        <label>
          Первый день недели
          <input value="Понедельник" readonly />
        </label>
      </fieldset>
      <fieldset
        v-else-if="section === 'Уведомления' || section === 'Календарь'"
        :disabled="!write"
        class="toggle-list"
      >
        <label v-for="(label, k) in options[section]" :key="k">
          <div>
            <strong>{{ label }}</strong>
            <span>{{ section === 'Уведомления' ? 'В приложении' : 'В режимах недели и месяца' }}</span>
          </div>
          <input v-model="form[k]" type="checkbox" role="switch" :aria-label="label" />
          <i aria-hidden="true" />
        </label>
        <p class="mt-4">
          {{
            section === 'Уведомления'
              ? 'Еженедельный отчёт пока недоступен'
              : 'Синхронизация с Google Календарём пока недоступна'
          }}
        </p>
      </fieldset>
      <section v-else-if="section === 'Интеграции'" class="integration">
        <div class="telegram">T</div>
        <div>
          <h3>Telegram</h3>
          <p>Напоминания об уроках и домашних заданиях</p>
          <span class="badge amber">Скоро</span>
        </div>
      </section>
      <div v-else class="form-grid">
        <label class="full">
          Рабочее пространство
          <select
            :value="access.id"
            :disabled="busy"
            @change="$emit('switch', ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="s in spaces" :key="s.id" :value="s.id">
              {{ s.id === access.id ? db.settings.name : s.name }}
            </option>
          </select>
        </label>
        <label class="full">
          Название
          <input
            v-model.trim="form.name"
            v-bind="validation('name')"
            maxlength="180"
            :disabled="!write"
            required
          />
          <span v-if="invalid === 'name'" id="settings-error" role="alert" class="text-red-800">
            {{ validationMessage }}
          </span>
        </label>
      </div>
      <div class="settings-save flex-wrap gap-3">
        <button
          type="button"
          class="btn secondary mr-auto sign-out"
          :disabled="busy"
          @click="$emit('logout')"
        >
          Выйти
        </button>
        <button
          v-if="write && !['Интеграции', 'Оформление'].includes(section)"
          class="btn primary"
          :disabled="busy || reading"
        >
          Сохранить изменения
        </button>
      </div>
    </form>
  </div>
</template>
<style scoped>
.settings-nav svg,
.settings-nav .sign-out,
.settings-panel .back-link {
  display: none;
}
@media (max-width: 700px) {
  .settings-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .settings-layout:not(.has-section) .settings-panel,
  .has-section .settings-nav,
  .settings-panel .sign-out,
  .settings-save:not(:has(.primary)) {
    display: none;
  }
  .settings-nav {
    flex-direction: column;
    background: var(--white);
    border-radius: var(--panel-radius);
    border: 1px solid var(--border);
    gap: 0;
  }
  .settings-nav button,
  .settings-nav button.active {
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: 54px;
    border-radius: 0;
    padding: 10px 16px;
    white-space: normal;
    color: var(--text);
    box-shadow: none;
  }
  .settings-nav button + button {
    border-top: 1px solid var(--border);
  }
  .settings-nav button:focus-visible {
    outline-offset: -3px;
  }
  .settings-nav svg {
    display: block;
    color: var(--sub);
  }
  .settings-nav .sign-out {
    display: flex;
    color: var(--red);
  }
  .settings-panel .back-link {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: -8px 0 8px;
  }
  .settings-save .primary {
    width: 100%;
  }
}
</style>
