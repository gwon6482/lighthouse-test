<template>
  <div class="cd-complete">
    <CdYellowHeader title="나의 진로계획" :subtitle="draftPlan.name || '내 진로계획'" :back-to="prevPath('timeline')" :cancel-edit="editing" />
    <CdStepIndicator step="timeline" />

    <div class="cd-complete__body">
      <!-- 계획 요약 -->
      <div class="cd-complete__summary">
        <div class="cd-complete__summary-row">
          <span class="cd-complete__target"><AppIcon name="ui-target" /> {{ draftPlan.targetJob || '목표 직업 미설정' }} <JobGateBadges :title="draftPlan.targetJob" /></span>
          <span class="cd-complete__period">{{ periodLabel }}</span>
        </div>
      </div>

      <!-- 진행 속도 요약 — 속도·순서는 앞 화면(plan/pace)에서 정한다 -->
      <div v-if="draftPlan.projects.length" class="cd-complete__pace">
        <span class="cd-complete__pace-text">
          <template v-if="pace"><AppIcon :name="pace.icon" /> {{ pace.title }}<template v-if="draftPlan.dailyHours"> · 하루 {{ draftPlan.dailyHours }}시간</template> · 주 {{ draftPlan.weeklyHours }}시간</template>
          <template v-else>직접 배치</template>
          <template v-if="autoWeeks"> · 예상 {{ autoWeeks }}주({{ monthsLabel(autoWeeks) }})</template>
        </span>
        <button type="button" class="cd-complete__pace-btn" @click="router.push('/career-design/plan/pace')">속도 다시 정하기</button>
      </div>

      <!-- 시험일 역산(2026-11-22) — 시험까지 여유가 있으면 그대로 두고 알리기·옮기기(정할 것 5), 늦으면 한 줄, 날짜 사이 확인(정할 것 6) -->
      <div v-for="x in spareSlots" :key="`spare-${x.id}`" class="cd-complete__exam-box">
        <b>{{ COPY.spareTitle(x.name, x.spare) }}</b>
        <p>{{ COPY.spareBody(weekEndMd(draftPlan.startDate, x.end, draftPlan.reviewDay), mdLabel(x.date)) }}</p>
        <p>{{ COPY.spareTip }}</p>
        <template v-if="canMove">
          <button type="button" class="cd-complete__exam-move" @click="moveToExam(x.id)">{{ COPY.spareMove }}</button>
          <p class="cd-complete__exam-note">{{ moveEffect(x.id) }}</p>
        </template>
      </div>
      <p v-for="x in lateSlots" :key="`late-${x.id}`" class="cd-complete__exam-late">{{ COPY.lateLine(x.name, mdLabel(x.date), -x.spare) }}</p>
      <p v-for="w in examWarns" :key="w" class="cd-complete__exam-late">{{ w }}</p>
      <p v-if="editing && examSlots.length" class="cd-complete__exam-note">{{ COPY.editNote }}</p>
      <!-- 날짜로 정한 걸음(2026-11-25) — 앞 걸음이 날짜 걸음 뒤로 갔을 때·손으로 옮겨 겹칠 때 한 줄(정할 것 3, 막지 않음) -->
      <p v-for="line in datedLines" :key="line" class="cd-complete__exam-late">{{ line }}</p>

      <!-- 프로젝트 풀 -->
      <div class="cd-complete__section">
        <div class="cd-complete__section-header">
          <h3 class="cd-complete__section-title">프로젝트</h3>
          <span class="cd-complete__section-count">총 {{ draftPlan.projects.length }}개</span>
        </div>

        <!-- 카테고리 탭 -->
        <div class="cd-complete__tabs">
          <button
            v-for="cat in categories"
            :key="cat.value"
            class="cd-complete__tab"
            :class="{
              'cd-complete__tab--active': activeTab === cat.value,
              'cd-complete__tab--done': isCategoryDone[cat.value],
            }"
            :style="activeTab === cat.value
              ? { color: categoryColorMap[cat.value], borderBottomColor: categoryColorMap[cat.value] }
              : {}"
            @click="activeTab = cat.value"
          >
            {{ cat.label }}
            <span
              v-if="isCategoryDone[cat.value]"
              class="cd-complete__tab-done"
              :style="{ background: categoryColorMap[cat.value] }"
            ><AppIcon name="ui-check" /></span>
            <span
              v-else
              class="cd-complete__tab-count"
              :style="activeTab === cat.value ? { background: categoryColorMap[cat.value] } : {}"
            >{{ projectsByCategory[cat.value].length }}</span>
          </button>
        </div>

        <!-- 프로젝트 칩 -->
        <div class="cd-complete__pool">
          <p v-if="!poolProjects.length" class="cd-complete__pool-empty">
            이 카테고리에 프로젝트가 없어요
          </p>
          <div
            v-for="project in poolProjects"
            :key="project.id"
            class="cd-complete__pool-chip"
            :class="{
              'cd-complete__pool-chip--placed': isPlaced(project.id),
              'cd-complete__pool-chip--selected': selectedProject?.id === project.id,
            }"
            :style="chipStyle(project)"
            @click="selectProject(project)"
          >
            {{ project.name }}
          </div>
        </div>

        <p class="cd-complete__hint">
          {{ hintText }}
        </p>
      </div>

      <!-- 타임라인 드롭존 -->
      <div class="cd-complete__section">
        <div class="cd-complete__section-header">
          <h3 class="cd-complete__section-title">타임라인</h3>
          <span class="cd-complete__section-count">{{ placedCount }}개 배치됨</span>
        </div>

        <div v-if="!draftPlan.startDate" class="cd-complete__timeline-empty">
          진로계획 세우기에서 목표 기간을 먼저 설정해주세요
        </div>

        <template v-else-if="!totalWeeks">
          <div class="cd-complete__timeline-empty">
            목표 기간이 올바르지 않아요. 시작일과 목표일을 다시 확인해주세요
          </div>
        </template>

        <template v-else>
          <!-- 시작/종료 범위 -->
          <div class="cd-complete__tl-range">
            <div class="cd-complete__tl-range-item">
              <span class="cd-complete__tl-dot cd-complete__tl-dot--start" />
              <span class="cd-complete__tl-range-label">{{ monthWeekLabel(draftPlan.startDate, 1, draftPlan.reviewDay) }}</span>
            </div>
            <div class="cd-complete__tl-range-bar" />
            <div class="cd-complete__tl-range-item">
              <span class="cd-complete__tl-range-label">{{ monthWeekLabel(draftPlan.startDate, totalWeeks, draftPlan.reviewDay) }} · 총 {{ totalWeeks }}주</span>
              <span class="cd-complete__tl-dot cd-complete__tl-dot--end" />
            </div>
          </div>

          <div class="cd-complete__weeks">
            <template v-for="w in weekRows" :key="w.week">
            <div v-if="w.monthHeader" class="cd-complete__month-sep">{{ w.monthHeader }}</div>
            <div
              class="cd-complete__week"
              :class="{
                'cd-complete__week--target': !!selectedProject && w.canPlace,
              }"
              @click="placeAtWeek(w.week)"
            >
              <div class="cd-complete__week-head">
                <span class="cd-complete__week-num">{{ w.label }}</span>
                <span class="cd-complete__week-date">{{ w.dateLabel }}</span>
                <span
                  v-if="w.hours"
                  class="cd-complete__week-hours"
                  :class="{ 'cd-complete__week-hours--over': draftPlan.weeklyHours && w.hours > draftPlan.weeklyHours }"
                >{{ fmtH(w.hours) }}시간</span>
              </div>
              <span v-for="pin in w.pins" :key="pin" class="cd-complete__exam-pin">{{ pin }}</span>

              <div class="cd-complete__week-body">
                <p v-if="!w.bars.length" class="cd-complete__week-empty">
                  {{ selectedProject ? '탭해서 여기부터 시작' : '비어 있음' }}
                </p>

                <div
                  v-for="bar in w.bars"
                  :key="bar.project.id"
                  class="cd-complete__bar"
                  :class="[`cd-complete__bar--${bar.pos}`]"
                  :style="barStyle(bar)"
                  @click.stop="openProjectPopup(bar.project)"
                >
                  <div class="cd-complete__bar-main">
                    <span class="cd-complete__bar-name">{{ bar.project.name }}</span>
                    <span v-if="bar.pos === 'start' || bar.pos === 'only'" class="cd-complete__bar-span">
                      {{ isDated(bar.project) ? datedRange(bar.project) : `${projectWeeks(bar.project)}주` }}
                    </span>
                    <button
                      v-if="bar.pos === 'start' || bar.pos === 'only'"
                      class="cd-complete__bar-del"
                      @click.stop="removeProject(bar.project.id); draftPlan.timelineManual = true"
                    ><AppIcon name="ui-close" /></button>
                  </div>

                  <!-- 그 주차의 커리큘럼 — 사용자가 채웠을 때만 -->
                  <div v-if="bar.detail" class="cd-complete__bar-detail">
                    <span class="cd-complete__bar-wk">{{ bar.curriculumWeek }}주차</span>
                    <span class="cd-complete__bar-text">{{ bar.detail.text }}</span>
                  </div>
                </div>
              </div>
            </div>
            </template>
          </div>
          <!-- 프로젝트를 골라 배치하려는 중에만 — 달력을 한 달씩 늘린다 -->
          <button
            v-if="selectedProject"
            type="button"
            class="cd-complete__add-month"
            @click="extraMonths++"
          >+ 한 달 더</button>
        </template>
      </div>
    </div>

    <!-- 프로젝트 상세 팝업 -->
    <Teleport to="body">
      <Transition name="cd-popup">
        <div v-if="popupProject" class="cd-proj-popup" @click.self="closeProjectPopup">
          <div class="cd-proj-popup__sheet">
            <div class="cd-proj-popup__handle" />

            <div
              class="cd-proj-popup__header"
              :style="{ borderLeftColor: categoryColorMap[popupProject.category] }"
            >
              <div class="cd-proj-popup__header-left">
                <span
                  class="cd-proj-popup__cat"
                  :style="{ color: categoryColorMap[popupProject.category], background: `color-mix(in srgb, ${categoryColorMap[popupProject.category]} 10%, white)` }"
                >{{ categoryLabel(popupProject.category) }}</span>
                <h2 class="cd-proj-popup__name">{{ popupProject.name }}</h2>
                <p v-if="popupProject.goal" class="cd-proj-popup__goal">{{ popupProject.goal }}</p>
              </div>
              <button class="cd-proj-popup__close" @click="closeProjectPopup">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <path d="M15 5L5 15M5 5l10 10" stroke="#888" stroke-width="1.8" stroke-linecap="round"/>
                </svg>
              </button>
            </div>

            <div class="cd-proj-popup__body">
              <div v-if="!popupProject.curriculum?.length" class="cd-proj-popup__empty">
                등록된 주차별 계획이 없습니다
              </div>
              <div
                v-for="week in popupProject.curriculum"
                :key="week.week"
                class="cd-proj-popup__week"
              >
                <div class="cd-proj-popup__week-header">
                  <span
                    class="cd-proj-popup__week-badge"
                    :style="{ background: categoryColorMap[popupProject.category] }"
                  >{{ week.week }}주차</span>
                  <span class="cd-proj-popup__week-title">{{ week.title }}</span>
                </div>
                <ul v-if="weekEntriesOf(week).length" class="cd-proj-popup__items">
                  <li v-for="(item, i) in weekEntriesOf(week)" :key="i" class="cd-proj-popup__item">{{ item }}</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- 하단 버튼 -->
    <div class="cd-complete__footer">
      <button class="cd-complete__btn-secondary" @click="goPrev">이전으로</button>
      <button class="cd-complete__btn-primary" @click="goNext">다음으로</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useCareerDesign } from '../composables/useCareerDesign'
