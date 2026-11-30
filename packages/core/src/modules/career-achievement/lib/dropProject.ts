// 프로젝트 빼기(LHT-008 #112 ⑨, 2026-11-30 오너 '모두 시안대로' — 시안 정할 것 11~13).
// 화면과 무관한 계산만 여기(시험: __tests__/weekGoal.spec.ts). 연결은 composables/useDropProject.ts · 로드맵 정거장.
// - 로드맵 정거장을 펼친 맨 아래 '이 프로젝트 빼기' → 확인 판 → 바로 저장(서버 DELETE /projects/:id 가 타임라인에서도 빼고 이번 주 일정을 오늘부터 다시 만든다)
// - 완료 기록은 지우지 않는다(로그·지난 주간결산에 남는다 — 정할 것 12)
// - 함께 하던 루틴(projectId 로 붙은 것, 아직 안 끝난 것)은 확인 판에서 함께 끝낼지 묻는다(처음 켜짐 — 정할 것 13).
//   묻지 않으면 붙은 프로젝트가 없어진 루틴은 attachedEnded 가 알아보지 못해 계속 나온다
import type { Routine } from '@/modules/career-design/types/career-design'
import { josaEulReul } from '@/modules/encyclopedia/lib/preparation'

export function attachedRoutinesOf(routines: Routine[], projectId: string): Routine[] {
  return routines.filter((r) => r.projectId === projectId && !r.endedAt)
}

/** 확인 판 제목 — '‘직업상담사 2급’을 계획에서 뺄까요?' */
export function dropTitle(name: string): string {
  return `‘${name.trim()}’${josaEulReul(name.trim())} 계획에서 뺄까요?`
}
