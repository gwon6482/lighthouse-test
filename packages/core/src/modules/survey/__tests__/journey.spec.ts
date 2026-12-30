// 진로 여정 상태 판정 — handoff 4-2 단계 상태표 · 4-5 한 줄 카드 상태표(여섯 줄)
import { describe, it, expect } from 'vitest'
import { journeyState, type JourneyInput } from '../lib/journey'

const base: JourneyInput = { hasSurvey: false, targetType: null, hasLibraryPlan: false, hasActivePlan: false, testCardDismissed: false }
const st = (p: Partial<JourneyInput>) => journeyState({ ...base, ...p })

describe('journeyState — 두 단계', () => {
  it('검사를 했으면 1단계는 완료, 안 했으면 할 일', () => {
    expect(st({}).step1).toBe('todo')
    expect(st({ hasSurvey: true }).step1).toBe('done')
  })

  it('1단계를 안 해도 2단계 상태는 목표로만 정한다', () => {
    expect(st({}).step2).toBe('pick')
    expect(st({ targetType: 'jobCode', hasLibraryPlan: true }).step2).toBe('quick')
  })

  it('예시 계획이 없는 직업이나 직접 적은 목표는 직접 설계로', () => {
    expect(st({ targetType: 'jobCode', hasLibraryPlan: false }).step2).toBe('manual')
    expect(st({ targetType: 'custom', hasLibraryPlan: true }).step2).toBe('manual')
  })
})

describe('journeyState — 한 줄 카드(4-5 상태표)', () => {
  it('계획 없음 · 검사 없음 · 목표 없음 → 진로 여정 시작하기', () => {
    expect(st({}).card).toBe('journey')
  })
  it('계획 없음 · 검사 있음 · 목표 없음 → 목표 진로 고르기', () => {
    expect(st({ hasSurvey: true }).card).toBe('pickTarget')
  })
  it('계획 없음 · 목표 있음 · 예시 계획 있음 → 오늘 할 일 만들기(검사 유무와 상관없이)', () => {
    expect(st({ targetType: 'jobCode', hasLibraryPlan: true }).card).toBe('makeToday')
    expect(st({ hasSurvey: true, targetType: 'jobCode', hasLibraryPlan: true }).card).toBe('makeToday')
  })
  it('계획 없음 · 목표 있음 · 예시 계획 없음 → 계획 세우기', () => {
    expect(st({ targetType: 'custom' }).card).toBe('makePlan')
  })
  it('계획 있음 · 검사 없음 · 닫지 않음 → 나를 알아보기', () => {
    expect(st({ hasActivePlan: true, targetType: 'jobCode', hasLibraryPlan: true }).card).toBe('test')
  })
  it('계획 있음 · 검사 있음, 또는 닫음 → 카드 없음', () => {
    expect(st({ hasActivePlan: true, hasSurvey: true }).card).toBeNull()
    expect(st({ hasActivePlan: true, testCardDismissed: true }).card).toBeNull()
  })
  it('계획이 없을 때는 닫음 값을 보지 않는다', () => {
    expect(st({ testCardDismissed: true }).card).toBe('journey')
  })
})
