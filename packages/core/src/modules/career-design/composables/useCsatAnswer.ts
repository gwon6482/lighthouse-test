// "올해 수능을 봤어요?" 답(2026-12-09 정20-F) — 저장하지 않는다(결정 27). 내 진로상황 → 예시 계획 화면 사이의 메모리에만 두고,
// 계정이 바뀌면 비운다. 새로 고치면 사라진다(그때는 기본값 — 수능 걸음 그대로). 판정·창은 lib/csat.ts
import { ref } from 'vue'
import { onAccountChange } from '@/shared/auth/accountScope'
import type { CsatAnswer } from '../lib/csat'

const answer = ref<CsatAnswer>(null)
onAccountChange(() => { answer.value = null })

export function useCsatAnswer() {
  return { csatAnswer: answer }
}
