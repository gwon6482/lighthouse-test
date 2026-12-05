// '오늘 할 일 하나만 쉬기'(2026-11-30 LHT-057) — 인계서 workspace reviews/2026-11-30-skip-one-task-handoff.md 5-5 앱 시험 1~15
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { computed, ref } from 'vue'
import {
  restOnePlan, withRestOne, undoRestOne, restPlan, withRestDay, undoRest, chainOnes, restOneStats, restOneResult, restRowLabel, restDayCountLabel,
  restPassedLabel, restDoneLabel, finalTo, restRecs, streakItems, restItemsOf, restOneLeft,
  type RestItem, type RestOne, type RestProject, type RestDay,
} from '../lib/restDay'
import { rebuildWeekItems } from '../lib/scheduleRebuild'
import { homePullAhead } from '../lib/pullAhead'
import { streakRun } from '../lib/planBoard'
import { REST_COPY } from '../lib/restCopy'
import type { WeeklySchedule } from '../composables/useWeeklySchedule'

const WEEK = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']
const [MON, TUE, WED, THU, FRI, SAT, SUN] = WEEK as [string, string, string, string, string, string, string]
let n = 0
const P = (itemId: string, date: string, note = ''): RestItem => ({ id: `i${n++}`, itemType: 'project', itemId, date, note, curriculumWeek: 3 })
const R = (itemId: string, date: string): RestItem => ({ id: `i${n++}`, itemType: 'routine', itemId, date })
// 시안 예시 — 피그마 월·화·목·금 / UI 원칙 월·수·금 / 루틴 월~금
function uxWeek(): RestItem[] {
  const out: RestItem[] = []
  for (const d of WEEK) {
    if ([MON, TUE, THU, FRI].includes(d)) out.push(P('figma', d))
    if ([MON, WED, FRI].includes(d)) out.push(P('ui', d))
    if ([MON, TUE, WED, THU, FRI].includes(d)) out.push(R('ref', d))
  }
  return out
}
const projects: Record<string, RestProject> = { figma: {}, ui: {}, course: { period: true }, exam: { examDate: MON } }
const one = (items: RestItem[], itemId: string, today = MON, itemType: 'project' | 'routine' = 'project', extra: Partial<Parameters<typeof restOnePlan>[0]> = {}) =>
  restOnePlan({ items, target: { itemType, itemId }, today, weekEnd: SUN, planEnd: '2027-08-01', exists: (it) => it.itemType === 'routine' || it.itemId in projects, projectOf: (id) => projects[id], ...extra })!
const on = (items: RestItem[], d: string) => items.filter((x) => x.date === d).map((x) => x.itemId)

describe('1~3. 칸 하나 놓기 — 하루 쉬기와 같은 규칙', () => {
  it('1. 시안 예시 — 월요일에 UI 를 쉬면 화요일(할 일 3), 피그마를 쉬면 수요일(내일은 이미 있어요, 3)', () => {
    const u = one(uxWeek(), 'ui')
    expect([u.row.kind, u.row.to, u.row.dayCount]).toEqual(['move', TUE, 3])
    expect(restRowLabel(u.row, MON)).toBe('내일 해요')
    expect(restDayCountLabel(u.row, MON)).toBe('옮기면 내일 할 일 3개')
    expect(u.one).toEqual({ date: MON, itemType: 'project', itemId: 'ui', curriculumWeek: 3, to: TUE })
    expect(on(u.items, MON)).toEqual(['figma', 'ref'])   // 그날의 다른 칸은 그대로
    expect(u.items.find((x) => x.itemId === 'ui' && x.date === TUE)!.note).toBe(`rest:${MON}`)
    const f = one(uxWeek(), 'figma')
    expect([f.row.to, f.row.dayCount]).toEqual([WED, 3])
    expect(restRowLabel(f.row, MON)).toBe('수요일에 해요')
    expect(restPassedLabel(f.row, MON)).toBe('내일은 이미 있어요')
  })

  it('2. 루틴 → routine · 과정 → period · 주의 마지막 날 진도 → full · 시험일을 넘는 진도 → deadline(시험일은 그대로예요)', () => {
    const r = one(uxWeek(), 'ref', MON, 'routine')
    expect([r.row.kind, r.row.why, r.one.why, r.one.to]).toEqual(['skip', 'routine', 'routine', undefined])
    expect(on(r.items, MON)).toEqual(['figma', 'ui'])
    expect(one([P('course', MON)], 'course').one.why).toBe('period')
    expect(one([P('figma', SUN)], 'figma', SUN).one.why).toBe('full')
    const ex = one([P('exam', MON)], 'exam')   // 시험이 오늘 — 뒤로 옮길 날이 없다
    expect([ex.one.why, ex.row.exam]).toEqual(['deadline', true])
    expect(restRowLabel(ex.row, MON)).toBe('시험일은 그대로예요')
  })

  it('3. 오늘 그 칸이 없으면 null(끝낸 줄·계획에서 빠진 줄은 메뉴가 뜨지 않는다)', () => {
    expect(restOnePlan({ items: uxWeek(), target: { itemType: 'project', itemId: 'ui' }, today: TUE, weekEnd: SUN, exists: () => true, projectOf: () => ({}) })).toBeNull()
  })
})

