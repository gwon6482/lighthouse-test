import type { DayOfWeek, Project, TimelineSlot } from '../types/career-design'
import { DEFAULT_WEEKS } from './useProjectCurriculum'
import { MONTH_WEEKS, MONTH_WEEKS_START_YEAR, MONTH_WEEKS_END_YEAR } from '../data/month-weeks'

// 진로계획 타임라인의 주차 계산 규칙.
//
// ⚠️ 2026-10-30 변경: 한 주는 **계획의 시작 요일(reviewDay)부터 7일**이다. 계획 세울 때 '주간 리뷰 요일'로 고르고,
//    화면은 '매주 X요일이 한 주의 끝이자 시작'이라고 안내한다. 그 전(2026-08-27~)에는 월~일로 고정하고 reviewDay 를
//    무시해서, 사용자에게 한 말과 실제 계산이 어긋났다. 아래 함수들은 마지막 인자 start(시작 요일)를 받고,
//    없으면(아직 안 고른 설계 중 등) 월요일이다. 아래 설명의 '월요일'은 '시작 요일'로 읽으면 된다.
//
// 주는 **월요일~일요일**이고, 그 주는 **월요일이 속한 달**에 귀속된다(2026-08-27 확정).
// → 한 달의 주차 수는 항상 4 또는 5(= 그 달의 월요일 개수). data/month-weeks.ts 테이블 참조.
// → 모든 주가 정확히 7일이라 "프로젝트 n주 = n×7일" 이 배치 위치와 무관하게 보장된다.
//
// 1일이 주 중간이면 그 며칠은 전달 마지막 주에 들어간다.
// 예) 2026-08-01(토)·02(일)은 7월 4주차(7.27~8.2)에 속하고, 8월 1주차는 8.3(월)부터.
//
// 계획의 주차 번호(week)는 **계획 시작일이 속한 주를 1주차로 하는 1-based 인덱스**다.
// 화면에 보이는 "8월 1주차" 라벨은 monthWeekLabel 로 이 인덱스에서 파생한다.
// reviewDay 는 주 경계가 아니라 "그 주의 리뷰를 하는 요일" annotation 이라 계산에 끼지 않는다.
//
// 타임라인은 프로젝트의 **시작 주차만** 저장하고, 점유 구간은 project.weeks 에서 파생한다.
// 점유를 따로 저장하면 프로젝트 기간을 고쳤을 때 둘이 어긋나기 때문.

const MS_PER_DAY = 86_400_000

export function parseDateKey(s: string): Date | null {
  if (!s) return null
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  return new Date(+m[1]!, +m[2]! - 1, +m[3]!)
}

export function toDateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// 주의 시작 요일 — 계획의 reviewDay. 비어 있으면 월요일
export type WeekStart = DayOfWeek | '' | null | undefined
const DOW_INDEX: Record<DayOfWeek, number> = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 }
export const weekStartIndex = (start?: WeekStart) => (start && start in DOW_INDEX ? DOW_INDEX[start as DayOfWeek] : 1)

// 그 날짜가 속한 주의 첫날(시작 요일).
export function weekStartOf(d: Date, start?: WeekStart): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const shift = (x.getDay() - weekStartIndex(start) + 7) % 7
  x.setDate(x.getDate() - shift)
  return x
}

// 그 날짜가 속한 주(월~일)의 월요일.
export function mondayOf(d: Date): Date {
  return weekStartOf(d, '월')
}

// 그 달의 주차 수(4 또는 5). 테이블 범위 밖이면 즉석 계산으로 떨어진다.
export function weeksInMonth(year: number, month: number, start?: WeekStart): number {
  const dow = weekStartIndex(start)
  const row = dow === 1 && year >= MONTH_WEEKS_START_YEAR && year <= MONTH_WEEKS_END_YEAR
    ? MONTH_WEEKS[year]
    : undefined
  const c = row?.[month - 1]
  if (c === '4' || c === '5') return Number(c)
  // 테이블 밖(2100년 이후 등)이거나 시작 요일이 월요일이 아니면 — 그 달의 시작 요일을 직접 센다.
  const lastDay = new Date(year, month, 0).getDate()
  let n = 0
  for (let d = 1; d <= lastDay; d++) if (new Date(year, month - 1, d).getDay() === dow) n++
  return n
}

