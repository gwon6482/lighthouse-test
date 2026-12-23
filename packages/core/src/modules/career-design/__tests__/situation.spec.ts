import { describe, expect, it } from 'vitest'
import {
  applySituation, collegeYearsOf, graduationEnd, remainingCourseWeeks, asksRelated, haveCandidates, isHad, haveRefOf, situationSentence, toHaeyo, trimFront,
  pairedHaveLabel, haveTargetOf, isOwned, pairedCertIds, sameHave, withoutHave, isCheckedHave, uncheckHave, fillsHave, fitExamWeeks, riderKindOf, MOVED_REASON, TEACHING_REASON,
} from '../lib/situation'
import { buildPlanTemplates, buildSituationTemplate } from '../composables/usePlanTemplates'
import { autoSchedule } from '../composables/usePlanTimeline'
import type { JobPreparation, PrepItem, PrepProject } from '@/modules/encyclopedia/types/encyclopedia'
import type { CareerProfile } from '../types/career-design'

import { item, nurse, profile, project } from './nurseFixture'

// 학사 일정(2026-12-09 정20-A) — 학년 첫날(3월 2일)에 세면 예전 '남은 해 × 52주'와 같은 값이 나온다. 날짜별 값은 아래 '학사 일정' 묶음
const MARCH = new Date(2026, 2, 2)
const run = (p: CareerProfile, today: Date = MARCH) => { const prep = nurse(); return applySituation(prep, prep.paths[0]!, p, { today }) }
const names = (r: ReturnType<typeof run>) => r.rows.map((x) => x.project.id)
const related = { relatedJobs: [{ jobCode: '304004', name: '간호사' }] }

describe('내 진로상황 — 학교와 관련 학과', () => {
  it('고등학생이면 바뀌는 것이 없다 — 수능부터 전체, 과정 중 걸음은 겹쳐 센다', () => {
    const r = run(profile({ school: 'high' }))
    expect(r.changes).toEqual([])
    expect(r.weeks).toBe(52 + 208 + 4 + 3)
    expect(r.optional.map((x) => x.project.id)).toEqual(['cp.toeic'])
  })

  it('관련 학과 2학년 — 입시를 빼고, 대학 과정을 남은 3년으로 줄이고, 이미 해 둔 BLS 를 뺀다', () => {
    const r = run(profile({ school: 'college', year: 2, ...related, has: [{ ref: 'cp.bls', name: 'BLS(기본소생술) 수료' }] }))
    expect(names(r)).toEqual(['cp.degree-4y', 'p.clinical', 'p.skills', 'cp.license', 'cp.hospital', 'cp.resume'])
    expect(r.rows[0]!.project.weeks).toBe(156)
    expect(r.rows[0]!.project.name).toBe('cp.degree-4y(2029년 2월까지)')
    expect(r.rows[0]!.project.phases.map((ph) => ph.weeks)).toEqual([104, 52])     // 1학년을 앞에서 뺐다
    expect(r.weeks).toBe(156 + 4 + 3)                                               // 과정 중 걸음은 남은 3년 안에
    expect(r.courseWeeks).toBe(156)
    expect(r.changes.filter((c) => c.kind === 'cut').map((c) => c.reason)).toEqual(['간호학과에 다니고 있어요', '간호학과에 다니고 있어요', '간호학과에 다니고 있어요', '간호학과에 다니고 있어요', '이미 해 뒀어요'])
    expect(r.changes.find((c) => c.kind === 'shorten')).toMatchObject({ reason: '2학년이에요 · 졸업까지 남은 기간으로 셌어요', fromWeeks: 208, toWeeks: 156, toLabel: '2029년 2월까지(156주)' })
  })

  it('4학년 이상은 마지막 1년만', () => {
    expect(run(profile({ school: 'college', year: 4, ...related })).rows[0]!.project.weeks).toBe(52)
  })

  it('관련 학과 졸업 — 대학 과정과 학교에서 하던 실습을 빼고, 시험·지원 준비와 실무 연습은 남긴다', () => {
    const r = run(profile({ school: 'college_grad', ...related }))
    expect(names(r)).toEqual(['cp.bls', 'p.skills', 'cp.license', 'cp.hospital', 'cp.resume'])
    expect(r.weeks).toBe(1 + 3 + 16 + 4 + 3)        // 과정이 없으니 그대로 센다
    expect(r.courseWeeks).toBe(0)
    expect(r.changes.map((c) => c.reason)).toContain('학교 과정에서 마쳤어요')
    expect(r.changes.find((c) => c.ref === 'cp.apply')!.reason).toBe('간호학과를 졸업했어요')
  })

  it('다른 학과에 다니거나 졸업했으면 바뀌는 것이 없다', () => {
    expect(run(profile({ school: 'college', year: 3 })).changes).toEqual([])
    expect(run(profile({ school: 'college_grad' })).changes).toEqual([])
  })

  it('메모가 자격 이름인 것은 이름까지 같아야 해 둔 것으로 본다', () => {
    const prep = nurse()
    const lic = prep.paths[0]!.items.find((i) => i.ref === 'cp.license')!
    const ref = haveRefOf(prep, lic, prep.projects['cp.license']!)
    expect(ref).toEqual({ key: 'cp.license', label: '간호사 국가시험' })
    expect(isHad([{ ref: 'cp.license', name: '물리치료사 국가시험' }], ref, true)).toBe(false)
    expect(isHad([{ ref: 'cp.license', name: '간호사 국가시험' }], ref, true)).toBe(true)
    expect(names(run(profile({ has: [{ ref: 'cp.license', name: '간호사 국가시험' }] })))).not.toContain('cp.license')
  })

  it('체크리스트는 필수 걸음 가운데 자격·면허·어학·근무 경험만 — 선택 걸음과 학교 과정은 빠진다', () => {
    expect(haveCandidates(nurse()).map((c) => c.label)).toEqual(['BLS(기본소생술) 수료', '간호사 국가시험'])
  })

  it('한 줄 설명', () => {
    const prep = nurse()
    expect(situationSentence(prep, profile({ school: 'college', year: 2, ...related }))).toBe('간호학과 2학년이에요')
    expect(situationSentence(prep, profile({ school: 'college', year: 4, ...related }))).toBe('간호학과 4학년이에요')   // 12-09부터 학년은 지금 학년 숫자(마지막 칩 '4+'도 4)
    expect(situationSentence(prep, profile({ school: 'college_grad', ...related }))).toBe('간호학과를 졸업했어요')
    expect(situationSentence(prep, profile({ school: 'college', year: 1 }))).toBe('대학생 1학년이에요')
    expect(situationSentence(prep, profile({ school: 'hs_grad' }))).toBe('고등학교를 졸업했어요')
  })

  it('템플릿 카드 — 이유와 함께 하나의 플랜, 과정 중 표시는 남은 과정에 붙는다', () => {
    const t = buildSituationTemplate(nurse(), null, profile({ school: 'college', year: 2, ...related }), { today: MARCH })!
    expect(t.stage).toBe('mine')
    expect(t.who).toBe('간호학과 2학년이에요')
    expect(t.weeks).toBe(156 + 4 + 3)
    expect(t.projects.map((p) => [p.name, !!p.course, !!p.during, p.curriculum?.length])).toEqual([
      ['cp.degree-4y(2029년 2월까지)', true, false, 156], ['cp.bls', false, true, 1], ['p.clinical', false, true, 25], ['p.skills', false, true, 3],
      ['cp.license', false, true, 16], ['cp.hospital', false, false, 4], ['cp.resume', false, false, 3],
    ])
    expect(t.optional.map((o) => o.name)).toEqual(['cp.toeic'])
  })
})

