<template>
  <div ref="pageEl" class="job-detail-page">
    <!-- 로딩 -->
    <div v-if="isLoading" class="job-detail-page__loading">
      로딩 중...
    </div>

    <!-- 에러 -->
    <!-- 예전에는 오류 문장(영어 그대로일 때도)만 보이고 나갈 길이 없었다(2026-11-26 나가는 길 점검) -->
    <div v-else-if="error" class="job-detail-page__error">
      <p>직업 정보를 불러오지 못했어요.<br>잠시 뒤 다시 시도해 주세요.</p>
      <button type="button" class="job-detail-page__retry" @click="reloadJob">다시 시도</button>
      <RouterLink to="/career-encyclopedia" class="job-detail-page__home">진로백과로</RouterLink>
    </div>

    <!-- 직업 상세 -->
    <template v-else-if="selectedJob">
      <!-- 헤더: 직업명 + 분류 + 좋아요 + 추천 배지 -->
      <JobDetailHeader
        :job-code="selectedJob.jobCode"
        :title="selectedJob.title"
        :classification="selectedJob.classification"
        :is-liked="bookmarkedJobCodes.includes(selectedJob.jobCode)"
        :recommend-group="recommendGroupName"
        @toggle-like="handleToggleLike"
      />

      <!-- 탭 네비게이션 -->
      <JobDetailTabs
        :active-tab="activeTab"
        @change="setActiveTab"
      />

      <!-- 탭 컨텐츠 -->
      <div class="job-detail-page__content" :class="{ 'job-detail-page__content--padded': showSetTargetBtn }">
        <OverviewTab
          v-if="activeTab === 'overview'"
          :job="selectedJob"
          :locked="guestLocked"
        />
        <!-- 비회원(2026-11-11): 다른 탭도 내용을 그리되 첫 항목만 또렷하게, 나머지는 흐리게.
             흐린 곳을 누르면 아래 안내 카드로 내린다. 개요는 탭 안에 같은 카드가 있다 -->
        <ReviewTab
          v-else-if="activeTab === 'review'"
          :job-code="selectedJob.jobCode"
          :locked="guestLocked"
          @unlock="scrollToGuestCta"
        />
        <PreparationTab
          v-else-if="activeTab === 'preparation'"
          :job-code="selectedJob.jobCode"
          :locked="guestLocked"
          @unlock="scrollToGuestCta"
        />
        <RecruitmentTab
          v-else-if="activeTab === 'recruitment'"
          :job-code="selectedJob.jobCode"
          :locked="guestLocked"
          @unlock="scrollToGuestCta"
        />
        <div v-if="guestLocked && activeTab !== 'overview'" ref="guestCtaEl" class="overview-lock overview-lock--tab"><JobGuestCta /></div>
        <!-- 비회원 떠 있는 카드(2026-11-11) — 직업 이름·탭을 지나면 올라오고, 맨 아래 안내 카드가 보이면 내려간다.
             회원의 '목표진로로 설정하기' 버튼 자리를 비회원은 이 카드가 쓴다 -->
        <GuestFloatCard v-if="guestLocked" :show="guestFloatShow" title="이 직업, 나와 맞을까요?">
          <RouterLink to="/start" class="gfloat__cta">나에게 맞는 직업 찾기</RouterLink>
        </GuestFloatCard>
      </div>

      <!-- 목표진로로 설정하기 고정 버튼 -->
      <Transition name="fab-slide">
        <div v-if="showSetTargetBtn" class="set-target-fab">
          <button
            class="set-target-fab__btn"
            :class="{ 'set-target-fab__btn--done': targetJustSet }"
            :disabled="settingTarget"
            @click="handleSetTarget"
          >
            <template v-if="targetJustSet">
              <AppIcon name="ui-check" /> 목표진로로 설정됐어요
            </template>
            <template v-else-if="settingTarget">
              설정 중...
            </template>
            <template v-else>
              <AppIcon name="ui-target" /> {{ currentTarget ? '목표진로로 변경하기' : '목표진로로 설정하기' }}
            </template>
          </button>
        </div>
      </Transition>
    </template>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/shared/components/AppIcon.vue'
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { useEncyclopedia } from '../composables/useEncyclopedia'
import { useAuthStore } from '@/shared/stores/auth'
import { fetchTargetCareer, updateTargetCareer, type TargetCareer } from '../encyclopedia.api'
import { targetSetFromReturn } from '../lib/targetSetFrom'
import JobDetailHeader from '../components/page/job-detail/JobDetailHeader.vue'
import JobDetailTabs from '../components/page/job-detail/JobDetailTabs.vue'
import OverviewTab from '../components/page/job-detail/tabs/OverviewTab.vue'
import ReviewTab from '../components/page/job-detail/tabs/ReviewTab.vue'
import PreparationTab from '../components/page/job-detail/tabs/PreparationTab.vue'
import RecruitmentTab from '../components/page/job-detail/tabs/RecruitmentTab.vue'
import JobGuestCta from '../components/page/job-detail/JobGuestCta.vue'
import GuestFloatCard from '@/shared/components/GuestFloatCard.vue'
import { restoreScrollWhenReady, saveDetailReturn, takeDetailReturn } from '../lib/detailReturn'
import { useMyJobGroups } from '../composables/useMyJobGroups'
import { groupForJob } from '../lib/myJobGroups'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const {
  selectedJob,
  activeTab,
  isLoading,
  error,
  loadJob,
  setActiveTab,
  bookmarkedJobCodes,
  loadBookmarks,
  toggleBookmark,
} = useEncyclopedia()

