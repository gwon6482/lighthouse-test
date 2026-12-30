/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

// 테스트 셸(apps/test — test.lighthouse.career)로 빌드할 때만 true. 운영 셸(apps/app)은 false 라 테스트 날짜 같은 개발 기능이 빠진다.
// 값은 두 셸의 vite.config.ts `define` 과 vitest.config.ts 가 넣는다(2026-12-30 LHT-093)
declare const __LH_TEST_SHELL__: boolean