describe('내 진로상황 — 법조·전공 과목·대학원', () => {
  it('법조(skipFor any) — 학과와 상관없이 대학생이면 입시를 빼고 학부는 남은 학년만, 졸업이면 학부까지', () => {
    const prep = nurse()
    for (const i of prep.paths[0]!.items) if (!i.major) i.skipFor = 'any'
    prep.plan.relatedMajor = null
    expect(asksRelated(prep)).toBe(false)
    const enrolled = applySituation(prep, prep.paths[0]!, profile({ school: 'college', year: 3 }), { today: MARCH })
    expect(enrolled.changes.filter((c) => c.kind === 'cut').map((c) => c.reason)).toEqual(Array(4).fill('대학에 다니고 있어요'))
    expect(enrolled.rows[0]!.project.weeks).toBe(104)
    const graduated = applySituation(prep, prep.paths[0]!, profile({ school: 'college_grad' }))
    expect(graduated.rows.map((r) => r.project.id)).not.toContain('cp.degree-4y')
    expect(graduated.changes.find((c) => c.ref === 'cp.apply')!.reason).toBe('대학을 졸업했어요')
  })

  it('전공 과목에서 배우는 걸음 — 관련 학과면 빼고 이유를 해요체로', () => {
    const prep = nurse()
    prep.paths[0]!.items = [item('p.basics', 1, { major: false, skip: '경영학 마케팅 과목에서 배운다' }), item('cp.hospital', 2)]
    prep.projects['p.basics'] = project('p.basics', 4, { type: 'edu', subtype: 'major', category: 'knowledge' })
    expect(asksRelated(prep)).toBe(true)
    const r = applySituation(prep, prep.paths[0]!, profile({ school: 'college', year: 1, ...related }))
    expect(r.changes).toEqual([{ kind: 'cut', ref: 'p.basics', name: 'p.basics', reason: '경영학 마케팅 과목에서 배워요' }])
    expect(applySituation(prep, prep.paths[0]!, profile({ school: 'college', year: 1 })).changes).toEqual([])
  })

  it('석사 — 대학원생이면 남은 1년, 대학원 졸업이면 과정과 학위 논문을 뺀다', () => {
    const prep = nurse()
    prep.paths[0]!.items = [item('cp.master-2y', 1), item('p.thesis', 2, { during: true }), item('cp.resume', 3)]
    prep.projects['cp.master-2y'] = project('cp.master-2y', 104, { type: 'edu', subtype: 'graduate', category: 'knowledge', course: true })
    prep.projects['p.thesis'] = project('p.thesis', 28, { type: 'output', subtype: 'research', category: 'portfolio' })
    const inGrad = applySituation(prep, prep.paths[0]!, profile({ school: 'grad_school', ...related }))
    expect(inGrad.rows.map((r) => [r.project.id, r.project.weeks])).toEqual([['cp.master-2y', 52], ['p.thesis', 28], ['cp.resume', 3]])
    expect(inGrad.weeks).toBe(52 + 3)
    const done = applySituation(prep, prep.paths[0]!, profile({ school: 'grad_done', ...related }))
    expect(done.rows.map((r) => r.project.id)).toEqual(['cp.resume'])
  })
})

// 학점은행으로 전문학사 받기(replacesCollege, 2026-11-19) — 사회복지사 공통 첫 걸음과 같은 모양
const creditBank = (): JobPreparation => {
  const projects: Record<string, PrepProject> = {
    'cp.credit-bank-associate': project('cp.credit-bank-associate', 104, { type: 'edu', subtype: 'major', category: 'knowledge', course: true, replacesCollege: true, name: '학점은행으로 전문학사 받기(80학점)', phases: [{ weeks: 52, title: '첫해', items: ['가'] }, { weeks: 52, title: '둘째 해', items: ['나'] }] }),
    'cp.sw2': project('cp.sw2', 73, { type: 'cert', subtype: 'national-license', category: 'qualification' }),
    'cp.volunteer': project('cp.volunteer', 12, { type: 'activity', subtype: 'volunteer', category: 'experience' }),
  }
  const skipAny = '대학에 다니고 있거나 졸업했다 — 학위 요건은 대학 학위로 채운다'
  return {
    jobCode: '231101', title: '사회복지사', displayName: '사회복지사', shared: false,
    plan: { jobCode: '231101', title: '사회복지사', displayName: '사회복지사', family: 'welfare', familyName: null, status: 'draft', updatedAt: null, summary: '', gate: null, caution: null, checked: null, relatedMajor: '사회복지학과' },
    tracks: [], defaultTrack: null,
    paths: [{
      track: null,
      items: [
        item('cp.credit-bank-associate', 0.5, { major: false, skipFor: 'any', skip: skipAny }),
        item('cp.sw2', 1, { major: false, skip: '사회복지학과 교육과정에 포함돼 있다', during: true }),
        item('cp.volunteer', 2),
      ],
      totals: { nonMajor: { count: 0, weeks: 0 }, major: { count: 0, weeks: 0 }, optional: 0 },
    }],
    projects,
  }
}
const runCredit = (p: CareerProfile) => { const prep = creditBank(); return applySituation(prep, prep.paths[0]!, p) }

describe('내 진로상황 — 대학 학위를 대신하는 과정(학점은행 전문학사)', () => {
  it('고졸이면 그대로 — 과목 이수는 과정 안에 겹쳐 센다', () => {
    const r = runCredit(profile({ school: 'hs_grad' }))
    expect(r.changes).toEqual([])
    expect(r.weeks).toBe(104 + 12)
    expect(r.rows.find((x) => x.item.ref === 'cp.sw2')!.during).toBe(true)
  })
  it('다른 학과 대학생 — 남은 학년으로 줄이지 않고 빼고, 과목 이수는 따로 센다', () => {
    const r = runCredit(profile({ school: 'college', year: 2 }))
    expect(r.changes).toEqual([{ kind: 'cut', ref: 'cp.credit-bank-associate', name: '학점은행으로 전문학사 받기(80학점)', reason: '대학에 다니고 있어요' }])
    expect(r.rows.map((x) => x.item.ref)).toEqual(['cp.sw2', 'cp.volunteer'])
    expect(r.rows[0]!.during).toBe(false)
    expect(r.weeks).toBe(73 + 12)
  })
  it('다른 학과 졸업 — 과정을 빼고 과목 이수는 남긴다(학교에서 마친 걸음으로 보지 않는다)', () => {
    const r = runCredit(profile({ school: 'college_grad' }))
    expect(r.changes.map((c) => c.reason)).toEqual(['대학을 졸업했어요'])
    expect(r.weeks).toBe(73 + 12)
  })
  it('관련 학과(사회복지학과) 대학생 — 과정과 전공 과목 걸음을 함께 뺀다', () => {
    const r = runCredit(profile({ school: 'college', year: 2, relatedJobs: [{ jobCode: '231101', name: '사회복지사' }] }))
    expect(r.rows.map((x) => x.item.ref)).toEqual(['cp.volunteer'])
  })
})

describe('도움 함수', () => {
  it('학교 과정을 앞에서부터 줄인다', () => {
    expect(trimFront([{ weeks: 52, title: 'a', items: [] }, { weeks: 104, title: 'b', items: [] }, { weeks: 52, title: 'c', items: [] }], 104).map((p) => [p.title, p.weeks])).toEqual([['b', 52], ['c', 52]])
  })
  it('자료의 -다 꼴 이유를 해요체로', () => {
    expect(toHaeyo('사회복지학과 교육과정에 포함돼 있다')).toBe('사회복지학과 교육과정에 포함돼 있어요')
    expect(toHaeyo('상경 계열 전공 과목으로 채워진다')).toBe('상경 계열 전공 과목으로 채워져요')
    expect(toHaeyo('전공 교육과정이 대신한다')).toBe('전공 교육과정이 대신해요')
  })
})

// ── 필기·실기(1·2차) 짝 걸음과 옛 열쇠(2026-11-17) ──
// 자료(data/written-practical): 자격을 따는 뒤 걸음이 예전 id 그대로, 앞 걸음은 '<id>-written'·'<id>-first'. 짝 두 걸음은 메모가 같다
const cert = (id: string, over: Partial<PrepProject> = {}) => project(id, 8, { type: 'cert', subtype: 'national-tech', category: 'qualification', ...over })
const planOf = (items: PrepItem[], projects: Record<string, PrepProject>, jobCode = '135001'): JobPreparation => {
  const prep = nurse()
  return {
    ...prep, jobCode, plan: { ...prep.plan, jobCode, relatedMajor: null },
    paths: [{ ...prep.paths[0]!, items }],
    projects: { 'cp.resume': prep.projects['cp.resume']!, ...projects },
  }
}
const cutRefs = (prep: JobPreparation, has: CareerProfile['has']) =>
  applySituation(prep, prep.paths[0]!, profile({ has })).changes.filter((c) => c.kind === 'cut').map((c) => `${c.ref} ${c.reason}`)
