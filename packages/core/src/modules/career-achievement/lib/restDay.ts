// '오늘 하루는 쉴래요'(2026-11-30 LHT-006 #107 — 인계서 workspace reviews/2026-11-30-rest-day-handoff.md, 시안 -plan-v3.html).
// 화면과 무관한 계산만 여기(시험: __tests__/restDay.spec.ts). 화면 연결은 composables/useRestDay.ts · useWeekReview.
//
// 규칙
// - 남은 칸만 다룬다. 끝낸 칸은 그대로 두고 그 수를 kept 에 적는다
// - 진도 프로젝트 칸 → 내일부터 이번 주 마지막 날까지 가운데 그 프로젝트 칸이 없는 가장 가까운 날로 옮긴다(note 'rest:<쉬어 간 날>', 목록 맨 뒤로)
//   · 예상 완료일·날짜로 정한 마감일·시험일 뒤로는 옮기지 않는다(why 'deadline'), 자리가 없으면 건너뛴다(why 'full')
//   · 같은 날 같은 프로젝트의 완료 기록은 하나뿐이라(서버 AchievementRecord 유일 색인) 이미 그 프로젝트가 있는 날로는 못 옮긴다
// - 루틴·과정 칸 → 옮기지 않고 그날 칸만 뺀다(why 'routine' · 'period')
// - 계획에서 빠진 일(지운 프로젝트·루틴)의 칸은 오늘 할 일 수에 들지 않는다 — 그날 칸에서 조용히 뺀다(연속 달성이 할 수 없는 칸으로 끊기지 않게)
// - 한 주 REST_PER_WEEK 번(오늘 쉬기와 지나간 날 바꾸기를 합쳐서). 횟수는 앱이 본다(서버는 모양만)
// - 이번 주 목표·예상 완료일의 계산은 고치지 않는다 — 칸을 옮기고 비우는 것만으로 따라온다
// - 연속 달성(2026-11-30 LHT-057 ⚑11): 지난 날을 셀 때 쉬어 가기로 옮겨 온 칸('rest:')은 그날 끝냈을 때만 센다(streakItems).
//   원칙 2 — 쉰 칸은 빼고 그날을 본다. 남은 칸이 없는 날은 건너뛴다(D2)
// 법률 조건(2026-11-30): 화면 글에 건강을 떠올리게 하는 말을 쓰지 않는다 · 쉰 횟수로 상태를 짐작하는 글을 만들지 않는다

export const REST_PER_WEEK = 2   // ⚑7 · ⚑12
export const EXAM_NEAR_DAYS = 7  // ⚑10 — 오늘부터 7일 안의 시험만 시트에 한 줄
const REST_PREFIX = 'rest:'
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const DOW = ['일', '월', '화', '수', '목', '금', '토']

export type RestWhy = 'routine' | 'period' | 'full' | 'deadline' | 'late'
export interface RestItem { id: string; itemType: 'project' | 'routine'; itemId: string; date: string; note?: string; curriculumWeek?: number | null }
export interface RestMoved { itemId: string; to: string }
export interface RestSkipped { itemType: 'project' | 'routine'; itemId: string; curriculumWeek?: number | null; why: RestWhy }
export interface RestDay { date: string; moved: RestMoved[]; skipped: RestSkipped[]; kept: number; late?: boolean }
/** 옮기기 판단에 쓰는 프로젝트 칸 — 과정인가, 날짜로 정한 마감일, 시험일 */
export interface RestProject { period?: boolean; dateEnd?: string | null; dateStart?: string | null; examDate?: string | null }

/** 옮긴 칸의 표시 */
export const restNote = (restDate: string) => `${REST_PREFIX}${restDate}`
/** 쉬어 간 날에서 옮겨 온 칸이면 그 날, 아니면 null */
export const restFromNote = (note?: string | null): string | null => {
  if (!note || !note.startsWith(REST_PREFIX)) return null
  const d = note.slice(REST_PREFIX.length)
  return DATE_RE.test(d) ? d : null
}

export const addDaysKey = (key: string, n: number): string => {
  const [y, m, d] = key.split('-').map(Number)
  const t = new Date(y!, m! - 1, d! + n)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}
export const dowOfKey = (key: string): string => { const [y, m, d] = key.split('-').map(Number); return DOW[new Date(y!, m! - 1, d!).getDay()]! }

// ── 그 주의 쉬어 간 날 ──
export const restDaysOf = (s?: { restDays?: RestDay[] | null } | null): RestDay[] => (s && Array.isArray(s.restDays) ? s.restDays : [])
export const isRestDay = (days: RestDay[], date: string) => days.some((r) => r.date === date)
export const restLeft = (days: RestDay[]) => Math.max(0, REST_PER_WEEK - days.length)

