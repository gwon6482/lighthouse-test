// LHT-008(2026-11-30) — 이번 주 목표 횟수(#94) · 첫 주 이름(④) · 할 일이 빈 주 제목(정할 것 5) · 프로젝트 빼기(⑨)
import { describe, expect, it } from 'vitest'
import { countWeekSlots, mdRange, meaningfulWeekTitle, weekLength, weekWordOf } from '../lib/weekGoal'
import { attachedRoutinesOf, dropTitle } from '../lib/dropProject'
import { weekDateRange } from '@/modules/career-design/composables/usePlanTimeline'
import type { Routine } from '@/modules/career-design/types/career-design'

// 시안의 예시 — 11/24(화) 시작, 결산 월요일 → 1주차 11/24~12/6(13일)
const START = '2026-11-24'
const DOW = ['일', '월', '화', '수', '목', '금', '토']

describe('이번 주 목표 — 일정에 놓인 날 세기', () => {
  const w1 = weekDateRange(START, 1, '월')
  it('1주차는 13일', () => {
    expect(w1).toEqual({ start: '2026-11-24', end: '2026-12-06' })
    expect(weekLength(w1)).toBe(13)
  })
  it('월~토 프로젝트 — 13일 중 일요일 빼고 11칸, 완료 2번(11/24·11/27)', () => {
    const c = countWeekSlots(w1, (d) => d.getDay() !== 0, (k) => k === '2026-11-24' || k === '2026-11-27')
    expect(c).toEqual({ total: 11, done: 2 })
  })
  it('일정에서 뺀 칸은 분모에서 빠진다(일정 그대로)', () => {
    const removed = new Set(['2026-12-01'])
    const c = countWeekSlots(w1, (d, k) => d.getDay() !== 0 && !removed.has(k), () => false)
    expect(c.total).toBe(10)
  })
  it('완료는 일정에 놓인 날만 센다(칸 없는 날의 기록은 넣지 않는다)', () => {
    const c = countWeekSlots(w1, (d) => ['월', '수', '금'].includes(DOW[d.getDay()]!), () => true)
    expect(c).toEqual({ total: 5, done: 5 })
  })
  it('기간이 없으면 0', () => {
    expect(countWeekSlots(null, () => true, () => true)).toEqual({ total: 0, done: 0 })
  })
})

describe('첫 주 이름', () => {
  it('7일이 아닌 1주차는 첫 주', () => {
    expect(weekWordOf(1, weekDateRange(START, 1, '월'))).toBe('첫 주')
  })
  it('딱 7일인 1주차·2주차부터는 이번 주', () => {
    // 월요일 시작·결산 월요일이면 1주차는 7일
    expect(weekWordOf(1, weekDateRange('2026-11-23', 1, '월'))).toBe('이번 주')
    expect(weekWordOf(2, weekDateRange(START, 2, '월'))).toBe('이번 주')
  })
  it('기간 글', () => {
    expect(mdRange(weekDateRange(START, 1, '월'))).toBe('11/24~12/6')
  })
})

describe('할 일이 빈 주의 제목', () => {
  it('뜻이 있는 제목은 그대로', () => {
    expect(meaningfulWeekTitle('직업상담사 2급', '교재 선정, 출제기준 확인, 직업상담 전반부(상담 이론)')).toBe('교재 선정, 출제기준 확인, 직업상담 전반부(상담 이론)')
    expect(meaningfulWeekTitle('퍼스널 MBA', '퍼스널 MBA - 1장')).toBe('퍼스널 MBA - 1장')
  })
  it('이름만 되풀이하거나 주차뿐이면 빈 글', () => {
    expect(meaningfulWeekTitle('라이트하우스 서비스 & 랜딩 개발', '라이트하우스 서비스 & 랜딩 개발 - 1주차')).toBe('')
    expect(meaningfulWeekTitle('토익', '3주차')).toBe('')
    expect(meaningfulWeekTitle('토익', '  ')).toBe('')
    expect(meaningfulWeekTitle('토익', undefined)).toBe('')
  })
})

describe('프로젝트 빼기', () => {
  const r = (id: string, projectId?: string, endedAt?: string): Routine => ({ id, name: id, days: ['월'], duration: 30, memo: '', projectId, endedAt })
  it('함께 하던 루틴 — 그 프로젝트에 붙은, 아직 안 끝난 것만', () => {
    const list = [r('a', 'p1'), r('b', 'p2'), r('c', 'p1', '2026-11-20'), r('d')]
    expect(attachedRoutinesOf(list, 'p1').map((x) => x.id)).toEqual(['a'])
  })
  it('확인 판 제목 조사', () => {
    expect(dropTitle('직업상담사 2급')).toBe('‘직업상담사 2급’을 계획에서 뺄까요?')
    expect(dropTitle('재무제표 읽기')).toBe('‘재무제표 읽기’를 계획에서 뺄까요?')
    expect(dropTitle('지원사업 사업계획서')).toBe('‘지원사업 사업계획서’를 계획에서 뺄까요?')
    expect(dropTitle('퍼스널 MBA')).toBe('‘퍼스널 MBA’를 계획에서 뺄까요?')
    expect(dropTitle('토익 공부')).toBe('‘토익 공부’를 계획에서 뺄까요?')
    expect(dropTitle('직무 경험')).toBe('‘직무 경험’을 계획에서 뺄까요?')
  })
})
