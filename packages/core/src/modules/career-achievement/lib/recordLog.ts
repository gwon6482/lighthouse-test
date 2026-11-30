// 로그 개편(2026-11-30 #98 — 시안 workspace reviews/2026-11-28-log-page.html, 오너 정할 것 1~8 권장대로).
// 화면과 무관한 계산만(시험: __tests__/recordLog.spec.ts). 화면은 pages/CareerAchievementRecordsPage(목록)·RecordDetailPage(상세)·CompletePage(기록 작성).
//
// 규칙
// - 달 범위는 계획 시작한 달 ~ 이번 달. 처음엔 이번 달(정할 것 1·내가 정한 것)
// - 위 숫자는 그 달의 기록 수 · 쌓은 시간 · 기록한 날(정할 것 3). 쌓은 시간은 lib/focusLog 의 셈 그대로
// - 시간 표기는 '1시간 43분' 꼴, 1분이 안 되면 '1분 미만'
// - '한 일' = 이 기록이 체크한 그 주 할 일 글(curriculumItems) + 직접 적은 줄(doneItems).
//   두 칸이 없는 옛 기록은 메모를 줄마다 나눠 '한 일'로 보인다 — 다만 줄 수·줄 길이가 새 칸에 들어가는 크기일 때만(아니면 메모 그대로)
// - 서버(controllers/achievementController cleanDoneItems)와 같은 크기: 20줄 · 줄당 200자 · 합계 2000자
import { entryMinutes } from './focusLog'
import { durationLabel } from './focusTimer'

export const DONE_LINES_MAX = 20
export const DONE_LINE_MAX = 200
export const DONE_TOTAL_MAX = 2000

const pad = (n: number) => String(n).padStart(2, '0')
const DOW = ['일', '월', '화', '수', '목', '금', '토']

/** 'YYYY-MM' */
export const monthOf = (dateKey: string) => dateKey.slice(0, 7)

/** 계획 시작한 달 ~ 이번 달(오름차순). 시작일이 없거나 이번 달 뒤면 이번 달 하나 */
export function monthRange(startDate: string, todayKey: string): string[] {
  const last = monthOf(todayKey)
  const first = /^\d{4}-\d{2}/.test(startDate || '') ? monthOf(startDate) : last
  if (first > last) return [last]
  const out: string[] = []
  let [y, m] = first.split('-').map(Number) as [number, number]
  for (let i = 0; i < 600; i += 1) {
    const k = `${y}-${pad(m)}`
    out.push(k)
    if (k === last) break
    m += 1
    if (m > 12) { m = 1; y += 1 }
  }
  return out
}

export const monthTitle = (month: string) => { const [y, m] = month.split('-').map(Number); return `${y}년 ${m}월` }

/** '11월 24일 (화)' */
export function dayTitle(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number) as [number, number, number]
  return `${m}월 ${d}일 (${DOW[new Date(y, m - 1, d).getDay()]})`
}

/** 그 달의 달력 칸 — 앞 빈칸 수와 날짜 키 */
export function monthCells(month: string): { lead: number; days: string[] } {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const last = new Date(y, m, 0).getDate()
  return { lead: new Date(y, m - 1, 1).getDay(), days: Array.from({ length: last }, (_, i) => `${month}-${pad(i + 1)}`) }
}

/** 달력 진하기 — 그날 완료한 일 수 + 바로 집중 수(지금 규칙 그대로) */
export const dayLevel = (n: number) => (n <= 0 ? 0 : n <= 1 ? 1 : n <= 2 ? 2 : 3)

/** 로그 ‹ 가 막혔을 때(계획 시작 달) 달 이름 아래 한 줄 — '11월부터 기록했어요'(2026-11-30 스테이징 QA ①) */
export const firstMonthHint = (month: string) => `${Number(month.slice(5, 7))}월부터 기록했어요`