// 어떤 주(그 주의 월요일)가 몇 월 몇 주차인지.
// 귀속 달 = 월요일이 속한 달. 그 달의 첫 월요일부터 몇 번째인지가 주차.
// (시작 요일이 월요일이 아니면 넘긴 날짜의 요일을 그 주의 첫 요일로 본다)
export function monthWeekOf(monday: Date): { year: number; month: number; week: number } {
  const year  = monday.getFullYear()
  const month = monday.getMonth() + 1
  const dow   = monday.getDay()
  let firstMonday = 1
  while (new Date(year, month - 1, firstMonday).getDay() !== dow) firstMonday++
  return { year, month, week: Math.floor((monday.getDate() - firstMonday) / 7) + 1 }
}

// ── 계획의 주(2026-11-04 사용자 규칙) ──
// 주의 경계 = 주간리뷰 요일(start = reviewDay). 시작일이 1일차이고 '시작 전' 칸은 없다.
// 1주차 = 시작일 ~ 첫 리뷰일 전날. 첫 리뷰일은 시작일로부터 7일 이상 지난 첫 리뷰 요일 → 1주차는 7~13일.
//   예) 금요일 리뷰, 11/4(수) 시작 → 11/6(금)은 2일뿐이라 건너뛰고 11/13(금)이 첫 리뷰 → 1주차 11/4~11/12
// 2주차부터는 리뷰일부터 7일씩.
// (2026-10-30~11-04 는 시작일이 든 달력 주 전체가 1주차라 1주차가 1~7일로 짧아질 수 있었다)
export function firstReviewDate(sd: Date, start?: WeekStart): Date {
  const x = new Date(sd.getFullYear(), sd.getMonth(), sd.getDate() + 7)
  x.setDate(x.getDate() + ((weekStartIndex(start) - x.getDay() + 7) % 7))
  return x
}

// 진로계획 전체 주차 수 = 종료일이 몇 주차인가. 기간 미설정이면 0 — 화면은 "기간을 먼저 설정하세요" 로 빠진다.
export function planWeekCount(startDate: string, endDate: string, start?: WeekStart): number {
  const ed = parseDateKey(endDate)
  return ed ? (weekOfDate(startDate, ed, start) ?? 0) : 0
}

// n주차(1-based)의 실제 날짜 범위. 1주차는 7~13일, 그 뒤는 7일.
export function weekDateRange(startDate: string, week: number, start?: WeekStart): { start: string; end: string } | null {
  const sd = parseDateKey(startDate)
  if (!sd || week < 1) return null
  const fr = firstReviewDate(sd, start)
  if (week === 1) {
    const e = new Date(fr); e.setDate(e.getDate() - 1)
    return { start: toDateKey(sd), end: toDateKey(e) }
  }
  const s = new Date(fr); s.setDate(s.getDate() + (week - 2) * 7)
  const e = new Date(s);  e.setDate(e.getDate() + 6)
  return { start: toDateKey(s), end: toDateKey(e) }
}

// 어떤 날짜가 계획의 몇 주차인지. 시작일 전이면 null.
export function weekOfDate(startDate: string, date: Date, start?: WeekStart): number | null {
  const sd = parseDateKey(startDate)
  if (!sd) return null
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  if (d.getTime() < sd.getTime()) return null
  const fr = firstReviewDate(sd, start)
  if (d.getTime() < fr.getTime()) return 1
  return 2 + Math.floor(Math.round((d.getTime() - fr.getTime()) / MS_PER_DAY) / 7)
}

// 화면에 보여줄 라벨 — "8월 1주차"
export function monthWeekLabel(startDate: string, week: number, start?: WeekStart): string {
  const r = weekDateRange(startDate, week, start)
  if (!r) return ''
  const mw = monthWeekOf(parseDateKey(r.start)!)
  return `${mw.month}월 ${mw.week}주차`
}

// "9.1 ~ 9.7" 같은 보조 라벨
export function weekRangeLabel(startDate: string, week: number, start?: WeekStart): string {
  const r = weekDateRange(startDate, week, start)
  if (!r) return ''
  const fmt = (k: string) => { const d = parseDateKey(k)!; return `${d.getMonth() + 1}.${d.getDate()}` }
  return `${fmt(r.start)} ~ ${fmt(r.end)}`
}

