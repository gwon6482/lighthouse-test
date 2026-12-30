// 검사 자동 진행(테스트 셸 QA 막대, 2026-12-30 LHT-093 정할 것 8) — 한 쪽의 답을 만드는 순수 함수.
//
// 답은 '씨앗 + 문항 번호'로 정한다(쪽 순서와 무관). 서버가 폼을 받을 때마다 문항 순서를 섞어도
// 같은 씨앗이면 같은 문항에 같은 답이 들어가 같은 결과가 나온다('같은 답 다시').
// 답 모양은 검사 화면 컴포넌트가 내는 값과 같다 — ScaleQuestion2(X·O)·ScaleQuestion5(A~E)·ScaleQuestion10(1~10),
// 흥미 여럿 고르기(T22)·가치관 1~3순위(T23)·업무 환경 1~5(T3). 그 컴포넌트의 보기 값을 바꾸면 여기도 같이 바꾼다.
import type { PageInfo, PriorityValue, T3Answers } from '@/modules/survey/types/survey'

export type AutoplaySpeed = 'slow' | 'normal' | 'fast' | 'end'
// 한 쪽에 머무는 시간(ms) — 기본 0.3초, '끝까지'는 기다리지 않는다
export const SPEED_MS: Record<AutoplaySpeed, number> = { slow: 1000, normal: 300, fast: 80, end: 0 }
export const SPEED_LABEL: Record<AutoplaySpeed, string> = { slow: '느리게', normal: '보통', fast: '빠르게', end: '끝까지' }

const SCALE_VALUES: Record<2 | 5 | 10, string[]> = {
  2: ['X', 'O'],
  5: ['A', 'B', 'C', 'D', 'E'],
  10: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
}
// 흥미(T22) 하나를 고를 확률 — 33개 가운데 열 개 남짓
const MULTI_PICK_RATE = 0.3
const T3_LEVELS = 5
const T3_KEYS: (keyof T3Answers)[] = ['T3_PHY', 'T3_PEO', 'T3_COM', 'T3_RES', 'T3_STR', 'T3_FLX']

/** 씨앗과 열쇠로 정해지는 0 이상 1 미만의 수(FNV-1a + 섞기) */
export function seededUnit(seed: number, key: string): number {
  let h = 2166136261
  const s = `${seed}:${key}`
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  h = Math.imul(h, 0x297a2d39)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/** 새 씨앗 — 1 이상 999999 이하(화면에 적어 두기 쉽게) */
export function newSeed(rand: () => number = Math.random): number {
  return 1 + Math.floor(rand() * 999999)
}

const pick = <T>(list: readonly T[], u: number): T => list[Math.min(list.length - 1, Math.floor(u * list.length))]!

export type PageAnswer =
  | { kind: 'scale'; part: 'T1' | 'T21'; values: Record<string, string> }
  | { kind: 'multi'; checked: string[] }
  | { kind: 'priority'; value: PriorityValue }
  | { kind: 't3'; value: T3Answers }
  | { kind: 'none' }

/** 한 쪽의 답. 표지(partIntro)·모르는 쪽은 none */
export function answerPage(page: PageInfo, scaleType: 2 | 5 | 10, seed: number): PageAnswer {
  if (page.type === 'scale' && page.questions && (page.part === 'T1' || page.part === 'T21')) {
    const options = SCALE_VALUES[scaleType] ?? SCALE_VALUES[5]
    const values = Object.fromEntries(page.questions.map((q) => [q.question_id, pick(options, seededUnit(seed, q.question_id))]))
    return { kind: 'scale', part: page.part, values }
  }
  const ids = (page.items ?? []).map((it) => it.item_id)
  if (page.type === 'multiSelect' && ids.length > 0) {
    const scored = ids.map((id) => ({ id, u: seededUnit(seed, `T22:${id}`) }))
    const checked = scored.filter((x) => x.u < MULTI_PICK_RATE).map((x) => x.id)
    // 하나도 안 걸리면 가장 작은 하나 — 쪽을 넘기려면 하나 이상 골라야 한다
    if (checked.length === 0) checked.push(scored.reduce((a, b) => (b.u < a.u ? b : a)).id)
    return { kind: 'multi', checked }
  }
  if (page.type === 'priority' && ids.length >= 3) {
    const order = [...ids].sort((a, b) => seededUnit(seed, `T23:${a}`) - seededUnit(seed, `T23:${b}`))
    const [p1, p2, p3, ...rest] = order
    return { kind: 'priority', value: { priority_1: p1!, priority_2: p2!, priority_3: p3!, no_priority: rest } }
  }
  if (page.type === 'threeChoice') {
    const value = Object.fromEntries(T3_KEYS.map((k) => [k, 1 + Math.floor(seededUnit(seed, k) * T3_LEVELS)])) as unknown as T3Answers
    return { kind: 't3', value }
  }
  return { kind: 'none' }
}
