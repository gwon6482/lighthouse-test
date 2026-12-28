<template>
  <!-- 주간결산 모아보기(2026-10-30) — 마이페이지 '진로 관리'에서.
       지나간 주를 모두 최신 주부터 보여 준다(2026-11-04). 결산을 건너뛴 주도 성과는 기록에서 다시 계산하고,
       사용자가 입력하는 것(만족도·메모·다짐·속도 변경)만 빠진다 -->
  <div class="rc">
    <header class="rc-bar">
      <button type="button" class="rvl-back" aria-label="뒤로" @click="safeBack(router, '/mypage')"><AppIcon name="ui-back" /></button>
      <h1 class="rc-bar__title">주간결산 모아보기</h1>
      <span class="rc-bar__sub">{{ rows.length }}주</span>
    </header>

    <div v-if="loading" class="ah__loading">불러오는 중...</div>
    <p v-else-if="!rows.length" class="rc-empty">
      <AppIcon name="ui-weekly-review" />
      아직 지나간 주가 없어요.<br>한 주가 끝나면 홈에서 결산할 수 있어요.
    </p>

    <ul v-else class="rvl">
      <li v-for="r in rows" :key="r.weekStart" class="rvl-card" :class="{ 'rvl-card--open': isOpen(r.weekStart) }">
        <!-- 누르면 그 자리에서 펼쳐요(2026-12-28 LHT-057 QA 1·2 정할 것 1) — 여러 장 펼쳐 둘 수 있고, 펼친 상태는 기억하지 않는다 -->
        <button type="button" class="rvl-card__toggle" :aria-expanded="isOpen(r.weekStart)" :aria-controls="detailId(r)" @click="toggle(r.weekStart)">
        <span class="rvl-card__head">
          <strong>{{ r.weekNo ? `${r.weekNo}주차` : '한 주' }}</strong>
          <span>{{ range(r) }}</span>
          <span v-if="r.review" class="rvl-card__stars" :aria-label="`만족도 ${r.review.satisfaction}`"><AppIcon v-for="n in 5" :key="n" name="ui-star" :class="{ on: n <= (r.review.satisfaction ?? 0) }" /></span>
          <span v-else class="rvl-card__skip">결산 안 함</span>
          <AppIcon name="ui-chevron-right" class="rvl-card__chev" aria-hidden="true" />
        </span>
        <span class="rvl-card__nums">
          <span><b>{{ r.percent }}%</b><small>완료<em v-if="r.restLabel" class="rvl-card__rest">{{ r.restLabel }}</em></small></span>
          <span><b>{{ r.progressBefore }}→{{ r.progressAfter }}%</b><small>전체 진행</small></span>
          <span><b>{{ r.fullDays }}/{{ r.workDays }}일</b><small>다 해낸 날</small></span>
        </span>
        <template v-if="r.review">
          <span v-if="r.review.note" class="rvl-card__note">{{ r.review.note }}</span>
          <span v-if="r.review.pledge" class="rvl-card__pledge"><AppIcon name="ui-target" /> {{ r.review.pledge }}</span>
          <span v-if="r.review.paceTo && r.review.paceFrom && r.review.paceTo !== r.review.paceFrom" class="rvl-card__pace">
            속도 {{ paceTitle(r.review.paceFrom) }} → <b>{{ paceTitle(r.review.paceTo) }}</b>
            <template v-if="r.review.endDateFrom && r.review.endDateTo"> · 완료 예정 {{ md(r.review.endDateFrom) }} → {{ md(r.review.endDateTo) }}</template>
          </span>
        </template>
        </button>
        <ReviewWeekDetail
          v-if="isOpen(r.weekStart)" :id="detailId(r)" :board="board"
          :week-start="r.weekStart" :week-end="r.weekEnd" :week-no="r.weekNo"
          :saved-streak="r.review ? (r.review.stats.streak ?? null) : null"
        />
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '@/shared/components/AppIcon.vue'
import { safeBack } from '@/shared/utils/navigation'
import { fetchWeeklyReviews, type WeeklyReviewDto } from '../achievement.api'
import { paceByKey } from '@/modules/career-design/composables/usePlanPace'
import { usePlanBoard } from '../composables/usePlanBoard'
import { parseDateKey, toDateKey } from '../composables/useWeeklySchedule'
import { progressUpToWeek } from '../lib/planBoard'
import { dayTally, restDaysOf, restItemsOf } from '../lib/restDay'
import { REST_COPY } from '../lib/restCopy'
import { reviewWeeks } from '../lib/reviewWeeks'
import ReviewWeekDetail from '../components/ReviewWeekDetail.vue'

