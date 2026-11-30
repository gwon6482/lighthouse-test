<template>
  <div class="rm">
    <div v-if="loading" class="ah__loading">불러오는 중...</div>

    <div v-else-if="!plan" class="ah__empty">
      <span class="ah__empty-icon"><AppIcon name="ui-target" /></span>
      <p class="ah__empty-text">아직 진로계획이 없어요</p>
      <button class="ah__empty-btn" @click="router.push('/career-design')">진로계획 만들러 가기</button>
      <!-- 계획이 없으면 하단 메뉴가 없다 — 로그아웃·탈퇴로 가는 길을 남긴다(진로달성 홈 v0.1.53과 같은 줄, 2026-11-26 나가는 길 점검) -->
      <button type="button" class="ah__empty-link" @click="router.push('/mypage')"><AppIcon name="ui-avatar" />내 계정</button>
    </div>

    <template v-else>
      <!-- 머리 — 간소화한 고정 바(사용자 2026-10-28): 제목 · % · 막대 · 지금 주차/남은 기간 -->
      <header class="rm-bar">
        <div class="rm-bar__row">
          <h1 class="rm-bar__title">{{ goalTitle }}</h1>
          <strong class="rm-bar__pct">{{ progress.percent }}<small>%</small></strong>
        </div>
        <span class="rm-bar__track"><i :style="{ width: `${shown ? progress.percent : 0}%` }" /></span>
        <p class="rm-bar__meta">
          <template v-if="phase === 'running' && weekNumber">지금 <strong>{{ weekNumber }}주차</strong> / {{ totalWeeks }}주</template>
          <template v-else-if="phase === 'before'">출발 전</template>
          <template v-else>계획 기간 끝</template>
          <span aria-hidden="true"> · </span>{{ remainingLabel }}
        </p>
      </header>

      <!-- 여정 — 시작 주차 순 정거장. '지금 여기'는 아직 시작 안 한 첫 정거장 앞 -->
      <ol class="rm-path">
        <li class="rm-node rm-node--start">
          <span class="rm-node__dot"><AppIcon name="onboard-launch" /></span>
          <div class="rm-node__flag"><strong>출발</strong> {{ startLabel }}</div>
        </li>

        <template v-for="(s, i) in roadmap" :key="s.project.id">
          <li v-if="i === hereIndex" ref="hereEl" class="rm-here">
            <span class="rm-here__pill">지금 여기<template v-if="weekNumber"> · {{ weekNumber }}주차</template></span>
          </li>
          <li class="rm-node" :class="`rm-node--${s.status}`" :data-now="s.status === 'now' || undefined">
            <span class="rm-node__dot">
              <AppIcon v-if="s.status === 'done'" name="ui-check" />
              <i v-else />
            </span>
            <button type="button" class="rm-stop" :aria-expanded="open[s.project.id] === 'all'" @click="toggle(s.project.id)">
              <span class="rm-stop__top">
                <span class="rm-stop__chip" :style="{ color: categoryColor(s.project.category), background: tint(categoryColor(s.project.category)) }">
                  <AppIcon :name="s.project.period ? 'kind-period' : (methodIcon(s.project.method) || 'ui-target')" />
                </span>
                <span v-if="datedRangeSlash(s.project)" class="rm-stop__when">{{ datedRangeSlash(s.project) }} · {{ s.startWeek }}~{{ s.endWeek }}주차</span>
                <span v-else class="rm-stop__when">{{ s.startWeek }}~{{ s.endWeek }}주차 · {{ spanFrom(s, s.startWeek, s.endWeek) }}</span>
                <span class="rm-stop__status">{{ statusLabel(s) }}</span>
                <AppIcon name="ui-chevron-down" class="rm-stop__chev chevron-toggle" :class="{ 'chevron-toggle--open': open[s.project.id] === 'all' }" />
              </span>
              <span class="rm-stop__name"><PeriodTag v-if="s.project.period" /> {{ s.project.name }}</span>
              <span class="rm-stop__cat">{{ categoryLabel(s.project.category) }}</span>
              <span v-if="s.total" class="rm-stop__bar">
                <i :style="{ width: `${(s.done / s.total) * 100}%`, background: categoryColor(s.project.category) }" />
              </span>
              <span v-if="s.total" class="rm-stop__count">{{ s.done }} / {{ s.total }}</span>
            </button>
            <!-- 진행 중 정거장은 처음엔 '이번 주'만, 누르면 전체 주차 -->
            <ul v-if="open[s.project.id]" class="rm-weeks">
              <li
                v-for="w in weeksShown(s)" :key="w.week" class="rm-week"
                :class="{ 'rm-week--now': s.startWeek + w.week - 1 === weekNumber }"
              >
                <span class="rm-week__label">
                  {{ roadmapWeekLabel(s.startWeek, w.week, weekNumber).title }}
                  <small>{{ roadmapWeekLabel(s.startWeek, w.week, weekNumber).sub }} · {{ spanFrom(s, s.startWeek + w.week - 1, s.startWeek + w.week - 1) }}</small>
                </span>
                <!-- 단계 진도(2026-11-22) — 지금 주에만. 이름 'OOO (k/n)'이고 n ≥ 5인 진도 프로젝트 -->
                <div v-for="ph in nowPhase(s, w)" :key="ph.n" class="rm-week__phase">
                  <span class="rm-week__phase-row">
                    <span class="rm-week__phase-name">{{ ph.name }}</span>
                    <span class="rm-week__phase-num">{{ ph.k }}/{{ ph.n }}주</span>
                  </span>
                  <span class="rm-week__phase-track" aria-hidden="true"><i :style="{ width: `${(ph.k / ph.n) * 100}%` }" /></span>
                  <span class="rm-week__phase-sub">{{ phaseLineSub(ph) }}</span>
                </div>
                <span v-for="(e, k) in w.entries" :key="k" class="rm-week__item" :class="{ 'rm-week__item--done': e.done }">
                  <AppIcon :name="e.done ? 'ui-check' : 'ui-chevron-right'" />{{ e.text }}
                </span>
                <!-- 과정은 할 일 대신 그 주에 다니는 이름(근무·실습·쉬는 주) -->
                <span v-if="s.project.period && w.title" class="rm-week__item"><AppIcon name="kind-period" />{{ w.title }}</span>
                <!-- 할 일이 빈 주는 그 주 제목(이름만 되풀이하는 제목·단계 진도 줄이 있는 주는 빼요 — LHT-008 정할 것 5) -->
                <span v-else-if="!w.entries.length && emptyWeekTitle(s, w)" class="rm-week__item">{{ emptyWeekTitle(s, w) }}</span>
              </li>
              <li v-if="open[s.project.id] === 'week' && s.weeks.length > 1">
                <button type="button" class="rm-weeks__all" @click="open[s.project.id] = 'all'">전체 {{ s.weeks.length }}주 보기</button>
              </li>
              <!-- 프로젝트 빼기(LHT-008 #112 ⑨) — 펼친 맨 아래 작게. 확인 판을 거쳐 바로 저장 -->
              <li v-if="phase === 'running'" class="rm-weeks__drop-row">
                <button type="button" class="rm-weeks__drop" @click="askDrop(s)">이 프로젝트 빼기</button>
              </li>
            </ul>
          </li>
        </template>
        <li v-if="hereIndex === roadmap.length && phase === 'running'" ref="hereEl" class="rm-here">
          <span class="rm-here__pill">지금 여기<template v-if="weekNumber"> · {{ weekNumber }}주차</template></span>
        </li>

        <li class="rm-node rm-node--goal">
          <span class="rm-node__dot"><AppIcon name="ui-target" /></span>
          <div class="rm-node__flag">
            <strong>{{ plan.targetJob || '목표' }}</strong> {{ endLabel }}
            <span class="rm-node__dday">{{ dDay }}</span>
          </div>
        </li>
      </ol>

      <p v-if="!roadmap.length" class="rm-empty">타임라인에 배치한 프로젝트가 없어요.</p>
      <!-- 새 프로젝트 시작하기(#99, 2026-11-26) — 홈 '이번 주 목표' 아래와 같은 흐름 -->
      <div v-if="phase === 'running'" class="ah-add ah-add--roadmap">
        <button type="button" class="ah-add__btn" @click="addOpen = true"><span aria-hidden="true">+</span> 새 프로젝트 시작하기</button>
      </div>
    </template>
    <AddProjectSheet :open="addOpen" @close="addOpen = false" />
    <ConfirmSheet
      v-model="dropOpen" :title="dropTarget ? dropTitle(dropTarget.project.name) : ''"
      message="오늘부터 할 일과 로드맵에서 빠져요. 남긴 기록은 로그에 그대로 있어요."
      confirm-label="빼기" cancel-label="그대로 두기" danger @confirm="confirmDrop"
    >
      <!-- 함께 하던 루틴 — 붙은 루틴이 있을 때만, 처음 켜짐(정할 것 13). 여럿이라도 한 번에 묻는다 -->
      <label v-if="dropRoutines.length" class="rm-drop__check">
        <input v-model="endRoutines" type="checkbox" />
        <span>함께 하던 루틴도 끝내기 · {{ dropRoutines.map((r) => r.name).join(', ') }}</span>
      </label>
    </ConfirmSheet>
  </div>
</template>

<script setup lang="ts">
// 로드맵 — 전체 계획에서 지금 어디까지 왔고 남은 여정이 무엇인지(2026-10-28, 사용자 요청)
// 데이터·계산은 메인과 같은 usePlanBoard / lib/planBoard(roadmapStops)
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '@/shared/components/AppIcon.vue'
import { usePlanBoard } from '../composables/usePlanBoard'
import { categoryColor, categoryLabel, roadmapWeekLabel, parsePlanDate, daysBetween, phaseProgress, phaseLineSub, type PhaseProgress, type RoadmapStop } from '../lib/planBoard'
import { methodIcon } from '@/modules/career-design/composables/projectMethods'
import { datedRangeSlash, mdSlash, projectDatesOf, startOnInWeek } from '@/modules/career-design/lib/projectDates'
import PeriodTag from '@/modules/career-design/components/PeriodTag.vue'
import AddProjectSheet from '../components/AddProjectSheet.vue'
import ConfirmSheet from '@/shared/components/ConfirmSheet.vue'
import { showToast } from '@/shared/composables/useAppToast'
import { meaningfulWeekTitle } from '../lib/weekGoal'
import { attachedRoutinesOf, dropTitle } from '../lib/dropProject'
import { josaEulReul } from '@/modules/encyclopedia/lib/preparation'
import { useDropProject } from '../composables/useDropProject'

const router = useRouter()
const { loading, plan, phase, today, todayKey, load, progress, dDay, weekNumber, totalWeeks, roadmap, weekSpanLabel } = usePlanBoard()
const addOpen = ref(false)

// 할 일이 빈 주의 제목(LHT-008 정할 것 5) — 단계 진도 줄('OOO (k/n)')이 있는 주는 그 줄이 이미 이름을 보인다
const emptyWeekTitle = (s: RoadmapStop, w: RoadmapStop['weeks'][number]) => (nowPhase(s, w).length ? '' : meaningfulWeekTitle(s.project.name, w.title))

// 프로젝트 빼기(LHT-008 #112 ⑨)
const { drop } = useDropProject()
const dropOpen = ref(false)
const dropTarget = ref<RoadmapStop | null>(null)
const endRoutines = ref(true)
const dropRoutines = computed(() => (dropTarget.value && plan.value ? attachedRoutinesOf(plan.value.routines, dropTarget.value.project.id) : []))
function askDrop(s: RoadmapStop) {
  dropTarget.value = s
  endRoutines.value = true
  dropOpen.value = true
}
async function confirmDrop() {
  const s = dropTarget.value
  const pl = plan.value
  if (!s || !pl) return
  const ok = await drop({
    planId: pl.planId, projectId: s.project.id, todayKey: todayKey.value,
    endRoutineIds: endRoutines.value ? dropRoutines.value.map((r) => r.id) : [],
  })
  dropTarget.value = null
  showToast(ok ? `${s.project.name}${josaEulReul(s.project.name)} 뺐어요` : '빼지 못했어요. 다시 해 주세요.', 2500)
}

const tint = (c: string) => `color-mix(in srgb, ${c} 14%, white)`
const ymd = (s?: string) => { const d = parsePlanDate(s); return d ? `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}` : '' }
const startLabel = computed(() => ymd(plan.value?.startDate))
const endLabel = computed(() => ymd(plan.value?.endDate))
// 기간 글 — 오늘부터 시작한 걸음(startOn)은 그 주 첫날이 아니라 시작일부터('11/27~12/21', #112 ⑥). 주 칸은 그대로 주 단위
function spanFrom(s: RoadmapStop, fromWeek: number, toWeek: number): string {
  const span = weekSpanLabel(fromWeek, toWeek)
  const pl = plan.value
  const on = fromWeek === s.startWeek && pl ? startOnInWeek(s.project, s.startWeek, { startDate: pl.startDate, reviewDay: pl.reviewDay }) : null
  return on && span ? `${mdSlash(on)}~${span.split('~')[1]}` : span
}
const goalTitle = computed(() => plan.value?.targetJob ? `${plan.value.targetJob}까지의 여정` : '나의 여정')
const remainingLabel = computed(() => {
  const e = parsePlanDate(plan.value?.endDate)
  if (!e) return ''
  const left = daysBetween(today.value, e)
  if (left < 0) return '계획 완료'
  const w = Math.ceil(left / 7)
  return left < 7 ? `남은 ${left}일` : `남은 약 ${w}주`
})

// '지금 여기' — 아직 시작 안 한 첫 정거장 앞(모두 시작했으면 맨 끝, 시작 전이면 맨 앞)
const hereIndex = computed(() => {
  if (phase.value !== 'running') return -1
  const i = roadmap.value.findIndex((s) => s.status === 'next')
  return i === -1 ? roadmap.value.length : i
})

function statusLabel(s: RoadmapStop): string {
  if (s.project.stoppedAt) return '그만둠'          // 과정을 주간결산에서 그만둔 것(2026-11-16)
  if (s.status === 'done') return '완료'
  if (s.status === 'now') return '진행 중'
  // 날짜로 정한 걸음(2026-11-25) — 마감일이 보이게(정할 것 5). 오늘 할 일엔 더 나오지 않는다(지금 모든 걸음과 같음)
  const dates = projectDatesOf(s.project)
  if (s.status === 'past' && dates) return `${mdSlash(dates.end)} 마감 지남 · 남은 ${s.total - s.done}`
  if (s.status === 'past') return `남은 항목 ${s.total - s.done}`
  const wk = weekNumber.value
  return wk && phase.value === 'running' ? `${s.startWeek - wk}주 뒤 시작` : '예정'
}

// 펼침 — 처음엔 진행 중인 정거장만 '이번 주'로 펼친다. 누르면 전체 주차 ↔ 접기
type OpenMode = 'week' | 'all'
const open = ref<Record<string, OpenMode | undefined>>({})
const toggle = (id: string) => { open.value = { ...open.value, [id]: open.value[id] === 'all' ? undefined : 'all' } }
function weeksShown(s: RoadmapStop) {
  if (open.value[s.project.id] !== 'week' || !weekNumber.value) return s.weeks
  const cur = weekNumber.value - s.startWeek + 1
  return s.weeks.filter((w) => w.week === cur)
}

// 단계 진도 — 지금 주(달력)에만, 과정은 늘 빼고, 주 이름 'OOO (k/n)'만(직접 만든 이름·짧은 단계는 없음).
// 0개 또는 1개짜리 목록으로 돌려 템플릿에서 한 번만 계산한다
function nowPhase(s: RoadmapStop, w: RoadmapStop['weeks'][number]): PhaseProgress[] {
  if (!weekNumber.value || s.startWeek + w.week - 1 !== weekNumber.value) return []
  const p = phaseProgress(w.title, !!s.project.period)
  return p ? [p] : []
}

const shown = ref(false)
const hereEl = ref<HTMLElement[] | HTMLElement | null>(null)

// 지금 위치로 데려간다 — 진행 중인 첫 정거장(없으면 '지금 여기')을 고정 바 바로 아래로.
// ⚠️ 라우터 scrollBehavior({ top: 0 })가 화면이 붙은 **뒤**에 돌아서, mounted 에서 바로 옮기면
//    하단 탭으로 들어올 때 맨 위로 되돌아간다(계획이 이미 로드돼 있어 load 가 빨리 끝나는 경우). 그래서 한 박자 뒤에 옮긴다
function scrollToNow() {
  const now = document.querySelector<HTMLElement>('.rm-node[data-now]')
  const here = Array.isArray(hereEl.value) ? hereEl.value[0] : hereEl.value
  ;(now ?? here)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}
onMounted(async () => {
  await load()
  for (const s of roadmap.value) if (s.status === 'now') open.value[s.project.id] = 'week'
  await nextTick()
  requestAnimationFrame(() => requestAnimationFrame(() => { shown.value = true }))
  setTimeout(scrollToNow, 150)
})
</script>
