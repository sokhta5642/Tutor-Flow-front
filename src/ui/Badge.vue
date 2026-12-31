<script setup lang="ts">
import { tone } from '../shared/domain'
defineProps<{ label: string }>()
</script>
<template>
  <span class="badge" :class="tone(label)">{{ label }}</span>
</template>