import { weekEntriesOf, weekDescriptionOf } from '../composables/useProjectCurriculum'
import CdYellowHeader from '../components/CdYellowHeader.vue'
import CdStepIndicator from '../components/CdStepIndicator.vue'
import { useDesignSteps } from '../composables/useDesignSteps'
import type { Project, ProjectCategory, TimelineSlot } from '../types/career-design'
import {
  provisionalWeekCount, weekRangeLabel, projectWeeks, projectEndWeek, canStartAt,
  weekDateRange, monthWeekOf, monthWeekLabel, weeksInMonth, parseDateKey, resolveProject,
  projectHoursPerWeek, lastWeekOfMonth, weekOfDate, toDateKey,
} from '../composables/usePlanTimeline'
import { getToday } from '@/shared/utils/dev-date'
import { budgetHours, stripLoad, withRoutineLoad } from '../lib/routine'
import { DEFAULT_PACE_HOURS, PACES, buildTimeline, examAgeOptions, monthsLabel, paceByKey, paceOfHours, pacedProjects, schedulePreview } from '../composables/usePlanPace'
import { examDateOf, examDateWarnings, examReport, mdLabel, shortMdLabel, startsOf, weekEndMd, weekEndYm } from '../lib/examDate'
import { COPY } from '../lib/examDateRules'
import { datedFlips, datedRange, datedSpanOf, endWord, euro, flipGroups, gwaWa, iga, isDated, mdDow, projectDatesOf } from '../lib/projectDates'
import { useAuthStore } from '@/shared/stores/auth'
import JobGateBadges from '@/shared/components/JobGateBadges.vue'
import AppIcon from '@/shared/components/AppIcon.vue'

