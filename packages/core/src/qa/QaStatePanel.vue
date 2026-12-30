<script setup lang="ts">
// 계정 상태 되돌리기(테스트 셸 QA 막대, 2026-12-30 LHT-093 정할 것 1~5).
// 서버가 자기 계정만 되돌린다(POST /api/qa/state). 바꾼 뒤 기기에 남은 계정 사본을 비우고(clearAccountScope) 앱을 새로 열어
// 진입 가드가 새 상태에 맞는 화면으로 보낸다. S0 은 메일 코드를 받을 수 없는 시험 계정이라 가입 설문 화면(소셜 가입과 같은 길)으로 보낸다.
// S4 는 앞으로 건너뛰기 — S3(목표 정함)에서 첫 예시 계획 그대로 진로설계를 마친다(qaForwardDesign, 2단계).
// S5 는 진행 중 계획의 N주차 첫날로 날짜를 옮긴다.
import { computed, reactive, ref } from 'vue'
import { useAuthStore } from '@/shared/stores/auth'
import { useAchievementStore } from '@/shared/stores/achievement'
import { clearAccountScope } from '@/shared/auth/accountScope'
import { useDevDate } from '@/shared/utils/dev-date'
import { Q1, Q2, Q2_NONE, Q3 } from '@/modules/onboarding/lib/signupWizard'
import { QA_WIZARD_PATH, qaStage, setQaStage, STAGE_LABEL, STAGE_ORDER, type QaResettable, type QaStage } from './qaAccount'
import { weekStartKey } from './qaDate'
import { forwardToDesigned, QaForwardError } from './qaForwardDesign'

const MAX_WEEK = 520

const auth = useAuthStore()
const achievement = useAchievementStore()
const { setDevDate } = useDevDate()

const ROWS: { stage: QaResettable; desc: string }[] = [
  { stage: 'signup', desc: '가입 설문부터 다시 해요' },
  { stage: 'survey', desc: '가입 설문 답을 고르고 검사 전으로' },
  { stage: 'target', desc: '검사 결과는 두고 목표 정하기 전으로' },
  { stage: 'design', desc: '목표는 두고 진로설계 전으로' },
]

const saved = auth.user?.onboarding
const answers = reactive({
  status: saved?.status ?? 2,
  concerns: [...(saved?.concerns ?? [1])],
  selfAwareness: saved?.selfAwareness ?? 2,
})
const busy = ref(false)
const error = ref('')
const week = ref(2)

const indexOf = (s: QaStage) => STAGE_ORDER.indexOf(s)
function reachable(stage: QaResettable): boolean {
  const now = qaStage.value
  if (!now) return false
  return indexOf(stage) <= indexOf(now) || (stage === 'survey' && now === 'signup')
}

function toggleConcern(v: number) {
  if (v === Q2_NONE) { answers.concerns = answers.concerns.includes(v) ? [] : [v]; return }
  const rest = answers.concerns.filter((x) => x !== Q2_NONE)
  answers.concerns = rest.includes(v) ? rest.filter((x) => x !== v) : [...rest, v]
}

async function goForward() {
  if (busy.value || qaStage.value !== 'design') return
  if (!window.confirm('목표 직업의 첫 예시 계획 그대로 진로설계를 마칠까요?\n오늘 시작하는 진행 중 계획이 생겨요.')) return
  busy.value = true
  error.value = ''
  try {
    await forwardToDesigned()
    window.location.replace('/career-achievement')
  } catch (e: unknown) {
    error.value = e instanceof QaForwardError ? e.message : '진로설계를 마치지 못했어요. 잠시 뒤 다시 해 주세요.'
    busy.value = false
  }
}

