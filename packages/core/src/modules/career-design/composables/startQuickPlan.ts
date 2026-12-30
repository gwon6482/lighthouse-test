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

/** 빠른 길 저장 — 만들기 → (다시 누른 때) 타임라인·시작 요일 → 첫 주 일정 → 진행 중으로 → 홈이 다시 읽게. 하나라도 실패하면 false */
export async function saveQuickPlan(): Promise<boolean> {
  const { draftPlan, draftTimeline, finalizePlan, syncTimeline, syncPlanReviewDay } = useCareerDesign()
  const existed = !!draftPlan.planId
  if (!(await finalizePlan())) return false
  if (existed) {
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
  await useAchievementStore().loadActivePlan(true).catch(() => {})
  return true
}
