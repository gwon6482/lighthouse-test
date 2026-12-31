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
      <!-- 보던 직업으로 돌아왔어요(정19) — 가입·로그인을 마치고 이 직업으로 돌아온 한 번만 -->
      <p v-if="returned" class="job-detail-page__returned" role="status">
        <b>보던 직업으로 돌아왔어요</b>
        <span>목표로 정하면 오늘 할 일까지 이어져요</span>
      </p>
      <!-- 헤더: 직업명 + 분류 + 좋아요 + 추천 배지 -->
      <JobDetailHeader
        :job-code="selectedJob.jobCode"
        :title="selectedJob.title"
        :classification="selectedJob.classification"
        :is-liked="bookmarkedJobCodes.includes(selectedJob.jobCode)"
        :recommend-group="recommendGroupName"
        :test-pill="showTestPill"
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

      <!-- 목표를 바꿀 때(정14) — 계획이 있으면 계획은 그대로 남는다고 밝힌다 -->
      <ConfirmSheet
        v-model="changeOpen"
        :title="changeTitle"
        :message="changePlanJob ? `지금 진로계획(${changePlanJob})은 그대로 남아요.` : ''"
        confirm-label="바꿀게요"
        cancel-label="그대로 둘게요"
        @confirm="confirmChange"
      />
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
import { targetSetFromReturn, type TargetSetFrom } from '../lib/targetSetFrom'
import { josaEulReul, josaRo } from '../lib/preparation'
import ConfirmSheet from '@/shared/components/ConfirmSheet.vue'
import { showToast } from '@/shared/composables/useAppToast'
import { useAchievementStore } from '@/shared/stores/achievement'
import { activePlanId, planDetailPath, startQuickPlan, TARGET_RETURN_KEY } from '@/modules/career-design/composables/startQuickPlan'
import { rememberReturnJob, RETURNED_STATE } from '@/shared/auth/returnJob'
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
const achievementStore = useAchievementStore()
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

// 보던 직업으로 돌아오기(정19) — 비회원이 여기서 검사·가입·로그인으로 넘어갈 때 이 직업 코드를 이 탭에 한 칸 기억한다(덮어쓰기).
//   가입·로그인을 마치는 곳이 꺼내 이리로 데려오고, 그 이동의 표시(history state)로 띠를 한 번 띄운다
const returned = ref(!!(window.history.state as Record<string, unknown> | null)?.[RETURNED_STATE])
const GUEST_EXITS = ['/start', '/self-understanding', '/onboarding']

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
// 검사 알약(정13) — 검사를 안 한 회원에게만
const showTestPill = computed(() => authStore.isLoggedIn && myGroups.state.value === 'noSurvey')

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

// 목표를 정한 뒤 갈래(2026-12-30 LHT-072 ①-다 · 정7·14):
//   진로설계 [변경]에서 왔으면 → 정하고 그 화면으로(예전 그대로)
//   진로 여정에서 왔으면 → 정하고 바로 빠른 길(내 진로상황)
//   그 밖 → 그 자리에 두고 알림. 계획이 없으면 '오늘 할 일 만들기', 있으면 바꿔도 계획은 그대로라고 밝히고 '새 목표로 계획 다시 짜기 ›'
const changeOpen = ref(false)
const changePlanJob = ref('')      // 확인 판에 보일 지금 계획의 직업 — 계획이 없으면 ''
const changePlanId = ref<string | null>(null)
const changeTitle = computed(() => {
  const t = selectedJob.value?.title ?? ''
  return `목표를 ${t}${josaRo(t)} 바꿀까요?`
})

