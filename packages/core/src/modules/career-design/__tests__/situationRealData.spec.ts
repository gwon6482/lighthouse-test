import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildSituationTemplate } from '../composables/usePlanTemplates'
import { collegeYearsOf, riderKindOf, TEACHING_REASON, type SituationChange } from '../lib/situation'
import { CSAT_REFS, applyWeeksLeft } from '../lib/csat'
import { buildTimeline, pacedProjects } from '../composables/usePlanPace'
import { duringOwners, parseDateKey, projectEndWeek, projectWeeks, weekOfDate } from '../composables/usePlanTimeline'
import { syncApplyItem } from '../lib/examDate'
import { budgetHours, withRoutineLoad } from '../lib/routine'
import { weekdayOf } from '../lib/firstWeeks'
import type { JobPreparation } from '@/modules/encyclopedia/types/encyclopedia'
import type { CareerProfile, Project, TimelineSlot } from '../types/career-design'

// 실제 자료 전수 확인(2026-12-09 정20, LHT-082 — 인계서 5-5 '운영 전 꼭 하는 확인')
// 예시 계획 자료는 비공개 서버 레포에 있고 이 레포는 공개라 **자료를 여기 넣지 않는다.** 서버의 services/planLibrary 로 직업마다
// preparationOf(code)를 뽑아 레포 밖 JSON({ [직업 코드]: JobPreparation })으로 두고, 그 경로를 환경 값으로 넘길 때만 돈다:
//   PLAN_LIBRARY_DUMP=/어딘가/dump.json [PLAN_LIBRARY_REPORT=/어딘가/report.json] pnpm vitest run situationRealData
// 대상: 남은 학년 계산이 드는 계획(학부 과정 · 전공자 생략 · 2년 이상) × 보이는 갈래 × 학년 1~4 × 시작일 셋 × 속도 다섯 — 불변식 I1~I5.
// 과정 중 걸음이 있는 나머지 계획은 고등학생·졸업자로 I1·I2만.
const DUMP = process.env.PLAN_LIBRARY_DUMP
const REPORT = process.env.PLAN_LIBRARY_REPORT
const STARTS = [new Date(2026, 11, 9), new Date(2027, 2, 2), new Date(2026, 7, 20)]
const PACES = [5, 8, 12, 16, 24]
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function place(projects: Project[], start: string, hours: number): Map<string, number> {
  const paced = pacedProjects(projects, hours).map(syncApplyItem)
  const L = withRoutineLoad(paced, [])
  const tl: TimelineSlot[] = buildTimeline(L.projects, budgetHours(hours, L.freeMin), {}, { startDate: start, reviewDay: weekdayOf(start), newPlan: true })
  const m = new Map<string, number>()
  for (const s of tl) for (const p of s.projects) if (!m.has(p.id) || s.week < m.get(p.id)!) m.set(p.id, s.week)
  return m
}
/**
 * 깨진 불변식 이름들(없으면 빈 목록). '자료 순서'는 과정 중 걸음이 자료에서 과정 뒤 걸음보다 뒤에 적힌 경우(로스쿨 뒤 자기소개서·면접 다음의 변호사시험 등) —
 * 과정 중 걸음은 과정 안에 겹쳐 놓이니 적힌 순서와 다를 수밖에 없다. 배치가 아니라 자료의 일이라 따로 센다(지금 코드에서도 같다)
 */
function broken(projects: Project[], st: Map<string, number>, restoredAny: boolean): string[] {
  const out: string[] = []
  const owners = duringOwners(projects)
  const dataOrder = (i: number) => owners.has(projects[i]!.id) && projects.slice(0, i).some((q, j) => j > projects.findIndex((c) => c.id === owners.get(projects[i]!.id)!.id) && !owners.has(q.id) && !q.course)
  let prev = 0
  projects.forEach((p, i) => { const s = st.get(p.id); if (s == null) { out.push(`놓이지 않음 ${p.name}`); return } if (s < prev) out.push(`${dataOrder(i) ? '자료 순서' : 'I2'} ${p.name}`); prev = Math.max(prev, s) })
  projects.forEach((c, ci) => {
    if (!c.course) return
    const riders = projects.filter((p) => owners.get(p.id)?.id === c.id)
    if (!riders.length) return
    const cEnd = projectEndWeek(st.get(c.id)!, c)
    const rEnd = Math.max(cEnd, ...riders.map((p) => projectEndWeek(st.get(p.id)!, p)))
    let next = projects.length
    for (let i = ci + 1; i < projects.length; i++) if (projects[i]!.course) { next = i; break }
    projects.slice(ci + 1, next).forEach((a, k) => {
      if (owners.has(a.id) || st.get(a.id)! > rEnd) return
      // 이 걸음보다 앞에 적힌 딸린 걸음만으로도 겹치면 배치 문제(I1), 뒤에 적힌 딸린 걸음 때문이면 자료 순서
      const before = riders.filter((r) => projects.indexOf(r) < ci + 1 + k)
      const endBefore = Math.max(cEnd, ...before.map((p) => projectEndWeek(st.get(p.id)!, p)))
      out.push(`${st.get(a.id)! <= endBefore ? 'I1' : '자료 순서'} ${a.name}`)
    })
    const W = riders.reduce((n, p) => n + projectWeeks(p), 0)
    if (!restoredAny && W <= projectWeeks(c)) for (const r of riders) if (projectEndWeek(st.get(r.id)!, r) > cEnd) out.push(`I3 ${r.name}`)
  })
  return out
}

