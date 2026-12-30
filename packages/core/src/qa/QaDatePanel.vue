<script setup lang="ts">
// 날짜 옮기기(테스트 셸 QA 막대, 2026-12-30 LHT-093 정할 것 6). 앱의 '오늘'(getToday)을 테스트 날짜로 바꾼다.
// 서버도 시험 계정이면 같은 날을 오늘로 본다(요청 헤더 x-qa-today — qaAccount.installQaDateHeader).
// 진로달성 홈은 새 주의 일정을 홈을 열 때 만든다 — 달성 화면에서 바꾸면 화면을 다시 불러온다.
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { getTodayKey, useDevDate } from '@/shared/utils/dev-date'
import { useAchievementStore } from '@/shared/stores/achievement'
import { parseDateKey } from '@/modules/career-design/composables/usePlanTimeline'
import { shiftDateKey, shortDateLabel, weekNumberOf } from './qaDate'

const route = useRoute()
const { devDate, setDevDate } = useDevDate()
const achievement = useAchievementStore()

const todayKey = computed(() => getTodayKey())
const plan = computed(() => (achievement.hasActivePlan ? achievement.plan : null))
const planStart = computed(() => (plan.value && parseDateKey(plan.value.startDate) ? plan.value.startDate.slice(0, 10) : ''))
const week = computed(() => (planStart.value ? weekNumberOf(planStart.value, todayKey.value, plan.value?.reviewDay) : 0))
const beforePlan = computed(() => !!planStart.value && week.value === 0)

function apply(key: string | null) {
  setDevDate(key)
  if (route.path.startsWith('/career-achievement')) window.location.reload()
}
const move = (days: number) => apply(shiftDateKey(getTodayKey(), days))
</script>

<template>
  <section class="qa-sec" aria-labelledby="qa-date-title">
    <h3 id="qa-date-title" class="qa-sec__title">날짜</h3>
    <p class="qa-sec__now">
      {{ shortDateLabel(todayKey) }}
      <span v-if="devDate" class="qa-tag">테스트 날짜</span>
      <span v-else class="qa-tag qa-tag--real">실제 오늘</span>
      <span v-if="week > 0" class="qa-sec__sub">· 달성 {{ week }}주차</span>
    </p>
    <p v-if="beforePlan" class="qa-sec__warn">계획 시작일({{ shortDateLabel(planStart) }}) 전이에요.</p>
    <div class="qa-btns">
      <button type="button" class="qa-btn" @click="move(-1)">어제</button>
      <button type="button" class="qa-btn" @click="move(1)">내일</button>
      <button type="button" class="qa-btn" @click="move(7)">+1주</button>
      <button type="button" class="qa-btn qa-btn--ghost" :disabled="!devDate" @click="apply(null)">실제 오늘로</button>
    </div>
  </section>
</template>