describe('4·8. 쉬기 취소 · 앞 기록 따라가기', () => {
  const isDoneOn = () => false
  it('4. 옮긴 칸이 제자리로(표시 비움), 건너뛴 칸이 다시 생김, 기록이 빠져 횟수가 돌아옴', () => {
    const u = one(uxWeek(), 'ui')
    const w = withRestOne([], [], u.one)
    const back = undoRestOne({ items: u.items, restDays: w.restDays, restItems: w.restItems, one: u.one, exists: () => true, isDoneOn, newId: () => 'new' })
    expect(on(back.items, MON).sort()).toEqual(['figma', 'ref', 'ui'])
    expect(back.items.find((x) => x.itemId === 'ui' && x.date === MON)!.note).toBe('')
    expect(back.restItems).toEqual([])
    expect(restOneLeft(back.restItems)).toBe(2)
    const r = one(uxWeek(), 'ref', MON, 'routine')
    const back2 = undoRestOne({ items: r.items, restDays: [], restItems: [r.one], one: r.one, exists: () => true, isDoneOn, newId: () => 'new' })
    expect(back2.items.find((x) => x.id === 'new')).toEqual({ id: 'new', itemType: 'routine', itemId: 'ref', date: MON, curriculumWeek: null, note: '' })
  })

  it('4. 옮겨 간 칸을 이미 끝냈으면(미리 하기 아닌 경우도) 되돌리지 않고 기록만 지움', () => {
    const u = one(uxWeek(), 'ui')
    const back = undoRestOne({ items: u.items, restDays: [], restItems: [u.one], one: u.one, exists: () => true, isDoneOn: (_it, d) => d === TUE, newId: () => 'x' })
    expect(on(back.items, MON)).toEqual(['figma', 'ref'])
    expect(back.restItems).toEqual([])
  })

  it('8. 하루 쉬기로 옮겨 온 칸을 그날 하나 쉬기 — 앞 기록의 to 가 새 자리로, 취소하면 되돌아옴', () => {
    const mon = restPlan({ items: uxWeek(), today: MON, weekEnd: SUN, exists: () => true, isDone: () => false, projectOf: (id) => projects[id] })
    expect(mon.day.moved.find((m) => m.itemId === 'ui')!.to).toBe(TUE)
    const t = one(mon.items, 'ui', TUE)   // 화요일에 옮겨 온 UI 를 또 쉼 → 목(수·금에 이미 있음)
    expect(t.one.to).toBe(THU)
    const w = withRestOne([mon.day], [], t.one)
    expect(w.restDays[0]!.moved.find((m) => m.itemId === 'ui')!.to).toBe(THU)
    const back = undoRestOne({ items: t.items, restDays: w.restDays, restItems: w.restItems, one: t.one, exists: () => true, isDoneOn, newId: () => 'x' })
    expect(back.restDays[0]!.moved.find((m) => m.itemId === 'ui')!.to).toBe(TUE)
    expect(back.items.find((x) => x.itemId === 'ui' && x.date === TUE)!.note).toBe(`rest:${MON}`)   // 앞서 쉰 날에서 온 표시로
  })

  it('8. 하나 쉬기로 옮겨 온 칸을 그날 하루 쉬기 — 하나 쉬기 기록의 to 가 따라가고, 하루 쉬기 취소로 되돌아옴', () => {
    const u = one(uxWeek(), 'ui')                  // 월 UI → 화
    const tue = restPlan({ items: u.items, today: TUE, weekEnd: SUN, exists: () => true, isDone: () => false, projectOf: (id) => projects[id] })
    const uiTo = tue.day.moved.find((m) => m.itemId === 'ui')!.to
    const ones = chainOnes([u.one], TUE, tue.day.moved)
    expect(ones[0]!.to).toBe(uiTo)
    const days = withRestDay([], tue.day)
    const back = undoRest({ items: tue.items, restDays: days, restItems: ones, today: TUE, exists: () => true, isDoneOn, newId: () => 'x' })!
    expect(back.restItems[0]!.to).toBe(TUE)
    expect(back.items.find((x) => x.itemId === 'ui' && x.date === TUE)!.note).toBe(`rest:${MON}`)
    const list = [u.one]
    expect(chainOnes(list, WED, [{ itemId: 'figma', to: THU }])).toBe(list)   // 바뀐 게 없으면 같은 배열(보낼지 정할 때 쓴다)
  })

  it('데이터 4(g) — 옮겨 간 날에 하루 쉬기가 그 칸을 건너뛰면 최종 결과는 건너뜀', () => {
    const recs = restRecs([{ date: TUE, moved: [], skipped: [{ itemType: 'project', itemId: 'ui', why: 'full' }], kept: 0 }], [{ date: MON, itemType: 'project', itemId: 'ui', to: TUE }])
    expect(finalTo(recs, 'ui', TUE)).toBeNull()
  })
})

