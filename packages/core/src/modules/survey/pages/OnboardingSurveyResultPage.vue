<template>
  <!-- 직무 카드의 '채용 공고'는 끈다 — 다른 화면으로 나가면 가입 흐름이 끊긴다(직업은 아래 개요 팝업으로 본다) -->
  <SurveyResultBody :survey-id="surveyId" :recruit-link="false" @job-click="openOverview">
    <!-- 진로 여정에서 검사한 회원(2026-12-09 handoff 4-6의 8) — 기본은 목표 진로 고르기(진로백과, 빠른 길 표시), 보조는 여정으로 -->
    <section class="m-sec result-next-section">
      <button type="button" class="result-next-btn" @click="goPickTarget">목표 진로 고르기</button>
      <button type="button" class="btn-mypage-back" @click="goLater">나중에 할게요</button>
    </section>
  </SurveyResultBody>

  <!-- 추천 직업 개요 팝업 (진로백과로 이동하는 대신 개요만 표시) -->
  <JobOverviewModal v-model="showOverview" :job-code="overviewJobCode" />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SurveyResultBody from '../components/SurveyResultBody.vue'
import JobOverviewModal from '../components/JobOverviewModal.vue'

const route = useRoute()
const router = useRouter()
const surveyId = route.params.survey_id as string

const showOverview = ref(false)
const overviewJobCode = ref('')

function openOverview(jobCode: string) {
  overviewJobCode.value = jobCode
  showOverview.value = true
}

function goPickTarget() {
  sessionStorage.removeItem('lh_survey_return')
  // 직업 상세에서 목표를 정하면 빠른 길로 이어진다(EncyclopediaJobDetailPage — 여정에서 온 표시)
  sessionStorage.setItem('lh_target_return', '/main/before')
  router.push('/career-encyclopedia')
}

function goLater() {
  sessionStorage.removeItem('lh_survey_return')
  router.push('/main/before')
}
</script>
