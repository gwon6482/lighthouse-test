import { describe, expect, it } from 'vitest'
import { buildTimeline, rescheduleFrom } from '../composables/usePlanPace'
import { projectEndWeek, projectWeeks } from '../composables/usePlanTimeline'
import { examDateHidden, withoutRiderExamDates } from '../lib/examDate'
import type { Project, TimelineSlot } from '../types/career-design'

// 순서 불변식(2026-12-09 정20-B, LHT-082 — 인계서 4-7) — 합성 자료로 새 계획 배치(buildTimeline)와 주간결산 다시 배치(rescheduleFrom) 둘 다.
//   I1 과정 뒤 걸음은 그 과정에 딸린 마지막 걸음이 끝난 뒤에 시작한다
//   I2 걸음의 시작 순서는 자료에 적힌 순서와 같다(같은 주는 허용)
//   I3 되돌린 걸음이 없으면(딸린 걸음 합 ≤ 과정) 과정 중 걸음은 과정 기간 안에 끝난다
//   I5 '아직 안 했어요'로 되돌려 넘쳐도(딸린 걸음 합 > 과정) I1·I2
//   I6 과정에 딸린 걸음에 시험 날짜가 있어도 I1·I2(새 계획은 그 날짜를 쓰지 않는다 — ◇M)
// 실제 자료 전수(30개 계획 × 갈래 × 학년 × 시작일 × 속도)는 situationRealData.spec.ts(레포 밖 자료, 환경 값이 있을 때만)
const START = '2026-12-09'
const mk = (id: string, weeks: number, over: Partial<Project> = {}): Project => ({
  id, category: 'knowledge', name: id, goal: '', days: ['월'], duration: 60,
  priority: 'normal', notification: false, missedNotification: false, notificationTime: '', memo: '',
  curriculum: Array.from({ length: weeks }, (_, i) => ({ week: i + 1, title: `${id} ${i + 1}`, items: [] })), ...over,
})
const course = (weeks: number) => mk('과정', weeks, { course: true, period: true, days: ['월', '화', '수', '목', '금'], duration: 360 })
const rider = (id: string, weeks: number, over: Partial<Project> = {}) => mk(id, weeks, { during: true, ...over })
const startsOf = (tl: TimelineSlot[]) => { const m = new Map<string, number>(); for (const s of tl) for (const p of s.projects) if (!m.has(p.id) || s.week < m.get(p.id)!) m.set(p.id, s.week); return m }

function check(projects: Project[], tl: TimelineSlot[], o: { order?: boolean; skipStartedBefore?: number } = {}) {
  const st = startsOf(tl)
  const ci = projects.findIndex((p) => p.course)
  const c = projects[ci]!
  const riders = projects.filter((p) => p.during)
  const cEnd = projectEndWeek(st.get(c.id)!, c)
  const rEnd = Math.max(cEnd, ...riders.map((p) => projectEndWeek(st.get(p.id)!, p)))
  const after = projects.slice(ci + 1).filter((p) => !p.during)
  for (const a of after) {
    const s = st.get(a.id)!
    if (o.skipStartedBefore != null && s < o.skipStartedBefore) continue
    expect(s, `I1 ${a.id}`).toBeGreaterThan(rEnd)
  }
  if (o.order) {
    let prev = 0
    for (const p of projects) { const s = st.get(p.id)!; expect(s, `I2 ${p.id}`).toBeGreaterThanOrEqual(prev); prev = s }
  }
  const total = riders.reduce((n, p) => n + projectWeeks(p), 0)
  if (total <= projectWeeks(c)) for (const r of riders) expect(projectEndWeek(st.get(r.id)!, r), `I3 ${r.id}`).toBeLessThanOrEqual(cEnd)
}

const COURSES = [12, 30, 64, 104, 116, 156, 208, 260, 312]
const RIDER_SETS: [string, number][][] = [
  [['실습', 5], ['시험', 3]],                                   // 짧음
  [['BLS', 1], ['임상실습', 25], ['기본간호술', 3], ['국시', 16]], // 간호사 모양(45주)
  [['긴 실습', 80], ['연구', 30]],                              // 대부분 과정보다 김(되돌린 모양)
]
const PACES = [5, 8, 12, 16, 24]

