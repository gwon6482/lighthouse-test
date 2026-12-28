// 주간결산 모아보기에 놓을 주 — 지나간 주(결산을 건너뛴 주) + 마친 결산. 최신 주가 위(2026-11-04~).
// 모아보기 목록과 로그 탭 맨 위 '주간결산 모아보기 · n주'가 같이 쓴다(2026-12-28 LHT-057 QA 1·2)
import { weekDateRange, weekOfDate, type WeekStart } from '@/modules/career-design/composables/usePlanTimeline'
import { parseDateKey } from '../composables/useWeeklySchedule'
import type { WeeklyReviewDto } from '../achievement.api'

export interface ReviewWeek<R> {
  weekStart: string; weekEnd: string; weekNo: number | null
  review: R | null   // 마친 결산(없으면 건너뛴 주)
}
type ReviewLike = Pick<WeeklyReviewDto, 'weekStart' | 'weekEnd' | 'weekNo' | 'completedAt'>

/**
 * 끝난 주 가운데 결산하지 않은 주 + 마친 결산(이번 주를 미리 결산했을 수 있다).
 * 마친 결산은 저장된 주 그대로 — 주 기준이 바뀌기 전(2026-10-30 이전) 결산도 빠지지 않게 따로 넣는다
 */
export function reviewWeeks<R extends ReviewLike>(
  plan: { startDate?: string; reviewDay?: WeekStart } | null | undefined,
  reviews: R[],
  todayKey: string,
): ReviewWeek<R>[] {
  if (!plan?.startDate) return []
  const reviewDay = plan.reviewDay
  const done = new Map(reviews.filter((r) => r.completedAt).map((r) => [r.weekStart, r]))
  const out: ReviewWeek<R>[] = []
  const today = parseDateKey(todayKey)
  const last = today ? weekOfDate(plan.startDate, today, reviewDay) ?? 0 : 0
  for (let w = 1; w <= last; w++) {
    const wr = weekDateRange(plan.startDate, w, reviewDay)
    if (!wr || done.has(wr.start) || wr.end >= todayKey) continue
    out.push({ weekStart: wr.start, weekEnd: wr.end, weekNo: w, review: null })
  }
  for (const r of done.values()) out.push({ weekStart: r.weekStart, weekEnd: r.weekEnd, weekNo: r.weekNo, review: r })
  return out.sort((a, b) => b.weekStart.localeCompare(a.weekStart))
}
