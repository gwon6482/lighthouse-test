<template>
  <!-- 목표 → 오늘 할 일 화면 셋의 띠(2026-12-09 시안 ⑥⑦⑧) — '1/3 · 내 상황'. 모양은 진로계획 단계 표시(CdStepIndicator)와 같다 -->
  <div class="cd-qsteps">
    <span>{{ no }}/{{ LABELS.length }} · {{ LABELS[no - 1] }}</span>
    <span class="cd-qsteps__dots" aria-hidden="true">
      <i v-for="n in LABELS.length" :key="n" :class="{ on: n <= no }" />
    </span>
  </div>
</template>

<script setup lang="ts">
const LABELS = ['내 상황', '예시 계획', '속도'] as const
defineProps<{ no: 1 | 2 | 3 }>()
</script>

<style lang="scss">
.cd-qsteps {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 20px;
  background: #FFF8D6;
  font-size: 12px;
  font-weight: 600;
  color: #6B5300;

  &__dots { display: flex; gap: 4px; }
  &__dots i { width: 14px; height: 4px; border-radius: 2px; background: rgba(0, 0, 0, 0.12); }
  &__dots i.on { background: #1a1a1a; }
}
</style>