const router = useRouter()
const { prevPath, nextPath, editing } = useDesignSteps() // 이전·다음은 새 계획/수정에 따라 다르다(useDesignSteps)
const { draftPlan, draftTimeline, syncTimeline } = useCareerDesign()

async function goPrev() {
  await syncTimeline() // 수정 중 이전으로 가도 옮긴 배치를 잃지 않게
  router.push(prevPath('timeline'))
}

async function goNext() {
  await syncTimeline()
  router.push(nextPath('timeline'))
}

// ── 카테고리 ──────────────────────────────────────
const categories: { value: ProjectCategory; label: string }[] = [
  { value: 'qualification', label: '자격요건' },
  { value: 'knowledge',     label: '분야지식' },
  { value: 'skill',         label: '직무기술' },
  { value: 'portfolio',     label: '포트폴리오' },
  { value: 'experience',    label: '실무경험' },
]
const categoryColorMap: Record<ProjectCategory, string> = {
  qualification: '#1DB95A',
  knowledge:     '#F47820',
  skill:         '#A855F7',
  portfolio:     '#4480F5',
  experience:    '#F0507E',
}
const categoryLabel = (cat: ProjectCategory) => categories.find(c => c.value === cat)?.label ?? ''

// ── 프로젝트 풀 ───────────────────────────────────
const activeTab = ref<ProjectCategory>('knowledge')

const projectsByCategory = computed(() => {
  const map = {} as Record<ProjectCategory, Project[]>
  categories.forEach(c => { map[c.value] = [] })
  draftPlan.projects.forEach(p => map[p.category]?.push(p))
  return map
})

const poolProjects = computed(() => projectsByCategory.value[activeTab.value])

function chipStyle(project: Project) {
  const color = categoryColorMap[project.category]
  if (isPlaced(project.id)) {
    return { borderColor: '#ddd', color: '#bbb', background: '#fafafa' }
  }
  return {
    borderColor: color,
    color,
    background: `color-mix(in srgb, ${color} 8%, white)`,
  }
}

// ── 주차 타임라인 ─────────────────────────────────
// 슬롯은 시작주만 들고, 점유 구간은 project.weeks 에서 파생한다.
// 목표 설정(종료일)이 맨 끝이라 여기서는 보통 종료일이 없다 → 담은 프로젝트가 다 들어갈 임시 범위
// 이미 배치돼 있으면 '마지막 배치 주가 속한 달 끝'까지만 보여 준다(2026-10-22 사용자).
// 더 뒤에 놓고 싶으면 프로젝트를 고른 상태에서 '+ 한 달 더'로 한 달씩 늘린다(extraMonths)
const extraMonths = ref(0)
// 종료일은 예상 완료일(배치에서 계산)이라 여기서 범위를 막지 않는다(2026-11-04~)
const totalWeeks = computed(() => {
  let last = 0
  for (const s of draftTimeline.value) {
    for (const p of s.projects) last = Math.max(last, projectEndWeek(s.week, resolveProject(p, draftPlan.projects)))
  }
  if (!last) return provisionalWeekCount(draftPlan.projects)
  let end = lastWeekOfMonth(draftPlan.startDate, last, draftPlan.reviewDay)
  for (let i = 0; i < extraMonths.value; i++) end = lastWeekOfMonth(draftPlan.startDate, end + 1, draftPlan.reviewDay)
  return end
})

