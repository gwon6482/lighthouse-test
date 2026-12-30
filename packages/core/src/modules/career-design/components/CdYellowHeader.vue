<template>
  <div class="cd-yellow-header" :style="{ background: color ?? '#FFC700' }">
    <button type="button" class="cd-yellow-header__back" aria-label="뒤로" :style="{ color: textColor }" @click="onBackClick"><AppIcon name="ui-back" /></button>
    <div class="cd-yellow-header__text">
      <h1 class="cd-yellow-header__title" :style="{ color: textColor }">{{ title }}</h1>
      <p v-if="subtitle" class="cd-yellow-header__subtitle" :style="{ color: subtitleColor }">{{ subtitle }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/shared/components/AppIcon.vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { safeBack } from '@/shared/utils/navigation'
import { useCareerDesign } from '../composables/useCareerDesign'

const props = defineProps<{
  title: string; subtitle?: string; color?: string; backTo?: string
  /** backTo 없이 온 곳으로 돌아갈 때, 앞 기록이 없으면(새로고침·바로 열기) 갈 곳. 기본 '/' */
  backFallback?: string
  /** 진로계획 수정 중 — 꺾쇠는 이전 단계가 아니라 '수정 취소'(확인 후 아무것도 저장하지 않고 마이페이지로). 이전 단계는 하단 '이전으로' */
  cancelEdit?: boolean
}>()
const router = useRouter()
const { resetDraftPlan } = useCareerDesign()

function onBackClick() {
  if (props.cancelEdit) {
    if (!confirm('수정한 내용을 모두 취소하고 마이페이지로 돌아갈까요?')) return
    resetDraftPlan() // 수정 중엔 서버에 아직 아무것도 보내지 않았다(useCareerDesign.holdSync) — 들고 있던 것만 버린다
    router.push('/mypage')
    return
  }
  if (props.backTo) router.push(props.backTo)
  else safeBack(router, props.backFallback ?? '/')
}

const isYellow = computed(() => !props.color || props.color === '#FFC700')
const textColor = computed(() => isYellow.value ? '#222' : '#fff')
const subtitleColor = computed(() => isYellow.value ? '#555' : 'rgba(255,255,255,0.75)')
</script>

<style lang="scss">
.cd-yellow-header {
  padding: 20px 20px 24px;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  transition: background 0.2s;

  &__back {
    background: none;
    border: none;
    font-size: 28px;
    cursor: pointer;
    padding: 0;
    line-height: 1;
    flex-shrink: 0;
    margin-top: 2px;
  }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__title {
    font-size: 22px;
    font-weight: 700;
  }

  &__subtitle {
    font-size: 13px;
    line-height: 1.4;
  }
}
</style>
