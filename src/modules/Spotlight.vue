<script setup lang="ts">
import type { Lesson } from '../shared/schema'
import { useSpace } from '../app/workspace'
import { lessonStart, clockTime } from '../shared/domain'
import Icon from '../ui/Icon.vue'
const { name, go, write } = useSpace()
const props = defineProps<{ featured?: { next: Lesson; label: string }; hasStudent?: boolean }>()
defineEmits<{ start: []; hide: [] }>()
function action() {
  if (write && props.featured?.label === 'Нужны итоги') return 'Подвести итоги'
  return 'Открыть урок'
}
</script>
<template>
  <section class="spotlight">
    <svg viewBox="0 0 270 204" aria-hidden="true" preserveAspectRatio="xMaxYMid slice">
      <defs>
        <pattern id="paper" width="21" height="21" patternUnits="userSpaceOnUse">
          <path d="M0 21V0H21" stroke="currentColor" fill="none" opacity=".27" />
        </pattern>
      </defs>
      <rect width="270" height="204" fill="url(#paper)" />
      <g fill="none" stroke="currentColor" stroke-width="2">
        <path d="M-5 215L250 -5" />
        <path d="M-20 177Q150 -137 280 235" opacity=".65" />
        <circle cx="181" cy="142" r="52" opacity=".52" />
      </g>
      <g fill="currentColor">
        <circle cx="107" cy="118" r="5" />
        <circle cx="185" cy="51" r="5" />
      </g>
    </svg>
    <template v-if="featured">
      <div class="spot-time">
        {{ featured.next.time }} –
        {{ clockTime(lessonStart(featured.next) + featured.next.duration * 60000) }}
        <span>{{ featured.label }}</span>
      </div>
      <h2>{{ name(featured.next.studentId) }}</h2>
      <p>{{ featured.next.topic }}</p>
      <button
        :aria-label="
          action() +
          ' ' +
          featured.next.time +
          ', ' +
          name(featured.next.studentId) +
          ', ' +
          featured.next.topic
        "
        @click="go('lesson', featured.next.id)"
      >
        {{ action() }}
        <Icon name="arrow" :size="17" />
      </button>
    </template>
    <template v-else>
      <div class="spot-time">
        <span>Шаг {{ hasStudent ? 2 : 1 }} из 2</span>
      </div>
      <h2>{{ hasStudent ? 'Запланируйте первый урок' : 'Добавьте первого ученика' }}</h2>
      <p>
        {{
          hasStudent
            ? 'Выберите дату и время. Урок появится в календаре и в профиле ученика.'
            : 'Укажите имя, фамилию, предмет и класс. Контакты можно добавить позже.'
        }}
      </p>
      <button @click="$emit('start')">
        {{ hasStudent ? 'Создать урок' : 'Добавить ученика' }}
        <Icon name="arrow" :size="17" />
      </button>
      <button class="dismiss" @click="$emit('hide')">Скрыть подсказку</button>
    </template>
  </section>
</template>
<style scoped>
.spotlight {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: clamp(18px, 2.4vw, 28px);
  background: var(--forest);
  color: var(--on-action);
  border-radius: var(--panel-radius);
}
svg[viewBox='0 0 270 204'] {
  position: absolute;
  inset: 0 0 0 auto;
  height: 100%;
  width: 40%;
  z-index: -1;
  color: var(--mint);
  mask-image: linear-gradient(to right, transparent, #000 64%);
}
.spot-time {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  align-items: center;
  font-size: 16px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.spot-time span {
  font-size: 13px;
  color: var(--mint);
}
h2 {
  font-size: clamp(22px, 2.3vw, 30px);
  letter-spacing: -0.7px;
  font-weight: 800;
  margin: 9px 0 1px;
}
h2,
p {
  max-width: 79%;
}
p {
  font-size: 15px;
  color: var(--on-action-sub);
}
button {
  margin-top: 19px;
  border-radius: var(--control-radius);
  background: var(--mint);
  color: var(--forest);
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  gap: 14px;
  padding: 0 16px;
  font-weight: 800;
}
.dismiss {
  background: var(--forest);
  color: var(--on-action-sub);
  text-decoration: underline;
  text-underline-offset: 4px;
  font-weight: 600;
  margin-top: 4px;
}
button:hover {
  filter: brightness(1.06);
}
@media (max-width: 620px) {
  .spot-time {
    font-size: 14px;
  }
  button {
    margin-top: 13px;
  }
  p {
    font-size: 14px;
  }
  h2,
  p {
    max-width: 88%;
  }
}
</style>