// 기사 두 개(메모가 자격 이름) — 한 계획에 같은 앞 걸음 번호가 둘 나온다(140207 건축시공 qs 갈래와 같은 모양)
const twoEngineers = () => planOf(
  [item('cp.engineer-cert-written', 1, { note: '전기기사' }), item('cp.engineer-cert', 1.5, { note: '전기기사' }),
    item('cp.engineer-cert-written', 2, { note: '정보통신기사 — 선임 자격' }), item('cp.engineer-cert', 2.5, { note: '정보통신기사 — 선임 자격' }), item('cp.resume', 3)],
  { 'cp.engineer-cert-written': cert('cp.engineer-cert-written', { haveLabel: '기사 필기 합격' }), 'cp.engineer-cert': cert('cp.engineer-cert', { haveLabel: '기사 자격', haveByNote: true }) },
)
const infoEng = () => planOf(
  [item('cp.info-eng-written', 1), item('cp.info-eng', 1.5), item('cp.resume', 2)],
  { 'cp.info-eng-written': cert('cp.info-eng-written', { haveLabel: '정보처리기사 필기 합격' }), 'cp.info-eng': cert('cp.info-eng', { haveLabel: '정보처리기사' }) },
)

describe('짝 걸음 — 자격을 해 뒀으면 필기·1차·연수도 뺀다', () => {
  it('꼬리 규칙: -written → 예전 id, -first → 예전 id 또는 -second, p.first → p.second', () => {
    expect(pairedCertIds('cp.info-eng-written')).toEqual(['cp.info-eng'])
    expect(pairedCertIds('cp.security-manager-first')).toEqual(['cp.security-manager', 'cp.security-manager-second'])
    expect(pairedCertIds('p.cpa-first')).toEqual(['p.cpa', 'p.cpa-second'])
    expect(pairedCertIds('p.first')).toEqual(['p.second'])
    for (const id of ['cp.info-eng', 'cp.license-practical', 'p.cpa-second', 'p.second']) expect(pairedCertIds(id)).toEqual([])
    // 보건 필기는 꼬리 규칙상 'cp.license' 를 찾지만 그런 걸음이 없어 짝이 생기지 않는다(아래 보건 시험)
    expect(pairedCertIds('cp.license-written')).toEqual(['cp.license'])
  })

  it('자격을 해 뒀으면 필기도 함께 빠진다(이름이 정해진 자격 — 번호로 비교)', () => {
    expect(cutRefs(infoEng(), [{ ref: 'cp.info-eng', name: '정보처리기사' }])).toEqual(['cp.info-eng-written 이미 해 뒀어요', 'cp.info-eng 이미 해 뒀어요'])
  })

  it('필기만 붙었으면 필기만 빠지고 실기는 남는다', () => {
    expect(cutRefs(infoEng(), [{ ref: 'cp.info-eng-written', name: '정보처리기사 필기 합격' }])).toEqual(['cp.info-eng-written 이미 해 뒀어요'])
  })

  it('기사가 둘이면 해 둔 기사의 필기만 빠진다(메모가 자격 이름)', () => {
    const prep = twoEngineers()
    const r = applySituation(prep, prep.paths[0]!, profile({ has: [{ ref: 'cp.engineer-cert', name: '정보통신기사 — 선임 자격' }] }))
    expect(r.rows.map((x) => `${x.item.ref} ${x.item.note ?? ''}`)).toEqual(['cp.engineer-cert-written 전기기사', 'cp.engineer-cert 전기기사', 'cp.resume '])
  })

  it('앞 걸음 체크리스트 이름에 자격 이름을 붙이고, 이름으로 비교한다(다른 기사의 필기는 안 빠진다)', () => {
    const prep = twoEngineers()
    expect(haveCandidates(prep).map((c) => `${c.label}${c.byNote ? '' : ' (번호만)'}`)).toEqual([
      '전기기사 필기 합격', '전기기사', '정보통신기사 필기 합격 — 선임 자격', '정보통신기사 — 선임 자격',
    ])
    const r = applySituation(prep, prep.paths[0]!, profile({ has: [{ ref: 'cp.engineer-cert-written', name: '전기기사 필기 합격' }] }))
    expect(r.rows.map((x) => `${x.item.ref} ${x.item.note ?? ''}`)).toEqual([
      'cp.engineer-cert 전기기사', 'cp.engineer-cert-written 정보통신기사 — 선임 자격', 'cp.engineer-cert 정보통신기사 — 선임 자격', 'cp.resume ',
    ])
  })

  it('앞 걸음 이름 — 끝의 \' — 설명\'은 뒤로, 괄호는 자격 이름이라 그대로, 1차는 \'1차 합격\'', () => {
    expect(pairedHaveLabel('정보보안기사', 'cp.engineer-cert-written')).toBe('정보보안기사 필기 합격')
    expect(pairedHaveLabel('가스기능사 — 가스 점검원 우대', 'cp.craftsman-cert-written')).toBe('가스기능사 필기 합격 — 가스 점검원 우대')
    expect(pairedHaveLabel('미용사(일반)', 'cp.craftsman-cert-written')).toBe('미용사(일반) 필기 합격')
    expect(pairedHaveLabel('경영지도사', 'p.co-cert-first')).toBe('경영지도사 1차 합격')
  })

  it('예전부터 나눈 전문자격 1·2차도 같은 원리(직업 전용 열쇠 \'계획 코드:p.번호\')', () => {
    const cpa = planOf([item('p.cpa-first', 1), item('p.cpa-second', 2)], { 'p.cpa-first': cert('p.cpa-first'), 'p.cpa-second': cert('p.cpa-second') }, '023101')
    expect(cutRefs(cpa, [{ ref: '023101:p.cpa-second', name: 'p.cpa-second' }])).toEqual(['p.cpa-first 이미 해 뒀어요', 'p.cpa-second 이미 해 뒀어요'])
    const customs = planOf([item('p.first', 1), item('p.second', 2)], { 'p.first': cert('p.first'), 'p.second': cert('p.second') }, '023301')
    expect(cutRefs(customs, [{ ref: '023301:p.second', name: 'p.second' }])).toEqual(['p.first 이미 해 뒀어요', 'p.second 이미 해 뒀어요'])
    // 다른 직업의 같은 번호(p.second)는 다른 열쇠다
    expect(cutRefs(customs, [{ ref: '023401:p.second', name: 'p.second' }])).toEqual([])
  })

  it('보건의료 국가시험 필기·실기는 짝이 아니다 — 직종마다 먼저 보는 시험이 달라 한쪽이 다른 쪽을 품지 않는다', () => {
    const lic = planOf(
      [item('cp.license-practical', 1, { note: '치과기공사 국가시험 실기' }), item('cp.license-written', 2, { note: '치과기공사 국가시험 필기' })],
      { 'cp.license-written': cert('cp.license-written', { subtype: 'national-license', haveByNote: true }), 'cp.license-practical': cert('cp.license-practical', { subtype: 'national-license', haveByNote: true }) },
    )
    expect(cutRefs(lic, [{ ref: 'cp.license-written', name: '치과기공사 국가시험 필기' }])).toEqual(['cp.license-written 이미 해 뒀어요'])
  })

  it('템플릿(비전공·기본 플랜)도 같은 규칙 — 앞 걸음 \'다시 넣기\'는 짝인 자격도 함께 뺀다', () => {
    const prep = infoEng()
    const has = [{ ref: 'cp.info-eng', name: '정보처리기사' }]
    const t = buildPlanTemplates(prep, null, has)[0]!
    expect(t.projects.map((p) => p.name)).toEqual(['cp.resume'])
    expect(t.skipped.map((s) => s.label)).toEqual(['정보처리기사 필기 합격', '정보처리기사'])
    const front = t.skipped[0]!
    expect(front.pair).toMatchObject({ key: 'cp.info-eng', label: '정보처리기사' })
    expect(withoutHave(has, front)).toEqual([])
    // 뒤 걸음만 다시 넣어도 둘 다 돌아온다(필기는 자격 때문에 빠졌던 것)
    expect(buildPlanTemplates(prep, null, withoutHave(has, t.skipped[1]!))[0]!.projects).toHaveLength(3)
  })

  it('isOwned 는 자격·면허·어학·근무 경험만(채용 필기 같은 걸음은 짝이어도 보지 않는다)', () => {
    const prep = planOf([item('cp.major-written', 1)], { 'cp.major-written': project('cp.major-written', 8, { type: 'hiring', subtype: 'ncs', category: 'qualification' }), 'cp.major': cert('cp.major') })
    expect(isOwned(prep, [{ ref: 'cp.major', name: 'cp.major' }], prep.paths[0]!.items[0]!, prep.projects['cp.major-written']!)).toBe(false)
  })
})

// ── 운전 경력 — 같은 사실의 다른 열쇠(2026-12-23 LHT-092) ──
// 화물은 면허 → 1년(cp.drive-exp-1y) → 2년째(cp.drive-exp-2nd) → 자격시험, 택배는 면허 → 2년(cp.drive-exp-2y) 한 걸음. 주 수는 예시
const drive = (id: string, weeks: number, haveLabel: string) =>
  project(id, weeks, { type: 'activity', subtype: 'work', category: 'experience', period: true, waitGate: true, mayHave: true, daysPerWeek: 2, scope: 'family', haveLabel })
