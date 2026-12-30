// S4 건너뛰기의 예시 걸음 옮기기(LHT-093 2단계) — 진로설계 startFrom 과 같게: 새 id, 나란히 짝도 새 id, 원본과 따로
import { describe, it, expect } from 'vitest'
import type { Project } from '@/modules/career-design/types/career-design'
import { copyProjects } from '../qaForwardDesign'

const step = (id: string, extra: Partial<Project> = {}): Project => ({
  id, category: 'knowledge', name: id, goal: '', days: ['월', '수'], duration: 60, priority: 'normal',
  notification: false, missedNotification: true, notificationTime: '09:00', memo: '',
  weeks: 4, curriculum: [{ week: 1, title: '1주', description: '', items: ['a'] }], ...extra,
} as Project)

describe('copyProjects', () => {
  it('걸음마다 새 id 를 붙이고 나란히 짝도 새 id 로 잇는다', () => {
    const src = [step('A', { alongside: 'B' }), step('B', { alongside: 'A' }), step('C')]
    const out = copyProjects({ projects: src })
    const [a, b, c] = out
    expect(new Set(out.map((p) => p.id)).size).toBe(3)
    for (const [o, s] of [[a, 'A'], [b, 'B'], [c, 'C']] as const) expect(o!.id.startsWith(`${s}-`)).toBe(true)
    expect(a!.alongside).toBe(b!.id)
    expect(b!.alongside).toBe(a!.id)
    expect('alongside' in c!).toBe(false)
  })

  it('목록 밖을 가리키는 짝은 떼고, 요일·커리큘럼은 원본과 따로 둔다', () => {
    const src = [step('A', { alongside: 'Z' })]
    const [a] = copyProjects({ projects: src })
    expect('alongside' in a!).toBe(false)
    a!.days.push('금')
    a!.curriculum![0]!.items!.push('b')
    expect(src[0]!.days).toEqual(['월', '수'])
    expect(src[0]!.curriculum![0]!.items).toEqual(['a'])
  })
})
