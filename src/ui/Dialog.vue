<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, useId, watch, inject, provide, type Ref } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
const props = defineProps<{
  title: string
  busy?: boolean
  error?: string
  workspace?: boolean
  guard?: boolean
}>()
const caption = inject<Ref<string> | null>('workspaceCaption', null)
const emit = defineEmits<{ close: [] }>()
const el = ref<HTMLDialogElement>(),
  id = useId()
const changed = ref(false)
const ask = ref(false)
function markChanged() {
  changed.value = true
}
function close() {
  if (props.busy) return
  if (props.guard && changed.value) ask.value = true
  else emit('close')
}
function discard() {
  changed.value = false
  ask.value = false
  emit('close')
}
provide('closeEditedDialog', close)
provide('markDialogSaved', () => {
  changed.value = false
})
const router = useRouter()
const off = router?.beforeEach((to, from) => {
  if (
    props.guard &&
    changed.value &&
    !props.busy &&
    to.name !== 'root' &&
    to.fullPath !== from.fullPath
  )
    return window.confirm('Закрыть форму без сохранения изменений?')
})
function unload(e: BeforeUnloadEvent) {
  if (props.guard && changed.value) e.preventDefault()
}
onMounted(() => {
  el.value?.showModal()
  if (props.guard) window.addEventListener('beforeunload', unload)
})
watch(
  () => props.error,
  (err) => {
    if (err) el.value?.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' },
)
onBeforeUnmount(() => {
  off?.()
  window.removeEventListener('beforeunload', unload)
  el.value?.close()
})
</script>
<template>
  <dialog
    ref="el"
    :aria-labelledby="id"
    :aria-describedby="workspace && caption ? id + '-space' : undefined"
    class="modal fixed inset-0 m-auto max-w-[calc(100%-24px)] backdrop:bg-slate-900/45"
    @cancel.prevent.stop="close"
    @input="markChanged"
    @change="markChanged"
    @drop="markChanged"
  >
    <div class="modal-head border-b border-[var(--border)] pb-3">
      <div class="min-w-0">
        <h2 :id="id">{{ title }}</h2>
        <p
          v-if="workspace && caption"
          :id="id + '-space'"
          class="truncate text-sm text-[var(--sub)]"
          :title="caption"
        >
          {{ caption }}
        </p>
      </div>
      <button type="button" aria-label="Закрыть окно" class="icon-btn" :disabled="busy" @click="close">
        <Icon name="close" />
      </button>
    </div>
    <slot :markChanged="markChanged" />
    <p v-if="error" role="alert" class="mt-3 text-red-800">{{ error }}</p>
    <Dialog v-if="ask" title="Закрыть без сохранения?" @close="ask = false">
      <p>Изменения в форме «{{ title }}» будут потеряны.</p>
      <div class="modal-actions flex-wrap">
        <button type="button" class="btn secondary" @click="ask = false">
          Продолжить редактирование
        </button>
        <button type="button" class="btn destructive" @click="discard">Не сохранять</button>
      </div>
    </Dialog>
  </dialog>
</template>
