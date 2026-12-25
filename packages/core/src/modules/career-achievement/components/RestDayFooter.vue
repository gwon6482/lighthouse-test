<template>
  <!-- '오늘 하루는 쉴래요'(2026-11-30 LHT-006 #107, 시안 workspace reviews/2026-11-30-rest-day-plan-v3.html) —
       홈 맨 아래(다가오는 일정 밑) 작은 회색 글자(⚑1). 완전 예외일 때만 고르는 것이라 눈에 띄지 않게.
       2번을 다 쓴 주는 같은 자리에 '모두 썼어요 · 일정 조정하기'(⚑12 C) -->
  <div v-if="rest.footer.value === 'offer'" class="rdf">
    <button type="button" class="rdf__btn" @click="open = true">오늘 하루는 쉴래요</button>
  </div>
  <div v-else-if="rest.footer.value === 'used'" class="rdf rdf--used">
    <span class="rdf__text">{{ weekWord }} 쉬어 가기를 모두 썼어요</span>
    <span class="rdf__sep" aria-hidden="true">·</span>
    <button type="button" class="rdf__btn rdf__btn--link" @click="router.push({ name: 'Career Achievement Weekly Schedule' })">일정 조정하기</button>
  </div>

  <ConfirmSheet
    :model-value="open" title="오늘은 쉬어 갈까요?" confirm-label="쉬어 갈게요" cancel-label="그대로 할게요"
    @update:model-value="(v: boolean) => { if (!saving) open = v }" @confirm="confirm"
  >
    <!-- 7일 안에 시험이 있으면 맨 위에 한 줄(⚑10) — 홈 시험 띠와 같은 글. 막지 않고 경고색 없이 -->
    <!-- 시험 당일이면 '○○ 시험 오늘'(진로상담 ◇B) -->
    <p v-if="rest.exam.value" class="rds__dday">
      <template v-if="rest.exam.value.days === 0"><span>{{ COPY.ddayTitle(rest.exam.value.name) }} 오늘</span></template>
      <template v-else><b>{{ COPY.ddayBadge(rest.exam.value.days) }}</b><span>{{ COPY.ddayTitle(rest.exam.value.name) }}</span></template>
      <small>{{ mdLabel(rest.exam.value.date) }}</small>
    </p>
    <ul class="rds__rows">
      <li v-for="l in rest.sheetLines.value" :key="l.key" class="rds__row">
        <span class="rds__chip" :style="l.chip"><AppIcon :name="l.icon" /></span>
        <!-- 가까운 날을 지나친 까닭은 이름 아래 작게(사용성 QA 4 — '내일 여유 있는데 왜 토요일?') -->
        <span class="rds__name"><span>{{ l.name }}</span><small v-if="l.passed">{{ l.passed }}</small></span>
        <span class="rds__to" :class="{ 'rds__to--skip': l.skip }"><b>{{ l.label }}</b><small v-if="l.sub">{{ l.sub }}</small></span>
      </li>
    </ul>
    <!-- 옮긴 날의 할 일 수 — 날짜마다 한 번, 가까운 날부터(LHT-057 QA — 줄마다 붙이면 그 줄 하나의 결과로 읽혔다) -->
    <p v-if="rest.sheetCounts.value" class="rds__note">{{ rest.sheetCounts.value }}</p>
    <p v-for="n in rest.sheetNotes.value" :key="n" class="rds__note">{{ n }}</p>
    <div class="rds__nums">
      <!-- 안도 줄(2026-11-30 LHT-057 ⚑12) — 끝낸 칸이 없으면 'N일 그대로', 있으면 '끊기지 않아요'(오르는 숫자는 쓰지 않는다). 연속 달성 0이면 숨김(D7) -->
      <div v-if="streak > 0"><span>{{ REST_COPY.dayStreakLeft }}</span><b>{{ rest.streakSame.value ? REST_COPY.dayStreakSame(streak) : REST_COPY.streakKept }}</b></div>
      <!-- '한 주에 2번까지 · 이번이 1번째'(사용성 QA 6 — '2번 중 1번째'가 '지금까지 1번'으로도 읽혔다). 첫 주도 '한 주에'(LHT-057 QA) -->
      <div><span>{{ restLimitLabel() }}</span><b>{{ restNthLabel(rest.nth.value) }}</b></div>
    </div>
  </ConfirmSheet>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '@/shared/components/AppIcon.vue'
import ConfirmSheet from '@/shared/components/ConfirmSheet.vue'
import { showToast } from '@/shared/composables/useAppToast'
import { COPY } from '@/modules/career-design/lib/examDateRules'
import { mdLabel } from '@/modules/career-design/lib/examDate'
import { restLimitLabel, restNthLabel } from '../lib/restDay'
import { REST_COPY } from '../lib/restCopy'
import type { useRestDay } from '../composables/useRestDay'

const props = defineProps<{ rest: ReturnType<typeof useRestDay>; streak: number; weekWord: string }>()
const router = useRouter()
const open = ref(false)
const saving = ref(false)
// 할 일 메뉴에서 남은 칸이 그것 하나뿐일 때(LHT-057 ⚑6) 이 시트를 연다
defineExpose({ openSheet: () => { open.value = true } })

// 저장하는 동안·실패하면 시트를 닫지 않는다(ConfirmSheet 는 확인 뒤 닫으려 한다 — 저장 중에는 그 닫기를 받지 않는다)
async function confirm() {
  if (saving.value) return
  saving.value = true
  const ok = await props.rest.restNow().catch(() => false)
  saving.value = false
  if (ok) open.value = false
  else showToast('쉬어 가기를 저장하지 못했어요. 잠시 뒤 다시 해 주세요')
}
</script>

<style lang="scss" scoped>
// 맨 아래 줄 — 11.5px 회색 · 밑줄·굵기 없음 · 누를 자리 44px. 시안의 #737882 는 홈 바탕(#F5F5F5 안팎)에서 4.1:1 이라
// 한 단계 진한 #6B6F76(4.6:1 — 시트 둘째 줄과 같은 회색)을 쓴다(2026-11-30 impeccable 점검)
.rdf {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 2px;
  margin: 18px 16px 8px;
  &__btn {
    min-height: 44px; padding: 0 10px; border: 0; background: none;
    font: inherit; font-size: 11.5px; font-weight: 400; color: #6B6F76; cursor: pointer;
    &--link { padding: 0 6px; text-decoration: underline; text-underline-offset: 3px; }
  }
  &__text { padding: 0 2px 0 6px; font-size: 11.5px; color: #6B6F76; }
  &__sep { font-size: 11.5px; color: #6B6F76; }
}
// 시트 안(ConfirmSheet 슬롯)
.rds {
  &__dday {
    display: flex; align-items: baseline; gap: 8px; margin: 4px 0 8px; padding: 9px 12px; border-radius: 12px;
    background: #F6F7F9; font-size: 13px; font-weight: 600; color: #1A1A1A;
    b { flex: none; font-weight: 800; font-variant-numeric: tabular-nums; }
    span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    small { margin-left: auto; flex: none; font-size: 12px; font-weight: 500; color: #6B6F76; white-space: nowrap; }
  }
  &__rows { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 2px; }
  &__row { display: flex; align-items: center; gap: 10px; padding: 7px 0; }
  &__chip { flex: 0 0 30px; height: 30px; display: grid; place-items: center; border-radius: 9px; font-size: 16px; }
  &__name {
    flex: 1; min-width: 0; display: grid; gap: 1px;
    > span { font-size: 14.5px; font-weight: 600; color: #1A1A1A; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    small { font-size: 11.5px; font-weight: 500; color: #6B6F76; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  }
  &__note { margin: 6px 0 0; font-size: 12.5px; line-height: 1.45; color: #6B6F76; word-break: keep-all; }
  &__to {
    flex: none; display: grid; justify-items: end; gap: 1px; max-width: 52%; text-align: right;
    b { font-size: 13px; font-weight: 700; color: #1A1A1A; }
    small { font-size: 11.5px; font-weight: 500; color: #6B6F76; }
    &--skip b { color: #6B6F76; font-weight: 500; }
  }
  &__nums {
    margin: 12px 0 4px; padding: 12px 14px; display: grid; gap: 8px; border-radius: 12px; background: #F6F7F9;
    div { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; color: #6B6F76; }
    b { color: #1A1A1A; font-weight: 600; white-space: nowrap; }
  }
}
</style>
