<template>
  <header class="job-detail-header">
    <button type="button" class="job-detail-header__back" aria-label="뒤로" @click="safeBack(router, '/career-encyclopedia')"><AppIcon name="ui-back" /></button>

    <div class="job-detail-header__info">
      <div class="job-detail-header__classifications">
        <span class="job-detail-header__primary">{{ classification.primary }}</span>
        <span class="job-detail-header__dot">·</span>
        <span class="job-detail-header__secondary">{{ classification.secondary }}</span>
      </div>
      <h1 class="job-detail-header__title">{{ title }}</h1>
      <JobGateBadges v-if="jobCode" :job-code="jobCode" size="md" class="job-detail-header__gates" />
      <!-- 추천 배지(2026-11-24) — 내 최근 검사의 추천 직무 3가지에 든 직업. 무엇에 근거한 배지인지 직무 이름으로 보인다.
           직무 이름이 길면 두 줄이 된다(아이콘은 첫 줄에 맞춘다) -->
      <p v-if="recommendGroup" class="job-detail-header__recommend-badge">
        <span class="job-detail-header__recommend-icon" aria-hidden="true"><AppIcon name="ui-sparkle" /></span>
        <span>내 추천 직무 '{{ recommendGroup }}'의 직업이에요</span>
      </p>
      <!-- 검사 알약(정13, 2026-12-30 LHT-072 ①-다) — 검사를 안 한 회원에게만. 이 직업 하나의 맞음을 판정하지 않으므로 '나를 알아보기'로 -->
      <RouterLink v-if="testPill" to="/self-understanding" class="job-detail-header__test-pill">
        <span>나를 알아보기 · 검사 약 20분</span>
      </RouterLink>
    </div>

    <button
      class="job-detail-header__like"
      :class="{ 'job-detail-header__like--active': isLiked }"
      @click="emit('toggle-like')"
      aria-label="좋아요"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5
             2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09
             C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5
             c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
          :fill="isLiked ? '#FF5A5A' : 'none'"
          :stroke="isLiked ? '#FF5A5A' : '#ccc'"
          stroke-width="1.8"
        />
      </svg>
    </button>
  </header>
</template>

<script setup lang="ts">
import AppIcon from '@/shared/components/AppIcon.vue'
import { useRouter } from 'vue-router'
import { safeBack } from '@/shared/utils/navigation'
import type { JobClassification } from '../../../types/encyclopedia'
import JobGateBadges from '@/shared/components/JobGateBadges.vue'

defineProps<{
  jobCode?: string          // 진입 관문 배지용
  title: string
  classification: JobClassification
  isLiked: boolean
  /** 이 직업이 든 내 추천 직무 이름 — 없으면 배지 없음 */
  recommendGroup?: string | null
  /** 검사를 안 한 회원 — '나를 알아보기' 알약 */
  testPill?: boolean
}>()

const emit = defineEmits<{
  'toggle-like': []
}>()

const router = useRouter()
</script>
