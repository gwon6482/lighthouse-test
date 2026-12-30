// QA 막대 붙이기(테스트 셸 전용, 2026-12-30 LHT-093). apps/test/src/main.ts 만 부른다 — 운영 셸은 이 파일을 import 하지 않는다.
import type { App } from 'vue'
import { DEV_DOCK_KEY } from '@/shared/qaSlot'
import { installQaDateHeader } from './qaAccount'
import QaDock from './QaDock.vue'

export function installQaTools(app: App): void {
  app.provide(DEV_DOCK_KEY, QaDock)
  installQaDateHeader()
}