const driverLicense = () => cert('cp.driver-license', { weeks: 6, phases: [{ weeks: 6, title: '면허', items: ['가'] }], mayHave: true })
const cargoExam = () => cert('p.cargo', { weeks: 4, phases: [{ weeks: 4, title: '시험', items: ['가'] }] })
const cargo = () => planOf(
  [item('cp.driver-license', 1), item('cp.drive-exp-1y', 2), item('cp.drive-exp-2nd', 3), item('p.cargo', 4)],
  { 'cp.driver-license': driverLicense(), 'cp.drive-exp-1y': drive('cp.drive-exp-1y', 52, '운전면허 딴 지 1년 넘음'),
    'cp.drive-exp-2nd': drive('cp.drive-exp-2nd', 52, '운전면허 딴 지 2년 넘음'), 'p.cargo': cargoExam() },
  '622304',
)
const ownedRefs = (prep: JobPreparation, has: CareerProfile['has']) =>
  prep.paths[0]!.items.filter((i) => isOwned(prep, has, i, prep.projects[i.ref]!)).map((i) => i.ref)
const two = (ref: string) => [{ ref, name: '운전면허 딴 지 2년 넘음' }]

describe('운전 경력 — 2년을 해 뒀으면 1년도, 2년째와 2년은 같은 사실', () => {
  it('화물: 2년째만 체크해도 1년·2년째(그리고 면허) 모두 해 둔 것', () => {
    expect(ownedRefs(cargo(), two('cp.drive-exp-2nd'))).toEqual(['cp.driver-license', 'cp.drive-exp-1y', 'cp.drive-exp-2nd'])
  })
  it('택배에서 체크한 2년(cp.drive-exp-2y)이 화물로 바꿔도 이어진다', () => {
    expect(ownedRefs(cargo(), two('cp.drive-exp-2y'))).toEqual(['cp.driver-license', 'cp.drive-exp-1y', 'cp.drive-exp-2nd'])
  })
  it('1년만 체크하면 2년째는 남는다(면허 기간이 지났으니 면허는 있다)', () => {
    expect(ownedRefs(cargo(), [{ ref: 'cp.drive-exp-1y', name: '운전면허 딴 지 1년 넘음' }])).toEqual(['cp.driver-license', 'cp.drive-exp-1y'])
  })
  it('택배 계획의 2년 걸음도 화물에서 체크한 2년째로 빠진다', () => {
    const parcel = planOf(
      [item('cp.driver-license', 1), item('cp.drive-exp-2y', 2), item('p.cargo', 3)],
      { 'cp.driver-license': driverLicense(), 'cp.drive-exp-2y': drive('cp.drive-exp-2y', 104, '운전면허 딴 지 2년 넘음'), 'p.cargo': cargoExam() },
      '624101',
    )
    expect(ownedRefs(parcel, two('cp.drive-exp-2nd'))).toEqual(['cp.driver-license', 'cp.drive-exp-2y'])
  })
  it('체크리스트는 1년·2년째 두 줄 그대로 — 1년 줄에 그것을 덮는 2년 열쇠가 실린다', () => {
    const c = haveCandidates(cargo())
    expect(c.map((t) => t.key)).toEqual(['cp.driver-license', 'cp.drive-exp-1y', 'cp.drive-exp-2nd', '622304:p.cargo'])
    expect(c.find((t) => t.key === 'cp.drive-exp-1y')!.alsoBy).toEqual(['cp.drive-exp-2nd', 'cp.drive-exp-2y'])
    expect(c.find((t) => t.key === 'cp.driver-license')!.alsoBy).toEqual(['cp.drive-exp-1y', 'cp.drive-exp-2nd', 'cp.drive-exp-2y'])
    expect(c.find((t) => t.key === '622304:p.cargo')!.alsoBy).toBeUndefined()
  })
  it('내 진로상황 플랜·템플릿에서 빠지고, 배치하면 화물 자격시험이 두 기다림(104주) 뒤가 아니라 맨 앞으로 온다', () => {
    const prep = cargo()
    const r = applySituation(prep, prep.paths[0]!, profile({ has: two('cp.drive-exp-2nd') }))
    expect(r.rows.map((x) => x.project.id)).toEqual(['p.cargo'])
    const examWeek = (has: CareerProfile['has']) => {
      const t = buildPlanTemplates(prep, null, has)[0]!
      return { names: t.projects.map((p) => p.name), week: autoSchedule(t.projects, 8).find((x) => x.project.name === 'p.cargo')!.week }
    }
    expect(examWeek([]).week).toBe(6 + 52 + 52 + 1)                                // 면허 → 1년 문 → 2년째 문 → 시험
    expect(examWeek([{ ref: 'cp.drive-exp-1y', name: '운전면허 딴 지 1년 넘음' }]).week).toBe(52 + 1)   // 면허는 있고 2년째 문은 남는다
    const owned2 = examWeek(two('cp.drive-exp-2nd'))
    expect(owned2.names).toEqual(['p.cargo'])                                       // 면허 기간 2년이면 면허도 있다
    expect(owned2.week).toBe(1)
  })
  it('1년 \'다시 넣기\'는 그것을 덮던 2년째·2년 저장값도 뺀다 — 안 그러면 다시 들어오지 않는다', () => {
    const prep = cargo()
    const has = [...two('cp.drive-exp-2nd'), ...two('cp.drive-exp-2y'), { ref: 'cp.driver-license', name: 'cp.driver-license' }]
    const t = buildPlanTemplates(prep, null, has)[0]!
    const oneYear = t.skipped.find((s) => s.key === 'cp.drive-exp-1y')!
    const next = withoutHave(has, oneYear)
    expect(next).toEqual([{ ref: 'cp.driver-license', name: 'cp.driver-license' }])
    expect(ownedRefs(prep, next)).toEqual(['cp.driver-license'])
  })
})

// 내 진로상황 체크리스트(CareerSituationForm) — 보이는 체크 = 계획에서 빠지는 것(2026-12-23 리뷰). 짝 자격(필기·1차)은 따로 줄이 있어 예전 그대로
describe('운전 경력 체크리스트 — 체크 모양·풀기·다른 계획에서 고른 것', () => {
  const rows = () => haveCandidates(cargo())
  const row = (key: string) => rows().find((t) => t.key === key)!
  const checked = (has: CareerProfile['has']) => rows().filter((t) => isCheckedHave(has, t)).map((t) => t.key)
  it('① 2년째만 체크하면 1년·면허 상자도 체크로 보인다 — 계획에서 빠지는 것과 같다', () => {
    const has = two('cp.drive-exp-2nd')
    expect(checked(has)).toEqual(['cp.driver-license', 'cp.drive-exp-1y', 'cp.drive-exp-2nd'])
    expect(checked(has)).toEqual(ownedRefs(cargo(), has))
  })
  it('① 1년을 풀면 그것을 덮던 2년째도 풀린다 — 계획에 1년·2년째가 돌아온다', () => {
    const has = [{ ref: 'cp.drive-exp-1y', name: '운전면허 딴 지 1년 넘음' }, ...two('cp.drive-exp-2nd')]
    const next = uncheckHave(has, row('cp.drive-exp-1y'))
    expect(next).toEqual([])
    expect(ownedRefs(cargo(), next)).toEqual([])
  })
  it('② 택배에서 고른 2년(2y)은 화물의 2년째 상자에 체크로 보이고, 다른 계획에서 고른 것으로 따로 보이지 않는다', () => {
    const has = two('cp.drive-exp-2y')
    expect(isCheckedHave(has, row('cp.drive-exp-2nd'))).toBe(true)
    expect(has.filter((h) => !rows().some((c) => fillsHave(h, c)))).toEqual([])
    // 2년째를 풀면 2y 도 지워진다(같은 사실)
    expect(uncheckHave(has, row('cp.drive-exp-2nd'))).toEqual([])
  })
  it('면허를 풀면 면허 기간도 함께 지운다 · 다른 걸음은 남는다', () => {
    const has = [{ ref: 'cp.driver-license', name: '운전면허' }, ...two('cp.drive-exp-2nd'), { ref: 'cp.toeic', name: '토익' }]
    expect(uncheckHave(has, row('cp.driver-license'))).toEqual([{ ref: 'cp.toeic', name: '토익' }])
  })
  it('짝 자격(필기)은 예전 그대로 — 자격을 풀어도 필기는 남고, 자격만 체크해도 필기 상자는 비어 있다', () => {
    const prep = infoEng()
    const [front, cert] = haveCandidates(prep)
    const has = [{ ref: 'cp.info-eng', name: '정보처리기사' }]
    expect(isCheckedHave(has, front!)).toBe(false)
    expect(uncheckHave([...has, { ref: 'cp.info-eng-written', name: '정보처리기사 필기 합격' }], cert!)).toEqual([{ ref: 'cp.info-eng-written', name: '정보처리기사 필기 합격' }])
    expect(uncheckHave([...has, { ref: 'cp.info-eng-written', name: '정보처리기사 필기 합격' }], front!)).toEqual(has)
  })
})

