import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { autoSchedule, countsInBudget, isGatePeriod } from '../composables/usePlanTimeline'
import { rescheduleFrom } from '../composables/usePlanPace'
import { buildPlanTemplates } from '../composables/usePlanTemplates'
import { libraryToHelperJob, helperExampleToProject } from '../composables/useHelperExamples'
import { pathOf, sumWeeks } from '@/modules/encyclopedia/lib/preparation'
import type { JobPreparation, PrepItem, PrepProject } from '@/modules/encyclopedia/types/encyclopedia'
import type { DayOfWeek, Project, TimelineSlot } from '../types/career-design'

// 기다림 과정(waitGate, 2026-12-23 LHT-092) — 응시 자격의 기다리는 기간(면허 딴 뒤 버스·택시 1년, 화물 2년).
// 주 2시간이라 '가벼운 과정'(주 15시간 미만 — 나란히 놓음)이지만, 그 뒤 자격시험은 기다림이 끝나야 볼 수 있다.
// 칸이 있으면 주 시간과 상관없이 문 — 뒤 걸음은 기다림이 끝난 다음 주에. 칸이 없으면(옛 계획·봉사·과목 이수) 예전 그대로.

const DAYS: DayOfWeek[] = ['월', '화', '수', '목', '금', '토', '일']
function mk(id: string, weeks: number, days: number, minutes: number, over: Partial<Project> = {}): Project {
  return {
    id, category: 'skill', name: id, goal: '', days: DAYS.slice(0, days), duration: minutes, priority: 'normal',
    notification: false, missedNotification: false, notificationTime: '09:00', memo: '',
    weeks, curriculum: Array.from({ length: weeks }, (_, i) => ({ week: i + 1, title: `${id} ${i + 1}`, items: ['가'] })),
    ...over,
  }
}
const at = (r: { week: number; project: Project }[], id: string) => r.find((x) => x.project.id === id)!.week
const atTl = (r: { timeline: TimelineSlot[] }, id: string) => r.timeline.find((s) => s.projects.some((p) => p.id === id))!.week

// 택시 길 꼴(주 수는 예시 — 실제 자료는 비공개 서버 레포에 있다): 면허 → 기다림 52주 → 자격시험 → 법규 → 현장 채용
const taxiLike = (waitGate: boolean) => [
  mk('면허', 6, 3, 60),
  mk('기다림', 52, 2, 60, { period: true, ...(waitGate ? { waitGate: true } : {}) }),
  mk('자격시험', 4, 3, 60),
  mk('법규', 2, 2, 60),
  mk('채용', 1, 2, 60),
]

describe('isGatePeriod — 기다림 과정은 주 시간과 상관없이 문', () => {
  it('waitGate 가 있는 가벼운 과정은 문, 없으면 예전처럼 가벼운 과정', () => {
    expect(isGatePeriod(mk('a', 52, 2, 60, { period: true, waitGate: true }))).toBe(true)
    expect(isGatePeriod(mk('a', 52, 2, 60, { period: true }))).toBe(false)
    expect(isGatePeriod(mk('a', 10, 3, 300, { period: true }))).toBe(true)     // 주 15시간 — 예전부터 문
  })
  it('과정이 아니면(진도로 바꿨으면) 칸이 남아 있어도 문이 아니다', () => {
    expect(isGatePeriod(mk('a', 52, 2, 60, { waitGate: true }))).toBe(false)
    expect(countsInBudget(mk('a', 52, 2, 60, { waitGate: true }))).toBe(true)
  })
})

