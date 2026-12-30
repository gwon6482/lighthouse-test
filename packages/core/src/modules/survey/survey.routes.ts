import type { RouteLocation } from 'vue-router'
import { THEME_COLOR } from '@/shared/router/themeColor'
export default [
  {
    // '/' 는 진입 가드(shared/router/entryGuard)가 늘 상태에 맞는 곳으로 보낸다 — 그려지는 화면이 없다.
    // 예전엔 개발자 워크벤치(HomePage)를 달아 두어 그 코드가 운영 번들에 실렸다. 워크벤치는 테스트 셸 '/dev' 에만 있다(2026-12-30 LHT-093)
    path: '/',
    name: 'Home',
    component: { name: 'EntryRoot', render: () => null },
  },
  // 설계 후 메인은 진로달성(`/career-achievement`)이 담당한다. 과거 `/main`은 플레이스홀더였고
  // 2026-08-07 제거 — 다만 PWA start_url·북마크·기존 히스토리가 남아있을 수 있어 리다이렉트로 존치.
  {
    path: '/main',
    redirect: '/career-achievement',
  },
  {
    // 비회원 검사 홍보 링크(2026-11-09) — app.lighthouse.career/start?c=캠페인 → 검사 시작 안내.
    path: '/start',
    redirect: (to: RouteLocation) => ({ path: '/self-understanding', query: to.query }),
  },
  {
    path: '/main/before',
    name: 'Main Before Design',
    component: () => import('./pages/MainBeforePage.vue'),
  },
  {
    path: '/self-understanding',
    name: 'Self Understanding',
    component: () => import('./pages/SelfUnderstandingMainPage.vue'),
  },
  {
    // 옛 검사 홍보·안내 페이지(intro·guide)는 2026-11-09 삭제 — 밖에 퍼진 옛 주소는 검사 소개로
    path: '/self-understanding/intro',
    redirect: (to: RouteLocation) => ({ path: '/self-understanding', query: to.query }),
  },
  {
    path: '/self-understanding/guide',
    redirect: (to: RouteLocation) => ({ path: '/self-understanding', query: to.query }),
  },
  {
    path: '/self-understanding/select',
    name: 'Self Understanding Select',
    component: () => import('./pages/SelfUnderstandingSelectPage.vue'),
    meta: { noSwReload: true },
  },
  {
    path: '/self-understanding/test',
    name: 'Self Understanding Test',
    component: () => import('./pages/SelfUnderstandingTestPage.vue'),
    meta: { noSwReload: true },
  },
  {
    // 검사 완료 페이지 (SURVEY_FLOW_UPDATE.md 참고)
    path: '/self-understanding/complete',
    name: 'Self Understanding Complete',
    component: () => import('./pages/SelfUnderstandingCompletePage.vue'),
    meta: { noSwReload: true },
  },
  {
    path: '/self-understanding/result/:survey_id',
    name: 'Self Understanding Result',
    component: () => import('./pages/SelfUnderstandingResultPage.vue'),
  },
  {
    // 최초검사(회원가입 온보딩) 전용 결과 페이지 — 추천 직업은 진로백과 이동 대신 개요 팝업
    path: '/self-understanding/onboarding-result/:survey_id',
    name: 'Self Understanding Onboarding Result',
    component: () => import('./pages/OnboardingSurveyResultPage.vue'),
  },
  {
    path: '/mypage',
    name: 'MyPage',
    component: () => import('./pages/MyPage.vue'),
    meta: { swReloadTo: true, showBottomNav: true, themeColor: THEME_COLOR.heroYellow },
  },
]
