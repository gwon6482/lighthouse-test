// 진로달성 메인·로드맵이 같이 쓰는 계산(2026-10-28) — 화면과 무관한 순수 함수만 둔다.
// 화면 연결은 composables/usePlanBoard.ts.
import type { DayOfWeek, Project, ProjectCategory, TimelineSlot } from '@/modules/career-design/types/career-design'
import { weekEntriesOf } from '@/modules/career-design/composables/useProjectCurriculum'
import { projectEndWeek, projectStartWeek, weekOfDate, weekDateRange } from '@/modules/career-design/composables/usePlanTimeline'
import { PART } from '@/modules/career-design/lib/examPace'
import { projectDatesOf } from '@/modules/career-design/lib/projectDates'
import { REST_COPY } from './restCopy'

// 분류 색·라벨 — ⚠️ 같은 표가 여러 화면에 복제돼 있다(실무경험 추가 때 18곳). 새 화면은 여기 것을 쓴다
export const CATEGORY_META: Record<ProjectCategory, { label: string; color: string }> = {
  qualification: { label: '자격요건',   color: '#1DB95A' },
  knowledge:     { label: '분야지식',   color: '#F47820' },
  skill:         { label: '직무기술',   color: '#A855F7' },
  portfolio:     { label: '포트폴리오', color: '#4480F5' },
  experience:    { label: '실무경험',   color: '#F0507E' },
}
export const categoryColor = (c?: ProjectCategory) => (c && CATEGORY_META[c]?.color) || '#AAAAAA'
export const categoryLabel = (c?: ProjectCategory) => (c && CATEGORY_META[c]?.label) || ''

// 을/를 — 마지막 글자 받침으로(한글이 아니면 '을(를)')
export function objectJosa(w: string): string {
  const c = w.trim().slice(-1).charCodeAt(0) - 0xac00
  if (Number.isNaN(c) || c < 0 || c > 11171) return '을(를)'
  return c % 28 ? '을' : '를'
}

const MS_PER_DAY = 86_400_000
const midnight = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }

// 'YYYY-MM-DD' / 'YYYY.MM.DD' / 'YYYY-MM' / 'YYYY년 M월' — 일이 없으면 그 달 1일
export function parsePlanDate(s: string | undefined): Date | null {
  if (!s) return null
  const ymd = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/)
  if (ymd) return new Date(+ymd[1]!, +ymd[2]! - 1, +ymd[3]!)
  const ym = s.match(/^(\d{4})[-./](\d{1,2})/) ?? s.match(/(\d{4})\s*년\s*(\d{1,2})\s*월/)
  if (ym) return new Date(+ym[1]!, +ym[2]! - 1, 1)
  return null
}

// b - a (날짜 단위)
export const daysBetween = (a: Date, b: Date) => Math.round((midnight(b).getTime() - midnight(a).getTime()) / MS_PER_DAY)

export type PlanPhase = 'before' | 'running' | 'finished'
export function planPhase(startDate: string, endDate: string, today: Date): PlanPhase {
  const s = parsePlanDate(startDate)
  const e = parsePlanDate(endDate)
  if (s && daysBetween(s, today) < 0) return 'before'
  if (e && daysBetween(e, today) > 0) return 'finished'
  return 'running'
}

// 계획 N일차(시작일 = 1일차). 시작 전이면 null
export function planDayNumber(startDate: string, today: Date): number | null {
  const s = parsePlanDate(startDate)
  if (!s) return null
  const n = daysBetween(s, today) + 1
  return n < 1 ? null : n
}

// ① '완료까지' 칸 — 끝난 뒤는 '계획 완료'만(다음 계획 유도 없음, 사용자 결정 2026-10-28)
export function dDayLabel(endDate: string, today: Date): string {
  const e = parsePlanDate(endDate)
  if (!e) return '-'
  const left = daysBetween(today, e)
  if (left < 0) return '계획 완료'
  if (left === 0) return 'D-Day'
  return `D-${left}`
}

