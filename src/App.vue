<script setup lang="ts">
import { computed, ref, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, ApiError, message } from './shared/api'
import { mock } from './shared/config'
import { useUi } from './app/workspace'
import Dialog from './ui/Dialog.vue'
import Layout from './app/Layout.vue'
const route = useRoute(),
  router = useRouter(),
  cache = useQueryClient(),
  ui = useUi()
const signedOut = ref(false),
  error = ref(''),
  email = ref(''),
  password = ref(''),
  pending = ref(false)
const {
  data: session,
  error: problem,
  refetch,
} = useQuery({
  queryKey: ['session'],
  queryFn: ({ signal }) => api.session(signal),
  enabled: computed(() => !signedOut.value),
})
const access = computed(() => session.value?.workspaces.find((w) => w.id === route.params.workspace))
function switchTo(id: string) {
  cache.removeQueries({ queryKey: ['space'] })
  ui.$reset()
  router.replace({ name: 'dashboard', params: { workspace: id } })
}
const returnKey = 'tutorflow.return'
// Сохраняем адрес заранее, чтобы восстановить урок и после 401 при перезагрузке.
watch(
  [session, access, signedOut, () => route.fullPath],
  () => {
    if (signedOut.value || !session.value || !access.value) return
    try {
      sessionStorage.setItem(
        returnKey,
        JSON.stringify({ user: session.value.userId, space: access.value.id, path: route.fullPath }),
      )
    } catch {
      /* Вход без автоматического возврата */
    }
  },
  { immediate: true },
)
function expire() {
  if (!signedOut.value) clear(false)
}
const logoutDrafts = ref(0)
function requestLogout() {
  if (pending.value) return
  const user = session.value?.userId
  if (user) {
    try {
      logoutDrafts.value = Object.keys(localStorage).filter((key) => {
        if (!key.startsWith('tf.draft.' + user + '.')) return false
        try {
          return JSON.parse(localStorage.getItem(key) || 'null')?.until > Date.now()
        } catch {
          return true
        }
      }).length
    } catch {
      // Если хранилище недоступно, всё равно разрешаем выход.
    }
  }
  if (!logoutDrafts.value) void auth()
}
function clear(logout: boolean) {
  logoutDrafts.value = 0
  const user = session.value?.userId
  if (logout) {
    try {
      for (const key of Object.keys(localStorage))
        if (key.startsWith('tf.draft.' + user + '.')) localStorage.removeItem(key)
    } catch {
      /* Хранилище недоступно */
    }
    try {
      sessionStorage.removeItem(returnKey)
      for (const key of Object.keys(sessionStorage))
        if (key.startsWith('tf.timer.' + user + '.')) sessionStorage.removeItem(key)
    } catch {
      /* Хранилище недоступно */
    }
  }
  signedOut.value = true
  cache.clear()
  ui.$reset()
  password.value = ''
  email.value = ''
  error.value = 'Сессия истекла. Войдите снова.'
  router.replace('/')
}
window.addEventListener('session-expired', expire)
onUnmounted(() => window.removeEventListener('session-expired', expire))
watch(
  [session, () => route.name, problem],
  () => {
    if (problem.value instanceof ApiError && problem.value.status === 401 && !signedOut.value) expire()
    else if (!signedOut.value && session.value?.workspaces.length && route.name === 'root')
      switchTo(session.value.workspaces[0].id)
  },
  { immediate: true },
)
async function auth() {
  pending.value = true
  error.value = ''
  try {
    if (!signedOut.value) {
      await api.logout()
      clear(true)
      error.value = ''
    } else {
      const result = await api.login({ email: email.value, password: password.value })
      password.value = ''
      cache.setQueryData(['session'], result)
      let destination = ''
      try {
        const saved = JSON.parse(sessionStorage.getItem(returnKey) || 'null')
        sessionStorage.removeItem(returnKey)
        if (
          saved?.user === result.userId &&
          result.workspaces.some((w) => w.id === saved.space) &&
          typeof saved.path === 'string' &&
          saved.path.startsWith('/w/' + saved.space + '/')
        )
          destination = saved.path
      } catch {
        /* Откроется обзор */
      }
      if (destination) await router.replace(destination)
      else if (result.workspaces.length)
        await router.replace({ name: 'dashboard', params: { workspace: result.workspaces[0].id } })
      signedOut.value = false
    }
  } catch (e) {
    error.value = message(e)
  } finally {
    pending.value = false
  }
}
const {
  data,
  error: loadError,
  refetch: retry,
} = useQuery({
  queryKey: computed(() => ['space', access.value?.id]),
  queryFn: ({ signal, queryKey }) => api.space(String(queryKey[1])).read(signal),
  enabled: computed(() => !!access.value && !signedOut.value),
  gcTime: 0,
})
</script>
<template>
  <div class="app-shell">
    <form
      v-if="signedOut"
      autocomplete="on"
      class="card mx-auto relative top-[12vh] w-[min(94%,400px)] p-6 space-y-4"
      @submit.prevent="auth"
    >
      <h1 class="text-xl font-bold">Вход в TutorFlow</h1>
      <p v-if="mock">Тестовый вход · anna@example.org / demo</p>
      <label class="block">
        Email
        <input
          v-model.trim="email"
          type="email"
          autocomplete="username"
          required
          class="block w-full"
        />
      </label>
      <label class="block">
        Пароль
        <input
          v-model="password"
          type="password"
          required
          autocomplete="current-password"
          class="block w-full"
        />
      </label>
      <button class="btn primary" :disabled="pending">Войти</button>
      <p v-if="error" role="alert">{{ error }}</p>
    </form>
    <div v-else-if="problem || loadError" role="alert" class="empty-state">
      {{ message(problem || loadError) }}
      <button class="btn secondary" @click="problem ? refetch() : retry()">Повторить</button>
      <button @click="requestLogout">Выйти</button>
    </div>
    <div v-else-if="session && !access" class="empty-state">
      <p role="alert">Нет доступа к рабочему пространству</p>
      <button v-for="w in session.workspaces" :key="w.id" class="btn secondary" @click="switchTo(w.id)">
        {{ w.name }}
      </button>
      <button @click="requestLogout">Выйти</button>
    </div>
    <Layout
      v-else-if="access && data && session"
      :key="session.userId + ':' + access.id"
      :user-id="session.userId"
      :access="access"
      :data="data"
      :spaces="session.workspaces"
      @switch="switchTo"
      @logout="requestLogout"
    />
    <p v-else role="status" class="empty-state skeleton">Загрузка TutorFlow…</p>
    <Dialog
      v-if="logoutDrafts"
      title="Выйти и удалить черновики?"
      :busy="pending"
      :error="error"
      @close="logoutDrafts = 0"
    >
      <p>
        Несохранённых черновиков на этом устройстве: {{ logoutDrafts }}. При выходе они удалятся из всех
        ваших рабочих пространств. Сохранённые записи останутся.
      </p>
      <div class="modal-actions flex-wrap">
        <button class="btn secondary" :disabled="pending" @click="logoutDrafts = 0">Остаться</button>
        <button class="btn destructive" :disabled="pending" @click="auth">
          Выйти и удалить черновики
        </button>
      </div>
    </Dialog>
    <p v-if="error && !signedOut && !logoutDrafts" role="alert" class="toast">{{ error }}</p>
  </div>
</template>
