import { AREA_COLOR } from '@/modules/survey/surveyIcons'
import { saveGuestSurvey } from '@/shared/guest/guestSurvey'
/**
 * useSurvey Composable
 *
 * 설문 조사 기능을 관리하는 Composable
 * - 설문 데이터 로드 및 상태 관리
 * - 사용자 답변 수집 및 관리
 * - 페이지 네비게이션 (이전/다음)
 * - 진행률 계산
 * - 답변 완료 여부 검증
 * - 설문 제출
 *
 * 싱글톤 패턴으로 구현되어 상태가 전역적으로 공유됨
 */
import { ref, computed, reactive, watch, onMounted } from 'vue'
import { fetchSurveyForm, submitSurveyResponse } from '../survey.api'
import { SURVEY_ERROR, isSurveyIdTaken, submittedIdOf } from '../lib/surveySubmit'
import { SURVEY_ID_KEY, SURVEY_PROGRESS_KEYS, onAccountChange } from '@/shared/auth/accountScope'
import type { SurveyFormResponse, SurveyAnswers, T3Answers, SurveyQuestion, PageInfo, PartIntroData } from '../types/survey'

// ============================================================
// 진행상황 로컬 저장 (새로고침/HMR 후 자동 복원)
// - progress: answers · currentPageIndex · scaleType
// - form: surveyData · surveyId (설문 구조/문항 순서)
//   ※ 서버가 매 요청마다 문항 순서를 랜덤화하므로, 진행 중에는 캐시된 구조를 재사용해야
//     페이지 위치·답변이 어긋나지 않는다. 제출/초기화 시 캐시를 비워 다음엔 새로 받는다.
// ============================================================
// 키 이름은 shared/auth/accountScope 가 함께 쓴다(계정이 바뀌면 지운다)
const [STORAGE_KEY, FORM_KEY] = SURVEY_PROGRESS_KEYS

interface PersistedProgress {
  answers?: Partial<SurveyAnswers>
  currentPageIndex?: number
  scaleType?: 2 | 5 | 10
}

interface PersistedForm {
  surveyId?: string
  surveyData?: SurveyFormResponse | null
}

function defaultAnswers(): SurveyAnswers {
  return {
    T1: {},
    T21: {},
    T22: { checked: [] },
    T23: { priority_1: '', priority_2: '', priority_3: '', no_priority: [] },
    T3: { T3_PHY: 0, T3_PEO: 0, T3_COM: 0, T3_RES: 0, T3_STR: 0, T3_FLX: 0 },
  }
}

function loadPersisted(): PersistedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function loadPersistedForm(): PersistedForm {
  try {
    const raw = localStorage.getItem(FORM_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

// 저장된 답변을 기본 형태에 병합 (구/부분 데이터 방어)
function mergeAnswers(saved?: Partial<SurveyAnswers>): SurveyAnswers {
  const base = defaultAnswers()
  if (!saved) return base
  return {
    T1: { ...base.T1, ...saved.T1 },
    T21: { ...base.T21, ...saved.T21 },
    T22: { ...base.T22, ...saved.T22 },
    T23: { ...base.T23, ...saved.T23 },
    T3: { ...base.T3, ...saved.T3 },
  }
}

const persisted = loadPersisted()
const persistedForm = loadPersistedForm()

// 모듈 레벨에서 상태 정의 (모든 인스턴스가 공유)
// 캐시된 설문 구조가 있으면 복원 → onMounted 에서 재요청(재랜덤화) 스킵
const surveyId = ref<string>(persistedForm.surveyId ?? '')
const surveyData = ref<SurveyFormResponse | null>(persistedForm.surveyData ?? null)
const isLoading = ref(false)
const error = ref<string | null>(null)
const scaleType = ref<2 | 5 | 10>(persisted.scaleType ?? 5) // 확장용: 2지선다, 5지선다, 10지선다

// 답변 저장 (저장된 진행상황이 있으면 복원)
const answers = reactive<SurveyAnswers>(mergeAnswers(persisted.answers))

// 현재 페이지 인덱스 (저장된 위치 복원, loadSurvey 에서 범위 클램프)
const currentPageIndex = ref(persisted.currentPageIndex ?? 0)

// 상태 변경 시마다 로컬에 저장 / 완료 시 정리
function persistProgress() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ answers, currentPageIndex: currentPageIndex.value, scaleType: scaleType.value }),
    )
  } catch { /* quota */ }
}
function persistForm() {
  try {
    localStorage.setItem(FORM_KEY, JSON.stringify({ surveyId: surveyId.value, surveyData: surveyData.value }))
  } catch { /* quota */ }
}
function clearPersistedProgress() {
  try {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(FORM_KEY)
  } catch { /* noop */ }
}
// 방금 낸 검사 번호(완료 화면의 '결과 보고서 보기'가 쓴다). 새로고침 뒤에는 탭에 둔 번호를 쓴다(submittedSurveyId)
const lastSubmittedId = ref('')
// 이 탭에서 검사를 냈는가 — 다음에 검사 화면에 들어오면 새로 시작한다(lib/surveySubmit.ts '이어 하기와 새로 하기')
let finished = false

