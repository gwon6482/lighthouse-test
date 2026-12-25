// '오늘 하루는 쉴래요'(2026-11-30 LHT-006 #107) — 인계서 5-5 앱 시험 1~16
import { describe, it, expect } from 'vitest'
import {
  restPlan, withRestDay, undoRest, restRowLabel, restDayCountLabel, restDoneLabel, restLine, nearExam, restStats, lateCandidates,
  restPassedLabel, restNotes, restLimitLabel, restDayCountsLabel, restNthLabel, REST_NOTE_EXAM, REST_NOTE_PERIOD,
  restLeft, isRestDay, restNote, restFromNote, REST_PER_WEEK, type RestItem, type RestDay, type RestProject,
} from '../lib/restDay'
import { rebuildWeekItems } from '../lib/scheduleRebuild'
import { streakCount, shouldPromptReview, todayMessage } from '../lib/planBoard'
import { aheadFromForSave, moveAheadItem } from '../lib/pullAhead'

// 시안 예시 — UX·UI 디자이너 5주차, 월요일 시작 주 11/30(월) ~ 12/6(일)
// 피그마 익히기 주 4회(월·화·목·금) · UI 디자인 원칙 주 3회(월·수·금) · 루틴 15분(월~금)
const WEEK = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']
const [MON, TUE, WED, THU, FRI, SAT, SUN] = WEEK as [string, string, string, string, string, string, string]
let n = 0
const P = (itemId: string, date: string, note = ''): RestItem => ({ id: `i${n++}`, itemType: 'project', itemId, date, note, curriculumWeek: 3 })
const R = (itemId: string, date: string): RestItem => ({ id: `i${n++}`, itemType: 'routine', itemId, date })
function uxWeek(): RestItem[] {
  const out: RestItem[] = []
  for (const d of WEEK) {
    if ([MON, TUE, THU, FRI].includes(d)) out.push(P('figma', d))
    if ([MON, WED, FRI].includes(d)) out.push(P('ui', d))
    if ([MON, TUE, WED, THU, FRI].includes(d)) out.push(R('ref', d))
  }
  return out
}
const projects: Record<string, RestProject> = { figma: {}, ui: {}, course: { period: true } }
const base = (items: RestItem[], today: string, extra: Partial<Parameters<typeof restPlan>[0]> = {}) => restPlan({
  items, today, weekEnd: SUN, planEnd: '2027-08-01',
  exists: (it) => (it.itemType === 'project' ? it.itemId in projects : it.itemId === 'ref'),
  isDone: () => false, projectOf: (id) => projects[id], ...extra,
})
const on = (items: RestItem[], d: string) => items.filter((x) => x.date === d).map((x) => x.itemId)

