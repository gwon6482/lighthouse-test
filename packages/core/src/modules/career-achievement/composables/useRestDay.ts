// '오늘 하루는 쉴래요'(2026-11-30 LHT-006 #107) — 홈 화면 연결. 계산은 lib/restDay.ts(시험 있음).
// 홈(CareerAchievementPage)에서 usePlanBoard 의 결과를 받아 쓴다 — 받아 둔 일정은 그 화면의 사본과 모듈 사본(하단 탭 배지)을 함께 고친다.
// 달성 화면은 진행 중인 계획만 읽는다(store.plan) — 편집 사본(draftPlan)은 읽지도 덮어쓰지도 않는다.
import { computed, type Ref } from 'vue'
import { computeWeekRangeContaining, generateItemsForWeek, useWeeklySchedule, type WeeklySchedule, type WeeklyScheduleItem } from './useWeeklySchedule'
import type { usePlanBoard } from './usePlanBoard'
import type { DayOfWeek } from '@/modules/career-design/types/career-design'
import { examDateOf } from '@/modules/career-design/lib/examDate'
import { projectDatesOf } from '@/modules/career-design/lib/projectDates'
import { sessionKey } from '../lib/focusSession'
import { categoryColor } from '../lib/planBoard'
import { methodIcon } from '@/modules/career-design/composables/projectMethods'
import { ROUTINE_COLOR, ROUTINE_TINT } from './usePlanBoard'
import { uid } from '@/shared/utils/uid'
import {
  REST_PER_WEEK, nearExam, restDaysOf, restPlan, undoRest, withRestDay, restRowLabel, restDayCountLabel, restDoneLabel, restPassedLabel, restNotes,
  isRestDay, lateCandidates, restLeft, restLine, restStats, streakKeptThrough,
  type RestItem, type RestProject, type RestWhy,
} from '../lib/restDay'
import { aheadFromNote } from '../lib/pullAhead'

type Board = ReturnType<typeof usePlanBoard>

/** 칸 하나의 이름·종류(시트·카드 줄). passed = 이름 아래 작은 글('내일은 이미 있어요') */
export interface RestLine { key: string; type: 'project' | 'routine' | 'period'; id: string; name: string; label: string; sub: string; passed: string; skip: boolean; icon: string; chip: Record<string, string>; why?: RestWhy; exam?: boolean }

