<script setup lang="ts">
import Icon from './Icon.vue'
defineProps<{ title: string; hint?: string; action?: string }>()
defineEmits<{ open: [] }>()
</script>
<template>
  <section class="min-w-0 card panel">
    <div class="flex flex-wrap items-center justify-between gap-x-3 px-4 py-4 sm:px-5">
      <div>
        <h2 class="text-base font-extrabold text-[var(--slate)]">{{ title }}</h2>
        <p v-if="hint" class="mt-0.5 text-[var(--sub)]">{{ hint }}</p>
      </div>
      <button
        v-if="action"
        class="flex min-h-11 items-center gap-1 font-bold text-[var(--accent-ink)]"
        @click="$emit('open')"
      >
        {{ action }}
        <Icon name="arrow" :size="15" />
      </button>
    </div>
    <slot />
  </section>
</template>