describe('7. 하나 쉰 뒤 하루 쉬기 — 남은 칸만 다루고 기록은 따로', () => {
  it('하루 쉬기는 남은 칸만, 하루 쉬기 취소 뒤에도 하나 쉬기 기록·칸 그대로', () => {
    const u = one(uxWeek(), 'ui')
    const w = withRestOne([], [], u.one)
    const day = restPlan({ items: u.items, today: MON, weekEnd: SUN, exists: () => true, isDone: () => false, projectOf: (id) => projects[id] })
    expect(day.rows.map((r) => r.item.itemId)).toEqual(['figma', 'ref'])
    const days = withRestDay([], day.day)
    const back = undoRest({ items: day.items, restDays: days, restItems: w.restItems, today: MON, exists: () => true, isDoneOn: () => false, newId: () => 'x' })!
    expect(back.restItems).toEqual(w.restItems)
    expect(on(back.items, TUE)).toContain('ui')
    expect(on(back.items, MON).sort()).toEqual(['figma', 'ref'])
  })
})

describe('9·10. 다시 만들기 · 미리 하기', () => {
  it('9. 쉰 날 계획을 고침 — 쉰 칸은 오늘에 다시 생기지 않고(그날의 다른 칸은 생김) 옮겨 온 칸이 남음', () => {
    const u = one(uxWeek(), 'ui')
    // 그 일에 대해 계획이 그대로면 옮겨 둔 자리 그대로
    const same = rebuildWeekItems(u.items, uxWeek(), MON, () => true, [], [u.one])
    expect(on(same, MON).sort()).toEqual(['figma', 'ref'])
    expect(same.filter((x) => x.itemId === 'ui').map((x) => x.date)).toEqual([TUE, WED, FRI])
    // 그 일의 계획이 바뀌어(주차가 달라짐) 계획대로 다시 만들 때 — 쉰 칸(월)은 빼고, 옮겨 온 칸(화)은 남는다
    const changed = uxWeek().map((x) => (x.itemId === 'ui' ? { ...x, curriculumWeek: 4 } : x))
    const out = rebuildWeekItems(u.items, changed, MON, () => true, [], [u.one])
    expect(on(out, MON).sort()).toEqual(['figma', 'ref'])
    expect(out.filter((x) => x.itemId === 'ui').map((x) => x.date)).toEqual([TUE, WED, FRI])
    // 보정이 없으면(옛 화면) 쉰 칸이 다시 생기고 옮겨 온 칸이 사라진다 — 남은 위험 6
    const old = rebuildWeekItems(u.items, changed, MON, () => true)
    expect(old.filter((x) => x.itemId === 'ui').map((x) => x.date)).toEqual([MON, WED, FRI])
  })

  it('10. 오늘 쉬기로 한 프로젝트는 미리 하기 후보에 없음, 취소하면 평소 규칙대로', () => {
    const d = (k: string) => { const [y, m, dd] = k.split('-').map(Number); return new Date(y!, m! - 1, dd!) }
    const k = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
    const u = one(uxWeek(), 'ui')
    const args = {
      running: true, today: d(MON), todayKey: MON, weekEnd: SUN, itemsOn: (x: Date) => u.items.filter((it) => it.date === k(x)),
      sessions: [], projectOf: (id: string) => (id in projects ? {} : undefined), isDone: () => false, hasUndoneThisWeek: () => true, todayItemDone: () => true,
    }
    expect(homePullAhead(args).map((c) => c.projectId)).toContain('ui')
    expect(homePullAhead({ ...args, restedIds: ['ui'] }).map((c) => c.projectId)).not.toContain('ui')
  })
})