describe('옛 열쇠 — 나누기 전에 저장한 \'이미 해 둔 것\'도 새 걸음으로 읽는다', () => {
  const doctor = () => planOf(
    [item('cp.license-practical', 1, { note: '의사 국가시험 실기', during: true }), item('cp.license-written', 2, { note: '의사 국가시험 필기', during: true }), item('cp.resume', 3)],
    { 'cp.license-written': cert('cp.license-written', { subtype: 'national-license', haveLabel: '보건의료 국가시험 필기 합격', haveByNote: true }),
      'cp.license-practical': cert('cp.license-practical', { subtype: 'national-license', haveLabel: '보건의료 국가시험 실기 합격', haveByNote: true }) },
    '301201',
  )
  const old = { ref: 'cp.license-exam', name: '의사 국가시험(필기·실기)' }

  it('보건의료: \'○ 국가시험(필기·실기)\' 하나가 필기·실기 두 걸음을 뺀다', () => {
    expect(cutRefs(doctor(), [old])).toEqual(['cp.license-practical 이미 해 뒀어요', 'cp.license-written 이미 해 뒀어요'])
  })

  it('다른 직업의 국가시험 저장값은 건드리지 않는다(간호사는 여전히 cp.license-exam 하나)', () => {
    expect(cutRefs(doctor(), [{ ref: 'cp.license-exam', name: '간호사 국가시험' }])).toEqual([])
    expect(names(run(profile({ has: [{ ref: 'cp.license', name: '간호사 국가시험' }] })))).not.toContain('cp.license')
  })

  it('체크리스트에 체크된 것으로 보이고, \'다른 계획에서 고른 것\'으로 따로 남지 않는다', () => {
    const cands = haveCandidates(doctor())
    expect(cands.map((c) => [c.label, isHad([old], c, c.byNote)])).toEqual([['의사 국가시험 실기', true], ['의사 국가시험 필기', true]])
    expect(cands.some((c) => sameHave(old, c))).toBe(true)
  })

  it('하나만 체크를 풀면 남은 걸음은 새 열쇠로 풀어 남긴다', () => {
    const written = haveCandidates(doctor()).find((c) => c.key === 'cp.license-written')!
    expect(withoutHave([old, { ref: 'cp.toeic', name: '토익 점수' }], written)).toEqual([
      { ref: 'cp.license-practical', name: '의사 국가시험 실기' }, { ref: 'cp.toeic', name: '토익 점수' },
    ])
  })

  it('미용사: 메모에서 \'필기·실기\'를 뗀 기능사 — 옛 이름으로 저장한 것도 자격과 필기를 함께 뺀다', () => {
    const beauty = planOf(
      [item('cp.craftsman-cert-written', 1, { note: '미용사(네일)' }), item('cp.craftsman-cert', 1.5, { note: '미용사(네일)' })],
      { 'cp.craftsman-cert-written': cert('cp.craftsman-cert-written', { haveLabel: '기능사 필기 합격' }), 'cp.craftsman-cert': cert('cp.craftsman-cert', { haveLabel: '기능사 자격', haveByNote: true }) },
      '511201',
    )
    expect(cutRefs(beauty, [{ ref: 'cp.craftsman-cert', name: '미용사(네일) 필기·실기' }])).toEqual(['cp.craftsman-cert-written 이미 해 뒀어요', 'cp.craftsman-cert 이미 해 뒀어요'])
    expect(cutRefs(beauty, [{ ref: 'cp.craftsman-cert', name: '미용사(일반) 필기·실기' }])).toEqual([])
    expect(haveTargetOf(beauty, beauty.paths[0]!.items[0]!, beauty.projects['cp.craftsman-cert-written']!)).toMatchObject({ label: '미용사(네일) 필기 합격', byNote: true })
  })
})

// ── 법정 연수(2026-11-17 자료 '법정 교육은 과정 걸음') — 자격을 해 뒀으면 짝인 연수도 뺀다 ──
// 자료: 연수 걸음은 '<자격 걸음 id>-training'(청소년상담사 p.pc-youth-training · 생활스포츠지도사 cp.sports-instructor-cert-training)
describe('짝 걸음 — 연수', () => {
  const training = (id: string, label: string) => project(id, 2, { type: 'edu', subtype: 'required-course', category: 'qualification', mayHave: true, period: true, haveLabel: label })
  const sports = () => planOf(
    [item('cp.sports-instructor-cert-written', 1), item('cp.sports-instructor-cert', 1.5), item('cp.sports-instructor-cert-training', 1.7), item('cp.resume', 2)],
    {
      'cp.sports-instructor-cert-written': cert('cp.sports-instructor-cert-written', { subtype: 'national-license', haveLabel: '생활스포츠지도사 2급 필기 합격' }),
      'cp.sports-instructor-cert': cert('cp.sports-instructor-cert', { subtype: 'national-license', haveLabel: '생활스포츠지도사 2급' }),
      'cp.sports-instructor-cert-training': training('cp.sports-instructor-cert-training', '생활스포츠지도사 2급 연수 수료'),
    },
    '420402',
  )
  const youth = () => planOf(
    [item('p.pc-youth-written', 1), item('p.pc-youth', 1.5), item('p.pc-youth-training', 1.7), item('cp.resume', 2)],
    {
      'p.pc-youth-written': cert('p.pc-youth-written', { subtype: 'national-license', haveLabel: '청소년상담사 필기 합격' }),
      'p.pc-youth': cert('p.pc-youth', { subtype: 'national-license', haveLabel: '청소년상담사' }),
      'p.pc-youth-training': training('p.pc-youth-training', '청소년상담사 자격연수 수료'),
    },
    '231201',
  )

  it('꼬리 규칙: \'<id>-training\' → \'<id>\' · 실무 수습(-train)은 짝이 아니다', () => {
    expect(pairedCertIds('p.pc-youth-training')).toEqual(['p.pc-youth'])
    expect(pairedCertIds('cp.sports-instructor-cert-training')).toEqual(['cp.sports-instructor-cert'])
    expect(pairedCertIds('p.cpla-train')).toEqual([])
    expect(pairedHaveLabel('공조냉동기계기능사', 'cp.x-training')).toBe('공조냉동기계기능사 연수 수료')
  })

  it('자격을 해 뒀으면 필기와 연수까지 함께 빠진다(생활스포츠지도사)', () => {
    expect(cutRefs(sports(), [{ ref: 'cp.sports-instructor-cert', name: '생활스포츠지도사 2급' }])).toEqual([
      'cp.sports-instructor-cert-written 이미 해 뒀어요', 'cp.sports-instructor-cert 이미 해 뒀어요', 'cp.sports-instructor-cert-training 이미 해 뒀어요',
    ])
  })

  it('직업 전용 자격도 같다(청소년상담사 — 열쇠는 \'계획 코드:p.번호\')', () => {
    expect(cutRefs(youth(), [{ ref: '231201:p.pc-youth', name: '청소년상담사' }])).toEqual([
      'p.pc-youth-written 이미 해 뒀어요', 'p.pc-youth 이미 해 뒀어요', 'p.pc-youth-training 이미 해 뒀어요',
    ])
  })

  it('연수만 마쳤다고 고르면 연수만 빠진다 · 필기만 붙었으면 필기만', () => {
    expect(cutRefs(youth(), [{ ref: '231201:p.pc-youth-training', name: '청소년상담사 자격연수 수료' }])).toEqual(['p.pc-youth-training 이미 해 뒀어요'])
    expect(cutRefs(youth(), [{ ref: '231201:p.pc-youth-written', name: '청소년상담사 필기 합격' }])).toEqual(['p.pc-youth-written 이미 해 뒀어요'])
  })

  it('체크리스트 이름은 자료 이름 그대로 — 자격·필기·연수 세 줄', () => {
    expect(haveCandidates(sports()).map((c) => c.label)).toEqual(['생활스포츠지도사 2급 필기 합격', '생활스포츠지도사 2급', '생활스포츠지도사 2급 연수 수료'])
  })

  it('연수의 \'다시 넣기\'는 짝인 자격도 함께 뺀다(연수를 안 마쳤으면 자격도 없다)', () => {
    const has = [{ ref: 'cp.sports-instructor-cert', name: '생활스포츠지도사 2급' }]
    const t = buildPlanTemplates(sports(), null, has)[0]!
    expect(t.skipped.map((s) => s.label)).toEqual(['생활스포츠지도사 2급 필기 합격', '생활스포츠지도사 2급', '생활스포츠지도사 2급 연수 수료'])
    const tr = t.skipped[2]!
    expect(tr.pair).toMatchObject({ key: 'cp.sports-instructor-cert' })
    expect(withoutHave(has, tr)).toEqual([])
  })

  it("'-training' 이 붙었어도 짝인 자격이 없으면 짝이 아니다(발성 훈련·공정 실습)", () => {
    const prep = planOf(
      [item('cp.voice-training', 1), item('p.semi-training', 2)],
      { 'cp.voice-training': project('cp.voice-training', 4, { type: 'skill', subtype: 'field' }), 'p.semi-training': training('p.semi-training', '공정 실습 교육 수료') },
    )
    expect(isOwned(prep, [{ ref: 'cp.voice', name: 'x' }], prep.paths[0]!.items[0]!, prep.projects['cp.voice-training']!)).toBe(false)
    expect(haveTargetOf(prep, prep.paths[0]!.items[1]!, prep.projects['p.semi-training']!).pair).toBeUndefined()
  })
})

