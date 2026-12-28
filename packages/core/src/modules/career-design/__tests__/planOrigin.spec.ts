import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Router } from 'vue-router'

// 계획을 만든 방법(origin, 2026-12-28 LHT-083) — 처음 만들 때(POST) 한 번만 보내고, 고칠 때(PUT)는 보내지 않는다
const calls: { m: string; url: string; body?: Record<string, unknown> }[] = []
vi.mock('@/shared/api', () => {
  const rec = (m: string) => async (url: string, body?: Record<string, unknown>) => {
    calls.push({ m, url, body })
    if (m === 'post' && url === '/api/career-plan') return { data: { plan: { planId: 'NEW' } } }
    return { data: {} }
  }
  return { req: { get: rec('get'), post: rec('post'), put: rec('put'), delete: rec('delete') } }
})

const { useCareerDesign } = await import('../composables/useCareerDesign')
const { startManualPlan } = await import('../composables/startManualPlan')
const router = { push: vi.fn() } as unknown as Router
const created = () => calls.find((c) => c.m === 'post' && c.url === '/api/career-plan')

describe('계획을 만든 방법(origin)', () => {
  const cd = useCareerDesign()
  beforeEach(() => {
    cd.resetDraftPlan()
    calls.length = 0
  })

  it('직접 설계로 시작하면 계획을 만들 때 manual 을 보낸다', async () => {
    startManualPlan(router, '간호사')
    expect(cd.draftPlan.origin).toBe('manual')
    expect(await cd.finalizePlan()).toBe(true)
    expect(created()?.body?.origin).toBe('manual')
  })

  it('예시 계획을 고쳐서 시작한 초안(edit)도 그대로 보낸다', async () => {
    cd.draftPlan.origin = 'edit'
    await cd.finalizePlan()
    expect(created()?.body?.origin).toBe('edit')
  })

  it('새로 시작하면 지난 초안의 방법이 남지 않는다 — 모르면 보내지 않는다', async () => {
    cd.draftPlan.origin = 'edit'
    cd.resetDraftPlan()
    expect(cd.draftPlan.origin).toBeUndefined()
    await cd.finalizePlan()
    expect(created()?.body).not.toHaveProperty('origin')
  })

  it('이미 서버에 있는 계획을 고칠 때(PUT)는 보내지 않는다', async () => {
    cd.draftPlan.planId = 'P1'
    cd.draftPlan.origin = 'manual'
    await cd.syncPlanStep1()
    expect(created()).toBeUndefined()
    const put = calls.find((c) => c.m === 'put' && c.url === '/api/career-plan/P1')
    expect(put?.body).not.toHaveProperty('origin')
  })
})
