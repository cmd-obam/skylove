import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PAUSE_MESSAGE,
  ROTATE_MESSAGE,
  resolveGiftThiefScreen,
  shouldLockLandscape,
} from '../src/pages/giftThiefStage.js'

test('시작 만화는 조작 안내 전이고 게임 세션이 아니다', () => {
  assert.equal(resolveGiftThiefScreen({ phase: 'story' }), 'story')
  assert.equal(
    resolveGiftThiefScreen({ phase: 'story', handheld: true, portrait: true }),
    'story',
  )
})

test('가이드는 시작 전 안내이고 게임 세션이 아니다', () => {
  assert.equal(resolveGiftThiefScreen({ phase: 'guide' }), 'guide')
  assert.equal(
    resolveGiftThiefScreen({ phase: 'guide', handheld: true, portrait: true }),
    'guide',
  )
})

test('시작 전 화면은 홈페이지 레이아웃용 대기 화면이다', () => {
  assert.equal(resolveGiftThiefScreen(), 'ready')
  assert.equal(
    resolveGiftThiefScreen({ phase: 'ready', handheld: true, portrait: true }),
    'ready',
  )
})

test('모바일 세로는 회전 안내, 가로가 된 뒤 돌아오면 일시정지다', () => {
  assert.equal(ROTATE_MESSAGE, '화면을 가로로 돌려주세요!\n가로로 바뀌면 카운트다운 후 게임이 시작됩니다.')
  assert.equal(
    resolveGiftThiefScreen({ phase: 'session', handheld: true, portrait: true, seenLandscape: false }),
    'rotate',
  )
  assert.equal(
    resolveGiftThiefScreen({ phase: 'session', handheld: true, portrait: false, seenLandscape: true }),
    'test',
  )
  assert.match(PAUSE_MESSAGE, /^일시정지/)
  assert.equal(
    resolveGiftThiefScreen({ phase: 'session', handheld: true, portrait: true, seenLandscape: true }),
    'pause',
  )
})

test('데스크톱은 방향과 관계없이 테스트 화면이다', () => {
  assert.equal(
    resolveGiftThiefScreen({ phase: 'session', handheld: false, portrait: true }),
    'test',
  )
})

test('방향 잠금은 전체 화면이 열린 휴대기기에서만 시도한다', () => {
  assert.equal(
    shouldLockLandscape({ fullscreenActive: true, handheld: true, orientationLockSupported: true }),
    true,
  )
  assert.equal(
    shouldLockLandscape({ fullscreenActive: false, handheld: true, orientationLockSupported: true }),
    false,
  )
  assert.equal(
    shouldLockLandscape({ fullscreenActive: true, handheld: false, orientationLockSupported: true }),
    false,
  )
  assert.equal(
    shouldLockLandscape({ fullscreenActive: true, handheld: true, orientationLockSupported: false }),
    false,
  )
})