type BarPos = 'only' | 'start' | 'middle' | 'end'
interface WeekRow {
  week: number
  label: string          // "8월 1주차"
  dateLabel: string      // "8.3 ~ 8.9"
  monthHeader: string    // 달이 바뀌는 첫 행에만 "8월 (5주)" — 아니면 ''
  bars: WeekBar[]
  canPlace: boolean
  hours: number          // 그 주에 걸친 프로젝트의 주당 시간 합
  pins: string[]         // 그 주에 든 시험 날('시험 5.15(토)' — 시험일 역산 2026-11-22)
}

interface BarDetail { text: string }
interface WeekBar {
  project: Project
  pos: BarPos
  curriculumWeek: number
  detail: BarDetail | null   // 사용자가 그 주차 설명을 채웠을 때만
}

// 그 주차의 설명. 기본 제목("프로젝트명 - n주차")은 바로 옆 프로젝트명과 겹쳐 정보가 없으므로
// 제목은 쓰지 않고, 사용자가 직접 적은 설명 텍스트만 보여준다.
// (그 주 할 일을 ' · ' 로 이어 한 줄로 — 옛 설명 글도 줄 단위로 나눠 같은 모양)
function barDetailOf(project: Project, curriculumWeek: number): BarDetail | null {
  const text = weekDescriptionOf(project.curriculum?.[curriculumWeek - 1]).replace(/\s*\n\s*/g, ' · ')
  return text ? { text } : null
}

const weekRows = computed<WeekRow[]>(() => {
  const rows: WeekRow[] = []
  const sel = selectedProject.value
  let prevMonth = -1
  for (let week = 1; week <= totalWeeks.value; week++) {
    const bars: WeekBar[] = []
    for (const slot of draftTimeline.value) {
      for (const raw of slot.projects) {
        const p = resolveProject(raw, draftPlan.projects)
        const endWeek = projectEndWeek(slot.week, p)
        if (week < slot.week || week > endWeek) continue
        const isStart = week === slot.week
        const isEnd   = week === endWeek
        const curriculumWeek = week - slot.week + 1
        bars.push({
          project: p,
          pos: isStart && isEnd ? 'only' : isStart ? 'start' : isEnd ? 'end' : 'middle',
          curriculumWeek,
          detail: barDetailOf(p, curriculumWeek),
        })
      }
    }
    // 주는 월요일이 속한 달에 귀속된다 → 달이 바뀌는 첫 행에만 월 헤더를 붙인다.
    const range = weekDateRange(draftPlan.startDate, week, draftPlan.reviewDay)
    const mw = range ? monthWeekOf(parseDateKey(range.start)!) : null
    const isNewMonth = !!mw && mw.month !== prevMonth
    if (mw) prevMonth = mw.month

    rows.push({
      week,
      label: mw ? `${mw.month}월 ${mw.week}주차` : `${week}주차`,
      dateLabel: weekRangeLabel(draftPlan.startDate, week, draftPlan.reviewDay),
      monthHeader: isNewMonth && mw ? `${mw.month}월 · ${weeksInMonth(mw.year, mw.month, draftPlan.reviewDay)}주` : '',
      bars,
      // 시작 주만 본다 — 끝이 보이는 범위를 넘어가도 놓을 수 있고, 놓으면 범위가 그 끝까지 늘어난다(2026-11-24)
      canPlace: !!sel && canStartAt(week, totalWeeks.value),
      hours: bars.reduce((n, b) => n + projectHoursPerWeek(b.project), 0),
      pins: examPins.value.get(week) ?? [],
    })
  }
  return rows
})

// ── 시험일 역산(2026-11-22) ─────────────────────────
const examCtx = computed(() => ({ startDate: draftPlan.startDate, reviewDay: draftPlan.reviewDay, newPlan: !editing.value }))
const timelineStarts = computed(() => startsOf(draftTimeline.value.flatMap((sl) => sl.projects.map((project) => ({ week: sl.week, project })))))
const examSlots = computed(() => (draftPlan.startDate ? examReport(draftPlan.projects, timelineStarts.value, examCtx.value) : []))
const spareSlots = computed(() => examSlots.value.filter((x) => x.verdict === 'ahead'))
const lateSlots = computed(() => examSlots.value.filter((x) => x.spare < 0))
const examWarns = computed(() => examDateWarnings(draftPlan.projects, timelineStarts.value, examCtx.value).map((w) =>
  w.kind === 'pair' ? COPY.pairWarn(w.text.after!, w.text.before!) : w.kind === 'gap' ? COPY.gapWarn(w.text.after!, w.text.before!, w.text.weeks!)
    : w.kind === 'grade' ? COPY.gradeWarn : COPY.courseWarn(w.text.course!)))
// 시험 날 표시 — 시험 날짜가 든 주(시험이 둘 이상이면 이름 앞말을 붙인다)
// 날짜로 정한 걸음(2026-11-25)은 마감일이 든 주에 같은 모양으로 '공모전 도전 마감 4.9(금)'(과정은 '끝')
const examPins = computed(() => {
  const m = new Map<number, string[]>()
  if (!draftPlan.startDate) return m
  const dated = draftPlan.projects.filter((p) => !!examDateOf(p))
  for (const p of dated) {
    const d = examDateOf(p)
    const w = weekOfDate(draftPlan.startDate, parseDateKey(d)!, draftPlan.reviewDay)
    if (!w) continue
    m.set(w, [...(m.get(w) ?? []), COPY.pin(shortMdLabel(d), dated.length > 1 ? COPY.pinHead(p.name) : '')])
  }
  for (const p of draftPlan.projects) {
    const d = projectDatesOf(p)
    if (!d || !isPlaced(p.id)) continue
    const w = weekOfDate(draftPlan.startDate, parseDateKey(d.end)!, draftPlan.reviewDay)
    if (!w) continue
    m.set(w, [...(m.get(w) ?? []), `${COPY.pinHead(p.name)} ${endWord(p)} ${mdDow(d.end)}`])
  }
  return m
})

