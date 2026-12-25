// '오늘 하루는 쉴래요'(2026-11-30 LHT-006 #107) — 홈 화면 연결. 계산은 lib/restDay.ts(시험 있음).
// 홈(CareerAchievementPage)에서 usePlanBoard 의 결과를 받아 쓴다 — 받아 둔 일정은 그 화면의 사본과 모듈 사본(하단 탭 배지)을 함께 고친다.
// 달성 화면은 진행 중인 계획만 읽는다(store.plan) — 편집 사본(draftPlan)은 읽지도 덮어쓰지도 않는다.
// '오늘 할 일 하나만 쉬기'(2026-11-30 LHT-057)도 같은 곳에서 — 칸·기록·받아 둔 일정·멈춘 집중을 하루 쉬기와 함께 다룬다(useRestDay().one).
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
  REST_PER_WEEK, nearExam, restDaysOf, restPlan, undoRest, withRestDay, restRowLabel, restDayCountLabel, restDayCountsLabel, restDoneLabel, restPassedLabel, restNotes,
  isRestDay, lateCandidates, restLeft, restLine, restStats, streakKeptThrough, restLimitLabel, restNthLabel,
  REST_ITEMS_PER_WEEK, restItemsOf, restOnesOn, restOnePlan, withRestOne, undoRestOne, chainOnes, restOneStats, restOneResult, restRecs, finalTo, dowOfKey,
  type RestItem, type RestProject, type RestWhy, type RestOne,
} from '../lib/restDay'
import { aheadFromNote } from '../lib/pullAhead'
import { REST_COPY } from '../lib/restCopy'
import { reviewState } from './useReviewState'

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
  const restItems = computed(() => restItemsOf(schedule.value))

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

  /** 시트의 줄 — 이름(+ '내일은 이미 있어요') + '토요일에 해요'. 옮긴 날의 할 일 수는 목록 아래 한 번(sheetCounts — LHT-057 QA) */
  const sheetLines = computed<RestLine[]>(() => (preview.value?.rows ?? []).map((r) => ({
    key: `${r.item.itemType}:${r.item.itemId}`, type: typeOf(r.item.itemType, r.item.itemId), id: r.item.itemId,
    name: nameOf(r.item.itemType, r.item.itemId), label: restRowLabel(r, todayKey.value), sub: '',
    passed: restPassedLabel(r, todayKey.value), skip: r.kind === 'skip', why: r.why, exam: r.exam,
    ...chipOf(r.item.itemType, r.item.itemId),
  })))
  /** 목록 아래 한 줄 — '옮기면 내일 할 일 4개 · 수요일 3개'(옮기는 줄이 없으면 '') */
  const sheetCounts = computed(() => restDayCountsLabel(preview.value?.rows ?? [], todayKey.value))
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
  // 그날 앞서 하나 쉰 할 일(LHT-057)도 함께 — 그 줄에는 따로 취소를 두지 않고, 카드의 '쉬기 취소'가 하루 쉬기를 먼저 되돌린다
  const cardLines = computed<RestLine[]>(() => {
    const day = restDays.value.find((r) => r.date === todayKey.value)
    if (!day) return []
    return [
      ...restOnesOn(restItems.value, todayKey.value).map((o) => ({ type: o.itemType, id: o.itemId, kind: (o.to ? 'move' : 'skip') as 'move' | 'skip', to: o.to, why: o.why as RestWhy | undefined })),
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
    // 앞서 하나 쉬기로 오늘로 옮겨 온 칸을 또 옮기면 그 기록의 to 도 새 자리로(LHT-057 — 두 목록을 함께 따라간다)
    const ones = restItemsOf(s)
    const chained = chainOnes(ones, todayKey.value, p.day.moved)
    const saved = await ws.updateSchedule(pl.planId, s.weekStart, {
      items: p.items as WeeklyScheduleItem[], restDays: withRestDay(days, p.day), ...(chained !== ones ? { restItems: chained } : {}),
    })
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
      items: s.items as RestItem[], restDays: restDays.value, restItems: restItems.value, today: todayKey.value, exists,
      isDoneOn, newId: uid,
    })
    if (!r) return false
    const onesChanged = r.restItems.some((x, i) => x !== restItems.value[i])
    const saved = await ws.updateSchedule(pl.planId, s.weekStart, { items: r.items as WeeklyScheduleItem[], restDays: r.restDays, ...(onesChanged ? { restItems: r.restItems } : {}) })
    if (!saved) return false
    keep(saved)
    for (const it of r.items.filter((x) => x.date === todayKey.value && x.itemType === 'project')) {
      const k = sessionKey(todayKey.value, 'project', it.itemId)
      const fs = board.focus.get(k)
      if (fs?.from) { const { from: _f, ...rest } = fs; void _f; board.focus.put(k, rest) }
    }
    return true
  }

  const isDoneOn = (it: Pick<RestItem, 'itemType' | 'itemId'>, date: string) =>
    (it.itemType === 'project' ? board.isProjectDone(it.itemId, date) : board.isRoutineDone(it.itemId, date))
  /** 그 주를 아직 못 받았으면 지금 받는다(없으면 계획 배치로 만든다) */
  async function ensureSchedule(): Promise<WeeklySchedule | null> {
    const w = week.value; const pl = plan.value
    if (!w || !pl) return null
    if (schedule.value) return schedule.value
    const s = await ws.ensureWeekSchedule(pl.planId, pl, pl.timeline, w.weekStart, w.weekEnd).catch(() => null)
    if (s) keep(s)
    return s
  }
  const putFrom = (fsKey: string, from: string | null) => {
    const fs = board.focus.get(fsKey)
    if (!fs) return
    if (from) board.focus.put(fsKey, { ...fs, from })
    else if (fs.from) { const { from: _f, ...rest } = fs; void _f; board.focus.put(fsKey, rest) }
  }

  // ── 할 일 하나만 쉬기(2026-11-30 LHT-057 — 인계서 4-1·4-2) ──
  const onePlanFor = (s: WeeklySchedule | null, target: { itemType: 'project' | 'routine'; itemId: string }) => {
    const w = week.value; const pl = plan.value
    if (!w || !pl) return null
    return restOnePlan({ items: weekItems(s), target, today: todayKey.value, weekEnd: w.weekEnd, planEnd: pl.endDate, exists, projectOf: projectFacts })
  }
  const typeKey = (t: 'project' | 'routine' | 'period') => (t === 'routine' ? 'routine' : 'project') as 'project' | 'routine'
  /** 결산을 마친 주는 '쉬기 취소'를 숨긴다(인계서 2장) */
  const weekReviewed = computed(() => {
    const w = week.value; const pl = plan.value
    return !!(w && pl && reviewState(pl.planId, w.weekStart).done.value)
  })
  /** 메뉴에 그릴 것(4-1 ②). state: ok · used(할 일 2개를 다 씀) · day(남은 칸이 그것 하나뿐이고 끝낸 칸 0 — 하루 쉬기로 잇는다 ⚑6) · dayUsed(그때 하루 쉬기도 다 씀) */
  function menuOf(row: { type: 'project' | 'routine' | 'period'; id: string }) {
    const target = { itemType: typeKey(row.type), itemId: row.id }
    const p = onePlanFor(schedule.value, target)
    if (!p || phase.value !== 'running' || board.restToday.value) return null
    const rows = preview.value?.rows ?? []
    const only = rows.length === 1 && streakSame.value && rows[0]!.item.itemType === target.itemType && rows[0]!.item.itemId === target.itemId
    const state: 'ok' | 'used' | 'day' | 'dayUsed' = only ? (used.value >= REST_PER_WEEK ? 'dayUsed' : 'day') : restItems.value.length >= REST_ITEMS_PER_WEEK ? 'used' : 'ok'
    const r = p.row
    const projectExam = target.itemType === 'project' ? examDateOf(board.projectOf(target.itemId)!) : ''
    const remain = rows.some((x) => !(x.item.itemType === target.itemType && x.item.itemId === target.itemId))
    return {
      state,
      label: restRowLabel(r, todayKey.value),
      sub: restDayCountLabel(r, todayKey.value),
      passed: restPassedLabel(r, todayKey.value),
      skip: r.kind === 'skip',
      exam: projectExam ? nearExam([{ name: board.projectOf(target.itemId)!.name, date: projectExam }], todayKey.value) : null,
      notes: restNotes([r]),
      // 안도 줄(⚑12) — 숫자는 쓰지 않는다. 연속 달성 0이면 숨김
      streak: board.streak.value > 0
        ? (remain ? { left: REST_COPY.oneStreakLeftRemain, right: REST_COPY.oneStreakRightRemain } : { left: REST_COPY.oneStreakLeftNone, right: REST_COPY.streakKept })
        : null,
      // 횟수 — 하루 쉬기로 이어지는 때는 하루 쉬기의 횟수
      limit: state === 'day' || state === 'dayUsed'
        ? { left: restLimitLabel(), right: restNthLabel(used.value + 1) }
        : { left: REST_COPY.oneLimit, right: REST_COPY.oneNth(restItems.value.length + 1) },
    }
  }

  /** 쉬어 가기 저장 — 칸과 기록을 한 번에. 실패하면 false */
  async function restOne(row: { type: 'project' | 'routine' | 'period'; id: string }): Promise<boolean> {
    const pl = plan.value
    if (!pl) return false
    const target = { itemType: typeKey(row.type), itemId: row.id }
    const fresh = !schedule.value
    const s = await ensureSchedule()
    if (!s) return false
    const ones = restItemsOf(s)
    if (fresh && restOnesOn(ones, todayKey.value).some((o) => o.itemType === target.itemType && o.itemId === target.itemId)) return true   // 다른 기기에서 이미
    if (ones.length >= REST_ITEMS_PER_WEEK || isRestDay(restDaysOf(s), todayKey.value)) return false
    const p = onePlanFor(s, target)
    if (!p) return false
    const days = restDaysOf(s)
    const next = withRestOne(days, ones, p.one)
    const saved = await ws.updateSchedule(pl.planId, s.weekStart, {
      items: p.items as WeeklyScheduleItem[], restItems: next.restItems, ...(next.restDays !== days ? { restDays: next.restDays } : {}),
    })
    if (!saved) return false
    keep(saved)
    // 멈춰 둔 집중이 있는 프로젝트를 옮겼으면 그 기기의 집중 기록에 옮겨 간 날(from) — 이어서 끝내면 그 칸을 오늘로 되돌린다(미리 하기 저장 길)
    if (p.one.to) putFrom(sessionKey(todayKey.value, 'project', p.one.itemId), p.one.to)
    return true
  }

  /** 쉬기 취소(그날 안에만, 결산 전) — 횟수도 돌아온다 */
  async function undoOne(one: RestOne): Promise<boolean> {
    const s = schedule.value; const pl = plan.value
    if (!s || !pl || one.date !== todayKey.value || weekReviewed.value) return false
    const ones = restItemsOf(s)
    if (!ones.some((o) => o.date === one.date && o.itemType === one.itemType && o.itemId === one.itemId)) return false
    const days = restDaysOf(s)
    const r = undoRestOne({ items: s.items as RestItem[], restDays: days, restItems: ones, one, exists, isDoneOn, newId: uid })
    const saved = await ws.updateSchedule(pl.planId, s.weekStart, {
      items: r.items as WeeklyScheduleItem[], restItems: r.restItems, ...(r.restDays !== days ? { restDays: r.restDays } : {}),
    })
    if (!saved) return false
    keep(saved)
    if (one.itemType === 'project') putFrom(sessionKey(todayKey.value, 'project', one.itemId), null)
    return true
  }

  /**
   * 정리 — 오늘 쉬기로 한 진도 칸을 오늘 끝냈으면(멈춘 집중을 이어서 끝내 미리 하기 저장 길이 그 칸을 오늘로 되돌림) 그 기록을 지운다.
   * 쉬지 않고 한 것이므로(인계서 4-2). 서버 restItemsUndone 에 함께 세진다(정의 — 서버 모델 주석)
   */
  async function tidyOnes(): Promise<void> {
    const s = schedule.value; const pl = plan.value
    if (!s || !pl) return
    const ones = restItemsOf(s)
    // 그 일의 칸이 오늘로 돌아와 있을 때만 — 다른 기기에서 쉬어 옮긴 뒤(칸은 다른 날에 'rest:<오늘>'로 남음) 이 기기에서 멈춘 집중을 이어서 끝내도
    // 쉬기 기록은 그대로 둔다. 지우면 횟수가 돌아오고 옮겨 간 칸이 한 번 더 남는다(서버 noteMismatch)
    const items = s.items ?? []
    const stale = ones.filter((o) => o.date === todayKey.value && o.itemType === 'project' && board.isProjectDone(o.itemId, todayKey.value)
      && items.some((x) => x.itemType === 'project' && x.itemId === o.itemId && x.date === todayKey.value))
    if (!stale.length) return
    const saved = await ws.updateSchedule(pl.planId, s.weekStart, { restItems: ones.filter((o) => !stale.includes(o)) })
    if (saved) keep(saved)
  }

  /** 홈 '쉬어 가는 할 일' 묶음의 줄(오늘 기록만 — 하루가 바뀌면 보이지 않는다) */
  const restedLines = computed(() => restOnesOn(restItems.value, todayKey.value)
    .filter((o) => exists(o))
    .map((o) => {
      const exam = o.itemType === 'project' && !!examDateOf(board.projectOf(o.itemId)!)
      return {
        key: `one:${o.itemType}:${o.itemId}`, one: o, type: typeOf(o.itemType, o.itemId), id: o.itemId, name: nameOf(o.itemType, o.itemId),
        label: restDoneLabel(o.to ? 'move' : 'skip', o.to, todayKey.value, o.why as RestWhy | undefined, exam), skip: !o.to,
        ...chipOf(o.itemType, o.itemId),
      }
    }))

  const one = { menuOf, restOne, undoOne, tidyOnes, restedLines, weekReviewed, used: computed(() => restItems.value.length) }

  return { used, footer, sheetLines, sheetCounts, sheetNotes, exam, streakSame, nth, cardLines, cardNotes, restNow, undoToday, restToday: board.restToday, one }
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
  const restItems = computed(() => restItemsOf(schedule.value))
  const dates = computed(() => restDays.value.map((r) => r.date))
  /** 요일 줄 — 쉬어 간 날이고 남은 칸이 없으면 'off'(파란 바탕 + 찻잔) */
  const isOff = (d: ReviewDay) => isRestDay(restDays.value, d.key) && d.done >= d.planned
  /** '월요일은 쉬어 갔어요' */
  const line = computed(() => restLine(dates.value))
  /**
   * 큰 숫자 옆 표시(E · LHT-057 4-2) — 하루 쉬기가 있는 주 또는 건너뛴 할 일이 하나라도 있는 주.
   * '쉬어 간 날 빼고' · '쉬어 간 할 일 빼고' · '쉬어 간 날·할 일 빼고'. 없으면 ''
   */
  const excluded = computed(() => REST_COPY.excluded(restDays.value.length > 0, restItems.value.some((r) => !r.to)))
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
  const movedDoneOn = (itemId: string, to: string): string | null => {
    if (board.isProjectDone(itemId, to)) return to
    const a = (schedule.value?.items ?? []).find((x) => x.itemType === 'project' && x.itemId === itemId && aheadFromNote(x.note) === to && board.isProjectDone(itemId, x.date))
    return a ? a.date : null
  }
  const movedDone = (itemId: string, to: string) => movedDoneOn(itemId, to) !== null
  /** 결산 통계 칸 5개 + 쉬어 간 할 일 칸 3개(LHT-057) */
  const stats = computed(() => ({ ...restStats(restDays.value, movedDone, restItems.value), ...restOneStats(restDays.value, restItems.value, movedDone) }))
  /**
   * '연속 달성은 이어졌어요'(◇H) — 지금 연속 달성이 그 주의 가장 이른 쉬어 간 날(하루·할 일 하나)을 지나 이어졌을 때만.
   * 한 주에 한 번만 쓴다(D7): 하루 쉬기가 있으면 요일 줄 아래 한 줄 뒤에, 할 일 하나 쉬기만 있으면 묶음 맨 아래에
   */
  const streakKept = computed(() => streakKeptThrough(board.streak.value, board.streakSince.value, [...dates.value, ...restItems.value.map((r) => r.date)]))

  /** 결산 '쉬어 간 할 일' 묶음(⚑7) — 오래된 날부터. 계획에서 빠진 일은 빼고 그린다. 이름·쉰 요일·결과만(법률 조건) */
  const recs = computed(() => restRecs(restDays.value, restItems.value))
  const oneLines = computed(() => [...restItems.value]
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter((o) => exists(o))
    .map((o) => {
      const final = o.to ? finalTo(recs.value, o.itemId, o.to) : null
      const doneOn = final ? movedDoneOn(o.itemId, final) : null
      const res = restOneResult({ one: o, final, done: doneOn !== null, doneOn: doneOn ?? undefined, today: board.todayKey.value, period: o.itemType === 'project' && !!board.projectOf(o.itemId)?.period })
      const p = o.itemType === 'project' ? board.projectOf(o.itemId) : undefined
      const r = o.itemType === 'routine' ? board.routineOf(o.itemId) : undefined
      const chip = o.itemType === 'routine' ? { icon: 'ui-repeat', chip: { color: ROUTINE_COLOR, background: ROUTINE_TINT } }
        : p?.period ? { icon: 'kind-period', chip: { color: '#8A5A00', background: '#FFF4D6' } }
          : (() => { const c = categoryColor(p?.category); return { icon: (p && methodIcon(p.method)) || 'ui-target', chip: { color: c, background: `color-mix(in srgb, ${c} 14%, white)` } } })()
      const text = res.kind === 'did' ? REST_COPY.oneDid(res.dow) : res.kind === 'moved' ? REST_COPY.oneMovedTo(res.dow) : res.period ? REST_COPY.onePeriodSkipped : REST_COPY.oneSkipped
      return { key: `${o.date}:${o.itemType}:${o.itemId}`, name: p?.name ?? r?.name ?? '', from: REST_COPY.oneReviewFrom(dowOfKey(o.date)), text, missed: res.missed, kind: res.kind, ...chip }
    }))

  return { restDays, isOff, line, excluded, lateDays, left, used, leftOn, saveLate, stats, streakKept, movedDone, movedDoneOn, oneLines }
}
