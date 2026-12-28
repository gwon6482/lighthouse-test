// 지난 주간결산 펼쳐 보기(2026-12-28 LHT-057 QA 1·2 — 시안 정할 것 1~5).
// ① 모아보기에 놓을 주(로그 탭 'n주'와 같은 목록) ② 펼친 칸은 지금 남아 있는 기록으로 다시 센다(결산 1·2단계와 같은 계산)
import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import type { WeeklySchedule, WeeklyScheduleItem } from '../composables/useWeeklySchedule'
import type { AchievementEntry } from '../composables/useAchievementEntries'

const feed = { list: [] as Partial<AchievementEntry>[] }
vi.mock('../composables/usePlanBoard', () => ({ ROUTINE_COLOR: '#3B6FD8', ROUTINE_TINT: '#E6F0FF' }))
vi.mock('../composables/useAchievementEntries', () => ({
  useAchievementEntries: () => ({ entries: ref({}), feedSorted: () => feed.list }),
}))
vi.mock('../composables/useWeeklySchedule', async (orig) => {
  const real = await orig<typeof import('../composables/useWeeklySchedule')>()
  return { ...real, useWeeklySchedule: () => ({ updateSchedule: vi.fn(), replaceCached: vi.fn() }) }
})
const { reviewWeeks } = await import('../lib/reviewWeeks')
const { useWeekRecap } = await import('../composables/useWeekRecap')
const { toDateKey } = await import('../composables/useWeeklySchedule')

// 11/2(월) 시작, 시작 요일 월. 오늘 11/30(월) = 5주차 첫날
const plan = { startDate: '2026-11-02', reviewDay: '월' as const }
const done = (weekStart: string, weekEnd: string, weekNo: number) => ({ weekStart, weekEnd, weekNo, completedAt: '2026-11-20T00:00:00Z' })

describe('① 모아보기에 놓을 주 — 마친 주 + 건너뛴 주(로그 탭 n주와 같은 목록)', () => {
  it('끝난 주 가운데 결산하지 않은 주는 건너뛴 주로, 마친 결산은 저장된 주 그대로 — 최신 주가 위', () => {
    const list = reviewWeeks(plan, [done('2026-11-16', '2026-11-22', 3)], '2026-11-30')
    expect(list.map((w) => [w.weekNo, w.weekStart, w.weekEnd, !!w.review])).toEqual([
      [4, '2026-11-23', '2026-11-29', false],
      [3, '2026-11-16', '2026-11-22', true],
      [2, '2026-11-09', '2026-11-15', false],
      [1, '2026-11-02', '2026-11-08', false],
    ])
  })

  it('아직 끝나지 않은 이번 주는 넣지 않는다 — 다만 미리 마친 결산은 넣는다', () => {
    expect(reviewWeeks(plan, [], '2026-11-29').map((w) => w.weekNo)).toEqual([3, 2, 1])
    const early = reviewWeeks(plan, [done('2026-11-23', '2026-11-29', 4)], '2026-11-29')
    expect(early.map((w) => [w.weekNo, !!w.review])).toEqual([[4, true], [3, false], [2, false], [1, false]])
  })

  it('마치지 않은 결산 문서(물어보기만 한 주)는 건너뛴 주로 센다', () => {
    const asked = { ...done('2026-11-16', '2026-11-22', 3), completedAt: null }
    expect(reviewWeeks(plan, [asked], '2026-11-30').filter((w) => w.review)).toEqual([])
    expect(reviewWeeks(plan, [asked], '2026-11-30')).toHaveLength(4)
  })

  it('로그 탭 줄을 숨기는 때 — 계획이 없거나, 첫 주가 아직 안 끝났고 마친 결산도 없을 때(0주)', () => {
    expect(reviewWeeks(null, [], '2026-11-30')).toHaveLength(0)
    expect(reviewWeeks({ startDate: '' }, [], '2026-11-30')).toHaveLength(0)
    expect(reviewWeeks(plan, [], '2026-11-05')).toHaveLength(0)
    expect(reviewWeeks(plan, [], '2026-11-09')).toHaveLength(1)
  })
})

// ── ② 펼친 칸 — 3주차(11/16~11/22)를 지금 남은 기록으로 ──
const MON = '2026-11-16'; const TUE = '2026-11-17'; const WED = '2026-11-18'; const THU = '2026-11-19'; const SUN = '2026-11-22'
const figma = { id: 'figma', name: '피그마 익히기', category: 'skill', days: ['월', '수'], duration: 60, goal: '', curriculum: [{ week: 1, title: '기초', items: ['도구 둘러보기', '첫 화면 따라 그리기'] }] }
const ui = { id: 'ui', name: 'UI 디자인 원칙', category: 'knowledge', days: ['화'], duration: 45, goal: '', curriculum: [{ week: 1, title: '기초', items: ['색 대비 읽기'] }] }
const planObj = { planId: 'p1', ...plan, endDate: '2027-08-01', projects: [figma, ui], routines: [], timeline: [{ week: 3, projects: [{ id: 'figma' }, { id: 'ui' }] }] }
const it_ = (id: string, itemId: string, date: string, note?: string): WeeklyScheduleItem => ({ id, itemType: 'project', itemId, date, curriculumWeek: 1, ...(note ? { note } : {}) })