// ── 오늘 쉬기 ──
// passed = 그 프로젝트가 이미 있어 지나친 날(QA 4 '왜 토요일?') · exam = 시험일이 있는 걸음(진로상담 ◇B)
export interface RestRow { item: RestItem; kind: 'move' | 'skip'; to?: string; why?: RestWhy; dayCount?: number; passed?: string[]; exam?: boolean }
export interface RestPlan { rows: RestRow[]; kept: number; items: RestItem[]; day: RestDay }

/** 내일부터 그 주 마지막 날까지 */
const daysAfter = (today: string, weekEnd: string): string[] => {
  const days: string[] = []
  for (let d = addDaysKey(today, 1); d <= weekEnd && days.length < 14; d = addDaysKey(d, 1)) days.push(d)
  return days
}
type Place = { kind: 'skip'; why: RestWhy; exam?: boolean } | { kind: 'move'; to: string; passed: string[] }
/**
 * 칸 하나를 놓는 규칙 — 하루 쉬기(restPlan)와 할 일 하나 쉬기(restOnePlan)가 함께 쓴다(2026-11-30 LHT-057 · 인계서 4-2).
 * next = 그 칸을 뺀 그 주 칸(이미 옮긴 칸 포함). 진도 칸은 그 프로젝트가 없는 가장 가까운 날로, 루틴·과정은 건너뛴다
 */
function placeOne(it: RestItem, next: RestItem[], days: string[], planEnd: string | null | undefined, projectOf: (id: string) => RestProject | undefined, late?: boolean): Place {
  if (it.itemType === 'routine') return { kind: 'skip', why: 'routine' }
  const p = projectOf(it.itemId) ?? {}
  if (p.period) return { kind: 'skip', why: 'period' }
  if (late) return { kind: 'skip', why: 'late' }   // 지나간 날의 진도 칸 — 옮기지 않는다(◇D: 'late')
  const limit = [planEnd, p.dateEnd, p.examDate].filter((x): x is string => !!x && DATE_RE.test(x)).sort()[0] ?? null
  const open = days.filter((d) => !limit || d <= limit)
  const to = open.find((d) => !next.some((x) => x.itemType === 'project' && x.itemId === it.itemId && x.date === d))
  if (!to) {
    const why: RestWhy = days.length && !open.length ? 'deadline' : 'full'
    return { kind: 'skip', why, ...(why === 'deadline' && p.examDate ? { exam: true } : {}) }
  }
  return { kind: 'move', to, passed: open.slice(0, open.indexOf(to)) }
}

/**
 * 오늘 쉬어 가면 — 시트의 줄(rows)과 저장할 칸 목록(items)·쉬어 간 날 항목(day).
 * items 는 그 주의 칸 전부. exists 는 계획에 아직 있는 일인가(오늘 할 일 수와 같은 셈), isDone 은 그 칸을 그날 끝냈나
 */
export function restPlan(o: {
  items: RestItem[]
  today: string
  weekEnd: string
  planEnd?: string | null
  exists: (it: RestItem) => boolean
  isDone: (it: RestItem) => boolean
  projectOf: (id: string) => RestProject | undefined
  /** 지나간 날 바꾸기 — 옮기지 않고 모두 건너뛴다(⚑9) */
  late?: boolean
}): RestPlan {
  const todayItems = o.items.filter((it) => it.date === o.today)
  const live = todayItems.filter((it) => o.exists(it))
  const kept = live.filter((it) => o.isDone(it)).length
  const left = live.filter((it) => !o.isDone(it))
  const rows: RestRow[] = []
  const moved: RestMoved[] = []
  const skipped: RestSkipped[] = []
  // 오늘의 남은 칸·계획에 없는 칸을 빼고 시작한다 — 끝낸 칸만 오늘에 남는다
  const drop = new Set(todayItems.filter((it) => !o.exists(it) || !o.isDone(it)))
  let next = o.items.filter((it) => !drop.has(it))
  const days = daysAfter(o.today, o.weekEnd)
  for (const it of left) {
    const pl = placeOne(it, next, days, o.planEnd, o.projectOf, o.late)
    if (pl.kind === 'skip') {
      rows.push({ item: it, kind: 'skip', why: pl.why, ...(pl.exam ? { exam: true } : {}) })
      skipped.push({ itemType: it.itemType, itemId: it.itemId, ...(it.curriculumWeek != null ? { curriculumWeek: it.curriculumWeek } : {}), why: pl.why })
      continue
    }
    next = [...next, { ...it, date: pl.to, note: restNote(o.today) }]
    moved.push({ itemId: it.itemId, to: pl.to })
    rows.push({ item: it, kind: 'move', to: pl.to, passed: pl.passed })
  }
  // 그날 할 일 수(A) — 옮긴 뒤 그 날짜의 칸 수(계획에 있는 것만 — 홈의 '0/3'과 같은 수)
  for (const r of rows) if (r.kind === 'move') r.dayCount = next.filter((x) => x.date === r.to && o.exists(x)).length
  const day: RestDay = { date: o.today, moved, skipped, kept, ...(o.late ? { late: true } : {}) }
  return { rows, kept, items: next, day }
}

