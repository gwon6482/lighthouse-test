<template>
  <!-- 시작하면 첫 4주 오늘 할 일(2026-12-09 정20-E, 시안 2판 ⑦) — 예시 계획 카드의 시작 버튼 바로 위.
       속도 화면과 같은 배치 함수로 센다(lib/firstWeeks.ts). 오늘 시작 · 한 주는 시작한 요일부터 · 속도 화면이 미리 고를 속도 -->
  <section v-if="preview.rows.length" class="cd-four" aria-label="시작하면 첫 4주 오늘 할 일">
    <p class="cd-four__h">시작하면 첫 4주 오늘 할 일</p>
    <p v-for="r in preview.rows" :key="`${r.projectId}-${r.from}`" class="cd-four__row">
      <em>{{ weeksLabel(r) }}</em>
      <span>{{ r.name }} · 주 {{ r.daysPerWeek }}회<small v-if="r.title && r.title !== r.name">{{ r.title }}</small></span>
    </p>
    <p v-if="preview.next" class="cd-four__more">{{ preview.next }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { firstWeeksPreview, weeksLabel } from '../lib/firstWeeks'
import type { Project } from '../types/career-design'

const props = defineProps<{ projects: Project[]; startDate: string; hours: number; age?: number | null; csatRest?: boolean }>()
const preview = computed(() => firstWeeksPreview(props.projects, { startDate: props.startDate, hours: props.hours, age: props.age, csatRest: props.csatRest }))
</script>

<style lang="scss">
.cd-four {
  display: flex; flex-direction: column; gap: 7px; padding: 12px 14px; border-radius: 12px; background: #F4F6F9;
  &__h { font-size: 12.5px; font-weight: 800; color: #333; }
  &__row {
    display: grid; grid-template-columns: 3.6em minmax(0, 1fr); gap: 8px; font-size: 12.5px; line-height: 1.45; color: #444; word-break: keep-all;
    em { font-style: normal; font-size: 11px; font-weight: 700; color: #5F646C; padding-top: 1px; white-space: nowrap; }
    small { display: block; font-size: 11.5px; color: #5F646C; }
  }
  &__more { font-size: 12px; line-height: 1.5; color: #6B5300; padding-top: 6px; border-top: 1px solid #E4E7EC; word-break: keep-all; }
}
</style>
