// 기록의 '한 일'·메모(2026-11-30 로그 개편 #98 — lib/recordLog.recordText). 체크한 할 일 칸의 글은 진행 중인 계획에서 찾는다
// (achievement 저장소 — 편집 사본 draftPlan 은 읽지 않는다). 계획에서 그 주·칸을 지웠으면 그 줄만 빠진다
import { useAchievementStore } from '@/shared/stores/achievement'
import { weekEntriesOf } from '@/modules/career-design/composables/useProjectCurriculum'
import type { AchievementEntry } from './useAchievementEntries'
import { recordText } from '../lib/recordLog'

export function useCurriculumTexts() {
  const store = useAchievementStore()
  function textOf(e: AchievementEntry): { done: string[]; memo: string } {
    const p = e.itemType === 'project' ? store.plan?.projects.find((x) => x.id === e.itemId) : undefined
    const cw = p && e.curriculumWeek ? p.curriculum?.find((c) => c.week === e.curriculumWeek) : undefined
    const list = weekEntriesOf(cw)
    return recordText(e, (i) => list[i] ?? '')
  }
  return { textOf }
}