describe('오늘 쉬기 — 옮기기(⚑3·⚑4)', () => {
  it('1. 주 3회(월·수·금) 수요일에 쉬면 목요일로', () => {
    const items = [MON, WED, FRI].map((d) => P('a', d))
    const r = restPlan({ items, today: WED, weekEnd: SUN, exists: () => true, isDone: () => false, projectOf: () => ({}) })
    expect(r.day.moved).toEqual([{ itemId: 'a', to: THU }])
    expect(on(r.items, THU)).toEqual(['a'])
    expect(on(r.items, WED)).toEqual([])
  })

  it('2. 시안 예시 — 월요일에 쉬면 피그마는 수요일, UI 는 내일(화), 루틴은 건너뜀 · 그날 할 일 수 3', () => {
    const r = base(uxWeek(), MON)
    expect(r.rows.map((x) => [x.item.itemId, x.kind, x.to ?? x.why, x.dayCount ?? null])).toEqual([
      ['figma', 'move', WED, 3], ['ui', 'move', TUE, 3], ['ref', 'skip', 'routine', null],
    ])
    expect(restRowLabel(r.rows[0]!, MON)).toBe('수요일에 해요')
    expect(restDayCountLabel(r.rows[0]!, MON)).toBe('옮기면 수요일 할 일 3개')
    expect(restRowLabel(r.rows[1]!, MON)).toBe('내일 해요')
    expect(restDayCountLabel(r.rows[1]!, MON)).toBe('옮기면 내일 할 일 3개')
    expect(restRowLabel(r.rows[2]!, MON)).toBe('오늘은 건너뛰어요')
    // 옮긴 칸은 목록 맨 뒤(그날 원래 할 일 다음) + rest:<쉬어 간 날>
    expect(on(r.items, TUE)).toEqual(['figma', 'ref', 'ui'])
    expect(r.items.filter((x) => x.date === WED).map((x) => restFromNote(x.note))).toEqual([null, null, MON])
    expect(on(r.items, MON)).toEqual([])
    expect(r.day).toEqual({ date: MON, moved: [{ itemId: 'figma', to: WED }, { itemId: 'ui', to: TUE }], skipped: [{ itemType: 'routine', itemId: 'ref', why: 'routine' }], kept: 0 })
    expect(restDoneLabel('move', WED, MON)).toBe('수요일로 옮겼어요')
    expect(restDoneLabel('move', TUE, MON)).toBe('내일로 옮겼어요')
    expect(restDoneLabel('skip', undefined, MON)).toBe('오늘은 건너뛰어요')
  })

  it('3. 주 5회(월~금), 수요일에 쉬면 토요일로', () => {
    const items = [MON, TUE, WED, THU, FRI].map((d) => P('a', d))
    const r = restPlan({ items, today: WED, weekEnd: SUN, exists: () => true, isDone: () => false, projectOf: () => ({}) })
    expect(r.day.moved).toEqual([{ itemId: 'a', to: SAT }])
  })

  it('4. 주의 마지막 날에 쉬면 옮길 날이 없어 건너뜀(full)', () => {
    const r = restPlan({ items: [P('a', SUN)], today: SUN, weekEnd: SUN, exists: () => true, isDone: () => false, projectOf: () => ({}) })
    expect(r.day.skipped).toEqual([{ itemType: 'project', itemId: 'a', curriculumWeek: 3, why: 'full' }])
    expect(restRowLabel(r.rows[0]!, SUN)).toBe('이번 주에는 옮길 날이 없어 건너뛰어요')
    // 남은 날이 모두 그 프로젝트로 차 있어도 full
    const full = restPlan({ items: WEEK.map((d) => P('a', d)), today: MON, weekEnd: SUN, exists: () => true, isDone: () => false, projectOf: () => ({}) })
    expect(full.day.skipped[0]!.why).toBe('full')
  })

  it('5. 루틴·과정 칸은 옮기지 않고 건너뜀', () => {
    const r = base([R('ref', MON), P('course', MON)], MON)
    expect(r.day.moved).toEqual([])
    expect(r.day.skipped.map((s) => s.why)).toEqual(['routine', 'period'])
  })

  it('6. 끝낸 칸은 그대로 두고 남은 칸만 — kept', () => {
    const r = base(uxWeek(), MON, { isDone: (it) => it.itemId === 'ui' && it.date === MON })
    expect(r.kept).toBe(1)
    expect(on(r.items, MON)).toEqual(['ui'])
    expect(r.rows.map((x) => x.item.itemId)).toEqual(['figma', 'ref'])
    expect(r.day.kept).toBe(1)
  })

  it('계획에서 빠진 일의 칸은 줄로 내지 않고 그날 칸에서 뺀다', () => {
    const r = base([...uxWeek(), P('gone', MON)], MON)
    expect(r.rows.some((x) => x.item.itemId === 'gone')).toBe(false)
    expect(on(r.items, MON)).toEqual([])
  })

  it('7. 예상 완료일·마감일·시험일 뒤로는 옮기지 않음(deadline)', () => {
    const items = [P('a', MON), P('a', TUE)]
    const one = (extra: Partial<Parameters<typeof restPlan>[0]>) => restPlan({ items, today: MON, weekEnd: SUN, exists: () => true, isDone: () => false, projectOf: () => ({}), ...extra })
    expect(one({ planEnd: MON }).day.skipped[0]!.why).toBe('deadline')
    expect(one({ projectOf: () => ({ dateEnd: MON }) }).day.skipped[0]!.why).toBe('deadline')
    expect(one({ projectOf: () => ({ examDate: MON }) }).day.skipped[0]!.why).toBe('deadline')
    // 시험일 당일까지는 옮길 수 있다(시험일 '뒤'만 막는다) — 화요일은 차 있고 수요일이 시험일
    expect(one({ projectOf: () => ({ examDate: WED }) }).day.moved).toEqual([{ itemId: 'a', to: WED }])
    // 시험 당일에 쉬면 그 뒤로는 못 옮긴다(◇B)
    expect(restPlan({ items: [P('a', WED)], today: WED, weekEnd: SUN, exists: () => true, isDone: () => false, projectOf: () => ({ examDate: WED }) }).day.skipped[0]!.why).toBe('deadline')
  })
})

