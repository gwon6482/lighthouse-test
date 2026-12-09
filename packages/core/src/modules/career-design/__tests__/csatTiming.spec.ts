import { describe, expect, it } from 'vitest'
import { applySituation } from '../lib/situation'
import { APPLY_DONE_REASON, APPLY_MEMO, APPLY_SHORT_REASON, applyWeeksLeft, csatAskOpen, hasCsatSteps, nextMarchFirst, restLine } from '../lib/csat'
import { buildSituationTemplate } from '../composables/usePlanTemplates'
import { buildTimeline, rescheduleFrom } from '../composables/usePlanPace'
import { projectsActiveInWeek, weekOfDate, parseDateKey, toDateKey } from '../composables/usePlanTimeline'
import { firstWeeksPreview, weekdayOf } from '../lib/firstWeeks'
import type { JobPreparation } from '@/modules/encyclopedia/types/encyclopedia'
import type { TimelineSlot } from '../types/career-design'
import { nurse, profile } from './nurseFixture'

// 수능을 본 고3·졸업생의 계획 시기(2026-12-10 진로상담 수능 평가 '권장', 오너 '권장대로' — LHT-082)
//   대학 과정은 오늘 다음 3월 1일부터(날짜 걸음) · 원서 걸음은 오늘부터 그해 2월 말까지(1주도 안 남으면 뺌) · 그 사이는 비움 · 졸업생에게도 물음
const csatPrep = (): JobPreparation => {
  const prep = nurse()
  const rename: Record<string, string> = { 'cp.csat-a': 'cp.csat-concept', 'cp.csat-b': 'cp.csat-past', 'cp.csat-c': 'cp.csat-final', 'cp.apply': 'cp.college-apply' }
  for (const [from, to] of Object.entries(rename)) prep.projects[to] = { ...prep.projects[from]!, id: to, name: to }
  prep.paths[0]!.items = prep.paths[0]!.items.map((i) => ({ ...i, ref: rename[i.ref] ?? i.ref }))
  return prep
}
const D = (y: number, m: number, d: number) => new Date(y, m - 1, d)
const WHO = [['고3', { school: 'high' as const, year: 3 }], ['졸업생', { school: 'hs_grad' as const }]] as const
const startsOf = (tl: TimelineSlot[]) => { const m = new Map<string, number>(); for (const s of tl) for (const p of s.projects) if (!m.has(p.id) || s.week < m.get(p.id)!) m.set(p.id, s.week); return m }

describe('수능 물음 — 졸업생에게도(수능 걸음이 든 계획일 때)', () => {
  it('창 안 + 수능 걸음이 있으면 졸업생에게 묻는다', () => {
    expect(csatAskOpen(D(2026, 12, 10), 'hs_grad', undefined, true)).toBe(true)
    expect(csatAskOpen(D(2026, 12, 10), 'hs_grad', undefined, false)).toBe(false)
    expect(csatAskOpen(D(2027, 3, 2), 'hs_grad', undefined, true)).toBe(false)
    expect(csatAskOpen(D(2026, 12, 10), 'college', 1, true)).toBe(false)
    expect(hasCsatSteps(csatPrep())).toBe(true)
    expect(hasCsatSteps(nurse())).toBe(false)
  })
  it('오늘 다음 3월 1일 · 원서 걸음에 남은 주', () => {
    expect(nextMarchFirst(D(2026, 12, 10))).toEqual(D(2027, 3, 1))
    expect(nextMarchFirst(D(2027, 1, 15))).toEqual(D(2027, 3, 1))
    expect([D(2026, 12, 10), D(2027, 1, 15), D(2027, 2, 10), D(2027, 2, 22), D(2027, 2, 23), D(2027, 2, 27)].map(applyWeeksLeft)).toEqual([11, 6, 2, 1, 0, 0])
  })
})

