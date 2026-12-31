<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSpace } from '../app/workspace'
import { api } from '../shared/api'
import type { Material } from '../shared/schema'
const props = defineProps<{ material: Material }>()
const { spaceId } = useSpace()
const loading = ref(false)
const failed = ref(false)
const url = computed(() => api.space(spaceId).fileUrl(props.material.id))
async function download(event: MouseEvent) {
  if (props.material.file) return
  event.preventDefault()
  if (loading.value) return
  loading.value = true
  failed.value = false
  const filename = props.material.filename
  try {
    const response = await fetch(url.value, { credentials: 'include' })
    if (response.status === 401) window.dispatchEvent(new Event('session-expired'))
    if (!response.ok) throw Error()
    const file = await response.blob()
    if (props.material.attachment && file.size !== props.material.attachment.size) throw Error()
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
</script>
<template>
  <a
    v-if="material.type === 'Документ'"
    class="underline inline-flex items-center min-h-11"
    :href="material.file || url"
    :download="material.filename"
    :aria-busy="loading"
    @click="download"
  >
    {{ loading ? 'Загрузка…' : material.title + ' ↓' }}
  </a>
  <a
    v-else
    class="underline inline-flex items-center min-h-11"
    :href="material.url"
    target="_blank"
    rel="noopener noreferrer"
  >
    {{ material.title }} ↗
  </a>
  <span v-if="failed" class="block text-sm text-[var(--red)]" role="alert">
    Не удалось скачать документ. Нажмите на название, чтобы повторить.
  </span>
</template>
