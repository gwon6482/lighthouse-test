// 날짜 옮기기(테스트 셸 QA 막대, 2026-12-30 LHT-093 정할 것 6) — 순수 계산.
import { dateKeyOf, dateOfKey } from '@/shared/utils/appDay'

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'] as const

/** 'YYYY-MM-DD' 에서 n 일 옮긴 날 */
export function shiftDateKey(key: string, days: number): string {
  const d = dateOfKey(key)
  d.setDate(d.getDate() + days)
  return dateKeyOf(d)
}

/** 계획 시작일 기준 n 주차의 첫날(1주차 = 시작일). n 은 1 이상 정수 */
export function weekStartKey(planStart: string, week: number): string {
  return shiftDateKey(planStart, (Math.max(1, Math.floor(week)) - 1) * 7)
}

/** 계획 시작일 기준 그 날이 몇 주차인가(시작 전이면 0) */
export function weekNumberOf(planStart: string, key: string): number {
  const diff = Math.round((dateOfKey(key).getTime() - dateOfKey(planStart).getTime()) / 86400000)
  return diff < 0 ? 0 : Math.floor(diff / 7) + 1
}

/** 배지 글자 '12/31(목)' */
export function shortDateLabel(key: string): string {
  const d = dateOfKey(key)
  return `${d.getMonth() + 1}/${d.getDate()}(${DAY_NAMES[d.getDay()]})`
}
