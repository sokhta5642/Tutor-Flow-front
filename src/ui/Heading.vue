<script setup lang="ts">
import Icon from './Icon.vue'
defineProps<{ title: string; subtitle: string; action?: string; nested?: boolean }>()
defineEmits<{ create: [] }>()
</script>
<template>
  <div class="page-header">
    <div>
      <h2 v-if="nested" class="text-xl font-extrabold">{{ title }}</h2>
      <h1 v-else>{{ title }}</h1>
      <p>{{ subtitle }}</p>
    </div>
    <slot>
      <button v-if="action" class="btn primary" @click="$emit('create')">
        <Icon name="plus" :size="17" />
        {{ action }}
      </button>
    </slot>
  </div>
</template>