// 프로젝트가 몇 주를 점유하는지. 1단계 기간 스테퍼의 weeks 가 정본이고,
// 서버는 weeks 를 저장하지 않으므로 curriculum 길이로 되살린다.
export function projectWeeks(project: Pick<Project, 'weeks' | 'curriculum'>): number {
  return Math.max(1, project.weeks || project.curriculum?.length || DEFAULT_WEEKS)
}

// 시작주에 배치했을 때 마지막 점유 주차.
export function projectEndWeek(startWeek: number, project: Pick<Project, 'weeks' | 'curriculum'>): number {
  return startWeek + projectWeeks(project) - 1
}

// 그 주차를 시작주로 삼을 수 있는가 — 화면에 보이는 주(1 ~ visibleWeeks) 가운데 하나면 된다.
// ⚠️ 프로젝트의 **끝 주**는 보지 않는다. 종료일은 예상 완료일이라(2026-11-04~) 끝이 보이는 범위를 넘어가도 놓을 수 있고,
//    놓은 뒤에는 화면 범위가 그 끝 주에 맞춰 늘어난다(일정 조정 화면의 totalWeeks 가 배치에서 계산된다).
//    예전 fitsInPlan 은 '끝 주가 계획 기간 안'을 요구했다(종료일을 사용자가 정하던 때의 규칙 — 잘라내지 않고 막기).
//    종료일을 없앤 뒤에도 그 검사가 '보이는 범위 안'으로 남아, 지금 배치가 끝나는 달보다 긴 프로젝트는
//    어느 주에도 놓을 수 없었다(2026-11-24 오너 신고: 21주 뒤 끝나는 계획에 40주 프로젝트).
export function canStartAt(startWeek: number, visibleWeeks: number): boolean {
  return Number.isInteger(startWeek) && startWeek >= 1 && startWeek <= visibleWeeks
}

// ⚠️ 타임라인 슬롯은 배치 시점의 프로젝트 **복사본**을 들고 있다.
// localStorage 복원(lh_cd_draft)이나 API 로드를 거치면 계획의 projects 배열과 별개 객체가 되어,
// 배치 후에 기간(weeks)이나 커리큘럼을 고쳐도 슬롯 쪽은 옛 값에 머문다.
// 그래서 슬롯의 프로젝트를 읽을 때는 항상 id 로 원본을 다시 집어온다.
export function resolveProject(p: Project, projects?: Project[]): Project {
  return projects?.find(x => x.id === p.id) ?? p
}

// 특정 주차에 진행 중인 프로젝트들. 시작주 슬롯에서 파생해 구간을 펼친다.
// projects 를 넘기면 슬롯의 복사본 대신 원본을 기준으로 판단한다(권장).
export function projectsActiveInWeek(
  timeline: TimelineSlot[], week: number, projects?: Project[],
): Project[] {
  const out: Project[] = []
  for (const slot of timeline) {
    for (const raw of slot.projects) {
      const p = resolveProject(raw, projects)
      if (slot.week <= week && week <= projectEndWeek(slot.week, p)) out.push(p)
    }
  }
  return out
}

// 특정 날짜에 진행 중인 프로젝트 id 집합. 진로달성이 "오늘 뭐 하지" 를 판단할 때 쓴다.
export function projectIdsActiveOnDate(
  timeline: TimelineSlot[], startDate: string, date: Date, projects?: Project[], start?: WeekStart,
): Set<string> {
  const week = weekOfDate(startDate, date, start)
  if (week === null) return new Set()
  return new Set(projectsActiveInWeek(timeline, week, projects).map(p => p.id))
}

// 프로젝트가 배치된 시작 주차. 미배치면 null.
export function projectStartWeek(timeline: TimelineSlot[], projectId: string): number | null {
  let best: number | null = null
  for (const slot of timeline) {
    if (!slot.projects.some(p => p.id === projectId)) continue
    if (best === null || slot.week < best) best = slot.week
  }
  return best
}

