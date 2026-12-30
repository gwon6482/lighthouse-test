<!-- 홈 '나를 알아보기' 카드(정2·8, 2026-12-30 LHT-072 ①-다) — 계획을 세웠지만 검사를 안 한 사람에게, 오늘 할 일 카드 바로 아래.
     닫으면 그 기기에서 다시 띄우지 않는다. 판정은 진로 여정과 같은 규칙(journeyState 의 card 'test') -->
<template>
  <section v-if="show" class="ah-testcard" aria-label="나를 알아보기">
    <RouterLink to="/self-understanding" class="ah-testcard__link">
      <span class="ah-testcard__chip" aria-hidden="true"><AppIcon name="ui-sparkle" /></span>
      <span class="ah-testcard__body">
        <b class="ah-testcard__title">나를 알아보기</b>
        <span class="ah-testcard__sub">자기이해 검사 약 20분</span>
      </span>
    </RouterLink>
    <button type="button" class="ah-testcard__close" aria-label="나를 알아보기 카드 닫기" @click="close">
      <AppIcon name="ui-close" />
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppIcon from '@/shared/components/AppIcon.vue'
import { useMyJobGroups } from '@/modules/encyclopedia/composables/useMyJobGroups'
import { journeyState } from '@/modules/survey/lib/journey'
import { closeTestCard, isTestCardClosed } from '@/modules/survey/lib/testCard'

const myGroups = useMyJobGroups()
const closed = ref(isTestCardClosed())

// 검사 여부를 모르면(받는 중·못 받음) 띄우지 않는다 — 검사한 사람에게 권유가 잘못 뜨지 않게
const show = computed(() => myGroups.state.value === 'noSurvey' && journeyState({
  hasSurvey: false,
  targetType: null,
  hasLibraryPlan: false,
  hasActivePlan: true,
  testCardDismissed: closed.value,
}).card === 'test')

function close() {
  closeTestCard()
  closed.value = true
}

onMounted(() => { if (!closed.value) myGroups.load() })
</script>

<style scoped lang="scss">
.ah-testcard {
  display: flex;
  align-items: center;
  margin: 12px 20px 0;
  background: #fff;
  border: 1px solid #ececec;
  border-radius: 14px;
}
.ah-testcard__link {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 10px 0 10px 14px;
  color: inherit;
  text-decoration: none;
  border-radius: 14px;
  &:focus-visible { outline: 2px solid #7a5300; outline-offset: 2px; }
}
.ah-testcard__chip {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: #fff8d6;
  color: #7a5300;
  font-size: 16px;
}
.ah-testcard__body { display: flex; flex-direction: column; gap: 2px; }
.ah-testcard__title { font-size: 15px; font-weight: 700; color: #1a1a1a; }
.ah-testcard__sub { font-size: 13px; color: #5f646c; }
.ah-testcard__close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-right: 4px;
  border: 0;
  background: none;
  color: #5f646c;
  font-size: 14px;
  cursor: pointer;
  border-radius: 10px;
  &:focus-visible { outline: 2px solid #7a5300; }
}
</style>
