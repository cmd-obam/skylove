import assert from 'node:assert/strict'
import test from 'node:test'
import { ALLEY_CONFIG, jumpSpeed, pixelsPerMeter } from '../src/games/giftThief/config.js'
import { applyKey, applyPointer } from '../src/games/giftThief/input.js'
import {
  boxesOverlap,
  characterBox,
  createWorld,
  obstacleHitbox,
  stepWorld,
} from '../src/games/giftThief/physics.js'
import { createObstacle, isSpawnAllowed, spawnAhead } from '../src/games/giftThief/spawn.js'

const empty = { jumpPressed: false, slideHeld: false, paused: false }
const jump = { ...empty, jumpPressed: true }
const slide = { ...empty, slideHeld: true }

function seeded(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function quietWorld(extra = {}) {
  return createWorld({ tailX: 100000, ...extra })
}

function run(world, input, dt, steps) {
  let next = world
  for (let index = 0; index < steps; index += 1) {
    const frame = typeof input === 'function' ? input(next, index) : input
    next = stepWorld(next, frame, dt)
  }
  return next
}

test('자동 달리기는 초당 10m이고 일시정지 중에는 멈추며 피버는 시작하지 않는다', () => {
  const started = quietWorld()
  const moved = run(started, empty, 0.05, 20)
  assert.ok(Math.abs(moved.distance - 10) < 0.001)
  const paused = stepWorld(moved, { ...empty, paused: true }, 0.05)
  assert.equal(paused.distance, moved.distance)
  assert.equal(paused.elapsed, moved.elapsed)

  let rich = quietWorld()
  rich.coins = ALLEY_CONFIG.coin ? 29 : 29
  rich.coinItems = [{ id: 1, type: 'coin', x: 2.2, y: 0.4, w: 0.32, h: 0.32, collected: false }]
  rich = stepWorld(rich, empty, 0.016)
  assert.equal(rich.coins, 30)
  assert.equal(rich.feverActive, false)
})

test('1단 점프와 2단 점프 높이는 따로 두고, 공중 어디서든 한 번만 추가 점프한다', () => {
  assert.notEqual(
    jumpSpeed(ALLEY_CONFIG.firstJumpHeight),
    jumpSpeed(ALLEY_CONFIG.secondJumpHeight),
  )

  const dt = 1 / 60
  let rising = stepWorld(quietWorld(), jump, dt)
  assert.equal(rising.onGround, false)
  assert.equal(rising.pose, 'jump')
  assert.equal(rising.doubleJumpUsed, false)
  assert.ok(rising.vy > 0)

  rising = stepWorld(rising, jump, dt)
  assert.equal(rising.doubleJumpUsed, true)
  assert.equal(rising.pose, 'double')
  const boosted = rising.vy
  rising = stepWorld(rising, jump, dt)
  assert.equal(rising.doubleJumpUsed, true)
  assert.ok(Math.abs(boosted - rising.vy - ALLEY_CONFIG.gravity * dt) < 0.02)

  let falling = stepWorld(quietWorld(), jump, dt)
  let guard = 0
  while (falling.vy > 0 && !falling.onGround && guard < 240) {
    falling = stepWorld(falling, empty, dt)
    guard += 1
  }
  assert.equal(falling.onGround, false)
  assert.ok(falling.vy <= 0)
  falling = stepWorld(falling, jump, dt)
  assert.equal(falling.doubleJumpUsed, true)
  assert.ok(falling.vy > 0)
  falling = stepWorld(falling, jump, dt)
  assert.equal(falling.doubleJumpUsed, true)
})

test('착지하면 점프 횟수가 초기화되고 다시 점프할 수 있다', () => {
  const dt = 1 / 60
  let world = stepWorld(quietWorld(), jump, dt)
  world = stepWorld(world, jump, dt)
  let guard = 0
  while (!world.onGround && guard < 400) {
    world = stepWorld(world, empty, dt)
    guard += 1
  }
  assert.equal(world.onGround, true)
  assert.equal(world.doubleJumpUsed, false)
  assert.equal(world.y, 0)
  world = stepWorld(world, jump, dt)
  assert.equal(world.onGround, false)
  assert.equal(world.pose, 'jump')
})

test('슬라이딩은 누르는 동안 낮은 충돌 박스를 유지하고 놓으면 달리기로 돌아온다', () => {
  let world = stepWorld(quietWorld(), slide, 0.1)
  assert.equal(world.pose, 'slide')
  assert.equal(world.y, 0)
  assert.equal(characterBox(world).h, ALLEY_CONFIG.slideBox.h)
  world = stepWorld(world, slide, 0.3)
  assert.equal(world.pose, 'slide')
  assert.equal(world.y, 0)
  world = stepWorld(world, empty, 0.05)
  assert.equal(world.pose, 'run')
  assert.equal(characterBox(world).h, ALLEY_CONFIG.runBox.h)
})

test('쓰레기통과 분리수거함은 점프로 넘고, 의류 수거함은 더 높은 점프가 필요하다', () => {
  const dt = 1 / 60
  const lead = ALLEY_CONFIG.characterLead

  function passByJump(type, doubles) {
    const probe = run(
      stepWorld(quietWorld(), jump, dt),
      (world, index) => (doubles && index === 8 ? jump : empty),
      dt,
      150,
    )
    let best = { y: -1, distance: 0 }
    let world = stepWorld(quietWorld(), jump, dt)
    for (let index = 0; index < 150 && !world.onGround; index += 1) {
      world = stepWorld(world, doubles && index === 8 ? jump : empty, dt)
      if (world.y > best.y) {
        best = { y: world.y, distance: world.distance }
      }
    }
    assert.ok(probe.distance > 0)
    const spec = ALLEY_CONFIG.obstacles[type]
    const obstacle = createObstacle(type, best.distance + lead - spec.w * 0.15, 7)
    let attempt = quietWorld({ obstacles: [obstacle] })
    attempt = stepWorld(attempt, jump, dt)
    let hit = false
    for (let index = 0; index < 150 && !attempt.onGround; index += 1) {
      attempt = stepWorld(attempt, doubles && index === 8 ? jump : empty, dt)
      if (attempt.hits > 0) {
        hit = true
      }
    }
    return { hit, peak: best.y, height: spec.h - ALLEY_CONFIG.groundInset }
  }

  const trash = passByJump('trash', false)
  const recycling = passByJump('recycling', false)
  const clothingSingle = passByJump('clothing', false)
  const clothingDouble = passByJump('clothing', true)

  assert.equal(trash.hit, false)
  assert.ok(trash.peak > trash.height)
  assert.equal(recycling.hit, false)
  assert.ok(recycling.peak > recycling.height)
  assert.equal(clothingSingle.hit, true)
  assert.ok(clothingSingle.peak < clothingSingle.height)
  assert.equal(clothingDouble.hit, false)
})

test('철조망은 달리거나 점프하면 닿고 슬라이딩하면 통과한다', () => {
  const wire = createObstacle('wire', ALLEY_CONFIG.characterLead, 3)
  const running = stepWorld(quietWorld({ obstacles: [wire] }), empty, 0.016)
  assert.ok(running.hits >= 1)

  const sliding = stepWorld(quietWorld({ obstacles: [{ ...wire }] }), slide, 0.016)
  assert.equal(sliding.hits, 0)
  assert.equal(sliding.pose, 'slide')

  const jumped = stepWorld(quietWorld({ obstacles: [{ ...wire, struck: false }] }), jump, 0.016)
  assert.ok(jumped.hits >= 1)

  const body = characterBox({ ...quietWorld(), pose: 'slide', onGround: true, y: 0 })
  assert.equal(boxesOverlap(body, obstacleHitbox(wire)), false)
})

test('동전은 높이에 따라 수집되고 개수만 누적된다', () => {
  const low = { id: 1, type: 'coin', x: 2.2, y: 0.42, w: 0.32, h: 0.32, collected: false }
  const mid = { id: 2, type: 'coin', x: 2.2, y: 1.62, w: 0.32, h: 0.32, collected: false }

  const grounded = stepWorld(quietWorld({ coinItems: [{ ...low }, { ...mid }] }), empty, 0.016)
  assert.equal(grounded.coins, 1)
  assert.equal(grounded.coinItems.length, 1)
  assert.equal(grounded.coinItems[0].y, 1.62)

  const dt = 1 / 60
  let scout = stepWorld(quietWorld(), jump, dt)
  let peak = scout
  for (let index = 0; index < 80 && !scout.onGround; index += 1) {
    scout = stepWorld(scout, index === 8 ? jump : empty, dt)
    if (scout.y > peak.y) peak = scout
  }
  const high = {
    id: 3,
    type: 'coin',
    x: peak.distance + ALLEY_CONFIG.characterLead,
    y: 2.9,
    w: 0.32,
    h: 0.32,
    collected: false,
  }
  const missed = stepWorld(quietWorld({ coinItems: [{ ...high }] }), empty, 0.2)
  assert.equal(missed.coins, 0)

  let aerial = quietWorld({ coinItems: [{ ...high }] })
  aerial = stepWorld(aerial, jump, dt)
  aerial = run(aerial, (_world, index) => (index === 8 ? jump : empty), dt, 80)
  assert.equal(aerial.coins, 1)
})

test('키보드와 포인터 입력은 점프, 길게 누르는 슬라이딩, 일시정지를 구분한다', () => {
  let input = { jumpPressed: false, slideHeld: false, pausePressed: false }
  input = applyKey(input, 'ArrowUp', true, false)
  assert.equal(input.jumpPressed, true)
  input = applyKey(input, 'ArrowUp', true, true)
  assert.equal(input.jumpPressed, true)
  input = applyKey({ ...input, jumpPressed: false }, ' ', true, true)
  assert.equal(input.jumpPressed, false)
  input = applyKey(input, 'ArrowDown', true, false)
  assert.equal(input.slideHeld, true)
  input = applyKey(input, 'ArrowDown', false, false)
  assert.equal(input.slideHeld, false)
  input = applyKey(input, 'Escape', true, false)
  assert.equal(input.pausePressed, true)

  input = applyPointer(input, 'jump', true)
  assert.equal(input.jumpPressed, true)
  input = applyPointer({ ...input, jumpPressed: false }, 'slide', true)
  assert.equal(input.slideHeld, true)
  input = applyPointer(input, 'slide', false)
  assert.equal(input.slideHeld, false)
})

test('장애물 간격은 겹치지 않고 점프와 슬라이딩이 동시에 필요한 간격을 피한다', () => {
  const world = createWorld({ rng: seeded(7) })
  for (let meter = 0; meter <= 500; meter += 25) {
    spawnAhead(world, meter)
  }

  assert.ok(world.obstacles.length > 8)
  for (let index = 1; index < world.obstacles.length; index += 1) {
    const previous = world.obstacles[index - 1]
    const next = world.obstacles[index]
    const gap = next.x - (previous.x + previous.w)
    assert.ok(gap > 0)
    assert.equal(isSpawnAllowed(previous.type, next.type, gap), true)
    assert.equal(boxesOverlap(previous, next), false)
  }
})

test('화면이 높아지면 같은 미터를 더 크게 그린다', () => {
  assert.ok(pixelsPerMeter(1200, 400) < pixelsPerMeter(1200, 800))
})

test('세로로 긴 화면에서도 주자는 왼쪽 구간에 남는다', () => {
  const ppm = pixelsPerMeter(800, 1200)
  assert.ok(ALLEY_CONFIG.characterLead * ppm < 800 * 0.25)
  assert.ok(ALLEY_CONFIG.runBox.h * ppm < 1200 * 0.4)
})
