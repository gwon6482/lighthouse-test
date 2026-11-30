import { req } from '@/shared/api'
import type { ProjectCategory } from '@/modules/career-design/types/career-design'

// 서버 AchievementRecord 1건 (user_data.achievement_records)
// itemType 'free' = 바로 집중(2026-11-26) — itemId 'f'+시작 시각, done 늘 false, itemName 은 '무엇을 했나요', projectId 는 이어지는 프로젝트
export type AchievementItemType = 'project' | 'routine' | 'free'
export interface AchievementRecordDto {
  date: string
  itemType: AchievementItemType
  itemId: string
  done: boolean
  itemName?: string
  itemCategory?: ProjectCategory | ''
  duration?: number
  elapsedSec?: number
  doneAt?: string | null
  photoUrl?: string
  difficulty?: 1 | 2 | 3 | 4 | 5 | null
  note?: string
  curriculumWeek?: number | null
  projectId?: string
  // 오늘 한 일(2026-11-30 로그 개편 #98) — 없으면 칸이 생기기 전 기록. 서버가 20줄·줄당 200자·합계 2000자로 자른다
  doneItems?: string[]          // 직접 적은 '한 일' 줄
  curriculumItems?: number[]    // 이 기록이 체크한 그 주(curriculumWeek) 할 일 칸 번호(프로젝트만)
}

export interface CurriculumItemDto {
  projectId: string
  week: number
  idx: number
  done: boolean
}

// ── 달성 기록 ───────────────────────────────────────────
export async function fetchAchievements(
  planId: string, from?: string, to?: string,
): Promise<AchievementRecordDto[]> {
  const params: Record<string, string> = {}
  if (from) params.from = from
  if (to) params.to = to
  const res = await req.get(`/api/career-plan/${planId}/achievements`, { params })
  return res.data.records ?? []
}

export async function upsertAchievement(
  planId: string,
  date: string,
  itemType: AchievementItemType,
  itemId: string,
  body: Partial<AchievementRecordDto>,
): Promise<AchievementRecordDto | null> {
  const res = await req.put(
    `/api/career-plan/${planId}/achievements/${date}/${itemType}/${itemId}`,
    body,
  )
  return res.data.record ?? null
}

export async function deleteAchievement(
  planId: string,
  date: string,
  itemType: AchievementItemType,
  itemId: string,
): Promise<boolean> {
  await req.delete(`/api/career-plan/${planId}/achievements/${date}/${itemType}/${itemId}`)
  return true
}

// ── 커리큘럼 완료 ───────────────────────────────────────
export async function fetchCurriculum(planId: string): Promise<CurriculumItemDto[]> {
  const res = await req.get(`/api/career-plan/${planId}/curriculum`)
  return res.data.items ?? []
}

export async function upsertCurriculum(
  planId: string, projectId: string, week: number, idx: number, done: boolean,
): Promise<void> {
  await req.put(`/api/career-plan/${planId}/curriculum/${projectId}/${week}/${idx}`, { done })
}

// ── 주간결산(2026-10-30) ─────────────────────────────────
export interface WeeklyReviewStats { planned: number; done: number; percent: number; fullDays: number; workDays: number; minutes: number; photos: number; streak: number; progressBefore: number; progressAfter: number; gainItems: number
  // 쉬어 간 날(2026-11-30 #107) — 옛 결산에는 없다(서버 기본 0)
  restDays?: number; restSkipped?: number; restMoved?: number; restMovedDone?: number; restLate?: number
  // 쉬어 간 할 일(2026-11-30 LHT-057) · 계산 판(없으면 1)
  restItems?: number; restItemsSkipped?: number; restItemsMovedDone?: number; calc?: number }
export interface WeeklyReviewDto {
  planId: string; weekStart: string; weekEnd: string; weekNo: number | null
  promptedAt: string | null; completedAt: string | null
  satisfaction: number | null; note: string; pledge: string; feel: '' | 'tight' | 'fit' | 'loose'
  paceFrom: string; paceTo: string; endDateFrom: string; endDateTo: string
  stats: WeeklyReviewStats
  // 과정(2026-11-16) — 그 주에 물은 점검과 체크한 것, 바꾼 일정(기록)
  periodChecks?: { projectId: string; week: number | null; items: string[]; done: string[] }[]
  periodChanges?: { projectId: string; name: string; kind: 'end' | 'pause' | 'days' | 'stop'; weeks: number; days?: string[] }[]
}
export async function fetchWeeklyReviews(planId: string): Promise<WeeklyReviewDto[]> {
  const res = await req.get(`/api/career-plan/${planId}/weekly-reviews`)
  return res.data.reviews ?? []
}
export async function fetchWeeklyReview(planId: string, weekStart: string): Promise<WeeklyReviewDto | null> {
  const res = await req.get(`/api/career-plan/${planId}/weekly-reviews/${weekStart}`)
  return res.data.review ?? null
}
export async function putWeeklyReview(planId: string, weekStart: string, body: Record<string, unknown>): Promise<WeeklyReviewDto | null> {
  const res = await req.put(`/api/career-plan/${planId}/weekly-reviews/${weekStart}`, body)
  return res.data.review ?? null
}

// ── S3 presigned 업로드 ─────────────────────────────────
export interface PresignResult { uploadUrl: string; fileUrl: string; key: string }

export async function presignUpload(contentType = 'image/jpeg'): Promise<PresignResult> {
  const res = await req.post('/api/career-plan/uploads/presign', { contentType })
  return { uploadUrl: res.data.uploadUrl, fileUrl: res.data.fileUrl, key: res.data.key }
}

// presigned URL 로 Blob 업로드 후 공개 fileUrl 반환. axios 인스턴스(req)는 baseURL/Authorization
// 이 붙으므로 S3 PUT 에는 순수 fetch 사용.
export async function uploadPhoto(blob: Blob, contentType = 'image/jpeg'): Promise<string> {
  const { uploadUrl, fileUrl } = await presignUpload(contentType)
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: blob,
  })
  if (!putRes.ok) throw new Error(`S3 업로드 실패: ${putRes.status}`)
  return fileUrl
}
