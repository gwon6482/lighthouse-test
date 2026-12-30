// 진로 여정 상태 판정(2026-12-09 handoff 4-2 · 4-5) — 진로 여정 시작 화면의 두 단계와 홈의 한 줄 카드가 함께 쓴다.
// 화면과 무관한 순수 함수다. 재료는 지금 있는 조회 셋(검사 목록 · 목표 진로 · 진행 중인 계획)과
// 목표 직업의 예시 계획 유무, 그 기기에서 검사 권유 카드를 닫았는지(정8)뿐이다. 새 서버 일이 없다.

export type Step1State = 'todo' | 'done'
/** 목표 없음 · 목표 있음+예시 계획 있음(빠른 길) · 목표 있음+예시 계획 없음(직접 설계) */
export type Step2State = 'pick' | 'quick' | 'manual'
/** 한 줄 카드 — 계획 없음이면 다음 할 곳, 계획 있음이면 검사 권유(닫을 수 있다) */
export type JourneyCard = 'journey' | 'pickTarget' | 'makeToday' | 'makePlan' | 'test'

export interface JourneyInput {
  hasSurvey: boolean
  /** 목표 진로가 있으면 그 종류. 없으면 null */
  targetType: 'jobCode' | 'custom' | null
  /** 목표 직업의 예시 계획(진로계획 라이브러리)이 있는가 — 직접 적은 목표는 늘 false */
  hasLibraryPlan: boolean
  hasActivePlan: boolean
  /** 그 기기에서 검사 권유 카드를 닫았는가(정8) */
  testCardDismissed: boolean
}

export interface JourneyState {
  step1: Step1State
  step2: Step2State
  card: JourneyCard | null
}

function step2Of(i: JourneyInput): Step2State {
  if (!i.targetType) return 'pick'
  return i.targetType === 'jobCode' && i.hasLibraryPlan ? 'quick' : 'manual'
}

function cardOf(i: JourneyInput, step2: Step2State): JourneyCard | null {
  if (i.hasActivePlan) return !i.hasSurvey && !i.testCardDismissed ? 'test' : null
  if (step2 === 'quick') return 'makeToday'
  if (step2 === 'manual') return 'makePlan'
  return i.hasSurvey ? 'pickTarget' : 'journey'
}

export function journeyState(i: JourneyInput): JourneyState {
  const step2 = step2Of(i)
  return { step1: i.hasSurvey ? 'done' : 'todo', step2, card: cardOf(i, step2) }
}
