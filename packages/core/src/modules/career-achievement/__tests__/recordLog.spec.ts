import { describe, expect, it } from 'vitest'
import {
  monthRange, monthTitle, monthCells, dayTitle, dayLevel, monthSummary, groupByDay, recordPath, recordTimeText,
  legacyDoneLines, cleanDoneLines, recordText, recordLine, ticksToUndo, initialChecks, checkDiff,
} from '../lib/recordLog'

const rec = (o: Partial<{ date: string; itemType: 'project' | 'routine' | 'free'; itemId: string; elapsedSec: number; duration: number; doneAt: string }>) =>
  ({ date: '2026-11-24', itemType: 'project' as const, itemId: 'p1', elapsedSec: 0, duration: 60, doneAt: '2026-11-24T10:00:00Z', ...o })

describe('로그 — 달 넘기기(#98 정할 것 1·3)', () => {
  it('달 범위 = 계획 시작한 달 ~ 이번 달', () => {
    expect(monthRange('2026-11-24', '2026-11-28')).toEqual(['2026-11'])
    expect(monthRange('2026-11-24', '2026-12-01')).toEqual(['2026-11', '2026-12'])
    expect(monthRange('2025-11-03', '2026-02-10')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
    expect(monthRange('', '2026-12-01')).toEqual(['2026-12'])
    expect(monthRange('2027-01-05', '2026-12-01')).toEqual(['2026-12']) // 시작일이 앞이면 이번 달 하나
  })
  it('이름·달력 칸', () => {
    expect(monthTitle('2026-11')).toBe('2026년 11월')
    expect(dayTitle('2026-11-24')).toBe('11월 24일 (화)')
    expect(monthCells('2026-11')).toMatchObject({ lead: 0 })
    expect(monthCells('2026-11').days).toHaveLength(30)
    expect(monthCells('2026-12').lead).toBe(2) // 12월 1일 = 화
    expect([0, 1, 2, 3, 7].map(dayLevel)).toEqual([0, 1, 2, 3, 3])
  })
  it('위 숫자 — 시험 계정 11월 실제 기록 4건을 다시 세면 4개 · 2시간 53분 · 2일(시안 ①)', () => {
    const list = [
      rec({ date: '2026-11-27', elapsedSec: 103 * 60 + 10, itemId: 'pLH' }),
      rec({ date: '2026-11-27', itemType: 'free', itemId: 'f1764200000000', elapsedSec: 20, duration: 15 }),
      rec({ date: '2026-11-24', elapsedSec: 16 * 60, itemId: 'pBiz' }),
      rec({ date: '2026-11-24', elapsedSec: 53 * 60 + 20, itemId: 'pLH' }),
    ]
    expect(monthSummary(list)).toEqual({ count: 4, time: '2시간 53분', days: 2 })
  })
  it('시간 표기 — 1분 미만 · 53분 · 1시간 43분', () => {
    expect(recordTimeText(20)).toBe('1분 미만')
    expect(recordTimeText(53 * 60)).toBe('53분')
    expect(recordTimeText(103 * 60)).toBe('1시간 43분')
  })
  it('날짜로 묶기 — 최근 날짜 먼저, 같은 날은 늦게 저장한 것 먼저', () => {
    const g = groupByDay([
      rec({ date: '2026-11-24', itemId: 'a', doneAt: '2026-11-24T01:00:00Z' }),
      rec({ date: '2026-11-27', itemId: 'b' }),
      rec({ date: '2026-11-24', itemId: 'c', doneAt: '2026-11-24T09:00:00Z' }),
    ])
    expect(g.map((x) => x.date)).toEqual(['2026-11-27', '2026-11-24'])
    expect(g[1]!.items.map((x) => x.itemId)).toEqual(['c', 'a'])
  })
  it('상세 주소', () => {
    expect(recordPath({ date: '2026-11-24', itemType: 'project', itemId: 'p-1' })).toBe('/career-achievement/records/2026-11-24/project/p-1')
  })
})

describe('한 일(#98 정할 것 7·8)', () => {
  it('옛 기록 — 메모를 줄로(새 칸 크기 안일 때만)', () => {
    expect(legacyDoneLines('이메일 가입\n  추천 진로 버튼 \n\n미리 당겨 하기')).toEqual(['이메일 가입', '추천 진로 버튼', '미리 당겨 하기'])
    expect(legacyDoneLines('')).toBeNull()
    expect(legacyDoneLines('가'.repeat(201))).toBeNull()
    expect(legacyDoneLines(Array.from({ length: 21 }, (_, i) => `${i}`).join('\n'))).toBeNull()
  })
  it('저장할 줄 — 서버와 같은 자르기', () => {
    expect(cleanDoneLines(['  가  나 ', '', '다'])).toEqual(['가 나', '다'])
    expect(cleanDoneLines(['가'.repeat(250)])[0]).toHaveLength(200)
    expect(cleanDoneLines(Array.from({ length: 30 }, (_, i) => `줄${i}`))).toHaveLength(20)
    expect(cleanDoneLines(Array.from({ length: 20 }, () => '나'.repeat(200))).join('')).toHaveLength(2000)
  })
  it('상세·목록 글 — 체크한 할 일 글 + 적은 줄, 옛 기록은 메모 줄', () => {
    const todo = (i: number) => ['공고 비교', '평가표 분석', ''][i] ?? ''
    const t = recordText({ note: '다음엔 사례', doneItems: ['비교표 만들기'], curriculumItems: [0, 2] }, todo)
    expect(t).toEqual({ done: ['공고 비교', '비교표 만들기'], memo: '다음엔 사례' }) // 계획에서 지운 칸(2)은 빠진다
    expect(recordLine(t)).toEqual({ text: '공고 비교', more: 1 })
    const old = recordText({ note: '가입 기능\n버튼 리뉴얼\n미리 하기' }, todo)
    expect(old).toEqual({ done: ['가입 기능', '버튼 리뉴얼', '미리 하기'], memo: '' })
    expect(recordLine(old)).toEqual({ text: '가입 기능', more: 2 })
    const onlyMemo = recordText({ note: '오늘은 피곤했다\n그래도 함', doneItems: [] }, todo)
    expect(onlyMemo).toEqual({ done: [], memo: '오늘은 피곤했다\n그래도 함' })
    expect(recordLine(onlyMemo)).toEqual({ text: '오늘은 피곤했다', more: 0 })
    expect(recordLine({ done: [], memo: '' })).toEqual({ text: '', more: 0 })
  })
})

describe('되돌리기·체크(#98 정할 것 5·8)', () => {
  const done = (s: number[]) => (i: number) => s.includes(i)
  it('그 기록이 체크한 칸을 정확히 — 지금 체크된 것만', () => {
    expect(ticksToUndo({ recorded: [0, 2], n: 3, isDone: done([0, 1, 2]), doneDays: 1 })).toEqual([0, 2])
    expect(ticksToUndo({ recorded: [0, 2], n: 3, isDone: done([1, 2]), doneDays: 1 })).toEqual([2])
    expect(ticksToUndo({ recorded: [], n: 3, isDone: done([0]), doneDays: 1 })).toEqual([]) // 체크를 뺀 기록은 아무것도 풀지 않는다
    expect(ticksToUndo({ recorded: [5], n: 3, isDone: () => true, doneDays: 1 })).toEqual([]) // 계획에서 줄어든 칸
  })
  it('칸이 없는 옛 기록 — 예전처럼 체크된 마지막 칸, 다 채운 뒤에 끝낸 날이면 풀지 않음', () => {
    expect(ticksToUndo({ n: 3, isDone: done([0, 1]), doneDays: 2 })).toEqual([1])
    expect(ticksToUndo({ n: 3, isDone: done([0]), doneDays: 2 })).toEqual([])
    expect(ticksToUndo({ n: 3, isDone: done([]), doneDays: 1 })).toEqual([])
  })
  it('체크 목록 처음 상태 — 새로 끝낼 때 안 한 첫 칸, 다른 날 체크는 회색', () => {
    expect(initialChecks({ n: 5, isDone: done([]), prefill: true })).toEqual({ checked: [0], locked: [] })
    expect(initialChecks({ n: 5, isDone: done([0, 1]), prefill: true })).toEqual({ checked: [2], locked: [0, 1] })
    expect(initialChecks({ n: 2, isDone: done([0, 1]), prefill: true })).toEqual({ checked: [], locked: [0, 1] })
    // 고칠 때 — 이 기록의 칸만 켜고 미리 체크는 하지 않는다(진도가 한 칸 더 넘어가지 않게)
    expect(initialChecks({ n: 3, isDone: done([0, 1]), own: [1], prefill: false })).toEqual({ checked: [1], locked: [0] })
    expect(initialChecks({ n: 3, isDone: done([0]), prefill: false })).toEqual({ checked: [], locked: [0] })
  })
  it('저장할 때 바꿀 칸', () => {
    expect(checkDiff({ checked: [2], ownBefore: [], isDone: done([0, 1]) })).toEqual({ on: [2], off: [] })
    expect(checkDiff({ checked: [1], ownBefore: [1, 2], isDone: done([0, 1, 2]) })).toEqual({ on: [], off: [2] })
    expect(checkDiff({ checked: [0], ownBefore: [0], isDone: done([0]) })).toEqual({ on: [], off: [] }) // 고치기만 — 진도 그대로
  })
})

describe('스테이징 QA 고침(2026-11-30)', () => {
  it('① 계획 시작 달 한 줄', async () => {
    const { firstMonthHint } = await import('../lib/recordLog')
    expect(firstMonthHint('2026-11')).toBe('11월부터 기록했어요')
    expect(firstMonthHint('2027-01')).toBe('1월부터 기록했어요')
  })
  it('② 색만 있는 날 — 그날 완료 기준, 섞이면 할 일', async () => {
    const { doneOnlyNote } = await import('../lib/recordLog')
    expect(doneOnlyNote('2026-11-26', { projects: 0, routines: 2 })).toBe('11월 26일 — 루틴 2개를 끝냈어요 · 남긴 기록은 없어요')
    expect(doneOnlyNote('2026-11-26', { projects: 1, routines: 0 })).toBe('11월 26일 — 프로젝트 1개를 끝냈어요 · 남긴 기록은 없어요')
    expect(doneOnlyNote('2026-12-03', { projects: 1, routines: 2 })).toBe('12월 3일 — 할 일 3개를 끝냈어요 · 남긴 기록은 없어요')
    expect(doneOnlyNote('2026-12-03', { projects: 0, routines: 0 })).toBe('')
  })
  it('④ 기록 작성 머리의 집중한 시간 — 상세와 같은 표기', async () => {
    const { focusTimeText, recordTimeText } = await import('../lib/recordLog')
    expect(focusTimeText(14, 0)).toBe('1분 미만')
    expect(focusTimeText(14, 0)).toBe(recordTimeText(14))
    expect(focusTimeText(65 * 60, 0)).toBe('1시간 5분')
    expect(focusTimeText(65 * 60, 53 * 60)).toBe('1시간 5분(이번 12분)')
    expect(focusTimeText(0, 0)).toBe('기록 없음')
  })
})