describe('같은 주 두 번째 쉬기 · 취소', () => {
  it('8. 화요일에도 쉬면 피그마 → 토요일, UI → 목요일(옮겨 온 칸을 다시 옮김), 세 번째는 막힘', () => {
    const mon = base(uxWeek(), MON)
    let days = withRestDay([], mon.day)
    const tue = base(mon.items, TUE)
    expect(tue.day.moved).toEqual([{ itemId: 'figma', to: SAT }, { itemId: 'ui', to: THU }])
    days = withRestDay(days, tue.day)
    // 월요일 항목의 UI(화요일로 갔던 것)는 새 자리(목요일)를 따라간다
    expect(days[0]!.moved).toEqual([{ itemId: 'figma', to: WED }, { itemId: 'ui', to: THU }])
    expect(restLeft(days)).toBe(0)
    expect(REST_PER_WEEK).toBe(2)
    // 수요일 할 일 3개(시안 C)
    expect(on(tue.items, WED).length).toBe(3)
  })

  it('9. 쉬기 취소 — 제자리로, 횟수 복구', () => {
    const mon = base(uxWeek(), MON)
    const days = withRestDay([], mon.day)
    const u = undoRest({ items: mon.items, restDays: days, today: MON, exists: () => true, isDoneOn: () => false, newId: () => 'new' })!
    expect(u.restDays).toEqual([])
    expect(on(u.items, MON).sort()).toEqual(['figma', 'ref', 'ui'])
    expect(on(u.items, WED)).toEqual(['ui', 'ref'])
    expect(on(u.items, TUE)).toEqual(['figma', 'ref'])
    expect(u.items.filter((x) => x.date === MON).every((x) => !x.note)).toBe(true)
    // 화요일 쉬기를 취소하면 — 월요일에서 온 UI 는 화요일로 돌아오고 표시도 rest:월, 월요일 항목도 화요일로 되돌아간다
    const tue = base(mon.items, TUE)
    const both = withRestDay(days, tue.day)
    const u2 = undoRest({ items: tue.items, restDays: both, today: TUE, exists: () => true, isDoneOn: () => false, newId: () => 'new' })!
    expect(u2.restDays.map((r) => r.date)).toEqual([MON])
    expect(u2.restDays[0]!.moved).toEqual([{ itemId: 'figma', to: WED }, { itemId: 'ui', to: TUE }])
    expect(u2.items.find((x) => x.itemId === 'ui' && x.date === TUE)!.note).toBe(restNote(MON))
    // 이미 끝낸 옮긴 칸은 되돌리지 않는다 · 취소할 날이 없으면 null
    const u3 = undoRest({ items: mon.items, restDays: days, today: MON, exists: () => true, isDoneOn: (it) => it.itemId === 'ui', newId: () => 'new' })!
    expect(on(u3.items, TUE)).toContain('ui')
    expect(undoRest({ items: mon.items, restDays: [], today: MON, exists: () => true, isDoneOn: () => false, newId: () => 'x' })).toBeNull()
  })
})