/**
 * 쉬어 간 날 항목을 그 주 목록에 넣는다(같은 날짜는 바꿔 끼움). 앞서 쉬어 간 날에서 오늘로 옮겨 왔던 칸을 또 옮겼으면
 * 앞 항목의 to 도 새 자리로 고친다(S2 '옮긴 칸 마침'을 따라가게)
 */
export function withRestDay(list: RestDay[], day: RestDay): RestDay[] {
  return [...chainDays(list.filter((r) => r.date !== day.date), day.date, day.moved), day].sort((a, b) => a.date.localeCompare(b.date))
}
/** 앞서 쉰 하루 쉬기 기록 가운데 date 로 옮겼던 칸을 또 옮겼으면 to 를 새 자리로 */
function chainDays(list: RestDay[], date: string, moved: RestMoved[]): RestDay[] {
  const chain = new Map(moved.map((m) => [m.itemId, m.to]))
  if (!chain.size) return list
  const out = list.map((r) => {
    if (r.date >= date) return r
    const fixed = r.moved.map((m) => (m.to === date && chain.has(m.itemId) ? { ...m, to: chain.get(m.itemId)! } : m))
    return fixed.some((m, i) => m !== r.moved[i]) ? { ...r, moved: fixed } : r
  })
  return out.some((r, i) => r !== list[i]) ? out : list   // 바뀐 게 없으면 같은 배열(부르는 쪽이 보낼지 정한다)
}
/**
 * 앞서 쉰 할 일 하나 쉬기 기록(restItems) 가운데 date 로 옮겼던 칸을 또 옮겼으면 to 를 새 자리로(LHT-057 — 두 목록을 함께 따라간다).
 * 하루 쉬기 저장 길(restNow)·하나 쉬기(withRestOne)가 부른다. 바뀐 게 없으면 같은 배열
 */
export function chainOnes(list: RestOne[], date: string, moved: RestMoved[]): RestOne[] {
  const chain = new Map(moved.map((m) => [m.itemId, m.to]))
  if (!chain.size) return list
  let changed = false
  const out = list.map((r) => {
    if (r.date >= date || r.itemType !== 'project' || r.to !== date || !chain.has(r.itemId)) return r
    changed = true
    return { ...r, to: chain.get(r.itemId)! }
  })
  return changed ? out : list
}

/**
 * 쉬기 취소(그날 안에만) — 옮긴 칸 가운데 아직 안 끝낸 것을 오늘로 되돌리고, 건너뛴 칸을 다시 넣고(계획에 아직 있는 것만),
 * 그날의 항목을 지운다. 되돌린 칸의 표시는 앞서 쉬어 간 날에서 온 칸이면 그 날, 아니면 비운다. 지울 항목이 없으면 null
 */
export function undoRest(o: {
  items: RestItem[]
  restDays: RestDay[]
  /** 할 일 하나 쉬기 기록(LHT-057) — 앞서 하나 쉬기로 오늘로 옮겨 온 칸도 따라간다 */
  restItems?: RestOne[]
  today: string
  exists: (it: Pick<RestItem, 'itemType' | 'itemId'>) => boolean
  isDoneOn: (it: Pick<RestItem, 'itemType' | 'itemId'>, date: string) => boolean
  newId: () => string
}): { items: RestItem[]; restDays: RestDay[]; restItems: RestOne[] } | null {
  const day = o.restDays.find((r) => r.date === o.today && !r.late)
  if (!day) return null
  const others = o.restDays.filter((r) => r !== day)
  const ones = o.restItems ?? []
  // 앞서 쉬어 간 날(하루·할 일 하나)에서 오늘로 옮겨 왔던 칸 — 되돌리면 그 표시로
  const cameFrom = (itemId: string) => {
    const hit = (to: string) => to === o.today || day.moved.some((x) => x.itemId === itemId && x.to === to)
    const dates = [
      ...others.filter((r) => r.date < o.today && r.moved.some((m) => m.itemId === itemId && hit(m.to))).map((r) => r.date),
      ...ones.filter((r) => r.date < o.today && r.itemType === 'project' && r.itemId === itemId && !!r.to && hit(r.to)).map((r) => r.date),
    ].sort()
    return dates[dates.length - 1] ?? null
  }
  const back = new Set<RestItem>()
  for (const m of day.moved) {
    const it = o.items.find((x) => x.itemType === 'project' && x.itemId === m.itemId && x.date === m.to && restFromNote(x.note) === o.today)
    if (it && !o.isDoneOn(it, m.to) && !o.items.some((x) => x.itemType === 'project' && x.itemId === m.itemId && x.date === o.today)) back.add(it)
  }
  let items = o.items.map((x) => {
    if (!back.has(x)) return x
    const from = cameFrom(x.itemId)
    return { ...x, date: o.today, note: from ? restNote(from) : '' }
  })
  for (const s of day.skipped) {
    if (!o.exists(s)) continue
    if (items.some((x) => x.itemType === s.itemType && x.itemId === s.itemId && x.date === o.today)) continue
    const from = s.itemType === 'project' ? cameFrom(s.itemId) : null
    items = [...items, { id: o.newId(), itemType: s.itemType, itemId: s.itemId, date: o.today, curriculumWeek: s.curriculumWeek ?? null, note: from ? restNote(from) : '' }]
  }
  // 앞 항목의 to 를 고쳐 두었으면(withRestDay) 오늘로 되돌린다
  const backIds = new Set([...back].map((x) => x.itemId))
  const restDays = others.map((r) => {
    if (r.date >= o.today) return r
    const fixed = r.moved.map((m) => (backIds.has(m.itemId) && day.moved.some((x) => x.itemId === m.itemId && x.to === m.to) ? { ...m, to: o.today } : m))
    return fixed.some((m, i) => m !== r.moved[i]) ? { ...r, moved: fixed } : r
  })
  const restItems = ones.map((r) => (r.date < o.today && r.itemType === 'project' && backIds.has(r.itemId) && day.moved.some((x) => x.itemId === r.itemId && x.to === r.to) ? { ...r, to: o.today } : r))
  return { items, restDays, restItems }
}

