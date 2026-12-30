// 빠른 길 화면 글 — 정4 상자 첫 걸음 줄(괄호·조사)과 정5 알림
import { describe, it, expect } from 'vitest'
import { firstStepLine, startedToast } from '../lib/quickStart'

const weeks = (n: number) => Array.from({ length: n }, () => ({}))

describe('firstStepLine', () => {
  it('받침 없는 이름 — 예요', () => {
    expect(firstStepLine({ name: '수능 개념 다지기', days: [1, 2, 3], curriculum: weeks(8) })).toBe('첫 걸음은 수능 개념 다지기(8주·주 3회)예요.')
  })
  it('받침 있는 이름 — 이에요', () => {
    expect(firstStepLine({ name: '기본간호술 실습', days: [1], curriculum: weeks(4) })).toMatch(/^첫 걸음은 기본간호술 실습\(.+·주 1회\)이에요\.$/)
  })
  it('이름 끝에 괄호가 있으면 괄호를 하나로 합친다', () => {
    const line = firstStepLine({ name: '수능 개념 다지기(국어·수학·영어·탐구)', days: [1, 2, 3, 4, 5, 6], curriculum: weeks(20) })
    expect(line).toMatch(/^첫 걸음은 수능 개념 다지기\(국어·수학·영어·탐구 · .+·주 6회\)예요\.$/)
    expect(line.match(/\(/g)).toHaveLength(1)
  })
})

describe('startedToast', () => {
  it('직업 이름으로', () => {
    expect(startedToast('간호사')).toBe('간호사 계획을 시작했어요')
    expect(startedToast('')).toBe('계획을 시작했어요')
  })
})