describe('다시 만들기 · 연속 달성 · 결산 팝업 · 멈춘 집중', () => {
  it('10. 쉬어 간 뒤 계획을 고침 — 옮겨 온 칸이 남고, 쉬는 날에 칸이 다시 생기지 않음', () => {
    const mon = base(uxWeek(), MON)
    // 계획이 안 바뀐 일 — 서버가 화요일부터 다시 만들기로 표시
    const regen = uxWeek()
    const out = rebuildWeekItems(mon.items, regen, TUE, () => true, [MON])
    expect(on(out, TUE).sort()).toEqual(['figma', 'ref', 'ui'])
    expect(on(out, WED).sort()).toEqual(['figma', 'ref', 'ui'])
    expect(on(out, MON)).toEqual([])
    // 오늘(월) 쉬고 같은 날 계획을 고침(from = 월) — 쉬는 날 칸은 다시 생기지 않는다
    const same = rebuildWeekItems(mon.items, uxWeek(), MON, () => true, [MON])
    expect(on(same, MON)).toEqual([])
    expect(on(same, WED).sort()).toEqual(['figma', 'ref', 'ui'])
    // 그 일의 요일이 바뀌었어도 옮겨 온 칸은 그 날에 같은 일이 없으면 남는다
    const changed = uxWeek().filter((x) => !(x.itemId === 'ui' && x.date === FRI))
    const out2 = rebuildWeekItems(mon.items, changed, TUE, () => true, [MON])
    expect(on(out2, TUE)).toContain('ui')
    // 쉬어 간 날 정보가 없으면(옛 서버·보정 전) 쉬는 날에 루틴 칸이 되살아난다 — 이 보정이 막는 것
    expect(on(rebuildWeekItems(mon.items, uxWeek(), MON), MON)).toEqual(['ref'])
  })

  it('11. 일부 하고 쉰 날은 연속 달성 +1, 통째로 쉰 날은 그대로', () => {
    const today = new Date(2026, 10, 30)
    const streakOf = (items: RestItem[], done: (it: RestItem) => boolean) => streakCount(today, '2026-11-01',
      (d) => items.filter((x) => x.date === key(d)).length + (key(d) < MON ? 1 : 0),
      (d) => items.filter((x) => x.date === key(d) && done(x)).length + (key(d) < MON ? 1 : 0))
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const before = streakOf(uxWeek(), () => false)
    const whole = base(uxWeek(), MON)
    expect(streakOf(whole.items, () => false)).toBe(before)
    const doneUi = (it: RestItem) => it.itemId === 'ui' && it.date === MON
    const part = base(uxWeek(), MON, { isDone: doneUi })
    expect(streakOf(uxWeek(), doneUi)).toBe(before)        // 누르기 전: 오늘은 아직 안 끝남(끊지도 늘리지도 않음)
    expect(streakOf(part.items, doneUi)).toBe(before + 1)   // 누른 뒤: 남은 칸이 모두 끝난 날
  })

  it('12. 주의 마지막 날 + 쉬어 간 날 → 결산 팝업 안 뜸, 다음 날은 그대로', () => {
    const eve = { weekStart: MON, day: 'eve' as const }
    expect(shouldPromptReview(eve, { todayTotal: 0, todayDone: 0, prompted: false, done: false })).toBe(true)
    expect(shouldPromptReview(eve, { todayTotal: 0, todayDone: 0, prompted: false, done: false, rest: true })).toBe(false)
    expect(shouldPromptReview({ weekStart: MON, day: 'start' }, { todayTotal: 0, todayDone: 0, prompted: false, done: false, rest: true })).toBe(true)
    expect(todayMessage({ phase: 'running', startDate: '2026-11-01', total: 0, done: 0, rest: true })).toBe('오늘은 쉬어 가기로 했어요')
  })

  it('13. 멈춘 집중 — 다음 날 이어서 저장하면 칸이 쉬어 간 날로 돌아와 끝낸 칸이 됨', () => {
    const mon = base(uxWeek(), MON)
    // 쉬어 가기가 멈춘 집중에 from = 수요일을 적었다 → 화요일에 이어 하고 저장(기록 날짜는 집중의 날 = 월요일)
    const from = aheadFromForSave({ queryFrom: undefined, sessionFrom: WED, to: MON, weekStart: MON, weekEnd: SUN, doneOnFrom: () => false })
    expect(from).toBe(WED)
    const r = moveAheadItem(mon.items as (RestItem & { date: string })[], { itemId: 'figma', from: WED, to: MON, newId: 'x' })
    expect(r.found).toBe(true)
    expect(on(r.items, MON)).toEqual(['figma'])
    expect(on(r.items, WED)).toEqual(['ui', 'ref'])
  })
})