describe('11. 연속 달성 — 하나를 쉬고 나머지를 다 한 날 +1, 나머지를 안 한 날은 다음 날 끊김', () => {
  const d = (s: string) => { const [y, m, day] = s.split('-').map(Number); return new Date(y!, m! - 1, day!) }
  const k = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  const run = (items: RestItem[], today: string, done: Set<string>) => {
    const isDone = (it: RestItem) => done.has(`${it.itemId}|${it.date}`)
    const at = (x: Date) => streakItems(items.filter((it) => it.date === k(x)), k(x), today, isDone)
    return streakRun(d(today), MON, (x) => at(x).length, (x) => at(x).filter(isDone).length).count
  }
  it('S4 · S5 · S6(옮겨 온 칸만 못 함 → 이어짐)', () => {
    const u = one(uxWeek(), 'ui')
    expect(run(u.items, TUE, new Set([`figma|${MON}`, `ref|${MON}`]))).toBe(1)
    expect(run(u.items, TUE, new Set([`figma|${MON}`]))).toBe(0)
    expect(run(u.items, WED, new Set([`figma|${MON}`, `ref|${MON}`, `figma|${TUE}`, `ref|${TUE}`]))).toBe(2)
  })
})

describe('13·14. 결산 — 결과 글 · 표시 · 통계 · 첫 주', () => {
  it('13. 결과 글 셋 + 못 했어요(R4)', () => {
    const o: RestOne = { date: MON, itemType: 'project', itemId: 'ui', to: TUE }
    const did = restOneResult({ one: o, final: TUE, done: true, today: SUN })
    expect(REST_COPY.oneDid(did.dow)).toBe('화요일에 했어요')
    const miss = restOneResult({ one: o, final: TUE, done: false, today: SUN })
    expect([REST_COPY.oneMovedTo(miss.dow), miss.missed]).toEqual(['화요일로 옮겼어요', true])
    expect(restOneResult({ one: o, final: TUE, done: false, today: TUE }).missed).toBe(false)   // 그날이 아직이면 '못 했어요' 없음
    expect(restOneResult({ one: { date: FRI, itemType: 'routine', itemId: 'ref', why: 'routine' }, final: null, done: false, today: SUN }).kind).toBe('skipped')
    expect(restOneResult({ one: { date: FRI, itemType: 'project', itemId: 'course', why: 'period' }, final: null, done: false, today: SUN }).period).toBe(true)
    expect(restOneResult({ one: o, final: null, done: false, today: SUN }).kind).toBe('skipped')   // 이어 쉬어 건너뜀
  })

  it('13. 표시 글 셋 · 통계(시안 예시: restItems 2 · restItemsSkipped 1 · restItemsMovedDone 1)', () => {
    expect([REST_COPY.excluded(true, false), REST_COPY.excluded(false, true), REST_COPY.excluded(true, true), REST_COPY.excluded(false, false)])
      .toEqual(['쉬어 간 날 빼고', '쉬어 간 할 일 빼고', '쉬어 간 날·할 일 빼고', ''])
    const ones: RestOne[] = [{ date: MON, itemType: 'project', itemId: 'ui', to: TUE }, { date: FRI, itemType: 'routine', itemId: 'ref', why: 'routine' }]
    expect(restOneStats([], ones, (id, to) => id === 'ui' && to === TUE)).toEqual({ restItems: 2, restItemsSkipped: 1, restItemsMovedDone: 1 })
  })

  it('14. 첫 주 — 할 일은 첫 주에 2개까지', () => {
    expect(REST_COPY.oneLimit('첫 주')).toBe('할 일은 첫 주에 2개까지')
    expect(REST_COPY.oneLimit('이번 주')).toBe('할 일은 한 주에 2개까지')
    expect(REST_COPY.oneNth(1)).toBe('이번이 1개째')
    expect(restDoneLabel('move', TUE, MON)).toBe('내일로 옮겼어요')
  })
})