describe('순서 불변식 — 새 계획 배치(I1·I2·I3·I5)', () => {
  it('과정 길이 × 딸린 걸음 × 과정 뒤 걸음 있음·없음 × 앞 걸음 있음·없음 × 속도', () => {
    let n = 0
    for (const cw of COURSES) for (const set of RIDER_SETS) for (const tail of [true, false]) for (const head of [true, false]) for (const h of PACES) {
      const ps = [
        ...(head ? [mk('수능', 20, { days: ['월', '화', '수', '목', '금', '토'], duration: 360 })] : []),
        course(cw), ...set.map(([id, w]) => rider(id, w)),
        ...(tail ? [mk('채용', 4, { days: ['월', '수', '금'], duration: 90 }), mk('면접', 3, { days: ['월', '수', '금'], duration: 90 })] : []),
      ]
      const tl = buildTimeline(ps, h, {}, { startDate: START, reviewDay: '수', newPlan: true })
      check(ps, tl, { order: true })
      n++
    }
    expect(n).toBe(COURSES.length * RIDER_SETS.length * 2 * 2 * PACES.length)
  })
})

describe('순서 불변식 — 딸린 걸음에 시험 날짜(I6, ◇M)', () => {
  const dated = (id: string, w: number, date: string) => rider(id, w, { category: 'qualification', method: 'book', methodDetail: { deadline: date } })
  it('새 계획은 딸린 걸음의 시험 날짜를 쓰지 않아 순서가 그대로다', () => {
    for (const date of ['2027-01-21', '2027-10-01', '2028-01-21', '2029-06-01']) for (const cw of [12, 64, 116]) {
      const ps = [course(cw), rider('BLS', 1), rider('임상실습', 25), rider('기본간호술', 3), dated('국시', 16, date), mk('채용', 4, { days: ['월', '수', '금'], duration: 90 })]
      const tl = buildTimeline(ps, 8, {}, { startDate: START, reviewDay: '수', newPlan: true })
      check(ps, tl, { order: true })
      // 날짜를 지운 계획과 똑같이 놓인다
      expect(startsOf(tl)).toEqual(startsOf(buildTimeline(withoutRiderExamDates(ps), 8, {}, { startDate: START, reviewDay: '수' })))
    }
  })
  it('고치는 계획(날짜를 쓴다)도 과정 뒤 걸음은 딸린 걸음이 끝난 뒤(I1)', () => {
    for (const date of ['2027-01-21', '2028-01-21', '2029-06-01']) {
      const ps = [course(64), rider('BLS', 1), rider('임상실습', 25), dated('국시', 16, date), mk('채용', 4)]
      check(ps, buildTimeline(ps, 8, {}, { startDate: START, reviewDay: '수' }))
    }
  })
  it('시험 날짜 칸 — 과정에 딸리면 숨고, 과정이 빠진 계획(졸업자)에서는 보인다', () => {
    const r = rider('국시', 16, { category: 'qualification', method: 'book' })
    expect(examDateHidden(r, [course(64), r])).toBe(true)
    expect(examDateHidden(r, [r, mk('채용', 4)])).toBe(false)   // 과정이 없다 — 보통 걸음으로 놓인다
    expect(examDateHidden(r, [r, course(64)])).toBe(false)      // 과정보다 앞 — 주인이 없다
  })
})

describe('순서 불변식 — 주간결산 다시 배치(rescheduleFrom)', () => {
  it('속도를 바꿔 다시 놓아도 과정 뒤 걸음은 딸린 걸음이 끝난 뒤(I1)', () => {
    let n = 0
    for (const cw of [12, 64, 116]) for (const set of RIDER_SETS) for (const h of PACES) {
      const ps = [course(cw), ...set.map(([id, w]) => rider(id, w)), mk('채용', 4, { days: ['월', '수', '금'], duration: 90 }), mk('면접', 3)]
      const tl = buildTimeline(ps, 8, {}, { startDate: START, reviewDay: '수', newPlan: true })
      for (const from of [1, 2, Math.max(2, Math.floor(cw / 2))]) {
        const r = rescheduleFrom(ps, tl, from, h)
        check(r.projects, r.timeline, { skipStartedBefore: from })
        n++
      }
    }
    expect(n).toBe(3 * RIDER_SETS.length * PACES.length * 3)
  })
})