export function useRestDay(board: Board) {
  const ws = useWeeklySchedule()
  const { plan, phase, today, todayKey } = board

  const week = computed(() => {
    const pl = plan.value
    return pl ? computeWeekRangeContaining(today.value, pl.startDate, (pl.reviewDay || '월') as DayOfWeek) : null
  })
  // 이번 주 일정 — 홈이 받아 둔 것. 그 주를 아직 못 받았으면(첫 로딩에 만들기·목록 요청이 실패하거나 늦음) null
  const schedule = computed<WeeklySchedule | null>(() => {
    const w = week.value
    return w ? board.schedules.value.find((s) => s.weekStart === w.weekStart) ?? null : null
  })
  const restDays = computed(() => restDaysOf(schedule.value))
  const used = computed(() => restDays.value.length)

  const exists = (it: Pick<RestItem, 'itemType' | 'itemId'>) =>
    it.itemType === 'project' ? !!board.projectOf(it.itemId) : !!board.routineOf(it.itemId)
  const projectFacts = (id: string): RestProject | undefined => {
    const p = board.projectOf(id)
    if (!p) return undefined
    return { period: !!p.period, dateEnd: projectDatesOf(p)?.end ?? null, examDate: examDateOf(p) || null }
  }

  // 그 주 칸 — 받아 둔 일정, 못 받았으면 홈과 같이 계획 배치로(usePlanBoard.itemsOn 의 대신 쓰는 길과 같다).
  // 2026-11-30 QA 3: 예전엔 받아 둔 일정이 없으면 줄을 숨겨, 첫 로딩에 그 주 만들기가 실패하면 홈은 할 일을 그리는데 맨 아래 줄만 새로고침 전까지 안 보였다
  const weekItems = (s: WeeklySchedule | null): RestItem[] => {
    if (s) return s.items as RestItem[]
    const w = week.value; const pl = plan.value
    return w && pl ? (generateItemsForWeek(pl, pl.timeline, w.weekStart, w.weekEnd) as RestItem[]) : []
  }
  const planFor = (s: WeeklySchedule | null) => {
    const w = week.value; const pl = plan.value
    if (!w || !pl) return null
    return restPlan({
      items: weekItems(s), today: todayKey.value, weekEnd: w.weekEnd, planEnd: pl.endDate,
      exists, isDone: (it) => board.itemDone(it as WeeklyScheduleItem, todayKey.value), projectOf: projectFacts,
    })
  }
  // 오늘 쉬어 가면 — 시트 줄·저장할 칸
  const preview = computed(() => planFor(schedule.value))

  // 맨 아래 줄 — offer: '오늘 하루는 쉴래요' / used: '이번 주 쉬어 가기를 모두 썼어요 · 일정 조정하기' / null: 안 보임
  const footer = computed<'offer' | 'used' | null>(() => {
    if (phase.value !== 'running' || !week.value || board.restToday.value) return null
    if (!preview.value?.rows.length) return null   // 오늘 남은 칸이 없다
    return used.value >= REST_PER_WEEK ? 'used' : 'offer'
  })

  const nameOf = (type: 'project' | 'routine', id: string) => (type === 'project' ? board.projectOf(id)?.name : board.routineOf(id)?.name) ?? ''
  const typeOf = (type: 'project' | 'routine', id: string): RestLine['type'] => (type === 'routine' ? 'routine' : board.projectOf(id)?.period ? 'period' : 'project')
  // 칩 — 홈 '오늘 할 일'과 같은 그림·색(프로젝트=분류 색, 루틴=파랑, 과정=노랑)
  const chipOf = (type: 'project' | 'routine', id: string): Pick<RestLine, 'icon' | 'chip'> => {
    if (type === 'routine') return { icon: 'ui-repeat', chip: { color: ROUTINE_COLOR, background: ROUTINE_TINT } }
    const p = board.projectOf(id)
    if (p?.period) return { icon: 'kind-period', chip: { color: '#8A5A00', background: '#FFF4D6' } }
    const c = categoryColor(p?.category)
    return { icon: (p && methodIcon(p.method)) || 'ui-target', chip: { color: c, background: `color-mix(in srgb, ${c} 14%, white)` } }
  }

  /** 시트의 줄 — 이름(+ '내일은 이미 있어요') + '토요일에 해요' + 둘째 줄 '옮기면 토요일 할 일 3개' */
  const sheetLines = computed<RestLine[]>(() => (preview.value?.rows ?? []).map((r) => ({
    key: `${r.item.itemType}:${r.item.itemId}`, type: typeOf(r.item.itemType, r.item.itemId), id: r.item.itemId,
    name: nameOf(r.item.itemType, r.item.itemId), label: restRowLabel(r, todayKey.value), sub: restDayCountLabel(r, todayKey.value),
    passed: restPassedLabel(r, todayKey.value), skip: r.kind === 'skip', why: r.why, exam: r.exam,
    ...chipOf(r.item.itemType, r.item.itemId),
  })))
  /** 목록 아래 한 줄씩 — 시험 걸음·과정 칸이 있을 때만(진로상담 ◇B) */
  const sheetNotes = computed(() => restNotes(sheetLines.value))
  /** 시트 맨 위 시험 줄(⚑10) */
  const exam = computed(() => {
    const pl = plan.value
    return pl ? nearExam(pl.projects.map((p) => ({ name: p.name, date: examDateOf(p) })), todayKey.value) : null
  })
  /**
   * 연속 달성이 그대로인가 — 끝낸 칸이 없으면 그날 칸이 모두 빠져 건너뛴다('11일 그대로').
   * 끝낸 칸이 있으면(일부 하고 쉼) 오늘이 '다 한 날'이 되지만 숫자는 쓰지 않고 '끊기지 않아요'(2026-11-30 LHT-057 ⚑12 · 원칙 3)
   */
  const streakSame = computed(() => (preview.value?.kept ?? 0) === 0)
  const nth = computed(() => used.value + 1)

  /** 쉬어 가는 날 카드의 줄 — '수요일로 옮겼어요' · '오늘은 건너뛰어요' */
  const cardLines = computed<RestLine[]>(() => {
    const day = restDays.value.find((r) => r.date === todayKey.value)
    if (!day) return []
    return [
      ...day.moved.map((m) => ({ type: 'project' as const, id: m.itemId, kind: 'move' as const, to: m.to, why: undefined as RestWhy | undefined })),
      ...day.skipped.map((s) => ({ type: s.itemType, id: s.itemId, kind: 'skip' as const, to: undefined, why: s.why })),
    ].filter((x) => exists({ itemType: x.type, itemId: x.id })).map((x) => {
      const exam = x.type === 'project' && !!examDateOf(board.projectOf(x.id)!)
      return {
        key: `${x.type}:${x.id}`, type: typeOf(x.type, x.id), id: x.id, name: nameOf(x.type, x.id),
        label: restDoneLabel(x.kind, x.to, todayKey.value, x.why, exam), sub: '', passed: '', skip: x.kind === 'skip', why: x.why, exam,
        ...chipOf(x.type, x.id),
      }
    })
  })
  const cardNotes = computed(() => restNotes(cardLines.value))

  function keep(saved: WeeklySchedule) {
    board.schedules.value = board.schedules.value.some((x) => x.weekStart === saved.weekStart)
      ? board.schedules.value.map((x) => (x.weekStart === saved.weekStart ? saved : x))
      : [saved, ...board.schedules.value]
    ws.replaceCached(saved)
  }

  /** 쉬어 가기 저장 — 칸과 쉬어 간 날을 한 번에. 실패하면 false(부르는 쪽이 알림) */
  async function restNow(): Promise<boolean> {
    const w = week.value; const pl = plan.value
    if (!w || !pl) return false
    // 그 주를 아직 못 받았으면 지금 받는다(없으면 계획 배치로 만든다) — 칸 id 가 달라지므로 받은 일정으로 다시 계산한다
    let s = schedule.value
    if (!s) {
      s = await ws.ensureWeekSchedule(pl.planId, pl, pl.timeline, w.weekStart, w.weekEnd).catch(() => null)
      if (!s) return false
      keep(s)
      if (isRestDay(restDaysOf(s), todayKey.value)) return true   // 다른 기기에서 이미 쉬어 갔다
    }
    const days = restDaysOf(s)
    const p = planFor(s)
    if (!p || days.length >= REST_PER_WEEK || !p.rows.length) return false
    const saved = await ws.updateSchedule(pl.planId, s.weekStart, { items: p.items as WeeklyScheduleItem[], restDays: withRestDay(days, p.day) })
    if (!saved) return false
    keep(saved)
    // 오늘 멈춘 집중이 있는 프로젝트를 옮겼으면 — 그 기기의 집중 기록에 옮겨 간 날(from). 이어서 끝내면 저장할 때 그 칸을 오늘로 되돌린다(미리 하기 저장 길)
    for (const m of p.day.moved) {
      const k = sessionKey(todayKey.value, 'project', m.itemId)
      const fs = board.focus.get(k)
      if (fs) board.focus.put(k, { ...fs, from: m.to })
    }
    return true
  }

  /** 쉬기 취소(그날 안에만) — 횟수도 돌아온다 */
  async function undoToday(): Promise<boolean> {
    const s = schedule.value; const pl = plan.value
    if (!s || !pl) return false
    const r = undoRest({
      items: s.items as RestItem[], restDays: restDays.value, today: todayKey.value, exists,
      isDoneOn: (it, date) => (it.itemType === 'project' ? board.isProjectDone(it.itemId, date) : board.isRoutineDone(it.itemId, date)),
      newId: uid,
    })
    if (!r) return false
    const saved = await ws.updateSchedule(pl.planId, s.weekStart, { items: r.items as WeeklyScheduleItem[], restDays: r.restDays })
    if (!saved) return false
    keep(saved)
    for (const it of r.items.filter((x) => x.date === todayKey.value && x.itemType === 'project')) {
      const k = sessionKey(todayKey.value, 'project', it.itemId)
      const fs = board.focus.get(k)
      if (fs?.from) { const { from: _f, ...rest } = fs; void _f; board.focus.put(k, rest) }
    }
    return true
  }

  return { used, footer, sheetLines, sheetNotes, exam, streakSame, nth, cardLines, cardNotes, restNow, undoToday, restToday: board.restToday }
}

