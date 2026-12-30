// 날짜 옮기기 계산(LHT-093) — 주차는 앱의 주 규칙(usePlanTimeline: 1주차는 시작일 ~ 첫 리뷰일 전날 7~13일, 그 뒤 7일씩)
import { describe, it, expect } from 'vitest'
import { shiftDateKey, shortDateLabel, weekNumberOf, weekStartKey } from '../qaDate'

// 2026-12-02 는 수요일. 리뷰 요일 월 → 첫 리뷰일 12-14(월), 1주차 = 12-02 ~ 12-13(12일)
const START = '2026-12-02'

describe('qaDate', () => {
  it('하루·한 주를 달과 해를 넘겨 옮긴다', () => {
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDateKey('2026-03-01', -1)).toBe('2026-02-28')
    expect(shiftDateKey('2026-12-28', 7)).toBe('2027-01-04')
  })

  it('N주차 첫날 — 시작 수요일·리뷰 월요일: 1주차는 시작일, 2주차는 첫 리뷰일(12-14), 그 뒤 7일씩', () => {
    expect(weekStartKey(START, 1, '월')).toBe('2026-12-02')
    expect(weekStartKey(START, 2, '월')).toBe('2026-12-14')
    expect(weekStartKey(START, 3, '월')).toBe('2026-12-21')
    expect(weekStartKey(START, 0, '월')).toBe('2026-12-02')
  })

  it('리뷰 요일이 비면 월요일로 센다(진로달성 스토어와 같게)', () => {
    expect(weekStartKey(START, 2, '')).toBe('2026-12-14')
    expect(weekNumberOf(START, '2026-12-14', undefined)).toBe(2)
  })

  it('주차를 센다 — 시작 전 0, 1주차는 13일까지, 첫 리뷰일부터 2주차', () => {
    expect(weekNumberOf(START, '2026-12-01', '월')).toBe(0)
    expect(weekNumberOf(START, '2026-12-02', '월')).toBe(1)
    expect(weekNumberOf(START, '2026-12-13', '월')).toBe(1)
    expect(weekNumberOf(START, '2026-12-14', '월')).toBe(2)
    expect(weekNumberOf(START, '2026-12-21', '월')).toBe(3)
    for (const n of [1, 2, 5, 10]) expect(weekNumberOf(START, weekStartKey(START, n, '월')!, '월')).toBe(n)
  })

  it('다른 리뷰 요일도 앱 규칙대로 — 시작 수요일·리뷰 수요일이면 7일씩', () => {
    expect(weekStartKey(START, 2, '수')).toBe('2026-12-09')
    expect(weekNumberOf(START, '2026-12-08', '수')).toBe(1)
  })

  it('시작일을 읽지 못하면(YYYY-MM 꼴 등) 첫날은 null, 주차는 0', () => {
    expect(weekStartKey('2026-12', 2, '월')).toBeNull()
    expect(weekNumberOf('2026-12', '2026-12-14', '월')).toBe(0)
    expect(weekNumberOf('', '2026-12-14', '월')).toBe(0)
  })

  it('배지 글자', () => {
    expect(shortDateLabel('2026-12-31')).toBe('12/31(목)')
  })
})