// ── 할 일 하나 쉬기(2026-11-30 LHT-057 — 인계서 workspace reviews/2026-11-30-skip-one-task-handoff.md 4-1·4-2) ──
// 칸 하나를 놓는 규칙은 하루 쉬기와 같다(placeOne). 기록은 주간 일정 restItems(하루 쉬기 restDays 와 따로 — 옛 앱은 restDays 를 모두 '하루 쉰 날'로 읽는다).
// 한 주 REST_ITEMS_PER_WEEK 개(하루 쉬기 2번과 따로 센다 — ⚑5·⚑13). 횟수는 앱이 본다(서버는 모양만)
export const REST_ITEMS_PER_WEEK = 2
export type RestOneWhy = 'routine' | 'period' | 'full' | 'deadline'
/** 쉬어 간 할 일 기록 하나(서버 WeeklySchedule.restItems — 누른 시각은 서버만 갖고 내려오지 않는다) */
export interface RestOne { date: string; itemType: 'project' | 'routine'; itemId: string; curriculumWeek?: number | null; to?: string; why?: RestOneWhy }
export const restItemsOf = (s?: { restItems?: RestOne[] | null } | null): RestOne[] => (s && Array.isArray(s.restItems) ? s.restItems : [])
export const restOnesOn = (list: RestOne[], date: string) => list.filter((r) => r.date === date)
export const restOneLeft = (list: RestOne[]) => Math.max(0, REST_ITEMS_PER_WEEK - list.length)
const sameOne = (a: Pick<RestOne, 'date' | 'itemType' | 'itemId'>, b: Pick<RestOne, 'date' | 'itemType' | 'itemId'>) => a.date === b.date && a.itemType === b.itemType && a.itemId === b.itemId

/**
 * 오늘 그 칸 하나를 쉬어 가면 — 메뉴의 줄(row), 저장할 칸 목록(items), 기록(one). 오늘 그 칸이 없으면 null.
 * 진도 칸은 그 프로젝트가 없는 가장 가까운 날로(note 'rest:<오늘>', 목록 맨 뒤), 루틴·과정은 그날 칸만 뺀다
 */
export function restOnePlan(o: {
  items: RestItem[]
  target: Pick<RestItem, 'itemType' | 'itemId'>
  today: string
  weekEnd: string
  planEnd?: string | null
  exists: (it: RestItem) => boolean
  projectOf: (id: string) => RestProject | undefined
}): { row: RestRow; items: RestItem[]; one: RestOne } | null {
  const it = o.items.find((x) => x.date === o.today && x.itemType === o.target.itemType && x.itemId === o.target.itemId)
  if (!it) return null
  let next = o.items.filter((x) => x !== it)
  const pl = placeOne(it, next, daysAfter(o.today, o.weekEnd), o.planEnd, o.projectOf)
  const base: RestOne = { date: o.today, itemType: it.itemType, itemId: it.itemId, ...(it.curriculumWeek != null ? { curriculumWeek: it.curriculumWeek } : {}) }
  if (pl.kind === 'move') {
    next = [...next, { ...it, date: pl.to, note: restNote(o.today) }]
    const row: RestRow = { item: it, kind: 'move', to: pl.to, passed: pl.passed, dayCount: next.filter((x) => x.date === pl.to && o.exists(x)).length }
    return { row, items: next, one: { ...base, to: pl.to } }
  }
  const row: RestRow = { item: it, kind: 'skip', why: pl.why, ...(pl.exam ? { exam: true } : {}) }
  return { row, items: next, one: { ...base, why: pl.why as RestOneWhy } }
}

