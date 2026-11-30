<template>
  <!-- 오늘 할 일의 안 끝낸 줄을 누르면 뜨는 작은 메뉴(2026-11-30 LHT-057 '오늘 할 일 하나만 쉬기' ⚑1 — 시안 workspace reviews/2026-11-30-skip-one-task-plan.html 라 ②).
       모양은 끝낸 줄 메뉴(DoneMenuSheet)와 같다. 확인 창을 한 번 더 띄우지 않는다 — '오늘은 쉬어 가기'를 누르면 바로 저장 + 알림(취소 3초).
       숫자 칸에는 연속 달성의 오르는 숫자를 쓰지 않는다(원칙 3) -->
  <Teleport to="body">
    <div v-if="open && menu" class="tms" @click.self="emit('close')" @keydown.esc="emit('close')">
      <div class="tms__sheet" role="dialog" aria-modal="true" aria-labelledby="tms-title">
        <p id="tms-title" class="tms__title">{{ name }}</p>
        <p v-if="sub" class="tms__sub">{{ sub }}</p>
        <!-- 그 일의 시험이 7일 안이면 맨 위 한 줄(하루 쉬기 시트와 같은 글). 다른 일의 시험은 보이지 않는다 -->
        <p v-if="menu.exam" class="tms__dday">
          <template v-if="menu.exam.days === 0"><span>{{ COPY.ddayTitle(menu.exam.name) }} 오늘</span></template>
          <template v-else><b>{{ COPY.ddayBadge(menu.exam.days) }}</b><span>{{ COPY.ddayTitle(menu.exam.name) }}</span></template>
          <small>{{ mdLabel(menu.exam.date) }}</small>
        </p>
        <ul class="tms__list">
          <li>
            <button ref="firstEl" type="button" class="tms__row" @click="emit('primary')">
              <AppIcon :name="primaryIcon" /><span class="tms__label">{{ primaryLabel }}</span>
            </button>
          </li>
          <li>
            <button type="button" class="tms__row tms__row--rest" :disabled="blocked || busy" :aria-busy="busy" @click="emit('rest')">
              <AppIcon name="ui-free" />
              <span class="tms__left">
                <span class="tms__label">{{ REST_COPY.oneMenuRest }}</span>
                <small v-if="!blocked && menu.passed">{{ menu.passed }}</small>
              </span>
              <span class="tms__to" :class="{ 'tms__to--skip': menu.skip || blocked }">
                <b>{{ menu.state === 'used' ? REST_COPY.oneUsed : menu.state === 'dayUsed' ? REST_COPY.dayUsedAll : menu.label }}</b>
                <small v-if="!blocked && menu.sub">{{ menu.sub }}</small>
              </span>
            </button>
          </li>
        </ul>
        <div v-if="blocked" class="tms__adjust">
          <button type="button" @click="emit('adjust')">{{ REST_COPY.adjust }}</button>
        </div>
        <p v-for="n in (blocked ? [] : menu.notes)" :key="n" class="tms__note">{{ n }}</p>
        <div v-if="!blocked" class="tms__nums">
          <div v-if="menu.streak"><span>{{ menu.streak.left }}</span><b>{{ menu.streak.right }}</b></div>
          <div><span>{{ menu.limit.left }}</span><b>{{ menu.limit.right }}</b></div>
        </div>
        <button type="button" class="tms__close" @click="emit('close')">{{ REST_COPY.oneMenuClose }}</button>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from '@/shared/components/AppIcon.vue'
import { COPY } from '@/modules/career-design/lib/examDateRules'
import { mdLabel } from '@/modules/career-design/lib/examDate'
import { REST_COPY } from '../lib/restCopy'
import type { useRestDay } from '../composables/useRestDay'

type Menu = NonNullable<ReturnType<ReturnType<typeof useRestDay>['one']['menuOf']>>
const props = withDefaults(defineProps<{ open: boolean; name: string; sub?: string; primary: 'start' | 'done' | 'resume'; menu: Menu | null; busy?: boolean }>(), { sub: '', busy: false })
const emit = defineEmits<{ primary: []; rest: []; adjust: []; close: [] }>()