// 검사 전체 초기화 — 답변·진행위치·저장본 리셋 (답변방식 변경 등)
function resetSurvey() {
  const def = defaultAnswers()
  answers.T1 = def.T1
  answers.T21 = def.T21
  answers.T22 = def.T22
  answers.T23 = def.T23
  answers.T3 = def.T3
  currentPageIndex.value = 0
  clearPersistedProgress()
}
// 새 검사로 — 답·쪽·저장본에 더해 폼(번호·문항 순서)도 버린다. 다음 화면이 폼을 새로 받는다
function clearSurveyState() {
  resetSurvey()
  surveyData.value = null
  surveyId.value = ''
  error.value = null
}
/** 검사를 낸 뒤 다시 검사 화면에 들어왔으면 새로 시작한다. 쓰다 만 검사(이어 하기)는 건드리지 않는다. 새로 시작했으면 true */
function startNewIfFinished(): boolean {
  if (!finished) return false
  finished = false
  clearSurveyState()
  return true
}
// 계정이 바뀌면(로그인·로그아웃·가입) 쓰다 만 검사와 방금 낸 번호를 비운다 — 앞 사람의 답이 다음 사람에게 보이지 않게.
// 비회원 검사 → 가입으로 잇는 열람 키(lh_guest_survey)는 여기서 지우지 않는다(가입 뒤 linkPendingGuestSurvey 가 쓴다)
onAccountChange(() => {
  finished = false
  lastSubmittedId.value = ''
  clearSurveyState()
})

watch(answers, persistProgress, { deep: true })
watch(currentPageIndex, persistProgress)
watch(scaleType, persistProgress)