async function go(stage: QaResettable) {
  if (busy.value || !reachable(stage)) return
  const who = auth.user?.email ?? '이 계정'
  if (!window.confirm(`${who}을(를) '${STAGE_LABEL[stage]}'(으)로 되돌릴까요?\n지운 기록은 되살릴 수 없어요.`)) return
  busy.value = true
  error.value = ''
  try {
    await setQaStage(stage, stage === 'survey' ? { ...answers, concerns: [...answers.concerns] } : undefined)
    clearAccountScope()
    window.location.replace(stage === 'signup' ? QA_WIZARD_PATH : '/')
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : '바꾸지 못했어요.'
    busy.value = false
  }
}

const plan = computed(() => (achievement.hasActivePlan ? achievement.plan : null))
const planStart = computed(() => plan.value?.startDate || '')
function goWeek() {
  const n = Math.min(MAX_WEEK, Math.max(1, Math.floor(Number(week.value) || 1)))
  if (!planStart.value) return
  const key = weekStartKey(planStart.value, n, plan.value?.reviewDay)
  if (!key) { error.value = '계획 시작일을 읽지 못했어요.'; return }
  setDevDate(key)
  window.location.replace('/career-achievement')
}
</script>

<template>
  <section class="qa-sec" aria-labelledby="qa-state-title">
    <h3 id="qa-state-title" class="qa-sec__title">계정 상태</h3>
    <p class="qa-sec__now">지금 <strong>{{ qaStage ? STAGE_LABEL[qaStage] : '확인 중' }}</strong></p>

    <ul class="qa-rows">
      <li v-for="row in ROWS" :key="row.stage" class="qa-row">
        <div class="qa-row__text">
          <span class="qa-row__name">{{ STAGE_LABEL[row.stage] }}</span>
          <span class="qa-row__desc">{{ row.desc }}</span>
        </div>
        <button type="button" class="qa-btn" :disabled="busy || !reachable(row.stage)" @click="go(row.stage)">되돌리기</button>

        <details v-if="row.stage === 'survey'" class="qa-ob" :open="qaStage === 'signup'">
          <summary>가입 설문 답 고르기</summary>
          <fieldset class="qa-ob__q">
            <legend>Q1 지금 상황</legend>
            <label v-for="o in Q1" :key="o.value" class="qa-ob__opt">
              <input v-model="answers.status" type="radio" name="qa-q1" :value="o.value" />{{ o.label }}
            </label>
          </fieldset>
          <fieldset class="qa-ob__q">
            <legend>Q2 고민(여럿)</legend>
            <label v-for="o in Q2" :key="o.value" class="qa-ob__opt">
              <input type="checkbox" :checked="answers.concerns.includes(o.value)" @change="toggleConcern(o.value)" />{{ o.label }}
            </label>
          </fieldset>
          <fieldset class="qa-ob__q">
            <legend>Q3 나를 아는 정도</legend>
            <label v-for="o in Q3" :key="o.value" class="qa-ob__opt">
              <input v-model="answers.selfAwareness" type="radio" name="qa-q3" :value="o.value" />{{ o.label }}
            </label>
          </fieldset>
        </details>
      </li>

      <li class="qa-row">
        <div class="qa-row__text">
          <span class="qa-row__name">S4 진로설계 완료</span>
          <span class="qa-row__desc">S3에서 첫 예시 계획 그대로 마쳐요</span>
        </div>
        <button type="button" class="qa-btn" :disabled="busy || qaStage !== 'design'" @click="goForward">건너뛰기</button>
      </li>

      <li class="qa-row">
        <div class="qa-row__text">
          <span class="qa-row__name">S5 진로달성 N주차</span>
          <span class="qa-row__desc">{{ planStart ? '진행 중 계획의 그 주 첫날로 날짜를 옮겨요' : '진행 중 계획이 있어야 해요' }}</span>
        </div>
        <div class="qa-week">
          <input v-model.number="week" type="number" min="1" :max="MAX_WEEK" inputmode="numeric" aria-label="주차" :disabled="!planStart" />
          <button type="button" class="qa-btn" :disabled="!planStart" @click="goWeek">옮기기</button>
        </div>
      </li>
    </ul>
    <p v-if="error" class="qa-sec__warn" role="alert">{{ error }}</p>
  </section>
</template>
