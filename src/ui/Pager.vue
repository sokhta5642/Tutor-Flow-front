<script setup lang="ts">
import { computed, watch } from 'vue'
const props = defineProps<{ count: number; size: number }>()
const page = defineModel<number>({ required: true })
const last = computed(() => Math.max(1, Math.ceil(props.count / props.size)))
watch(
  last,
  (n) => {
    if (page.value > n) page.value = n
  },
  { immediate: true },
)
</script>
<template>
  <div v-if="last > 1" class="flex items-center justify-center gap-3 my-4">
    <button class="btn secondary" :disabled="page === 1" @click="page--">Назад</button>
    <span aria-live="polite">{{ page }} / {{ last }}</span>
    <button class="btn secondary" :disabled="page === last" @click="page++">Далее</button>
  </div>
</template>
