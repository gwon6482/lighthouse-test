<template>
  <!-- 로그(하단 탭, 2026-10-29 기획회의) — 2026-11-30 개편(#98, 시안 workspace reviews/2026-11-28-log-page.html 정할 것 1~3):
       ‹ 달 › + 그 달 숫자(기록·쌓은 시간·기록한 날) + 작은 달력 + 날짜로 묶은 한 줄 목록. 누르면 기록 상세 -->
  <div class="rc">
    <header class="rc-bar">
      <h1 class="rc-bar__title">로그</h1>
      <span class="rc-bar__sub">진로 달성 기록</span>
    </header>

    <div v-if="loading" class="ah__loading">불러오는 중...</div>
    <template v-else>
      <!-- 계획이 없으면 하단 메뉴가 없다 — 나가는 길을 남긴다(2026-11-26 나가는 길 점검) -->
      <template v-if="!store.hasActivePlan && !all.length">
        <p class="rc-empty">
          <AppIcon name="ui-photo" />
          아직 남긴 기록이 없어요.
        </p>
        <RouterLink to="/mypage" class="ah__empty-link rc-exit"><AppIcon name="ui-avatar" />내 계정</RouterLink>
      </template>

      <div v-else class="rc-body">
        <!-- 하루 기록(로그)과 주 기록(결산)을 한곳에서(2026-12-28 LHT-057 QA 1·2 정할 것 4) — 결산(마친 주·건너뛴 주)이 하나도 없으면 숨긴다 -->
        <RouterLink v-if="reviewCount" :to="{ name: 'Career Achievement Reviews' }" class="rc-reviews" :aria-label="`주간결산 모아보기 · ${reviewCount}주`">
          <span class="rc-reviews__icon" aria-hidden="true"><AppIcon name="ui-weekly-review" /></span>
          <b class="rc-reviews__title">주간결산 모아보기</b>
          <span class="rc-reviews__n">{{ reviewCount }}주</span>
          <AppIcon name="ui-chevron-right" class="rc-reviews__chev" />
        </RouterLink>
        <div class="rc-mbar">
          <button type="button" class="rc-mbar__arrow rc-mbar__arrow--prev" aria-label="이전 달" :disabled="!hasPrev" @click="go(-1)">
            <AppIcon name="ui-chevron-right" />
          </button>
          <div class="rc-mbar__mid" aria-live="polite">
            <h2 class="rc-mbar__title">{{ monthTitle(month) }}</h2>
            <!-- ‹ 가 막혔을 때(계획 시작 달)만 이유 한 줄. › 는 설명하지 않는다(2026-11-30 QA ①) -->
            <p v-if="!hasPrev" class="rc-mbar__hint">{{ firstMonthHint(month) }}</p>
          </div>
          <button type="button" class="rc-mbar__arrow" aria-label="다음 달" :disabled="!hasNext" @click="go(1)">
            <AppIcon name="ui-chevron-right" />
          </button>
        </div>

        <div v-if="list.length" class="rc-sum">
          <div class="rc-sum__item"><strong>{{ sum.count }}개</strong><span>기록</span></div>
          <div class="rc-sum__item"><strong>{{ sum.time }}</strong><span>쌓은 시간</span></div>
          <div class="rc-sum__item"><strong>{{ sum.days }}일</strong><span>기록한 날</span></div>
        </div>

        <!-- 진하기 = 그날 완료한 일 수 + 바로 집중 수(지금 규칙 그대로). 점 = 기록이 있는 날, 누르면 그날 묶음으로 -->
        <div class="rc-cal" :aria-label="`${monthTitle(month)} 기록한 날`" role="group">
          <span v-for="w in WEEK_HEAD" :key="w" class="rc-cal__head" aria-hidden="true">{{ w }}</span>
          <span v-for="n in cells.lead" :key="'b' + n" aria-hidden="true" />
          <template v-for="d in calDays" :key="d.key">
            <button
              v-if="d.rec" type="button" class="rc-cal__day rc-cal__day--rec"
              :class="[`rc-cal__day--lv${d.level}`, { 'rc-cal__day--today': d.today }]"
              :aria-label="`${dayTitle(d.key)} 기록 보기`" @click="jump(d.key)"
            >{{ d.day }}</button>
            <!-- 색만 있고 남긴 기록이 없는 날 — 누르면 그날 끝낸 일 수와 '남긴 기록은 없어요'(2026-11-30 QA ②). 색 규칙은 그대로 -->
            <button
              v-else-if="d.level" type="button" class="rc-cal__day rc-cal__day--peek"
              :class="[`rc-cal__day--lv${d.level}`, { 'rc-cal__day--today': d.today, 'rc-cal__day--on': peekKey === d.key }]"
              :aria-label="`${dayTitle(d.key)} 끝낸 일 보기`" :aria-expanded="peekKey === d.key" aria-controls="rc-cal-note"
              @click="peekKey = peekKey === d.key ? '' : d.key"
            >{{ d.day }}</button>
            <span
              v-else class="rc-cal__day" aria-hidden="true"
              :class="[`rc-cal__day--lv${d.level}`, { 'rc-cal__day--today': d.today, 'rc-cal__day--off': d.future }]"
            >{{ d.day }}</span>
          </template>
          <p id="rc-cal-note" class="rc-cal__note" :hidden="!peekNote" aria-live="polite">{{ peekNote }}</p>
        </div>

        <div v-if="!list.length" class="rc-none">
          <AppIcon name="ui-views" />
          <strong>이 달에는 아직 기록이 없어요</strong>
          <span>할 일을 끝내고 기록을 남기면 여기에 모여요.</span>
        </div>

        <section v-for="g in days" :id="`rc-day-${g.date}`" :key="g.date" class="rc-day">
          <h3 class="rc-day__title">{{ dayTitle(g.date) }}</h3>
          <ul class="rc-list">
            <li v-for="e in g.items" :key="e.date + e.itemType + e.itemId">
              <RouterLink :to="recordPath(e)" class="rc-item">
                <span class="rc-item__bar" :style="{ background: cardColor(e) }" aria-hidden="true" />
                <span class="rc-item__main">
                  <span class="rc-item__name">{{ cardName(e) }}</span>
                  <span class="rc-item__meta">
                    <span v-if="e.itemType !== 'project'" class="rc-item__kind" :class="`rc-item__kind--${e.itemType}`">{{ e.itemType === 'free' ? FREE_LABEL : '루틴' }}</span>
                    <span v-if="e.elapsedSec">{{ recordTimeText(e.elapsedSec) }}</span>
                    <template v-if="e.itemType !== 'free'">
                      <span v-if="e.elapsedSec" aria-hidden="true">·</span>
                      <span class="rc-item__stars" role="img" :aria-label="`체감난이도 ${e.difficulty}`">
                        <AppIcon v-for="n in 5" :key="n" name="ui-star" :class="{ 'rc-item__star--on': n <= e.difficulty }" />
                      </span>
                    </template>
                    <template v-else-if="projectName(e.projectId)"><span aria-hidden="true">·</span><span>{{ projectName(e.projectId) }}</span></template>
                  </span>
                  <span v-if="lineOf(e).text" class="rc-item__line">
                    <span class="rc-item__line-text">{{ lineOf(e).text }}</span><span v-if="lineOf(e).more" class="rc-item__line-more">외 {{ lineOf(e).more }}개</span>
                  </span>
                </span>
                <span v-if="e.photoUrl" class="rc-item__thumb"><img :src="e.photoUrl" alt="" loading="lazy"></span>
                <span v-else aria-hidden="true" />
                <AppIcon name="ui-chevron-right" class="rc-item__chev" />
              </RouterLink>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/shared/components/AppIcon.vue'
import { useAchievementStore } from '@/shared/stores/achievement'
import { useAchievementEntries } from '../composables/useAchievementEntries'
import { useAchievement } from '../composables/useAchievement'
import { useCurriculumTexts } from '../composables/useRecordText'
import { categoryColor } from '../lib/planBoard'
import { cardName, FREE_LABEL } from '../lib/focusLog'
import {
  monthRange, monthTitle, monthOf, monthCells, dayTitle, dayLevel, monthSummary, groupByDay, recordPath, recordTimeText, recordLine,
  firstMonthHint, doneOnlyNote,
} from '../lib/recordLog'
import { ROUTINE_COLOR } from '../composables/usePlanBoard'
import type { AchievementEntry } from '../composables/useAchievementEntries'
import { getTodayKey } from '@/shared/utils/dev-date'
import { fetchWeeklyReviews, type WeeklyReviewDto } from '../achievement.api'
import { reviewWeeks } from '../lib/reviewWeeks'

const store = useAchievementStore()
const route = useRoute()
const router = useRouter()
const { feedSorted, entries } = useAchievementEntries()
const { getDay } = useAchievement()
const { textOf } = useCurriculumTexts()

const loading = ref(true)
// 기록 화면에서 저장한 것 모두(2026-11-26 집중모드 넓히기 — 오너 결정 3·6): 프로젝트 · 집중으로 남긴 루틴 · 바로 집중.
// '완료'만 누른 루틴은 기록(doneAt)이 없어 여기 오지 않는다
const all = computed(() => { void entries.value; return feedSorted() })
const todayKey = computed(() => getTodayKey())

// 달 — 계획 시작한 달 ~ 이번 달. 처음엔 이번 달(?month= 가 범위 안이면 그 달 — 상세에서 돌아올 때)
const months = computed(() => monthRange(store.plan?.startDate ?? '', todayKey.value))
const month = ref(monthOf(todayKey.value))
const idx = computed(() => months.value.indexOf(month.value))
const hasPrev = computed(() => idx.value > 0)
const hasNext = computed(() => idx.value >= 0 && idx.value < months.value.length - 1)
function go(step: number) {
  const next = months.value[idx.value + step]
  if (!next) return
  month.value = next
  router.replace({ query: { ...route.query, month: next } })
}
watch(months, (ms) => {
  const q = typeof route.query.month === 'string' ? route.query.month : ''
  if (q && ms.includes(q)) month.value = q
  else if (!ms.includes(month.value)) month.value = ms[ms.length - 1]!
}, { immediate: true })

const list = computed(() => all.value.filter((e) => monthOf(e.date) === month.value))
const sum = computed(() => monthSummary(list.value))
const days = computed(() => groupByDay(list.value))

const WEEK_HEAD = ['일', '월', '화', '수', '목', '금', '토']
const cells = computed(() => monthCells(month.value))
// 바로 집중은 완료가 아니라 getDay(완료 표시)에 없다 — 달력 진하기에는 기록 수로 더한다
const calDays = computed(() => {
  const free = new Map<string, number>()
  const rec = new Set<string>()
  for (const e of list.value) {
    rec.add(e.date)
    if (e.itemType === 'free') free.set(e.date, (free.get(e.date) ?? 0) + 1)
  }
  return cells.value.days.map((key) => {
    const day = getDay(key)
    return {
      key, day: Number(key.slice(8)),
      level: dayLevel(day.projects.length + day.routines.length + (free.get(key) ?? 0)),
      rec: rec.has(key), today: key === todayKey.value, future: key > todayKey.value,
    }
  })
})
// 색만 있는 날의 짧은 표시 — 달을 넘기면 닫는다
const peekKey = ref('')
watch(month, () => { peekKey.value = '' })
const peekNote = computed(() => {
  if (!peekKey.value) return ''
  const day = getDay(peekKey.value)
  return doneOnlyNote(peekKey.value, { projects: day.projects.length, routines: day.routines.length })
})
function jump(key: string) {
  document.getElementById(`rc-day-${key}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

const FREE_COLOR = '#6B6B6B'
const cardColor = (e: AchievementEntry) => (e.itemType === 'free' ? FREE_COLOR : e.itemType === 'routine' ? ROUTINE_COLOR : categoryColor(e.itemCategory))
const projectName = (id?: string) => (id ? store.plan?.projects.find((p) => p.id === id)?.name ?? '' : '')
const lineOf = (e: AchievementEntry) => (e.itemType === 'free' ? { text: '', more: 0 } : recordLine(textOf(e)))

// 맨 위 '주간결산 모아보기 · n주' — 모아보기 목록과 같은 함수로 센다(lib/reviewWeeks)
const reviews = ref<WeeklyReviewDto[]>([])
const reviewCount = computed(() => reviewWeeks(store.plan, reviews.value, todayKey.value).length)

onMounted(async () => {
  try { await store.loadActivePlan() } finally { loading.value = false }
  const planId = store.plan?.planId
  // 못 받으면 마친 결산만 빠지고 건너뛴 주는 그대로 센다(줄 하나라 화면을 막지 않는다)
  if (planId) reviews.value = await fetchWeeklyReviews(planId).catch(() => [])
})
</script>
