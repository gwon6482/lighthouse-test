// 보던 직업 열쇠(정19) — 이 탭에 코드 하나, 꺼내면 지움, 계정이 바뀌어도(가입·로그인) 남는다(G3)
import { describe, it, expect, beforeEach, vi } from 'vitest'

const m: Record<string, string> = {}
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => m[k] ?? null,
  setItem: (k: string, v: string) => { m[k] = String(v) },
  removeItem: (k: string) => { delete m[k] },
})
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })

const { RETURN_JOB_KEY, rememberReturnJob, takeReturnJob, takeReturnJobRoute, dropReturnJob } = await import('../returnJob')
const scope = await import('../accountScope')

describe('returnJob', () => {
  beforeEach(() => { for (const k of Object.keys(m)) delete m[k] })

  it('직업 코드 하나만 덮어쓴다(목록을 쌓지 않는다)', () => {
    rememberReturnJob('123456')
    rememberReturnJob('654321')
    expect(m[RETURN_JOB_KEY]).toBe('654321')
  })

  it('6자리 숫자가 아니면 적지 않는다', () => {
    rememberReturnJob('abc')
    rememberReturnJob('/onboarding')
    rememberReturnJob(undefined)
    expect(m[RETURN_JOB_KEY]).toBeUndefined()
  })

  it('꺼내면 지운다', () => {
    rememberReturnJob('123456')
    expect(takeReturnJob()).toBe('123456')
    expect(takeReturnJob()).toBeNull()
  })

  it('모양이 틀린 값이 들어 있으면 버린다', () => {
    m[RETURN_JOB_KEY] = 'javascript:alert(1)'
    expect(takeReturnJobRoute()).toBeNull()
    expect(m[RETURN_JOB_KEY]).toBeUndefined()
  })

  it('직업 상세 주소와 돌아온 표시를 준다', () => {
    rememberReturnJob('123456')
    expect(takeReturnJobRoute()).toEqual({ path: '/career-encyclopedia/job/123456', state: { lhReturned: true } })
  })

  it('계정 사본 목록에 없고, 계정이 바뀌어도(clearAccountScope) 남는다(G3)', () => {
    expect([...scope.ACCOUNT_LOCAL_KEYS, ...scope.ACCOUNT_SESSION_KEYS]).not.toContain(RETURN_JOB_KEY)
    rememberReturnJob('123456')
    scope.clearAccountScope()
    expect(m[RETURN_JOB_KEY]).toBe('123456')
  })

  it('dropReturnJob 은 지우기만', () => {
    rememberReturnJob('123456')
    dropReturnJob()
    expect(m[RETURN_JOB_KEY]).toBeUndefined()
  })
})
