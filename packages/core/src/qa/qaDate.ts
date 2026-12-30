// 날짜 옮기기(테스트 셸 QA 막대, 2026-12-30 LHT-093 정할 것 6) — 순수 계산.
import { dateKeyOf, dateOfKey } from '@/shared/utils/appDay'
import type { DayOfWeek } from '@/modules/career-design/types/career-design'
import { parseDateKey, weekDateRange, weekOfDate, type WeekStart } from '@/modules/career-design/composables/usePlanTimeline'

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'] as const

/** 'YYYY-MM-DD' 에서 n 일 옮긴 날 */
export function shiftDateKey(key: string, days: number): string {
  const d = dateOfKey(key)
  d.setDate(d.getDate() + days)
  return dateKeyOf(d)
}

// 주차는 앱의 주 규칙을 그대로 쓴다(usePlanTimeline — 1주차는 시작일부터 첫 리뷰일 전날까지 7~13일, 그 뒤 7일씩).
// 리뷰 요일 기본값 '월'은 진로달성 스토어(achievement.ts)와 같다
const DEFAULT_REVIEW_DAY: DayOfWeek = '월'

/** 계획의 n 주차 첫날. 시작일을 읽지 못하면 null */
export function weekStartKey(planStart: string, week: number, reviewDay?: WeekStart): string | null {
  return weekDateRange(planStart, Math.max(1, Math.floor(week)), reviewDay || DEFAULT_REVIEW_DAY)?.start ?? null
}

/** 그 날이 계획의 몇 주차인가(시작 전·시작일을 읽지 못하면 0) */
export function weekNumberOf(planStart: string, key: string, reviewDay?: WeekStart): number {
  const day = parseDateKey(key)
  if (!day) return 0
  return weekOfDate(planStart, day, reviewDay || DEFAULT_REVIEW_DAY) ?? 0
}

/** 배지 글자 '12/31(목)' */
export function shortDateLabel(key: string): string {
  const d = dateOfKey(key)
  return `${d.getMonth() + 1}/${d.getDate()}(${DAY_NAMES[d.getDay()]})`
}