// ① 전체 진행 = 완료한 커리큘럼 항목 ÷ 전체 항목(사용자 결정 (a): 지난 기간이 아니라 해낸 양)
export function overallProgress(
  projects: Pick<Project, 'id' | 'curriculum'>[],
  isItemDone: (projectId: string, week: number, idx: number) => boolean,
): { done: number; total: number; percent: number } {
  let done = 0
  let total = 0
  for (const p of projects) {
    for (const cw of p.curriculum ?? []) {
      const n = weekEntriesOf(cw).length
      total += n
      for (let i = 0; i < n; i++) if (isItemDone(p.id, cw.week, i)) done++
    }
  }
  return { done, total, percent: total ? Math.floor((done / total) * 100) : 0 }
}

// 그 계획 주차까지의 전체 진행 — 결산을 건너뛴 주에 '전체 진행 a→b%'를 다시 그릴 때(2026-11-04).
// 완료 시각은 저장하지 않으므로 '그 주까지 배치된 항목 중 완료한 것'으로 센다. 분모는 전체 항목(overallProgress 와 같다)
export function progressUpToWeek(
  projects: Pick<Project, 'id' | 'curriculum'>[],
  timeline: TimelineSlot[],
  week: number,
  isItemDone: (projectId: string, week: number, idx: number) => boolean,
): number {
  let done = 0
  let total = 0
  for (const p of projects) {
    const sw = projectStartWeek(timeline, p.id)
    for (const cw of p.curriculum ?? []) {
      const n = weekEntriesOf(cw).length
      total += n
      if (sw === null || sw + cw.week - 1 > week) continue
      for (let i = 0; i < n; i++) if (isItemDone(p.id, cw.week, i)) done++
    }
  }
  return total ? Math.floor((done / total) * 100) : 0
}

// 연속 달성 — 오늘부터 거슬러 올라가며 '계획된 일을 다 한 날'을 센다.
// 할 일 없는 날은 건너뛴다(끊지도 늘리지도 않음). 오늘은 아직 안 끝났어도 끊지 않는다.
// 쉬어 가기로 옮겨 온 칸(지난 날)을 빼고 넘기는 것은 부르는 쪽이 한다(lib/restDay.ts streakItems — 2026-11-30 LHT-057 ⚑11).
// days = 센 날(최근 → 옛날, 'YYYY-MM-DD'), since = 센 날 가운데 가장 이른 날(0이면 null — 결산 '연속 달성은 이어졌어요' ◇H)
export interface StreakRun { count: number; since: string | null; days: string[] }
export function streakRun(
  today: Date, startDate: string,
  planned: (d: Date) => number, done: (d: Date) => number,
): StreakRun {
  const start = parsePlanDate(startDate)
  if (!start) return { count: 0, since: null, days: [] }
  const cursor = midnight(today)
  const days: string[] = []
  let isToday = true
  while (cursor.getTime() >= start.getTime()) {
    const p = planned(cursor)
    if (p > 0) {
      if (done(cursor) >= p) days.push(dayKey(cursor))
      else if (!isToday) break
    }
    isToday = false
    cursor.setDate(cursor.getDate() - 1)
  }
  return { count: days.length, since: days[days.length - 1] ?? null, days }
}
export function streakCount(
  today: Date, startDate: string,
  planned: (d: Date) => number, done: (d: Date) => number,
): number {
  return streakRun(today, startDate, planned, done).count
}

// ── 연속 달성 기념일(2026-11-30 LHT-057 ⚑9 · 진로상담 2) — 근거 없는 정책 판단(데이터 평가 9: 걸음 0 운영 12주 뒤 다시 본다) ──
export const STREAK_MILESTONES = [7, 14, 30, 50, 100] as const
/** 7·14·30·50·100, 그 뒤 100마다 */
export const isStreakMilestone = (n: number) => (STREAK_MILESTONES as readonly number[]).includes(n) || (n > 100 && n % 100 === 0)
/** n 이하에서 가장 큰 기념일(없으면 null) */
export function lastMilestone(n: number): number | null {
  if (n >= 200) return Math.floor(n / 100) * 100
  const m = [...STREAK_MILESTONES].reverse().find((x) => x <= n)
  return m ?? null
}
/**
 * 오늘 홈 인사에 기념 문장을 띄울까 — 띄우면 오늘 수(N), 아니면 null. 기기에 아무것도 적지 않고 계산만 한다.
 * - 오늘 칸을 모두 끝냈다(오늘이 센 날) · 오늘 쉬어 가기를 쓰지 않았다
 * - 가장 최근 기념일 M ≤ N 이고, M에 닿은 날부터 어제까지 센 날이 모두 쉬어 가기를 쓴 날이다
 *   (M = N 이면 바로 오늘. 쉬어 간 날에 닿아 못 띄웠으면 다음 '쉬지 않고 다 한 날'에 띄운다 — R2)
 * 기념일을 미리 알리는 글은 쓰지 않는다(진로상담 2)
 */