/**
 * 달력에서 색만 있고 남긴 기록이 없는 날을 누르면(2026-11-30 스테이징 QA ②) — 그날 완료 기준으로 센다.
 * '11월 26일 — 루틴 2개를 끝냈어요 · 남긴 기록은 없어요'. 프로젝트·루틴이 섞이면 '할 일 N개'. 끝낸 것이 없으면 ''
 */
export function doneOnlyNote(dateKey: string, done: { projects: number; routines: number }): string {
  const total = done.projects + done.routines
  if (total <= 0) return ''
  const [, m, d] = dateKey.split('-').map(Number)
  const what = done.projects && done.routines ? '할 일' : done.routines ? '루틴' : '프로젝트'
  return `${m}월 ${d}일 — ${what} ${total}개를 끝냈어요 · 남긴 기록은 없어요`
}

/** 기록 작성 머리의 '집중한 시간' — 상세·로그와 같은 표기. 다시 집중해 더했으면 '1시간 5분(이번 12분)', 0이면 '기록 없음'(2026-11-30 QA ④) */
export function focusTimeText(total: number, prev: number): string {
  if (total <= 0) return '기록 없음'
  const now = total - prev
  return prev > 0 && now > 0 ? `${recordTimeText(total)}(이번 ${recordTimeText(now)})` : recordTimeText(total)
}

/** 기록 한 건의 시간 — '1분 미만' · '53분' · '1시간 43분' */
export const recordTimeText = (sec: number) => (sec > 0 && sec < 60 ? '1분 미만' : durationLabel(sec))

export interface LogRecordLike {
  date: string
  itemType: 'project' | 'routine' | 'free'
  itemId: string
  elapsedSec: number
  duration: number
  doneAt: string
}

/** 그 달의 위 숫자 — 기록 수 · 쌓은 시간('1시간 43분') · 기록한 날 */
export function monthSummary(list: readonly LogRecordLike[]): { count: number; time: string; days: number } {
  let min = 0
  for (const e of list) min += entryMinutes(e)
  return { count: list.length, time: durationLabel(min * 60), days: new Set(list.map((e) => e.date)).size }
}

/** 날짜로 묶기 — 최근 날짜 먼저, 같은 날은 저장한 시각이 늦은 것 먼저 */
export function groupByDay<T extends LogRecordLike>(list: readonly T[]): { date: string; items: T[] }[] {
  const by = new Map<string, T[]>()
  for (const e of list) { const a = by.get(e.date); if (a) a.push(e); else by.set(e.date, [e]) }
  return [...by.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, items]) => ({ date, items: items.slice().sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')) }))
}

/** 상세 주소 — /career-achievement/records/<날짜>/<종류>/<번호> */
export const recordPath = (e: Pick<LogRecordLike, 'date' | 'itemType' | 'itemId'>) =>
  `/career-achievement/records/${e.date}/${e.itemType}/${encodeURIComponent(e.itemId)}`

/** 옛 기록(한 일 칸 없음)의 메모를 줄로 — 새 칸 크기에 들어갈 때만. 아니면 null(메모 그대로 보인다) */
export function legacyDoneLines(note: string): string[] | null {
  const lines = (note ?? '').split('\n').map((t) => t.trim()).filter(Boolean)
  if (!lines.length || lines.length > DONE_LINES_MAX) return null
  if (lines.some((t) => t.length > DONE_LINE_MAX)) return null
  if (lines.join('').length > DONE_TOTAL_MAX) return null
  return lines
}

/** 저장할 '한 일' 줄 — 서버와 같은 자르기(다듬기·빈 줄 버림·20줄·줄당 200자·합계 2000자) */
export function cleanDoneLines(lines: readonly string[]): string[] {
  const out: string[] = []
  let total = 0
  for (const raw of lines) {
    const line = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, DONE_LINE_MAX)
    if (!line) continue
    if (out.length >= DONE_LINES_MAX || total >= DONE_TOTAL_MAX) break
    const cut = line.slice(0, DONE_TOTAL_MAX - total)
    out.push(cut)
    total += cut.length
  }
  return out
}

