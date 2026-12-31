<script setup lang="ts">
defineProps<{ label: string; options: Record<string, string> }>()
const selected = defineModel<string>({ required: true })
</script>
<template>
  <div class="status-filter" :class="{ many: Object.keys(options).length > 5 }">
    <select v-model="selected" :aria-label="label">
      <option v-for="(title, value) in options" :key="value" :value="value">{{ title }}</option>
    </select>
    <div class="tabs" role="group" :aria-label="label">
      <button
        v-for="(title, value) in options"
        :key="value"
        :class="{ active: selected === value }"
        :aria-pressed="selected === value"
        @click="selected = value"
      >
        {{ title }}
      </button>
    </div>
  </div>
</template>
<style scoped>
.status-filter {
  container-type: inline-size;
}
.status-filter select {
  display: none;
  width: 100%;
  margin-bottom: 16px;
}
@container (max-width: 930px) {
  .many .tabs {
    display: none;
  }
  .many select {
    display: block;
  }
}
@container (max-width: 610px) {
  .tabs {
    display: none;
  }
  .status-filter select {
    display: block;
  }
}
</style>