// ── 날짜로 정한 걸음(2026-11-25) — 알림 줄 ──
// 앞 순서 걸음이 날짜 걸음 전에 못 끝나 뒤로 갔으면 한 줄. 새 계획이고 자동 배치 그대로면 앞에 들어가는 속도의 이름을 댄다
const datedCtx = computed(() => ({ startDate: draftPlan.startDate || toDateKey(getToday()), reviewDay: draftPlan.reviewDay, newPlan: !editing.value }))
const rangeTight = (p: Project) => datedRange(p, '~')
function fasterPaceFor(datedId: string): string {
  const now = draftPlan.weeklyHours
  if (!now || draftPlan.timelineManual || editing.value) return ''
  const L = withRoutineLoad(draftPlan.projects, draftPlan.routines)
  const opts = examAgeOptions(datedCtx.value.startDate, auth.user?.age, draftPlan.reviewDay)
  for (const pace of PACES.filter((x) => x.hours > now).sort((a, b) => a.hours - b.hours)) {
    const pv = schedulePreview(L.projects, pace.hours, opts, { ...datedCtx.value, late: new Set(draftPlan.examLate ?? []) }, budgetHours(pace.hours, L.freeMin))
    if (!datedFlips(pv.projects, pv.starts, datedCtx.value).some((f) => f.dated.id === datedId)) return pace.title
  }
  return ''
}
const datedLines = computed(() => {
  if (!draftPlan.startDate) return []
  const out: string[] = [...(draftPlan.datedExpired ?? [])]
  for (const g of flipGroups(datedFlips(draftPlan.projects, timelineStarts.value, datedCtx.value))) {
    const who = g.more ? `${g.first.name} 외 ${g.more}개` : g.first.name
    const faster = fasterPaceFor(g.dated.id)
    out.push(`${iga(who)} ${g.dated.name}(${rangeTight(g.dated)}) 뒤로 갔어요.${faster ? ` ‘${faster}’${euro(faster).slice(faster.length)} 바꾸면 앞에 들어가요.` : ''}`)
  }
  // 고정 걸음(날짜·시험일)끼리 겹쳐 한 주 시간이 속도를 넘는 주 — 자동 배치에서도 생긴다(독립 검토 ⑤). 막지 않고 한 줄
  if (draftPlan.weeklyHours) {
    const fixedIds = new Set(draftPlan.projects.filter((p) => isPlaced(p.id) && (datedSpanOf(p, datedCtx.value) || examDateOf(p))).map((p) => p.id))
    const seen = new Set<string>()
    for (const r of weekRows.value) {
      const fx = r.bars.filter((b) => fixedIds.has(b.project.id)).map((b) => b.project)
      if (fx.length < 2 || r.hours <= draftPlan.weeklyHours) continue
      const d = fx.find((p) => isDated(p)) ?? fx[0]!
      const other = fx.find((p) => p.id !== d.id)!
      const key = [d.id, other.id].sort().join('|')
      if (seen.has(key)) continue
      seen.add(key)
      const head = isDated(d) ? `${d.name}(${rangeTight(d)})` : d.name
      out.push(`${head}${gwaWa(d.name).slice(-1)} ${iga(other.name)} 겹치는 주는 한 주 시간이 속도보다 많아요.`)
    }
  }
  // 손으로 옮기거나 고친 계획 — 날짜 걸음 기간에 한 주 시간이 속도보다 많은 주가 있으면(혼자서 넘는 걸음은 빼고)
  if ((editing.value || draftPlan.timelineManual) && draftPlan.weeklyHours) {
    for (const p of draftPlan.projects) {
      const sp = isPlaced(p.id) ? datedSpanOf(p, datedCtx.value) : null
      if (!sp || projectHoursPerWeek(p) > draftPlan.weeklyHours) continue
      const over = weekRows.value.some((r) => r.week >= sp.startWeek && r.week <= sp.endWeek && r.bars.length > 1 && r.hours > draftPlan.weeklyHours!)
      if (over && !out.some((l) => l.startsWith(`${p.name}(`) && l.includes('겹치는 주'))) out.push(`${gwaWa(p.name).slice(0, -1)}(${rangeTight(p)})${gwaWa(p.name).slice(-1)} 겹치는 주는 한 주 시간이 속도보다 많아요.`)
    }
  }
  return out
})
// 시험 직전으로 옮기기 — 손으로 옮긴 배치가 없을 때만(옮기면 다시 놓는다). 고른 것은 기억해 다시 놓을 때도 그 자리
const auth = useAuthStore()
const canMove = computed(() => !draftPlan.timelineManual && !!draftPlan.weeklyHours && !editing.value)
function timelineIfLate(late: string[]) {
  const L = withRoutineLoad(draftPlan.projects, draftPlan.routines)
  const opts = examAgeOptions(draftPlan.startDate, auth.user?.age, draftPlan.reviewDay)
  return stripLoad(buildTimeline(L.projects, budgetHours(draftPlan.weeklyHours ?? DEFAULT_PACE_HOURS, L.freeMin), opts, { ...examCtx.value, late: new Set(late) }), draftPlan.projects)
}
const endOf = (t: TimelineSlot[]) => t.reduce((m, sl) => Math.max(m, ...sl.projects.map((p) => projectEndWeek(sl.week, resolveProject(p, draftPlan.projects)))), 0)
function moveEffect(id: string) {
  const next = endOf(timelineIfLate([...(draftPlan.examLate ?? []), id]))
  const now = autoWeeks.value
  return COPY.spareMoveEffect(next - now, weekEndYm(draftPlan.startDate, next, draftPlan.reviewDay), weekEndYm(draftPlan.startDate, now, draftPlan.reviewDay))
}
function moveToExam(id: string) {
  const late = [...new Set([...(draftPlan.examLate ?? []), id])]
  draftTimeline.value = timelineIfLate(late)
  draftPlan.examLate = late
}

