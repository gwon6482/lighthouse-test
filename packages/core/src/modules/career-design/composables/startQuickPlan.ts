// 목표만 고르면 오늘 할 일(빠른 길, 2026-12-09 handoff 4-3 · LHT-072 ①-다).
//
// 들어가는 함수 하나 — 진로 여정 2단계 · 직업 상세에서 목표를 정한 직후 · 진로계획 세우기 첫 화면이 같이 쓴다.
//   진행 중인 계획이 있으면 빠른 길로 보내지 않는다(◇R — 계획 상세로). 진행 중인 계획이 둘이 되지 않게.
//   목표가 진로백과 직업이고 예시 계획이 있으면 내 진로상황으로, 없으면(직접 적은 목표 · 계획이 없는 직업) 빈 계획에서 직접 설계.
//
// 저장 — 속도 화면 '이 속도로 시작하기'(quick 표시가 있을 때)가 부른다. 계획 만들기는 지금의 finalizePlan 을 그대로 쓰고,
//   다시 누른 때(앞 시도에서 계획은 만들어졌다)는 finalizePlan 이 개요만 고치므로 타임라인·시작 요일을 여기서 다시 보낸다(◇A).
//   마지막에 진행 중으로 바꾼다(API 137 — 다른 진행 중 계획은 서버가 끝낸다. 시작하는 모든 길이 이 요청으로 끝난다).
import type { Router } from 'vue-router'
import { req } from '@/shared/api'
import { useAchievementStore } from '@/shared/stores/achievement'
import { useWeeklySchedule } from '@/modules/career-achievement/composables/useWeeklySchedule'
import type { TargetCareer } from '@/modules/encyclopedia/encyclopedia.api'
import { useCareerDesign } from './useCareerDesign'
import { loadLibraryPlan } from './useHelperExamples'
import { startManualPlan } from './startManualPlan'

export const SITUATION_PATH = '/career-design/situation'
/** 직업 상세에서 목표를 정한 뒤 돌아갈 곳(여정 '/main/before' · 진로설계 '/career-design') — 계정 사본 목록에도 있다(accountScope) */
export const TARGET_RETURN_KEY = 'lh_target_return'
export const planDetailPath = (planId: string) => `/career-design/plan/${planId}`

export type QuickEntry = 'hasPlan' | 'situation' | 'manual' | 'noTarget'

/** 진행 중인 계획이 있으면 그 계획 id(◇R). 못 읽었으면 null — 막지 않는다(서버가 진행 중 계획을 하나로 지킨다, API 137) */
export async function activePlanId(): Promise<string | null> {
  const ach = useAchievementStore()
  await ach.loadActivePlan().catch(() => {})
  return ach.hasActivePlan ? ach.plan?.planId ?? null : null
}

/** 빠른 길로 들어간다. 어디로 갔는지 돌려준다 */
export async function startQuickPlan(router: Router, target: TargetCareer | null): Promise<QuickEntry> {
  const planId = await activePlanId()
  if (planId) {
    await router.push(planDetailPath(planId))
    return 'hasPlan'
  }
  if (!target) {
    await router.push('/career-design')
    return 'noTarget'
  }
  const plan = target.refType === 'jobCode' ? await loadLibraryPlan(target.ref) : null
  if (plan) {
    await router.push(SITUATION_PATH)
    return 'situation'
  }
  startManualPlan(router, target.title ?? target.ref)
  return 'manual'
}

async function activate(planId: string): Promise<boolean> {
  try {
    await req.put(`/api/career-plan/${planId}`, { status: 'active' })
    return true
  } catch {
    return false
  }
}

/**
 * 다시 누른 때 — 앞 시도에서 계획은 만들어졌지만 그 뒤가 실패했을 수 있다. 서버 계획을 다시 읽어 빠진 것만 보낸다.
 *   프로젝트: 일괄 저장은 한 요청이라 서버에 0개면 통째로 다시(앱이 만든 id 그대로라 타임라인 연결이 유지된다)
 *   루틴: 저장되면 서버 id 로 바뀌므로, 서버에 없는 id 만 다시
 * 못 읽거나 하나라도 실패하면 false — 프로젝트 없는 계획을 진행 중으로 바꾸지 않는다(코드 리뷰 12-31 높음)
 */
async function resendMissing(planId: string): Promise<boolean> {
  const { draftPlan, syncProjectsBulk, syncAddRoutine } = useCareerDesign()
  try {
    const { data } = await req.get(`/api/career-plan/${planId}`)
    const server = data?.plan
    if (!server) return false
    const serverProjects: unknown[] = Array.isArray(server.projects) ? server.projects : []
    if (draftPlan.projects.length > 0 && serverProjects.length === 0 && !(await syncProjectsBulk())) return false
    const serverRoutineIds = new Set((Array.isArray(server.routines) ? server.routines : []).map((r: { id?: string }) => r?.id))
    for (const r of draftPlan.routines) {
      if (!serverRoutineIds.has(r.id) && !(await syncAddRoutine(r))) return false
    }
    return true
  } catch {
    return false
  }
}

/** 빠른 길 저장 — 만들기 → (다시 누른 때) 빠진 프로젝트·루틴·타임라인·시작 요일 → 첫 주 일정 → 진행 중으로 → 홈이 다시 읽게. 하나라도 실패하면 false */
export async function saveQuickPlan(): Promise<boolean> {
  const { draftPlan, draftTimeline, finalizePlan, syncTimeline, syncPlanReviewDay } = useCareerDesign()
  const existed = !!draftPlan.planId
  if (!(await finalizePlan())) return false
  if (existed) {
    if (!draftPlan.planId || !(await resendMissing(draftPlan.planId))) return false
    if (!(await syncTimeline())) return false
    if (draftPlan.reviewDay && !(await syncPlanReviewDay())) return false
  }
  const planId = draftPlan.planId
  if (!planId) return false
  // 첫 주 일정 — 완성 화면(CareerDesignResultPage)이 하던 일. 못 만들어도 홈이 그 주 일정을 만든다(usePlanBoard)
  if (draftPlan.startDate && draftPlan.reviewDay) {
    await useWeeklySchedule().ensureFirstWeekSchedule(
      planId,
      { startDate: draftPlan.startDate, reviewDay: draftPlan.reviewDay, projects: draftPlan.projects, routines: draftPlan.routines },
      draftTimeline.value,
    ).catch(() => null)
  }
  if (!(await activate(planId))) return false
  // 여정·진로설계에서 온 복귀 표시는 여기서 끝난다 — 남으면 나중에 직업 상세의 목표 정하기가 여정 갈래로 잘못 간다(코드 리뷰 12-31)
  try { sessionStorage.removeItem(TARGET_RETURN_KEY) } catch { /* 없음 */ }
  await useAchievementStore().loadActivePlan(true).catch(() => {})
  return true
}
