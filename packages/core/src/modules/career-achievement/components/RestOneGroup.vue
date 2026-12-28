<template>
  <!-- 쉬어 간 할 일(LHT-057 ⚑7) — 이름 · '월요일 할 일' · 결과. 주간결산 1단계와 모아보기 펼친 칸이 같이 쓴다(2026-12-28) -->
  <section v-if="lines.length" class="wv-one" :aria-label="REST_COPY.oneReviewGroup(lines.length)">
    <p class="wv-one__head">{{ REST_COPY.oneReviewGroup(lines.length) }}</p>
    <ul class="wv-one__list">
      <li v-for="l in lines" :key="l.key" class="wv-one__row">
        <span class="wv-one__chip" :style="l.chip"><AppIcon :name="l.icon" /></span>
        <span class="wv-one__name"><span>{{ l.name }}</span><small>{{ l.from }}</small></span>
        <span class="wv-one__res" :class="{ 'wv-one__res--quiet': l.kind !== 'did' }">{{ l.text }}<small v-if="l.missed"> · {{ REST_COPY.oneMissed }}</small></span>
      </li>
    </ul>
    <p v-if="kept" class="wv-one__kept">{{ REST_COPY.streakKeptLine }}</p>
  </section>
</template>

<script setup lang="ts">
import AppIcon from '@/shared/components/AppIcon.vue'
import { REST_COPY } from '../lib/restCopy'

interface RestOneLine {
  key: string; name: string; from: string; text: string; missed: boolean; kind: string
  icon: string; chip: Record<string, string>
}
/** kept — 하나 쉬기만 있는 주의 '연속 달성은 이어졌어요'(한 주에 한 번 — D7) */
defineProps<{ lines: RestOneLine[]; kept?: boolean }>()
</script>