// ── 배치 상태 ─────────────────────────────────────
const placedProjectIds = computed(() =>
  new Set(draftTimeline.value.flatMap(s => s.projects.map(p => p.id)))
)
const isPlaced = (id: string) => placedProjectIds.value.has(id)
const placedCount = computed(() => placedProjectIds.value.size)

const isCategoryDone = computed(() => {
  const result: Partial<Record<ProjectCategory, boolean>> = {}
  for (const cat of categories) {
    const projects = projectsByCategory.value[cat.value]
    result[cat.value] = projects.length > 0 && projects.every(p => isPlaced(p.id))
  }
  return result
})

// ── 요약 정보 ─────────────────────────────────────
const periodLabel = computed(() => {
  const { startDate, endDate } = draftPlan
  if (!startDate) return ''
  const fmt = (d: string) => { const [y, m] = d.split('-'); return `${y}.${m}` }
  return endDate ? `${fmt(startDate)} ~ ${fmt(endDate)} (예상 완료)` : fmt(startDate)
})

// ── 선택 → 추가 ───────────────────────────────────
const selectedProject = ref<Project | null>(null)

function selectProject(project: Project) {
  selectedProject.value = selectedProject.value?.id === project.id ? null : project
}

const hintText = computed(() => {
  const sel = selectedProject.value
  if (!sel) return '칩을 탭해서 선택하세요'
  const n = projectWeeks(sel)
  return `"${sel.name}"(${isDated(sel) ? datedRange(sel, '~') : `${n}주`}) 선택됨 — 시작할 주차를 탭하세요`
})

// ── 프로젝트 상세 팝업 ────────────────────────────
const popupProject = ref<Project | null>(null)
const openProjectPopup  = (p: Project) => { popupProject.value = p }
const closeProjectPopup = () => { popupProject.value = null }

function placeAtWeek(week: number) {
  const project = selectedProject.value
  if (!project) return
  // 시작 주가 보이는 범위 안이면 놓는다. 끝 주는 막지 않는다 — 종료일은 예상 완료일이라 배치에 따라 늘어난다
  if (!canStartAt(week, totalWeeks.value)) return
  // 날짜로 정한 걸음을 다른 주로 옮기면 날짜를 지운다 — 한 번 묻고, 옮기면 주 수 걸음이 된다(정할 것 6)
  const own = draftPlan.projects.find((p) => p.id === project.id)
  const span = own ? datedSpanOf(own, datedCtx.value) : null
  if (own && span && span.startWeek !== week) {
    if (!confirm('날짜를 지우고 옮길까요?\n옮기면 주 수로 정한 프로젝트가 돼요.')) return
    own.dateStart = ''
    own.dateEnd = ''
  }

  // 이미 배치돼 있으면 옮기는 것 — 기존 시작주에서 뺀다.
  removeProject(project.id)

  let slot = draftTimeline.value.find(s => s.week === week)
  if (!slot) {
    slot = { week, projects: [] }
    draftTimeline.value.push(slot)
    draftTimeline.value.sort((a, b) => a.week - b.week)
  }
  slot.projects.push(project)
  selectedProject.value = null
  draftPlan.timelineManual = true
}

function removeProject(projectId: string) {
  for (const slot of draftTimeline.value) {
    const idx = slot.projects.findIndex(p => p.id === projectId)
    if (idx >= 0) slot.projects.splice(idx, 1)
  }
  draftTimeline.value = draftTimeline.value.filter(s => s.projects.length > 0)
}

// ── 진행 속도 요약 ────────────────────────────────
// 속도(생활 모습)·순서는 plan/pace 화면에서 정하고 거기서 배치한다. 여기는 결과를 보고 세부 조정하는 곳.
const pace = computed(() => paceByKey(draftPlan.paceKey) ?? paceOfHours(draftPlan.weeklyHours))
const fmtH = (h: number) => (Number.isInteger(h) ? String(h) : h.toFixed(1))

// 배치된 프로젝트가 끝나는 가장 늦은 주 = 예상 기간
const autoWeeks = computed(() => {
  let last = 0
  for (const s of draftTimeline.value) {
    for (const p of s.projects) last = Math.max(last, projectEndWeek(s.week, resolveProject(p, draftPlan.projects)))
  }
  return last
})

onMounted(() => {
  // 속도 화면을 거치지 않고 비어 있는 채로 들어오면(예전 임시 계획 등) 기본 속도로 채워 둔다
  if (!draftTimeline.value.length && draftPlan.projects.length) {
    draftPlan.weeklyHours = draftPlan.weeklyHours ?? DEFAULT_PACE_HOURS
    // 큰 시험은 그 속도로 기간을 다시 잡아 넣는다(속도 고르기와 같은 계산, 2026-11-17)
    const paced = pacedProjects(draftPlan.projects, draftPlan.weeklyHours)
    draftPlan.projects.splice(0, draftPlan.projects.length, ...paced)
    const L = withRoutineLoad(draftPlan.projects, draftPlan.routines)   // 루틴 시간도 속도 예산에(2026-11-21)
    // 응시 나이 규칙도 속도 고르기와 같게(코드 검토 11-22 — 예전엔 {}를 넘겨 빠져 있었다)
    const opts = examAgeOptions(draftPlan.startDate || toDateKey(getToday()), auth.user?.age, draftPlan.reviewDay)
    draftTimeline.value = stripLoad(buildTimeline(L.projects, budgetHours(draftPlan.weeklyHours, L.freeMin), opts, { ...examCtx.value, late: new Set(draftPlan.examLate ?? []) }), draftPlan.projects)
    draftPlan.timelineManual = false
  }
})

