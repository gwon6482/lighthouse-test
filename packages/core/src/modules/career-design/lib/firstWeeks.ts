// 시작 전에 보여 주는 것(2026-12-09 정20-E·F, LHT-082) — 화면과 무관한 계산만 여기(시험: __tests__/firstWeeks.spec.ts).
//
// E. 첫 4주 미리 보기 — 예시 계획 카드의 시작 버튼 바로 위. 손으로 만든 요약이 아니라 속도 화면과 같은 배치 함수(buildTimeline)를 돌려 얻는다.
//    가정: 오늘 시작 · 한 주는 시작한 요일부터(◇B) · 속도는 속도 화면이 미리 고를 속도. 같은 걸음·같은 단계는 '1~4주'처럼 묶는다.
//    그리고 한 줄 — 첫 4주 안에 시작하지 않는 다음 걸음이 언제 놓이는지("○○는 ○년 ○월부터 놓여요"). 과정 중 걸음이면 묶어서 적는다.
//    재학생은 학사 일정으로 고쳐도 첫 4주가 '대학 과정' 한 줄일 수 있다 — 미리 보기는 그 사실을 시작 전에 정직하게 보여 준다.
// F. 속도 밖 걸음 한 줄 — 걸음 하나의 주당 시간이 고른 속도보다 크면 속도 화면에 한 줄(혼자 있는 주에는 예산을 보지 않아 그대로 놓인다).
//    과정과 과정에 딸린 걸음(속도와 상관없음 — 이미 '과정 ○은 속도와 상관없이 그대로예요' 줄이 있다)과 큰 시험(고른 속도로 기간을 다시 잡는다)은 빼고 센다.
//    이 시간이 학교 수업을 포함한 뜻인지는 자료 의도를 확인하지 못해 '놓여요'까지만 쓴다.
import type { DayOfWeek, Project } from '../types/career-design'
import { buildTimeline, examAgeOptions, pacedProjects } from '../composables/usePlanPace'
import { duringOwners, parseDateKey, projectEndWeek, projectHoursPerWeek, projectsActiveInWeek, projectStartWeek, weekDateRange, type WeekStart } from '../composables/usePlanTimeline'
import { budgetHours, withRoutineLoad } from './routine'
import { syncApplyItem } from './examDate'
import { isExam } from './examPace'
import { josa } from './situation'
import { restLine } from './csat'

const DOW: DayOfWeek[] = ['일', '월', '화', '수', '목', '금', '토']
/** 그 날짜의 요일 — 빠른 길·미리 보기의 '한 주 시작 요일' 기본값(시작한 요일) */
export function weekdayOf(dateKey: string): DayOfWeek | '' {
  const d = parseDateKey(dateKey)
  return d ? DOW[d.getDay()]! : ''
}

export interface FirstWeeksRow {
  from: number           // 1부터
  to: number
  projectId: string
  name: string
  title: string          // 그 주의 단계 이름('(k/n)'은 뗀다). 과정은 그날 오늘 할 일 이름
  daysPerWeek: number
  period: boolean
}
export interface FirstWeeksPreview { rows: FirstWeeksRow[]; next: string | null }

const stripStep = (t: string) => t.replace(/\s*\(\d+\/\d+\)$/, '').trim()

/**
 * 첫 N주(기본 4주) 오늘 할 일. projects 는 예시 계획 카드의 프로젝트(해 나갈 순서). age 는 응시 나이 규칙(속도 화면과 같게)
 * csatRest — 수능을 본 고3·졸업생의 계획(대학 과정이 3월 1일 날짜 걸음) — 다음 걸음 줄을 '대학 과정은 ○년 3월부터…'로
 */