const primaryLabel = computed(() => (props.primary === 'done' ? REST_COPY.oneMenuDone : props.primary === 'resume' ? REST_COPY.oneMenuResume : REST_COPY.oneMenuStart))
const primaryIcon = computed(() => (props.primary === 'done' ? 'ui-check' : 'ui-duration'))
const blocked = computed(() => props.menu?.state === 'used' || props.menu?.state === 'dayUsed')

// 열리면 첫 줄에 초점, 닫히면 연 자리로(DoneMenuSheet 와 같게)
const firstEl = ref<HTMLButtonElement | null>(null)
let opener: HTMLElement | null = null
watch(() => props.open, async (v) => {
  if (v) {
    opener = document.activeElement as HTMLElement | null
    await nextTick()
    firstEl.value?.focus()
  } else {
    opener?.focus?.()
    opener = null
  }
})
</script>

<style lang="scss" scoped>
// 작은 회색 글은 하루 쉬기와 같은 #6B6F76(흰 바탕 4.6:1). 경고색을 쓰지 않는다. 누를 자리 44px
.tms {
  position: fixed; inset: 0; z-index: 1000;
  display: flex; align-items: flex-end; justify-content: center;
  background: rgba(0, 0, 0, 0.45);

  &__sheet {
    width: 100%; max-width: 480px;
    padding: 22px 20px calc(20px + env(safe-area-inset-bottom));
    border-radius: 20px 20px 0 0; background: #fff;
  }
  &__title { margin: 0; font-size: 17px; font-weight: 700; color: #111; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  &__sub { margin: 4px 0 0; font-size: 13px; color: #6B6F76; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  &__dday {
    display: flex; align-items: baseline; gap: 8px; margin: 12px 0 0; padding: 9px 12px; border-radius: 12px;
    background: #F6F7F9; font-size: 13px; font-weight: 600; color: #1A1A1A;
    b { flex: none; font-weight: 800; font-variant-numeric: tabular-nums; }
    span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    small { margin-left: auto; flex: none; font-size: 12px; font-weight: 500; color: #6B6F76; white-space: nowrap; }
  }
  &__list { list-style: none; margin: 14px 0 0; padding: 0; border-top: 1px solid #f0f0f0; }
  &__row {
    display: flex; align-items: center; gap: 10px;
    width: 100%; min-height: 52px; padding: 13px 2px;
    border: 0; border-bottom: 1px solid #f0f0f0; background: none;
    font: inherit; font-size: 15px; color: #222; text-align: left; cursor: pointer; outline: none;
    &:focus-visible { background: #F7F7F8; }
    :deep(svg) { flex: none; width: 18px; height: 18px; color: #666; }
    &:disabled { cursor: default; .tms__label { color: #8A8F96; } }
  }
  &__label { font-weight: 600; white-space: nowrap; }
  &__left {
    flex: 1; min-width: 0; display: grid; gap: 1px;
    small { font-size: 11.5px; font-weight: 500; color: #6B6F76; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  }
  &__to {
    flex: none; display: grid; justify-items: end; gap: 1px; max-width: 56%; text-align: right;
    b { font-size: 13px; font-weight: 700; color: #1A1A1A; }
    small { font-size: 11.5px; font-weight: 500; color: #6B6F76; }
    &--skip b { color: #6B6F76; font-weight: 500; }
  }
  &__adjust {
    display: flex; justify-content: flex-end;
    button {
      min-height: 44px; padding: 0 2px; border: 0; background: none;
      font: inherit; font-size: 13px; font-weight: 500; color: #6B6F76; text-decoration: underline; text-underline-offset: 3px; cursor: pointer;
    }
  }
  &__note { margin: 8px 0 0; font-size: 12.5px; line-height: 1.45; color: #6B6F76; word-break: keep-all; }
  &__nums {
    margin: 12px 0 0; padding: 12px 14px; display: grid; gap: 8px; border-radius: 12px; background: #F6F7F9;
    div { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; color: #6B6F76; }
    span { white-space: nowrap; }
    b { color: #1A1A1A; font-weight: 600; white-space: nowrap; }
  }
  &__close {
    width: 100%; min-height: 44px; margin-top: 14px; padding: 13px;
    border: 0; border-radius: 12px; background: #f1f2f4;
    font: inherit; font-size: 14px; color: #555; cursor: pointer;
  }
}
</style>