// ── 주간결산(4-1 ④⑤) — 요일 줄의 쉬어 간 날 · 한 줄 · '쉬어 간 날 빼고' · 지나간 날 바꾸기 · 통계 칸 ──
type ReviewDay = { key: string; planned: number; done: number; state: string }
export function useRestReview(board: Board, range: Ref<{ weekStart: string; weekEnd: string } | null>, days: Ref<ReviewDay[]>) {
  const ws = useWeeklySchedule()
  const schedule = computed<WeeklySchedule | null>(() => {
    const r = range.value
    return r ? board.schedules.value.find((s) => s.weekStart === r.weekStart) ?? null : null
  })
  const restDays = computed(() => restDaysOf(schedule.value))
  const dates = computed(() => restDays.value.map((r) => r.date))
  /** 요일 줄 — 쉬어 간 날이고 남은 칸이 없으면 'off'(파란 바탕 + 찻잔) */
  const isOff = (d: ReviewDay) => isRestDay(restDays.value, d.key) && d.done >= d.planned
  /** '월요일은 쉬어 갔어요' */
  const line = computed(() => restLine(dates.value))
  /** 큰 숫자 옆 '쉬어 간 날 빼고'(E) — 그 주에 쉬어 간 날이 하나라도 있으면 */
  const excluded = computed(() => restDays.value.length > 0)
  /** 지나간 날 바꾸기 후보(⚑9) — 쉬어 가기가 남았을 때만 */
  const lateDays = computed(() => (schedule.value && restLeft(restDays.value) > 0 ? lateCandidates(days.value, restDays.value, board.todayKey.value) : []))
  const left = computed(() => restLeft(restDays.value))
  const used = computed(() => restDays.value.length)

  const projectFacts = (id: string): RestProject | undefined => { const p = board.projectOf(id); return p ? { period: !!p.period } : undefined }
  const exists = (it: Pick<RestItem, 'itemType' | 'itemId'>) => (it.itemType === 'project' ? !!board.projectOf(it.itemId) : !!board.routineOf(it.itemId))
  /** 그날 못 한 칸 수(시트 '할 일 3개') */
  const leftOn = (key: string) => { const d = days.value.find((x) => x.key === key); return d ? Math.max(0, d.planned - d.done) : 0 }

  /** 고른 지난 날을 쉬어 간 날로 — 옮기지 않고 그날 못 한 칸을 모두 건너뛴다(late). 같은 한 주 2번 안에서 */
  async function saveLate(keys: string[]): Promise<boolean> {
    const s = schedule.value; const r = range.value; const pl = board.plan.value
    const pick = [...new Set(keys)].filter((k) => lateDays.value.includes(k)).sort().slice(0, left.value)
    if (!s || !r || !pl || !pick.length) return false
    let items = s.items as RestItem[]
    let list = restDays.value
    for (const k of pick) {
      const p = restPlan({ items, today: k, weekEnd: r.weekEnd, exists, isDone: (it) => board.itemDone(it as WeeklyScheduleItem, k), projectOf: projectFacts, late: true })
      items = p.items
      list = withRestDay(list, p.day)
    }
    const saved = await ws.updateSchedule(pl.planId, s.weekStart, { items: items as WeeklyScheduleItem[], restDays: list })
    if (!saved) return false
    board.schedules.value = board.schedules.value.map((x) => (x.weekStart === saved.weekStart ? saved : x))
    ws.replaceCached(saved)
    return true
  }

  /**
   * 옮긴 칸을 마쳤나(D1 · 데이터 평가 1) — 최종 to 날에 그 칸을 끝냄. 미리 하기로 당겨 끝낸 칸('ahead:<to>')도 마침.
   * 예전엔 쉰 날 뒤 ~ 주 끝에 그 프로젝트를 한 번이라도 끝내면 마침이라 원래 칸만 해도 세졌다
   */
  const movedDone = (itemId: string, to: string) =>
    board.isProjectDone(itemId, to)
    || (schedule.value?.items ?? []).some((x) => x.itemType === 'project' && x.itemId === itemId && aheadFromNote(x.note) === to && board.isProjectDone(itemId, x.date))
  /** 결산 통계 칸 5개 */
  const stats = computed(() => restStats(restDays.value, movedDone))
  /** '연속 달성은 이어졌어요'(◇H) — 지금 연속 달성이 그 주의 가장 이른 쉬어 간 날을 지나 이어졌을 때만 */
  const streakKept = computed(() => streakKeptThrough(board.streak.value, board.streakSince.value, dates.value))

  return { restDays, isOff, line, excluded, lateDays, left, used, leftOn, saveLate, stats, streakKept, movedDone }
}
