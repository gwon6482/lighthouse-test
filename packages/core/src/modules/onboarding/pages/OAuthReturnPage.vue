<template>
  <div class="oauth-return">
    <div class="oauth-return__inner">
      <template v-if="!errorMessage">
        <img class="oauth-return__logo" src="/Symbol.svg" width="48" height="57" alt="" />
        <p class="oauth-return__text">로그인 중이에요...</p>
      </template>

      <template v-else>
        <p class="oauth-return__text oauth-return__text--error">{{ errorMessage }}</p>
        <button class="oauth-return__retry" @click="backToAuth">다시 시도하기</button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { linkPendingGuestSurvey } from '@/shared/guest/guestSurvey'
import { dropAfterLogin, takeAfterLogin } from '@/shared/auth/afterLogin'
import { takeReturnJobRoute } from '@/shared/auth/returnJob'
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/shared/stores/auth'
import { useAchievementStore } from '@/shared/stores/achievement'

// 소셜 로그인 복귀 지점.
// API 가 제공자 콜백(카카오·구글)을 처리한 뒤 이 경로로 302 를 보낸다.
//   성공: /onboarding/oauth#token=<JWT>
//   실패: /onboarding/oauth?error=<코드>
//
// ⚠️ 토큰이 쿼리가 아니라 **프래그먼트**로 오는 건 의도된 설계다.
//    프래그먼트는 브라우저가 서버로 보내지 않아 CloudFront 액세스 로그·Referer 에 남지 않는다.
//    (API 쪽 controllers/oauthController.js 참조)

const router = useRouter()
const authStore = useAuthStore()
const achievementStore = useAchievementStore()

const errorMessage = ref('')

// API 가 내려주는 실패 코드 → 사용자 문구.
// 코드를 그대로 보여주면 아무도 못 알아본다.
//
// ⚠️ 문구에 제공자 이름을 박지 않는다. 이 페이지는 어느 제공자로 시작했는지 모르고
//    (API 는 error 코드만 내려준다), 박아두면 구글로 실패했는데 '카카오'라고 뜬다.
//    2026-09-17 에 AuthPage 는 제공자 일반화했지만 이 파일은 빠져 있었다.
const ERROR_TEXT: Record<string, string> = {
  cancelled: '로그인을 취소했어요.',
  invalid_state: '로그인 요청이 만료됐어요. 다시 시도해 주세요.',
  token_failed: '인증에 실패했어요. 잠시 후 다시 시도해 주세요.',
  profile_failed: '계정 정보를 가져오지 못했어요.',
  // 같은 이메일의 이메일가입 계정이 이미 있는 경우.
  // 이메일이 같다고 자동으로 이어붙이지 않는 건 계정 탈취를 막기 위한 의도적 설계다.
  email_taken: '같은 이메일로 가입된 계정이 있어요. 이메일로 로그인해 주세요.',
  // 비활성화된 옛 계정. 이메일 로그인은 막고 있었는데 소셜만 통과하던 구멍을 2026-09-25 에 메웠다.
  inactive: '비활성화된 계정이에요. 문의해 주세요.',
}

// 계정 확인이 연결 문제로 실패했을 때. 토큰은 남아 있어 '다시 시도하기'(로그인 화면 → 로그인 상태면 앱으로)가 이어 준다
const OFFLINE_TEXT = '연결이 불안정해요. 잠시 뒤 다시 시도해 주세요.'

function backToAuth() {
  router.replace('/onboarding/auth')
}

