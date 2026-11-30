// 기록 지우기 = 홈 '완료 취소'와 같은 동작(2026-11-30 로그 개편 #98 정할 것 5·8 — lib/recordLog.ts).
// 홈의 끝낸 줄(오늘)과 로그 상세(아무 날짜, 지난 주도)가 함께 쓴다.
//   · 프로젝트·루틴: 완료 표시를 끄며 서버 기록을 지운다(지금 동작 그대로) + 기기의 기록 사본도 지운다
//   · 프로젝트는 그 기록이 체크한 할 일 칸(curriculumItems)을 정확히 되돌린다. 칸이 없는 옛 기록은 예전처럼 체크된 마지막 칸
//   · 미리 하기로 당겨 온 칸은 오늘 기록일 때만 원래 요일로(lib/undoDone.moveAheadBack — 지금 규칙 그대로)
//   · 바로 집중은 완료가 아니다 — 기록만 지운다
//   · 이미 저장된 주간결산 숫자는 다시 계산하지 않는다
// 읽는 계획은 홈과 같은 '진행 중인 계획'(achievement 저장소). 편집 사본(draftPlan)은 읽지 않는다(2026-11-27 핫픽스)
import { useAchievementStore } from '@/shared/stores/achievement'
import { projectWeekIndexOn, weekOfDate, weekDateRange } from '@/modules/career-design/composables/usePlanTimeline'
import { weekEntriesOf } from '@/modules/career-design/composables/useProjectCurriculum'
import type { WeeklySchedule } from './useWeeklySchedule'
import { parseDateKey, toDateKey, useWeeklySchedule } from './useWeeklySchedule'
import { useAchievement } from './useAchievement'
import { useCurriculumCompletion } from './useCurriculumCompletion'
import { useAchievementEntries, type AchievementItemType } from './useAchievementEntries'
import { ticksToUndo } from '../lib/recordLog'
import { moveAheadBack } from '../lib/undoDone'

export function useRecordUndo() {
  const store = useAchievementStore()
  const ach = useAchievement()
  const cur = useCurriculumCompletion()
  const entries = useAchievementEntries()
  const weekly = useWeeklySchedule()

  /** 그 날짜의 프로젝트 커리큘럼 주(기록에 적힌 주가 먼저, 없으면 계획 배치로 셈). 할 일이 없으면 null */
  function weekOf(projectId: string, dateKey: string, stored?: number | null): { week: number; entries: string[] } | null {
    const pl = store.plan
    const p = pl?.projects.find((x) => x.id === projectId)
    const d = parseDateKey(dateKey)
    if (!pl || !p || p.period || !d) return null
    const wIdx = stored ?? projectWeekIndexOn(pl.timeline, pl.startDate, p.id, d, pl.reviewDay)
    const cw = wIdx ? p.curriculum?.find((c) => c.week === wIdx) : undefined
    const list = weekEntriesOf(cw)
    return cw && list.length ? { week: cw.week, entries: list } : null
  }

  /** 그 계획 주에 그 프로젝트를 끝낸 날 수 */
  function doneDaysInWeek(projectId: string, dateKey: string): number {
    const pl = store.plan
    const d = parseDateKey(dateKey)
    if (!pl || !d) return 0
    const wk = weekOfDate(pl.startDate, d, pl.reviewDay)
    const range = wk ? weekDateRange(pl.startDate, wk, pl.reviewDay) : null
    if (!range) return 0
    let n = 0
    const x = parseDateKey(range.start)!
    for (let i = 0; i < 14 && toDateKey(x) <= range.end; i += 1) {
      if (ach.isProjectDone(projectId, toDateKey(x))) n += 1
      x.setDate(x.getDate() + 1)
    }
    return n
  }

  /** 완료 취소·지우기 때 되돌릴 칸 — { week, idx[] }. 되돌릴 것이 없으면 null */
  function undoTicks(projectId: string, dateKey: string): { week: number; idx: number[] } | null {
    const e = entries.getEntry(dateKey, 'project', projectId)
    const w = weekOf(projectId, dateKey, e?.curriculumWeek ?? null)
    if (!w) return null
    const idx = ticksToUndo({
      recorded: e?.curriculumItems,
      n: w.entries.length,
      isDone: (i) => cur.isItemDone(projectId, w.week, i),
      doneDays: doneDaysInWeek(projectId, dateKey),
    })
    return idx.length ? { week: w.week, idx } : null
  }

  /**
   * 프로젝트 완료 취소 — 그 날짜(기본 오늘). schedules 를 주면 미리 하기 되돌리기에 쓰고 바뀐 주를 돌려준다(홈이 화면 목록을 바꾼다).
   * 주지 않으면 오늘 기록일 때만 그 주 일정을 받아 본다
   */
  async function undoProjectOn(projectId: string, dateKey: string, schedules?: WeeklySchedule[]): Promise<WeeklySchedule | null> {
    const pl = store.plan
    if (!pl) return null
    if (!ach.isProjectDone(projectId, dateKey)) {
      entries.removeEntry(dateKey, 'project', projectId) // 완료 표시 없이 남은 기록(드묾) — 기록만 지운다
      return null
    }
    const ticks = undoTicks(projectId, dateKey) // 기록 사본을 지우기 전에 읽는다(그 기록이 체크한 칸)
    ach.toggleProject(projectId, dateKey)
    entries.dropLocal(dateKey, 'project', projectId)
    if (ticks) for (const i of ticks.idx) cur.toggleItem(projectId, ticks.week, i)
    if (dateKey !== ach.todayKey.value) return null
    const list = schedules ?? (await weekly.fetchSchedules(pl.planId))
    const s = list.find((x) => x.weekStart <= dateKey && dateKey <= x.weekEnd)
    const back = s ? moveAheadBack(s.items, { itemId: projectId, today: dateKey, weekEnd: s.weekEnd }) : null
    if (!s || !back) return null
    return await weekly.updateSchedule(pl.planId, s.weekStart, { items: back.items })
  }

  /** 루틴 완료 취소(기록이 있는 루틴) — 그 날짜(기본 오늘) */
  function undoRoutineOn(routineId: string, dateKey: string): void {
    if (!ach.isRoutineDone(routineId, dateKey)) { entries.removeEntry(dateKey, 'routine', routineId); return }
    ach.toggleRoutine(routineId, dateKey)
    entries.dropLocal(dateKey, 'routine', routineId)
  }

  /** 로그 상세의 '기록 지우기' */
  async function removeRecord(dateKey: string, itemType: AchievementItemType, itemId: string): Promise<void> {
    if (itemType === 'project') await undoProjectOn(itemId, dateKey)
    else if (itemType === 'routine') undoRoutineOn(itemId, dateKey)
    else entries.removeEntry(dateKey, 'free', itemId)
  }

  return { weekOf, undoTicks, undoProjectOn, undoRoutineOn, removeRecord }
}
