// 가입 설문 답으로 '여기부터 해 보면 어때요' 표시 하나(2026-12-09 정18 · 대응표 reviews/2026-12-09-start-stage-recommend-map.md).
//
// 가입 답만 받는 순수 함수다(정22) — 기기 상태·보던 직업으로 돌아왔는지·시각은 입력에 넣지 않는다.
// 권했다는 표시를 서버에 따로 남기지 않는다. 답과 이 대응표로 다시 계산한다(법률 후속 1절).
// 대응표가 바뀌면 RULE_VERSION 을 올리고, 그 판의 전체 입력 조합 결과표(660가지)를 시험 파일로 새로 남긴다(옛 판의 표는 지우지 않는다).
//   판 번호 · 앱 태그 · 운영에 나간 시각은 총괄이 decisions/ 에 적는다. 지난 가입자가 본 판은 onboarding.answeredAt 으로 정한다.
//
// 대응(위에서부터 처음 맞는 줄 하나만):
//   ① 고민(Q2)에 4 또는 5 → 2 목표 진로 선택
//   ② 고민에 3이 있고 1·2는 없고, 나를 아는 정도(Q3) = 1 → 2
//   ③ 고민에 1·2·3 가운데 하나라도 → 1 자기이해
//   ④ 고민 = 6(아직 잘 모르겠어요) 또는 답 없음 → 표시 없음
// 지금 상황(Q1)은 쓰지 않는다. Q3 은 ②에서만 쓴다. 이유 문장은 대응을 정한 답 하나에서 고른다(4 → 5, 1 → 2 → 3 순서).

export const RULE_VERSION = 1

export type HintStep = 1 | 2
/** 이유 문장의 열쇠 — ①의 4 · ①의 5 · ②의 3 · ③의 1 · ③의 2 · ③의 3 */
export type HintReason = 'c4' | 'c5' | 'c3known' | 'c1' | 'c2' | 'c3'
export interface StartHint { step: HintStep; reason: HintReason }

export interface OnboardingAnswers {
  status?: number | null
  concerns?: number[] | null
  selfAwareness?: number | null
}

const NONE = 6
const VALID = new Set([1, 2, 3, 4, 5, NONE])

/** 화면의 정리 규칙과 같게 — 모르는 값은 버리고, '아직 잘 모르겠어요'(6)가 다른 답과 함께면 6을 버린다(signupWizard.ts pickMany) */
export function normalizeConcerns(raw: unknown): number[] {
  if (!Array.isArray(raw)) return []
  const valid = [...new Set(raw.filter((x): x is number => typeof x === 'number' && VALID.has(x)))]
  return valid.includes(NONE) && valid.length > 1 ? valid.filter((x) => x !== NONE) : valid
}

/** 가입 답 → 표시할 단계와 이유 열쇠. 표시가 없으면 null */
export function startHint(a: OnboardingAnswers | null | undefined): StartHint | null {
  const c = new Set(normalizeConcerns(a?.concerns))
  if (c.has(4)) return { step: 2, reason: 'c4' }
  if (c.has(5)) return { step: 2, reason: 'c5' }
  if (c.has(3) && !c.has(1) && !c.has(2) && a?.selfAwareness === 1) return { step: 2, reason: 'c3known' }
  if (c.has(1)) return { step: 1, reason: 'c1' }
  if (c.has(2)) return { step: 1, reason: 'c2' }
  if (c.has(3)) return { step: 1, reason: 'c3' }
  return null
}