// ── 홈 연결(useRestDay().one) — 5·6·12·15 ──
const saved = { ensure: null as WeeklySchedule | null, put: [] as Partial<WeeklySchedule>[] }
vi.mock('../composables/usePlanBoard', () => ({ ROUTINE_COLOR: '#3B6FD8', ROUTINE_TINT: '#E6F0FF' }))
vi.mock('../composables/useReviewState', () => ({ reviewState: () => ({ done: ref(false) }) }))
vi.mock('../composables/useWeeklySchedule', async (orig) => {
  const real = await orig<typeof import('../composables/useWeeklySchedule')>()
  return {
    ...real,
    useWeeklySchedule: () => ({
      ensureWeekSchedule: vi.fn(async () => saved.ensure),
      updateSchedule: vi.fn(async (_p: string, weekStart: string, body: Partial<WeeklySchedule>) => { saved.put.push(body); return { ...(saved.ensure as WeeklySchedule), weekStart, ...body } }),
      replaceCached: vi.fn(),
    }),
  }
})
const { useRestDay, useRestReview } = await import('../composables/useRestDay')
const figma = { id: 'figma', name: '피그마 익히기', category: 'skill', days: ['월', '화', '목', '금'], duration: 60, goal: '', curriculum: [{ week: 1, title: '기초', items: ['a'] }, { week: 2, title: '기초', items: ['b'] }] }
const uiP = { id: 'ui', name: 'UI 디자인 원칙', category: 'knowledge', days: ['월', '수', '금'], duration: 45, goal: '', curriculum: [{ week: 1, title: '기초', items: ['a'] }, { week: 2, title: '기초', items: ['b'] }] }
const planObj = { planId: 'p1', startDate: '2026-11-02', endDate: '2027-08-01', reviewDay: '월', projects: [figma, uiP], routines: [], timeline: [{ week: 5, projects: [{ id: 'figma' }, { id: 'ui' }] }] }
function makeBoard(done: string[] = []) {
  const schedules = ref<WeeklySchedule[]>([])
  const put = vi.fn()
  return {
    plan: ref(planObj), phase: ref('running'), today: ref(new Date(2026, 10, 30)), todayKey: ref(MON), schedules,
    projectOf: (id: string) => planObj.projects.find((p) => p.id === id), routineOf: () => undefined,
    itemDone: (it: { itemId: string }) => done.includes(it.itemId), isProjectDone: (id: string) => done.includes(id), isRoutineDone: () => false,
    restToday: computed(() => !!schedules.value.find((s) => s.weekStart === MON)?.restDays?.some((r) => r.date === MON)),
    streak: ref(11), weekWord: ref('이번 주'),
    focus: { get: (k: string) => (k.includes('ui') ? { itemId: 'ui', date: MON } : null), put },   // 오늘 UI 에 멈춘 집중이 있다
  }
}
const doc = (over: Partial<WeeklySchedule> = {}): WeeklySchedule => ({
  scheduleId: 's', planId: 'p1', weekStart: MON, weekEnd: SUN, reviewedAt: null, reviewNote: '', status: 'pending',
  items: [
    { id: 'a', itemType: 'project', itemId: 'figma', date: MON, curriculumWeek: 1 }, { id: 'b', itemType: 'project', itemId: 'ui', date: MON, curriculumWeek: 1 },
    { id: 'c', itemType: 'project', itemId: 'figma', date: TUE, curriculumWeek: 1 }, { id: 'd', itemType: 'project', itemId: 'ui', date: WED, curriculumWeek: 1 },
  ],
  ...over,
})
const row = (id: string) => ({ type: 'project' as const, id })