onMounted(async () => {
  const err = new URLSearchParams(window.location.search).get('error')
  if (err) {
    // ⚠️ 이 기기가 이미 로그인돼 있으면 오류를 보이지 않고 앱으로 보낸다(2026-11-17, 가입 흐름 시험 S10).
    //    소셜 가입 직후 브라우저 뒤로 가면 제공자(구글·카카오) 화면이 다시 나오고, 거기서 다시 진행하면 이미 쓴 요청이라
    //    invalid_state 로 돌아온다. 그러면 로그인된 상태인데도 '로그인 요청이 만료됐어요'가 떴다.
    //    이번 시도가 실패했을 뿐 원래 로그인은 살아 있으니 '/' 로 — 진입 가드가 위저드 완료·계획 유무에 맞는 자리로 보낸다.
    //    토큰이 없거나 서버가 거절하면(fetchMe 가 로그아웃함) 지금처럼 제공자 오류 문구.
    //    연결 문제로 확인을 못 하면 제공자 오류 대신 연결 문구 — 로그인이 살아 있을 가능성이 크고, 토큰은 지킨다.
    const me = authStore.token ? await authStore.fetchMe() : 'none'
    if (me === 'ok') {
      router.replace('/')
      return
    }
    errorMessage.value = me === 'offline'
      ? OFFLINE_TEXT
      : ERROR_TEXT[err] ?? '로그인 중 문제가 생겼어요. 다시 시도해 주세요.'
    return
  }

  const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
  if (!token) {
    // 사용자가 이 주소를 직접 열었거나 프래그먼트가 유실된 경우
    errorMessage.value = '로그인 정보를 받지 못했어요. 다시 시도해 주세요.'
    return
  }

  // ⚠️ 토큰을 주소창에서 **즉시** 지운다.
  // 남겨두면 사용자가 URL 을 복사해 공유하거나 히스토리·bfcache 에 그대로 남는다.
  window.history.replaceState(null, '', window.location.pathname)

  authStore.applyToken(token)
  const me = await authStore.fetchMe()
  if (me === 'invalid' || !authStore.isLoggedIn) {
    // 서버가 토큰을 거절했다(fetchMe 가 logout 함)
    errorMessage.value = '로그인 정보가 유효하지 않아요. 다시 시도해 주세요.'
    return
  }
  if (!authStore.user) {
    // 연결 문제로 계정 정보를 못 받았다 — 토큰은 남아 있어 다시 열면 이어진다. 위저드 판정을 하지 않고 멈춘다
    errorMessage.value = OFFLINE_TEXT
    return
  }

  // ⚠️ 소셜 로그인은 콜백에서 **계정이 이미 만들어진다.** 그래서 여기서 곧장 메인으로 보내면
  //    가입 위저드(이름·나이·성별·진로답변 Q1~Q3)를 통째로 건너뛰게 된다 —
  //    제공자가 주는 건 이메일·이름뿐이고 나머지는 비어 있다.
  //    가입을 아직 안 마친 계정이면 위저드로 보낸다. 이후 경로는 이메일 가입과 동일하다.
  if (!authStore.user?.onboarding?.answeredAt) {
    dropAfterLogin()   // 새로 가입하는 사람은 가입·온보딩 흐름을 탄다 — 돌아갈 곳은 지운다
    router.replace({ path: '/onboarding/signup', query: { social: '1' } })
    return
  }

  // 이 기기에서 한 비회원 검사가 있으면 계정에 연결한다(2026-11-09). 기존 회원은 연결한 뒤 지금 단계로 간다(사용자 결정)
  await linkPendingGuestSurvey()

  // 이메일 로그인(AuthPage.handleLogin)과 같은 분기를 쓴다.
  await achievementStore.loadActivePlan()
  // 로그인 화면이 기억해 둔 돌아갈 곳(?next=)이 있으면 그리로 — 없으면 예전처럼
  // 진로백과를 보다 로그인했으면 보던 직업으로(정19) — 꺼내면 지우므로 넘어온 곳(?next=)이 있어도 먼저 꺼낸다
  const backToJob = takeReturnJobRoute()
  router.replace(takeAfterLogin() ?? backToJob ?? (achievementStore.hasActivePlan ? '/career-achievement' : '/main/before'))
})
</script>

<style scoped>
.oauth-return {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100dvh;
  padding: 24px;
}

.oauth-return__inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  text-align: center;
}

.oauth-return__text {
  font-size: 15px;
  color: #555;
}

.oauth-return__text--error {
  color: #d14343;
}

.oauth-return__retry {
  padding: 12px 20px;
  border: 0;
  border-radius: 10px;
  background: #2b6cb0;
  color: #fff;
  font-size: 15px;
  cursor: pointer;
}
</style>
