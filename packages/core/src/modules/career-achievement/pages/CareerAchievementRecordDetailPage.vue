<template>
  <!-- 기록 상세(2026-11-30 로그 개편 #98 — 시안 workspace reviews/2026-11-28-log-page.html ③④, 정할 것 4·5·6).
       주소 /career-achievement/records/<날짜>/<종류>/<번호>. 이름·분류는 기록에 저장된 값이 먼저(계획에서 바꾸거나 지워도 열린다) -->
  <div class="rd">
    <header class="rd-bar">
      <button type="button" class="rd-bar__back" aria-label="뒤로" @click="goBack"><AppIcon name="ui-back" /></button>
      <h1 class="rd-bar__title">기록</h1>
      <span />
    </header>

    <div v-if="loading" class="ah__loading">불러오는 중...</div>

    <div v-else-if="!entry" class="rd-missing">
      <p>기록을 찾을 수 없어요.</p>
      <RouterLink to="/career-achievement/records" class="rd-btn rd-btn--ghost">로그로</RouterLink>
    </div>

    <div v-else class="rd-body">
      <section class="rd-card">
        <span class="rd-chip" :style="chip.style">{{ chip.label }}</span>
        <h2 class="rd-card__name">{{ cardName(entry) }}</h2>
        <span class="rd-card__when">{{ whenLine }}</span>
        <dl class="rd-stats" :class="{ 'rd-stats--two': isFree }">
          <div><dt>집중한 시간</dt><dd>{{ entry.elapsedSec ? recordTimeText(entry.elapsedSec) : '—' }}</dd></div>
          <div v-if="isFree"><dt>목표</dt><dd>{{ entry.duration ? `${entry.duration}분` : '—' }}</dd></div>
          <div v-else><dt>계획</dt><dd>{{ entry.duration ? `${entry.duration}분` : '—' }}</dd></div>
          <div v-if="!isFree"><dt>체감난이도</dt><dd>{{ DIFF_LABELS[entry.difficulty] }}</dd></div>
        </dl>
      </section>

      <section v-if="isFree" class="rd-sec">
        <h3 class="rd-sec__title">이어지는 프로젝트</h3>
        <p v-if="freeProject" class="rd-sec__text">{{ freeProject }}</p>
        <p v-else class="rd-sec__text rd-sec__text--none">고르지 않았어요</p>
      </section>

      <section v-if="text.done.length" class="rd-sec">
        <h3 class="rd-sec__title">한 일</h3>
        <ul class="rd-done">
          <li v-for="(t, i) in text.done" :key="i"><AppIcon name="ui-check" /><span>{{ t }}</span></li>
        </ul>
      </section>

      <section v-if="text.memo" class="rd-sec">
        <h3 class="rd-sec__title">메모</h3>
        <p class="rd-sec__text rd-sec__text--memo">{{ text.memo }}</p>
      </section>

      <section v-if="entry.photoUrl" class="rd-sec">
        <h3 class="rd-sec__title">사진</h3>
        <button type="button" class="rd-photo" aria-label="사진 크게 보기" @click="photoOpen = true">
          <img :src="entry.photoUrl" alt="인증사진" loading="lazy">
        </button>
      </section>

      <button type="button" class="rd-btn rd-btn--ghost" @click="edit">고치기</button>
      <button type="button" class="rd-delete" @click="askOpen = true">기록 지우기</button>
    </div>

    <!-- 사진 크게(확대·넘기기는 하지 않음 — 시안 '하지 않는 것') -->
    <Teleport to="body">
      <div v-if="photoOpen && entry?.photoUrl" class="rd-viewer" role="dialog" aria-modal="true" aria-label="사진" @click="photoOpen = false" @keydown.esc="photoOpen = false">
        <img :src="entry.photoUrl" alt="인증사진">
        <button ref="viewerClose" type="button" class="rd-viewer__close" aria-label="닫기" @click.stop="photoOpen = false"><AppIcon name="ui-close" /></button>
      </div>
    </Teleport>

    <!-- 지우기 = 홈 '완료 취소'와 같은 동작(정할 것 5). 바로 집중은 완료가 아니다(정할 것 6).
         되돌릴 수 없어 '지우기'는 빨강(danger, 2026-11-30 QA ③ — 로드맵 '프로젝트 빼기'와 같게). 홈 '완료 취소'는 노랑 그대로 -->
    <ConfirmSheet
      v-model="askOpen" title="이 기록을 지울까요?" :message="deleteMessage"
      confirm-label="지우기" cancel-label="그대로 두기" danger @confirm="remove"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/shared/components/AppIcon.vue'
import ConfirmSheet from '@/shared/components/ConfirmSheet.vue'
import { useAchievementStore } from '@/shared/stores/achievement'
import { showToast } from '@/shared/composables/useAppToast'
import { weekOfDate } from '@/modules/career-design/composables/usePlanTimeline'
import { useAchievementEntries } from '../composables/useAchievementEntries'
import { useAchievement } from '../composables/useAchievement'
import { useCurriculumTexts } from '../composables/useRecordText'
import { useRecordUndo } from '../composables/useRecordUndo'
import { parseDateKey } from '../composables/useWeeklySchedule'
import { CATEGORY_META } from '../lib/planBoard'
import { ROUTINE_COLOR, ROUTINE_TINT } from '../composables/usePlanBoard'
import { cardName, FREE_LABEL } from '../lib/focusLog'
import { asFocusItemType } from '../lib/focusSession'
import { dayTitle, monthOf, recordTimeText } from '../lib/recordLog'

const route = useRoute()
const router = useRouter()
const store = useAchievementStore()
const { getEntry, entries } = useAchievementEntries()
const { isProjectDone, isRoutineDone } = useAchievement()
const { textOf } = useCurriculumTexts()
const { removeRecord } = useRecordUndo()

const loading = ref(true)
const date = computed(() => String(route.params.date ?? ''))
const type = computed(() => asFocusItemType(route.params.type))
const id = computed(() => String(route.params.id ?? ''))
const isFree = computed(() => type.value === 'free')
const entry = computed(() => { void entries.value; return getEntry(date.value, type.value, id.value) })
const text = computed(() => (entry.value ? textOf(entry.value) : { done: [], memo: '' }))

const DIFF_LABELS = ['', '아주 쉬움', '쉬움', '보통', '어려움', '아주 어려움']

const chip = computed(() => {
  const e = entry.value
  if (!e || e.itemType === 'free') return { label: FREE_LABEL, style: { color: '#555', background: '#EEEEEE' } }
  if (e.itemType === 'routine') return { label: '루틴', style: { color: ROUTINE_COLOR, background: ROUTINE_TINT } }
  const m = e.itemCategory ? CATEGORY_META[e.itemCategory] : null
  return m
    ? { label: m.label, style: { color: m.color, background: `color-mix(in srgb, ${m.color} 12%, white)` } }
    : { label: '프로젝트', style: { color: '#555', background: '#EEEEEE' } }
})
// '11월 24일 (화) · 1주차' — 주차는 계획 주차(계획 시작일·시작 요일 기준, 홈·주간결산과 같은 셈). 바로 집중은 날짜만
const whenLine = computed(() => {
  const pl = store.plan
  const d = parseDateKey(date.value)
  const wk = !isFree.value && pl && d ? weekOfDate(pl.startDate, d, pl.reviewDay) : null
  return wk ? `${dayTitle(date.value)} · ${wk}주차` : dayTitle(date.value)
})
const freeProject = computed(() => {
  const pid = entry.value?.projectId
  return pid ? store.plan?.projects.find((p) => p.id === pid)?.name ?? '' : ''
})

const done = computed(() => (type.value === 'project' ? isProjectDone(id.value, date.value) : type.value === 'routine' ? isRoutineDone(id.value, date.value) : false))
const deleteMessage = computed(() => {
  if (isFree.value) return '완료와는 상관없어요.'
  const [, m, d] = date.value.split('-').map(Number)
  const lost = entry.value?.photoUrl ? '적은 내용과 사진은' : '적은 내용은'
  return done.value ? `${m}월 ${d}일의 완료도 함께 취소돼요. ${lost} 되돌릴 수 없어요.` : `${lost} 되돌릴 수 없어요.`
})

const photoOpen = ref(false)
const viewerClose = ref<HTMLButtonElement | null>(null)
watch(photoOpen, async (v) => { if (v) { await nextTick(); viewerClose.value?.focus() } })

const askOpen = ref(false)
function goBack() {
  if (window.history.state?.back) router.back()
  else router.replace({ path: '/career-achievement/records', query: { month: monthOf(date.value) } })
}
function edit() {
  const e = entry.value
  if (!e) return
  router.push({ path: `/career-achievement/complete/${e.itemType}/${encodeURIComponent(e.itemId)}`, query: { date: e.date, edit: '1' } })
}
let removing = false
async function remove() {
  if (removing || !entry.value) return
  removing = true
  try {
    await removeRecord(date.value, type.value, id.value)
    showToast('기록을 지웠어요')
    router.replace({ path: '/career-achievement/records', query: { month: monthOf(date.value) } })
  } finally {
    removing = false
  }
}

onMounted(async () => {
  try { await store.loadActivePlan() } finally { loading.value = false }
})
</script>

<style lang="scss" scoped>
.rd {
  min-height: 100vh; background: #F5F5F5; color: #1A1A1A; word-break: keep-all;
  padding-bottom: max(24px, env(safe-area-inset-bottom));
}
.rd-bar {
  position: sticky; top: 0; z-index: 10;
  display: grid; grid-template-columns: 44px 1fr 44px; align-items: center;
  min-height: 52px; padding: env(safe-area-inset-top) 4px 0; background: #fff; border-bottom: 1px solid #EAEAEA;
  &__back { width: 44px; height: 44px; display: grid; place-items: center; border: 0; background: none; font-size: 20px; color: #444; cursor: pointer; }
  &__title { margin: 0; text-align: center; font-size: 15px; font-weight: 700; }
}
.rd-body { display: grid; gap: 10px; padding: 12px 16px 16px; }
.rd-card { display: grid; gap: 8px; padding: 16px; border-radius: 16px; background: #fff;
  &__name { margin: 0; font-size: 19px; font-weight: 800; line-height: 1.3; overflow-wrap: anywhere; }
  &__when { font-size: 13px; color: #6E6E6E; }
}
.rd-chip { justify-self: start; padding: 2px 9px; border-radius: 99px; font-size: 12px; font-weight: 700; }
.rd-stats {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 2px 0 0; padding-top: 10px; border-top: 1px solid #EAEAEA;
  &--two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  div { display: grid; gap: 2px; min-width: 0; }
  div + div { padding-left: 10px; border-left: 1px solid #EAEAEA; }
  dt { font-size: 11.5px; color: #6E6E6E; }
  dd { margin: 0; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
}
.rd-sec { display: grid; gap: 8px; padding: 14px 16px; border-radius: 16px; background: #fff;
  &__title { margin: 0; font-size: 13px; font-weight: 700; color: #6E6E6E; }
  &__text { margin: 0; font-size: 14px; line-height: 1.55; overflow-wrap: anywhere;
    &--none { color: #737373; }
    &--memo { white-space: pre-line; } }
}
.rd-done { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px;
  li { display: grid; grid-template-columns: 18px 1fr; gap: 8px; align-items: start; font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
  .app-icon { font-size: 18px; color: #1DB95A; margin-top: 1px; }
}
.rd-photo { display: block; width: 100%; padding: 0; border: 0; border-radius: 12px; overflow: hidden; background: #EEE; cursor: zoom-in;
  img { display: block; width: 100%; max-height: 360px; object-fit: cover; } }
.rd-btn {
  display: grid; place-items: center; height: 48px; border-radius: 14px; font: inherit; font-size: 15px; font-weight: 700; text-decoration: none; cursor: pointer;
  &--ghost { background: #fff; border: 1px solid #DADADA; color: #1A1A1A; }
}
.rd-delete { min-height: 44px; border: 0; background: none; font: inherit; font-size: 14px; font-weight: 700; color: #B93A26; cursor: pointer; }
.rd-missing { display: grid; justify-items: center; gap: 16px; padding: 80px 16px; color: #6E6E6E;
  .rd-btn { padding: 0 24px; } }
.rd-viewer {
  position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px; background: rgba(0, 0, 0, 0.9);
  img { max-width: 100%; max-height: 100%; object-fit: contain; }
  &__close { position: absolute; top: max(12px, env(safe-area-inset-top)); right: 12px; width: 44px; height: 44px; display: grid; place-items: center;
    border: 0; border-radius: 50%; background: rgba(255, 255, 255, 0.16); color: #fff; font-size: 20px; cursor: pointer; }
}
</style>