/** 기록을 넣는다(같은 날·같은 일은 바꿔 끼움) + 앞 기록(하루 쉬기·하나 쉬기)의 to 를 새 자리로 따라간다 */
export function withRestOne(restDays: RestDay[], restItems: RestOne[], one: RestOne): { restDays: RestDay[]; restItems: RestOne[] } {
  const moved = one.to ? [{ itemId: one.itemId, to: one.to }] : []
  const list = [...restItems.filter((r) => !sameOne(r, one)), one].sort((a, b) => a.date.localeCompare(b.date))
  return { restDays: chainDays(restDays, one.date, moved), restItems: chainOnes(list, one.date, moved) }
}

/**
 * 쉬기 취소(그 기록의 날짜가 오늘일 때만 — 부르는 쪽이 본다). 옮긴 칸이면 'rest:<오늘>'이 적힌 아직 안 끝낸 그 칸을 오늘로 되돌리고
 * (오늘에 그 프로젝트 칸이 이미 있거나 옮겨 간 날에 이미 끝냈으면 되돌리지 않고 기록만 지운다), 건너뛴 칸이면 오늘 칸을 다시 넣는다(계획에 아직 있는 것만).
 * 되돌린 칸의 표시는 앞서 쉰 날에서 온 칸이면 그 날, 아니면 비운다. 앞 기록의 to 를 고쳐 두었으면 오늘로 되돌린다
 */
export function undoRestOne(o: {
  items: RestItem[]
  restDays: RestDay[]
  restItems: RestOne[]
  one: RestOne
  exists: (it: Pick<RestItem, 'itemType' | 'itemId'>) => boolean
  isDoneOn: (it: Pick<RestItem, 'itemType' | 'itemId'>, date: string) => boolean
  newId: () => string
}): { items: RestItem[]; restDays: RestDay[]; restItems: RestOne[] } {
  const { one } = o
  const today = one.date
  const ones = o.restItems.filter((r) => !sameOne(r, one))
  const hit = (to?: string) => !!to && (to === today || (!!one.to && to === one.to))
  const cameFrom = () => {
    const dates = [
      ...o.restDays.filter((r) => r.date < today && r.moved.some((m) => m.itemId === one.itemId && hit(m.to))).map((r) => r.date),
      ...ones.filter((r) => r.date < today && r.itemType === 'project' && r.itemId === one.itemId && hit(r.to)).map((r) => r.date),
    ].sort()
    return dates[dates.length - 1] ?? null
  }
  let items = o.items
  let back = false
  if (one.to) {
    const it = o.items.find((x) => x.itemType === 'project' && x.itemId === one.itemId && x.date === one.to && restFromNote(x.note) === today)
    back = !!it && !o.isDoneOn(it, one.to) && !o.items.some((x) => x.itemType === 'project' && x.itemId === one.itemId && x.date === today)
    if (back) { const from = cameFrom(); items = o.items.map((x) => (x === it ? { ...x, date: today, note: from ? restNote(from) : '' } : x)) }
  } else if (o.exists(one) && !o.items.some((x) => x.itemType === one.itemType && x.itemId === one.itemId && x.date === today)) {
    const from = one.itemType === 'project' ? cameFrom() : null
    items = [...o.items, { id: o.newId(), itemType: one.itemType, itemId: one.itemId, date: today, curriculumWeek: one.curriculumWeek ?? null, note: from ? restNote(from) : '' }]
  }
  if (!back) return { items, restDays: o.restDays, restItems: ones }
  const restDays = o.restDays.map((r) => {
    if (r.date >= today) return r
    const fixed = r.moved.map((m) => (m.itemId === one.itemId && m.to === one.to ? { ...m, to: today } : m))
    return fixed.some((m, i) => m !== r.moved[i]) ? { ...r, moved: fixed } : r
  })
  return { items, restDays, restItems: ones.map((r) => (r.date < today && r.itemType === 'project' && r.itemId === one.itemId && r.to === one.to ? { ...r, to: today } : r)) }
}

