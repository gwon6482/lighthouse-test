<template>
  <!-- 한 주 요일 줄 — 주간결산 1단계와 모아보기 펼친 칸이 같이 쓴다(2026-12-28 LHT-057 QA) -->
  <ul class="wv-days">
    <li v-for="d in days" :key="d.key" class="wv-day" :class="`wv-day--${d.state}`">
      <span class="wv-day__dow">{{ d.dow }}</span>
      <span class="wv-day__mark">
        <AppIcon v-if="d.state === 'off'" name="ui-free" />
        <AppIcon v-else-if="d.state === 'all'" name="ui-check" />
        <template v-else-if="d.state === 'part'">{{ d.done }}/{{ d.planned }}</template>
        <template v-else-if="d.state === 'rest' || d.state === 'before'">–</template>
        <AppIcon v-else name="ui-close" />
      </span>
      <span class="wv-day__date">{{ d.date }}</span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import AppIcon from '@/shared/components/AppIcon.vue'
import type { RecapDay } from '../composables/useWeekRecap'

defineProps<{ days: RecapDay[] }>()
</script>
