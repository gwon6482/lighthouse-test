// 목표 진로를 어디서 처음 정했는지(측정 칸 setFrom, 2026-12-28 LHT-083) — 서버는 처음 정할 때만 저장하고 바꿀 때는 무시한다.
// 정해진 값만 보낸다(주소·직업 코드는 보내지 않는다). 사본: 서버 lighthouse-api `config/startMeasure.js` TARGET_SET_FROM
//   journey: 진로 여정 시작(/main/before)에서 간 진로백과 · design: 진로계획 첫 화면에서 가거나 직접 적음
//   return: 가입 뒤 보던 직업 상세(정19 띠 — 걸음 ①-다에서 보낸다) · browse: 그 밖의 진로백과
export type TargetSetFrom = 'journey' | 'browse' | 'design' | 'return'

/** 직업 상세의 '목표진로로 설정'이 어디서 왔는지 — 복귀 표시(lh_target_return)로 가른다 */
export function targetSetFromReturn(returnTo: string | null): TargetSetFrom {
  if (returnTo === '/main/before') return 'journey'
  if (returnTo === '/career-design') return 'design'
  return 'browse'
}
