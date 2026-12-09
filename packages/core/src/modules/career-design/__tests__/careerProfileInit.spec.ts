import { describe, expect, it } from 'vitest'
import { hasAnything, initialDraft } from '../composables/useCareerProfile'

// 학년을 미리 채우지 않는다(2026-12-09 정20-D · 법률 F1, LHT-082) — 내 진로상황 단계·마이페이지가 같은 첫 값을 쓴다
describe('내 진로상황 첫 값', () => {
  it('가입 때 대학생이라고 답했으면 학교만 채우고 학년은 비운다', () => {
    const { draft, prefilledSchool } = initialDraft(null, 2)
    expect(draft.school).toBe('college')
    expect(draft.year).toBeUndefined()
    expect(prefilledSchool).toBe('college')
  })
  it('비운 채 저장하면 학교만 저장된다(학년 칸이 없다)', () => {
    const { draft } = initialDraft(null, 2)
    expect(hasAnything(draft)).toBe(true)
    expect('year' in draft).toBe(false)
  })
  it('적어 둔 것이 있으면 그대로 — 학년이 없으면 없는 채로, 가입 답 표시는 없다', () => {
    const saved = { school: 'college' as const, relatedJobs: [], has: [], records: [] }
    const r = initialDraft(saved, 2)
    expect(r.draft).toEqual(saved)
    expect(r.draft).not.toBe(saved)
    expect(r.prefilledSchool).toBeUndefined()
  })
  it('가입 답으로 학교를 알 수 없으면(3·4·답 없음) 아무것도 채우지 않는다', () => {
    for (const s of [3, 4, null]) expect(initialDraft(null, s)).toEqual({ draft: { relatedJobs: [], has: [], records: [] }, prefilledSchool: undefined })
  })
})
