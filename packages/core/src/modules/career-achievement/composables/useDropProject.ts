// 프로젝트 빼기(LHT-008 #112 ⑨) — 진행 중인 계획(달성 저장소)에서 바로. 편집 사본(draftPlan)은 읽지도 덮어쓰지도 않는다. 규칙은 lib/dropProject.ts
import { req } from '@/shared/api'
import { useAchievementStore } from '@/shared/stores/achievement'
import { projectedEndDate, type WeekStart } from '@/modules/career-design/composables/usePlanTimeline'
import type { Project, TimelineSlot } from '@/modules/career-design/types/career-design'

export function useDropProject() {
  const store = useAchievementStore()

  /**
   * 빼기 → (켜 두었으면) 함께 하던 루틴을 오늘로 끝내기 → 예상 완료일이 바뀌면 계획의 종료일 → 진행 중인 계획 다시 읽기.
   * 루틴 끝내기가 실패해도 프로젝트는 이미 빠졌으므로 true(남은 루틴은 홈의 '끝난 프로젝트의 루틴' 묻기 대신 마이에서 끝낼 수 있다)
   */
  async function drop(o: { planId: string; projectId: string; endRoutineIds: string[]; todayKey: string }): Promise<boolean> {
    try {
      const res = await req.delete(`/api/career-plan/${o.planId}/projects/${o.projectId}`)
      for (const id of o.endRoutineIds) {
        await req.put(`/api/career-plan/${o.planId}/routines/${id}`, { endedAt: o.todayKey }).catch(() => {})
      }
      const p = res.data?.plan as { startDate?: string; endDate?: string; reviewDay?: string; timeline?: TimelineSlot[]; projects?: Project[] } | undefined
      if (p?.startDate) {
        const end = projectedEndDate(p.startDate, p.timeline ?? [], p.projects ?? [], (p.reviewDay || '') as WeekStart)
        if (end && end !== p.endDate) await req.put(`/api/career-plan/${o.planId}`, { endDate: end }).catch(() => {})
      }
      await store.loadActivePlan(true)
      return true
    } catch {
      return false
    }
  }

  return { drop }
}