// ── 화면 글(해요체 · 시안 3판 + 진로상담 2차 · 사용성 QA 반영 2026-11-30) ──
/** 건너뛰는 칸의 오른쪽 글 — 과정은 기록만 비운다는 것, 시험 걸음은 시험일이 그대로라는 것을 밝힌다(출결·시험을 앱이 정리해 준다고 읽히지 않게) */
function skipLabel(why: RestWhy | undefined, exam: boolean): string {
  if (why === 'period') return '오늘 기록만 비워요'
  if (why === 'deadline' && exam) return '시험일은 그대로예요'
  if (why === 'full' || why === 'deadline') return '이번 주에는 옮길 날이 없어 건너뛰어요'
  return '오늘은 건너뛰어요'
}
const dayWord = (to: string, today: string) => (to === addDaysKey(today, 1) ? '내일' : `${dowOfKey(to)}요일`)
/** 시트의 줄 — '내일 해요' · '수요일에 해요' · '오늘은 건너뛰어요' · '오늘 기록만 비워요' · '시험일은 그대로예요' */
export function restRowLabel(r: RestRow, today: string): string {
  if (r.kind === 'move' && r.to) return r.to === addDaysKey(today, 1) ? '내일 해요' : `${dowOfKey(r.to)}요일에 해요`
  return skipLabel(r.why, !!r.exam)
}
/** 옮기는 줄의 둘째 줄(A) — '옮기면 수요일 할 일 3개'. 홈 '오늘 할 일'과 같은 셈(프로젝트 + 루틴 + 과정, 계획에 있는 것만) */
export function restDayCountLabel(r: RestRow, today: string): string {
  if (r.kind !== 'move' || !r.to || r.dayCount == null) return ''
  return `옮기면 ${dayWord(r.to, today)} 할 일 ${r.dayCount}개`
}
/**
 * 하루 쉬기 시트 목록 아래 한 줄(LHT-057 QA) — '옮기면 내일 할 일 4개 · 수요일 3개'. 옮겨 가는 날마다 한 번, 가까운 날부터.
 * 줄마다 붙이면 같은 날로 가는 줄에 같은 합계가 되풀이돼 그 줄 하나의 결과로 읽혔다. 수가 커도 평가 말은 붙이지 않는다(진로상담)
 */
export function restDayCountsLabel(rows: RestRow[], today: string): string {
  const byDay = new Map<string, number>()
  for (const r of rows) if (r.kind === 'move' && r.to && r.dayCount != null) byDay.set(r.to, r.dayCount)
  if (!byDay.size) return ''
  const parts = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([to, n], i) => `${dayWord(to, today)}${i === 0 ? ' 할 일' : ''} ${n}개`)
  return `옮기면 ${parts.join(' · ')}`
}
/** 가까운 날을 지나친 까닭(QA 4) — '내일은 이미 있어요' · '내일~금요일은 이미 있어요'. 지나친 날이 없으면 '' */
export function restPassedLabel(r: RestRow, today: string): string {
  const p = r.passed ?? []
  if (!p.length) return ''
  const first = dayWord(p[0]!, today)
  if (p.length === 1) return `${first}은 이미 있어요`
  return `${first}~${dowOfKey(p[p.length - 1]!)}요일은 이미 있어요`
}
/** 쉬어 가는 날 카드의 줄 — '수요일로 옮겼어요' · '내일로 옮겼어요' · '오늘은 건너뛰어요' · '오늘 기록만 비워요' · '시험일은 그대로예요' */
export function restDoneLabel(kind: 'move' | 'skip', to: string | undefined, today: string, why?: RestWhy, exam = false): string {
  if (kind === 'move' && to) return to === addDaysKey(today, 1) ? '내일로 옮겼어요' : `${dowOfKey(to)}요일로 옮겼어요`
  return skipLabel(why, exam)
}
/** 목록 아래 한 줄씩(진로상담 ◇B) — 그 칸이 있을 때만 */
export const REST_NOTE_EXAM = '시험을 못 보게 되면 계획에서 다음 시험일로 바꿔요.'
export const REST_NOTE_PERIOD = '학교·학원 출석과는 따로예요.'
export function restNotes(lines: { why?: RestWhy; exam?: boolean }[]): string[] {
  const out: string[] = []
  if (lines.some((l) => l.why === 'deadline' && l.exam)) out.push(REST_NOTE_EXAM)
  if (lines.some((l) => l.why === 'period')) out.push(REST_NOTE_PERIOD)
  return out
}
/** 한 주 횟수(QA 6) — 왼쪽 '한 주에 2번까지'(첫 주면 '첫 주에 2번까지'), 오른쪽 '이번이 1번째'('이번이 1·2번째') */
// 첫 주도 '한 주에'(LHT-057 QA — '첫 주에 2번까지'는 둘째 주부터를 모르게 했다). 첫 주 날짜는 붙이지 않는다(진로상담)
export const restLimitLabel = () => `한 주에 ${REST_PER_WEEK}번까지`
export const restNthLabel = (from: number, count = 1) => `이번이 ${Array.from({ length: Math.max(1, count) }, (_, i) => from + i).join('·')}번째`
/** 주간결산 한 줄 — '월요일은 쉬어 갔어요' · '월요일·목요일은 쉬어 갔어요'(진로상담 9) */
export function restLine(dates: string[]): string {
  if (!dates.length) return ''
  return `${[...new Set(dates)].sort().map((d) => `${dowOfKey(d)}요일`).join('·')}은 쉬어 갔어요`
}
// 큰 글의 사실 문장(restHeadline — '월요일은 쉬어 가고, 4일을 해냈어요')은 2026-11-30 LHT-057 ⚑10-가로 지웠다.
// 쉬어 간 주도 쉬지 않은 주와 같은 등급 문장을 쓴다(useWeekReview headline)

