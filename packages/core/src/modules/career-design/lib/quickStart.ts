// 빠른 길 화면 글(2026-12-09 정4 · 정5) — 예시 계획 확인의 '처음부터 전부' 상자와 시작 알림.
import { formatWeeks } from '@/modules/encyclopedia/lib/preparation'
import { josa } from './situation'

export interface FirstStepSource { name: string; days: readonly unknown[]; curriculum?: readonly unknown[] | null }

const TAIL_PAREN = /^(.*?)\(([^()]*)\)\s*$/

/**
 * 정4 상자 둘째 줄의 앞 문장 — "첫 걸음은 간호학 기초(약 2개월·주 3회)예요."
 * 걸음 이름 끝에 괄호가 있으면 괄호를 둘 잇지 않고 하나로 합친다 — "수능 개념 다지기(국어·수학·영어·탐구 · 약 5개월·주 6회)예요."
 * 조사는 괄호 밖 이름의 끝 글자 받침에 맞춘다.
 */
export function firstStepLine(p: FirstStepSource): string {
  const span = `${formatWeeks(p.curriculum?.length ?? 0)}·주 ${p.days.length}회`
  const m = p.name.match(TAIL_PAREN)
  const outer = (m ? m[1]! : p.name).trim()
  const inner = m ? `${m[2]!.trim()} · ${span}` : span
  // 조사는 괄호 밖 이름에 맞추고, 괄호는 이름과 조사 사이에 둔다
  const withEnding = josa(outer, '이에요', '예요')
  return `첫 걸음은 ${outer}(${inner})${withEnding.slice(outer.length)}.`
}

/** 정5 시작 알림 — "간호사 계획을 시작했어요" */
export const startedToast = (job: string) => (job ? `${job} 계획을 시작했어요` : '계획을 시작했어요')
export const STARTED_TOAST_SUB = '고칠 땐 마이 › 내 진로계획 보기·수정'