export function milestoneDue(run: StreakRun, todayKey: string, restUsed: (key: string) => boolean): number | null {
  if (!run.count || run.days[0] !== todayKey || restUsed(todayKey)) return null
  const m = lastMilestone(run.count)
  if (!m) return null
  for (let i = 1; i <= run.count - m; i += 1) if (!restUsed(run.days[i]!)) return null
  return run.count
}

// ⑤ 결산 배지 — 결산 요일까지 남은 날. 요일이 없거나 계획 중이 아니면 null
// 결산은 그 주 마지막 날(리뷰일 전날), 리뷰일 당일은 미룬 결산의 마지막 날(2026-10-30 사용자).
// 요일이 아니라 계획의 주로 센다(2026-11-04) — 1주차는 7~13일이라 첫 리뷰 요일이 와도 결산이 아닐 수 있다
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function reviewBadge(
  startDate: string, reviewDay: DayOfWeek | '', today: Date, phase: PlanPhase,
): { kind: 'today' } | { kind: 'last' } | { kind: 'left'; days: number } | null {
  if (!reviewDay || phase !== 'running') return null
  const w = weekOfDate(startDate, today, reviewDay)
  const r = w ? weekDateRange(startDate, w, reviewDay) : null
  if (!w || !r) return null
  const key = dayKey(today)
  if (w >= 2 && r.start === key) return { kind: 'last' }
  const left = daysBetween(today, parsePlanDate(r.end)!)
  return left === 0 ? { kind: 'today' } : { kind: 'left', days: left }
}

// ② 오늘 상태 문장 — 응원형, 놓친 일을 탓하지 않는다(사용자 결정)
// rest — 오늘을 쉬어 간 날로 했다(2026-11-30 #107 '오늘 하루는 쉴래요')
// restUsed — 오늘 쉬어 가기(하루·할 일 하나)를 썼다: 다 끝내도 '남은 할 일을 마쳤어요'(R1 — 쉬기가 축하로 가는 지름길로 읽히지 않게)
// milestone — 기념 문장을 띄울 날이면 그 수(milestoneDue)
export function todayMessage(o: { phase: PlanPhase; startDate: string; total: number; done: number; rest?: boolean; restUsed?: boolean; milestone?: number | null }): string {
  if (o.phase === 'finished') return '계획을 모두 마쳤어요!'
  if (o.phase === 'before') {
    const s = parsePlanDate(o.startDate)
    return s ? `${s.getMonth() + 1}월 ${s.getDate()}일에 출발해요` : '곧 출발해요'
  }
  if (o.rest) return '오늘은 쉬어 가기로 했어요'
  if (o.total === 0) return '오늘은 쉬어 가는 날이에요'
  if (o.done >= o.total) {
    if (o.restUsed) return REST_COPY.restDoneMessage
    if (o.milestone) return REST_COPY.milestone(o.milestone)
    return '오늘도 해냈어요!'
  }
  if (o.done === 0) return `오늘 할 일 ${o.total}개, 시작해 볼까요?`
  return `${o.total - o.done}개만 더 하면 돼요!`
}

// ② 큰 줄 — '간호사를 향해 23일차' / 시작 전·완료 후는 '간호사를 향해'까지만
export function journeyHeadline(targetJob: string, phase: PlanPhase, day: number | null): string {
  const job = targetJob.trim()
  const head = job ? `${job}${objectJosa(job)} 향해` : '목표를 향해'
  return phase === 'running' && day ? `${head} ${day}일차` : head
}