export interface RecordTextLike {
  note: string
  doneItems?: string[]
  curriculumItems?: number[]
}
/**
 * 상세·목록에 보일 '한 일'과 메모.
 * todoText(idx) = 이 기록의 주 할 일 글(계획에서 지웠으면 '' — 건너뛴다)
 */
export function recordText(e: RecordTextLike, todoText: (idx: number) => string): { done: string[]; memo: string } {
  const todos = (e.curriculumItems ?? []).map(todoText).filter(Boolean)
  if (e.doneItems === undefined && e.curriculumItems === undefined) {
    const legacy = legacyDoneLines(e.note)
    if (legacy) return { done: legacy, memo: '' }
    return { done: [], memo: (e.note ?? '').trim() }
  }
  return { done: [...todos, ...(e.doneItems ?? [])], memo: (e.note ?? '').trim() }
}

/** 목록 한 줄 — 한 일 첫 줄 + '외 N개'(more), 없으면 메모 첫 줄. 화면은 첫 줄만 말줄임하고 '외 N개'는 늘 보인다 */
export function recordLine(t: { done: string[]; memo: string }): { text: string; more: number } {
  if (t.done.length) return { text: t.done[0]!, more: t.done.length - 1 }
  return { text: t.memo.split('\n').map((x) => x.trim()).find(Boolean) ?? '', more: 0 }
}

/**
 * 완료 취소·기록 지우기 때 되돌릴 할 일 칸.
 * - 이 기록이 체크한 칸(recorded)이 있으면 그 칸 중 지금 체크된 것만(정할 것 8)
 * - 칸이 없는 옛 기록(recorded undefined)이면 예전처럼 체크된 마지막 칸 하나 — 그 주에 끝낸 날 수가 체크 수보다 많으면
 *   (할 일을 다 채운 뒤에 끝낸 날) 그 완료가 칸을 체크하지 않았으므로 풀지 않는다
 */
export function ticksToUndo(o: { recorded?: readonly number[]; n: number; isDone: (idx: number) => boolean; doneDays: number }): number[] {
  if (o.recorded !== undefined) return [...new Set(o.recorded)].filter((i) => i >= 0 && i < o.n && o.isDone(i)).sort((a, b) => a - b)
  let checked = 0
  let last = -1
  for (let i = 0; i < o.n; i += 1) if (o.isDone(i)) { checked += 1; last = i }
  if (last < 0 || checked < o.doneDays) return []
  return [last]
}

/**
 * 기록 작성 화면의 체크 목록 처음 상태.
 * - own: 이 기록이 체크한 칸(고칠 때) — 지금 체크된 것만 켠다
 * - 다른 날·로드맵에서 체크된 칸은 locked(회색 ✓, 눌리지 않음)
 * - 새로 끝낼 때(prefill) 안 한 첫 칸을 미리 체크한다(지금과 같은 결과)
 */
export function initialChecks(o: { n: number; isDone: (idx: number) => boolean; own?: readonly number[]; prefill: boolean }): { checked: number[]; locked: number[] } {
  const own = new Set(o.own ?? [])
  const checked: number[] = []
  const locked: number[] = []
  for (let i = 0; i < o.n; i += 1) {
    if (!o.isDone(i)) continue
    if (own.has(i)) checked.push(i)
    else locked.push(i)
  }
  if (o.prefill && !checked.length) {
    const first = Array.from({ length: o.n }, (_, i) => i).find((i) => !o.isDone(i))
    if (first !== undefined) checked.push(first)
  }
  return { checked, locked }
}

/** 저장할 때 바꿀 칸 — 켤 칸(지금 안 체크됨)과 끌 칸(이 기록이 체크했던 칸 중 뺀 것) */
export function checkDiff(o: { checked: readonly number[]; ownBefore: readonly number[]; isDone: (idx: number) => boolean }): { on: number[]; off: number[] } {
  const want = new Set(o.checked)
  return {
    on: [...want].filter((i) => !o.isDone(i)).sort((a, b) => a - b),
    off: [...new Set(o.ownBefore)].filter((i) => !want.has(i) && o.isDone(i)).sort((a, b) => a - b),
  }
}