describe('시트 · 결산', () => {
  it('14. 시험 줄 — 7일 안이면 보이고 8일이면 안 보임, 둘이면 가까운 것 하나', () => {
    expect(nearExam([{ name: 'GTQ', date: '2026-12-07' }], MON)).toEqual({ name: 'GTQ', date: '2026-12-07', days: 7 })
    expect(nearExam([{ name: 'GTQ', date: '2026-12-08' }], MON)).toBeNull()
    expect(nearExam([{ name: 'A', date: '2026-12-05' }, { name: 'B', date: '2026-12-02' }, { name: 'C', date: '' }], MON)!.name).toBe('B')
    expect(nearExam([{ name: '오늘', date: MON }], MON)!.days).toBe(0)
    expect(nearExam([{ name: '지남', date: '2026-11-29' }], MON)).toBeNull()
  })

  it('15. 지나간 날 바꾸기 — 옮기지 않고 모두 건너뜀, late: true', () => {
    const r = base(uxWeek(), MON, { late: true, isDone: (it) => it.itemId === 'ref' })
    expect(r.day.moved).toEqual([])
    expect(r.day.skipped.map((s) => [s.itemId, s.why])).toEqual([['figma', 'late'], ['ui', 'late']])
    expect(r.day.late).toBe(true)
    expect(r.kept).toBe(1)
    expect(on(r.items, WED)).toEqual(['ui', 'ref'])
    // 후보 — 오늘 전, 못 한 칸이 남은 날, 이미 쉬어 간 날·시작 전은 빼고
    const days = [
      { key: MON, planned: 3, done: 0, state: 'none' }, { key: TUE, planned: 2, done: 2, state: 'all' },
      { key: WED, planned: 3, done: 1, state: 'part' }, { key: THU, planned: 3, done: 0, state: 'none' },
    ]
    expect(lateCandidates(days, [{ date: WED, moved: [], skipped: [], kept: 1 }], THU)).toEqual([MON])
    expect(restLine([THU, MON])).toBe('월요일·목요일은 쉬어 갔어요')   // 진로상담 9(2026-11-30 LHT-057)
    expect(restLine([MON])).toBe('월요일은 쉬어 갔어요')
    expect(isRestDay([{ date: MON, moved: [], skipped: [], kept: 0 }], MON)).toBe(true)
  })

  it('16. 결산 통계 — 시안 예시', () => {
    const today: RestDay = base(uxWeek(), MON).day
    const done = new Set([`figma|${WED}`, `ui|${TUE}`])
    const movedDone = (id: string, to: string) => done.has(`${id}|${to}`)   // D1 — 최종 to 날에 끝냄
    expect(restStats([today], movedDone)).toEqual({ restDays: 1, restSkipped: 1, restMoved: 2, restMovedDone: 2, restLate: 0 })
    const late = base(uxWeek(), MON, { late: true }).day
    expect(restStats([late], movedDone)).toEqual({ restDays: 1, restSkipped: 3, restMoved: 0, restMovedDone: 0, restLate: 1 })
  })
})