// 비회원 진로백과(2026-11-09): '이 일을 하는 사람들' 아래와 다른 탭을 잠근다. 목표 진로 버튼은 원래 로그인해야 보인다
const guestLocked = computed(() => !authStore.isLoggedIn)
const guestCtaEl = ref<HTMLElement | null>(null)
function scrollToGuestCta() {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  guestCtaEl.value?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
}
// 떠 있는 카드 — 직업 이름·탭(맨 위 약 240px)을 지나면 보이고, 맨 아래 안내 카드(개요 안 또는 탭 아래 .overview-lock)가 화면에 들어오면 숨긴다
const pageEl = ref<HTMLElement | null>(null)
const guestFloatShow = ref(false)
function updateGuestFloat() {
  if (!guestLocked.value) { guestFloatShow.value = false; return }
  const cta = pageEl.value?.querySelector('.overview-lock')
  const ctaSeen = !!cta && cta.getBoundingClientRect().top < window.innerHeight
  guestFloatShow.value = window.scrollY > 240 && !ctaSeen
}
onMounted(() => window.addEventListener('scroll', updateGuestFloat, { passive: true }))

// 못 불러왔을 때 '다시 시도'(2026-11-26)
function reloadJob() {
  const code = String(route.params.jobCode ?? '')
  if (code) loadJob(code)
}
onBeforeUnmount(() => window.removeEventListener('scroll', updateGuestFloat))
watch(activeTab, () => nextTick(updateGuestFloat))   // 탭을 바꾸면 길이가 달라진다

// 추천 배지(2026-11-24 시안 3판) — 내 최근 검사의 추천 직무 3가지에 이 직업이 들었으면 "내 추천 직무 '○○'의 직업이에요".
// 예전에는 결과지를 열 때 저장해 둔 직업 5개(User.recommendedJobs)를 따라 낡은 목록이 남았다 — 이제 볼 때 판정한다.
// 메인 카드가 받아 둔 응답을 같이 쓴다(useMyJobGroups — 검사 id별로 담아 둠)
const myGroups = useMyJobGroups()
const recommendGroupName = computed(() =>
  myGroups.state.value === 'ready' ? groupForJob(myGroups.groups.value, selectedJob.value?.jobCode)?.name ?? null : null
)

async function handleToggleLike() {
  if (!authStore.isLoggedIn) {
    alert('로그인 후 이용할 수 있습니다.')
    return
  }
  if (!selectedJob.value) return
  await toggleBookmark(selectedJob.value.jobCode)
}

