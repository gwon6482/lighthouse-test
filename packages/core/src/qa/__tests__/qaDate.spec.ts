// 날짜 옮기기 계산(LHT-093) — 달 넘김·주차
import { describe, it, expect } from 'vitest'
import { shiftDateKey, shortDateLabel, weekNumberOf, weekStartKey } from '../qaDate'

describe('qaDate', () => {
  it('하루·한 주를 달과 해를 넘겨 옮긴다', () => {
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDateKey('2026-03-01', -1)).toBe('2026-02-28')
    expect(shiftDateKey('2026-12-28', 7)).toBe('2027-01-04')
  })
  it('N주차 첫날은 시작일 + (N-1)×7일, 1 미만은 1주차', () => {
    expect(weekStartKey('2026-12-02', 1)).toBe('2026-12-02')
    expect(weekStartKey('2026-12-02', 3)).toBe('2026-12-16')
    expect(weekStartKey('2026-12-02', 0)).toBe('2026-12-02')
  })
  it('주차를 센다(시작 전 0)', () => {
    expect(weekNumberOf('2026-12-02', '2026-12-01')).toBe(0)
    expect(weekNumberOf('2026-12-02', '2026-12-02')).toBe(1)
    expect(weekNumberOf('2026-12-02', '2026-12-08')).toBe(1)
    expect(weekNumberOf('2026-12-02', '2026-12-09')).toBe(2)
    expect(weekNumberOf('2026-12-02', weekStartKey('2026-12-02', 10))).toBe(10)
  })
  it('배지 글자', () => {
    expect(shortDateLabel('2026-12-31')).toBe('12/31(목)')
  })
})
