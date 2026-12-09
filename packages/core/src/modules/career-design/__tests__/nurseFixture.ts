// 시험 자료 — 간호사와 같은 모양의 예시 계획(합성, 실제 자료 아님). situation.spec · firstWeeks.spec 이 함께 쓴다
import type { JobPreparation, PrepItem, PrepProject } from '@/modules/encyclopedia/types/encyclopedia'
import type { CareerProfile } from '../types/career-design'

// 내 진로상황으로 예시 진로설계를 맞추는 규칙(2026-11-16) — 시안의 '답에 따라 계획이 바뀌는 규칙'
export const project = (id: string, weeks: number, over: Partial<PrepProject> = {}): PrepProject => ({
  id, name: id, type: 'skill', typeName: null, subtype: null, subtypeName: null,
  category: 'skill', method: 'practice', level: '입문', daysPerWeek: 3, minutesPerSession: 60,
  goal: '', phases: [{ weeks, title: id, items: ['가'] }], weeks, scope: 'job', basis: null, ...over,
})
export const item = (ref: string, step: number, over: Partial<PrepItem> = {}): PrepItem => ({ ref, step, major: true, optional: false, fromTrack: false, ...over })
export const profile = (over: Partial<CareerProfile> = {}): CareerProfile => ({ relatedJobs: [], has: [], records: [], ...over })

// 간호사와 같은 모양 — 수능 세트(전공자 생략) → 대학 4년(과정) → 과정 중 걸음 → 졸업 뒤 걸음
export const nurse = (): JobPreparation => {
  const admission = (id: string, w: number) => project(id, w, { type: 'edu', subtype: 'admission', category: 'qualification' })
  const projects: Record<string, PrepProject> = {
    'cp.csat-a': admission('cp.csat-a', 20), 'cp.csat-b': admission('cp.csat-b', 16), 'cp.csat-c': admission('cp.csat-c', 12), 'cp.apply': admission('cp.apply', 4),
    'cp.degree-4y': project('cp.degree-4y', 208, { type: 'edu', subtype: 'major', category: 'knowledge', course: true, phases: [{ weeks: 52, title: '1학년', items: ['가'] }, { weeks: 104, title: '2~3학년', items: ['나'] }, { weeks: 52, title: '4학년', items: ['다'] }] }),
    'cp.bls': project('cp.bls', 1, { type: 'cert', subtype: 'basic', category: 'qualification', haveLabel: 'BLS(기본소생술) 수료' }),
    'p.clinical': project('p.clinical', 25, { type: 'edu', subtype: 'required-course', category: 'experience', method: 'field_practice' }),
    'p.skills': project('p.skills', 3, { type: 'skill', subtype: 'field' }),
    'cp.license': project('cp.license', 16, { type: 'cert', subtype: 'national-license', category: 'qualification', haveLabel: '보건의료 면허', haveByNote: true }),
    'cp.hospital': project('cp.hospital', 4, { type: 'hiring', subtype: 'interview', category: 'qualification' }),
    'cp.resume': project('cp.resume', 3, { type: 'hiring', subtype: 'interview', category: 'qualification' }),
    'cp.toeic': project('cp.toeic', 8, { type: 'cert', subtype: 'language', category: 'qualification', mayHave: true, haveLabel: '토익 점수' }),
  }
  const skip = '이미 간호학과에 다니고 있다'
  return {
    jobCode: '304004', title: '간호사', displayName: '간호사', shared: false,
    plan: { jobCode: '304004', title: '간호사', displayName: '간호사', family: 'health', familyName: null, status: 'draft', updatedAt: null, summary: '', gate: null, caution: null, checked: null, relatedMajor: '간호학과' },
    tracks: [], defaultTrack: null,
    paths: [{
      track: null,
      items: [
        item('cp.csat-a', 1, { major: false, skip }), item('cp.csat-b', 1.1, { major: false, skip }), item('cp.csat-c', 1.2, { major: false, skip }), item('cp.apply', 1.3, { major: false, skip }),
        item('cp.degree-4y', 1.35, { major: false, skip }),
        item('cp.bls', 4, { during: true }), item('p.clinical', 5, { during: true }), item('p.skills', 7, { during: true }),
        item('cp.toeic', 8, { optional: true }),
        item('cp.license', 9, { during: true, note: '간호사 국가시험' }),
        item('cp.hospital', 10), item('cp.resume', 11),
      ],
      totals: { nonMajor: { count: 0, weeks: 0 }, major: { count: 0, weeks: 0 }, optional: 1 },
    }],
    projects,
  }
}