// ── 연속 달성 · 다 해낸 날(2026-11-30 LHT-057 — 두 쉬기에 같은 원칙) ──
/**
 * 연속 달성에 넘길 그날 칸(⚑11-가 · D3). 오늘과 그 뒤는 그대로(오늘 할 일 수·인사·고리와 같은 셈).
 * 지난 날은 쉬어 가기로 옮겨 온 칸 가운데 못 한 것을 뺀다 — 옮겨 간 날에 그 칸을 못 해도 그날을 끊지 않는다.
 * 그날 칸이 모두 옮겨 온 칸이면 모두 끝냈을 때만 세고, 아니면 빈 날(건너뜀)로 본다(데이터 평가 4(b))
 */
export function streakItems<T extends { note?: string | null }>(items: T[], dateKey: string, todayKey: string, isDone: (it: T) => boolean): T[] {
  if (dateKey >= todayKey) return items
  const movedIn = items.filter((it) => restFromNote(it.note))
  if (!movedIn.length) return items
  if (movedIn.length === items.length) return items.every(isDone) ? items : []
  return items.filter((it) => !restFromNote(it.note) || isDone(it))
}
/**
 * 결산·모아보기의 '다 해낸 날'(R6 · 데이터 평가 2) — 한 함수를 함께 쓴다.
 * 쉰 칸을 뺀 뒤 칸이 1개 이상 남은 날이 분모(workDays), 그 칸을 모두 끝낸 날이 분자(fullDays).
 * 지나간 날 바꾸기(late) 날은 분모·분자에서 모두 빼고 restLate 로 따로 센다. 계획 시작 전(before) 날은 세지 않는다
 * 예: 저녁에 하루 쉬기(일부 함) 5/5 · 하나 쉬기 5/5 · 아침에 하루 쉬기 4/4 · 지나간 날 바꾸기 4/4
 */
export function dayTally(days: { key: string; planned: number; done: number; before?: boolean }[], restDays: RestDay[]) {
  const late = new Set(restDays.filter((r) => r.late).map((r) => r.date))
  let fullDays = 0; let workDays = 0; let restLate = 0
  for (const d of days) {
    if (d.before) continue
    if (late.has(d.key)) { restLate += 1; continue }
    if (d.planned <= 0) continue
    workDays += 1
    if (d.done >= d.planned) fullDays += 1
  }
  return { fullDays, workDays, restLate }
}
/**
 * 결산 '연속 달성은 이어졌어요'(◇H) — 지금 연속 달성이 그 주의 가장 이른 쉬어 간 날을 지나 이어졌나.
 * since = 연속 달성이 센 가장 이른 날(planBoard streakRun)
 */
export function streakKeptThrough(streak: number, since: string | null, restDates: string[]): boolean {
  if (streak <= 0 || !since || !restDates.length) return false
  return since <= [...restDates].sort()[0]!
}

/** 시트 맨 위 시험 줄(⚑10) — 오늘부터 EXAM_NEAR_DAYS 일 안의 가장 가까운 시험 하나. 없으면 null */
export function nearExam(exams: { name: string; date: string }[], today: string): { name: string; date: string; days: number } | null {
  const t = new Date(`${today}T00:00:00`).getTime()
  const list = exams
    .filter((x) => DATE_RE.test(x.date))
    .map((x) => ({ ...x, days: Math.round((new Date(`${x.date}T00:00:00`).getTime() - t) / 86400000) }))
    .filter((x) => x.days >= 0 && x.days <= EXAM_NEAR_DAYS)
    .sort((a, b) => a.days - b.days)
  return list[0] ?? null
}

// ── 주간결산 ──
/** 지나간 날 바꾸기 후보 — 결산하는 주에 못 한 칸이 남은 지난 날(오늘 전·쉬어 간 날 아님) */
export function lateCandidates(days: { key: string; planned: number; done: number; state: string }[], restDays: RestDay[], todayKey: string): string[] {
  return days.filter((d) => d.key < todayKey && d.state !== 'before' && d.planned > d.done && !isRestDay(restDays, d.key)).map((d) => d.key)
}

/**
 * 옮긴 칸의 최종 자리(데이터 평가 4(g)) — 옮겨 간 날에 그 칸을 또 쉬었으면 이어진 순서를 따라간다.
 * 거기서 건너뛰었으면 null(최종 결과 = 건너뜀). withRestDay 가 앞 기록의 to 를 고쳐 두지만, 옛 기록·다른 목록(restItems)도 같은 길로 본다
 */