async function saveTarget(setFrom: TargetSetFrom): Promise<TargetCareer | null> {
  const job = selectedJob.value
  if (!job) return null
  settingTarget.value = true
  try {
    const { data } = await updateTargetCareer({ refType: 'jobCode', ref: job.jobCode, setFrom })
    if (!data.success) throw new Error('target not saved')
    const next: TargetCareer = { refType: 'jobCode', ref: job.jobCode, title: job.title }
    currentTarget.value = next
    return next
  } catch {
    showToast('목표를 정하지 못했어요. 다시 눌러 주세요.', 3000)
    return null
  } finally {
    settingTarget.value = false
  }
}

function flashDone() {
  targetJustSet.value = true
  setTimeout(() => { targetJustSet.value = false }, 2200)
}

async function handleSetTarget() {
  const job = selectedJob.value
  if (!job || settingTarget.value) return
  let returnTo = sessionStorage.getItem(TARGET_RETURN_KEY)
  const prev = currentTarget.value ? (currentTarget.value.title ?? currentTarget.value.ref) : ''

  if (returnTo === '/career-design') {
    const message = prev ? `목표진로를 '${prev}'에서 '${job.title}'(으)로 바꿀까요?` : '목표진로로 설정하시겠습니까?'
    if (!confirm(message)) return
    if (!await saveTarget('design')) return
    sessionStorage.removeItem(TARGET_RETURN_KEY)
    router.push(returnTo)
    return
  }
  // 여정 표시가 남았는데 이미 진행 중인 계획이 있다 — 여정은 끝났다. 표시를 지우고 일반 갈래로(확인 판 · 계획 그대로 알림)
  if (returnTo === '/main/before' && await activePlanId()) {
    sessionStorage.removeItem(TARGET_RETURN_KEY)
    returnTo = null
  }
  if (returnTo === '/main/before') {
    const next = await saveTarget('journey')
    if (!next) return
    sessionStorage.removeItem(TARGET_RETURN_KEY)
    await startQuickPlan(router, next)
    return
  }

  settingTarget.value = true
  const planId = await activePlanId().finally(() => { settingTarget.value = false })
  changePlanId.value = planId
  changePlanJob.value = planId ? achievementStore.plan?.targetJob ?? '' : ''
  if (planId || prev) { changeOpen.value = true; return }
  await setHere()
}

async function confirmChange() {
  changeOpen.value = false
  await setHere()
}

/** 여정 밖에서 정한다 — 그 자리에 두고 알림 */
async function setHere() {
  const job = selectedJob.value
  if (!job) return
  const setFrom: TargetSetFrom = returned.value ? 'return' : targetSetFromReturn(sessionStorage.getItem(TARGET_RETURN_KEY))
  const next = await saveTarget(setFrom)
  if (!next) return
  flashDone()
  const planId = changePlanId.value
  if (planId) {
    const old = changePlanJob.value
    showToast(`목표를 ${job.title}${josaRo(job.title)} 바꿨어요.`, 6000,
      { label: '새 목표로 계획 다시 짜기 ›', run: () => { router.push(planDetailPath(planId)) } },
      old ? `지금 계획은 ${old} 계획 그대로예요.` : undefined)
    return
  }
  showToast(`${job.title}${josaEulReul(job.title)} 목표로 정했어요`, 6000,
    { label: '오늘 할 일 만들기', run: () => { startQuickPlan(router, next) } },
    '목표는 해 보면서 바꿔도 괜찮아요.')
}

// 직업 상세에서 다른 직업 상세로(관련 직업·비슷한 직업의 전망 칩) — 같은 화면을 다시 쓰므로 onMounted 가 다시 안 돈다.
//   주소의 직업 코드가 바뀌면 그 직업을 새로 읽는다(뒤로 가기로 돌아올 때도). 2026-11-19 관련 직업 링크
watch(() => route.params.jobCode, async (code, prev) => {
  if (typeof code === 'string' && code && code !== prev) {
    returned.value = false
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
onBeforeRouteLeave((to, from) => {
  rememberReturn(from.fullPath)
  if (!authStore.isLoggedIn && GUEST_EXITS.some(p => to.path.startsWith(p))) rememberReturnJob(from.params.jobCode)
})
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