// ── 2026-12-09 정20 — 재학생 계산(LHT-082 ①-가) ──
const DEC9 = new Date(2026, 11, 9)
describe('학사 일정으로 남은 학년(정20-A)', () => {
  it('2026-12-09 — 4년 과정 1학년 168주 · 2학년 116주 · 3학년 64주 · 4학년 12주', () => {
    expect([1, 2, 3, 4].map((y) => remainingCourseWeeks(DEC9, 208, y))).toEqual([168, 116, 64, 12])
  })
  it('2·3·5·6년 과정 — 학년이 과정 연수보다 크면 마지막 학년', () => {
    expect([1, 2, 3].map((y) => remainingCourseWeeks(DEC9, 104, y))).toEqual([64, 12, 12])
    expect([1, 2, 3, 4].map((y) => remainingCourseWeeks(DEC9, 156, y))).toEqual([116, 64, 12, 12])
    expect([1, 3, 5].map((y) => remainingCourseWeeks(DEC9, 260, y))).toEqual([220, 116, 12])
    expect([1, 4, 6].map((y) => remainingCourseWeeks(DEC9, 312, y))).toEqual([273, 116, 12])
  })
  it('1~2월은 지난해에 시작한 학사 연도 — 2027-01-15의 3학년은 2028년 2월 졸업', () => {
    expect(graduationEnd(new Date(2027, 0, 15), 4, 3)).toEqual(new Date(2028, 1, 29))
    expect(remainingCourseWeeks(new Date(2027, 0, 15), 208, 3)).toBe(59)
  })
  it('3월 첫날의 1학년은 과정 전체(예전 계산보다 길게 잡지 않는다 — I4) · 8월의 3학년', () => {
    expect(remainingCourseWeeks(new Date(2026, 2, 1), 208, 1)).toBe(208)
    expect(remainingCourseWeeks(new Date(2026, 2, 2), 208, 1)).toBe(208)
    expect(remainingCourseWeeks(new Date(2026, 7, 20), 208, 3)).toBe(80)
  })
  it('남은 과정은 1주 이상이고 예전 계산(남은 해 × 52)보다 길지 않다(I4) — 한 해 동안 날마다', () => {
    for (let d = 0; d < 366; d++) {
      const today = new Date(2026, 2, 1 + d)
      for (const w of [104, 156, 208, 260, 312]) {
        const total = Math.round(w / 52)
        for (let y = 1; y <= total; y++) {
          const r = remainingCourseWeeks(today, w, y)
          expect(r).toBeGreaterThanOrEqual(1)
          expect(r).toBeLessThanOrEqual((total - y + 1) * 52)
        }
      }
    }
  })
  it('관련 학과 3학년(12-09) — 대학 과정이 2028년 2월까지 64주, 이름과 바뀐 것 줄', () => {
    const r = run(profile({ school: 'college', year: 3, ...related }), DEC9)
    expect(r.rows[0]!.project).toMatchObject({ name: 'cp.degree-4y(2028년 2월까지)', weeks: 64 })
    expect(r.changes.find((c) => c.kind === 'shorten')).toMatchObject({ reason: '3학년이에요 · 졸업까지 남은 기간으로 셌어요', toLabel: '2028년 2월까지(64주)' })
    expect(r.changes.some((c) => c.restorable)).toBe(false)   // 딸린 걸음 45주 ≤ 64주 — 넘치지 않는다
  })
  it('학년을 적지 않았으면 1학년으로 세고 그렇게 셌다고 밝힌다(정20-D) — 과정을 세는 사람에게만', () => {
    const r = run(profile({ school: 'college', ...related }), DEC9)
    expect(r.changes.find((c) => c.kind === 'shorten')).toMatchObject({ reason: '학년을 적지 않아 1학년으로 셌어요', yearAssumed: true, toWeeks: 168 })
    // 3월 첫날엔 1학년이 과정 전체라 줄이지 않는다 — 그래도 '셈' 줄로 알린다
    const m = run(profile({ school: 'college', ...related }), new Date(2026, 2, 1))
    expect(m.changes.find((c) => c.yearAssumed)).toMatchObject({ kind: 'count', reason: '학년을 적지 않아 1학년으로 셌어요' })
    // 관련 학과가 아니면 과정을 세지 않으니 알리지 않는다
    expect(run(profile({ school: 'college' }), DEC9).changes.some((c) => c.yearAssumed)).toBe(false)
  })
  it('카드 머리 글 — 학년이 없으면 \'간호학과에 다니고 있어요\'(예전 \'간호학과이에요\')', () => {
    const prep = nurse()
    expect(situationSentence(prep, profile({ school: 'college', ...related }))).toBe('간호학과에 다니고 있어요')
    expect(situationSentence(prep, profile({ school: 'college' }))).toBe('대학생이에요')
  })
})

