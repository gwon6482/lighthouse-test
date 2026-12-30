import { describe, expect, it } from 'vitest'
import { RULE_VERSION, normalizeConcerns, startHint } from '../lib/startHint'

// 정18 대응표 판 1. 판이 바뀌면 이 파일은 두고 새 판의 시험을 따로 만든다.
describe('startHint 판 1', () => {
  it('판 번호는 1이다', () => {
    expect(RULE_VERSION).toBe(1)
  })

  it.each([
    [[4], 1, { step: 2, reason: 'c4' }],
    [[5], 3, { step: 2, reason: 'c5' }],
    [[4, 5], 2, { step: 2, reason: 'c4' }],
    [[1, 4], 4, { step: 2, reason: 'c4' }],
    [[6, 4], 2, { step: 2, reason: 'c4' }],
    [[3], 1, { step: 2, reason: 'c3known' }],
    [[3], 2, { step: 1, reason: 'c3' }],
    [[1, 3], 1, { step: 1, reason: 'c1' }],
    [[2, 3], 1, { step: 1, reason: 'c2' }],
    [[1], 4, { step: 1, reason: 'c1' }],
    [[2], 1, { step: 1, reason: 'c2' }],
  ])('고민 %j · 아는 정도 %i → %j', (concerns, selfAwareness, want) => {
    expect(startHint({ status: 1, concerns, selfAwareness })).toEqual(want)
  })

  it('아는 정도(Q3)만 답했으면 표시하지 않는다', () => {
    expect(startHint({ selfAwareness: 1 })).toBeNull()
  })

  it('6만 골랐거나 답이 없으면 표시하지 않는다', () => {
    expect(startHint({ concerns: [6], selfAwareness: 1 })).toBeNull()
    expect(startHint({ concerns: [] })).toBeNull()
    expect(startHint(null)).toBeNull()
    expect(startHint({ concerns: [9, 'x' as unknown as number] })).toBeNull()
  })

  it('지금 상황(Q1)은 결과를 바꾸지 않는다', () => {
    for (const status of [1, 2, 3, 4, null]) {
      expect(startHint({ status, concerns: [3], selfAwareness: 1 })).toEqual({ step: 2, reason: 'c3known' })
    }
  })

  it('정리 규칙 — 모르는 값은 버리고, 6이 다른 답과 함께면 6을 버린다', () => {
    expect(normalizeConcerns([6, 2, 2, 7])).toEqual([2])
    expect(normalizeConcerns([6])).toEqual([6])
    expect(normalizeConcerns('3')).toEqual([])
  })

  // 전체 입력 조합: 지금 상황 5(1~4 · 답 없음) × 고민 33(1~5의 부분집합 32 — 빈 것 = 답 없음 — + 6만) × 아는 정도 4(1~3 · 답 없음) = 660.
  // 줄 꼴: '지금 상황|고민|아는 정도 → 단계:이유 열쇠'. 답 없음은 '-'
  it('전체 660가지 조합의 결과표', () => {
    const subsets: number[][] = [[6]]
    for (let m = 0; m < 32; m++) subsets.push([1, 2, 3, 4, 5].filter((_, i) => m & (1 << i)))
    const rows: string[] = []
    for (const status of [1, 2, 3, 4, null])
      for (const concerns of subsets)
        for (const selfAwareness of [1, 2, 3, null]) {
          const h = startHint({ status, concerns, selfAwareness })
          rows.push(`${status ?? '-'}|${concerns.join(',') || '-'}|${selfAwareness ?? '-'} → ${h ? `${h.step}:${h.reason}` : '없음'}`)
        }
    expect(rows).toHaveLength(660)
    expect(rows).toMatchSnapshot()
  })
})
