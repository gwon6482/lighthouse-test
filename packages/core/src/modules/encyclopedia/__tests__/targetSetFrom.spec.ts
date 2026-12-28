import { describe, it, expect } from 'vitest'
import { targetSetFromReturn } from '../lib/targetSetFrom'

describe('목표 진로를 정한 곳(setFrom)', () => {
  it('진로 여정 시작에서 간 진로백과면 journey', () => {
    expect(targetSetFromReturn('/main/before')).toBe('journey')
  })

  it('진로계획 첫 화면에서 갔으면 design', () => {
    expect(targetSetFromReturn('/career-design')).toBe('design')
  })

  it('복귀 표시가 없거나 모르는 주소면 browse — 주소를 그대로 보내지 않는다', () => {
    expect(targetSetFromReturn(null)).toBe('browse')
    expect(targetSetFromReturn('')).toBe('browse')
    expect(targetSetFromReturn('/career-encyclopedia/job/123')).toBe('browse')
  })
})