describe('넘치는 과정 중 걸음(정20-B → 2026-12-10 진로상담 3차 P1~P3)', () => {
  const AUG20 = new Date(2026, 7, 20)   // 4학년 남은 27주
  const four = (today = DEC9, restored?: Set<string>, edit?: (p: JobPreparation) => void) => {
    const prep = nurse()
    edit?.(prep)
    return applySituation(prep, prep.paths[0]!, profile({ school: 'college', year: 4, ...related }), { today, restored })
  }
  // 넘침 규칙이 낸 바뀐 것만(입시 걸음·대학 과정 줄 빼고)
  const riderChanges = (r: ReturnType<typeof four>) => r.changes.filter((c) => !c.ref.startsWith('cp.csat') && c.ref !== 'cp.apply' && c.ref !== 'cp.degree-4y')
  // 전공 수업 걸음(ㄴ) 하나를 임상실습 앞에 넣은 모양
  const withStudy = (weeks: number) => (prep: JobPreparation) => {
    prep.projects['p.study'] = project('p.study', weeks, { type: 'edu', subtype: 'major', category: 'knowledge', method: 'book' })
    const items = prep.paths[0]!.items
    items.splice(items.findIndex((i) => i.ref === 'cp.bls'), 0, item('p.study', 3.9, { during: true }))
  }

  it('걸음 종류는 자료 칸으로 가른다', () => {
    const k = (over: Partial<PrepProject>) => riderKindOf(project('x', 4, over))
    expect(k({ type: 'cert', subtype: 'national-license' })).toBe('exam')
    expect(k({ type: 'cert', subtype: 'national-license', method: 'required_course', period: true })).toBe('self')   // 보육교사 2급 과목 이수
    expect(k({ type: 'edu', subtype: 'required-course', method: 'field_practice' })).toBe('practice')
    expect(k({ type: 'activity', subtype: 'volunteer' })).toBe('practice')
    expect(k({ type: 'edu', subtype: 'major', method: 'book' })).toBe('class')
    expect(k({ type: 'edu', subtype: 'required-course', method: 'lecture' })).toBe('class')
    expect(riderKindOf(project('cp.teaching-course', 66, { type: 'edu', subtype: 'required-course', method: 'school' }))).toBe('teaching')
    expect(k({ type: 'edu', subtype: 'bootcamp', method: 'academy' })).toBe('academy')
    expect(k({ type: 'skill', subtype: 'field', method: 'practice' })).toBe('self')
    expect(k({ type: 'cert', subtype: 'language' })).toBe('self')
    expect(k({ type: 'hiring', subtype: 'civil' })).toBe('self')
  })

  it('4학년(남은 12주) — 졸업 전엔 국가시험 준비(남은 12주)만, BLS·술기는 졸업 뒤로, 임상실습은 뺀다(평가 1번 예시)', () => {
    const r = four()
    expect(r.rows.map((x) => [x.project.id, x.project.weeks, x.during])).toEqual([
      ['cp.degree-4y', 12, false], ['cp.license', 12, true], ['cp.bls', 1, false], ['p.skills', 3, false], ['cp.hospital', 4, false], ['cp.resume', 3, false],
    ])
    expect(r.rows[1]!.project.name).toBe('cp.license(남은 12주)')
    expect(r.rows[1]!.project.phases.reduce((n, ph) => n + ph.weeks, 0)).toBe(12)
    expect(riderChanges(r).map((c) => [c.kind, c.ref, c.reason, !!c.restorable, !!c.fixYear])).toEqual([
      ['move', 'cp.bls', MOVED_REASON, false, false],
      ['cut', 'p.clinical', '4학년이면 학교 실습으로 했을 걸음이에요', false, true],
      ['move', 'p.skills', MOVED_REASON, false, false],
      ['shorten', 'cp.license', '졸업 전에 끝나게 앞부분을 줄였어요. 시험 날짜는 공고로 확인해요', false, false],
    ])
    expect(r.changes.find((c) => c.ref === 'cp.license')).toMatchObject({ fromWeeks: 16, toWeeks: 12, toLabel: '남은 12주' })
    expect(r.weeks).toBe(12 + 1 + 3 + 4 + 3)
  })

  it('국시원이 치르는 시험이면 이유에 국시원 공고', () => {
    const r = four(DEC9, undefined, (prep) => {
      prep.projects['cp.license-written'] = { ...prep.projects['cp.license']!, id: 'cp.license-written' }
      prep.paths[0]!.items.find((i) => i.ref === 'cp.license')!.ref = 'cp.license-written'
    })
    expect(r.changes.find((c) => c.kind === 'shorten' && c.ref === 'cp.license-written')!.reason).toBe('졸업 전에 끝나게 앞부분을 줄였어요. 시험 날짜는 국시원 공고로 확인해요')
  })

  it('8월의 4학년(남은 27주) — 자리가 있으면 스스로 하는 걸음은 과정 안에 남는다', () => {
    const r = four(AUG20)
    expect(r.rows.map((x) => [x.project.id, x.during])).toEqual([['cp.degree-4y', false], ['cp.bls', true], ['p.skills', true], ['cp.license', true], ['cp.hospital', false], ['cp.resume', false]])
    expect(riderChanges(r).map((c) => [c.kind, c.ref])).toEqual([['cut', 'p.clinical']])
  })

  it('전공 수업 걸음(ㄴ)은 빼되 \'아직 안 했어요\'로 되돌린다 — 자리가 있으면 그 앞 남은 자리에, 없으면 졸업 뒤에', () => {
    const cut = four(AUG20, undefined, withStudy(6))
    expect(cut.changes.find((c) => c.ref === 'p.study')).toMatchObject({ kind: 'cut', reason: '4학년이면 전공 수업에서 배웠을 걸음이에요', restorable: true })
    // 8월: 국가시험 16주 + 남은 11주 — 되돌린 6주가 자료 순서대로 들어가고 BLS·술기도 남는다
    const back = four(AUG20, new Set(['p.study']), withStudy(6))
    expect(back.rows.map((x) => [x.project.id, x.during])).toEqual([['cp.degree-4y', false], ['p.study', true], ['cp.bls', true], ['p.skills', true], ['cp.license', true], ['cp.hospital', false], ['cp.resume', false]])
    expect(back.changes.find((c) => c.ref === 'p.study')).toMatchObject({ restorable: true, restored: true })
    expect(back.changes.find((c) => c.ref === 'p.study')!.movedAfter).toBeUndefined()
    // 12월: 자리가 없다 — 졸업 뒤에 놓이고 국가시험은 과정 끝 그대로(밀리지 않는다)
    const dec = four(DEC9, new Set(['p.study']), withStudy(6))
    expect(dec.rows.map((x) => [x.project.id, x.during])).toEqual([['cp.degree-4y', false], ['cp.license', true], ['p.study', false], ['cp.bls', false], ['p.skills', false], ['cp.hospital', false], ['cp.resume', false]])
    expect(dec.changes.find((c) => c.ref === 'p.study')).toMatchObject({ restored: true, movedAfter: true })
  })

  it('교사 계획에서 꼭 하는 임용시험이 없는 갈래(기간제·사립 유치원) — 전공 공부는 빼지 않고 졸업 뒤로 옮긴다(2026-12-10 오너)', () => {
    // 다른 갈래에 임용시험이 있는 교사 계획 · 이 갈래엔 없다
    const teacher = (examInThisPath: 'none' | 'optional' | 'required') => (prep: JobPreparation) => {
      withStudy(6)(prep)
      prep.projects['cp.teacher-exam'] = project('cp.teacher-exam', 52, { type: 'hiring', subtype: 'civil', category: 'knowledge', method: 'lecture' })
      prep.paths.push({ ...prep.paths[0]!, track: 'other', items: [...prep.paths[0]!.items, item('cp.teacher-exam', 9)] })
      if (examInThisPath !== 'none') prep.paths[0]!.items.push(item('cp.teacher-exam', 9, examInThisPath === 'optional' ? { optional: true } : {}))
    }
    for (const t of ['none', 'optional'] as const) {
      const r = four(DEC9, undefined, teacher(t))
      expect([t, r.changes.find((c) => c.ref === 'p.study')]).toEqual([t, expect.objectContaining({ kind: 'move', reason: MOVED_REASON })])
      expect(r.rows.find((x) => x.project.id === 'p.study')!.during).toBe(false)
    }
    // 꼭 하는 임용시험이 있으면 지금처럼 뺀다(졸업 뒤 임용 공부 52주가 있다)
    expect(four(DEC9, undefined, teacher('required')).changes.find((c) => c.ref === 'p.study')).toMatchObject({ kind: 'cut', restorable: true })
    // 교사 계획이 아니면 지금처럼 뺀다
    expect(four(DEC9, undefined, withStudy(6)).changes.find((c) => c.ref === 'p.study')).toMatchObject({ kind: 'cut', restorable: true })
  })

  it('학교 실습은 되돌리기 대신 학년 고치기(restored 를 넘겨도 다시 들어오지 않는다)', () => {
    const r = four(DEC9, new Set(['p.clinical']))
    expect(r.rows.some((x) => x.project.id === 'p.clinical')).toBe(false)
    expect(r.changes.find((c) => c.ref === 'p.clinical')).toMatchObject({ fixYear: true })
    expect(r.changes.find((c) => c.ref === 'p.clinical')!.restorable).toBeUndefined()
  })

  it('교직이수는 학교가 정한 때에 뽑는 과정 — 이유를 바꾸고 되돌리기를 두지 않는다', () => {
    const r = four(DEC9, undefined, (prep) => {
      prep.projects['cp.teaching-course'] = project('cp.teaching-course', 66, { type: 'edu', subtype: 'required-course', method: 'school', period: true })
      const items = prep.paths[0]!.items
      items.splice(items.findIndex((i) => i.ref === 'cp.bls'), 0, item('cp.teaching-course', 3.9, { during: true }))
    })
    const c = r.changes.find((x) => x.ref === 'cp.teaching-course')!
    expect(c).toMatchObject({ kind: 'cut', reason: TEACHING_REASON })
    expect(c.restorable).toBeUndefined()
    expect(c.fixYear).toBeUndefined()
  })

  it('졸업 학년이 아니면 \'했을\'이 아니라 \'하는\'(3학년 12월, 교직이수 66주가 넘침)', () => {
    const prep = nurse()
    prep.projects['p.practice2'] = project('p.practice2', 40, { type: 'edu', subtype: 'required-course', method: 'field_practice' })
    const items = prep.paths[0]!.items
    items.splice(items.findIndex((i) => i.ref === 'cp.bls'), 0, item('p.practice2', 3.9, { during: true }))
    const r = applySituation(prep, prep.paths[0]!, profile({ school: 'college', year: 3, ...related }), { today: DEC9 })
    expect(r.changes.find((c) => c.ref === 'p.practice2')).toMatchObject({ kind: 'cut', reason: '학교 실습으로 하는 걸음이에요', fixYear: true })
  })

  it('졸업 뒤로 옮긴 걸음 뒤의 스스로 하는 걸음은 함께 뒤로(순서 지키기) — 로스쿨 모양', () => {
    // 토익 8 · LEET 12 · 지원 4(모두 스스로 하는 걸음), 남은 12주
    const r = four(DEC9, undefined, (prep) => {
      prep.projects['p.leet'] = project('p.leet', 12, { type: 'hiring', subtype: 'civil' })
      prep.projects['p.apply'] = project('p.apply', 4, { type: 'hiring', subtype: 'interview' })
      prep.projects['cp.toeic8'] = project('cp.toeic8', 8, { type: 'cert', subtype: 'language' })
      const p0 = prep.paths[0]!
      const at = p0.items.findIndex((i) => i.ref === 'cp.bls')
      p0.items = [...p0.items.slice(0, at), item('cp.toeic8', 4, { during: true }), item('p.leet', 4.1, { during: true }), item('p.apply', 4.2, { during: true }), ...p0.items.slice(p0.items.findIndex((i) => i.ref === 'cp.hospital'))]
    })
    expect(r.rows.map((x) => [x.project.id, x.project.weeks, x.during])).toEqual([
      ['cp.degree-4y', 12, false], ['cp.toeic8', 8, true], ['p.leet', 12, false], ['p.apply', 4, false], ['cp.hospital', 4, false], ['cp.resume', 3, false],
    ])
    expect(r.changes.filter((c) => c.kind === 'move').map((c) => c.ref)).toEqual(['p.leet', 'p.apply'])   // 지원 준비는 줄여 넣지 않는다
  })

  it('면허 국가시험 필기·실기 — 둘 다 졸업 전에, 긴 시험부터 줄인다', () => {
    expect(fitExamWeeks([4, 16], 12)).toEqual([4, 8])
    expect(fitExamWeeks([4, 16], 7)).toEqual([3, 4])
    expect(fitExamWeeks([4, 16], 6)).toEqual([3, 3])
    expect(fitExamWeeks([4, 16], 30)).toEqual([4, 16])
    expect(fitExamWeeks([4, 16], 2)).toEqual([1, 1])
    expect(fitExamWeeks([4, 16], 1)).toEqual([1, 1])   // 1주씩도 다 들어가지 않는다(2월 마지막 주) — 1주씩
    for (let R = 2; R <= 25; R++) {
      const w = fitExamWeeks([4, 16], R)
      expect(w.reduce((n, x) => n + x, 0)).toBe(Math.min(R, 20))
      expect(Math.min(...w)).toBeGreaterThanOrEqual(1)
    }
  })

  it('학교가 하는 걸음이 넘치면 줄이지 않고 뺀다 — 그 앞의 스스로 하는 걸음은 자리가 있으면 남는다', () => {
    const r = four(DEC9, undefined, (prep) => { prep.paths[0]!.items = prep.paths[0]!.items.filter((i) => i.ref !== 'cp.license') })
    // 남은 12주: 임상실습 25주는 학교 일이라 뺀다 — BLS 1주·술기 3주는 남는다
    expect(r.rows.map((x) => [x.project.id, x.during])).toEqual([['cp.degree-4y', false], ['cp.bls', true], ['p.skills', true], ['cp.hospital', false], ['cp.resume', false]])
    expect(riderChanges(r).map((c) => c.ref)).toEqual(['p.clinical'])
  })

  it('딸린 걸음이 남은 과정에 들어가면(W ≤ R) 바뀌는 것이 없다', () => {
    const r = run(profile({ school: 'college', year: 2, ...related }), DEC9)
    expect(r.rows.map((x) => x.project.id)).toEqual(['cp.degree-4y', 'cp.bls', 'p.clinical', 'p.skills', 'cp.license', 'cp.hospital', 'cp.resume'])
    expect(r.changes.some((c) => c.restorable || c.kind === 'move' || c.fixYear)).toBe(false)
  })
  it('고등학생·졸업자는 넘침 규칙 밖(지금과 같다)', () => {
    expect(run(profile({ school: 'high' }), DEC9).changes).toEqual([])
    expect(run(profile({ school: 'college_grad', ...related }), DEC9).changes.some((c) => c.restorable || c.kind === 'move')).toBe(false)
  })
})