// ── 로드맵(2026-10-28) — 계획 전체를 프로젝트 정거장으로. 시작 주차 순 ──
export type StopStatus = 'done' | 'now' | 'past' | 'next'
export interface RoadmapStop {
  project: Project
  startWeek: number
  endWeek: number
  status: StopStatus      // done=항목 다 함 · now=지금 주차가 기간 안 · past=기간 지났는데 남은 항목 · next=아직 시작 전
  done: number
  total: number
  weeks: { week: number; entries: { text: string; done: boolean }[]; title?: string }[] // week = 그 프로젝트의 n주차. title = 그 주 이름(과정은 '오늘 할 일' 이름, 진도는 '단계 (k/n)')
}
export function roadmapStops(
  projects: Project[],
  timeline: { week: number; projects: Pick<Project, 'id'>[] }[],
  currentWeek: number | null,
  isItemDone: (projectId: string, week: number, idx: number) => boolean,
  todayKey = '',
): RoadmapStop[] {
  const startOf = new Map<string, number>()
  for (const slot of timeline) for (const p of slot.projects) {
    const prev = startOf.get(p.id)
    if (prev === undefined || slot.week < prev) startOf.set(p.id, slot.week)
  }
  const out: RoadmapStop[] = []
  for (const p of projects) {
    const start = startOf.get(p.id)
    if (start === undefined) continue // 배치 안 된 프로젝트는 로드맵에 없다
    const end = projectEndWeek(start, p) // 서버는 weeks 를 저장하지 않는다 — 정본 계산을 쓴다
    let done = 0
    let total = 0
    const weeks = (p.curriculum ?? []).map((cw) => {
      const entries = weekEntriesOf(cw).map((text, i) => ({ text, done: isItemDone(p.id, cw.week, i) }))
      total += entries.length
      done += entries.filter((e) => e.done).length
      return { week: cw.week, entries, title: cw.title }
    })
    const cur = currentWeek ?? 0
    // 날짜로 정한 걸음(2026-11-25)은 마감일 다음 날부터 지난 것 — 마지막 주 안이어도 마감이 지났으면 '마감 지남'(정할 것 5)
    const dates = projectDatesOf(p)
    const overdue = !!dates && !!todayKey && todayKey > dates.end
    // 과정(2026-11-16)은 할 일이 없다 — 기간이 지나면(그만둔 것 포함) 끝난 것
    const status: StopStatus =
      p.period ? (start > cur ? 'next' : end < cur || overdue ? 'done' : 'now')
      : total > 0 && done >= total ? 'done'
      : start > cur ? 'next'
      : end < cur || overdue ? 'past'
      : 'now'
    out.push({ project: p, startWeek: start, endWeek: end, status, done, total, weeks })
  }
  return out.sort((a, b) => a.startWeek - b.startWeek || a.endWeek - b.endWeek)
}

// ── 주간결산 시점(2026-10-30 사용자) ──
// 시작 요일 S 의 전날(S-1 = 그 주 마지막 날)에 결산한다.
//  · S-1 에 그날 할 일을 다 하면 그때 팝업(할 일이 없는 날이면 그날 첫 접속 때)
//  · S-1 에 다 못 했으면 S 에 처음 들어올 때 팝업
//  · 팝업은 한 주에 한 번. '나중에 하기'면 S 하루만 홈에 버튼
//  · S 가 지나면 건너뜀(아무 기록도 남지 않는다)
// 반환: 결산할 주의 시작일(weekStart, 키로 쓴다)과 오늘의 역할
export type ReviewMoment = { weekStart: string; day: 'eve' | 'start' } | null
export function reviewMoment(today: Date, startDate: string, reviewDay: DayOfWeek | '', phase: PlanPhase): ReviewMoment {
  if (!reviewDay || phase === 'before') return null
  // 오늘이 계획 주의 마지막 날이면 eve, 2주차 이상의 첫날(리뷰일)이면 start — 1주차 안의 리뷰 요일은 아무것도 아니다
  const w = weekOfDate(startDate, today, reviewDay)
  const r = w ? weekDateRange(startDate, w, reviewDay) : null
  if (!w || !r) return null
  const key = dayKey(today)
  if (r.end === key) return { weekStart: r.start, day: 'eve' }
  if (w >= 2 && r.start === key) return { weekStart: weekDateRange(startDate, w - 1, reviewDay)!.start, day: 'start' }
  return null
}
// 지금 팝업을 띄울까 — prompted(이번 주 이미 띄움)·done(결산 마침)이면 안 띄운다
// rest — 주의 마지막 날을 쉬어 간 날로 했으면 그날은 띄우지 않는다(2026-11-30 #107 — 할 일이 0이 돼 바로 뜨던 것). 다음 날('start')은 그대로
export function shouldPromptReview(m: ReviewMoment, o: { todayTotal: number; todayDone: number; prompted: boolean; done: boolean; rest?: boolean }): boolean {
  if (!m || o.prompted || o.done) return false
  if (m.day === 'start') return true
  if (o.rest) return false
  return o.todayTotal === 0 || o.todayDone >= o.todayTotal
}

