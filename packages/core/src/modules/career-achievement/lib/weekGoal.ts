// 진로달성 홈 다듬기(LHT-008, 2026-11-30 오너 '모두 시안대로' — 시안 workspace reviews/2026-11-30-home-week-goal.html 정할 것 1~13).
// 화면과 무관한 계산만 여기(시험: __tests__/weekGoal.spec.ts). 연결은 usePlanBoard(weekGoals·weekWord)·CareerAchievementPage·로드맵.
//
// 규칙
// - 이번 주 목표(#94): 주차별 할 일이 있으면 '할 일 1/5'(지금 그대로), 없으면 이번 주 일정에 놓인 날 하나 = 1칸, 그날 완료 = 1번('0/9번').
//   뺀 칸은 일정에 없으니 분모에서 빠지고, 미리 한 칸은 옮긴 날에 세어진다(일정 그대로 — 정할 것 2). 과정은 지금처럼(정할 것 6)
// - 첫 주가 7일이 아니면(7~13일) '이번 주' 대신 '첫 주'(정할 것 7). 숫자는 그대로
// - 할 일이 빈 주의 주차 제목은 오늘 할 일 둘째 줄·로드맵 '이번 주'에 보인다. 제목이 이름만 되풀이하면('이름 - 1주차') 안 쓴다(정할 것 5)
import { parseDateKey, toDateKey } from '@/modules/career-design/composables/usePlanTimeline'

/** 그 주(start~end, 'YYYY-MM-DD')에서 칸이 놓인 날 수와 완료한 날 수 */
export function countWeekSlots(
  range: { start: string; end: string } | null,
  hasSlot: (date: Date, key: string) => boolean,
  isDone: (key: string) => boolean,
): { total: number; done: number } {
  let total = 0
  let done = 0
  const d = range ? parseDateKey(range.start) : null
  if (!range || !d) return { total, done }
  for (let i = 0; i < 14 && toDateKey(d) <= range.end; i += 1) {
    const key = toDateKey(d)
    if (hasSlot(new Date(d), key)) {
      total += 1
      if (isDone(key)) done += 1
    }
    d.setDate(d.getDate() + 1)
  }
  return { total, done }
}

/** 그 주의 날 수(양 끝 포함) */
export function weekLength(range: { start: string; end: string } | null): number {
  const a = range ? parseDateKey(range.start) : null
  const b = range ? parseDateKey(range.end) : null
  if (!a || !b) return 0
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1
}

/** '이번 주' 자리의 말 — 7일이 아닌 1주차는 '첫 주' */
export function weekWordOf(week: number | null, range: { start: string; end: string } | null): '첫 주' | '이번 주' {
  return week === 1 && range && weekLength(range) !== 7 ? '첫 주' : '이번 주'
}

/** 'M/D~M/D' */
export function mdRange(range: { start: string; end: string } | null): string {
  const a = range ? parseDateKey(range.start) : null
  const b = range ? parseDateKey(range.end) : null
  if (!a || !b) return ''
  return `${a.getMonth() + 1}/${a.getDate()}~${b.getMonth() + 1}/${b.getDate()}`
}

/**
 * 할 일이 빈 주에 보여 줄 주차 제목. 비었거나 이름만 되풀이하면('라이트하우스 개발 - 1주차', '1주차', '3주차: ') '' —
 * 그때는 지금처럼 프로젝트 목표를 쓴다
 */
export function meaningfulWeekTitle(projectName: string, title: string | undefined | null): string {
  let t = (title ?? '').trim()
  if (!t) return ''
  const name = projectName.trim()
  if (name && t.startsWith(name)) t = t.slice(name.length)
  // 앞뒤의 구분 기호·'N주차'를 걷어 낸 뒤 남는 것이 있어야 뜻이 있는 제목이다
  const rest = t.replace(/\d+\s*주차/g, '').replace(/[\s\-–—:·.,()[\]]+/g, '')
  return rest ? (title ?? '').trim() : ''
}