describe('사용성 QA · 진로상담 2차(11-30)', () => {
  it('QA 4. 가까운 날에 그 프로젝트가 이미 있어 지나친 까닭', () => {
    const mon = base(uxWeek(), MON)
    expect(restPassedLabel(mon.rows[0]!, MON)).toBe('내일은 이미 있어요')   // 피그마 → 수요일(화요일에 이미 있음)
    expect(restPassedLabel(mon.rows[1]!, MON)).toBe('')                   // UI → 내일
    const tue = base(mon.items, TUE)
    expect(restRowLabel(tue.rows.find((r) => r.item.itemId === 'figma')!, TUE)).toBe('토요일에 해요')
    expect(restPassedLabel(tue.rows.find((r) => r.item.itemId === 'figma')!, TUE)).toBe('내일~금요일은 이미 있어요')
  })

  it('QA 5. 그날 할 일 수는 홈 오늘 할 일과 같은 셈 — 프로젝트 + 루틴 + 과정, 계획에서 빠진 일은 빼고', () => {
    const items = [...uxWeek(), P('gone', TUE), P('course', TUE)]
    const r = base(items, MON)
    // 화요일: 피그마 + 루틴 + 과정 + 옮겨 온 UI = 4(지운 프로젝트 'gone' 은 세지 않는다)
    expect(r.rows.find((x) => x.item.itemId === 'ui')!.dayCount).toBe(4)
    expect(restDayCountLabel(r.rows.find((x) => x.item.itemId === 'ui')!, MON)).toBe('옮기면 내일 할 일 4개')
  })

  it('◇B 시험 걸음·과정 — 오른쪽 글과 목록 아래 한 줄', () => {
    projects.exam = { examDate: MON }
    try {
      const r = base([P('exam', MON), P('exam', TUE), P('course', MON), R('ref', MON)], MON)
      const by = (id: string) => r.rows.find((x) => x.item.itemId === id)!
      expect(restRowLabel(by('exam'), MON)).toBe('시험일은 그대로예요')
      expect(restRowLabel(by('course'), MON)).toBe('오늘 기록만 비워요')
      expect(restRowLabel(by('ref'), MON)).toBe('오늘은 건너뛰어요')
      expect(restNotes(r.rows)).toEqual([REST_NOTE_EXAM, REST_NOTE_PERIOD])
      expect(restNotes([{ why: 'routine' }])).toEqual([])
      // 마감일(시험 아님)로 못 옮기면 예전 글
      expect(restRowLabel({ ...by('exam'), exam: false }, MON)).toBe('이번 주에는 옮길 날이 없어 건너뛰어요')
      expect(restDoneLabel('skip', undefined, MON, 'period')).toBe('오늘 기록만 비워요')
      expect(restDoneLabel('skip', undefined, MON, 'deadline', true)).toBe('시험일은 그대로예요')
    } finally { delete projects.exam }
  })

  it('QA 6. 한 주 횟수 글', () => {
    // 첫 주도 '한 주에'(LHT-057 QA — '첫 주에 2번까지'가 둘째 주부터는 어떻게 되는지 모르게 읽혔다). 주에 따라 글이 바뀌지 않는다
    expect(restLimitLabel()).toBe('한 주에 2번까지')
    expect(restLimitLabel()).not.toContain('첫 주')
    expect(restNthLabel(1)).toBe('이번이 1번째')
    expect(restNthLabel(1, 2)).toBe('이번이 1·2번째')
    expect(restNthLabel(2, 0)).toBe('이번이 2번째')
  })

  it('QA 3. 옮긴 날의 할 일 수는 날짜마다 한 번 — 같은 날로 가는 줄이 여럿이어도 한 번만', () => {
    // 시안 예시 — 피그마는 수요일, UI 는 내일(화). 날짜 순으로
    expect(restDayCountsLabel(base(uxWeek(), MON).rows, MON)).toBe('옮기면 내일 할 일 3개 · 수요일 3개')
    // 두 프로젝트가 모두 내일로 — 줄마다 같은 수가 되풀이되지 않는다
    const both = base([P('figma', MON), P('ui', MON), R('ref', MON), R('ref', TUE)], MON)
    expect(both.rows.filter((x) => x.kind === 'move').map((x) => x.to)).toEqual([TUE, TUE])
    expect(restDayCountsLabel(both.rows, MON)).toBe('옮기면 내일 할 일 3개')
    // 옮기는 줄이 없으면 빈 글
    expect(restDayCountsLabel(base([R('ref', MON)], MON).rows, MON)).toBe('')
  })

  // ◇C 결산 큰 글의 사실 문장(restHeadline)은 2026-11-30 LHT-057 ⚑10-가로 지웠다 — restPrinciples.spec.ts
})
