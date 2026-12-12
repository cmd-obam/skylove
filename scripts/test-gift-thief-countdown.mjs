import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceCountdown, beginCountdown, pauseCountdown } from '../src/games/giftThief/countdown.js'
import { ALLEY_CONFIG } from '../src/games/giftThief/config.js'
import { createWorld, stepWorld } from '../src/games/giftThief/physics.js'

const open = { suspended: false, hidden: false, ready: true, sized: true }
const waiting = { suspended: false, hidden: false, ready: false, sized: true }

function arm(now = 0) {
  const presented = advanceCountdown(beginCountdown(), now, open)
  const started = advanceCountdown(presented.state, now, open)
  return started
}

test('3, 2, 1은 1초씩이고 시작!은 0.5초 뒤에 게임이 열린다', () => {
  let frame = arm(0)
  assert.equal(frame.show.label, '3')
  assert.equal(frame.frozen, true)
  assert.equal(frame.state.phase, 'countdown')

  frame = advanceCountdown(frame.state, 999, open)
  assert.equal(frame.show.label, '3')

  frame = advanceCountdown(frame.state, 1000, open)
  assert.equal(frame.show.label, '2')

  frame = advanceCountdown(frame.state, 2000, open)
  assert.equal(frame.show.label, '1')

  frame = advanceCountdown(frame.state, 3000, open)
  assert.equal(frame.show.label, '시작!')
  assert.equal(frame.show.kind, 'go')

  frame = advanceCountdown(frame.state, 3499, open)
  assert.equal(frame.show.label, '시작!')
  assert.equal(frame.state.phase, 'countdown')

  frame = advanceCountdown(frame.state, 3500, open)
  assert.equal(frame.started, true)
  assert.equal(frame.frozen, true)
  assert.equal(frame.resetInput, true)
  assert.equal(frame.show, null)
  assert.equal(frame.state.phase, 'playing')

  const playing = advanceCountdown(frame.state, 3600, open)
  assert.equal(playing.frozen, false)
  assert.equal(playing.started, false)
  assert.equal(playing.state.phase, 'playing')
})

test('리소스나 화면 크기가 준비되기 전에는 숫자가 나오지 않는다', () => {
  const first = advanceCountdown(beginCountdown(), 0, waiting)
  assert.equal(first.show, null)
  assert.equal(first.state.presented, false)
  const still = advanceCountdown(first.state, 5000, waiting)
  assert.equal(still.show, null)
  assert.equal(still.state.phase, 'countdown')
})

test('첫 화면을 한 프레임 그린 뒤에 3이 시작한다', () => {
  const painted = advanceCountdown(beginCountdown(), 0, open)
  assert.equal(painted.show, null)
  assert.equal(painted.state.presented, true)
  const three = advanceCountdown(painted.state, 16, open)
  assert.equal(three.show.label, '3')
})

test('탭이 가려지면 숫자를 멈추고 돌아오면 남은 시간부터 이어 간다', () => {
  let frame = arm(0)
  frame = advanceCountdown(frame.state, 400, open)
  assert.equal(frame.show.label, '3')

  const hidden = advanceCountdown(frame.state, 400, { ...open, hidden: true })
  assert.equal(hidden.show.label, '3')
  const stillHidden = advanceCountdown(hidden.state, 5000, { ...open, hidden: true })
  assert.equal(stillHidden.show.label, '3')
  assert.equal(stillHidden.state.phase, 'countdown')

  const back = advanceCountdown(stillHidden.state, 5000, open)
  assert.equal(back.show.label, '3')
  const later = advanceCountdown(back.state, 5600, open)
  assert.equal(later.show.label, '2')
})

test('숨김 이벤트가 루프보다 먼저 와도 남은 시간을 유지한다', () => {
  const frame = arm(0)
  const mid = advanceCountdown(frame.state, 250, open)
  const paused = pauseCountdown(mid.state, 250)
  const back = advanceCountdown(paused, 4000, open)
  assert.equal(back.show.label, '3')
  const next = advanceCountdown(back.state, 4750, open)
  assert.equal(next.show.label, '2')
})

test('세로 화면으로 돌아가면 카운트다운을 처음부터 다시 준비한다', () => {
  let frame = arm(0)
  frame = advanceCountdown(frame.state, 1000, open)
  frame = advanceCountdown(frame.state, 2000, open)
  frame = advanceCountdown(frame.state, 2100, open)
  assert.equal(frame.show.label, '1')

  const portrait = advanceCountdown(frame.state, 2200, { ...open, suspended: true })
  assert.equal(portrait.show, null)
  assert.equal(portrait.resetInput, true)
  assert.equal(portrait.state.presented, false)
  assert.equal(portrait.state.clock, null)

  const painted = advanceCountdown(portrait.state, 2300, open)
  assert.equal(painted.show, null)
  const again = advanceCountdown(painted.state, 2316, open)
  assert.equal(again.show.label, '3')
})

test('루프가 길게 멈추면 숫자를 건너뛰지 않고 3부터 다시 센다', () => {
  const frame = arm(0)
  const stepped = advanceCountdown(frame.state, 1100, open)
  assert.equal(stepped.show.label, '2')
  const stalled = advanceCountdown(frame.state, 1900, open)
  assert.equal(stalled.show.label, '3')
  assert.equal(stalled.resetInput, true)
  assert.equal(stalled.started, false)
  const still = advanceCountdown(stalled.state, 2499, open)
  assert.equal(still.show.label, '3')
})

test('카운트다운 동안 멈춘 월드는 거리와 점수와 체력을 올리지 않는다', () => {
  const world = createWorld({ seed: 3 })
  const input = { jumpPressed: true, slideHeld: true, paused: true }
  let current = world
  for (let step = 0; step < 210; step += 1) {
    current = stepWorld(current, input, 1 / 60)
  }
  assert.equal(current.distance, 0)
  assert.equal(current.coins, 0)
  assert.equal(ALLEY_CONFIG.hearts, 5)
  assert.equal(current.hearts, ALLEY_CONFIG.hearts)
  assert.equal(current.elapsed, world.elapsed)
  assert.equal(current.feverTimeLeft, 0)
  assert.equal(current.obstacles.length, world.obstacles.length)
})
