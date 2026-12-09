// 고3에게 "올해 수능을 봤어요?"(2026-12-09 정20-F, LHT-082 ①-나) — 화면과 무관한 판정만 여기(시험: __tests__/csat.spec.ts).
//
// 묻는 때: 학교가 고등학생 · 3학년 · 그해 수능일부터 이듬해 2월 말 사이(수능 창, 인계서 4-7 F). 그 밖에는 묻지 않는다.
// '봤어요'면 수능 걸음 셋(CSAT_REFS)을 빼고 '대학 원서 접수와 면접'부터 놓는다. 답하지 않거나 '다시 볼 거예요'면 그대로.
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

/** 오늘 이 사람에게 수능 물음을 보이는가 */
export function csatAskOpen(today: Date, school?: string | null, year?: number | null): boolean {
  if (school !== 'high' || year !== 3) return false
  const k = keyOf(today)
  return CSAT_WINDOWS.some((w) => w.from <= k && k <= w.to)
}

export type CsatAnswer = 'took' | 'again' | null
