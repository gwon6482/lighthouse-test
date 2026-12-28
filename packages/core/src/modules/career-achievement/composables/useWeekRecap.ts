// 한 주의 성과를 지금 남아 있는 기록으로 센다 — 주간결산 1·2단계와 주간결산 모아보기의 펼친 칸이 같이 쓴다(2026-12-28 LHT-057 QA 1·2).
// 요일 줄 · 쉬어 간 날·할 일 · 끝낸 항목 · 쌓은 시간·사진. 계산은 lib/restDay · lib/planBoard 의 함수를 그대로 쓴다(새 규칙 없음)
import { computed, type Ref } from 'vue'
import type { usePlanBoard } from './usePlanBoard'
import { useAchievementEntries } from './useAchievementEntries'
import { useRestReview } from './useRestDay'
import { parseDateKey, toDateKey } from './useWeeklySchedule'
import { minutesByKind, minutesSplitLine } from '../lib/focusLog'
import { categoryColor } from '../lib/planBoard'
import { isRestDay, restDaysOf, dayTally } from '../lib/restDay'
import { projectStartWeek } from '@/modules/career-design/composables/usePlanTimeline'
import { weekEntriesOf } from '@/modules/career-design/composables/useProjectCurriculum'

type Board = ReturnType<typeof usePlanBoard>
export type WeekRange = { weekStart: string; weekEnd: string }
export type RecapDayState = 'all' | 'part' | 'none' | 'rest' | 'before' | 'off'
export interface RecapDay { key: string; dow: string; date: number; planned: number; done: number; state: RecapDayState }
export interface GainItem { project: string; color: string; text: string }

const DOW = ['일', '월', '화', '수', '목', '금', '토']
/** 1주차는 7~13일이라 한 주를 14일까지 센다 */
const MAX_WEEK_DAYS = 14

export function useWeekRecap(board: Board, range: Ref<WeekRange | null>, weekNo: Ref<number | null>) {
  const { feedSorted, entries } = useAchievementEntries()
  const { plan } = board

  // 쉬어 간 날(2026-11-30 #107) — 그날 남은 칸이 없으면 'off'(파란 바탕 + 찻잔). 달성률 계산은 그대로(옮기고 뺀 칸이 저절로 따라온다)
  const restWeek = computed(() => restDaysOf(board.schedules.value.find((s) => s.weekStart === range.value?.weekStart)))
  const days = computed<RecapDay[]>(() => {
    const r = range.value
    if (!r) return []
    const out: RecapDay[] = []
    const d = parseDateKey(r.weekStart)!
    for (let i = 0; toDateKey(d) <= r.weekEnd && i < MAX_WEEK_DAYS; i++) {
      const key = toDateKey(d)
      const items = board.itemsOn(d)
      const done = items.filter((it) => board.itemDone(it, key)).length
      const before = !!plan.value && key < plan.value.startDate
      out.push({
        key, dow: DOW[d.getDay()]!, date: d.getDate(), planned: items.length, done,
        state: before ? 'before' : isRestDay(restWeek.value, key) && done >= items.length ? 'off' : !items.length ? 'rest' : done >= items.length ? 'all' : done ? 'part' : 'none',
      })
      d.setDate(d.getDate() + 1)
    }
    return out
  })
  const rest = useRestReview(board, range, days)   // 한 줄 · '쉬어 간 날 빼고' · 지나간 날 바꾸기 · 통계 칸(#107)
  const planned = computed(() => days.value.reduce((n, x) => n + x.planned, 0))
  const done = computed(() => days.value.reduce((n, x) => n + x.done, 0))
  const percent = computed(() => (planned.value ? Math.round((done.value / planned.value) * 100) : 0))
  // '다 해낸 날'(R6 · 2026-11-30 LHT-057) — 쉰 칸을 뺀 뒤 칸이 남은 날이 분모, 지나간 날 바꾸기 날은 빼고 센다(lib/restDay dayTally — 모아보기와 같은 함수)
  const tally = computed(() => dayTally(days.value.map((x) => ({ ...x, before: x.state === 'before' })), restWeek.value))
  const fullDays = computed(() => tally.value.fullDays)
  const workDays = computed(() => tally.value.workDays)
  const weekEntries = computed(() => {
    void entries.value
    const r = range.value
    // 프로젝트 · 집중으로 남긴 루틴 · 바로 집중(2026-11-26 집중모드 넓히기 — 오너 결정 3·6). 완료 수·%는 위 days 로 따로 센다
    return r ? feedSorted().filter((e) => e.date >= r.weekStart && e.date <= r.weekEnd) : []
  })
  const minutesBy = computed(() => minutesByKind(weekEntries.value))
  const minutes = computed(() => Math.round(minutesBy.value.total))
  // '쌓은 시간' 아래 한 줄 — 둘 이상일 때만('프로젝트 5시간 40분 · 루틴 1시간 58분 · 바로 집중 42분')
  const minutesSplit = computed(() => minutesSplitLine(minutesBy.value))
  const photos = computed(() => weekEntries.value.filter((e) => e.photoUrl).length)

  // 그 주에 끝낸 커리큘럼 항목
  const weekGain = computed(() => {
    const pl = plan.value; const wk = weekNo.value
    if (!pl || !wk) return { items: [] as GainItem[], count: 0, placed: 0 }
    const items: GainItem[] = []
    // 그 주에 놓인 커리큘럼 항목 수 — 0이면 '이번 주는 배치된 할 일이 없어요'(2026-12-10 오너: 대학 입학 전 빈 주·날짜 프로젝트 앞 빈 주)
    let placed = 0
    for (const p of pl.projects) {
      const sw = projectStartWeek(pl.timeline, p.id)
      if (sw === null) continue
      const cw = p.curriculum?.find((c) => sw + c.week - 1 === wk)
      if (!cw) continue
      weekEntriesOf(cw).forEach((text, i) => { placed++; if (board.isItemDone(p.id, cw.week, i)) items.push({ project: p.name, color: categoryColor(p.category), text }) })
    }
    return { items, count: items.length, placed }
  })

  return { days, rest, planned, done, percent, fullDays, workDays, minutes, minutesSplit, photos, weekGain }
}
