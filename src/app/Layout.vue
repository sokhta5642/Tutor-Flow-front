<script setup lang="ts">
import { computed, ref, toRef, watch, nextTick, onUnmounted, provide } from 'vue'
import { useRoute } from 'vue-router'
import { provideWorkspace, useUi, type Access } from './workspace'
import { nav } from '../app-nav'
import type { Workspace } from '../shared/schema'
import { initials, fullName, format } from '../shared/domain'
import Dialog from '../ui/Dialog.vue'
import { rail, toggleRail } from './preferences'
import LessonForm from '../modules/LessonForm.vue'
import StudentForm from '../modules/StudentForm.vue'
import Icon from '../ui/Icon.vue'
const props = defineProps<{ userId: number; access: Access; data: Workspace; spaces: Access[] }>()
defineEmits<{ switch: [id: string]; logout: [] }>()
const { go, name, homework, lessons, statusOf, error, busy, write, now, today, run, undo } =
  provideWorkspace(props.access, toRef(props, 'data'), props.userId)
const route = useRoute(),
  ui = useUi(),
  search = ref(''),
  show = ref(false),
  close = ref<HTMLButtonElement>(),
  menu = ref<HTMLButtonElement>()
const searchBox = ref<HTMLInputElement>()
const searchButton = ref<HTMLButtonElement>()
const searchShortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
async function openSearch() {
  show.value = true
  await nextTick()
  searchBox.value?.focus()
  searchBox.value?.select()
}
async function closeSearch() {
  show.value = false
  await nextTick()
  searchButton.value?.focus()
}
const quick = ref('')
const bottom = [
  ['dashboard', 'Сегодня', 'home'],
  ['calendar', 'Календарь', 'calendar'],
  ['students', 'Ученики', 'users'],
  ['homework', 'Задания', 'check'],
]
const shortcuts = [
  ['lesson', 'Создать урок', 'book'],
  ['student', 'Добавить ученика', 'users'],
  ['homework', 'Выдать задание', 'check'],
  ['materials', 'Добавить материал', 'folder'],
]
function openQuick(id: string) {
  if (['homework', 'materials'].includes(id)) {
    quick.value = ''
    go(id, undefined, { create: '1' })
  } else quick.value = id
}
const bell = ref<HTMLButtonElement>()
const notifications = ref<HTMLElement>()
const alertsOpen = ref(false)
function closeAlerts(restore = false) {
  alertsOpen.value = false
  if (restore) bell.value?.focus()
}
function outsideAlerts(e: Event) {
  if (alertsOpen.value && !narrow.value && !notifications.value?.contains(e.target as Node))
    closeAlerts()
}
document.addEventListener('pointerdown', outsideAlerts)
document.addEventListener('focusin', outsideAlerts)
onUnmounted(() => {
  document.removeEventListener('pointerdown', outsideAlerts)
  document.removeEventListener('focusin', outsideAlerts)
})
function keys(e: KeyboardEvent) {
  if (alertsOpen.value && !narrow.value && e.key === 'Escape') {
    closeAlerts(true)
    return
  }
  if (ui.menu && e.key === 'Escape') {
    closeMenu()
    return
  }
  if (document.querySelector('dialog[open]') || ui.menu) return
  if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK') {
    e.preventDefault()
    openSearch()
  }
}
window.addEventListener('keydown', keys)
onUnmounted(() => window.removeEventListener('keydown', keys))
const desktop = window.matchMedia('(min-width:901px)')
const mobile = window.matchMedia('(max-width:620px)')
const narrow = ref(mobile.matches)
const lessonView = computed(
  () =>
    narrow.value &&
    write &&
    route.name === 'lesson' &&
    lessons.value.some(
      (lesson) => lesson.id === Number(route.params.id) && lesson.status !== 'Отменён',
    ),
)
const navigation = computed(() => {
  if (!narrow.value) return nav
  const items = nav.flatMap((group) => [...group.items])
  const primary = (id: string) => bottom.some(([key]) => key === id)
  return [
    { label: 'Ещё', items: items.filter(([id]) => !primary(id)) },
    { label: 'Быстрые разделы', items: items.filter(([id]) => primary(id)) },
  ]
})
function resizeSearch() {
  closeAlerts()
  narrow.value = mobile.matches
}
mobile.addEventListener('change', resizeSearch)
onUnmounted(() => mobile.removeEventListener('change', resizeSearch))
function closeMenu() {
  ui.menu = false
}
desktop.addEventListener('change', closeMenu)
onUnmounted(() => desktop.removeEventListener('change', closeMenu))
const active = computed(() =>
  route.name === 'student' ? 'students' : route.name === 'lesson' ? 'lessons' : route.name,
)
const label = computed(
  () =>
    nav
      .flatMap((g) => g.items.map((i) => ({ id: i[0], label: i[1] })))
      .find((i) => i.id === active.value)?.label,
)
const teacher = computed(() => props.data.settings)
provide(
  'workspaceCaption',
  computed(() => (props.spaces.length > 1 ? teacher.value.name : '')),
)
const main = ref<HTMLElement>()
watch(
  () => route.path,
  async () => {
    await nextTick()
    if (!document.querySelector('dialog[open]')) main.value?.focus({ preventScroll: true })
  },
)
const count = computed(() => homework.value.filter((h) => h.status === 'На проверке').length)
const expanded = ref(false)
const highlighted = ref(0)
const searchPanel = ref<HTMLElement>()
const studentIndex = computed(() =>
  props.data.students.map((s) => {
    const title = fullName(s)
    return {
      title,
      meta: s.subject,
      group: 'Ученики',
      text: (title + ' ' + s.subject).toLowerCase(),
      open: () => go('student', s.id),
    }
  }),
)
const lessonIndex = computed(() =>
  lessons.value.map((l) => {
    const year = l.date.slice(0, 4)
    const date = format(l.date) + (today.value.startsWith(year) ? '' : ' ' + year)
    const meta = name(l.studentId) + ' · ' + date + ', ' + l.time
    return {
      lesson: l,
      title: l.topic,
      meta,
      text: (l.topic + ' ' + meta).toLowerCase(),
      open: () => go('lesson', l.id),
    }
  }),
)
const orderedLessons = computed(() => {
  const live = [],
    upcoming = [],
    past = []
  for (const item of lessonIndex.value) {
    const status = statusOf(item.lesson)
    if (status === 'Идёт сейчас') live.push({ ...item, group: 'Сейчас' })
    else if (['Запланирован', 'Перенесён'].includes(status))
      upcoming.push({ ...item, group: 'Ближайшие уроки' })
    else past.push({ ...item, group: 'История уроков' })
  }
  return [...live, ...upcoming, ...past.reverse()]
})
const matches = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return { students: [], events: [], total: 0 }
  const people = studentIndex.value.filter((s) => s.text.includes(q))
  const events = orderedLessons.value.filter((l) => l.text.includes(q))
  return { students: people, events, total: people.length + events.length }
})
const results = computed(() => {
  const { students, events } = matches.value
  if (expanded.value) return [...students, ...events]
  const preview = students.slice(0, Math.max(3, 6 - events.length))
  return [...preview, ...events.slice(0, 6 - preview.length)]
})
watch([search, show], () => {
  expanded.value = false
  highlighted.value = 0
  if (searchPanel.value) searchPanel.value.scrollTop = 0
})
function moveResult(delta: number) {
  const length = results.value.length
  if (!length) return
  show.value = true
  highlighted.value = (highlighted.value + delta + length) % length
  nextTick(() =>
    document.getElementById('search-match-' + highlighted.value)?.scrollIntoView({ block: 'nearest' }),
  )
}
function chooseResult(index: number) {
  if (!show.value || !results.value[index]) return
  results.value[index].open()
  show.value = false
}
function showAllResults() {
  expanded.value = true
  highlighted.value = 0
  searchBox.value?.focus()
  if (searchPanel.value) searchPanel.value.scrollTop = 0
}
const alerts = computed(() => {
  const s = teacher.value
  return [
    ...homework.value
      .filter((h) => (s.review && h.status === 'На проверке') || (s.late && h.status === 'Просрочено'))
      .map((h) => ({
        label: name(h.studentId) + ' · ' + h.status + ' · ' + h.title,
        open: () => go('homework', undefined, { edit: String(h.id) }),
      })),
    ...lessons.value
      .filter((l) => {
        const diff = Date.parse(l.date + 'T' + l.time) - now.value.getTime()
        return (
          s.remind && ['Запланирован', 'Перенесён'].includes(l.status) && diff > 0 && diff <= 1800000
        )
      })
      .map((l) => ({
        label:
          (l.date === today.value ? '' : 'Завтра, ') +
          l.time +
          ' · ' +
          name(l.studentId) +
          ' · ' +
          l.topic,
        open: () => go('lesson', l.id),
      })),
  ]
})
watch(alerts, (items) => {
  if (!items.length) closeAlerts()
})
function followAlert(open: () => unknown) {
  closeAlerts(true)
  open()
}
watch(
  () => ui.menu,
  async (open) => {
    await nextTick()
    ;(open ? close : menu).value?.focus()
  },
)
watch(
  () => route.fullPath,
  () => {
    closeAlerts()
    ui.menu = false
    quick.value = ''
    search.value = ''
    show.value = false
    error.value = ''
  },
)
</script>
<template>
  <aside id="workspace-nav" class="sidebar overflow-y-auto" :class="{ open: ui.menu }">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <strong>TutorFlow</strong>
      <button
        class="rail-toggle"
        :aria-label="rail === 'small' ? 'Развернуть меню' : 'Свернуть меню'"
        @click="toggleRail"
      >
        <Icon name="arrow" :class="{ 'rotate-180': rail !== 'small' }" />
      </button>
      <button ref="close" class="mobile-close" aria-label="Закрыть меню" @click="ui.menu = false">
        <Icon name="close" />
      </button>
    </div>
    <nav aria-label="Рабочее пространство">
      <div v-for="group in navigation" :key="group.label" class="nav-group">
        <p>{{ group.label }}</p>
        <button
          v-for="[id, title, icon] in group.items"
          :key="id"
          :aria-label="title"
          :title="title"
          :aria-current="id === active ? 'page' : undefined"
          :class="{ active: id === active }"
          @click="go(id)"
        >
          <Icon :name="icon" />
          <span>{{ title }}</span>
          <i v-if="id === 'homework' && count" :aria-label="'На проверке: ' + count">{{ count }}</i>
        </button>
      </div>
    </nav>
    <button class="profile" aria-label="Профиль преподавателя" @click="go('settings')">
      <div class="teacher-avatar">
        <img v-if="teacher.photo" :src="teacher.photo" alt="" />
        {{ teacher.photo ? '' : initials(teacher) }}
      </div>
      <div>
        <strong class="truncate">{{ fullName(teacher) }}</strong>
        <span class="truncate">{{ narrow && spaces.length > 1 ? teacher.name : 'Преподаватель' }}</span>
      </div>
      <Icon name="more" />
    </button>
  </aside>
  <div v-if="ui.menu" class="scrim" @click="ui.menu = false" />
  <div class="main" :inert="ui.menu">
    <header class="topbar gap-3" :class="{ searching: narrow && show }">
      <button
        v-if="write && narrow && !lessonView"
        class="quick-add"
        aria-label="Быстрое создание"
        @click="quick = 'menu'"
      >
        <Icon name="plus" :size="23" />
      </button>
      <button
        v-if="!narrow || lessonView"
        ref="menu"
        class="menu-btn"
        aria-label="Открыть меню"
        :aria-expanded="ui.menu"
        aria-controls="workspace-nav"
        @click="ui.menu = true"
      >
        <Icon name="menu" />
      </button>
      <div class="workspace-choice flex items-center min-w-0 gap-2.5 text-sm">
        <select
          aria-label="Рабочее пространство"
          class="space-select"
          :disabled="busy"
          :value="access.id"
          @change="$emit('switch', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="w in spaces" :key="w.id" :value="w.id">
            {{ w.id === access.id ? teacher.name : w.name }}
          </option>
        </select>
        <Icon v-if="!narrow" name="arrow" :size="14" />
        <strong v-if="!narrow">{{ label }}</strong>
      </div>
      <button
        v-if="narrow && !show"
        ref="searchButton"
        class="icon-btn ml-auto"
        aria-label="Открыть поиск"
        @click="openSearch"
      >
        <Icon name="search" />
      </button>
      <div
        v-show="!narrow || show"
        class="top-search relative ml-auto w-full min-w-0"
        @focusout="
          !($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node) &&
          (show = false)
        "
        @keydown.esc="closeSearch"
      >
        <form
          role="search"
          class="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-[var(--sub)]"
          @submit.prevent="chooseResult(highlighted)"
        >
          <Icon name="search" :size="17" />
          <input
            ref="searchBox"
            role="combobox"
            autocomplete="off"
            aria-autocomplete="list"
            :aria-expanded="!!(show && search.trim())"
            :aria-controls="show && search.trim() ? 'search-matches' : undefined"
            :aria-activedescendant="
              show && results[highlighted] ? 'search-match-' + highlighted : undefined
            "
            @keydown.down.prevent="moveResult(1)"
            @keydown.up.prevent="moveResult(-1)"
            aria-keyshortcuts="Control+k Meta+k"
            v-model="search"
            class="w-full min-w-0 text-sm"
            aria-label="Поиск ученика или урока"
            :placeholder="narrow ? 'Поиск' : 'Поиск ученика или урока'"
            @focus="show = true"
            @input="show = true"
          />
          <kbd class="hidden xl:block shrink-0 text-xs">{{ searchShortcut }}</kbd>
          <button
            v-if="narrow"
            class="icon-btn"
            type="button"
            aria-label="Закрыть поиск"
            @mousedown.prevent
            @click="closeSearch"
          >
            <Icon name="close" />
          </button>
        </form>
        <span class="sr-only" role="status">
          {{
            show && search.trim()
              ? results.length
                ? 'Показано результатов: ' + results.length
                : 'Ничего не найдено'
              : ''
          }}
        </span>
        <div v-if="show && !search.trim() && write" class="search-actions card absolute">
          <button
            v-for="[id, title, icon] in shortcuts"
            :key="id"
            @mousedown.prevent
            @click="
              () => {
                show = false
                openQuick(id)
              }
            "
          >
            <Icon :name="icon" />
            {{ title }}
          </button>
        </div>
        <div
          v-if="show && search.trim()"
          ref="searchPanel"
          class="search-results absolute top-full right-0 z-20 mt-2 w-full rounded-lg border border-[var(--border)] bg-white p-1.5 shadow-lg"
        >
          <div id="search-matches" role="listbox" aria-label="Результаты поиска">
            <template v-for="(r, i) in results" :key="i">
              <p
                v-if="r.group !== results[i - 1]?.group"
                role="presentation"
                class="px-2 pt-2 pb-1 text-xs font-bold text-[var(--sub)]"
              >
                {{ r.group }}
              </p>
              <button
                type="button"
                role="option"
                tabindex="-1"
                :id="'search-match-' + i"
                :aria-selected="highlighted === i"
                class="block min-h-11 w-full rounded-md px-2 py-1.5 text-left hover:bg-slate-50"
                :class="{ 'bg-[var(--control-selected)]': highlighted === i }"
                @mousedown.prevent
                @click="chooseResult(i)"
              >
                <strong class="block">{{ r.title }}</strong>
                <span class="text-sm text-[var(--sub)]">{{ r.meta }}</span>
              </button>
            </template>
          </div>
          <button
            v-if="matches.total > results.length"
            type="button"
            class="min-h-11 w-full font-bold text-[var(--accent-ink)]"
            @mousedown.prevent
            @click="showAllResults"
          >
            Все результаты ({{ matches.total }})
          </button>
          <p v-if="!results.length" class="p-2">Ничего не найдено</p>
        </div>
      </div>
      <div v-if="alerts.length" ref="notifications" class="relative">
        <button
          ref="bell"
          aria-label="Уведомления"
          class="icon-btn"
          :aria-expanded="alertsOpen"
          :aria-haspopup="narrow ? 'dialog' : undefined"
          @click="alertsOpen = !alertsOpen"
        >
          <Icon name="bell" />
          <span class="absolute right-2 top-1 size-2 rounded-full bg-[var(--red)]" />
        </button>
        <div
          v-if="alertsOpen && !narrow"
          class="absolute right-0 mt-2 w-72 max-h-[60dvh] overflow-auto card p-2 quick-list"
        >
          <button v-for="(a, i) in alerts" :key="i" @click="followAlert(a.open)">{{ a.label }}</button>
        </div>
      </div>
      <button
        aria-label="Настройки профиля"
        class="grid size-11 shrink-0 place-items-center rounded-lg bg-[var(--tint)] font-extrabold text-[var(--slate)]"
        @click="go('settings')"
      >
        <img v-if="teacher.photo" :src="teacher.photo" alt="" />
        <template v-else>{{ initials(teacher) }}</template>
      </button>
    </header>
    <main ref="main" class="content" tabindex="-1">
      <p v-if="!write" class="mb-4">Доступ только для чтения</p>
      <p v-if="error && route.name !== 'lesson'" role="alert" class="my-2 text-red-800">{{ error }}</p>
      <RouterView v-slot="{ Component }">
        <component
          :is="Component"
          :key="route.name === 'homework' && route.query.student ? route.fullPath : route.path"
          v-bind="
            route.name === 'settings'
              ? {
                  spaces,
                  access,
                  onSwitch: (id: string) => $emit('switch', id),
                  onLogout: () => $emit('logout'),
                }
              : {}
          "
        />
      </RouterView>
    </main>
    <nav v-if="!lessonView" v-show="!ui.menu" class="bottom-nav" aria-label="Быстрые разделы">
      <button
        v-for="[id, title, icon] in bottom"
        :key="id"
        :aria-current="id === active ? 'page' : undefined"
        @click="go(id)"
      >
        <Icon :name="icon" :size="21" />
        {{ title }}
      </button>
      <button
        v-if="narrow"
        ref="menu"
        :class="{ active: !bottom.some(([id]) => id === active) }"
        aria-label="Открыть меню"
        @click="ui.menu = true"
        aria-controls="workspace-nav"
        :aria-expanded="ui.menu"
      >
        <Icon name="more" :size="21" />
        Ещё
      </button>
    </nav>

    <Dialog
      v-if="narrow && alertsOpen"
      title="Уведомления"
      @close="closeAlerts(true)"
      @click.self="closeAlerts(true)"
    >
      <div class="quick-list">
        <button v-for="(a, i) in alerts" :key="i" @click="followAlert(a.open)">{{ a.label }}</button>
      </div>
    </Dialog>
    <Dialog v-if="quick === 'menu'" workspace title="Быстрое создание" @close="quick = ''">
      <div class="quick-list">
        <button v-for="[id, title, icon] in shortcuts" :key="id" @click="openQuick(id)">
          <Icon :name="icon" />
          {{ title }}
        </button>
      </div>
    </Dialog>
    <LessonForm v-if="quick === 'lesson'" @close="quick = ''" />
    <StudentForm v-if="quick === 'student'" @close="quick = ''" />
  </div>
  <div v-if="ui.toast" role="status" class="toast">
    <span>✓</span>
    {{ ui.toast }}
    <button
      v-if="undo"
      class="underline font-bold min-h-11"
      :disabled="busy"
      @click="run(undo, 'Изменение отменено')"
    >
      Отменить
    </button>
  </div>
</template>
