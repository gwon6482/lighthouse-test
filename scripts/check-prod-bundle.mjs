// 운영 번들 검사(2026-12-30 LHT-093) — 테스트 셸 전용 도구(QA 막대·테스트 날짜·개발자 워크벤치)가 운영 셸(apps/app) 빌드에
// 실리지 않았는지 본다. 하나라도 나오면 1로 끝나 deploy-app 이 올리기 전에 멈춘다.
//   node scripts/check-prod-bundle.mjs [폴더=apps/app/dist]
// 시험 삼아 테스트 셸 빌드(apps/test/dist)에 돌리면 걸려야 정상이다.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, extname, relative } from 'node:path'

const MARKERS = [
  '/api/qa/', // QA 막대 서버 주소
  'x-qa-today', // 테스트 날짜 헤더
  'lh_dev_today', // 테스트 날짜 저장 열쇠
  'lh_qa_seed', // 검사 자동 진행 씨앗
  'QA 막대',
  '라이트하우스 테스트 페이지', // 개발자 워크벤치(HomePage)
  '오늘 날짜 시뮬레이션',
]
const TEXT_EXT = new Set(['.js', '.mjs', '.css', '.html', '.json', '.webmanifest', '.map'])

const root = process.argv[2] ?? 'apps/app/dist'

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* walk(p)
    else if (TEXT_EXT.has(extname(name))) yield p
  }
}

// 빌드 도구가 한글을 \uXXXX 로 바꿔 넣을 수 있어 풀어서 본다
const unescape = (s) => s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))

let files = 0
const hits = []
try {
  for (const file of walk(root)) {
    files++
    const text = unescape(readFileSync(file, 'utf8'))
    for (const m of MARKERS) if (text.includes(m)) hits.push(`${relative(root, file)}: ${m}`)
  }
} catch (e) {
  console.error(`[check-prod-bundle] ${root} 를 읽지 못했어요 — 먼저 빌드하세요. (${e.code ?? e.message})`)
  process.exit(2)
}

if (files === 0) {
  console.error(`[check-prod-bundle] ${root} 에 검사할 파일이 없어요.`)
  process.exit(2)
}
if (hits.length > 0) {
  console.error(`[check-prod-bundle] 운영 번들에 테스트 셸 전용 글자가 ${hits.length}건 있어요:`)
  for (const h of hits) console.error(`  - ${h}`)
  process.exit(1)
}
console.log(`[check-prod-bundle] 통과 — 파일 ${files}개에서 테스트 셸 전용 글자 0건`)
