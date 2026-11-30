// 사용성 QA 3(2026-11-30) — 홈 첫 로딩 직후 맨 아래 '오늘 하루는 쉴래요' 줄이 안 보이고 새로고침 뒤에야 보였다.
// 원인: 줄이 '받아 둔 그 주 일정'에만 기대 있었다. 첫 로딩에 그 주 만들기(POST)·목록 요청이 실패하거나 늦으면
// 홈은 계획 배치로 할 일을 그리는데 줄만 숨고, 다시 불러오기 전까지 다시 셀 일이 없었다.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { computed, ref } from 'vue'
import type { WeeklySchedule } from '../composables/useWeeklySchedule'

const saved = { ensure: null as WeeklySchedule | null, put: [] as unknown[] }
vi.mock('../composables/usePlanBoard', () => ({ ROUTINE_COLOR: '#3B6FD8', ROUTINE_TINT: '#E6F0FF' }))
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
const { useRestDay } = await import('../composables/useRestDay')

// 11/2(월) 시작 계획, 오늘 11/30(월) = 5주차. 피그마 주 4회(월·화·목·금)
const MON = '2026-11-30'
const figma = { id: 'figma', name: '피그마 익히기', category: 'skill', days: ['월', '화', '목', '금'], duration: 60, goal: '', curriculum: [{ week: 1, title: '기초', items: ['a'] }, { week: 2, title: '기초', items: ['b'] }] }
const planObj = { planId: 'p1', startDate: '2026-11-02', endDate: '2027-08-01', reviewDay: '월', projects: [figma], routines: [], timeline: [{ week: 5, projects: [{ id: 'figma' }] }] }
function makeBoard() {
  const schedules = ref<WeeklySchedule[]>([])
  const board = {
    plan: ref(planObj), phase: ref('running'), today: ref(new Date(2026, 10, 30)), todayKey: ref(MON), schedules,
    projectOf: (id: string) => planObj.projects.find((p) => p.id === id), routineOf: () => undefined,
    itemDone: () => false, isProjectDone: () => false, isRoutineDone: () => false,
    restToday: computed(() => !!schedules.value.find((s) => s.weekStart === MON)?.restDays?.some((r) => r.date === MON)),
    focus: { get: () => null, put: vi.fn() },
  }
  return board
}
const doc = (restDays: WeeklySchedule['restDays'] = []): WeeklySchedule => ({
  scheduleId: 's', planId: 'p1', weekStart: MON, weekEnd: '2026-12-06', reviewedAt: null, reviewNote: '', status: 'pending', restDays,
  items: [{ id: 'a', itemType: 'project', itemId: 'figma', date: MON, curriculumWeek: 1 }, { id: 'b', itemType: 'project', itemId: 'figma', date: '2026-12-01', curriculumWeek: 1 }],
})

describe('맨 아래 줄 — 받아 둔 그 주 일정이 없거나 늦게 와도(QA 3)', () => {
  beforeEach(() => { saved.ensure = null; saved.put = [] })

  it('그 주 일정을 못 받았어도 계획 배치로 줄을 낸다(예전엔 null — 새로고침 전까지 안 보였다)', () => {
    const board = makeBoard()
    const rest = useRestDay(board as never)
    expect(rest.footer.value).toBe('offer')
    expect(rest.sheetLines.value.map((l) => [l.name, l.label, l.passed])).toEqual([['피그마 익히기', '수요일에 해요', '내일은 이미 있어요']])
  })

  it('일정이 늦게 오면 다시 센다 — 2번을 다 쓴 주면 모두 썼어요로, 오늘 쉬었으면 줄이 사라진다', () => {
    const board = makeBoard()
    const rest = useRestDay(board as never)
    expect(rest.footer.value).toBe('offer')
    board.schedules.value = [doc([{ date: '2026-11-28', moved: [], skipped: [], kept: 0 }, { date: '2026-11-29', moved: [], skipped: [], kept: 0 }])]
    expect(rest.footer.value).toBe('used')
    board.schedules.value = [doc([{ date: MON, moved: [], skipped: [], kept: 0 }])]
    expect(rest.footer.value).toBeNull()
  })

  it('일정을 못 받은 채 쉬어 가면 — 그 주를 받아(없으면 만들어) 다시 계산해 저장하고 홈 사본에 넣는다', async () => {
    const board = makeBoard()
    const rest = useRestDay(board as never)
    saved.ensure = doc()
    expect(await rest.restNow()).toBe(true)
    expect(saved.put).toHaveLength(1)
    const body = saved.put[0] as WeeklySchedule
    expect(body.restDays?.map((r) => [r.date, r.moved])).toEqual([[MON, [{ itemId: 'figma', to: '2026-12-02' }]]])
    expect(board.schedules.value).toHaveLength(1)
    expect(board.restToday.value).toBe(true)
  })

  it('받아 보니 다른 기기에서 이미 쉬어 간 날이면 저장하지 않고 화면만 맞춘다', async () => {
    const board = makeBoard()
    const rest = useRestDay(board as never)
    saved.ensure = doc([{ date: MON, moved: [], skipped: [], kept: 0 }])
    expect(await rest.restNow()).toBe(true)
    expect(saved.put).toHaveLength(0)
    expect(board.restToday.value).toBe(true)
  })
})