// ── 목표진로 설정 버튼 ──
// ⚠️ 2026-10-20 핫픽스: 예전에는 '목표진로가 없을 때만' 버튼을 보여서, 한 번 정한 사람은 진로설계 → [변경] →
//    [진로백과에서 선택하기]로 와도 바꿀 방법이 없었다. 지금은 **현재 목표와 다른 직업이면** 보이고(설정/변경),
//    이미 목표인 직업이면 숨긴다.
const targetLoaded = ref(false)
const currentTarget = ref<TargetCareer | null>(null)
const settingTarget = ref(false)
const targetJustSet = ref(false)

const isCurrentTarget = computed(() =>
  currentTarget.value?.refType === 'jobCode' && currentTarget.value.ref === selectedJob.value?.jobCode
)
const showSetTargetBtn = computed(() =>
  authStore.isLoggedIn && targetLoaded.value && !!selectedJob.value && (!isCurrentTarget.value || targetJustSet.value)
)

async function handleSetTarget() {
  if (!selectedJob.value) return

  // /main/before 스테퍼(2단계)·진로설계 [변경]에서 진입했으면 확인 후 설정 → 그 화면으로 복귀
  const returnTo = sessionStorage.getItem('lh_target_return')
  const prev = currentTarget.value ? (currentTarget.value.title ?? currentTarget.value.ref) : ''
  const message = prev
    ? `목표진로를 '${prev}'에서 '${selectedJob.value.title}'(으)로 바꿀까요?`
    : '목표진로로 설정하시겠습니까?'
  if ((returnTo || prev) && !confirm(message)) return

  settingTarget.value = true
  try {
    const { data } = await updateTargetCareer({
      refType: 'jobCode',
      ref: selectedJob.value.jobCode,
      setFrom: targetSetFromReturn(returnTo),
    })
    if (data.success) {
      currentTarget.value = { refType: 'jobCode', ref: selectedJob.value.jobCode, title: selectedJob.value.title }
      if (returnTo) {
        sessionStorage.removeItem('lh_target_return')
        router.push(returnTo)
        return
      }
      targetJustSet.value = true
      setTimeout(() => { targetJustSet.value = false }, 2200)
    }
  } catch { /* ignore */ } finally {
    settingTarget.value = false
  }
}

// 직업 상세에서 다른 직업 상세로(관련 직업·비슷한 직업의 전망 칩) — 같은 화면을 다시 쓰므로 onMounted 가 다시 안 돈다.
//   주소의 직업 코드가 바뀌면 그 직업을 새로 읽는다(뒤로 가기로 돌아올 때도). 2026-11-19 관련 직업 링크
watch(() => route.params.jobCode, async (code, prev) => {
  if (typeof code === 'string' && code && code !== prev) {
    await loadJob(code)
    restoreReturn()
  }
})

// ── 읽던 자리 — 다른 직업·화면에 갔다가 뒤로 오면 탭과 스크롤을 되살린다(2026-11-19 다듬기 3차, lib/detailReturn) ──
let stopRestore: (() => void) | null = null
function rememberReturn(fromPath: string) {
  saveDetailReturn(fromPath, activeTab.value, window.scrollY)
}
onBeforeRouteUpdate((to, from) => { if (to.params.jobCode !== from.params.jobCode) rememberReturn(from.fullPath) })
onBeforeRouteLeave((_to, from) => rememberReturn(from.fullPath))
async function restoreReturn() {
  stopRestore?.()
  const back = takeDetailReturn(route.fullPath, window.history.state)
  if (!back || !selectedJob.value) return
  if (back.tab !== activeTab.value) setActiveTab(back.tab)
  await nextTick()
  stopRestore = restoreScrollWhenReady(back.y)
}
onBeforeUnmount(() => stopRestore?.())

onMounted(async () => {
  const jobCode = route.params.jobCode as string
  // 추천 배지 판정은 직업 자료와 함께 받기 시작한다 — 직업이 그려진 뒤 배지가 늦게 끼어들어 아래가 밀리지 않게(메인에서 받아 둔 것이면 바로)
  if (authStore.isLoggedIn) myGroups.load()
  await loadJob(jobCode)
  restoreReturn()

  if (authStore.isLoggedIn) {
    loadBookmarks()
    try {
      const { data } = await fetchTargetCareer()
      if (data.success) currentTarget.value = data.targetCareer
    } catch { /* 무시 */ } finally {
      targetLoaded.value = true
    }
  }
})
</script>
