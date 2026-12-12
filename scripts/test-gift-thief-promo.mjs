import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import {
  GIFT_THIEF_OPEN_LABEL,
  GIFT_THIEF_TITLE,
  giftThiefPromoPhase,
  giftThiefRankingOpen,
  nextPromoSlide,
  seoulDateKey,
  shouldShowGiftThiefPromo,
} from '../src/data/giftThiefPromo.js'

const SEOUL = 'Asia/Seoul'

function atSeoul(isoDate, time = '12:00:00') {
  const stamp = new Date(`${isoDate}T${time}+09:00`)
  assert.equal(seoulDateKey(stamp), isoDate)
  return stamp
}

test('홍보 기간은 한국 날짜로 12월 10일부터 25일까지다', () => {
  assert.equal(giftThiefPromoPhase(atSeoul('2026-12-09', '23:59:59')), 'closed')
  assert.equal(giftThiefPromoPhase(atSeoul('2026-12-10', '00:00:00')), 'preview')
  assert.equal(giftThiefPromoPhase(atSeoul('2026-12-13', '23:59:59')), 'preview')
  assert.equal(giftThiefPromoPhase(atSeoul('2026-12-14', '00:00:00')), 'open')
  assert.equal(giftThiefPromoPhase(atSeoul('2026-12-14', '23:59:59')), 'open')
  assert.equal(giftThiefPromoPhase(atSeoul('2026-12-15', '00:00:00')), 'open')
  assert.equal(giftThiefPromoPhase(atSeoul('2026-12-25', '23:59:59')), 'open')
  assert.equal(giftThiefPromoPhase(atSeoul('2026-12-26', '00:00:00')), 'closed')
  assert.equal(giftThiefRankingOpen(atSeoul('2026-12-13', '23:59:59')), false)
  assert.equal(giftThiefRankingOpen(atSeoul('2026-12-14', '00:00:00')), true)
  assert.equal(giftThiefRankingOpen(atSeoul('2026-12-25', '23:59:59')), true)
  assert.equal(giftThiefRankingOpen(atSeoul('2026-12-26', '00:00:00')), false)
  assert.equal(new Intl.DateTimeFormat('en-CA', { timeZone: SEOUL }).resolvedOptions().timeZone, SEOUL)
})

test('메인 화면에서만, 닫기 전과 오늘 숨김이 아닐 때 팝업을 연다', () => {
  const now = atSeoul('2026-12-10')
  assert.equal(shouldShowGiftThiefPromo({ pathname: '/', now }), true)
  assert.equal(shouldShowGiftThiefPromo({ pathname: '/about', now }), false)
  assert.equal(shouldShowGiftThiefPromo({ pathname: '/', now, sessionDismissed: true }), false)
  assert.equal(shouldShowGiftThiefPromo({ pathname: '/', now, hiddenDate: '2026-12-10' }), false)
  assert.equal(shouldShowGiftThiefPromo({ pathname: '/', now, hiddenDate: '2026-12-09' }), true)
  assert.equal(shouldShowGiftThiefPromo({ pathname: '/', now: atSeoul('2026-12-26') }), false)
  assert.equal(shouldShowGiftThiefPromo({ pathname: '/', now: atSeoul('2026-12-15') }), true)
})

test('슬라이드는 두 장만 오가고 처음은 만화다', () => {
  assert.equal(nextPromoSlide(0, 2, 1), 1)
  assert.equal(nextPromoSlide(1, 2, 1), 0)
  assert.equal(nextPromoSlide(0, 2, -1), 1)
  assert.equal(GIFT_THIEF_TITLE, '나도 산타크로스가 되어')
  assert.equal(GIFT_THIEF_OPEN_LABEL, '12월 14일 오픈 예정')
})

function sourceFiles(dir, found = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      if (name === 'node_modules' || name === 'dist') continue
      sourceFiles(path, found)
      continue
    }
    if (/\.(js|jsx|css|html|mjs)$/.test(name)) found.push(path)
  }
  return found
}

test('사용자 화면 코드에 예전 게임 이름이 남지 않는다', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const files = [...sourceFiles(join(root, 'src')), ...sourceFiles(join(root, 'scripts'))]
  const leftovers = []
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    if (/선물\s*도둑\s*잡기/.test(text)) leftovers.push(file)
  }
  assert.deepEqual(leftovers, [])
})