export interface RestRec { date: string; moved: RestMoved[]; skipped: { itemType: string; itemId: string }[] }
/** 하루 쉬기 기록과 할 일 하나 쉬기 기록을 같은 꼴로(서버 scripts/rest-day-stats.js oneAsRec 와 같다) */
export const restRecs = (restDays: RestDay[], restItems: RestOne[] = []): RestRec[] => [
  ...restDays,
  ...restItems.map((o) => (o.to ? { date: o.date, moved: [{ itemId: o.itemId, to: o.to }], skipped: [] } : { date: o.date, moved: [], skipped: [{ itemType: o.itemType, itemId: o.itemId }] })),
]
export function finalTo(recs: RestRec[], itemId: string, to: string): string | null {
  let cur = to
  for (let i = 0; i < 14; i += 1) {
    const on = recs.filter((x) => x.date === cur)
    const m = on.flatMap((r) => r.moved).find((x) => x.itemId === itemId && x.to !== cur)
    if (m) { cur = m.to; continue }
    if (on.some((r) => r.skipped.some((x) => x.itemType === 'project' && x.itemId === itemId))) return null
    return cur
  }
  return cur
}

/**
 * 결산 통계 칸 5개(서버 WeeklyReview.stats).
 * 옮긴 칸 마침(restMovedDone, D1 · 데이터 평가 1) = 최종 to 날에 그 칸을 끝냄(미리 하기로 당겨 끝낸 'ahead:<to>' 포함) — movedDone(itemId, to).
 * ⚠️ 2026-11-30(v0.1.59)부터 이 정의를 바꾸기 전까지 저장된 restMovedDone 은 옛 정의(쉰 날 뒤 ~ 주 끝에 한 번이라도 끝냄)다 —
 *    stats.calc 가 없거나 1이면 옛 정의(◇I, 데이터 평가 5)
 */
export function restStats(restDays: RestDay[], movedDone: (itemId: string, to: string) => boolean, restItems: RestOne[] = []) {
  const recs = restRecs(restDays, restItems)
  let restSkipped = 0; let restMoved = 0; let restMovedDone = 0; let restLate = 0
  for (const r of restDays) {
    restSkipped += r.skipped.length
    restMoved += r.moved.length
    restMovedDone += r.moved.filter((m) => { const t = finalTo(recs, m.itemId, m.to); return !!t && movedDone(m.itemId, t) }).length
    if (r.late) restLate += 1
  }
  return { restDays: restDays.length, restSkipped, restMoved, restMovedDone, restLate }
}
/**
 * 결산 통계 칸 3개(LHT-057, 서버 WeeklyReview.stats) — restItems = 그 주에 쉬어 간 할 일 수 · restItemsSkipped = 그 가운데 건너뛴 칸
 * ('원래 계획 대비' = done / (planned + restSkipped + restItemsSkipped)) · restItemsMovedDone = 옮긴 칸 가운데 최종 to 날에 끝낸 수(D1)
 */
export function restOneStats(restDays: RestDay[], restItems: RestOne[], movedDone: (itemId: string, to: string) => boolean) {
  const recs = restRecs(restDays, restItems)
  return {
    restItems: restItems.length,
    restItemsSkipped: restItems.filter((r) => !r.to).length,
    restItemsMovedDone: restItems.filter((r) => { if (!r.to) return false; const t = finalTo(recs, r.itemId, r.to); return !!t && movedDone(r.itemId, t) }).length,
  }
}
/** 결산 계산 판(◇I · D4) — 2 = 연속 달성 ⚑11 · 다 해낸 날 R6 · 옮긴 칸 마침 D1(2026-11-30 LHT-057). 서버 stats.calc 에 저장(없으면 1) */
export const REVIEW_CALC = 2

// ── 할 일 하나 쉬기 — 결산 묶음의 결과(⚑7 · ◇C · R4) ──
/**
 * 결산 묶음 한 줄의 결과 — kind: did('화요일에 했어요') · moved('화요일로 옮겼어요', missed 면 ' · 못 했어요' 덧붙임) · skipped('건너뛰었어요' · 과정은 '기록을 비웠어요').
 * final = 이어진 순서를 따라간 최종 자리(finalTo — null 이면 건너뜀), done = 그날 끝냄(ahead:<final> 포함 · D1 판정 그대로).
 * doneOn = 실제로 끝낸 날 — 미리 하기로 당겨 끝냈으면 그 날('○요일에 했어요'의 요일). 없으면 final. 못 했어요는 그날이 지났을 때만
 */
export function restOneResult(o: { one: RestOne; final: string | null; done: boolean; doneOn?: string; today: string; period?: boolean }): { kind: 'did' | 'moved' | 'skipped'; dow: string; missed: boolean; period: boolean } {
  if (!o.one.to || !o.final) return { kind: 'skipped', dow: '', missed: false, period: !o.one.to && (o.one.why === 'period' || !!o.period) }
  const dow = dowOfKey(o.final)
  if (o.done) return { kind: 'did', dow: dowOfKey(o.doneOn ?? o.final), missed: false, period: false }
  return { kind: 'moved', dow, missed: o.final < o.today, period: false }
}