describe('5·6·12·15. 홈 메뉴·저장(useRestDay().one)', () => {
  beforeEach(() => { saved.ensure = null; saved.put = [] })

  it('15. 받아 둔 일정이 없어도 메뉴가 뜨고(계획 배치), 누르면 그 주를 받아 다시 계산해 저장 · 12. 멈춘 집중에 from', async () => {
    const board = makeBoard()
    const rest = useRestDay(board as never)
    const m = rest.one.menuOf(row('ui'))!
    expect([m.state, m.label, m.sub]).toEqual(['ok', '내일 해요', '옮기면 내일 할 일 2개'])
    expect(m.streak).toEqual({ left: '남은 일을 하면', right: '연속 달성이 이어져요' })
    expect(m.limit).toEqual({ left: '할 일은 한 주에 2개까지', right: '이번이 1개째' })
    saved.ensure = doc()
    expect(await rest.one.restOne(row('ui'))).toBe(true)
    expect(saved.put[0]!.restItems).toEqual([{ date: MON, itemType: 'project', itemId: 'ui', curriculumWeek: 1, to: TUE }])
    expect('restDays' in saved.put[0]!).toBe(false)
    expect(board.focus.put).toHaveBeenCalledWith(expect.stringContaining('ui'), expect.objectContaining({ from: TUE }))
    expect(rest.one.restedLines.value.map((l) => [l.name, l.label])).toEqual([['UI 디자인 원칙', '내일로 옮겼어요']])
    // 취소 — 칸이 돌아오고 기록이 빠진다
    expect(await rest.one.undoOne(rest.one.restedLines.value[0]!.one)).toBe(true)
    expect(saved.put[1]!.restItems).toEqual([])
    expect(saved.put[1]!.items!.filter((x) => x.date === MON).map((x) => x.itemId).sort()).toEqual(['figma', 'ui'])
  })

  it('5. 한 주 2개 — 세 번째는 막힘(이번 주에 모두 썼어요), 하루 쉬기 횟수와 따로', () => {
    const board = makeBoard()
    board.schedules.value = [doc({ restItems: [{ date: '2026-11-28', itemType: 'project', itemId: 'x', why: 'full' }, { date: '2026-11-29', itemType: 'project', itemId: 'y', why: 'full' }] as RestOne[], weekStart: MON })]
    const rest = useRestDay(board as never)
    expect(rest.one.menuOf(row('ui'))!.state).toBe('used')
    expect(rest.footer.value).toBe('offer')   // 하루 쉬기는 그대로
    board.schedules.value = [doc({ restDays: [{ date: '2026-11-28', moved: [], skipped: [], kept: 0 }, { date: '2026-11-29', moved: [], skipped: [], kept: 0 }] })]
    expect(rest.one.menuOf(row('ui'))!.state).toBe('ok')
    expect(rest.footer.value).toBe('used')
  })

  it('6. 남은 칸 1개 + 끝낸 칸 0 → 하루 쉬기(day), 하루 쉬기를 다 썼으면 dayUsed, 끝낸 칸이 있으면 하나 쉬기', () => {
    const only = doc({ items: [{ id: 'b', itemType: 'project', itemId: 'ui', date: MON, curriculumWeek: 1 }, { id: 'd', itemType: 'project', itemId: 'ui', date: WED, curriculumWeek: 1 }] })
    const board = makeBoard()
    board.schedules.value = [only]
    const rest = useRestDay(board as never)
    const m = rest.one.menuOf(row('ui'))!
    expect(m.state).toBe('day')
    expect(m.limit).toEqual({ left: '한 주에 2번까지', right: '이번이 1번째' })
    expect(m.streak).toEqual({ left: '연속 달성', right: '끊기지 않아요' })
    board.schedules.value = [{ ...only, restDays: [{ date: '2026-11-28', moved: [], skipped: [], kept: 0 }, { date: '2026-11-29', moved: [], skipped: [], kept: 0 }] }]
    expect(rest.one.menuOf(row('ui'))!.state).toBe('dayUsed')
    const b2 = makeBoard(['figma'])
    b2.schedules.value = [doc()]
    const r2 = useRestDay(b2 as never)
    expect(r2.one.menuOf(row('ui'))!.state).toBe('ok')
    expect(r2.one.menuOf(row('ui'))!.streak).toEqual({ left: '연속 달성', right: '끊기지 않아요' })   // 그 일을 빼면 남은 칸 없음
  })

  it('연속 달성 0이면 메뉴의 안도 줄을 숨긴다(D7)', () => {
    const board = makeBoard()
    board.streak.value = 0
    board.schedules.value = [doc()]
    expect(useRestDay(board as never).one.menuOf(row('ui'))!.streak).toBeNull()
  })

  it('정리 — 쉬기로 한 진도 칸을 오늘 끝냈으면(멈춘 집중을 이어서 끝냄) 기록을 지운다', async () => {
    const board = makeBoard(['ui'])
    saved.ensure = doc({ restItems: [{ date: MON, itemType: 'project', itemId: 'ui', to: TUE }] })
    board.schedules.value = [saved.ensure]
    await useRestDay(board as never).one.tidyOnes()
    expect(saved.put).toEqual([{ restItems: [] }])
    expect(restItemsOf(board.schedules.value[0]!)).toEqual([])
  })
})