function barStyle(bar: WeekBar) {
  const color = categoryColorMap[bar.project.category]
  return {
    background: `color-mix(in srgb, ${color} 12%, white)`,
    borderLeftColor: color,
    color,
  }
}
</script>

<style lang="scss">
.cd-complete {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  background: #F5F5F5;

  &__body {
    flex: 1;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  /* 요약 */
  &__summary {
    background: #fff;
    border-radius: 16px;
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &__summary-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  &__target {
    font-size: 15px;
    font-weight: 700;
    color: #222;
  }

  &__period {
    font-size: 12px;
    color: #aaa;
    white-space: nowrap;
  }

  /* 공통 섹션 */
  &__section {
    background: #fff;
    border-radius: 16px;
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  &__section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__section-title {
    font-size: 15px;
    font-weight: 700;
    color: #222;
  }

  &__section-count {
    font-size: 12px;
    color: #aaa;
  }

  /* 카테고리 탭 */
  &__tabs {
    display: flex;
    border-bottom: 1.5px solid #eee;
    gap: 4px;
  }

  // 분류가 5개(실무경험 시안)가 되면 이름+배지를 가로로 두면 '포트폴리오'가 꺾인다 → 위아래로 쌓고 이름은 한 줄
  &__tab {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    padding: 8px 0;
    white-space: nowrap;
    background: none;
    border: none;
    border-bottom: 2.5px solid transparent;
    font-size: 12px;
    font-weight: 500;
    color: #aaa;
    cursor: pointer;
    transition: all 0.15s;
    margin-bottom: -1.5px;

    &--active { font-weight: 700; color: #222; }
    &--done { color: #555; font-weight: 600; }
  }

  &__tab-done {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 16px;
    height: 16px;
    border-radius: 8px;
    padding: 0 4px;
    font-size: 10px;
    font-weight: 700;
    color: #fff;
  }

  &__tab-count {
    background: #eee;
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 10px;
    line-height: 1.4;
    transition: background 0.15s;
  }

  /* 프로젝트 풀 */
  &__pool {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px;
    min-height: 44px;
  }

  &__pool-empty {
    font-size: 13px;
    color: #ccc;
    padding: 10px 0;
  }

  &__pool-chip {
    border: 1.5px solid;
    border-radius: 20px;
    padding: 6px 14px;
    font-size: 13px;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    transition: opacity 0.15s, transform 0.1s, box-shadow 0.15s;

    &:active { opacity: 0.75; }

    &--selected {
      border-width: 2.5px;
      font-weight: 700;
      position: relative;

      &::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
        background: currentColor;
        opacity: 0.18;
        pointer-events: none;
      }
    }
  }

  &__hint {
    font-size: 12px;
    color: #bbb;
    text-align: center;
    margin-top: -4px;
  }

  /* 날짜 범위 바 */
  &__tl-range {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__tl-range-item {
    display: flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }

  &__tl-range-label {
    font-size: 12px;
    font-weight: 600;
    color: #555;
  }

  &__tl-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;

    &--start { background: #FFC700; }
    &--end   { background: #ccc; }
  }

  &__tl-range-bar {
    flex: 1;
    height: 2px;
    background: linear-gradient(to right, #FFC700, #ddd);
    border-radius: 2px;
  }

  /* 타임라인 */
  &__timeline-empty {
    font-size: 13px;
    color: #ccc;
    text-align: center;
    padding: 20px 0;
  }

  /* 주차 타임라인 */
  &__month-sep {
    font-size: 13px;
    font-weight: 700;
    color: #999;
    padding: 10px 2px 2px;
    border-top: 1px solid #f0f0f0;

    &:first-child { border-top: none; padding-top: 0; }
  }

  &__weeks {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__week {
    border: 1.5px solid #f0f0f0;
    border-radius: 12px;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    transition: border-color 0.15s, background 0.15s, opacity 0.15s;

    &--target {
      border-color: #FFC700;
      background: #FFFDF3;
      cursor: pointer;
    }

    &--blocked {
      opacity: 0.45;
      cursor: not-allowed;
    }
  }

  // 시험일 역산(2026-11-22)
  &__exam-box { background: #fff; border: 1.5px solid #E4F8EC; border-radius: 16px; padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; word-break: keep-all;
    b { font-size: 14px; color: #222; }
    p { margin: 0; font-size: 12.5px; color: #666; line-height: 1.5; } }
  &__exam-move { margin-top: 2px; padding: 10px; border: 1.5px solid #ddd; border-radius: 12px; background: #fff; font: inherit; font-size: 13px; font-weight: 700; color: #222; cursor: pointer; }
  &__exam-note { font-size: 11.5px !important; color: #999 !important; }
  &__exam-late { margin: 0; padding: 10px 14px; border-radius: 12px; background: #FFF4E5; color: #B54708; font-size: 12.5px; font-weight: 600; line-height: 1.5; word-break: keep-all; }
  &__exam-pin { align-self: flex-start; padding: 2px 9px; border-radius: 999px; background: #1A1A1A; color: #fff; font-size: 11px; font-weight: 700; white-space: nowrap; }

  &__week-head {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }

  &__week-num {
    font-size: 13px;
    font-weight: 700;
    color: #333;
    white-space: nowrap;
  }

  &__week-date {
    font-size: 11px;
    color: #bbb;
  }

  &__week-body {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  &__week-empty {
    font-size: 12px;
    color: #ccc;
    padding: 2px 0;
  }

  /* 프로젝트 점유 바 — 시작/중간/끝에 따라 모서리를 달리해 구간처럼 보이게 */
  &__bar {
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-left: 3px solid;
    padding: 8px 10px;
    font-size: 13px;
    cursor: pointer;

    &--only   { border-radius: 8px; }
    &--start  { border-radius: 8px 8px 0 0; }
    &--middle { border-radius: 0; }
    &--end    { border-radius: 0 0 8px 8px; }

    /* 이어지는 주차는 이름을 흐리게 — 시작 주차가 어디인지 눈에 띄게 */
    &--middle .cd-complete__bar-name,
    &--end .cd-complete__bar-name { opacity: 0.55; }
  }

  &__bar-main {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  /* 그 주차 커리큘럼 — 프로젝트명 아래 한 줄 */
  &__bar-detail {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
  }

  &__bar-wk {
    font-weight: 700;
    opacity: 0.7;
    white-space: nowrap;
  }

  &__bar-text {
    flex: 1;
    min-width: 0;
    color: #555;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__bar-items {
    font-weight: 600;
    opacity: 0.6;
    white-space: nowrap;
  }

  &__bar-name {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__bar-span {
    font-size: 11px;
    font-weight: 700;
    opacity: 0.75;
    white-space: nowrap;
  }

  &__bar-del {
    background: none;
    border: none;
    font-size: 12px;
    color: #ccc;
    cursor: pointer;
    padding: 0 2px;
    flex-shrink: 0;

    &:hover { color: #FF5555; }
  }

  /* 하단 버튼 */
  &__footer {
    padding: 16px 20px 32px;
    display: flex;
    gap: 10px;
  }

  &__btn-secondary {
    flex: 1;
    padding: 18px;
    background: #fff;
    border: 1.5px solid #ddd;
    border-radius: 16px;
    font-size: 15px;
    font-weight: 700;
    color: #666;
    cursor: pointer;

    &:active { opacity: 0.85; }
  }

  &__btn-primary {
    flex: 2;
    padding: 18px;
    background: #FFC700;
    border: none;
    border-radius: 16px;
    font-size: 17px;
    font-weight: 700;
    color: #fff;
    cursor: pointer;

    &:active { opacity: 0.85; }

    &:disabled {
      background: #e8e8e8;
      color: #aaa;
      cursor: not-allowed;
    }
  }
}

/* ── 프로젝트 상세 팝업 ─────────────────────────── */
.cd-proj-popup {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 1000;
  display: flex;
  align-items: flex-end;

  &__sheet {
    width: 100%;
    max-height: 80vh;
    background: #fff;
    border-radius: 20px 20px 0 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  &__handle {
    width: 36px;
    height: 4px;
    background: #ddd;
    border-radius: 2px;
    margin: 12px auto 4px;
    flex-shrink: 0;
  }

  &__header {
    padding: 14px 20px 16px;
    border-left: 4px solid;
    margin: 0 20px;
    border-radius: 2px;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    flex-shrink: 0;
  }

  &__header-left {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__cat {
    font-size: 11px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 10px;
    align-self: flex-start;
  }

  &__name {
    font-size: 17px;
    font-weight: 700;
    color: #1a1a1a;
    margin: 0;
    line-height: 1.3;
  }

  &__goal {
    font-size: 13px;
    color: #888;
    margin: 0;
    line-height: 1.4;
  }

  &__close {
    flex-shrink: 0;
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #F5F5F5;
    border: none;
    border-radius: 50%;
    cursor: pointer;
    margin-top: 2px;
  }

  &__body {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px 32px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  &__empty {
    font-size: 13px;
    color: #bbb;
    text-align: center;
    padding: 24px 0;
  }

  &__week {
    background: #fafafa;
    border: 1px solid #eee;
    border-radius: 12px;
    overflow: hidden;
  }

  &__week-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-bottom: 1px solid #eee;
  }

  &__week-badge {
    font-size: 11px;
    font-weight: 700;
    color: #fff;
    padding: 2px 8px;
    border-radius: 10px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  &__week-title {
    font-size: 13px;
    font-weight: 600;
    color: #222;
  }

  &__items {
    list-style: none;
    margin: 0;
    padding: 8px 14px 10px 14px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__item {
    font-size: 13px;
    color: #555;
    padding-left: 12px;
    position: relative;
    line-height: 1.4;

    &::before {
      content: '·';
      position: absolute;
      left: 0;
      color: #bbb;
    }
  }
}

/* 팝업 트랜지션 */
.cd-popup-enter-active,
.cd-popup-leave-active {
  transition: opacity 0.22s ease;

  .cd-proj-popup__sheet {
    transition: transform 0.22s ease;
  }
}
.cd-popup-enter-from,
.cd-popup-leave-to {
  opacity: 0;

  .cd-proj-popup__sheet {
    transform: translateY(100%);
  }
}

/* CompletePage 슬롯 아이템 클릭 가능 표시 */
.cd-complete__slot-item {
  cursor: pointer;
  transition: background 0.12s;

  &:hover { background: #fafafa; }
}


.cd-complete__pace {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  background: #fff;
  border-radius: 16px;
  padding: 12px 16px;
}
.cd-complete__pace-text { font-size: 13px; font-weight: 600; color: #444; min-width: 0; }
.cd-complete__pace-btn {
  flex-shrink: 0;
  border: none;
  background: #FFF6D6;
  color: #B07D00;
  font-size: 12px;
  font-weight: 700;
  border-radius: 8px;
  padding: 7px 10px;
  cursor: pointer;
}
.cd-complete__week-hours { margin-left: auto; font-size: 11px; font-weight: 700; color: #999; white-space: nowrap; }
.cd-complete__week-hours--over { color: #E5484D; }

.cd-complete__add-month {
  width: 100%;
  margin-top: 8px;
  padding: 12px;
  border: 1.5px dashed #ccc;
  border-radius: 12px;
  background: #fff;
  font-size: 14px;
  font-weight: 700;
  color: #777;
  cursor: pointer;
}
</style>