const isRiderChange = (c: SituationChange) => c.kind === 'move' || !!c.restorable || !!c.fixYear || c.reason === TEACHING_REASON || (c.kind === 'shorten' && !!c.toLabel?.startsWith('남은 '))
const describeChange = (c: SituationChange) => `${c.kind === 'move' ? '옮김' : c.kind === 'shorten' ? `줄임(${c.toLabel})` : c.restored ? (c.movedAfter ? '되돌림→졸업 뒤' : '되돌림') : '뺌'} ${c.name}`
// 그 갈래의 학부 과정 연수(졸업 학년)
const maxYearOf = (prep: JobPreparation, track: string | null) => {
  const path = prep.paths.find((p) => p.track === track) ?? prep.paths[0]!
  let y = 0
  for (const i of path.items) { const p = prep.projects[i.ref]; if (p?.course && !i.optional && !i.major && !p.replacesCollege) y = Math.max(y, Math.round(p.weeks / 52)) }
  return y || 4
}

describe.skipIf(!DUMP)('실제 자료 전수 — 재학생 계산(정20)', () => {
  it('30개 계획 × 갈래 × 학년 × 시작일 × 속도', () => {
    const dump = JSON.parse(fs.readFileSync(DUMP!, 'utf8')) as Record<string, JobPreparation>
    const fails: string[] = []
    const overflow = new Map<string, Set<string>>()   // 넘침 규칙이 걸음을 뺀 계획 · 학년
    const plans = new Set<string>(); const jobs = new Set<string>()
    let runs = 0; let others = 0
    const otherPlans = new Set<string>()
    const dataOrder = new Set<string>()
    const longCourse = new Set<string>()
    const notLastYear = new Set<string>()   // 졸업 학년이 아닌데 넘침이 생긴 경우(이유 글이 '하는'으로)
    const kindCount = { practice: 0, class: 0, teaching: 0, move: 0, examShorten: 0 }
    let highRuns = 0
    for (const [code, prep] of Object.entries(dump)) {
      const shortenable = prep.paths.some((path) => path.items.some((i) => {
        const p = prep.projects[i.ref]
        return p?.course && !i.optional && !i.major && !p.replacesCollege && Math.round(p.weeks / 52) > 1 && (i.skipFor === 'any' || !!prep.plan.relatedMajor)
      }))
      const hasDuring = prep.paths.some((path) => path.items.some((i) => i.during))
      const tracks = prep.tracks.length ? prep.tracks.map((t) => t.id) : [null]
      if (shortenable) {
        plans.add(prep.plan.jobCode); jobs.add(code)
        const maxYear = collegeYearsOf(prep)   // 학년 칩 수(①-나 — 5·6년 과정은 5·6학년까지)
        for (const track of tracks) for (let year = 1; year <= maxYear; year++) for (const today of STARTS) {
          const prof: CareerProfile = { school: 'college', year, relatedJobs: [{ jobCode: code, name: prep.title }], has: [], records: [] }
          const t = buildSituationTemplate(prep, track, prof, { today })
          if (!t) { fails.push(`${code} ${track} ${year}학년: 템플릿 없음`); continue }
          // I4 — 남은 과정은 1주 이상, 예전 계산(남은 해 × 52)보다 길지 않다
          for (const c of t.changes ?? []) if (c.kind === 'shorten' && c.fromWeeks && c.toWeeks != null && c.toLabel?.includes('월까지')) {
            const total = Math.round(c.fromWeeks / 52)
            if (c.toWeeks < 1 || c.toWeeks > Math.max(1, total - Math.min(year, total) + 1) * 52) fails.push(`${code} ${track} ${year}학년 ${keyOf(today)}: I4 ${c.toWeeks}`)
          }
          if (year >= 5 && keyOf(today) === '2026-12-09') {
            const c = (t.changes ?? []).find((x) => x.kind === 'shorten' && x.toLabel?.includes('월까지'))
            longCourse.add(`${prep.plan.jobCode} ${prep.plan.displayName} ${year}학년: ${c?.toLabel ?? '줄이지 않음'}`)
          }
          const restorable = (t.changes ?? []).filter((c) => c.restorable).map((c) => c.ref)
          // 넘침 규칙이 바꾼 것(2026-12-10 P1~P3) — 뺌(이유별)·옮김·국가시험 줄임
          const riderChanges = (t.changes ?? []).filter(isRiderChange)
          if (riderChanges.length) {
            const k = `${prep.plan.jobCode} ${prep.plan.displayName}${tracks.length > 1 ? ` · ${track}` : ''}`
            if (!overflow.has(k)) overflow.set(k, new Set())
            overflow.get(k)!.add(`${year}학년${year >= maxYearOf(prep, track) ? '(졸업 학년)' : ''} · ${keyOf(today)} · ${riderChanges.map(describeChange).join(' / ')}`)
            if (year < maxYearOf(prep, track)) notLastYear.add(`${k} ${year}학년 ${keyOf(today)}`)
            for (const c of riderChanges) kindCount[c.kind === 'move' ? 'move' : c.kind === 'shorten' ? 'examShorten' : c.reason === TEACHING_REASON ? 'teaching' : c.fixYear ? 'practice' : 'class']++
          }
          // P2 — 면허 국가시험은 빠지지 않는다(이미 해 둔 것 없음)
          const path = prep.paths.find((p) => p.track === track) ?? prep.paths[0]!
          for (const i of path.items) {
            const p = prep.projects[i.ref]
            if (!p || !i.during || i.optional || riderKindOf(p) !== 'exam') continue
            if (!t.projects.some((q) => q.name.startsWith(p.name))) fails.push(`${code} ${track} ${year}학년 ${keyOf(today)}: P2 국가시험이 빠짐 ${p.name}`)
          }
          const variants: { projects: Project[]; restored: boolean }[] = [{ projects: t.projects, restored: false }]
          if (restorable.length) variants.push({ projects: buildSituationTemplate(prep, track, prof, { today, restored: new Set(restorable) })!.projects, restored: true })
          for (const v of variants) for (const h of PACES) {
            const st = place(v.projects, keyOf(today), h)
            const b = broken(v.projects, st, v.restored)
            const where = `${code} ${track} ${year}학년 ${keyOf(today)} 주${h}시간${v.restored ? ' 되돌림' : ''}`
            b.filter((x) => x.startsWith('자료 순서')).forEach((x) => dataOrder.add(`${code} ${prep.plan.displayName} · ${x}`))
            const real = b.filter((x) => !x.startsWith('자료 순서'))
            if (real.length) fails.push(`${where}: ${real.join(', ')}`)
            runs++
          }
        }
      } else if (hasDuring) {
        otherPlans.add(prep.plan.jobCode)
        for (const track of tracks) for (const school of ['high', 'college_grad'] as const) for (const h of PACES) {
          const prof: CareerProfile = { school, relatedJobs: [{ jobCode: code, name: prep.title }], has: [], records: [] }
          const t = buildSituationTemplate(prep, track, prof, { today: STARTS[0] })
          if (!t) continue
          const st = place(t.projects, keyOf(STARTS[0]!), h)
          const b = broken(t.projects, st, true).filter((x) => !x.startsWith('I3'))
          b.filter((x) => x.startsWith('자료 순서')).forEach((x) => dataOrder.add(`${code} ${prep.plan.displayName} · ${x}`))
          const real = b.filter((x) => !x.startsWith('자료 순서'))
          if (real.length) fails.push(`${code} ${track} ${school} 주${h}시간: ${real.join(', ')}`)
          others++
        }
      }
    }
    // 고등학생 1~3학년 · 고3 수능 '봤어요' — 수능 걸음 셋이 든 계획마다(①-나)
    for (const [code, prep] of Object.entries(dump)) {
      const hasCsat = prep.paths.some((path) => path.items.some((i) => (CSAT_REFS as readonly string[]).includes(i.ref)))
      if (!hasCsat) continue
      const tracks = prep.tracks.length ? prep.tracks.map((t) => t.id) : [null]
      for (const track of tracks) for (const year of [1, 2, 3]) for (const csatTaken of year === 3 ? [false, true] : [false]) for (const h of [8, 16]) {
        const prof: CareerProfile = { school: 'high', year, relatedJobs: [], has: [], records: [] }
        const t = buildSituationTemplate(prep, track, prof, { today: STARTS[0], csatTaken })
        if (!t) continue
        const csatLeft = t.projects.filter((p) => p.name.startsWith('수능')).length
        if (csatTaken && csatLeft) fails.push(`${code} ${track} 고3 봤어요: 수능 걸음이 남음 ${csatLeft}`)
        const st = place(t.projects, keyOf(STARTS[0]!), h)
        const b = broken(t.projects, st, true).filter((x) => !x.startsWith('I3'))
        b.filter((x) => x.startsWith('자료 순서')).forEach((x) => dataOrder.add(`${code} ${prep.plan.displayName} · ${x}`))
        const real = b.filter((x) => !x.startsWith('자료 순서'))
        if (real.length) fails.push(`${code} ${track} 고${year}${csatTaken ? ' 봤어요' : ''} 주${h}시간: ${real.join(', ')}`)
        highRuns++
      }
    }
    // 수능을 본 고3·졸업생(2026-12-10) — 12-10 · 1-15 · 2-27에 들어온 사람. 대학 과정은 2027-03-01 주에, 원서 걸음은 2월 말 안에, 그 사이는 빈 주
    let csatRuns = 0
    const csatNoCourse = new Set<string>()   // 그 갈래에 수능 걸음이 없다(계획 안 다른 갈래에만 있음)
    const csatLaterStart = new Set<string>()  // 앞 걸음 때문에 3월 1일보다 뒤에 시작
    const csatApplyLate = new Set<string>()   // 앞 걸음에 밀려 원서 걸음이 2월 말 주를 넘김
    const csatApply: Record<string, string> = {}
    for (const [code, prep] of Object.entries(dump)) {
      const hasCsat = prep.paths.some((path) => path.items.some((i) => (CSAT_REFS as readonly string[]).includes(i.ref)))
      if (!hasCsat) continue
      const tracks = prep.tracks.length ? prep.tracks.map((t) => t.id) : [null]
      for (const track of tracks) for (const who of ['high', 'hs_grad'] as const) for (const today of [new Date(2026, 11, 10), new Date(2027, 0, 15), new Date(2027, 1, 27)]) for (const h of [8, 16]) {
        const prof: CareerProfile = { school: who, ...(who === 'high' ? { year: 3 } : {}), relatedJobs: [], has: [], records: [] }
        const t = buildSituationTemplate(prep, track, prof, { today, csatTaken: true })
        if (!t) continue
        const start = keyOf(today)
        const where = `${code} ${track} ${who} ${start} 주${h}시간`
        const course = t.projects.find((p) => p.course && p.dateStart)
        if (!course) { csatNoCourse.add(`${code} ${prep.plan.displayName} ${track ?? ''}`); continue }
        if (course.dateStart! < '2027-03-01') fails.push(`${where}: 대학 과정 시작 ${course.dateStart}`)
        const st = place(t.projects, start, h)
        const cw = weekOfDate(start, parseDateKey(course.dateStart!)!, weekdayOf(start))!
        if (course.dateStart !== '2027-03-01') csatLaterStart.add(`${code} ${prep.plan.displayName} ${track ?? ''} ${start}: ${course.dateStart}`)
        if (st.get(course.id) !== cw) fails.push(`${where}: 대학 과정이 ${st.get(course.id)}주차(3월 1일 주는 ${cw})`)
        const apply = t.projects.find((p) => p.name.startsWith('대학 원서'))
        csatApply[`${who} ${start}`] = apply ? `${apply.name} ${projectWeeks(apply)}주` : '뺌'
        // 원서 걸음 — 오늘~2월 말일(두 날 포함)을 7로 나눈 주 수 이하 · 2월 28일이 든 주 안에 끝난다(앞 걸음이 있으면 밀릴 수 있다 — 따로 센다)
        if (apply && projectWeeks(apply) > applyWeeksLeft(today)) fails.push(`${where}: 원서 걸음 ${projectWeeks(apply)}주`)
        if (apply && projectEndWeek(st.get(apply.id)!, apply) > weekOfDate(start, parseDateKey('2027-02-28')!, weekdayOf(start))!) csatApplyLate.add(`${where}: ${st.get(apply.id)}주차부터 ${projectWeeks(apply)}주`)
        if (!apply && applyWeeksLeft(today) >= 1) fails.push(`${where}: 원서 걸음이 빠짐`)
        const b = broken(t.projects, st, true).filter((x) => !x.startsWith('I3') && !x.startsWith('자료 순서'))
        if (b.length) fails.push(`${where}: ${b.join(', ')}`)
        csatRuns++
      }
    }
    if (REPORT) {
      fs.writeFileSync(REPORT, JSON.stringify({
        plans: plans.size, jobs: jobs.size, runs, otherPlans: otherPlans.size, otherRuns: others, highRuns, fails, dataOrder: [...dataOrder], longCourse: [...longCourse],
        notLastYear: [...notLastYear], kindCount, csatRuns, csatNoCourse: [...csatNoCourse], csatLaterStart: [...csatLaterStart], csatApplyLate: [...csatApplyLate], csatApply,
        overflow: [...overflow].map(([k, v]) => ({ plan: k, cases: [...v] })),
      }, null, 1))
    }
    expect(plans.size).toBe(30)
    expect(jobs.size).toBe(47)
    expect(fails).toEqual([])
  })
})