interface Row {
  weekStart: string; weekEnd: string; weekNo: number | null
  percent: number; progressBefore: number; progressAfter: number; fullDays: number; workDays: number
  review: WeeklyReviewDto | null // 마친 결산(없으면 건너뛴 주)
  restLabel: string              // 쉬어 간 날(#107)·건너뛴 할 일(LHT-057)이 있는 주 — '완료 %' 옆 '쉬어 간 날 빼고' 등(없으면 '')
}

const router = useRouter()
const board = usePlanBoard()
const { plan, todayKey } = board
const loading = ref(true)
const reviews = ref<WeeklyReviewDto[]>([])
const DOW = ['일', '월', '화', '수', '목', '금', '토']
const md = (k: string) => { const [, m, d] = k.split('-').map(Number); return `${m}/${d}` }
const range = (r: Row) => {
  const f = (k: string) => { const [y, m, d] = k.split('-').map(Number); return `${m}/${d}(${DOW[new Date(y!, m! - 1, d!).getDay()]})` }
  return r.weekEnd ? `${f(r.weekStart)} ~ ${f(r.weekEnd)}` : f(r.weekStart)
}
const paceTitle = (k: string) => paceByKey(k)?.title ?? k

// 결산을 건너뛴 주 — 결산 화면(useWeekReview)과 같은 규칙으로 그 주 7일의 기록을 센다
function computedRow(weekNo: number, weekStart: string, weekEnd: string): Row {
  const pl = plan.value!
  let planned = 0, done = 0
  const tallyDays: { key: string; planned: number; done: number }[] = []
  const d = parseDateKey(weekStart)!
  for (let i = 0; toDateKey(d) <= weekEnd && i < 14; i++, d.setDate(d.getDate() + 1)) { // 1주차는 7~13일
    const key = toDateKey(d)
    if (key < pl.startDate) continue
    const items = board.itemsOn(d)
    const n = items.filter((it) => board.itemDone(it, key)).length
    planned += items.length; done += n
    tallyDays.push({ key, planned: items.length, done: n })
  }
  // '다 해낸 날'은 결산 화면과 같은 함수(R6 — 쉬어 간 날 · 지나간 날 바꾸기 날을 같게 센다)
  const sched = board.schedules.value.find((s) => s.weekStart === weekStart)
  const restDays = restDaysOf(sched)
  const { fullDays, workDays } = dayTally(tallyDays, restDays)
  const upTo = (w: number) => progressUpToWeek(pl.projects, pl.timeline, w, board.isItemDone)
  return {
    weekStart, weekEnd, weekNo,
    percent: planned ? Math.round((done / planned) * 100) : 0,
    progressBefore: upTo(weekNo - 1), progressAfter: upTo(weekNo),
    fullDays, workDays, review: null,
    // 결산을 건너뛴 주는 그 주 일정 문서의 쉬어 간 날로(#107)
    restLabel: REST_COPY.excluded(restDays.length > 0, restItemsOf(sched).some((o) => !o.to)),
  }
}

// 마친 결산은 저장된 값 그대로(카드 위 숫자 — 2026-12-28 정할 것 3)
function savedRow(r: WeeklyReviewDto): Row {
  return {
    weekStart: r.weekStart, weekEnd: r.weekEnd, weekNo: r.weekNo,
    percent: r.stats.percent, progressBefore: r.stats.progressBefore, progressAfter: r.stats.progressAfter,
    fullDays: r.stats.fullDays, workDays: r.stats.workDays, review: r,
    restLabel: REST_COPY.excluded((r.stats.restDays ?? 0) > 0, (r.stats.restItemsSkipped ?? 0) > 0),
  }
}

// 지나간 주(끝난 주) + 마친 결산 — 최신 주가 위(lib/reviewWeeks — 로그 탭 'n주'와 같은 목록)
const rows = computed<Row[]>(() => reviewWeeks(plan.value, reviews.value, todayKey.value)
  .map((w) => (w.review ? savedRow(w.review) : computedRow(w.weekNo!, w.weekStart, w.weekEnd))))

// 펼친 카드(정할 것 1) — 처음엔 모두 접힘, 기억하지 않는다
const open = ref<ReadonlySet<string>>(new Set())
const isOpen = (weekStart: string) => open.value.has(weekStart)
function toggle(weekStart: string) {
  const next = new Set(open.value)
  if (next.has(weekStart)) next.delete(weekStart)
  else next.add(weekStart)
  open.value = next
}
const detailId = (r: Row) => `rvl-more-${r.weekStart}`

onMounted(async () => {
  try {
    await board.load()
    if (plan.value) reviews.value = await fetchWeeklyReviews(plan.value.planId)
  } catch { /* 빈 목록 */ } finally { loading.value = false }
})
</script>