describe('autoSchedule — 기다림 과정 뒤 걸음은 기다림이 끝난 다음 주에', () => {
  it('(가) 면허가 끝난 뒤 기다림, 기다림이 끝난 다음 주에 자격시험', () => {
    for (const budget of [5, 8, 24]) {
      const r = autoSchedule(taxiLike(true), budget)
      expect(at(r, '면허'), `${budget}`).toBe(1)
      expect(at(r, '기다림'), `${budget}`).toBe(7)          // 면허 1~6주 뒤
      expect(at(r, '자격시험'), `${budget}`).toBe(59)       // 기다림 7~58주 뒤
      expect(at(r, '법규'), `${budget}`).toBeGreaterThanOrEqual(59)
    }
  })
  it('(나) 칸이 없는 가벼운 과정은 예전처럼 나란히 — 자격시험이 기다림 안에 놓인다', () => {
    const r = autoSchedule(taxiLike(false), 8)
    expect(r.map((x) => [x.project.id, x.week])).toEqual([['면허', 1], ['기다림', 1], ['자격시험', 1], ['법규', 5], ['채용', 7]])
  })
  it('(다) 옛 계획 — 봉사(주 3시간)·과목 이수(주 6시간)는 나란히, 무거운 과정은 문(배치가 그대로)', () => {
    const ps = [
      mk('조사', 2, 2, 60),
      mk('봉사', 20, 1, 180, { period: true }),
      mk('과목', 26, 3, 120, { period: true }),
      mk('토익', 8, 5, 60),
      mk('실습', 4, 5, 480, { period: true }),
      mk('면접', 3, 3, 90),
    ]
    expect(autoSchedule(ps, 10).map((x) => [x.project.id, x.week])).toEqual([['조사', 1], ['봉사', 1], ['과목', 3], ['토익', 29], ['실습', 37], ['면접', 41]])
  })
})

describe('rescheduleFrom — 주간결산 속도 바꾸기도 같은 규칙', () => {
  it('기다림이 진행 중이면 시작 안 한 자격시험은 기다림이 끝난 뒤에', () => {
    const ps = taxiLike(true)
    // 예전 앱이 나란히 놓은 자리(자격시험이 기다림 안 4주차) — 다시 놓으면 기다림 뒤로 간다
    const tl: TimelineSlot[] = [
      { week: 1, projects: [ps[0]!] }, { week: 7, projects: [ps[1]!] }, { week: 10, projects: [ps[2]!] },
      { week: 14, projects: [ps[3]!] }, { week: 16, projects: [ps[4]!] },
    ]
    const r = rescheduleFrom(ps, tl, 9, 12)
    expect(atTl(r, '기다림')).toBe(7)
    expect(atTl(r, '자격시험')).toBe(59)
  })
  it('칸이 없으면 예전처럼 나란히(자리 그대로)', () => {
    const ps = taxiLike(false)
    const tl: TimelineSlot[] = [
      { week: 1, projects: [ps[0]!, ps[1]!, ps[2]!, ps[3]!] }, { week: 7, projects: [ps[4]!] },
    ]
    const r = rescheduleFrom(ps, tl, 9, 8)
    expect(atTl(r, '자격시험')).toBe(1)
  })
})

// 라이브러리 → 계획 프로젝트로 옮길 때 칸이 빠지지 않는다(템플릿·도우미 추천 두 길)
const prepProject = (id: string, over: Partial<PrepProject> = {}): PrepProject => ({
  id, name: id, type: 'activity', typeName: '활동', subtype: null, subtypeName: null,
  category: 'experience', method: 'activity', level: '입문', daysPerWeek: 2, minutesPerSession: 60,
  goal: `${id} 목표`, phases: [{ weeks: 50, title: '운전', items: ['가'] }, { weeks: 2, title: '날짜 정하기', items: ['나'] }],
  weeks: 52, scope: 'family', basis: null, ...over,
})
const prepItem = (ref: string, step: number): PrepItem => ({ ref, step, major: true, optional: false, fromTrack: false })
const prep: JobPreparation = {
  jobCode: '000001', title: '운전', displayName: '운전', shared: false,
  plan: { jobCode: '000001', title: '운전', displayName: '운전', family: 'transport', familyName: '운송', status: 'draft', updatedAt: null, summary: '', gate: null, caution: null, checked: null },
  tracks: [], defaultTrack: null,
  paths: [{
    track: null,
    items: [prepItem('cp.license', 1), prepItem('cp.wait', 1.5), prepItem('p.exam', 3)],
    totals: { nonMajor: { count: 3, weeks: 60 }, major: { count: 3, weeks: 60 }, optional: 0 },
  }],
  projects: {
    'cp.license': prepProject('cp.license', { category: 'qualification', type: 'cert', phases: [{ weeks: 4, title: '면허', items: ['가'] }], weeks: 4, mayHave: true }),
    'cp.wait': prepProject('cp.wait', { period: true, waitGate: true, mayHave: true }),
    'p.exam': prepProject('p.exam', { category: 'qualification', type: 'cert', phases: [{ weeks: 4, title: '시험', items: ['가'] }], weeks: 4 }),
  },
} as JobPreparation

