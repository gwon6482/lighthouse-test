// 고3에게 "올해 수능을 봤어요?"(2026-12-09 정20-F, LHT-082 ①-나) — 화면과 무관한 판정만 여기(시험: __tests__/csat.spec.ts).
//
// 묻는 때: 고등학생 3학년(또는 2026-12-10부터 수능 걸음이 든 계획의 고등학교 졸업생) · 그해 수능일부터 이듬해 2월 말 사이(수능 창, 인계서 4-7 F). 그 밖에는 묻지 않는다.
// '봤어요'면 수능 걸음 셋(CSAT_REFS)을 빼고 '대학 원서 접수와 면접'부터 놓는다 — 대학 과정은 오늘 다음 3월 1일부터(아래). 답하지 않거나 '다시 볼 거예요'면 그대로.
// ⚠️ 답은 저장하지 않는다(결정 27 · 법률 후속 4절 — 저장하면 처리방침 개정). 서버 요청·주소·기기 저장소에 두지 않고
//    이 화면들 사이의 메모리에만 둔다(composables/useCsatAnswer). 새로 고치면 사라지고 그때는 기본값(수능 걸음 그대로)이다.
//    성적·등급·학교 이름은 묻지 않는다. '재수생' 같은 이름을 붙이지 않는다.
// ◇N 수능일은 해마다 다르다 — 창은 이 표 한곳에서 정하고 해마다 원문으로 확인해 더한다(진로 콘텐츠).
//    표에 없는 해에는 묻지 않는다(지금과 같다).

/** 수능 창 — from: 수능일, to: 이듬해 2월 말(둘 다 포함). 출처는 진로상담 후속 reviews/2026-12-09-start-stage-counselor-2.md */
export const CSAT_WINDOWS: { exam: string; from: string; to: string }[] = [
  { exam: '2027학년도 수능(2026-11-19)', from: '2026-11-19', to: '2027-02-28' },
]
/** 수능 걸음 — '봤어요'면 뺀다(진로계획 라이브러리의 보편 프로젝트 번호) */
export const CSAT_REFS = ['cp.csat-concept', 'cp.csat-past', 'cp.csat-final'] as const

const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** 수능 걸음이 든 계획인가 — 졸업생에게 물을지 정한다 */
export const hasCsatSteps = (prep?: { paths: { items: { ref: string }[] }[] } | null) =>
  !!prep?.paths.some((p) => p.items.some((i) => (CSAT_REFS as readonly string[]).includes(i.ref)))

/**
 * 오늘 이 사람에게 수능 물음을 보이는가 — 고3, 또는 고등학교를 졸업한 사람(2026-12-10 진로상담 수능 평가 3-1, 오너 '권장대로')이
 * 수능 창 안에 있을 때. 졸업생은 그 계획에 수능 걸음이 있을 때만(csatSteps — 없으면 물을 까닭이 없다). 이름표('재수생')는 붙이지 않는다
 */
export function csatAskOpen(today: Date, school?: string | null, year?: number | null, csatSteps = false): boolean {
  if (!(school === 'high' && year === 3) && !(school === 'hs_grad' && csatSteps)) return false
  const k = keyOf(today)
  return CSAT_WINDOWS.some((w) => w.from <= k && k <= w.to)
}

// ── '봤어요'면 계획 시기(2026-12-10 진로상담 수능 평가 '권장', 오너 '권장대로') ──
// 대학 과정은 오늘 다음에 오는 3월 1일(학년도 시작)보다 먼저 시작하지 않는다 — 날짜 걸음(Project.dateStart·dateEnd)으로 고정해
// 저장된 계획과 주간결산 다시 놓기에서도 밀리지 않게 한다. 원서 걸음은 오늘부터, 그해 2월 말을 넘기지 않게 줄인다(1주도 안 남으면 뺀다).
// 그 사이는 비워 둔다('입학 전 준비' 걸음을 새로 만들지 않는다 — 처지가 저마다 다르고 앱은 묻지 않는다)
const DAY_MS = 86_400_000
/** 오늘 다음에 오는 3월 1일(1~2월이면 올해, 3월부터는 이듬해) */
export function nextMarchFirst(today: Date): Date {
  return new Date(today.getMonth() >= 2 ? today.getFullYear() + 1 : today.getFullYear(), 2, 1)
}
/** 원서 걸음에 남은 주 — 오늘부터 그해 2월 말일까지(두 날 포함) 날 수 ÷ 7 내림 */
export function applyWeeksLeft(today: Date): number {
  const febEnd = new Date(nextMarchFirst(today).getTime() - DAY_MS)
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.floor((Math.round((febEnd.getTime() - t.getTime()) / DAY_MS) + 1) / 7)
}
export const CSAT_APPLY_REF = 'cp.college-apply'
export const APPLY_MEMO = '이미 합격해 등록했다면 이 걸음은 지워도 돼요'
export const APPLY_DONE_REASON = '올해 대입 일정이 끝났어요'
export const APPLY_SHORT_REASON = '올해 대입 일정에 맞춰 2월 말까지로 줄였어요'
/** 미리 보기 한 줄 — 연도는 대학 과정 시작일에서 */
export const restLine = (courseStart: string) =>
  `대학 과정은 ${Number(courseStart.slice(0, 4))}년 ${Number(courseStart.slice(5, 7))}월부터 놓여요. 그 전까지는 발표·등록 일정을 확인하며 쉬어 가도 괜찮아요.`

export type CsatAnswer = 'took' | 'again' | null