function makeBoard(over: { schedule?: Partial<WeeklySchedule>; doneOn?: string[]; doneItems?: string[] } = {}) {
  const items = over.schedule?.items ?? [it_('a', 'figma', MON), it_('b', 'ui', TUE), it_('c', 'figma', WED)]
  const schedule: WeeklySchedule = { scheduleId: 's', planId: 'p1', weekStart: MON, weekEnd: SUN, reviewedAt: null, reviewNote: '', status: 'pending', items, ...over.schedule }
  const doneOn = new Set(over.doneOn ?? [])
  const doneItems = new Set(over.doneItems ?? [])
  return {
    plan: ref(planObj), todayKey: ref('2026-11-30'), schedules: ref([schedule]), streak: ref(0), streakSince: ref(null),
    itemsOn: (d: Date) => items.filter((x) => x.date === toDateKey(d)),
    itemDone: (x: WeeklyScheduleItem, key: string) => doneOn.has(`${x.itemId}|${key}`),
    isProjectDone: (id: string, key: string) => doneOn.has(`${id}|${key}`),
    isItemDone: (id: string, week: number, i: number) => doneItems.has(`${id}|${week}|${i}`),
    projectOf: (id: string) => planObj.projects.find((p) => p.id === id), routineOf: () => undefined,
  }
}
const recapOf = (board: ReturnType<typeof makeBoard>) => useWeekRecap(board as never, ref({ weekStart: MON, weekEnd: SUN }), ref(3))

describe('② 펼친 칸은 지금 남은 기록으로 다시 센다(결산 1·2단계와 같은 계산)', () => {
  it('요일 줄 — 다 한 날 ✓ · 못 한 날 × · 칸 없는 날 –', () => {
    feed.list = []
    const r = recapOf(makeBoard({ doneOn: [`figma|${MON}`] }))
    expect(r.days.value.map((d) => [d.dow, d.state])).toEqual([
      ['월', 'all'], ['화', 'none'], ['수', 'none'], ['목', 'rest'], ['금', 'rest'], ['토', 'rest'], ['일', 'rest'],
    ])
    expect([r.planned.value, r.done.value, r.percent.value]).toEqual([3, 1, 33])
  })

  it('결산 뒤에 완료를 취소하면 펼친 칸도 따라 바뀐다(카드 위 숫자는 저장값 — 어긋남은 알고 둔다)', () => {
    feed.list = []
    expect(recapOf(makeBoard({ doneOn: [`figma|${MON}`, `ui|${TUE}`] })).days.value[1]!.state).toBe('all')
    expect(recapOf(makeBoard({ doneOn: [`figma|${MON}`] })).days.value[1]!.state).toBe('none')
  })

  it('쉬어 간 날 — 남은 칸이 없으면 off(찻잔), 한 줄은 결산 1단계와 같은 글', () => {
    feed.list = []
    const r = recapOf(makeBoard({
      schedule: { items: [it_('a', 'figma', MON), it_('c', 'figma', WED)], restDays: [{ date: TUE, moved: [], skipped: [{ itemType: 'project', itemId: 'ui', why: 'late' }], kept: 0 }] },
    }))
    expect(r.days.value[1]!.state).toBe('off')
    expect(r.rest.line.value).toBe('화요일은 쉬어 갔어요')
  })

  it('쉬어 간 할 일 — 옮긴 날에 했으면 "목요일에 했어요", 건너뛰었으면 "건너뛰었어요"(결산 1단계와 같은 글)', () => {
    feed.list = []
    const r = recapOf(makeBoard({
      schedule: {
        items: [it_('a', 'figma', MON), it_('b2', 'ui', THU), it_('c', 'figma', WED)],
        restItems: [{ date: TUE, itemType: 'project', itemId: 'ui', to: THU }, { date: WED, itemType: 'project', itemId: 'figma' }],
      },
      doneOn: [`ui|${THU}`],
    }))
    expect(r.rest.oneLines.value.map((l) => [l.name, l.from, l.text])).toEqual([
      ['UI 디자인 원칙', '화요일 할 일', '목요일에 했어요'],
      ['피그마 익히기', '수요일 할 일', '건너뛰었어요'],
    ])
  })

  it('끝낸 항목 — 그 주차에 놓인 커리큘럼 가운데 끝낸 것만, 하나도 없으면 비어 있다(묶음을 숨긴다)', () => {
    feed.list = []
    expect(recapOf(makeBoard()).weekGain.value.items).toEqual([])
    const r = recapOf(makeBoard({ doneItems: ['figma|1|1', 'ui|1|0'] }))
    expect(r.weekGain.value.items.map((g) => [g.text, g.project])).toEqual([['첫 화면 따라 그리기', '피그마 익히기'], ['색 대비 읽기', 'UI 디자인 원칙']])
    expect(r.weekGain.value.placed).toBe(3)
  })

  it('쌓은 시간·남긴 사진 — 그 주 기록만', () => {
    feed.list = [
      { date: MON, itemType: 'project', itemId: 'figma', elapsedSec: 3600, photoUrl: 'https://example.com/a.jpg' },
      { date: '2026-11-23', itemType: 'project', itemId: 'figma', elapsedSec: 7200, photoUrl: 'https://example.com/b.jpg' },
    ]
    const r = recapOf(makeBoard())
    expect(r.photos.value).toBe(1)
    expect(r.minutes.value).toBeGreaterThan(0)
    expect(r.minutes.value).toBeLessThan(120)
  })
})
