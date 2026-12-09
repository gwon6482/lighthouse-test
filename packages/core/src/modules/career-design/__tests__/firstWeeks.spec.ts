import { describe, expect, it } from 'vitest'
import { firstWeeksPreview, overPaceLine, weekdayOf, weeksLabel } from '../lib/firstWeeks'
import { buildPlanTemplates, buildSituationTemplate } from '../composables/usePlanTemplates'
import { buildTimeline, pacedProjects } from '../composables/usePlanPace'
import { projectsActiveInWeek } from '../composables/usePlanTimeline'
import { budgetHours, withRoutineLoad } from '../lib/routine'
import { syncApplyItem } from '../lib/examDate'
import type { Project } from '../types/career-design'
import { nurse, profile } from './nurseFixture'

// 2026-12-09 정20-E·F(LHT-082) — 첫 4주 미리 보기 · 속도 밖 걸음 한 줄
const DEC9 = new Date(2026, 11, 9)
const START = '2026-12-09'
const related = { relatedJobs: [{ jobCode: '304004', name: '간호사' }] }
const tpl = (over: Parameters<typeof profile>[0]) => buildSituationTemplate(nurse(), null, profile(over), { today: DEC9 })!

describe('첫 4주 미리 보기(정20-E)', () => {
  it('시작한 요일 — 2026-12-09는 수요일', () => {
    expect(weekdayOf(START)).toBe('수')
    expect(weeksLabel({ from: 1, to: 4 })).toBe('1~4주')
    expect(weeksLabel({ from: 3, to: 3 })).toBe('3주')
  })

  it('3학년 — 첫 4주는 대학 과정 한 줄, 과정 중 걸음은 2027년 4월부터(묶어서)', () => {
    const t = tpl({ school: 'college', year: 3, ...related })
    const pv = firstWeeksPreview(t.projects, { startDate: START, hours: 8 })
    expect(pv.rows.map((r) => [r.from, r.to, r.name, r.title, r.period])).toEqual([[1, 4, 'cp.degree-4y(2028년 2월까지)', '2~3학년', false]])
    // 남은 64주 · 딸린 걸음 45주 → 20주차(2027-04-21) 시작
    expect(pv.next).toBe('과정 중에 하는 cp.bls 외 3개는 2027년 4월부터 놓여요.')
  })

  it('4학년 — 과정과 남은 12주로 줄인 국가시험 준비, 다음 걸음은 졸업 뒤로 옮긴 BLS(2027년 3월)', () => {
    const t = tpl({ school: 'college', year: 4, ...related })
    const pv = firstWeeksPreview(t.projects, { startDate: START, hours: 8 })
    expect(pv.rows.map((r) => [r.from, r.to, r.projectId.includes('license')])).toEqual([[1, 4, false], [1, 4, true]])
    // 졸업 뒤로 옮긴 걸음은 과정 밖이라 '과정 중에 하는'을 붙이지 않는다(평가 2-3)
    expect(pv.next).toBe('cp.bls는 2027년 3월부터 놓여요.')
  })

  it('내 진로상황을 건너뛴 사람(비전공 플랜) — 수능부터', () => {
    const t = buildPlanTemplates(nurse(), null, [])[0]!
    const pv = firstWeeksPreview(t.projects, { startDate: START, hours: 8 })
    // 시험 자료의 걸음은 주 3시간이라 둘이 나란히 놓인다(주 8시간 속도)
    expect(pv.rows.map((r) => [r.from, r.to, r.name])).toEqual([[1, 4, 'cp.csat-a'], [1, 4, 'cp.csat-b']])
    expect(pv.next).toBe('cp.csat-c는 2027년 3월부터 놓여요.')   // csat-b(16주)가 끝난 17주차(2027-03-31)
  })

  it('실제 배치 함수와 같은 값이다 — 같은 가정으로 buildTimeline 을 돌린 것과 주마다 같다', () => {
    for (const t of [tpl({ school: 'college', year: 3, ...related }), tpl({ school: 'college', year: 4, ...related }), buildPlanTemplates(nurse(), null, [])[0]!]) {
      const pv = firstWeeksPreview(t.projects, { startDate: START, hours: 8 })
      const paced = pacedProjects(t.projects, 8).map(syncApplyItem)
      const L = withRoutineLoad(paced, [])
      const tl = buildTimeline(L.projects, budgetHours(8, L.freeMin), {}, { startDate: START, reviewDay: '수', newPlan: true })
      for (let w = 1; w <= 4; w++) {
        const ids = projectsActiveInWeek(tl, w, paced).map((p) => p.id).sort()
        const fromPv = pv.rows.filter((r) => r.from <= w && w <= r.to).map((r) => r.projectId).sort()
        expect(fromPv).toEqual(ids)
      }
    }
  })
})

const mk = (id: string, days: number, minutes: number, over: Partial<Project> = {}): Project => ({
  id, category: 'knowledge', name: id, goal: '', days: Array(days).fill('월'), duration: minutes,
  priority: 'normal', notification: false, missedNotification: false, notificationTime: '', memo: '',
  curriculum: [{ week: 1, title: '', items: [] }], ...over,
})

describe('속도 밖 걸음 한 줄(정20-F)', () => {
  it('주 36시간 걸음과 주 8시간 속도', () => {
    expect(overPaceLine([mk('수능 개념 다지기(국어·수학·영어·탐구)', 6, 360)], 8))
      .toBe('‘수능 개념 다지기(국어·수학·영어·탐구)’는 고른 속도와 상관없이 주 36시간으로 놓여요.')
  })
  it('여럿이면 첫 이름 + 외 N개, 시간이 다르면 가장 작은 시간 이상', () => {
    expect(overPaceLine([mk('가', 6, 360), mk('나', 6, 360), mk('다', 6, 360)], 8)).toBe('‘가’ 외 2개는 고른 속도와 상관없이 주 36시간으로 놓여요.')
    expect(overPaceLine([mk('가', 6, 360), mk('나', 5, 120)], 8)).toBe('‘가’ 외 1개는 고른 속도와 상관없이 주 10시간 이상으로 놓여요.')
  })
  it('속도 안이거나 과정·큰 시험이면 없다', () => {
    expect(overPaceLine([mk('가', 3, 90)], 8)).toBe('')
    expect(overPaceLine([mk('학교', 5, 360, { period: true, course: true })], 8)).toBe('')
    expect(overPaceLine([mk('9급', 6, 480, { studyHours: 1000 })], 8)).toBe('')
    expect(overPaceLine([mk('학교', 5, 360, { period: true, course: true }), mk('국시', 6, 180, { during: true })], 8)).toBe('')   // 과정에 딸린 걸음
    expect(overPaceLine([mk('가', 6, 360)], 36)).toBe('')
  })
})
