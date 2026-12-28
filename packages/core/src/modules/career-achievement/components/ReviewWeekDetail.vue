<template>
  <!-- 모아보기 카드를 펼친 칸(2026-12-28 LHT-057 QA 1·2, 시안 workspace reviews/2026-12-25-past-review-expand.html 정할 것 1~5).
       요일 줄·쉬어 간 할 일·끝낸 항목·쌓은 시간·사진은 지금 남아 있는 기록으로 다시 센다(결산 1·2단계와 같은 계산 — useWeekRecap).
       보기만 한다 — 결산하기·지나간 날 바꾸기 버튼을 두지 않는다(do-not-reopen 12-23) -->
  <div :id="id" class="rvl-more">
    <WeekDayStrip :days="days" />
    <p v-if="rest.line.value" class="wv-rest__line">{{ rest.line.value }}<template v-if="rest.streakKept.value"> · {{ REST_COPY.streakKeptLine }}</template></p>
    <RestOneGroup :lines="rest.oneLines.value" :kept="!rest.line.value && rest.streakKept.value" />
    <section v-if="weekGain.items.length" class="rvl-more__gain" :aria-label="`끝낸 항목 ${weekGain.count}개`">
      <p class="rvl-more__label">끝낸 항목 {{ weekGain.count }}개</p>
      <ul>
        <li v-for="(g, i) in weekGain.items.slice(0, MAX_GAIN)" :key="`${g.project}:${i}`">
          <i class="ah-day__dot" :style="{ background: g.color }" />
          <span>{{ g.text }}</span>
          <small>{{ g.project }}</small>
        </li>
      </ul>
    </section>
    <p class="rvl-more__mini">{{ mini }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { usePlanBoard } from '../composables/usePlanBoard'
import { useWeekRecap } from '../composables/useWeekRecap'
import { REST_COPY } from '../lib/restCopy'
import WeekDayStrip from './WeekDayStrip.vue'
import RestOneGroup from './RestOneGroup.vue'

const props = defineProps<{
  id: string
  board: ReturnType<typeof usePlanBoard>
  weekStart: string
  weekEnd: string
  weekNo: number | null
  /** 마친 결산의 '연속 달성'(결산을 마친 순간 값). 지난 주의 연속 달성은 다시 셀 수 없어 건너뛴 주는 null — 줄에서 뺀다 */
  savedStreak: number | null
}>()

/** 결산 2단계와 같이 6개까지 */
const MAX_GAIN = 6
const range = computed(() => ({ weekStart: props.weekStart, weekEnd: props.weekEnd }))
const weekNo = computed(() => props.weekNo)
const { days, rest, weekGain, minutes, photos } = useWeekRecap(props.board, range, weekNo)

const timeLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}시간` : `${m}분`)
const mini = computed(() => [
  `쌓은 시간 ${timeLabel(minutes.value)}`,
  ...(props.savedStreak !== null ? [`연속 달성 ${props.savedStreak}일`] : []),
  `남긴 사진 ${photos.value}`,
].join(' · '))
</script>
