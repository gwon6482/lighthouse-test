import type { Component, InjectionKey } from 'vue'

// 테스트 셸 전용 도구 막대의 자리(2026-12-30 LHT-093). App.vue 는 이 자리에 받은 컴포넌트가 있으면 그린다.
// 테스트 셸(apps/test/src/main.ts)만 이 자리에 막대를 넣는다(app.provide) — 운영 셸은 넣지 않아 그 코드가 운영 번들에 실리지 않는다.
// 막대 코드는 packages/core/src/qa/ 에 있다. 여기에는 열쇠만 둔다(운영 번들에 들어가는 파일이라 이름표 글자도 두지 않는다)
export const DEV_DOCK_KEY: InjectionKey<Component> = Symbol()