// 그 날짜가 프로젝트의 커리큘럼 몇 주차인지 (1-based). 배치 전이거나 범위 밖이면 null.
// 주차 모델에서는 계획주차 - 시작주차 + 1 로 바로 떨어진다.
export function projectWeekIndexOn(
  timeline: TimelineSlot[], startDate: string, projectId: string, date: Date, start?: WeekStart,
): number | null {
  const startWeek = projectStartWeek(timeline, projectId)
  if (startWeek === null) return null
  const planWeek = weekOfDate(startDate, date, start)
  if (planWeek === null || planWeek < startWeek) return null
  return planWeek - startWeek + 1
}

// ── 목표 설정이 맨 끝으로 간 뒤(2026-10-20 사용자: "프로젝트를 배치하지도 않았는데 종료일을 설정하는 게 큰 의미가 없다") ──
// 타임라인 배치 때는 아직 종료일이 없다 → 임시 범위를 보여준다.
//   담은 프로젝트 기간을 모두 이어 붙여도 들어갈 만큼(최소 12주). 상한은 없다 — 예전의 104주(2년) 상한은
//   프로젝트 기간 상한을 없애면서 함께 뺐다(2026-11-15). 2년이 넘는 과정 하나만으로도 범위를 넘기 때문이다
export const PROVISIONAL_MIN_WEEKS = 12
export function provisionalWeekCount(projects: Pick<Project, 'weeks' | 'curriculum'>[]): number {
  const sum = projects.reduce((n, p) => n + projectWeeks(p), 0)
  return Math.max(PROVISIONAL_MIN_WEEKS, sum)
}

// 예상 완료일 = 배치한 프로젝트 중 가장 늦게 끝나는 주의 마지막 날. 배치가 없으면 ''.
// ⭐ 2026-11-04~ 종료일은 사용자가 정하지 않는다 — 지금 배치(속도)대로 가면 끝나는 날이 곧 종료일이다(사용자 결정).
//    계획 작성(useCareerDesign watch)·진로달성(achievement store)이 이 값을 endDate 로 쓴다
export function projectedEndDate(startDate: string, timeline: TimelineSlot[], projects?: Project[], start?: WeekStart): string {
  let last = 0
  for (const slot of timeline) {
    for (const p of slot.projects) last = Math.max(last, projectEndWeek(slot.week, resolveProject(p, projects)))
  }
  return last ? (weekDateRange(startDate, last, start)?.end ?? '') : ''
}

// ── 자동 배치(B안, 2026-10-22 사용자 선택): "한 주에 몇 시간 쓸 수 있어요?" ──
// 프로젝트의 주당 시간 = 실행 요일 수 × 1회 시간
// routineMin(2026-11-21 루틴 리뉴얼) — 붙은 루틴의 주당 분. 속도 계산 때만 붙인다(lib/routine.ts withRoutineLoad) — 루틴 시간도 그 프로젝트의 시간으로 센다
export function projectHoursPerWeek(p: Pick<Project, 'days' | 'duration'> & { routineMin?: number }): number {
  return ((p.days?.length ?? 0) * (p.duration ?? 0) + (p.routineMin ?? 0)) / 60
}

// 과정 중에 하는 프로젝트(during) → 그것이 딸린 과정 프로젝트(course). 순서에서 바로 앞에 있는 과정이 주인이다(2026-11-16)
//   예) 간호학과 4년(course) 뒤의 임상실습·국가시험 준비(during) — 학교를 다니면서 하는 일이라 과정 기간 안에 놓여야 한다.
//   과정을 지우거나 과정보다 앞으로 옮기면 주인이 없어져 보통 프로젝트처럼 놓인다
export function duringOwners(projects: Project[]): Map<string, Project> {
  const out = new Map<string, Project>()
  let course: Project | null = null
  for (const p of projects) {
    if (p.course) course = p
    else if (p.during && course) out.set(p.id, course)
  }
  return out
}

