// QA 막대가 쓰는 서버 주소와 상태(테스트 셸 전용, 2026-12-30 LHT-093).
// 시험 계정인지는 서버가 정한다(GET /api/qa/me) — 이 레포는 공개라 시험 계정 주소를 코드에 두지 않는다.
import { ref } from 'vue'
import type { AxiosInstance, InternalAxiosRequestConfig } from 'axios'
import { req } from '@/shared/api'
import { useDevDate } from '@/shared/utils/dev-date'

/** 서버 단계 — '이 계정이 다음에 할 일'. achieve = 진행 중 계획이 있다 */
export type QaStage = 'signup' | 'survey' | 'target' | 'design' | 'achieve'
export type QaResettable = Exclude<QaStage, 'achieve'>

export interface QaOnboarding {
  status: number
  concerns: number[]
  selfAwareness: number
}

export const STAGE_ORDER: readonly QaStage[] = ['signup', 'survey', 'target', 'design', 'achieve']

/** 화면 이름(정본 workspace decisions/2026-12-30-qa-test-tools.md 정한 것 1) */
export const STAGE_LABEL: Record<QaStage, string> = {
  signup: 'S0 가입 직후',
  survey: 'S1 가입 설문 끝',
  target: 'S2 검사 끝',
  design: 'S3 목표 정함',
  achieve: 'S4 진로설계 완료',
}

const QA_DATE_HEADER = 'x-qa-today'

/** S0 뒤 가는 가입 설문 화면 — 시험 계정은 메일 코드를 받지 않으니 소셜 가입과 같은 길(계정 단계 건너뜀)을 쓴다 */
export const QA_WIZARD_PATH = '/onboarding/signup?social=1'

/** 지금 로그인한 계정이 시험 계정인가 · 그 단계. 모르면(확인 전·실패) qa=false */
export const qaActive = ref(false)
export const qaStage = ref<QaStage | null>(null)

function isStage(v: unknown): v is QaStage {
  return typeof v === 'string' && (STAGE_ORDER as readonly string[]).includes(v)
}

/** 서버에 물어 qaActive·qaStage 를 채운다. 실패하면 막대를 숨긴다(일반 사용자 화면을 막지 않게) */
export async function refreshQaAccount(): Promise<void> {
  try {
    const { data } = await req.get<unknown>('/api/qa/me')
    const body = (data ?? {}) as { qa?: unknown; stage?: unknown }
    qaActive.value = body.qa === true
    qaStage.value = qaActive.value && isStage(body.stage) ? body.stage : null
  } catch {
    qaActive.value = false
    qaStage.value = null
  }
}

export function clearQaAccount(): void {
  qaActive.value = false
  qaStage.value = null
}

/** 내 계정을 그 단계로 되돌린다. 실패하면 서버가 준 한 줄을 담아 던진다 */
export async function setQaStage(stage: QaResettable, onboarding?: QaOnboarding): Promise<QaStage> {
  try {
    const { data } = await req.post<{ stage?: unknown }>('/api/qa/state', { stage, ...(onboarding && { onboarding }) })
    const next = isStage(data?.stage) ? data.stage : stage
    qaStage.value = next
    return next
  } catch (e: unknown) {
    const msg = (e as { response?: { data?: { error?: unknown } } })?.response?.data?.error
    throw new Error(typeof msg === 'string' && msg ? msg : '바꾸지 못했어요. 잠시 뒤 다시 해 주세요.')
  }
}

/** 시험 계정이고 테스트 날짜가 있으면 요청마다 x-qa-today 를 붙인다(서버는 시험 계정의 것만 읽는다) */
export function installQaDateHeader(client: AxiosInstance = req): number {
  const { devDate } = useDevDate()
  return client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    if (qaActive.value && devDate.value) config.headers.set(QA_DATE_HEADER, devDate.value)
    return config
  })
}