// ── 단계 진도(2026-11-22 오너 '이대로 가자', 시안 reviews/2026-11-22-roadmap-phase-line) ──
// 로드맵 지금 주 이름표 아래 한 줄. 주차 이름 '단계 (k/n)'만 읽는다 — 서버가 주 이름을 저장하므로 이미 세운 계획에도 나온다.
// 달력 주 기준(k = 그 주의 이름 그대로). 뒤처져도 바꾸지 않고, 압박 문구·빨강은 없다.
export const PHASE_LINE_MIN_WEEKS = 5 // 한 달 넘는 단계만(2~4주 단계는 매주 같은 상자가 덜 쓸모 있다)
export const PHASE_LINE_LAST = '이 단계 마지막 주예요'
export const phaseLineTarget = (pct: number) => `이번 주까지 ${pct}%쯤 가면 돼요` // % 앞은 붙여 쓴다(머리 %·결과지 매칭도와 같게)
export interface PhaseProgress { name: string; k: number; n: number; pct: number; last: boolean }
/** 주차 이름에서 단계 진도를 읽는다. 과정·그 꼴이 아닌 이름·n < 기준이면 null */
export function phaseProgress(title: string | undefined, isPeriod = false, minWeeks = PHASE_LINE_MIN_WEEKS): PhaseProgress | null {
  if (isPeriod || !title) return null
  const m = title.match(PART)
  if (!m) return null
  const k = Number(m[2])
  const n = Number(m[3])
  if (!(n >= minWeeks) || !(k >= 1) || k > n) return null
  return { name: m[1]!.trim(), k, n, pct: Math.round((k / n) * 100), last: k === n }
}
/** 상자 아래 작은 글 — 마지막 주는 % 대신 */
export const phaseLineSub = (p: PhaseProgress) => (p.last ? PHASE_LINE_LAST : phaseLineTarget(p.pct))

// 로드맵 정거장을 펼친 주 줄(2026-11-21 A5) — 머리·홈과 같은 '계획 전체 주차'로 쓰고, 프로젝트 안 순서는 작게 'N주째'.
// 예전엔 프로젝트 안 순서('이번 주 · 2주차')라 머리의 '7~8주차'와 한 화면에 두 셈이 섞였다
export function roadmapWeekLabel(startWeek: number, projectWeek: number, currentWeek: number | null | undefined): { title: string; sub: string; now: boolean } {
  const planWeek = startWeek + projectWeek - 1
  const now = planWeek === currentWeek
  return { title: `${now ? '이번 주 · ' : ''}${planWeek}주차`, sub: `프로젝트 ${projectWeek}주째`, now }
}

/**
 * 진로달성 홈에 진행 중인 계획이 없을 때 어디로 가나(2026-11-25 핫픽스).
 * 계획 전에는 하단 메뉴(마이)가 없다 — 예전엔 '진로계획 만들러 가기' 버튼만 있어 로그아웃·탈퇴할 길이 없었다
 * (주소로 바로 들어오거나, 로그인 뒤 돌아갈 곳이 이 화면이었거나, 계획을 지운 뒤).
 *   home   = 계획이 있다 — 홈을 그린다
 *   before = 계획이 없다 — 계획 전 홈(/main/before, '내 계정' 이 있다)으로 보낸다
 *   retry  = 못 읽었다(연결 문제) — 계획이 있을 수도 있으니 보내지 않고 '다시 불러오기' + '내 계정'
 */
export type NoPlanView = 'home' | 'before' | 'retry'
export function noPlanView(hasPlan: boolean, loadFailed: boolean): NoPlanView {
  if (hasPlan) return 'home'
  return loadFailed ? 'retry' : 'before'
}