// 순서대로, 각 주의 시간 합이 예산을 넘지 않는 가장 이른 주에 놓는다. 앞 프로젝트보다 먼저 시작하지는 않는다(순서 유지).
// 한 프로젝트만으로 예산을 넘으면 그 프로젝트는 혼자 있는 주에 놓는다(안 그러면 영원히 못 놓는다).
// 과정 중에 하는 프로젝트는 이 규칙 밖이다 — 과정이 끝나는 주에 맞춰 차례로 겹쳐 놓는다(학교 다니는 마지막 구간에 실습·시험 준비를 하는 꼴).
// 프로젝트 종류 '과정'(period, 2026-11-16)은 속도와 상관없다 — 주당 시간을 예산에 세지 않는 대신 앞뒤의 문이 된다:
//   과정은 앞에 놓인 것이 다 끝난 뒤 시작하고, 뒤의 프로젝트는 과정이 끝난 뒤 시작한다(과정 중에 하는 것만 예외).
//   그전에는 과정의 큰 주당 시간이 예산을 넘겨 사실상 같은 꼴로 놓였다 — 과정이 없는 계획은 배치가 그대로다
// 2026-11-17(정할 것 2·3, 시안 3판)
//   · 주 15시간이 안 되는 가벼운 과정(봉사 주 3시간·2급 과목 이수 주 6시간 등)은 문이 아니다 — 다른 걸음과 나란히 놓는다.
//     시간은 예산에 세고(LIGHT_PERIOD_COUNTS_HOURS), 뒤의 무거운 과정은 가벼운 과정이 끝나기를 기다린다(lastEnd — 11-17 lead 재확인:
//     빼면 2급 과목 이수 중에 현장실습·1급·면접이 먼저 놓여 순서가 뒤집혔다)
//   · 나란히 짝(7·5급 PSAT ↔ 전문·2차, lib/examPace.ts)은 같은 주에 함께 시작한다 — 두 걸음의 주당 시간 합이 들어가는 첫 주
//   · opts.minStart(p) — 그 프로젝트가 이보다 먼저 시작하면 안 되는 자리(0부터). 고등학생 응시 나이(9급 18세)에 쓴다
// 2026-12-23(LHT-092) 기다림 과정(waitGate) — 응시 자격의 기다리는 기간(면허 딴 뒤 버스·택시 1년, 화물 2년). 주 2시간이라 가볍지만
//   그 뒤 걸음(자격시험)은 기다림이 끝나야 할 수 있다 — 주 시간과 상관없이 문으로 본다. 칸이 없으면(옛 계획·다른 가벼운 과정) 예전 규칙 그대로
export const LIGHT_PERIOD_HOURS = 15
type GateFields = Pick<Project, 'period' | 'waitGate' | 'days' | 'duration'>
export const isGatePeriod = (p: GateFields) => !!p.period && (!!p.waitGate || projectHoursPerWeek(p) >= LIGHT_PERIOD_HOURS)
// 가벼운 과정의 주당 시간을 속도 예산에 세는가(검토 11-17 권장 — 오너 결정 대기). false 로 바꾸면 예전처럼 세지 않는다
export const LIGHT_PERIOD_COUNTS_HOURS = true
/** 이 프로젝트의 주당 시간을 예산에 세는가 — 무거운 과정(문)은 세지 않는다 */
export const countsInBudget = (p: GateFields) => !p.period || (!isGatePeriod(p) && LIGHT_PERIOD_COUNTS_HOURS)
// 2026-11-22(시험일 역산 — lib/examDate.ts)
//   · opts.fixed — 그 자리에 고정할 걸음(id → 시작 주, 1부터). 시험일이 있는 걸음을 먼저 깔고 나머지를 그 둘레에 채운다.
//     순서에서 고정 걸음을 만나면 그 시작을 바닥(floor)으로 삼는다 — 뒤 걸음이 앞 걸음보다 먼저 시작하지 않는 규칙 그대로
//   · opts.after — 짝 뒤 걸음 id → 앞 걸음 id(필기 → 실기, 1차 → 2차). 뒤 걸음은 앞 걸음이 끝난 다음 주부터(예산이 넉넉해도 겹치지 않게)
//   두 칸이 없으면 배치는 예전과 똑같다
// 2026-11-25(날짜로 정한 프로젝트 — lib/projectDates.ts)
//   · 날짜 걸음도 opts.fixed 로 온다(시험일 고정과 같은 자리). 앞 순서 걸음이 그 전에 못 끝나면 둘레에 채워 뒤로 갈 수 있다
//   · 고정된 무거운 과정(문, 주 15시간 이상 — 인턴 날짜 등)의 기간은 다른 걸음이 건너뛴다(blocked) — 과정 규칙 '과정 동안 다른 걸음은 기다림'과 맞춘다.
//     예전엔 문을 순서에서 만날 때만 세워, 그보다 앞 순서 걸음이 고정 과정 기간에 겹쳐 놓였다. 과정에 딸린 걸음(during)은 예외(과정 끝에 맞춰 겹침)
export interface ScheduleOptions { minStart?: (p: Project) => number; fixed?: Map<string, number>; after?: Map<string, string> }