export function useSurvey() {
  // 모든 페이지 목록 생성
  const allPages = computed<PageInfo[]>(() => {
    if (!surveyData.value) return []

    const pages: PageInfo[] = []

    // 파트별 인트로 데이터 (하드코딩, SURVEY_FLOW_UPDATE.md 참고)
    // 문항 수: T1=43, T21=61, T22=33, T23=9, T3=6개 항목
    // ⚠️ 이 숫자는 하드코딩이다. 문항을 DB 에서 더하거나 빼면 여기도 같이 고쳐야 한다.
    //    T23 은 2026-09-26 에 13→9 로 줄었다(고용24 가치관 체계 개편 반영).
    const partIntros: Record<string, PartIntroData> = {
      T1: {
        partLabel: '파트 1',
        title: '성격 & 기질',
        description: '적성을 파악하는 기본 요소',
        color: AREA_COLOR.personality,
        questionCount: '43문항',
        estimatedMinutes: 5,
        highlights: [
          '외향성·기발함·성실성·우호성·자극 추구·위험 회피·사회적 민감성·자율성·연대감의 9가지 요소를 측정해요.',
          '진로 추천을 넘어, 나를 이해하는 데 중요한 기준이 돼요.',
          '정답은 없어요. 지금 내 모습 그대로 솔직하게 답해 주세요.',
        ],
      },
      T21: {
        partLabel: '파트 2',
        title: '좋아하는 일',
        description: '라이트하우스 검사의 핵심',
        color: AREA_COLOR.likes,
        questionCount: '총 103문항',  // T21(61) + T22(33) + T23(9)
        estimatedMinutes: 10,
        highlights: [
          '좋아하는 일이란, 흥미 있는 분야에서 잘하는 것(재능)을 하며 중요하게 여기는 가치(가치관)를 좇는 일이에요.',
          '재능·흥미·가치관, 3가지 영역으로 나눠 검사해요.',
          '재능 검사는 다중 지능 검사를 바탕으로 만들었어요. 시간이 조금 걸리지만 분명 도움이 될 거예요.',
        ],
      },
      T3: {
        partLabel: '파트 3',
        title: '업무 환경',
        description: '나의 진로 리스크를 미리 파악하는 검사',
        color: AREA_COLOR.environment,
        questionCount: '6개 항목',
        // estimatedMinutes 없음 — T3는 예상 시간 미표시
        highlights: [
          '좋아하는 일을 해도 직업 환경의 리스크를 미리 파악 못 하면 적응하지 못하는 경우가 생겨.',
          '라이트하우스는 이 검사를 통해 너의 진로 리스크를 먼저 파악하고, 진로 추천에 반영해.',
        ],
      },
    }

    for (const part of surveyData.value.survey) {
      const partName = part.survey_part

      // T1, T21, T3 파트 시작 전 인트로 페이지 삽입
      if (partIntros[partName]) {
        pages.push({
          part: partName,
          pageKey: 'intro',
          pageNumber: 0,
          type: 'partIntro',
          introData: partIntros[partName],
        })
      }

      if (partName === 'T1' || partName === 'T21') {
        // 페이지별 질문
        const pageKeys = Object.keys(part).filter((k) => k.startsWith('page_'))
        pageKeys.sort((a, b) => {
          const numA = parseInt(a.split('_').pop() || '0')
          const numB = parseInt(b.split('_').pop() || '0')
          return numA - numB
        })

        for (const pageKey of pageKeys) {
          const pageNum = parseInt(pageKey.split('_').pop() || '0')
          pages.push({
            part: partName,
            pageKey,
            pageNumber: pageNum,
            questions: part[pageKey] as SurveyQuestion[],
            type: 'scale',
          })
        }
      } else if (partName === 'T22') {
        pages.push({
          part: partName,
          pageKey: 'items',
          pageNumber: 1,
          items: part.items,
          type: 'multiSelect',
        })
      } else if (partName === 'T23') {
        pages.push({
          part: partName,
          pageKey: 'items',
          pageNumber: 1,
          items: part.items,
          type: 'priority',
        })
      } else if (partName === 'T3') {
        pages.push({
          part: partName,
          pageKey: 'items',
          pageNumber: 1,
          items: part.items,
          type: 'threeChoice',
        })
      }
    }

    return pages
  })

  // ScaleQuestion 2, 5, 10 값 선택
  function setScaleType(type: 2 | 5 | 10) {
    scaleType.value = type
  }

  // 현재 페이지 정보
  const currentPage = computed(() => allPages.value[currentPageIndex.value] || null)

  // 총 페이지 수
  const totalPages = computed(() => allPages.value.length)

  // 현재 파트 정보
  const currentPartInfo = computed(() => {
    const page = currentPage.value
    if (!page) return null

    const partLabels: Record<string, { number: number; name: string }> = {
      T1: { number: 1, name: '성격' },
      T21: { number: 2, name: '재능' },
      T22: { number: 2, name: '흥미' },
      T23: { number: 2, name: '가치관' },
      T3: { number: 3, name: '업무환경' },
    }

    return partLabels[page.part] || null
  })

  // 현재 파트 내 페이지 정보
  const currentPartPageInfo = computed(() => {
    const page = currentPage.value
    if (!page) return null

    // partIntro 페이지는 카운트에서 제외 (헤더 진행 표시가 0/N 이 되는 것 방지)
    const partPages = allPages.value.filter((p) => p.part === page.part && p.type !== 'partIntro')
    const currentIndexInPart = partPages.findIndex((p) => p.pageKey === page.pageKey)

    return {
      current: currentIndexInPart + 1,
      total: partPages.length,
    }
  })

  // 파트 표지(partIntro)인지 — 표지에서는 페이지 수·진행률을 보여주지 않는다
  const isPartIntro = computed(() => currentPage.value?.type === 'partIntro')

  // 문항 페이지 수 / 지금까지 지나온 문항 페이지 수 — 표지는 세지 않는다
  const totalQuestionPages = computed(() => allPages.value.filter((p) => p.type !== 'partIntro').length)
  const questionPageNumber = computed(
    () => allPages.value.slice(0, currentPageIndex.value + 1).filter((p) => p.type !== 'partIntro').length,
  )

  // 진행률 (%) — 표지에서는 직전 문항 페이지까지의 진행률에 머문다
  const progress = computed(() => {
    if (totalQuestionPages.value === 0) return 0
    return Math.round((questionPageNumber.value / totalQuestionPages.value) * 100)
  })

  // 이전/다음 가능 여부
  const canGoPrev = computed(() => currentPageIndex.value > 0)
  const canGoNext = computed(() => currentPageIndex.value < totalPages.value - 1)
  const isLastPage = computed(() => currentPageIndex.value === totalPages.value - 1)

  // 설문지 로드
  async function loadSurvey() {
    isLoading.value = true
    error.value = null

    try {
      const { data, status } = await fetchSurveyForm()
      if (status === 200) {
        surveyData.value = data
        surveyId.value = data.survey_id
        // 새로 받은 설문 구조(문항 순서) 캐시 → 새로고침 시 동일 순서 재사용
        persistForm()
        // 저장된 진행 위치가 페이지 범위를 벗어나면 클램프 (복원값 유지, 없으면 0)
        const lastIndex = allPages.value.length - 1
        if (currentPageIndex.value > lastIndex) currentPageIndex.value = lastIndex < 0 ? 0 : lastIndex
        else if (currentPageIndex.value < 0) currentPageIndex.value = 0
      } else {
        throw new Error(SURVEY_ERROR.load)
      }
    } catch {
      error.value = SURVEY_ERROR.load
    } finally {
      isLoading.value = false
    }
  }

  // 답변 저장 함수들
  function setScaleAnswer(part: 'T1' | 'T21', questionId: string, value: string) {
    answers[part][questionId] = value
  }

  function setMultiSelectAnswer(checkedIds: string[]) {
    answers.T22.checked = checkedIds
  }

  function setPriorityAnswer(priorities: {
    priority_1: string
    priority_2: string
    priority_3: string
    no_priority: string[]
  }) {
    answers.T23 = priorities
  }

  function setT3Answers(value: T3Answers) {
    Object.assign(answers.T3, value)
  }

  // 페이지 이동
  function goToNextPage() {
    if (canGoNext.value) {
      currentPageIndex.value++
      window.scrollTo(0, 0)
    }
  }

  function goToPrevPage() {
    if (canGoPrev.value) {
      currentPageIndex.value--
      window.scrollTo(0, 0)
    }
  }

  // 현재 페이지 답변 완료 여부
  const isCurrentPageComplete = computed(() => {
    const page = currentPage.value
    if (!page) return false

    if (page.type === 'scale' && page.questions) {
      const partAnswers = answers[page.part as 'T1' | 'T21']
      return page.questions.every((q) => partAnswers[q.question_id])
    }

    if (page.type === 'multiSelect') {
      return answers.T22.checked.length > 0
    }

    if (page.type === 'priority') {
      return answers.T23.priority_1 && answers.T23.priority_2 && answers.T23.priority_3
    }

    if (page.type === 'threeChoice') {
      return Object.values(answers.T3).every(v => v > 0)
    }

    if (page.type === 'partIntro') {
      return true // 인트로 페이지는 답변 없이 다음으로 이동 가능
    }

    return false
  })

  // 설문 제출 — 서버가 '이미 쓴 번호'(409 survey_id_taken)라고 하면 폼을 새로 받아 새 번호로 한 번만 다시 낸다(답은 그대로)
  async function submitSurvey(respondentId: string) {
    isLoading.value = true
    error.value = null

    const post = () => submitSurveyResponse({
      survey_id: surveyId.value,
      respondent_id: respondentId,
      answer_type: `type_${scaleType.value}` as 'type_2' | 'type_5' | 'type_10',
      answers,
    })

    try {
      let res
      try {
        res = await post()
      } catch (e) {
        if (!isSurveyIdTaken(e)) throw e
        const { data: form } = await fetchSurveyForm()
        if (!form?.survey_id || form.survey_id === surveyId.value) throw e
        surveyId.value = form.survey_id
        persistForm()
        res = await post()
      }
      const { data } = res

      if (!data.success) {
        throw new Error(SURVEY_ERROR.submit)
      }

      // 제출 완료 → 저장된 진행상황 정리 (완료된 설문 재복원 방지) · 다음에 검사 화면에 오면 새로 시작
      clearPersistedProgress()
      lastSubmittedId.value = surveyId.value
      finished = true
      // 비회원 제출이면 서버가 열람 키를 준다 — 이 기기에 두고 결과 조회·삭제·가입 뒤 연결에 쓴다(shared/guest/guestSurvey)
      if (data.guestKey) saveGuestSurvey(surveyId.value, data.guestKey)

      return data
    } catch (e) {
      error.value = SURVEY_ERROR.submit
      throw e
    } finally {
      isLoading.value = false
    }
  }

  // 방금 낸 검사 번호 — 이 탭에서 낸 것이 먼저, 새로고침 뒤에는 탭에 둔 번호(SURVEY_ID_KEY).
  // 완료 화면은 이것을 쓴다(예전엔 지금 폼 번호를 써서, 완료 화면을 새로고침하면 새로 받은 빈 폼의 번호로 결과를 찾았다)
  const submittedSurveyId = computed(() => {
    let tab: string | null = null
    try { tab = sessionStorage.getItem(SURVEY_ID_KEY) } catch { /* 저장소를 못 씀 */ }
    return submittedIdOf(lastSubmittedId.value, tab)
  })

  // 컴포넌트 마운트 시 설문지 로드
  // surveyData가 이미 있으면 loadSurvey() 스킵하도록 가드 추가 (기존 첫 로드 동작은 그대로). if문은 마지막 페이지 이동용 임시라 삭제해도 됨.
  // 받는 중이면 다시 부르지 않는다 — 한 화면에 useSurvey 를 쓰는 컴포넌트가 둘이면(검사 화면 + 테스트 셸 QA 막대의 자동 진행) 폼을 두 번 받아
  // 문항 순서가 바뀐 폼으로 덮일 수 있다(2026-12-30 LHT-093)
  onMounted(() => {
    if (!surveyData.value && !isLoading.value) {
      loadSurvey()
    }
  })

  return {
    // 상태
    surveyId,
    surveyData,
    isLoading,
    error,
    scaleType,
    answers,
    currentPageIndex,

    // computed
    allPages,
    currentPage,
    totalPages,
    currentPartInfo,
    currentPartPageInfo,
    isPartIntro,
    progress,
    canGoPrev,
    canGoNext,
    isLastPage,
    isCurrentPageComplete,

    // 함수
    loadSurvey,
    setScaleType,
    setScaleAnswer,
    setMultiSelectAnswer,
    setPriorityAnswer,
    setT3Answers,
    goToNextPage,
    goToPrevPage,
    submitSurvey,
    clearPersistedProgress,
    resetSurvey,
    startNewIfFinished,
    submittedSurveyId,
  }
}