// ── 2026-12-09 정20-D·F(LHT-082 ①-나) — 학년 칩을 과정 연수까지 · 고3 수능 여부 ──
describe('학년 1~6과 고등학생(①-나)', () => {
  const sixYear = () => {
    const prep = nurse()
    prep.projects['cp.degree-4y'] = { ...prep.projects['cp.degree-4y']!, weeks: 312, phases: [{ weeks: 52, title: '1학년', items: ['가'] }, { weeks: 208, title: '2~5학년', items: ['나'] }, { weeks: 52, title: '6학년', items: ['다'] }] }
    return prep
  }
  it('그 계획의 대학 과정 연수 — 4년 과정 4, 6년 과정 6, 과정이 없으면 4', () => {
    expect(collegeYearsOf(nurse())).toBe(4)
    expect(collegeYearsOf(sixYear())).toBe(6)
    expect(collegeYearsOf(null)).toBe(4)
  })
  it('6년 과정 5·6학년 — 예전엔 4가 끝이라 \'남은 3년\'(156주)이었다', () => {
    const prep = sixYear()
    const at = (year: number) => applySituation(prep, prep.paths[0]!, profile({ school: 'college', year, ...related }), { today: DEC9 }).rows[0]!.project.weeks
    expect([1, 2, 3, 4, 5, 6].map(at)).toEqual([273, 220, 168, 116, 64, 12])
  })
  it('학년이 과정 연수보다 크면 마지막 학년(예전 \'4+\'로 저장한 6년 과정 사람은 4학년으로 센다)', () => {
    const r = run(profile({ school: 'college', year: 6, ...related }), DEC9)
    expect(r.rows[0]!.project.weeks).toBe(12)
    expect(r.changes.find((c) => c.kind === 'shorten')!.reason).toBe('4학년이에요 · 졸업까지 남은 기간으로 셌어요')
  })
  it('고3이 올해 수능을 봤으면 수능 걸음만 빼고 원서부터', () => {
    const prep = nurse()
    prep.projects['cp.csat-concept'] = { ...prep.projects['cp.csat-a']!, id: 'cp.csat-concept' }
    prep.projects['cp.csat-past'] = { ...prep.projects['cp.csat-b']!, id: 'cp.csat-past' }
    prep.projects['cp.csat-final'] = { ...prep.projects['cp.csat-c']!, id: 'cp.csat-final' }
    prep.paths[0]!.items = prep.paths[0]!.items.map((i) => ({ ...i, ref: ({ 'cp.csat-a': 'cp.csat-concept', 'cp.csat-b': 'cp.csat-past', 'cp.csat-c': 'cp.csat-final' } as Record<string, string>)[i.ref] ?? i.ref }))
    const took = applySituation(prep, prep.paths[0]!, profile({ school: 'high', year: 3 }), { today: DEC9, csatTaken: true })
    expect(took.rows[0]!.project.id).toBe('cp.apply')
    expect(took.changes.map((c) => [c.ref, c.reason])).toEqual([['cp.csat-concept', '올해 수능을 봤어요'], ['cp.csat-past', '올해 수능을 봤어요'], ['cp.csat-final', '올해 수능을 봤어요']])
    // 답하지 않으면(또는 다시 볼 거예요) 그대로
    expect(applySituation(prep, prep.paths[0]!, profile({ school: 'high', year: 3 }), { today: DEC9 }).changes).toEqual([])
    // 대학생에게는 쓰지 않는다(관련 학과가 아니면 수능 걸음이 그대로)
    expect(applySituation(prep, prep.paths[0]!, profile({ school: 'college', year: 1 }), { today: DEC9, csatTaken: true }).changes.some((c) => c.reason === '올해 수능을 봤어요')).toBe(false)
  })
  it('카드 머리 글 — 고등학생 학년', () => {
    expect(situationSentence(nurse(), profile({ school: 'high', year: 3 }))).toBe('고등학교 3학년이에요')
    expect(situationSentence(nurse(), profile({ school: 'high' }))).toBe('고등학생이에요')
  })
})