/** 나란히 짝(둘 다 계획에 있을 때만) — examPace.examMates 와 같은 규칙(순환 import 를 피하려고 여기 둔다) */
function alongsideMates(projects: Project[]): Map<string, Project> {
  const byId = new Map(projects.map((p) => [p.id, p]))
  const out = new Map<string, Project>()
  for (const p of projects) {
    const q = p.alongside ? byId.get(p.alongside) : undefined
    if ((p.studyHours ?? 0) > 0 && q && (q.studyHours ?? 0) > 0 && q.id !== p.id) { out.set(p.id, q); out.set(q.id, p) }
  }
  return out
}

/** [s, s+span) 가 고정된 무거운 과정 기간과 겹치는가(0부터 자리) */
export function hitsBlocked(blocked: [number, number][], s: number, span: number): boolean {
  return blocked.some(([a, b]) => s < b && a < s + Math.max(1, span))
}

// 반환: 시작 주차(1부터)
export function autoSchedule(projects: Project[], budgetHours: number, opts: ScheduleOptions = {}): { week: number; project: Project }[] {
  const load: number[] = []
  const out: { week: number; project: Project }[] = []
  const owners = duringOwners(projects)
  const mates = alongsideMates(projects)
  const placedIds = new Set<string>()
  const tail = new Map<string, number>()      // 과정 id → 딸린 프로젝트의 주 수 합
  for (const p of projects) {
    const o = owners.get(p.id)
    if (o && opts.fixed?.get(p.id) == null) tail.set(o.id, (tail.get(o.id) ?? 0) + projectWeeks(p))   // 고정된 딸린 걸음은 과정 끝에 줄 세우지 않는다
  }
  const cursor = new Map<string, number>()    // 과정 id → 다음 딸린 프로젝트가 시작할 자리(0부터)
  let floor = 0
  let gate = 0       // 마지막 '과정'이 끝나는 자리(0부터, 미포함) — 뒤의 프로젝트는 여기부터
  let lastEnd = 0    // 지금까지 놓은 프로젝트(딸린 것 빼고) 가운데 가장 늦게 끝나는 자리 — 과정은 여기부터
  const endAt = new Map<string, number>()       // 놓은 걸음 id → 끝 자리(0부터, 미포함) — 짝 뒤 걸음(after)이 쓴다
  const blocked: [number, number][] = []        // 고정된 무거운 과정의 기간 [시작, 끝) — 다른 걸음이 건너뛴다(2026-11-25)
  // 고정 걸음을 먼저 깐다(시험일 역산 · 날짜 걸음)
  for (const p of projects) {
    const f = opts.fixed?.get(p.id)
    if (f == null) continue
    const s = Math.max(0, f - 1)
    const w = projectWeeks(p)
    const h = countsInBudget(p) ? projectHoursPerWeek(p) : 0
    for (let k = 0; k < w; k++) load[s + k] = (load[s + k] ?? 0) + h
    out.push({ week: s + 1, project: p })
    placedIds.add(p.id)
    endAt.set(p.id, s + w)
    if (isGatePeriod(p)) blocked.push([s, s + w])
  }
  for (const p of projects) {
    const fixedAt = opts.fixed?.get(p.id)
    if (fixedAt != null) {                       // 고정 걸음 — 순서의 바닥만 맞춘다
      // 고정된 딸린 걸음(날짜) — 딸린 걸음은 원래 순서 바닥을 바꾸지 않는다(rescheduleCore 와 같게).
      // 다만 과정 뒤 걸음은 그 걸음이 끝난 뒤에(불변식 I1, 2026-12-09 정20-B) — 문(gate)만 올린다
      if (owners.has(p.id)) { gate = Math.max(gate, Math.max(0, fixedAt - 1) + projectWeeks(p)); continue }
      const s = Math.max(0, fixedAt - 1)
      floor = Math.max(floor, s)
      lastEnd = Math.max(lastEnd, s + projectWeeks(p))
      if (isGatePeriod(p)) gate = Math.max(gate, s + projectWeeks(p))
      if (p.course) cursor.set(p.id, Math.max(s, s + projectWeeks(p) - (tail.get(p.id) ?? 0)))
      continue
    }
    if (placedIds.has(p.id)) continue            // 짝과 함께 이미 놓았다
    const w = projectWeeks(p)
    const isGate = isGatePeriod(p)
    const counts = countsInBudget(p)
    const h = counts ? projectHoursPerWeek(p) : 0
    const owner = owners.get(p.id)
    if (owner && cursor.has(owner.id)) {
      const s = cursor.get(owner.id)!
      for (let k = 0; k < w; k++) load[s + k] = (load[s + k] ?? 0) + h
      out.push({ week: s + 1, project: p })
      placedIds.add(p.id)
      endAt.set(p.id, s + w)
      cursor.set(owner.id, s + w)
      // 과정 뒤 걸음은 딸린 걸음이 모두 끝난 뒤에(불변식 I1, 2026-12-09 정20-B). 딸린 걸음이 과정 안에 들어가면(보통) 과정 끝과 같아 바뀌는 것이 없다.
      // '아직 안 했어요'로 되돌려 과정보다 길어지면 딸린 걸음이 과정 뒤로 넘치는데, 예전엔 채용 준비·면접이 그보다 먼저 놓였다
      gate = Math.max(gate, s + w)
      continue
    }
    // 나란히 짝 — 아직 안 놓인 짝이 있으면 둘을 한 덩어리로 놓는다
    const mate = mates.get(p.id)
    const pair = mate && !placedIds.has(mate.id) ? mate : null
    const mw = pair ? projectWeeks(pair) : 0
    const mh = pair ? projectHoursPerWeek(pair) : 0
    const span = Math.max(w, mw)
    const pred = opts.after?.get(p.id)
    const minS = Math.max(opts.minStart?.(p) ?? 0, pair ? (opts.minStart?.(pair) ?? 0) : 0, pred ? (endAt.get(pred) ?? 0) : 0)
    let s = Math.max(floor, gate, isGate ? lastEnd : 0, minS)
    for (;; s++) {
      let ok = !hitsBlocked(blocked, s, span)
      for (let k = 0; k < span && counts && ok; k++) {
        const l = load[s + k] ?? 0
        const add = (k < w ? h : 0) + (k < mw ? mh : 0)
        if (l > 0 && l + add > budgetHours) { ok = false; break }
      }
      if (ok) break
    }
    for (let k = 0; k < w; k++) load[s + k] = (load[s + k] ?? 0) + h
    out.push({ week: s + 1, project: p })
    placedIds.add(p.id)
    endAt.set(p.id, s + w)
    if (pair) {
      for (let k = 0; k < mw; k++) load[s + k] = (load[s + k] ?? 0) + mh
      out.push({ week: s + 1, project: pair })
      placedIds.add(pair.id)
      endAt.set(pair.id, s + mw)
    }
    floor = s
    lastEnd = Math.max(lastEnd, s + span)          // 가벼운 과정도 — 뒤의 무거운 과정이 그 끝을 기다린다
    if (isGate) gate = Math.max(gate, s + w)
    // 딸린 프로젝트를 과정 끝에 맞춘다. 딸린 것이 과정보다 길면 과정 시작부터 놓는다(끝은 과정 뒤로 넘어간다)
    if (p.course) cursor.set(p.id, Math.max(s, s + w - (tail.get(p.id) ?? 0)))
  }
  return out
}

// 그 주차가 속한 달(월요일 기준)의 마지막 주차. 타임라인을 '마지막 배치 주가 속한 달 끝까지'만 보여 줄 때 쓴다
export function lastWeekOfMonth(startDate: string, week: number, start?: WeekStart): number {
  const r = weekDateRange(startDate, week, start)
  if (!r) return week
  const m = monthWeekOf(parseDateKey(r.start)!).month
  let w = week
  for (;;) {
    const next = weekDateRange(startDate, w + 1, start)
    if (!next || monthWeekOf(parseDateKey(next.start)!).month !== m) return w
    w++
  }
}
