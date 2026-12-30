<script setup lang="ts">
// QA 막대(테스트 셸 전용, 2026-12-30 LHT-093). apps/test/src/main.ts 의 installQaTools 만 이 화면을 App.vue 자리에 넣는다 —
// 운영 셸 번들에는 실리지 않는다(scripts/check-prod-bundle.mjs). 시험 계정(서버 QA_ACCOUNTS)으로 로그인했을 때만 보인다.
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/shared/stores/auth'
import { useDevDate } from '@/shared/utils/dev-date'
import { clearQaAccount, QA_WIZARD_PATH, qaActive, qaStage, refreshQaAccount, STAGE_LABEL } from './qaAccount'
import { shortDateLabel } from './qaDate'
import QaDatePanel from './QaDatePanel.vue'
import QaStatePanel from './QaStatePanel.vue'
import QaSurveyAutoplay from './QaSurveyAutoplay.vue'

const SURVEY_PATH = '/self-understanding/test'

const route = useRoute()
const auth = useAuthStore()
const { devDate } = useDevDate()
const open = ref(false)

// 계정이 바뀔 때마다 서버에 다시 묻는다(로그아웃하면 바로 숨김)
watch(
  () => auth.user?.uid ?? null,
  (uid) => {
    open.value = false
    if (uid) void refreshQaAccount()
    else clearQaAccount()
  },
  { immediate: true },
)

const onSurvey = computed(() => route.path === SURVEY_PATH)
// 서버는 가입 설문 답(onboarding.answeredAt)이 없으면 늘 S0 으로 본다 — 위저드를 벗어나면 다음 되돌리기가 409 로 막히니 알려 준다
const wizardPending = computed(() => qaStage.value === 'signup' && !route.path.startsWith('/onboarding/signup'))
const goWizard = () => window.location.assign(QA_WIZARD_PATH)
// 위저드를 마치고 나오면 단계가 바뀌었을 수 있다 — S0 인 동안만 화면을 옮길 때 다시 묻는다
watch(
  () => route.path,
  (path, prev) => {
    if (qaStage.value === 'signup' && prev?.startsWith('/onboarding/signup') && !path.startsWith('/onboarding/signup')) void refreshQaAccount()
  },
)

function toggle() {
  open.value = !open.value
  if (open.value) void refreshQaAccount()
}
</script>

<template>
  <div v-if="qaActive" class="qa-dock">
    <QaSurveyAutoplay v-if="onSurvey && !open" class="qa-dock__auto" />

    <div v-if="wizardPending && !open" class="qa-dock__hint" role="status">
      <span>가입 설문을 먼저 끝내 주세요.</span>
      <button type="button" class="qa-btn" @click="goWizard">가입 설문으로</button>
    </div>

    <div v-if="open" id="qa-dock-panel" class="qa-dock__panel" role="dialog" aria-label="QA 막대">
      <div class="qa-dock__head">
        <strong>QA 막대</strong>
        <button type="button" class="qa-btn qa-btn--ghost" @click="open = false">닫기</button>
      </div>
      <QaDatePanel />
      <QaStatePanel />
    </div>

    <button
      type="button"
      class="qa-dock__pill"
      :aria-expanded="open"
      aria-controls="qa-dock-panel"
      @click="toggle"
    >
      QA
      <span v-if="qaStage" class="qa-dock__stage">{{ STAGE_LABEL[qaStage].split(' ')[0] }}</span>
      <span v-if="devDate" class="qa-tag">{{ shortDateLabel(devDate) }}</span>
    </button>
  </div>
</template>

<style lang="scss">
// 패널 안 하위 화면(QaDatePanel·QaStatePanel)이 같이 쓰는 모양이라 scoped 를 쓰지 않고 .qa-dock 아래로 묶었다
.qa-dock {
  position: fixed;
  left: 8px;
  bottom: calc(76px + env(safe-area-inset-bottom));
  z-index: 9000;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  max-width: calc(100vw - 16px);
  font-size: 13px;
  color: #fff;

  &__pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 999px;
    background: #1f2329;
    color: #fff;
    font-weight: 800;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
  }
  &__stage { color: #9ca3af; font-weight: 600; }
  &__hint {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 12px;
    background: #1f2329;
    color: #fcd34d;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
  }

  &__panel {
    width: min(360px, calc(100vw - 16px));
    max-height: calc(100vh - 160px);
    overflow-y: auto;
    padding: 12px;
    border-radius: 14px;
    background: #1f2329;
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  &__head { display: flex; align-items: center; justify-content: space-between; }

  .qa-tag {
    padding: 2px 6px;
    border-radius: 6px;
    background: #f59e0b;
    color: #1f2329;
    font-size: 11px;
    font-weight: 700;
    &--real { background: #374151; color: #e5e7eb; }
  }
  .qa-sec { display: flex; flex-direction: column; gap: 8px; }
  .qa-sec__title { margin: 0; font-size: 12px; color: #9ca3af; font-weight: 700; }
  .qa-sec__now { margin: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .qa-sec__sub { color: #9ca3af; }
  .qa-sec__warn { margin: 0; color: #fcd34d; }
  .qa-btns { display: flex; gap: 6px; flex-wrap: wrap; }
  .qa-btn {
    min-height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    background: #3b82f6;
    color: #fff;
    font-weight: 700;
    &:disabled { opacity: 0.35; }
    &--ghost { background: transparent; border: 1px solid #4b5563; color: #e5e7eb; }
  }
  .qa-rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .qa-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 8px;
    border-radius: 10px;
    background: #2a2f37;
  }
  .qa-row__text { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
  .qa-row__name { font-weight: 700; }
  .qa-row__desc { color: #9ca3af; font-size: 12px; }
  .qa-ob { width: 100%; }
  .qa-ob__q + .qa-ob__q { margin-top: 6px; }
  .qa-ob summary { min-height: 32px; display: flex; align-items: center; color: #93c5fd; cursor: pointer; }
  .qa-ob[open] summary { margin-bottom: 6px; }
  .qa-ob__q { margin: 0; padding: 6px 8px; border: 1px solid #374151; border-radius: 8px; }
  .qa-ob__q legend { padding: 0 4px; color: #9ca3af; font-size: 12px; }
  .qa-ob__opt { display: flex; align-items: center; gap: 6px; min-height: 28px; }
  .qa-week { display: flex; gap: 6px; }
  .qa-week input {
    width: 64px;
    min-height: 36px;
    padding: 0 8px;
    border: 1px solid #4b5563;
    border-radius: 8px;
    background: #111418;
    color: #fff;
  }
}
</style>
