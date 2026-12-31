<script setup lang="ts">
import { ref } from 'vue'
import Dialog from './Dialog.vue'
import Icon from './Icon.vue'
defineProps<{ active: boolean }>()
defineEmits<{ reset: [] }>()
const show = ref(false)
</script>
<template>
  <div class="inline-filters"><slot /></div>
  <button class="btn secondary filter-trigger" :class="{ filtered: active }" @click="show = true">
    <Icon name="filter" />
    Фильтры{{ active ? ' •' : '' }}
  </button>
  <Dialog v-if="show" title="Фильтры" @close="show = false">
    <div class="grid gap-3"><slot /></div>
    <div class="modal-actions">
      <button class="btn secondary" @click="$emit('reset')">Сбросить</button>
      <button class="btn primary" @click="show = false">Готово</button>
    </div>
  </Dialog>
</template>
