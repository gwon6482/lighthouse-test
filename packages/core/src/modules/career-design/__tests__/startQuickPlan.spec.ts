// 빠른 길(2026-12-09 handoff 4-3 · LHT-072 ①-다) — 들어가는 갈림(◇R 포함)과 저장(진행 중으로 · 다시 누르기 ◇A · 빠른 길 표시를 보내지 않음 F3)
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const calls: { m: string; url: string; body?: any }[] = []
let failOnce: string | null = null   // 이 주소의 다음 요청 하나를 실패시킨다
let failActive = false   // 진행 중으로 바꾸는 요청을 실패시킨다
let activePlans: { planId: string; status: string }[] = []
// 서버에 실제로 저장된 것 — 실패한 요청은 남지 않는다(다시 누를 때 빠진 것만 보내는지 본다)
let server: { projects: any[]; routines: { id: string }[] } = { projects: [], routines: [] }
vi.mock('@/shared/api', () => {
  const rec = (m: string) => async (url: string, body?: any) => {
    calls.push({ m, url, body })
    if (failOnce && url.endsWith(failOnce)) { failOnce = null; throw new Error('network') }
    if (failActive && m === 'put' && body?.status === 'active') throw new Error('network')
    if (m === 'get' && url === '/api/career-plan') return { data: { plans: activePlans } }
    if (m === 'get' && url.startsWith('/api/career-plan/')) return { data: { plan: { planId: url.split('/').pop(), status: 'active', projects: server.projects, routines: server.routines, timeline: [] } } }
    if (m === 'get') return { data: { records: [], entries: [], items: [], schedules: [] } }
    if (m === 'post' && url === '/api/career-plan') return { data: { plan: { planId: 'NEW1' } } }
    if (m === 'post' && url.includes('/weekly-schedule')) return { data: { schedule: null } }
    if (m === 'post' && url.endsWith('/projects/bulk')) { server.projects = body.projects; return { data: {} } }
    if (m === 'post' && url.endsWith('/routines')) { const r = { id: `SR${server.routines.length + 1}` }; server.routines.push(r); return { data: { routine: r } } }
    return { data: {} }
  }
  return { req: { get: rec('get'), post: rec('post'), put: rec('put'), delete: rec('delete') } }
})
const libPlan = vi.fn()
vi.mock('../composables/useHelperExamples', () => ({ loadLibraryPlan: (code: string) => libPlan(code) }))

const { useCareerDesign } = await import('../composables/useCareerDesign')
const { startQuickPlan, saveQuickPlan } = await import('../composables/startQuickPlan')

const router = { push: vi.fn(async () => {}), replace: vi.fn(async () => {}) } as any
const proj = (id: string) => ({ id, name: id, category: 'knowledge', goal: '', days: ['월'], duration: 60, priority: 'normal', notification: false, missedNotification: false, notificationTime: '', memo: '', curriculum: [] })

function fillQuickDraft() {
  const { draftPlan, draftTimeline, resetDraftPlan } = useCareerDesign()
  resetDraftPlan()
  draftPlan.name = '간호사 플랜'
  draftPlan.targetJob = '간호사'
  draftPlan.startDate = '2026-12-30'
  draftPlan.reviewDay = '수'
  draftPlan.origin = 'quick'
  draftPlan.quick = true
  draftPlan.projects = [proj('a') as any]
  draftTimeline.value = [{ week: 1, projects: [proj('a') as any] }] as any
}

beforeEach(() => {
  setActivePinia(createPinia())
  calls.length = 0
  failOnce = null
  failActive = false
  activePlans = []
  server = { projects: [], routines: [] }
  router.push.mockClear()
  libPlan.mockReset()
})

describe('startQuickPlan — 들어가는 갈림', () => {
  it('진행 중인 계획이 있으면 빠른 길로 보내지 않고 계획 상세로(◇R)', async () => {
    activePlans = [{ planId: 'OLD', status: 'active' }]
    expect(await startQuickPlan(router, { refType: 'jobCode', ref: '123456', title: '간호사' })).toBe('hasPlan')
    expect(router.push).toHaveBeenCalledWith('/career-design/plan/OLD')
    expect(libPlan).not.toHaveBeenCalled()
  })

  it('진로백과 직업에 예시 계획이 있으면 내 진로상황으로', async () => {
    libPlan.mockResolvedValue({ jobCode: '123456' })
    expect(await startQuickPlan(router, { refType: 'jobCode', ref: '123456', title: '간호사' })).toBe('situation')
    expect(router.push).toHaveBeenCalledWith('/career-design/situation')
  })

  it('예시 계획이 없거나 직접 적은 목표면 빈 계획에서 직접 설계로', async () => {
    libPlan.mockResolvedValue(null)
    expect(await startQuickPlan(router, { refType: 'jobCode', ref: '123456', title: '간호사' })).toBe('manual')
    expect(await startQuickPlan(router, { refType: 'custom', ref: '드론 조종사', title: '드론 조종사' })).toBe('manual')
    expect(router.push).toHaveBeenLastCalledWith('/career-design/plan/projects')
    expect(useCareerDesign().draftPlan.origin).toBe('manual')
  })
})

