// '가입 직후' 표시(2026-12-09 ◇O) — 진로 여정 시작 화면의 정18 권유('여기부터 해 보면 어때요')를 가입 직후 첫 화면에서만 보이려고.
// 이 탭에만 둔다(sessionStorage): 같은 탭에서 새로 고치거나 돌아와도 보이고, 앱을 다시 열거나 다른 기기에서는 보이지 않는다.
// 서버 값·시각으로 판정하지 않는다. 계정이 바뀌면 지운다(accountScope ACCOUNT_SESSION_KEYS).
// ⚠️ 켜는 곳은 가입 위저드를 마친 뒤 — 이메일 가입은 setAuth 가 계정 사본을 먼저 비우므로 그 뒤에 켠다.
export const JUST_SIGNED_UP_KEY = 'lh_just_signed_up'

export function markJustSignedUp(): void {
  try { sessionStorage.setItem(JUST_SIGNED_UP_KEY, '1') } catch { /* 저장소를 못 쓰면 표시만 없다 */ }
}

export function isJustSignedUp(): boolean {
  try { return sessionStorage.getItem(JUST_SIGNED_UP_KEY) === '1' } catch { return false }
}
