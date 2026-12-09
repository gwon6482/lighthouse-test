import { describe, expect, it } from 'vitest'
import { CSAT_REFS, CSAT_WINDOWS, csatAskOpen } from '../lib/csat'
import { yearLabel, yearOptions, schoolSummary } from '../composables/useCareerProfile'

// 2026-12-09 정20-D·F(LHT-082 ①-나)
describe('수능 물음 — 고3에게만, 수능 창 안에서만', () => {
  it('2026-11-19(수능일) ~ 2027-02-28', () => {
    expect(csatAskOpen(new Date(2026, 10, 18), 'high', 3)).toBe(false)
    expect(csatAskOpen(new Date(2026, 10, 19), 'high', 3)).toBe(true)
    expect(csatAskOpen(new Date(2026, 11, 9), 'high', 3)).toBe(true)
    expect(csatAskOpen(new Date(2027, 1, 28), 'high', 3)).toBe(true)
    expect(csatAskOpen(new Date(2027, 2, 1), 'high', 3)).toBe(false)
  })
  it('고1·2 · 학년 없음 · 대학생에게는 없다', () => {
    for (const [s, y] of [['high', 1], ['high', 2], ['high', undefined], ['college', 3], ['hs_grad', 3]] as const) expect(csatAskOpen(new Date(2026, 11, 9), s, y)).toBe(false)
  })
  it('창은 한곳의 표 · 수능 걸음은 셋', () => {
    expect(CSAT_WINDOWS.length).toBeGreaterThan(0)
    expect(CSAT_REFS).toEqual(['cp.csat-concept', 'cp.csat-past', 'cp.csat-final'])
  })
})

describe('학년 칩', () => {
  it('4년 이하 과정·목표 없음 1·2·3·4+ · 5년 1~5+ · 6년 1~6+ · 고등학생 1·2·3 · 그 밖의 학교 없음', () => {
    expect(yearOptions('college').map((o) => o.label)).toEqual(['1', '2', '3', '4+'])
    expect(yearOptions('college', 2).map((o) => o.label)).toEqual(['1', '2', '3', '4+'])
    expect(yearOptions('college', 5).map((o) => o.label)).toEqual(['1', '2', '3', '4', '5+'])
    expect(yearOptions('college', 6).map((o) => [o.value, o.label])).toEqual([[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6+']])
    expect(yearOptions('high').map((o) => o.label)).toEqual(['1', '2', '3'])
    expect(yearOptions('hs_grad')).toEqual([])
    expect(yearOptions('college', 9).length).toBe(6)   // 서버 상한(대학생 6)을 넘지 않는다
  })
  it('라벨 — 지금 학년 숫자(4도 4학년) · 고등학생도 요약에 학년', () => {
    expect(yearLabel(4)).toBe('4학년')
    expect(yearLabel(6)).toBe('6학년')
    expect(schoolSummary({ school: 'high', year: 3, relatedJobs: [], has: [], records: [] })).toBe('고등학생 3학년')
    expect(schoolSummary({ school: 'college', year: 5, major: '약학과', relatedJobs: [], has: [], records: [] })).toBe('대학생 5학년 · 약학과')
  })
})

describe('수능 답은 저장하지 않는다(결정 27)', async () => {
  const { useCsatAnswer } = await import('../composables/useCsatAnswer')
  const { clearAccountScope } = await import('@/shared/auth/accountScope')
  it('메모리에만 있고 계정이 바뀌면 비운다 · 기기 저장소에 쓰지 않는다', () => {
    const before = typeof localStorage === 'undefined' ? 0 : localStorage.length
    const { csatAnswer } = useCsatAnswer()
    csatAnswer.value = 'took'
    expect(useCsatAnswer().csatAnswer.value).toBe('took')
    clearAccountScope()
    expect(csatAnswer.value).toBeNull()
    if (typeof localStorage !== 'undefined') expect(localStorage.length).toBe(before)
  })
})
