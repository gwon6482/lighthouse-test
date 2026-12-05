// 두 쉬기에 같은 원칙(2026-11-30 LHT-057 걸음 0) — 인계서 workspace reviews/2026-11-30-skip-one-task-handoff.md 0장·5-5 시험 16~20,
// 데이터 평가 4(a)~(h)·2(R6)·1(D1), 진로상담 2(R2)
import { describe, it, expect } from 'vitest'
import { restPlan, withRestDay, streakItems, dayTally, restStats, finalTo, streakKeptThrough, restLine, type RestItem, type RestDay, type RestProject } from '../lib/restDay'
import { streakRun, streakCount, milestoneDue, isStreakMilestone, lastMilestone, todayMessage, type StreakRun } from '../lib/planBoard'
import { REST_COPY } from '../lib/restCopy'

const WEEK = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']
const [MON, TUE, WED, THU, FRI, , SUN] = WEEK as [string, string, string, string, string, string, string]
const d = (s: string) => { const [y, m, day] = s.split('-').map(Number); return new Date(y!, m! - 1, day!) }
const k = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
let n = 0
const P = (itemId: string, date: string, note = ''): RestItem => ({ id: `i${n++}`, itemType: 'project', itemId, date, note, curriculumWeek: 3 })
const R = (itemId: string, date: string): RestItem => ({ id: `i${n++}`, itemType: 'routine', itemId, date })

