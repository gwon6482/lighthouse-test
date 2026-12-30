<script setup lang="ts">
import { RouterView } from 'vue-router'
import { inject, onMounted, watch } from 'vue'
import { useAuthStore } from '@/shared/stores/auth'
import { useAchievementStore } from '@/shared/stores/achievement'
import { useHardwareBack } from '@/shared/composables/useHardwareBack'
import BottomNav from '@/shared/components/BottomNav.vue'
import AppIcon from '@/shared/components/AppIcon.vue'
import { appToast, appToastAction, appToastSub, runToastAction } from '@/shared/composables/useAppToast'
import { DEV_DOCK_KEY } from '@/shared/qaSlot'

const authStore = useAuthStore()
const achievementStore = useAchievementStore()
// 테스트 셸만 넣는 도구 막대(shared/qaSlot) — 운영 셸에서는 null
const devDock = inject(DEV_DOCK_KEY, null)

// 안드로이드 하드웨어 백버튼 전역 처리 (R4)
const { showExitToast } = useHardwareBack()

onMounted(async () => {
  if (authStore.token) {
    await authStore.fetchMe()
    if (authStore.user) achievementStore.loadActivePlan()
  }
})

// 로그인 상태 변화에 따라 active plan 로드/리셋
watch(() => authStore.user, (u) => {
  if (u) achievementStore.loadActivePlan()
  else achievementStore.reset()
})
</script>

<template>
  <RouterView />
  <BottomNav />
  <component :is="devDock" v-if="devDock" />

  <!-- 하드웨어 백버튼: 루트에서 한 번 더 누르면 종료 안내 (R4) -->
  <Transition name="exit-toast">
    <div v-if="showExitToast" class="exit-toast" role="status">
      한 번 더 누르면 종료됩니다
    </div>
  </Transition>

  <!-- 잠깐 알림(useAppToast) — 앱 종료 안내와 같은 모양·자리. 화면 읽기 프로그램에도 읽힌다(role=status) -->
  <Transition name="exit-toast">
    <div v-if="appToast && !showExitToast" :key="appToast" class="exit-toast app-toast" :class="{ 'app-toast--action': appToastAction, 'app-toast--two': appToastSub }" role="status">
      <AppIcon name="ui-check" :size="15" />
      <span v-if="appToastSub" class="app-toast__text">{{ appToast }}<small>{{ appToastSub }}</small></span>
      <template v-else>{{ appToast }}</template>
      <button v-if="appToastAction" type="button" class="app-toast__action" @click="runToastAction">{{ appToastAction.label }}</button>
    </div>
  </Transition>
</template>

<style lang="scss">
.exit-toast {
  position: fixed;
  left: 50%;
  bottom: calc(88px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  z-index: 9999;
  padding: 10px 18px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.82);
  color: #fff;
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  pointer-events: none;
}

.app-toast {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
// 버튼이 있는 알림(2026-11-26 '되돌렸어요 · 다시 완료') — 이것만 누를 수 있다
.app-toast--action {
  pointer-events: auto;
  padding-right: 6px;
}
// 두 줄 알림(2026-12-30) — 화면 폭 안에서 줄을 바꾼다. 버튼이 길면 아래 줄 오른쪽으로
.app-toast--two {
  flex-wrap: wrap;
  width: max-content;
  max-width: calc(100vw - 32px);
  padding: 11px 14px;
  border-radius: 14px;
  white-space: normal;
  box-sizing: border-box;
}
.app-toast__text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  flex: 1 1 12em;
  min-width: 0;
  font-weight: 600;
  word-break: keep-all;
  small { font-size: 12px; font-weight: 500; color: rgba(255, 255, 255, 0.78); }
}
.app-toast--two .app-toast__action { margin-left: auto; }
.app-toast__action {
  margin-left: 6px;
  padding: 6px 12px;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  color: #FFD84D;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.exit-toast-enter-active,
.exit-toast-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.exit-toast-enter-from,
.exit-toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(8px);
}
</style>