// ── 배포 전 점검(lead) 버그 2개 — 실패 장면을 그대로 재현 ──
describe('배포 전 점검 — 정리 조건 · 결산 요일', () => {
  beforeEach(() => { saved.ensure = null; saved.put = [] })

  it('정리 — 칸이 다른 날(rest:<오늘>)에 있으면 오늘 끝냈어도 쉬기 기록을 지우지 않는다(다른 기기에서 쉬고 이 기기에서 이어서 끝냄)', async () => {
    // 기기 B 가 UI 를 화요일로 옮김 → 기기 A 는 from 을 모른 채 멈춘 집중을 이어서 끝내 평소 저장 → 화요일 칸은 그대로 남음
    const board = makeBoard(['ui'])
    saved.ensure = doc({
      items: [
        { id: 'a', itemType: 'project', itemId: 'figma', date: MON, curriculumWeek: 1 }, { id: 'c', itemType: 'project', itemId: 'figma', date: TUE, curriculumWeek: 1 },
        { id: 'b', itemType: 'project', itemId: 'ui', date: TUE, curriculumWeek: 1, note: `rest:${MON}` }, { id: 'd', itemType: 'project', itemId: 'ui', date: WED, curriculumWeek: 1 },
      ],
      restItems: [{ date: MON, itemType: 'project', itemId: 'ui', to: TUE }],
    })
    board.schedules.value = [saved.ensure]
    await useRestDay(board as never).one.tidyOnes()
    expect(saved.put).toEqual([])
    expect(restItemsOf(board.schedules.value[0]!)).toEqual([{ date: MON, itemType: 'project', itemId: 'ui', to: TUE }])
  })

  it('결산 — 옮긴 칸을 미리 하기로 당겨 끝냈으면 실제로 끝낸 요일로 쓴다(D1 마침 판정은 그대로)', () => {
    // 월요일에 UI 를 수요일로 옮김 → 화요일에 '미리 해 둘 수 있어요'로 당겨 끝냄(표시 ahead:수)
    const doneOn = new Set([`ui|${TUE}`])
    const board = {
      ...makeBoard(), todayKey: ref(SUN), streakSince: ref(null),
      isProjectDone: (id: string, d: string) => doneOn.has(`${id}|${d}`),
    }
    board.schedules.value = [doc({
      items: [
        { id: 'a', itemType: 'project', itemId: 'figma', date: MON, curriculumWeek: 1 },
        { id: 'b', itemType: 'project', itemId: 'ui', date: TUE, curriculumWeek: 1, note: `ahead:${WED}` },
      ],
      restItems: [{ date: MON, itemType: 'project', itemId: 'ui', to: WED }],
    })]
    const r = useRestReview(board as never, ref({ weekStart: MON, weekEnd: SUN }), ref([]))
    expect(r.oneLines.value.map((l) => [l.kind, l.text])).toEqual([['did', '화요일에 했어요']])
    expect(r.movedDoneOn('ui', WED)).toBe(TUE)
    expect(r.movedDone('ui', WED)).toBe(true)
    expect(r.stats.value.restItemsMovedDone).toBe(1)
    // 수요일 그날 끝냈으면 수요일
    doneOn.clear(); doneOn.add(`ui|${WED}`)
    expect(restOneResult({ one: { date: MON, itemType: 'project', itemId: 'ui', to: WED }, final: WED, done: true, doneOn: r.movedDoneOn('ui', WED)!, today: SUN }).dow).toBe('수')
  })
})

// 쓰지 않는 값 경고 막기
void THU; void SAT; void ([] as RestDay[])
