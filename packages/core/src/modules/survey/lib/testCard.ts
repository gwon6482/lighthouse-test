// 홈의 '나를 알아보기' 카드를 닫았는지(정8, 2026-12-30 LHT-072 ①-다) — 닫으면 그 기기에서 다시 띄우지 않는다.
// 계정에 딸린 기기 사본이라 계정이 바뀌면 지운다(accountScope ACCOUNT_LOCAL_KEYS) — 다른 계정이 이 표시를 물려받지 않게.
export const TEST_CARD_CLOSED_KEY = 'lh_test_card_closed'

export function isTestCardClosed(): boolean {
  try { return localStorage.getItem(TEST_CARD_CLOSED_KEY) === '1' } catch { return false }
}

export function closeTestCard(): void {
  try { localStorage.setItem(TEST_CARD_CLOSED_KEY, '1') } catch { /* 저장이 막히면 이번 화면에서만 닫힌다 */ }
}
