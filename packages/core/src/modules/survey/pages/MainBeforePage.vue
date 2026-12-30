<template>
  <div class="mb">
    <AppHeader>
      <!-- 진로계획 전에는 하단 메뉴(마이)가 없다. 2026-11-17 핫픽스로 로그아웃만 두었다가,
           탈퇴할 길도 없어 '내 계정'(마이페이지)으로 바꿨다(2026-11-21 시안 '계획 전 탈퇴 길' A).
           로그아웃·약관·탈퇴는 마이페이지 '계정'이 맡는다 -->
      <button type="button" class="mb__account" @click="router.push('/mypage')"><AppIcon name="ui-avatar" class="mb__account-icon" />내 계정</button>
    </AppHeader>

    <div class="mb__body">
      <header class="mb__intro">
        <span class="mb__badge">{{ COPY.badge }}</span>
        <h1 class="mb__headline">
          <strong>{{ userName }}</strong>님의<br/>진로 여정을 시작해요
        </h1>
        <p class="mb__sub">{{ COPY.sub }}</p>
      </header>

      <div v-if="loading" class="mb__loading">불러오는 중...</div>

      <template v-else>
        <!-- 두 단계는 늘 열려 있고 크기·색·순서가 같다(2026-12-09 정15·정18, 시안 3판 ①). 잠금·진행 막대·3단계는 없앴다.
             가입 직후 첫 화면이면 가입 답으로 한쪽에 꼬리표와 이유 한 줄(startHint). 자동으로 보내지 않는다 -->
        <div class="mb__steps">
          <button type="button" class="mb__step" :class="{ 'mb__step--done': state.step1 === 'done' }" @click="onStep1">
            <span v-if="hintStep === 1" class="mb__pick">{{ COPY.pick }}</span>
            <span class="mb__step-mark" aria-hidden="true">
              <svg v-if="state.step1 === 'done'" width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              <span v-else class="mb__step-no">1</span>
            </span>
            <span class="mb__step-text">
              <span class="mb__step-title">{{ COPY.step1.title }}</span>
              <template v-if="state.step1 === 'done'">
                <span v-if="surveyType" class="mb__step-result">{{ surveyType }}</span>
              </template>
              <template v-else>
                <span class="mb__step-desc">{{ COPY.step1.who }}</span>
                <span class="mb__step-chip">{{ COPY.step1.tag }}</span>
              </template>
            </span>
            <span class="mb__step-right">
              <span v-if="state.step1 === 'done'" class="mb__step-tag">{{ COPY.done }}</span>
              <AppIcon v-else name="ui-chevron-right" class="mb__step-go" />
            </span>
          </button>

          <button type="button" class="mb__step" :disabled="starting" @click="onStep2">
            <span v-if="hintStep === 2" class="mb__pick">{{ COPY.pick }}</span>
            <span class="mb__step-mark" aria-hidden="true"><span class="mb__step-no">2</span></span>
            <span class="mb__step-text">
              <span class="mb__step-title">{{ COPY.step2.title }}</span>
              <template v-if="state.step2 === 'pick'">
                <span class="mb__step-desc">{{ COPY.step2.who }}</span>
                <span class="mb__step-chip">{{ COPY.step2.tag }}</span>
              </template>
              <template v-else>
                <span class="mb__step-result">{{ targetName }}</span>
                <span class="mb__step-chip mb__step-chip--go">{{ state.step2 === 'quick' ? COPY.makeToday : COPY.makePlan }}</span>
              </template>
            </span>
            <span class="mb__step-right"><AppIcon name="ui-chevron-right" class="mb__step-go" /></span>
          </button>
        </div>

        <!-- 이유 한 줄 — 두 카드 아래. 본인이 고른 답에서 나온 권유임을 작은 글로 밝힌다(법률 후속 1절 · 정30 (가)) -->
        <p v-if="hint" class="mb__reason">
          <small class="mb__reason-from">{{ COPY.reasonFrom }}</small>
          {{ HINT_REASON[hint.reason] }}
        </p>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AppHeader from '@/shared/components/AppHeader.vue'