// 부록 A — 11/13(금)~11/27(금) 평일을 다 해 11/30(월) 아침 연속 달성 11일. 그 주는 피그마 월·화·목·금 / UI 원칙 월·수·금 / 루틴 월~금
const PREV = ['2026-11-13', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27']
function uxWeek(): RestItem[] {
  const out: RestItem[] = PREV.map((x) => R('old', x))
  for (const x of WEEK) {
    if ([MON, TUE, THU, FRI].includes(x)) out.push(P('figma', x))
    if ([MON, WED, FRI].includes(x)) out.push(P('ui', x))
    if ([MON, TUE, WED, THU, FRI].includes(x)) out.push(R('ref', x))
  }
  return out
}
const projects: Record<string, RestProject> = { figma: {}, ui: {} }
const rest = (items: RestItem[], today: string, isDone: (it: RestItem) => boolean = () => false, late = false) => restPlan({
  items, today, weekEnd: SUN, planEnd: '2027-08-01', exists: () => true, isDone, projectOf: (id) => projects[id], late,
})
/** 완료 기록 — 'itemId|날짜'. 예전 주는 모두 함 */
const doneSet = (...keys: string[]) => new Set([...PREV.map((x) => `old|${x}`), ...keys])
const isDoneIn = (done: Set<string>) => (it: RestItem) => done.has(`${it.itemId}|${it.date}`)
/** usePlanBoard 와 같은 셈 — 지난 날은 streakItems 로 고른 칸 */
function run(items: RestItem[], todayKey: string, done: Set<string>): StreakRun {
  const isDone = isDoneIn(done)
  const on = (x: Date) => streakItems(items.filter((it) => it.date === k(x)), k(x), todayKey, isDone)
  return streakRun(d(todayKey), '2026-11-13', (x) => on(x).length, (x) => on(x).filter(isDone).length)
}
/** 고치기 전 셈(옮겨 온 칸도 그대로) */
const runOld = (items: RestItem[], todayKey: string, done: Set<string>) =>
  streakCount(d(todayKey), '2026-11-13', (x) => items.filter((it) => it.date === k(x)).length, (x) => items.filter((it) => it.date === k(x) && isDoneIn(done)(it)).length)
/** 하나 쉬기 흉내(걸음 0에는 코드가 없다) — 그 칸만 to 로 옮기고 rest:<오늘> */
const moveOne = (items: RestItem[], itemId: string, from: string, to: string) =>
  items.map((it) => (it.itemId === itemId && it.date === from ? { ...it, date: to, note: `rest:${from}` } : it))

describe('16. 연속 달성 — 옮겨 온 칸은 지난 날에 끝냈을 때만 센다(⚑11-가)', () => {
  it('기준 — 월 아침 11일', () => {
    expect(run(uxWeek(), MON, doneSet()).count).toBe(11)
  })

  it('S2 하루 쉬기 아침 — 화에 옮겨 온 칸(UI)만 못 함 → 수 아침 12(예전 0)', () => {
    const items = rest(uxWeek(), MON).items
    const done = doneSet(`figma|${TUE}`, `ref|${TUE}`)
    expect(runOld(items, WED, done)).toBe(0)
    expect(run(items, WED, done).count).toBe(12)
    // 화를 다 하면 예전에도 12
    expect(run(items, WED, doneSet(`figma|${TUE}`, `ref|${TUE}`, `ui|${TUE}`)).count).toBe(12)
  })

  it('S6 하나 쉬기 — 월 UI를 화로, 월 나머지 다 함, 화에 UI만 못 함 → 수 아침 13(예전 0)', () => {
    const items = moveOne(uxWeek(), 'ui', MON, TUE)
    const done = doneSet(`figma|${MON}`, `ref|${MON}`, `figma|${TUE}`, `ref|${TUE}`)
    expect(runOld(items, WED, done)).toBe(0)
    expect(run(items, WED, done).count).toBe(13)
  })

  it('오늘은 그대로 다 센다 — 옮겨 온 칸이 남으면 +1 없음(오늘 할 일 수·인사·고리와 같은 셈)', () => {
    const items = moveOne(uxWeek(), 'ui', MON, TUE)
    const done = doneSet(`figma|${MON}`, `ref|${MON}`, `figma|${TUE}`, `ref|${TUE}`)
    expect(run(items, TUE, done).count).toBe(12)   // 월까지 12, 화는 아직 아님
    expect(run(items, TUE, new Set([...done, `ui|${TUE}`])).count).toBe(13)
  })

  it('S5 하나 쉬고 나머지 중 루틴을 못 함 → 화 아침 0(남은 일을 다 해야 이어짐)', () => {
    const items = moveOne(uxWeek(), 'ui', MON, TUE)
    expect(run(items, TUE, doneSet(`figma|${MON}`)).count).toBe(0)
  })

  it('데이터 4(a) 옮겨 온 칸만 있는 날에 못 함 → 건너뜀', () => {
    const items = moveOne(uxWeek(), 'ui', MON, '2026-12-05')
    // 월~금 원래 칸을 다 하고 토요일로 옮긴 UI 만 못 함
    const done = doneSet(...items.filter((x) => x.date >= MON && x.date <= FRI).map((x) => `${x.itemId}|${x.date}`))
    expect(runOld(items, SUN, done)).toBe(0)
    expect(run(items, SUN, done).count).toBe(16)   // 토는 건너뜀
  })

  it('데이터 4(b) 옮겨 온 칸만 있는 날 — 모두 끝냈을 때만 +1, 일부만 하면 건너뜀(D3)', () => {
    const items = [...PREV.map((x) => R('old', x)), P('a', MON), P('b', MON), P('a', TUE, `rest:${MON}`), P('b', TUE, `rest:${MON}`)]
      .filter((it) => it.date !== MON)
    const some = doneSet(`a|${TUE}`)
    expect(run(items, WED, some).count).toBe(11)   // 화 건너뜀(예전 셈이면 '원래 칸을 다 함'이 빈 조건으로 참이라 12)
    expect(run(items, WED, doneSet(`a|${TUE}`, `b|${TUE}`)).count).toBe(12)
    expect(streakItems(items.filter((x) => x.date === TUE), TUE, WED, isDoneIn(some))).toEqual([])
  })

  it('데이터 4(d) 원래 칸은 안 하고 옮겨 온 칸만 함 → 끊김', () => {
    const items = moveOne(uxWeek(), 'ui', MON, TUE)
    const done = doneSet(`figma|${MON}`, `ref|${MON}`, `ui|${TUE}`)
    expect(run(items, WED, done).count).toBe(0)
  })

  it('S3 하루 쉬기 저녁(끝낸 칸 2) — 그날이 다 한 날(+1)', () => {
    const done = doneSet(`figma|${MON}`, `ref|${MON}`)
    const items = rest(uxWeek(), MON, isDoneIn(done)).items
    expect(run(items, MON, done).count).toBe(12)
  })
})

describe('18. 결산 다 해낸 날(R6 dayTally) — 쉰 칸을 빼고 칸이 남은 날이 분모, late 날은 따로', () => {
  const weekDays = (items: RestItem[], done: Set<string>) => WEEK.map((key) => {
    const its = items.filter((x) => x.date === key)
    return { key, planned: its.length, done: its.filter(isDoneIn(done)).length }
  })
  const allWeek = (items: RestItem[], skipMon = false) => doneSet(...items.filter((x) => WEEK.includes(x.date) && !(skipMon && x.date === MON)).map((x) => `${x.itemId}|${x.date}`))

  it('쉬지 않은 주 5/5', () => {
    const items = uxWeek()
    expect(dayTally(weekDays(items, allWeek(items)), [])).toEqual({ fullDays: 5, workDays: 5, restLate: 0 })
  })
  it('S3 저녁 하루 쉬기(일부 함) 5/5(예전 4/5)', () => {
    const before = doneSet(`figma|${MON}`, `ref|${MON}`)
    const p = rest(uxWeek(), MON, isDoneIn(before))
    const done = new Set([...before, ...allWeek(p.items)])
    expect(dayTally(weekDays(p.items, done), [p.day])).toEqual({ fullDays: 5, workDays: 5, restLate: 0 })
  })
  it('하나 쉬기 주 5/5', () => {
    const items = moveOne(uxWeek(), 'ui', MON, TUE)
    expect(dayTally(weekDays(items, allWeek(items)), [])).toEqual({ fullDays: 5, workDays: 5, restLate: 0 })
  })
  it('아침에 하루 쉬기 4/4', () => {
    const p = rest(uxWeek(), MON)
    expect(dayTally(weekDays(p.items, allWeek(p.items)), [p.day])).toEqual({ fullDays: 4, workDays: 4, restLate: 0 })
  })
  it('S7 지나간 날 바꾸기(끝낸 칸 2) 4/4 · restLate 1', () => {
    const before = doneSet(`figma|${MON}`, `ref|${MON}`)
    const p = rest(uxWeek(), MON, isDoneIn(before), true)
    const done = new Set([...before, ...allWeek(p.items, true)])
    expect(dayTally(weekDays(p.items, done), [p.day])).toEqual({ fullDays: 4, workDays: 4, restLate: 1 })
  })
  it('계획 시작 전 날은 세지 않는다', () => {
    expect(dayTally([{ key: MON, planned: 2, done: 0, before: true }, { key: TUE, planned: 1, done: 1 }], [])).toEqual({ fullDays: 1, workDays: 1, restLate: 0 })
  })
})

describe('D1 옮긴 칸 마침 — 최종 to 날에 끝냄(데이터 평가 1)', () => {
  it('원래 칸만 하고 옮긴 날에 안 하면 마침이 아니다', () => {
    const p = rest(uxWeek(), MON)   // UI → 화, 피그마 → 수
    const done = new Set([`ui|${WED}`, `figma|${WED}`])   // UI 는 수요일 원래 칸만 함
    const movedDone = (id: string, to: string) => done.has(`${id}|${to}`)
    expect(restStats([p.day], movedDone).restMovedDone).toBe(1)   // 피그마(수)만
  })

  it('데이터 4(g) 옮겨 간 날에 또 쉬어 건너뛰었으면 최종 결과는 건너뜀', () => {
    const days: RestDay[] = [
      { date: MON, moved: [{ itemId: 'ui', to: TUE }], skipped: [], kept: 0 },
      { date: TUE, moved: [], skipped: [{ itemType: 'project', itemId: 'ui', why: 'full' }], kept: 0 },
    ]
    expect(finalTo(days, 'ui', TUE)).toBeNull()
    expect(restStats(days, () => true).restMovedDone).toBe(0)
  })

  it('이어서 옮겼으면(하루 쉬기 두 번) 마지막 자리를 본다', () => {
    const mon = rest(uxWeek(), MON)
    const tue = rest(mon.items, TUE)   // 화로 왔던 UI 를 또 옮김
    const list = withRestDay([mon.day], tue.day)
    const uiTo = tue.day.moved.find((m) => m.itemId === 'ui')!.to
    expect(list[0]!.moved.find((m) => m.itemId === 'ui')!.to).toBe(uiTo)
    // 앞 기록을 고치지 않은 옛 기록이어도 따라간다
    expect(finalTo([mon.day, tue.day], 'ui', TUE)).toBe(uiTo)
  })
})

describe('19. 기념 문장(⚑9 · R2)', () => {
  const runOf = (days: string[]): StreakRun => ({ count: days.length, since: days[days.length - 1] ?? null, days })
  const back = (from: string, count: number) => Array.from({ length: count }, (_, i) => k(new Date(d(from).getTime() - i * 86400000)))

  it('기념일 — 7·14·30·50·100, 그 뒤 100마다', () => {
    expect([7, 14, 30, 50, 100, 200, 300].every(isStreakMilestone)).toBe(true)
    expect([1, 6, 13, 15, 75, 150, 250].some(isStreakMilestone)).toBe(false)
    expect([lastMilestone(6), lastMilestone(7), lastMilestone(15), lastMilestone(99), lastMilestone(150), lastMilestone(250)]).toEqual([null, 7, 14, 50, 100, 200])
  })

  it('14가 된 날 모두 끝냄 → 14, 13·15는 null, 오늘이 안 센 날이면 null', () => {
    const none = () => false
    expect(milestoneDue(runOf(back(WED, 14)), WED, none)).toBe(14)
    expect(milestoneDue(runOf(back(WED, 13)), WED, none)).toBeNull()
    expect(milestoneDue(runOf(back(WED, 15)), WED, none)).toBeNull()
    expect(milestoneDue(runOf(back(TUE, 14)), WED, none)).toBeNull()   // 오늘 아직 안 끝냄
    expect(milestoneDue(runOf(back(WED, 200)), WED, none)).toBe(200)
    expect(milestoneDue(runOf(back(WED, 250)), WED, none)).toBeNull()
  })

  it('쉬어 가기를 쓴 날은 띄우지 않고, 다음 쉬지 않고 다 한 날에 띄운다(R2)', () => {
    const days = back(WED, 15)                    // 수 15 · 화 14
    const restOn = (set: string[]) => (key: string) => set.includes(key)
    expect(milestoneDue(runOf(days.slice(1)), TUE, restOn([TUE]))).toBeNull()   // 화(쉰 날) 14 → 평소 글
    expect(milestoneDue(runOf(days), WED, restOn([TUE]))).toBe(15)              // 다음 날 15에 띄움
    expect(milestoneDue(runOf(back(THU, 16)), THU, restOn([TUE, WED]))).toBe(16) // 쉰 날이 이어지면 계속 미룸
    expect(milestoneDue(runOf(back(THU, 16)), THU, restOn([TUE]))).toBeNull()   // 수에 이미 띄웠다
  })

  it('홈 인사 — 기념 문장 · 쉰 날은 남은 할 일을 마쳤어요(R1)', () => {
    const base = { phase: 'running' as const, startDate: '2026-11-01', total: 3, done: 3 }
    expect(todayMessage({ ...base, milestone: 14 })).toBe('14일 연속으로 해냈어요!')
    expect(todayMessage({ ...base })).toBe('오늘도 해냈어요!')
    expect(todayMessage({ ...base, restUsed: true, milestone: 14 })).toBe('남은 할 일을 마쳤어요')
    expect(todayMessage({ ...base, done: 2, milestone: 14 })).toBe('1개만 더 하면 돼요!')
    expect(todayMessage({ ...base, rest: true, restUsed: true })).toBe('오늘은 쉬어 가기로 했어요')
  })
})

describe('20. 결산 연속 달성은 이어졌어요(◇H) + 한 줄(D7)', () => {
  it('쉬어 간 날(칸 0)을 지나 이어진 주 / 쉬어 간 날 뒤에 끊긴 주 / 연속 달성 0', () => {
    const p = rest(uxWeek(), MON)   // 월 아침 하루 쉬기 — 월은 칸 0
    const all = doneSet(...p.items.filter((x) => WEEK.includes(x.date) && x.date <= FRI).map((x) => `${x.itemId}|${x.date}`))
    const r = run(p.items, SUN, all)
    expect(r.count).toBe(15)
    expect(streakKeptThrough(r.count, r.since, [MON])).toBe(true)
    // 목요일을 못 함 → 금부터 다시(쉬어 간 월요일 뒤에 끊김)
    const broken = new Set([...all].filter((x) => !x.endsWith(THU)))
    const r2 = run(p.items, SUN, broken)
    expect(r2.count).toBe(1)
    expect(streakKeptThrough(r2.count, r2.since, [MON])).toBe(false)
    expect(streakKeptThrough(0, null, [MON])).toBe(false)
    expect(streakKeptThrough(5, MON, [])).toBe(false)
  })

  it('쉬어 간 날이 둘이면 월요일·목요일 — 이어졌어요는 한 번', () => {
    expect(`${restLine([THU, MON])} · ${REST_COPY.streakKeptLine}`).toBe('월요일·목요일은 쉬어 갔어요 · 연속 달성은 이어졌어요')
    expect(restLine([MON, MON])).toBe('월요일은 쉬어 갔어요')
  })
})

describe('화면 글 — 쓰지 않는 말(법률 조건 ②③ · 4-0)', () => {
  it('REST_COPY 에 건강·상태를 떠올리는 말이 없다', () => {
    const text = Object.values(REST_COPY).map((v) => (typeof v === 'function' ? (v as (...a: unknown[]) => string)('월', true) + (v as (...a: unknown[]) => string)(11, true) : v)).join(' ')
    for (const w of ['힘든', '지쳤', '무리', '푹 쉬', '컨디션', '회복', '의지', '게으', '완벽']) expect(text).not.toContain(w)
    expect(REST_COPY.weekTop).toBe('이번 주도 끝까지 해냈어요!')
  })

  // 12-05 법률 확인 L1: REST_COPY 밖(lib/restDay.ts COPY·결과 글 함수, 화면 템플릿에 바로 쓴 글)도 함께 지킨다.
  // R7 죄책감 점검으로 글을 고칠 때 되돌아가지 않게, 이 모듈의 화면·코드 파일 전체(시험 빼고)를 주석을 걷어 내고 훑는다.
  it('진로달성 모듈 화면·코드 어디에도 건강·상태를 떠올리는 말이 없다', () => {
    const files = import.meta.glob(['../**/*.ts', '../**/*.vue', '!../__tests__/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    expect(Object.keys(files).length).toBeGreaterThan(10)
    const strip = (src: string) => src
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
    // '무리'는 '마무리'와 겹쳐 '무리하지'로 본다
    const words = ['힘든', '지쳤', '무리하지', '푹 쉬', '컨디션', '회복', '의지', '게으', '완벽']
    const hits = Object.entries(files).flatMap(([path, src]) => words.filter((w) => strip(src).includes(w)).map((w) => `${path}: ${w}`))
    expect(hits).toEqual([])
  })
})