describe('saveQuickPlan — 저장', () => {
  it('만들고 → 타임라인 → 시작 요일 → 진행 중으로 바꾼다', async () => {
    fillQuickDraft()
    expect(await saveQuickPlan()).toBe(true)
    const writes = calls.filter((c) => c.m !== 'get').map((c) => `${c.m} ${c.url}`)
    expect(writes[0]).toBe('post /api/career-plan')
    expect(writes).toContain('put /api/career-plan/NEW1/timeline')
    const active = calls.find((c) => c.m === 'put' && c.body?.status === 'active')
    expect(active?.url).toBe('/api/career-plan/NEW1')
    expect(calls.find((c) => c.m === 'post' && c.url === '/api/career-plan')?.body.origin).toBe('quick')
  })

  it('빠른 길 표시(quick)는 어떤 요청 본문에도 실리지 않는다(F3)', async () => {
    fillQuickDraft()
    await saveQuickPlan()
    const bodies = calls.filter((c) => c.body).map((c) => JSON.stringify(c.body))
    expect(bodies.length).toBeGreaterThan(0)
    for (const b of bodies) expect(b).not.toMatch(/"quick"\s*:/)
  })

  it('타임라인 저장이 실패하면 false, 다시 누르면 만든 계획에 타임라인을 보내고 진행 중으로(◇A)', async () => {
    fillQuickDraft()
    failOnce = '/timeline'
    expect(await saveQuickPlan()).toBe(false)
    expect(calls.some((c) => c.body?.status === 'active')).toBe(false)
    calls.length = 0
    expect(await saveQuickPlan()).toBe(true)
    expect(calls.filter((c) => c.m === 'post' && c.url === '/api/career-plan')).toHaveLength(0) // 계획을 둘 만들지 않는다
    expect(calls.some((c) => c.m === 'put' && c.url === '/api/career-plan/NEW1/timeline')).toBe(true)
    expect(calls.some((c) => c.m === 'put' && c.body?.status === 'active')).toBe(true)
  })

  it('프로젝트 일괄 저장만 실패한 뒤 다시 누르면 프로젝트를 다시 보내고 진행 중으로(프로젝트 없는 계획을 시작하지 않는다)', async () => {
    fillQuickDraft()
    failOnce = '/projects/bulk'
    expect(await saveQuickPlan()).toBe(false)
    expect(calls.some((c) => c.body?.status === 'active')).toBe(false)
    calls.length = 0
    expect(await saveQuickPlan()).toBe(true)
    expect(calls.filter((c) => c.m === 'post' && c.url === '/api/career-plan')).toHaveLength(0)
    const bulk = calls.filter((c) => c.m === 'post' && c.url === '/api/career-plan/NEW1/projects/bulk')
    expect(bulk).toHaveLength(1)
    expect(bulk[0]?.body.projects.map((p: any) => p.id)).toEqual(['a'])
    expect(server.projects).toHaveLength(1)
    expect(calls.some((c) => c.m === 'put' && c.body?.status === 'active')).toBe(true)
  })

  it('다시 눌러도 프로젝트 일괄 저장이 또 실패하면 false — 진행 중으로 바꾸지 않는다', async () => {
    fillQuickDraft()
    failOnce = '/projects/bulk'
    expect(await saveQuickPlan()).toBe(false)
    failOnce = '/projects/bulk'
    expect(await saveQuickPlan()).toBe(false)
    expect(calls.some((c) => c.body?.status === 'active')).toBe(false)
  })

  it('다시 누를 때 이미 저장된 프로젝트·루틴은 다시 보내지 않고, 못 간 루틴만 보낸다', async () => {
    fillQuickDraft()
    const { draftPlan } = useCareerDesign()
    draftPlan.routines = [{ id: 'lr1', name: '단어 30개', days: ['월'] } as any, { id: 'lr2', name: '문제 풀기', days: ['화'] } as any]
    failOnce = '/timeline'
    expect(await saveQuickPlan()).toBe(false)   // 루틴 둘은 저장(SR1·SR2 로 바뀜), 타임라인 실패
    const routinePosts = calls.filter((c) => c.m === 'post' && c.url.endsWith('/routines')).length
    expect(routinePosts).toBe(2)
    calls.length = 0
    expect(await saveQuickPlan()).toBe(true)
    expect(calls.filter((c) => c.m === 'post' && (c.url.endsWith('/routines') || c.url.endsWith('/projects/bulk')))).toHaveLength(0)
  })

  it('진행 중으로 바꾸기가 실패하면 false', async () => {
    fillQuickDraft()
    failActive = true
    expect(await saveQuickPlan()).toBe(false)
    expect(calls.some((c) => c.m === 'put' && c.url === '/api/career-plan/NEW1/timeline')).toBe(true)
  })
})
