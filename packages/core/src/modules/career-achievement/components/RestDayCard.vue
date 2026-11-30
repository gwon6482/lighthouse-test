<template>
  <!-- 쉬어 가는 날의 '오늘 할 일' 카드 안(2026-11-30 #107, 시안 3판 B) — 앱이 한 일을 알려 주는 첫 줄 + 옮긴·건너뛴 줄 + 쉬기 취소.
       쉬라고 권하는 말은 쓰지 않는다(진로상담 고칠 것 4 · 법률 조건) -->
  <div class="rdc">
    <p class="rdc__head"><AppIcon name="ui-free" /> 오늘 할 일은 이렇게 정리해 뒀어요</p>
    <ul v-if="rest.cardLines.value.length" class="rdc__rows">
      <li v-for="l in rest.cardLines.value" :key="l.key" class="rdc__row">
        <span class="rdc__chip" :style="l.chip"><AppIcon :name="l.icon" /></span>
        <span class="rdc__name">{{ l.name }}</span>
        <span class="rdc__to" :class="{ 'rdc__to--skip': l.skip }">{{ l.label }}</span>
      </li>
    </ul>
    <p v-for="n in rest.cardNotes.value" :key="n" class="rdc__note">{{ n }}</p>
    <div class="rdc__undo">
      <button type="button" :disabled="busy" @click="undo">쉬기 취소</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from '@/shared/components/AppIcon.vue'
import { showToast } from '@/shared/composables/useAppToast'
import type { useRestDay } from '../composables/useRestDay'

const props = defineProps<{ rest: ReturnType<typeof useRestDay> }>()
const busy = ref(false)
async function undo() {
  if (busy.value) return
  busy.value = true
  const ok = await props.rest.undoToday().catch(() => false)
  busy.value = false
  // 확인 없이 바로 되돌리되, 되돌린 뒤 짧게 알린다(사용성 QA 7)
  showToast(ok ? '쉬기를 취소했어요' : '쉬기 취소를 저장하지 못했어요. 잠시 뒤 다시 해 주세요')
}
</script>

<style lang="scss" scoped>
.rdc {
  &__head {
    display: flex; align-items: center; gap: 8px; margin: 0; padding: 14px; border-radius: 12px;
    background: #F6F7F9; font-size: 14px; font-weight: 600; color: #6B6F76;
    .app-icon { font-size: 20px; }
  }
  &__rows { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 2px; }
  &__row { display: flex; align-items: center; gap: 10px; padding: 6px 4px; }
  &__chip { flex: 0 0 28px; height: 28px; display: grid; place-items: center; border-radius: 8px; font-size: 15px; opacity: 0.6; }
  &__name { flex: 1; min-width: 0; font-size: 14px; font-weight: 500; color: #6B6F76; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  &__to { flex: none; font-size: 12px; font-weight: 600; color: #1A1A1A; &--skip { color: #6B6F76; font-weight: 500; } }
  &__note { margin: 6px 4px 0; font-size: 12.5px; line-height: 1.45; color: #6B6F76; word-break: keep-all; }
  &__undo {
    display: flex; justify-content: center; margin-top: 4px;
    button {
      min-height: 44px; padding: 0 12px; border: 0; background: none;
      font: inherit; font-size: 13px; font-weight: 500; color: #6B6F76; text-decoration: underline; text-underline-offset: 3px; cursor: pointer;
      &:disabled { opacity: 0.5; cursor: default; }
    }
  }
}
</style>