describe('수능을 봤어요 — 12-10 · 1-15 · 2-27에 들어온 고3·졸업생', () => {
  for (const [who, prof] of WHO) {
    it(`${who} — 대학 과정은 2027-03-01 ~ 2031-02-28 날짜 걸음, 원서 걸음은 2월 말까지`, () => {
      for (const [today, apply] of [[D(2026, 12, 10), 4], [D(2027, 1, 15), 4], [D(2027, 2, 10), 2], [D(2027, 2, 27), 0]] as const) {
        const prep = csatPrep()
        const r = applySituation(prep, prep.paths[0]!, profile(prof), { today, csatTaken: true })
        expect(r.csat?.course).toEqual({ ref: 'cp.degree-4y', start: '2027-03-01', end: '2031-02-28' })
        const a = r.rows.find((x) => x.item.ref === 'cp.college-apply')
        if (apply === 0) {
          expect(a).toBeUndefined()
          expect(r.changes.find((c) => c.ref === 'cp.college-apply')).toMatchObject({ kind: 'cut', reason: APPLY_DONE_REASON })
        } else {
          expect(a!.project.weeks).toBe(apply)
          if (apply < 4) expect(r.changes.find((c) => c.ref === 'cp.college-apply')).toMatchObject({ kind: 'shorten', reason: APPLY_SHORT_REASON, toLabel: `남은 ${apply}주` })
        }
      }
    })
  }

  it('예시 계획 — 대학 과정에 날짜, 원서 걸음에 메모 한 줄, 그 사이는 빈 주, 주간결산에서 다시 놓아도 3월 1일', () => {
    for (const [who, prof] of WHO) for (const today of [D(2026, 12, 10), D(2027, 1, 15), D(2027, 2, 27)]) {
      const t = buildSituationTemplate(csatPrep(), null, profile(prof), { today, csatTaken: true })!
      const course = t.projects.find((p) => p.course)!
      expect([who, course.dateStart, course.dateEnd]).toEqual([who, '2027-03-01', '2031-02-28'])
      const apply = t.projects.find((p) => p.name.startsWith('cp.college-apply'))
      if (apply) expect(apply.memo).toContain(APPLY_MEMO)
      const startDate = toDateKey(today)
      const reviewDay = weekdayOf(startDate)
      const tl = buildTimeline(t.projects, 8, {}, { startDate, reviewDay, newPlan: true })
      const st = startsOf(tl)
      const cw = weekOfDate(startDate, parseDateKey('2027-03-01')!, reviewDay)!
      expect(st.get(course.id)).toBe(cw)
      // 원서 걸음이 끝난 뒤 대학 과정 전까지는 할 일이 없다
      const applyEnd = apply ? st.get(apply.id)! + apply.curriculum!.length - 1 : 0
      for (let w = applyEnd + 1; w < cw; w++) expect(projectsActiveInWeek(tl, w, t.projects).map((p) => p.name)).toEqual([])
      // 주간결산 — 다음 주부터 속도를 바꿔 다시 놓아도 대학 과정은 3월 1일 주
      const re = rescheduleFrom(t.projects, tl, 2, 16, 60, { startDate, reviewDay })
      expect(startsOf(re.timeline).get(course.id)).toBe(cw)
    }
  })

  it('미리 보기 — 다음 걸음 줄을 \'대학 과정은 2027년 3월부터…\'로', () => {
    const t = buildSituationTemplate(csatPrep(), null, profile({ school: 'high', year: 3 }), { today: D(2026, 12, 10), csatTaken: true })!
    const pv = firstWeeksPreview(t.projects, { startDate: '2026-12-10', hours: 8, csatRest: true })
    expect(pv.next).toBe('대학 과정은 2027년 3월부터 놓여요. 그 전까지는 발표·등록 일정을 확인하며 쉬어 가도 괜찮아요.')
    expect(restLine('2028-03-01')).toContain('2028년 3월부터')
  })

  it('답하지 않았거나 대학생이면 그대로(날짜 없음)', () => {
    const prep = csatPrep()
    expect(applySituation(prep, prep.paths[0]!, profile({ school: 'high', year: 3 }), { today: D(2026, 12, 10) }).csat).toBeUndefined()
    expect(applySituation(prep, prep.paths[0]!, profile({ school: 'college', year: 1 }), { today: D(2026, 12, 10), csatTaken: true }).csat).toBeUndefined()
    const t = buildSituationTemplate(prep, null, profile({ school: 'hs_grad' }), { today: D(2026, 12, 10) })!
    expect(t.projects.some((p) => p.dateStart)).toBe(false)
  })
})
