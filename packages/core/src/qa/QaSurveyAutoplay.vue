<script setup lang="ts">
// 검사 자동 진행(테스트 셸 QA 막대, 2026-12-30 LHT-093 정할 것 8·9 · 노션 LHT-068).
// 검사 화면(/self-understanding/test)에서만 그린다. useSurvey 는 모든 화면이 같은 상태를 나눠 쓰므로(싱글톤)
// 여기서 답을 넣고 쪽을 넘기면 검사 화면이 그대로 따라 바뀐다. 마지막 쪽에서 멈추고 제출은 사람이 누른다.
import { computed, onBeforeUnmount, ref } from 'vue'
import { useSurvey } from '@/modules/survey/composables/useSurvey'
import { answerPage, newSeed, SPEED_LABEL, SPEED_MS, type AutoplaySpeed, type PageAnswer } from './surveyAutoplay'

const SEED_KEY = 'lh_qa_seed'
const SPEEDS: AutoplaySpeed[] = ['slow', 'normal', 'fast', 'end']

const survey = useSurvey()
const running = ref(false)
const speed = ref<AutoplaySpeed>('normal')
const sameAgain = ref(false)
const seed = ref<number | null>(readSeed())
const note = ref('')
let timer: ReturnType<typeof setTimeout> | null = null

function readSeed(): number | null {
  try {
    const n = Number(localStorage.getItem(SEED_KEY))
    return Number.isInteger(n) && n > 0 ? n : null
  } catch { return null }
}
function saveSeed(n: number) {
  try { localStorage.setItem(SEED_KEY, String(n)) } catch { /* 이번 실행 동안만 */ }
}

const canRun = computed(() => !!survey.currentPage.value && !survey.isLoading.value)

function apply(a: PageAnswer) {
  if (a.kind === 'scale') for (const [qid, v] of Object.entries(a.values)) survey.setScaleAnswer(a.part, qid, v)
  else if (a.kind === 'multi') survey.setMultiSelectAnswer(a.checked)
  else if (a.kind === 'priority') survey.setPriorityAnswer(a.value)
  else if (a.kind === 't3') survey.setT3Answers(a.value)
}

function stop(message = '') {
  running.value = false
  if (timer) { clearTimeout(timer); timer = null }
  note.value = message
}

function step() {
  timer = null
  if (!running.value) return
  const page = survey.currentPage.value
  if (!page || seed.value === null) { stop('검사 화면이 아직 준비되지 않았어요.'); return }
  apply(answerPage(page, survey.scaleType.value, seed.value))
  if (!survey.isCurrentPageComplete.value) { stop('이 쪽을 다 채우지 못했어요. 손으로 골라 주세요.'); return }
  if (survey.isLastPage.value) { stop('마지막 쪽이에요. 제출은 직접 눌러 주세요.'); return }
  survey.goToNextPage()
  timer = setTimeout(step, SPEED_MS[speed.value])
}

function start() {
  if (!canRun.value || running.value) return
  if (!sameAgain.value || seed.value === null) {
    seed.value = newSeed()
    saveSeed(seed.value)
  }
  note.value = ''
  running.value = true
  step()
}

onBeforeUnmount(() => stop())
</script>

<template>
  <div class="qa-auto" role="group" aria-label="검사 자동 진행">
    <div class="qa-auto__row">
      <button v-if="!running" type="button" class="qa-auto__main" :disabled="!canRun" @click="start">시작</button>
      <button v-else type="button" class="qa-auto__main qa-auto__main--pause" @click="stop('멈췄어요.')">일시정지</button>
      <div class="qa-auto__speeds" role="radiogroup" aria-label="속도">
        <button
          v-for="s in SPEEDS"
          :key="s"
          type="button"
          role="radio"
          :aria-checked="speed === s"
          class="qa-auto__chip"
          :class="{ 'is-on': speed === s }"
          @click="speed = s"
        >{{ SPEED_LABEL[s] }}</button>
      </div>
    </div>
    <div class="qa-auto__row qa-auto__row--sub">
      <label class="qa-auto__check">
        <input v-model="sameAgain" type="checkbox" :disabled="seed === null" />
        같은 답 다시<span v-if="seed !== null" class="qa-auto__seed">#{{ seed }}</span>
      </label>
      <span v-if="note" class="qa-auto__note" role="status">{{ note }}</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.qa-auto {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 12px;
  background: #1f2329;
  color: #fff;
  font-size: 13px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
}
.qa-auto__row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.qa-auto__main {
  min-height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 8px;
  background: #3b82f6;
  color: #fff;
  font-weight: 700;
  &:disabled { opacity: 0.4; }
  &--pause { background: #f59e0b; color: #1f2329; }
}
.qa-auto__speeds { display: flex; gap: 4px; }
.qa-auto__chip {
  min-height: 32px;
  padding: 0 8px;
  border: 1px solid #4b5563;
  border-radius: 8px;
  background: transparent;
  color: #e5e7eb;
  &.is-on { background: #e5e7eb; color: #1f2329; border-color: #e5e7eb; font-weight: 700; }
}
.qa-auto__check { display: inline-flex; align-items: center; gap: 6px; }
.qa-auto__seed { color: #9ca3af; margin-left: 4px; }
.qa-auto__note { color: #fcd34d; }
</style>
