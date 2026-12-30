import { describe, it, expect, beforeEach, vi } from 'vitest'

const m: Record<string, string> = {}
vi.stubGlobal('localStorage', {
  getItem: (k: string) => (k in m ? m[k] : null),
  setItem: (k: string, v: string) => { m[k] = String(v) },
  removeItem: (k: string) => { delete m[k] },
})
import { closeTestCard, isTestCardClosed, TEST_CARD_CLOSED_KEY } from '../lib/testCard'
import { ACCOUNT_LOCAL_KEYS, clearAccountDeviceKeys } from '@/shared/auth/accountScope'

describe('홈 나를 알아보기 카드 닫기(정8)', () => {
  beforeEach(() => { for (const k of Object.keys(m)) delete m[k] })

  it('닫기 전에는 닫히지 않았다고 본다', () => {
    expect(isTestCardClosed()).toBe(false)
  })

  it('닫으면 그 기기에서 닫힌 채로 남는다', () => {
    closeTestCard()
    expect(isTestCardClosed()).toBe(true)
  })

  it('계정에 딸린 사본이라 계정이 바뀌면 지운다', () => {
    expect(ACCOUNT_LOCAL_KEYS).toContain(TEST_CARD_CLOSED_KEY)
    closeTestCard()
    clearAccountDeviceKeys()
    expect(isTestCardClosed()).toBe(false)
  })
})
