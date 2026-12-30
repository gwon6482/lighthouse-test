// 보던 직업으로 돌아오기(2026-12-09 정19 · handoff 4-4) — 진로백과를 보다 가입·로그인한 사람을 그 직업 상세로 다시 데려간다.
//
// 법률 후속 2절 · G3:
//   - 이 탭에만(sessionStorage), 값은 직업 코드 하나(6자리 숫자). 덮어쓰기만 한다(본 목록·시각을 쌓지 않는다). 서버로 보내지 않는다.
//   - 로그인 뒤 돌아갈 곳(lh_after_login, afterLogin.ts)과 다른 열쇠 — 새 가입 때 그 열쇠를 지워도 이 칸은 남는다.
//   - ⚠️ 계정 사본 목록(accountScope ACCOUNT_LOCAL_KEYS · ACCOUNT_SESSION_KEYS)에 넣지 않는다. 넣으면 가입·로그인이
//     clearAccountScope() 로 쓰기 전에 지운다. 비회원 검사 열쇠(lh_guest_survey)를 빼 둔 것과 같은 원리다.
//   - 꺼내는 곳(환영 [시작하기] · 로그인 뒤 · 비밀번호를 바꾼 뒤)은 어디서든 꺼내면 바로 지운다.
// 돌아온 화면임은 이동 상태(history state)의 표시 하나로 알린다(◇P) — 직업 상세가 '보던 직업으로 돌아왔어요' 띠를 한 번 띄운다.
export const RETURN_JOB_KEY = 'lh_return_job'
export const RETURNED_STATE = 'lhReturned'

const JOB_CODE = /^\d{6}$/

/** 비회원이 직업 상세에서 검사·가입·로그인으로 넘어갈 때 — 그 직업 코드로 덮어쓴다 */
export function rememberReturnJob(jobCode: unknown): void {
  if (typeof jobCode !== 'string' || !JOB_CODE.test(jobCode)) return
  try { sessionStorage.setItem(RETURN_JOB_KEY, jobCode) } catch { /* 저장이 막히면 돌아오지 않을 뿐 */ }
}

/** 꺼내고 지운다. 없거나 모양이 틀리면 null */
export function takeReturnJob(): string | null {
  try {
    const v = sessionStorage.getItem(RETURN_JOB_KEY)
    sessionStorage.removeItem(RETURN_JOB_KEY)
    return v && JOB_CODE.test(v) ? v : null
  } catch {
    return null
  }
}

/** 지우기만 — 비회원 검사를 이어 결과지로 가는 새 가입(두 곳으로 돌아갈 수 없다) */
export function dropReturnJob(): void {
  try { sessionStorage.removeItem(RETURN_JOB_KEY) } catch { /* 없음 */ }
}

/** 꺼내서 직업 상세로 갈 이동 — 없으면 null. state 의 표시로 직업 상세가 '돌아왔어요' 띠를 띄운다 */
export function takeReturnJobRoute(): { path: string; state: Record<string, boolean> } | null {
  const code = takeReturnJob()
  return code ? { path: `/career-encyclopedia/job/${code}`, state: { [RETURNED_STATE]: true } } : null
}