import AppIcon from '@/shared/components/AppIcon.vue'
import { useAuthStore } from '@/shared/stores/auth'
import { useAchievementStore } from '@/shared/stores/achievement'
import { isJustSignedUp } from '@/shared/auth/justSignedUp'
import { fetchUserSurveyResults, fetchTargetCareer, type TargetCareer } from '@/modules/encyclopedia/encyclopedia.api'
import { loadLibraryPlan } from '@/modules/career-design/composables/useHelperExamples'
import { startQuickPlan } from '@/modules/career-design/composables/startQuickPlan'
import { pickLatestSurveyId } from '../lib/latestSurvey'
import { journeyState, type JourneyState } from '../lib/journey'
import { startHint } from '../lib/startHint'
import { HINT_REASON, JOURNEY_COPY as COPY } from '../lib/journeyCopy'

const router = useRouter()
const authStore = useAuthStore()
const achievementStore = useAchievementStore()

const userName = computed(() => authStore.user?.name ?? authStore.user?.email?.split('@')[0] ?? '회원')

const loading = ref(true)
const starting = ref(false)
const surveyId = ref('')
const surveyType = ref('')       // 최신 검사 결과 유형
const target = ref<TargetCareer | null>(null)
const targetName = computed(() => target.value?.title ?? target.value?.ref ?? '')
const state = ref<JourneyState>(journeyState({ hasSurvey: false, targetType: null, hasLibraryPlan: false, hasActivePlan: false, testCardDismissed: false }))

// 정18 — 가입 직후 첫 화면(이 탭, ◇O)에서만, 권유한 단계를 아직 하지 않았을 때만. 답이 없으면 표시 없음(startHint)
const hint = computed(() => {
  if (!isJustSignedUp()) return null
  const h = startHint(authStore.user?.onboarding)
  if (!h) return null
  const notYet = h.step === 1 ? state.value.step1 === 'todo' : state.value.step2 === 'pick'
  return notYet ? h : null
})
const hintStep = computed(() => hint.value?.step ?? null)

function onStep1() {
  if (state.value.step1 === 'done') {
    if (surveyId.value) router.push(`/self-understanding/result/${surveyId.value}`)
    return
  }
  // 검사를 마치면 여기로 돌아오게(결과지 '다음으로')
  sessionStorage.setItem('lh_survey_return', '/main/before')
  router.push('/self-understanding')
}

async function onStep2() {
  if (state.value.step2 === 'pick') {
    // 직업 상세에서 목표를 정하면 빠른 길로 이어지게(EncyclopediaJobDetailPage) — 측정 칸 setFrom 'journey' 도 이 표시로 가른다
    sessionStorage.setItem('lh_target_return', '/main/before')
    router.push('/career-encyclopedia')
    return
  }
  // 직접 적은 목표·예시 계획이 없는 직업은 진로계획 첫 화면에서 직접 설계로(handoff 4-4)
  if (state.value.step2 === 'manual') { router.push('/career-design'); return }
  starting.value = true
  try {
    await startQuickPlan(router, target.value)
  } finally {
    starting.value = false
  }
}

interface SurveyRow { survey_id: string; submitted_at: string; T1_result?: { full_name?: string } | null }

async function load() {
  loading.value = true
  try {
    const [sr, tc] = await Promise.all([
      fetchUserSurveyResults().catch(() => null),
      fetchTargetCareer().catch(() => null),
      achievementStore.loadActivePlan(true).catch(() => {}),
    ])
    // 진행 중인 계획이 있으면 이 화면을 쓰지 않는다(handoff 4-4) — 홈으로
    if (achievementStore.hasActivePlan) { await router.replace('/career-achievement'); return }

    const rows = (sr?.data.surveyResults ?? []) as SurveyRow[]
    surveyId.value = pickLatestSurveyId(rows)
    surveyType.value = rows.find((r) => r.survey_id === surveyId.value)?.T1_result?.full_name ?? ''

    target.value = tc?.data.targetCareer ?? null
    const t = target.value
    const lib = t?.refType === 'jobCode' ? await loadLibraryPlan(t.ref) : null
    state.value = journeyState({
      hasSurvey: rows.length > 0,
      targetType: t?.refType ?? null,
      hasLibraryPlan: !!lib,
      hasActivePlan: false,
      testCardDismissed: false,
    })
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>
