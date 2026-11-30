import { ref, watch } from 'vue'
import type { ProjectCategory } from '@/modules/career-design/types/career-design'
import {
  fetchAchievements, upsertAchievement, deleteAchievement,
  type AchievementRecordDto, type AchievementItemType,
} from '@/modules/career-achievement/achievement.api'

export const STORAGE_KEY = 'lh_achievement_entries_v1'

export type { AchievementItemType }

export interface AchievementEntry {
  date: string                 // 'YYYY-MM-DD'
  itemType: AchievementItemType
  itemId: string
  itemName: string
  itemCategory?: ProjectCategory
  duration: number             // 계획된 duration(분)
  elapsedSec: number           // 실제 소요시간(초)
  doneAt: string               // ISO timestamp
  photoUrl?: string            // S3 업로드 URL (이전 base64 → URL 로 교체)
  difficulty: 1 | 2 | 3 | 4 | 5
  note: string
  planId?: string
  projectId?: string           // 바로 집중(free)의 이어지는 프로젝트(2026-11-26)
  // 오늘 한 일(2026-11-30 로그 개편 #98). undefined = 칸이 생기기 전 기록(상세는 메모를 줄로 나눠 보인다)
  doneItems?: string[]
  curriculumItems?: number[]   // 프로젝트만 — 이 기록이 체크한 그 주 할 일 칸
  curriculumWeek?: number | null
}

type EntryMap = Record<string, AchievementEntry>   // key: `${date}:${itemType}:${itemId}`

function entryKey(date: string, itemType: AchievementItemType, itemId: string): string {
  return `${date}:${itemType}:${itemId}`
}

function loadFromStorage(): EntryMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const entries = ref<EntryMap>(loadFromStorage())

// localStorage 는 오프라인 캐시 (서버가 source of truth)
watch(entries, (v) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(v)) } catch { /* quota */ }
}, { deep: true })

// 서버 동기화 대상 planId
const activePlanId = ref<string | null>(null)

// 서버 record → AchievementEntry 변환 (doneAt 있는 = 인증 기록만 entry 로 취급)
function recordToEntry(r: AchievementRecordDto): AchievementEntry | null {
  if (!r.doneAt) return null
  return {
    date: r.date,
    itemType: r.itemType,
    itemId: r.itemId,
    itemName: r.itemName ?? '',
    itemCategory: (r.itemCategory || undefined) as ProjectCategory | undefined,
    duration: r.duration ?? 0,
    elapsedSec: r.elapsedSec ?? 0,
    doneAt: r.doneAt,
    photoUrl: r.photoUrl || undefined,
    difficulty: (r.difficulty ?? 3) as 1 | 2 | 3 | 4 | 5,
    note: r.note ?? '',
    ...(r.itemType === 'free' && r.projectId ? { projectId: r.projectId } : {}),
    ...(Array.isArray(r.doneItems) ? { doneItems: r.doneItems } : {}),
    ...(Array.isArray(r.curriculumItems) ? { curriculumItems: r.curriculumItems } : {}),
    ...(typeof r.curriculumWeek === 'number' ? { curriculumWeek: r.curriculumWeek } : {}),
  }
}

export function useAchievementEntries() {
  async function loadFromServer(planId: string): Promise<void> {
    activePlanId.value = planId
    try {
      const records = await fetchAchievements(planId)
      const next: EntryMap = {}
      for (const r of records) {
        const e = recordToEntry(r)
        if (e) next[entryKey(e.date, e.itemType, e.itemId)] = e
      }
      entries.value = next
    } catch { /* 네트워크 실패 시 로컬 캐시 유지 */ }
  }

  function saveEntry(entry: AchievementEntry) {
    const key = entryKey(entry.date, entry.itemType, entry.itemId)
    entries.value = { ...entries.value, [key]: entry }

    const planId = activePlanId.value ?? entry.planId
    if (planId) {
      // 바로 집중(2026-11-26)은 완료가 아니다 — done:false, 사진·난이도·메모 없이 한 줄과 프로젝트만
      if (entry.itemType === 'free') {
        upsertAchievement(planId, entry.date, 'free', entry.itemId, {
          done: false, itemName: entry.itemName, duration: entry.duration, elapsedSec: entry.elapsedSec,
          doneAt: entry.doneAt, projectId: entry.projectId ?? '',
        }).catch(() => {})
        return
      }
      upsertAchievement(planId, entry.date, entry.itemType, entry.itemId, {
        done: true,
        itemName: entry.itemName,
        itemCategory: entry.itemCategory ?? '',
        duration: entry.duration,
        elapsedSec: entry.elapsedSec,
        doneAt: entry.doneAt,
        photoUrl: entry.photoUrl ?? '',
        difficulty: entry.difficulty,
        note: entry.note,
        // 새 칸은 담겨 있을 때만 보낸다(안 보내면 서버가 그대로 둔다 — 빈 배열은 비움)
        ...(entry.doneItems !== undefined ? { doneItems: entry.doneItems } : {}),
        ...(entry.itemType === 'project' && entry.curriculumItems !== undefined ? { curriculumItems: entry.curriculumItems } : {}),
        ...(entry.itemType === 'project' && entry.curriculumWeek !== undefined ? { curriculumWeek: entry.curriculumWeek } : {}),
      }).catch(() => {})
    }
  }

  function getEntry(date: string, itemType: AchievementItemType, itemId: string): AchievementEntry | null {
    return entries.value[entryKey(date, itemType, itemId)] ?? null
  }

  function removeEntry(date: string, itemType: AchievementItemType, itemId: string) {
    const key = entryKey(date, itemType, itemId)
    if (!(key in entries.value)) return
    const next = { ...entries.value }
    delete next[key]
    entries.value = next

    if (activePlanId.value) {
      deleteAchievement(activePlanId.value, date, itemType, itemId).catch(() => {})
    }
  }

  // 기기의 사본만 지운다(2026-11-26 #101 완료 취소) — 서버 기록은 완료 표시를 끄는 쪽(useAchievement.toggleProject)이 지운다
  function dropLocal(date: string, itemType: AchievementItemType, itemId: string) {
    const key = entryKey(date, itemType, itemId)
    if (!(key in entries.value)) return
    const next = { ...entries.value }
    delete next[key]
    entries.value = next
  }

  function feedSorted(): AchievementEntry[] {
    return Object.values(entries.value).sort((a, b) => b.doneAt.localeCompare(a.doneAt))
  }

  return {
    entries,
    saveEntry,
    getEntry,
    removeEntry,
    dropLocal,
    feedSorted,
    loadFromServer,
    // 진행 중 계획이 없어졌을 때(삭제 등) — 지운 계획의 기록이 로그 탭에 남지 않게(2026-11-04)
    clearCache() { entries.value = {}; activePlanId.value = null },
  }
}