export function firstWeeksPreview(
  projects: Project[],
  o: { startDate: string; hours: number; reviewDay?: WeekStart; age?: number | null; weeks?: number; csatRest?: boolean },
): FirstWeeksPreview {
  const N = o.weeks ?? 4
  const reviewDay = o.reviewDay ?? weekdayOf(o.startDate)
  const paced = pacedProjects(projects, o.hours).map(syncApplyItem)
  const L = withRoutineLoad(paced, [])
  const timeline = buildTimeline(L.projects, budgetHours(o.hours, L.freeMin), examAgeOptions(o.startDate, o.age, reviewDay), { startDate: o.startDate, reviewDay, newPlan: true })
  const order = new Map(paced.map((p, i) => [p.id, i]))
  const rows: FirstWeeksRow[] = []
  for (let w = 1; w <= N; w++) {
    const active = projectsActiveInWeek(timeline, w, paced).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    for (const p of active) {
      const sw = projectStartWeek(timeline, p.id) ?? w
      const title = stripStep(p.curriculum?.[w - sw]?.title ?? '')
      const last = rows.find((r) => r.projectId === p.id && r.to === w - 1 && r.title === title)
      if (last) { last.to = w; continue }
      rows.push({ from: w, to: w, projectId: p.id, name: p.name, title, daysPerWeek: p.days?.length ?? 0, period: !!p.period })
    }
  }
  rows.sort((a, b) => a.from - b.from || (order.get(a.projectId) ?? 0) - (order.get(b.projectId) ?? 0))

  // 다음 걸음 — 첫 N주 안에 시작하지 않는 걸음 가운데 가장 먼저 놓이는 것
  const later = paced
    .map((p) => ({ p, s: projectStartWeek(timeline, p.id) }))
    .filter((x): x is { p: Project; s: number } => x.s != null && x.s > N)
    .sort((a, b) => a.s - b.s || (order.get(a.p.id) ?? 0) - (order.get(b.p.id) ?? 0))
  let next: string | null = null
  const first = later[0]
  if (first) {
    const owners = duringOwners(paced)
    // 과정 밖으로 나간 딸린 걸음(1주씩도 다 들어가지 않은 국가시험 등)에는 '과정 중에 하는'을 붙이지 않는다(평가 2-3)
    const ownerOf = (p: Project) => {
      const o = owners.get(p.id)
      const os = o ? projectStartWeek(timeline, o.id) : undefined
      return o && os != null && (projectStartWeek(timeline, p.id) ?? Infinity) <= projectEndWeek(os, o) ? o : undefined
    }
    const owner = ownerOf(first.p)
    const group = owner ? later.filter((x) => ownerOf(x.p)?.id === owner.id) : [first]
    const label = group.length > 1 ? `${first.p.name} 외 ${group.length - 1}개` : first.p.name
    const start = weekDateRange(o.startDate, first.s, reviewDay)?.start
    const d = start ? parseDateKey(start) : null
    if (d) next = `${owner ? '과정 중에 하는 ' : ''}${josa(label, '은', '는')} ${d.getFullYear()}년 ${d.getMonth() + 1}월부터 놓여요.`
  }
  // 수능을 본 고3·졸업생(2026-12-10) — 원서 걸음 뒤 3월까지는 비워 둔다. 날짜로 고정한 대학 과정이 뒤에 오면 그 한 줄로 바꾼다
  if (o.csatRest) {
    const course = paced.find((p) => p.course && p.dateStart && p.dateStart > o.startDate)
    if (course?.dateStart) next = restLine(course.dateStart)
  }
  return { rows, next }
}

/** 미리 보기 한 줄의 앞머리 — '1~4주' · '3주' */
export const weeksLabel = (r: Pick<FirstWeeksRow, 'from' | 'to'>) => (r.from === r.to ? `${r.from}주` : `${r.from}~${r.to}주`)

/**
 * F. 속도 밖 걸음 한 줄 — 없으면 ''. 여럿이면 첫 걸음 이름 + '외 N개', 시간이 다르면 가장 작은 시간 '이상'.
 * "'수능 개념 다지기(국어·수학·영어·탐구)' 외 2개는 고른 속도와 상관없이 주 36시간으로 놓여요."
 */
export function overPaceLine(projects: Project[], hours: number): string {
  // 과정에 딸린 걸음은 과정과 함께 속도와 상관없이 놓인다(위 '과정 ○은 속도와 상관없이' 줄에 든다) — 여기서는 뺀다
  const owners = duringOwners(projects)
  const over = projects.filter((p) => !p.period && !p.course && !owners.has(p.id) && !isExam(p) && projectHoursPerWeek(p) > hours)
  if (!over.length) return ''
  const hs = over.map((p) => Math.round(projectHoursPerWeek(p) * 10) / 10)
  const min = Math.min(...hs)
  const same = hs.every((h) => h === min)
  const first = over[0]!.name
  const who = over.length > 1 ? `‘${first}’ 외 ${over.length - 1}개` : `‘${first}’`
  const word = over.length > 1 ? josa(`${over.length - 1}개`, '은', '는').slice(-1) : josa(first, '은', '는').slice(-1)
  return `${who}${word} 고른 속도와 상관없이 주 ${min}시간${same ? '으로' : ' 이상으로'} 놓여요.`
}
