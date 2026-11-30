// 2026-11-30 사용성 QA #112 — 집중 목표 칩 순서(⑧) · 로드맵 시작일(⑥)
import { describe, expect, it } from 'vitest'
import { focusPresetChips } from '../lib/focusTimer'
import { startOnInWeek } from '@/modules/career-design/lib/projectDates'

describe('집중 목표 칩', () => {
  it('기본 칩만이면 15·25·50·90', () => {
    expect(focusPresetChips().map((c) => c.label)).toEqual(['15분', '25분', '50분', '90분'])
  })
  it('루틴의 1회 시간·바쁜 날 최소를 섞어 짧은 것부터', () => {
    const chips = focusPresetChips([{ min: 30, label: '30분' }, { min: 10, label: '바쁜 날 10분' }])
    expect(chips.map((c) => c.label)).toEqual(['바쁜 날 10분', '15분', '25분', '30분', '50분', '90분'])
  })
  it('같은 분은 하나만', () => {
    expect(focusPresetChips([{ min: 25, label: '바쁜 날 25분' }]).filter((c) => c.min === 25)).toEqual([{ min: 25, label: '바쁜 날 25분' }])
  })
})

describe('로드맵 시작일 — startOn', () => {
  // 계획 11/3(화) 시작, 주 = 화~월. 4주차 = 11/24~11/30
  const ctx = { startDate: '2026-11-03', reviewDay: '화' as const }
  it('놓인 첫 주 안이면 그날', () => {
    expect(startOnInWeek({ startOn: '2026-11-27' }, 4, ctx)).toBe('2026-11-27')
  })
  it('다른 주에 놓였거나 없으면 null(주 첫날부터)', () => {
    expect(startOnInWeek({ startOn: '2026-11-27' }, 5, ctx)).toBeNull()
    expect(startOnInWeek({}, 4, ctx)).toBeNull()
    expect(startOnInWeek({ startOn: '' }, 4, ctx)).toBeNull()
  })
})
