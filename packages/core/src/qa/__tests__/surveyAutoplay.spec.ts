// 검사 자동 진행의 답 만들기(LHT-093) — 같은 씨앗이면 문항 순서와 무관하게 같은 답, 답은 검사 화면이 받는 값만
import { describe, it, expect } from 'vitest'
import type { PageInfo } from '@/modules/survey/types/survey'
import { answerPage, newSeed, seededUnit } from '../surveyAutoplay'

const q = (id: string) => ({ question_num: id, question_id: id, question_text: id })
const scalePage = (ids: string[]): PageInfo => ({ part: 'T1', pageKey: 'T1-1', pageNumber: 1, type: 'scale', questions: ids.map(q) })
const itemPage = (type: PageInfo['type'], n: number): PageInfo => ({
  part: 'T2', pageKey: `${type}-1`, pageNumber: 2, type,
  items: Array.from({ length: n }, (_, i) => ({ item_id: `I${i + 1}` })),
})

describe('answerPage — 검사 자동 진행', () => {
  it('같은 씨앗이면 문항 순서가 바뀌어도 문항마다 같은 답을 준다', () => {
    const ids = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5']
    const a = answerPage(scalePage(ids), 5, 1234)
    const b = answerPage(scalePage([...ids].reverse()), 5, 1234)
    expect(a).toEqual(b)
  })

  it('척도 답은 그 척도의 보기 값만 쓴다', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `Q${i}`)
    for (const [scale, allowed] of [[2, ['X', 'O']], [5, ['A', 'B', 'C', 'D', 'E']], [10, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']]] as const) {
      const ans = answerPage(scalePage(ids), scale, 77)
      if (ans.kind !== 'scale') throw new Error('scale 이어야 한다')
      expect(Object.keys(ans.values)).toHaveLength(ids.length)
      for (const v of Object.values(ans.values)) expect(allowed).toContain(v)
    }
  })

  it('씨앗이 다르면 답이 달라진다', () => {
    const ids = Array.from({ length: 20 }, (_, i) => `Q${i}`)
    expect(answerPage(scalePage(ids), 5, 1)).not.toEqual(answerPage(scalePage(ids), 5, 2))
  })

  it('흥미 여럿 고르기는 늘 하나 이상 고른다', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const ans = answerPage(itemPage('multiSelect', 2), 5, seed)
      if (ans.kind !== 'multi') throw new Error('multi 이어야 한다')
      expect(ans.checked.length).toBeGreaterThan(0)
    }
  })

  it('가치관 순위는 서로 다른 셋을 고르고 나머지를 모두 순위 밖에 둔다', () => {
    const ans = answerPage(itemPage('priority', 9), 5, 42)
    if (ans.kind !== 'priority') throw new Error('priority 이어야 한다')
    const { priority_1, priority_2, priority_3, no_priority } = ans.value
    expect(new Set([priority_1, priority_2, priority_3]).size).toBe(3)
    expect(no_priority).toHaveLength(6)
    expect(new Set([priority_1, priority_2, priority_3, ...no_priority]).size).toBe(9)
  })

  it('업무 환경은 여섯 칸 모두 1~5', () => {
    const ans = answerPage(itemPage('threeChoice', 6), 5, 9)
    if (ans.kind !== 't3') throw new Error('t3 이어야 한다')
    const vals = Object.values(ans.value)
    expect(vals).toHaveLength(6)
    for (const v of vals) expect(v >= 1 && v <= 5 && Number.isInteger(v)).toBe(true)
  })

  it('표지 쪽에는 답을 넣지 않는다', () => {
    expect(answerPage({ part: 'T1', pageKey: 'intro', pageNumber: 0, type: 'partIntro' }, 5, 1)).toEqual({ kind: 'none' })
  })
})

describe('seededUnit·newSeed', () => {
  it('0 이상 1 미만이고 다시 불러도 같다', () => {
    const u = seededUnit(5, 'Q1')
    expect(u).toBeGreaterThanOrEqual(0)
    expect(u).toBeLessThan(1)
    expect(seededUnit(5, 'Q1')).toBe(u)
  })
  it('새 씨앗은 1~999999', () => {
    expect(newSeed(() => 0)).toBe(1)
    expect(newSeed(() => 0.9999999)).toBe(999999)
  })
})