describe('라이브러리 → 계획 프로젝트 — waitGate 칸이 남는다', () => {
  it('템플릿 프로젝트에 칸이 남고, 배치하면 시험이 기다림 끝난 다음 주', () => {
    const t = buildPlanTemplates(prep, null)[0]!
    const wait = t.projects.find((p) => p.name === 'cp.wait')!
    expect(wait.waitGate).toBe(true)
    expect(t.projects.filter((p) => p.waitGate)).toHaveLength(1)
    const r = autoSchedule(t.projects, 8)
    const exam = r.find((x) => x.project.name === 'p.exam')!.week
    expect(exam - 1).toBe(t.weeks - 4)      // 서버 주 합과 같은 순서 — 앞 걸음 주 수를 차례로 더한 자리
  })
  it('도우미 추천으로 하나만 담아도 칸이 남는다', () => {
    const ex = libraryToHelperJob(prep, null).examples.experience![0]!
    expect(ex.waitGate).toBe(true)
    expect(helperExampleToProject(ex, 'experience').waitGate).toBe(true)
  })
})

// 실제 자료 확인 — 자료는 비공개 서버 레포에 있어 여기 넣지 않는다. 서버의 services/planLibrary 로
// { [직업 코드]: preparationOf(code) } 를 레포 밖 JSON 으로 뽑아 경로를 넘길 때만 돈다:
//   PLAN_LIBRARY_DUMP=/어딘가/dump.json pnpm vitest run waitGate
// 기다림 과정이 있는 길마다: 기다림 바로 뒤 필수 걸음의 시작 주 - 1 = 그 앞 걸음 주 수의 합(서버 totals 와 같은 차례 셈)
const DUMP = process.env.PLAN_LIBRARY_DUMP
describe.skipIf(!DUMP)('실제 자료 — 기다림 뒤 걸음의 시작 주가 서버 주 합과 맞다', () => {
  it('기다림 과정이 있는 모든 길', () => {
    const all = JSON.parse(fs.readFileSync(DUMP!, 'utf8')) as Record<string, JobPreparation>
    let n = 0
    for (const [code, p] of Object.entries(all)) {
      for (const track of p.tracks.length ? p.tracks.map((t) => t.id) : [null]) {
        const path = pathOf(p, track)
        if (!path || !path.items.some((i) => p.projects[i.ref]?.waitGate && !i.optional)) continue
        const t = buildPlanTemplates(p, track).find((x) => x.stage !== 'major') ?? buildPlanTemplates(p, track)[0]!
        const rows = path.items.filter((i) => !i.optional).map((item) => ({ item, project: p.projects[item.ref]! }))
        const w = rows.findIndex((r) => r.project.waitGate)
        const next = rows[w + 1]
        if (!next) continue
        const before = sumWeeks(rows.slice(0, w + 1)).weeks
        for (const budget of [5, 12, 24]) {
          const r = autoSchedule(t.projects, budget)
          const placed = r.find((x) => x.project.name === next.project.name)!
          expect(placed.week - 1, `${code} ${track} ${next.item.ref} 예산 ${budget}`).toBeGreaterThanOrEqual(before)
          // 기다림 앞이 차례로 이어지는 길(면허 하나)이면 정확히 같다
          if (w === 1) expect(placed.week - 1, `${code} ${track}`).toBe(before)
        }
        n++
      }
    }
    expect(n).toBeGreaterThan(0)
  })
})
