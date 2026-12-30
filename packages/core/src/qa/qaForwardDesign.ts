// S4 진로설계 완료로 건너뛰기(테스트 셸 QA 막대, 2026-12-30 LHT-093 2단계 · 결정 기록 정할 것 2 ㉮).
// 진로설계 화면을 거치지 않고, 그 화면들이 부르는 함수를 같은 순서로 불러 '첫 예시 계획 그대로' 계획을 만든다.
//   예시 계획(CareerDesignTemplatesPage startFrom) → 속도(CareerDesignPacePage apply) → 시작 요일 = 오늘 요일(CareerDesignReviewDayPage)
//   → 목표 설정(CareerDesignPlanWritePage: 시작일 오늘, 종료일 = 예상 완료일) → finalizePlan → 첫 주 일정·진행 중으로(CareerDesignResultPage startNow)
// 진로설계 화면의 순서를 바꾸면 여기도 같이 본다. 루틴은 만들지 않는다(진로설계에서도 고르는 단계).
// 계획을 만든 방법(origin, 측정 칸 LHT-083)은 보내지 않는다 — quick·edit·manual 어느 쪽에도 섞이지 않게(서버는 칸을 비워 둔다).
import { req } from '@/shared/api'
import { getToday } from '@/shared/utils/dev-date'
import { useAuthStore } from '@/shared/stores/auth'
import { useAchievementStore } from '@/shared/stores/achievement'
import { fetchTargetCareer } from '@/modules/encyclopedia/encyclopedia.api'
import { useCareerDesign } from '@/modules/career-design/composables/useCareerDesign'
import { loadLibraryPlan } from '@/modules/career-design/composables/useHelperExamples'
import { buildPlanTemplates, type PlanTemplate } from '@/modules/career-design/composables/usePlanTemplates'
import { buildTimeline, examAgeOptions, pacedProjects, PACES } from '@/modules/career-design/composables/usePlanPace'
import { projectedEndDate, toDateKey } from '@/modules/career-design/composables/usePlanTimeline'
import { budgetHours, stripLoad, withRoutineLoad } from '@/modules/career-design/lib/routine'
import { syncApplyItem } from '@/modules/career-design/lib/examDate'
import { isExam } from '@/modules/career-design/lib/examPace'
import { useDatedAlign } from '@/modules/career-design/composables/useDatedAlign'
import { useWeeklySchedule } from '@/modules/career-achievement/composables/useWeeklySchedule'
import type { DayOfWeek, Project } from '@/modules/career-design/types/career-design'

const DAY_NAMES: DayOfWeek[] = ['일', '월', '화', '수', '목', '금', '토']
// 속도 화면의 기본 카드 — 큰 시험이 든 계획은 '집중해서'(QA 되돌리기는 내 진로상황을 지우므로 내 진로상황 기본값은 없다), 아니면 '꾸준히'
const PACE_EXAM = 'focus'
const PACE_DEFAULT = 'steady'

export class QaForwardError extends Error {}

/** 예시 계획의 걸음을 새 id 로 옮긴다(나란히 짝도 새 id 로) — CareerDesignTemplatesPage startFrom 과 같다 */
export function copyProjects(t: Pick<PlanTemplate, 'projects'>): Project[] {
  const ids = new Map(t.projects.map((p) => [p.id, `${p.id}-${Math.random().toString(36).slice(2, 7)}`]))
  return t.projects.map(({ alongside, ...p }) => {
    const mate = alongside ? ids.get(alongside) : undefined
    return {
      ...p,
      id: ids.get(p.id)!,
      ...(mate ? { alongside: mate } : {}),
      days: [...p.days],
      curriculum: p.curriculum?.map((w) => ({ ...w, items: [...w.items] })) ?? [],
    }
  })
}

/** 목표 직업의 첫 예시 계획. 직업 코드로 정한 목표가 아니거나 예시가 없으면 사람이 읽을 한 줄로 던진다 */
async function firstTemplate(): Promise<PlanTemplate> {
  const { data } = await fetchTargetCareer()
  const target = data?.targetCareer
  if (!target) throw new QaForwardError('목표 진로가 없어요. S3 목표 정함 상태에서 써 주세요.')
  if (target.refType !== 'jobCode') throw new QaForwardError('직접 적은 목표라 예시 계획이 없어요. 진로백과 직업을 목표로 정해 주세요.')
  const prep = await loadLibraryPlan(target.ref)
  const t = prep ? buildPlanTemplates(prep, prep.defaultTrack ?? null, [])[0] : undefined
  if (!t) throw new QaForwardError('이 직업은 예시 계획이 없어요. 다른 직업을 목표로 정해 주세요.')
  return t
}

/** 임시 계획(draft)을 예시 계획 그대로 채운다 — 진로설계 화면의 ①~⑥을 차례로 */
function fillDraft(t: PlanTemplate, age: number | null | undefined): void {
  const { draftPlan, draftTimeline, resetDraftPlan } = useCareerDesign()
  const today = getToday()
  const start = toDateKey(today)
  const reviewDay = DAY_NAMES[today.getDay()]!

  resetDraftPlan()
  draftPlan.name = t.name
  draftPlan.targetJob = t.jobTitle
  draftPlan.targetJobCode = t.jobCode
  draftPlan.templateTrack = t.track
  draftPlan.startDate = start
  draftPlan.reviewDay = reviewDay
  draftPlan.projects = copyProjects(t)

  const paceKey = draftPlan.projects.some(isExam) ? PACE_EXAM : PACE_DEFAULT
  const hours = PACES.find((p) => p.key === paceKey)!.hours
  draftPlan.paceKey = paceKey
  draftPlan.weeklyHours = hours
  const paced = pacedProjects(draftPlan.projects, hours).map(syncApplyItem)
  draftPlan.projects.splice(0, draftPlan.projects.length, ...paced)
  const L = withRoutineLoad(draftPlan.projects, draftPlan.routines)
  const opts = examAgeOptions(start, age, reviewDay)
  draftTimeline.value = stripLoad(
    buildTimeline(L.projects, budgetHours(hours, L.freeMin), opts, { startDate: start, reviewDay, late: new Set(), newPlan: true }),
    draftPlan.projects,
  )
  draftPlan.timelineManual = false
  // 날짜로 정한 걸음은 시작일·요일에 다시 맞춘다(시작 요일·목표 설정 화면과 같게)
  useDatedAlign().alignDraft({ rebuild: true })
  draftPlan.endDate = projectedEndDate(start, draftTimeline.value, draftPlan.projects, reviewDay)
  if (!draftPlan.endDate) throw new QaForwardError('예시 계획을 배치하지 못했어요.')
}

/** S3(목표 정함) → S4(진로설계 완료, 진행 중 계획 하나). 만든 계획 id 를 돌려준다 */
export async function forwardToDesigned(): Promise<string> {
  const auth = useAuthStore()
  const { draftPlan, draftTimeline, finalizePlan, resetDraftPlan } = useCareerDesign()
  const t = await firstTemplate()
  fillDraft(t, auth.user?.age)
  try {
    if (!(await finalizePlan()) || !draftPlan.planId) throw new QaForwardError('계획을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.')
    const planId = draftPlan.planId
    await useWeeklySchedule().ensureFirstWeekSchedule(
      planId,
      { startDate: draftPlan.startDate, reviewDay: draftPlan.reviewDay, projects: draftPlan.projects, routines: draftPlan.routines },
      draftTimeline.value,
    )
    await req.put(`/api/career-plan/${planId}`, { status: 'active' })
    await useAchievementStore().loadActivePlan(true)
    return planId
  } finally {
    resetDraftPlan()
  }
}
