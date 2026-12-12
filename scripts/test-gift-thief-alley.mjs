import assert from 'node:assert/strict'
import test from 'node:test'
import { coinTrail, pairCoinTrail, sampleJump, wantsDoubleJump } from '../src/games/giftThief/coins.js'
import { DOUBLE_JUMP_FRAME, DOUBLE_JUMP_ORDER, doubleJumpFrame } from '../src/games/giftThief/doubleJumpAnim.js'
import { ALLEY_CONFIG, CAUTION_SLIP, FEVER_COIN_GOAL, ROAD_GROUND_RATIO, RUNNER_COLORS, cautionParts, cautionSlipBox, jumpSpeed, pixelsPerMeter, runSpeed, runnerCoat } from '../src/games/giftThief/config.js'
import { SPRITE_BODY_M, drawnBodyHeight, slideFrameUnderOverhead } from '../src/games/giftThief/spriteScale.js'
import { applyKey, applyPointer } from '../src/games/giftThief/input.js'
import {
  bodyHitsObstacle,
  boxesOverlap,
  characterBox,
  createWorld,
  obstacleHitbox,
  isProjectileKind,
  resolveHazard,
  stepWorld,
} from '../src/games/giftThief/physics.js'
import { PAIR_GAP, isTightPair, minimumClearGap, passageSurvives, trackClears } from '../src/games/giftThief/clearance.js'
import { FOOTREST_LAYOUT, platformImageTop, platformSpriteBox } from '../src/games/giftThief/platforms.js'
import { runShow } from '../src/games/giftThief/presentation.js'
import { startAlleySession } from '../src/games/giftThief/session.js'
import { coinTouchesObstacle, createCoin, createObstacle, isSpawnAllowed, requiredGap, spawnAhead } from '../src/games/giftThief/spawn.js'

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

test('자동 달리기는 초당 2.4m이고 일시정지 중에는 멈추며 점프 높이는 속도와 분리된다', () => {
  assert.equal(ALLEY_CONFIG.speed, 2.4)
  assert.equal(ALLEY_CONFIG.gravity, 22)
  assert.equal(ALLEY_CONFIG.firstJumpHeight, 0.825)
  assert.equal(ALLEY_CONFIG.secondJumpHeight, 1.05)
  assert.ok(Math.abs(ALLEY_CONFIG.firstJumpHeight + ALLEY_CONFIG.secondJumpHeight - 1.875) < 1e-9)

  const started = quietWorld()
  const moved = run(started, empty, 0.05, 20)
  assert.ok(Math.abs(moved.distance - 2.4) < 0.001)
  const paused = stepWorld(moved, { ...empty, paused: true }, 0.05)
  assert.equal(paused.distance, moved.distance)
  assert.equal(paused.elapsed, moved.elapsed)

  function peak(speed) {
    const config = { ...ALLEY_CONFIG, speed }
    let world = stepWorld(quietWorld(), jump, 1 / 60, config)
    let best = world.y
    let guard = 0
    while (!world.onGround && guard < 400) {
      world = stepWorld(world, empty, 1 / 60, config)
      if (world.y > best) best = world.y
      guard += 1
    }
    return best
  }

  assert.ok(Math.abs(peak(ALLEY_CONFIG.speed) - peak(10)) < 1e-9)
})

test('PC와 모바일은 같은 경과 시간에 같은 거리를 이동한다', () => {
  const dt = 1 / 60
  const desktop = run(quietWorld(), empty, dt, 180)
  const mobile = run(quietWorld(), empty, dt, 180)
  assert.equal(desktop.distance, mobile.distance)
  assert.ok(Math.abs(desktop.distance - 7.2) < 0.001)
})

test('1단 점프는 0.825이고 최고점의 2단 점프는 지면에서 1.875까지 올라간다', () => {
  const dt = 1 / 60

  function crest(inputAt) {
    let world = stepWorld(quietWorld(), jump, dt)
    let best = world.y
    let jumpedAt = world.y
    let guard = 0
    while (!world.onGround && guard < 400) {
      const next = stepWorld(world, empty, dt)
      if (inputAt(world, next)) {
        jumpedAt = world.y
        world = stepWorld(world, jump, dt)
        best = world.y
        break
      }
      world = next
      if (world.y > best) best = world.y
      guard += 1
    }
    guard = 0
    while (!world.onGround && guard < 400) {
      world = stepWorld(world, empty, dt)
      if (world.y > best) best = world.y
      guard += 1
    }
    return { best, jumpedAt }
  }

  let single = stepWorld(quietWorld(), jump, dt)
  let singleBest = single.y
  while (!single.onGround) {
    single = stepWorld(single, empty, dt)
    if (single.y > singleBest) singleBest = single.y
  }
  assert.ok(Math.abs(singleBest - 0.825) < 0.02, singleBest)

  const atApex = crest((world, next) => next.y < world.y)
  assert.ok(Math.abs(atApex.jumpedAt - 0.825) < 0.02, atApex.jumpedAt)
  assert.ok(Math.abs(atApex.best - 1.875) < 0.03, atApex.best)

  const rising = crest((world) => world.y > 0.2 && world.vy > 0)
  assert.ok(Math.abs(rising.best - (rising.jumpedAt + 1.05)) < 0.03, `${rising.best} from ${rising.jumpedAt}`)

  const falling = crest((world) => world.vy < 0 && world.y < 0.55)
  assert.ok(Math.abs(falling.best - (falling.jumpedAt + 1.05)) < 0.03, `${falling.best} from ${falling.jumpedAt}`)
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

test('두 번째 점프만 jump2 덤블링을 한 바퀴 재생하고 끝나면 공중 자세로 넘긴다', () => {
  assert.deepEqual(DOUBLE_JUMP_ORDER, [0, 1, 2, 3, 4, 5, 6, 7])

  const dt = 1 / 60
  const first = stepWorld(quietWorld(), jump, dt)
  assert.equal(first.pose, 'jump')
  assert.equal(doubleJumpFrame(first.elapsed, first.elapsed), 0)

  const second = stepWorld(first, jump, dt)
  assert.equal(second.pose, 'double')
  const started = second.elapsed
  const seen = []
  let world = second
  while (world.pose === 'double' && world.elapsed - started < DOUBLE_JUMP_ORDER.length * DOUBLE_JUMP_FRAME) {
    const frame = doubleJumpFrame(world.elapsed, started)
    assert.notEqual(frame, null)
    if (seen.at(-1) !== frame) {
      seen.push(frame)
    }
    world = stepWorld(world, empty, dt)
  }
  assert.deepEqual(seen, DOUBLE_JUMP_ORDER)
  assert.equal(world.pose, 'double')
  assert.equal(doubleJumpFrame(world.elapsed, started), null)
  assert.equal(world.onGround, false)

  let guard = 0
  while (!world.onGround && guard < 400) {
    world = stepWorld(world, empty, dt)
    guard += 1
  }
  assert.equal(world.onGround, true)
  assert.equal(world.pose, 'run')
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

test('슬라이딩 중 키보드와 터치 점프는 버려지고 끝난 직후 자동으로 뛰지 않는다', () => {
  const dt = 1 / 60
  const sliding = stepWorld(quietWorld(), slide, dt)
  assert.equal(sliding.pose, 'slide')
  const held = { jumpPressed: true, slideHeld: true, paused: false }

  for (const input of [
    held,
    applyKey(held, ' ', true, false),
    applyKey(held, 'ArrowUp', true, false),
    applyPointer(held, 'jump', true),
  ]) {
    const blocked = stepWorld(sliding, input, dt)
    assert.equal(blocked.pose, 'slide')
    assert.equal(blocked.onGround, true)
    assert.equal(blocked.y, 0)
    assert.equal(blocked.vy, 0)
    assert.equal(blocked.doubleJumpUsed, false)
  }

  const released = stepWorld(sliding, { ...jump, slideHeld: false }, dt)
  assert.equal(released.pose, 'run')
  assert.equal(released.onGround, true)
  assert.equal(released.y, 0)
  assert.equal(released.vy, 0)
  assert.equal(released.doubleJumpUsed, false)

  const hopped = stepWorld(released, jump, dt)
  assert.equal(hopped.pose, 'jump')
  assert.equal(hopped.onGround, false)
  assert.ok(hopped.vy > 0)

  let aerial = stepWorld(quietWorld(), jump, dt)
  aerial = stepWorld(aerial, slide, dt)
  assert.equal(aerial.pose, 'slide')
  assert.equal(aerial.onGround, false)
  const before = aerial.vy
  aerial = stepWorld(aerial, held, dt)
  assert.equal(aerial.pose, 'slide')
  assert.equal(aerial.doubleJumpUsed, false)
  assert.equal(aerial.onGround, false)
  assert.ok(Math.abs(before - aerial.vy - ALLEY_CONFIG.gravity * dt) < 1e-9)

  let doubled = stepWorld(aerial, empty, dt)
  assert.equal(doubled.pose, 'jump')
  doubled = stepWorld(doubled, jump, dt)
  assert.equal(doubled.pose, 'double')
  assert.equal(doubled.doubleJumpUsed, true)
})

test('담장 발판은 눈 윗면에 착지하고 위로 통과할 때는 붙지 않는다', () => {
  const dt = 1 / 60
  for (const type of ['footrest', 'footrest2']) {
    const spec = FOOTREST_LAYOUT[type]
    const visual = platformSpriteBox({ type, x: 4, w: spec.w, surface: 0 })
    const anchorBottom = spec.anchorTop - spec.anchorH
    assert.ok(Math.abs(visual.y - anchorBottom) < 1e-9, type)
    assert.ok(Math.abs(visual.y + visual.h - platformImageTop({ type, x: 4, w: spec.w })) < 1e-9, type)
    assert.ok(visual.y + visual.h > spec.anchorTop, type)
  }

  const lowVisual = platformSpriteBox({ type: 'footrest', x: 8.45, w: FOOTREST_LAYOUT.footrest.w })
  const low = {
    id: 3,
    type: 'footrest',
    x: 8.45,
    w: lowVisual.w,
    surface: lowVisual.y + lowVisual.h,
    y: lowVisual.y,
    h: lowVisual.h,
  }
  assert.equal(low.surface, platformImageTop(low))
  assert.ok(Math.abs(low.y - (FOOTREST_LAYOUT.footrest.anchorTop - FOOTREST_LAYOUT.footrest.anchorH)) < 1e-9)

  const lead = ALLEY_CONFIG.characterLead
  let runner = quietWorld({
    distance: low.x - lead + 0.15,
    platforms: [low],
    platformEdge: 1e9,
  })
  runner.y = low.surface
  runner.onGround = true
  runner.pose = 'run'
  for (let index = 0; index < 25; index += 1) {
    runner = stepWorld(runner, empty, dt)
    assert.equal(runner.onGround, true)
    assert.ok(Math.abs(runner.y - low.surface) < 1e-6)
  }

  let falling = quietWorld({
    distance: low.x - lead + 0.2,
    platforms: [low],
    platformEdge: 1e9,
  })
  falling.y = low.surface + 0.45
  falling.vy = -0.2
  falling.onGround = false
  falling.pose = 'jump'
  let landed = false
  for (let index = 0; index < 80 && !landed; index += 1) {
    const before = falling.vy
    falling = stepWorld(falling, empty, dt)
    if (falling.onGround && Math.abs(falling.y - low.surface) < 1e-6) {
      assert.ok(before <= 0)
      landed = true
    }
  }
  assert.equal(landed, true)

  const upperVisual = platformSpriteBox({ type: 'footrest2', x: low.x, w: FOOTREST_LAYOUT.footrest2.w })
  const upper = {
    id: 9,
    type: 'footrest2',
    x: low.x,
    w: upperVisual.w,
    surface: upperVisual.y + upperVisual.h,
    y: upperVisual.y,
    h: upperVisual.h,
  }
  let upperDrop = quietWorld({
    distance: upper.x - lead + 0.2,
    platforms: [upper],
    platformEdge: 1e9,
  })
  upperDrop.y = upper.surface + 0.35
  upperDrop.vy = -0.2
  upperDrop.onGround = false
  upperDrop.pose = 'jump'
  let upperLanded = false
  for (let index = 0; index < 80 && !upperLanded; index += 1) {
    upperDrop = stepWorld(upperDrop, empty, dt)
    upperLanded = upperDrop.onGround && Math.abs(upperDrop.y - upper.surface) < 1e-6
  }
  assert.equal(upperLanded, true)

  let rising = quietWorld({
    distance: low.x - lead + 0.05,
    platforms: [low],
    platformEdge: 1e9,
  })
  rising.y = low.surface - 0.3
  rising.vy = 4
  rising.onGround = false
  rising.pose = 'jump'
  let grabbedOnTheWayUp = false
  let crossedAbove = false
  for (let index = 0; index < 50; index += 1) {
    const before = rising.vy
    rising = stepWorld(rising, empty, dt)
    if (before > 0 && rising.onGround) {
      grabbedOnTheWayUp = true
    }
    if (rising.y > low.surface && !rising.onGround) {
      crossedAbove = true
    }
    if (crossedAbove && rising.vy <= 0) {
      break
    }
  }
  assert.equal(grabbedOnTheWayUp, false)
  assert.equal(crossedAbove, true)

  let leaving = quietWorld({
    distance: low.x + low.w - lead - 0.05,
    platforms: [low],
    platformEdge: 1e9,
  })
  leaving.y = low.surface
  leaving.onGround = true
  leaving.pose = 'run'
  let left = false
  for (let index = 0; index < 40 && !left; index += 1) {
    leaving = stepWorld(leaving, empty, dt)
    if (!leaving.onGround && leaving.y < low.surface) {
      left = true
    }
  }
  assert.equal(left, true)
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

test('2단 점프 후에도 공중 슬라이딩이 충돌 박스를 낮추고, 세 번째 점프는 막힌다', () => {
  const dt = 1 / 60
  let world = stepWorld(quietWorld(), jump, dt)
  world = stepWorld(world, jump, dt)
  assert.equal(world.pose, 'double')
  assert.equal(world.doubleJumpUsed, true)
  const rising = world.vy

  world = stepWorld(world, slide, dt)
  assert.equal(world.onGround, false)
  assert.equal(world.pose, 'slide')
  assert.equal(characterBox(world).h, ALLEY_CONFIG.slideBox.h)
  assert.ok(world.vy < rising)

  world = stepWorld(world, empty, dt)
  assert.equal(world.onGround, false)
  assert.equal(world.pose, 'double')
  assert.equal(characterBox(world).h, ALLEY_CONFIG.runBox.h)

  const before = world.vy
  world = stepWorld(world, jump, dt)
  assert.equal(world.doubleJumpUsed, true)
  assert.ok(Math.abs(before - world.vy - ALLEY_CONFIG.gravity * dt) < 0.02)
})

test('2.4m/s 1단 점프는 작은 수거함 몸통 위를 지나가고 의류 수거함에는 닿는다', () => {
  const dt = 1 / 60
  const lead = ALLEY_CONFIG.characterLead

  function airInput(doubles) {
    let used = false
    return (world) => {
      if (doubles && !used && wantsDoubleJump(world.vy, ALLEY_CONFIG.gravity, dt)) {
        used = true
        return jump
      }
      return empty
    }
  }

  function passByJump(type, doubles) {
    const probe = run(stepWorld(quietWorld(), jump, dt), airInput(doubles), dt, 150)
    let best = { y: -1, distance: 0 }
    let world = stepWorld(quietWorld(), jump, dt)
    const measure = airInput(doubles)
    for (let index = 0; index < 150 && !world.onGround; index += 1) {
      world = stepWorld(world, measure(world), dt)
      if (world.y > best.y) {
        best = { y: world.y, distance: world.distance }
      }
    }
    assert.ok(probe.distance > 0)
    const spec = ALLEY_CONFIG.obstacles[type]
    const obstacle = createObstacle(
      type,
      best.distance + lead + ALLEY_CONFIG.runBox.w / 2 - spec.w / 2,
      7,
    )
    let attempt = quietWorld({ obstacles: [obstacle] })
    attempt = stepWorld(attempt, jump, dt)
    const attemptInput = airInput(doubles)
    let hit = false
    for (let index = 0; index < 150 && !attempt.onGround; index += 1) {
      attempt = stepWorld(attempt, attemptInput(attempt), dt)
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
  assert.ok(clothingDouble.peak > clothingSingle.peak)
})

test('철조망은 달리면 닿고 슬라이딩하면 머리 아래로 통과한다', () => {
  const wire = createObstacle('wire', ALLEY_CONFIG.characterLead, 3)
  const running = stepWorld(quietWorld({ obstacles: [wire] }), empty, 0.016)
  assert.ok(running.hits >= 1)
  assert.ok(ALLEY_CONFIG.slideBox.h < ALLEY_CONFIG.obstacles.wire.y)
  assert.ok(ALLEY_CONFIG.runBox.h > ALLEY_CONFIG.obstacles.wire.y)
  // Tallest crawl hold frame (Sliding.png pom-pom) is 0.553m. The bar clears it
  // without rising past a standing runner.
  const crawlHatM = 256 * (SPRITE_BODY_M / 342)
  assert.ok(ALLEY_CONFIG.obstacles.wire.y > crawlHatM + 0.03)
  assert.ok(ALLEY_CONFIG.obstacles.wire.y < ALLEY_CONFIG.runBox.h)
  const caution = cautionSlipBox(ALLEY_CONFIG.obstacles.wire.y)
  assert.equal(ALLEY_CONFIG.obstacles.wire.w, caution.w)
  const bar = caution.h * (CAUTION_SLIP.openingPx / CAUTION_SLIP.crop.h)
  assert.ok(Math.abs(bar - ALLEY_CONFIG.obstacles.wire.y) < 1e-9)

  const sliding = stepWorld(quietWorld({ obstacles: [{ ...wire }] }), slide, 0.016)
  assert.equal(sliding.hits, 0)
  assert.equal(sliding.pose, 'slide')

  const dt = 1 / 60
  let jumped = stepWorld(quietWorld({ obstacles: [{ ...wire, struck: false }] }), jump, dt)
  let guard = 0
  while (jumped.hits === 0 && !jumped.onGround && guard < 120) {
    jumped = stepWorld(jumped, empty, dt)
    guard += 1
  }
  assert.ok(jumped.hits >= 1)
  assert.ok(jumped.y + ALLEY_CONFIG.runBox.h > ALLEY_CONFIG.obstacles.wire.y)

  const body = characterBox({ ...quietWorld(), pose: 'slide', onGround: true, y: 0 })
  assert.equal(boxesOverlap(body, obstacleHitbox(wire)), false)
  const standing = characterBox({ ...quietWorld(), pose: 'run', onGround: true, y: 0 })
  assert.equal(boxesOverlap(standing, obstacleHitbox(wire)), true)

  const parts = cautionParts(wire)
  const onLeg = { x: parts.left.x, y: 0, w: 0.18, h: 0.5 }
  assert.equal(boxesOverlap(onLeg, parts.bar), false)
  assert.equal(bodyHitsObstacle(onLeg, wire), true)
  const inGap = {
    x: parts.left.x + parts.left.w + 0.08,
    y: 0,
    w: ALLEY_CONFIG.slideBox.w,
    h: ALLEY_CONFIG.slideBox.h,
  }
  assert.equal(bodyHitsObstacle(inGap, wire), false)
  assert.equal(boxesOverlap(inGap, parts.left), false)
  assert.equal(boxesOverlap(inGap, parts.right), false)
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
    y: peak.y + 0.15,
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

test('시작마다 넘을 수 있는 장애물 조합이 달라지고 한 종류로 고정되지 않는다', () => {
  const totals = { trash: 0, recycling: 0, clothing: 0, wire: 0 }
  let pairs = 0
  const sequences = []

  for (let seed = 1; seed <= 6; seed += 1) {
    const world = createWorld({ rng: seeded(seed * 97 + 3) })
    let steps = 0
    while (world.tailX < 240 && steps < 80) {
      spawnAhead(world, world.tailX)
      steps += 1
    }
    const counts = world.spawnCounts || {}
    const sequence = world.obstacles.map((item) => item.type).join(',')
    sequences.push(sequence)
    let run = 1
    for (let index = 1; index < world.obstacles.length; index += 1) {
      run = world.obstacles[index].type === world.obstacles[index - 1].type ? run + 1 : 1
      assert.ok(run <= 2, sequence)
    }
    assert.equal(trackClears(world.obstacles), true, sequence)
    assert.ok(world.obstacles.filter((item) => item.x < 40).every((item) => item.type !== 'clothing' && item.pattern !== 'pair'))
    assert.ok(world.obstacles.filter((item) => item.type === 'clothing').every((item) => item.x >= 80))
    let patternRun = 1
    let lastGroup = world.obstacles[0]?.group
    let lastPattern = world.obstacles[0]?.pattern
    for (let index = 1; index < world.obstacles.length; index += 1) {
      const item = world.obstacles[index]
      if (item.group === lastGroup) {
        continue
      }
      patternRun = item.pattern === lastPattern ? patternRun + 1 : 1
      assert.ok(patternRun <= 2, sequence)
      lastGroup = item.group
      lastPattern = item.pattern
    }
    for (const type of Object.keys(totals)) {
      totals[type] += counts[type] || 0
    }
    pairs += world.patternCounts?.pair || 0
    assert.ok(world.obstacles.length > 8)
  }

  assert.ok(totals.trash > 0, JSON.stringify(totals))
  assert.ok(totals.recycling > 0, JSON.stringify(totals))
  assert.ok(totals.wire > 0, JSON.stringify(totals))
  assert.ok(totals.clothing > 0, JSON.stringify(totals))
  assert.ok(pairs > 0, JSON.stringify(totals))
  assert.ok(new Set(sequences).size > 1)
  const total = totals.trash + totals.recycling + totals.clothing + totals.wire
  assert.ok(totals.wire / total < 0.8, JSON.stringify(totals))
  console.info('[gift-thief] spawn sample', totals)
})

test('장애물 간격은 겹치지 않고 점프와 슬라이딩이 동시에 필요한 간격을 피한다', () => {
  const world = createWorld({ rng: seeded(7) })
  for (let meter = 0; meter <= 500; meter += 25) {
    spawnAhead(world, meter)
  }

  assert.ok(world.obstacles.length > 8)
  const gaps = []
  for (let index = 1; index < world.obstacles.length; index += 1) {
    const previous = world.obstacles[index - 1]
    const next = world.obstacles[index]
    const gap = next.x - (previous.x + previous.w)
    gaps.push(gap)
    assert.ok(gap > 0.05)
    assert.equal(boxesOverlap(previous, next), false)
    if (isTightPair(previous, next)) {
      assert.ok(Math.abs(gap - PAIR_GAP) <= 0.03)
    }
  }
  assert.equal(trackClears(world.obstacles), true)
  assert.ok(Math.max(...gaps) - Math.min(...gaps) > 0.4)

  const coins = world.coinItems.slice().sort((left, right) => left.x - right.x)
  const slot = ALLEY_CONFIG.coinSpacing * 0.8
  for (let index = 1; index < coins.length; index += 1) {
    assert.ok(coins[index].x - coins[index - 1].x >= slot - 0.001)
  }
  for (const coin of coins) {
    for (const obstacle of world.obstacles) {
      assert.equal(coinTouchesObstacle(coin, obstacle), false)
    }
  }

  for (const [left, right] of [
    ['trash', 'wire'],
    ['wire', 'trash'],
    ['recycling', 'clothing'],
    ['clothing', 'wire'],
  ]) {
    const need = requiredGap(left, right)
    const bare = minimumClearGap(left, right)
    assert.equal(isSpawnAllowed(left, right, need), true, `${left}->${right}`)
    assert.equal(isSpawnAllowed(left, right, Math.max(0, bare - 0.2)), false, `${left}->${right} tight`)
  }

  const impossible = {
    ...ALLEY_CONFIG,
    obstacles: {
      ...ALLEY_CONFIG.obstacles,
      tower: { kind: 'ground', w: 1, h: 4, y: 0 },
    },
  }
  assert.equal(isSpawnAllowed(null, 'tower', 12, impossible), false)
  assert.equal(Number.isFinite(requiredGap('trash', 'tower', impossible)), false)
})

test('화면이 높아지면 같은 미터를 더 크게 그린다', () => {
  assert.ok(pixelsPerMeter(1200, 400) < pixelsPerMeter(1200, 800))
})

test('지면은 화면 크기와 상관없이 같은 도로 비율이다', () => {
  assert.equal(ROAD_GROUND_RATIO, 0.84)
  for (const height of [360, 390, 412, 432, 720, 1080]) {
    assert.equal(height * ROAD_GROUND_RATIO, height * 0.84)
  }
})

test('세로로 긴 화면에서도 주자는 왼쪽 구간에 남는다', () => {
  const ppm = pixelsPerMeter(800, 1200)
  assert.ok(ALLEY_CONFIG.characterLead * ppm < 800 * 0.25)
  assert.ok(ALLEY_CONFIG.runnerScale * ppm < 1200 * 0.4)
})

test('주자 키는 이전의 절반이고 가로 비율과 지면 배율은 유지된다', () => {
  assert.equal(ALLEY_CONFIG.runnerScale, 0.75)
  assert.equal(ALLEY_CONFIG.runBox.h, 0.75 * 0.85)
  assert.equal(ALLEY_CONFIG.runBox.w, 0.23 * 0.85)
  assert.ok(Math.abs(ALLEY_CONFIG.runBox.w / ALLEY_CONFIG.runBox.h - 0.46 / 1.5) < 1e-10)
  assert.equal(ALLEY_CONFIG.slideBox.h, 0.26 * 0.85)
  assert.equal(ALLEY_CONFIG.slideBox.w, 0.39 * 0.85)
  assert.ok(Math.abs(ALLEY_CONFIG.slideBox.w / ALLEY_CONFIG.slideBox.h - 0.78 / 0.52) < 1e-10)

  const ppm = pixelsPerMeter(1280, 720)
  const previous = Math.min((720 * 0.48) / 1.5, (1280 * 0.24) / ALLEY_CONFIG.characterLead)
  assert.ok(Math.abs(ppm - previous) < 1e-9)
  assert.ok(Math.abs(ALLEY_CONFIG.runnerScale * ppm - (1.5 * previous) / 2) < 1e-6)
})

test('몸통 충돌 박스는 이전보다 15% 작고 점프 중에도 같은 박스를 쓴다', () => {
  const run = characterBox({ distance: 4, y: 0.2, pose: 'run' })
  const jumpPose = characterBox({ distance: 4, y: 0.2, pose: 'jump' })
  const doublePose = characterBox({ distance: 4, y: 0.2, pose: 'double' })
  const slidePose = characterBox({ distance: 4, y: 0, pose: 'slide' })
  assert.deepEqual(jumpPose, run)
  assert.deepEqual(doublePose, run)
  assert.equal(slidePose.h, ALLEY_CONFIG.slideBox.h)
  assert.ok(slidePose.h < ALLEY_CONFIG.obstacles.wire.y)

  const body = characterBox({ distance: 0, y: 0, pose: 'run' })
  const old = { x: ALLEY_CONFIG.characterLead, y: 0, w: 0.23, h: 0.75 }
  const pad = ALLEY_CONFIG.obstacles.trash.w * ALLEY_CONFIG.obstacles.trash.hitPad
  const beside = obstacleHitbox(createObstacle('trash', body.x + body.w - pad + 0.01, 1))
  assert.equal(boxesOverlap(old, beside), true)
  assert.equal(boxesOverlap(body, beside), false)

  const touching = obstacleHitbox(createObstacle('trash', body.x + body.w - pad - 0.05, 2))
  assert.equal(boxesOverlap(body, touching), true)
  const hit = stepWorld(quietWorld({ obstacles: [createObstacle('trash', body.x + 0.02, 3)] }), empty, 1 / 60)
  assert.equal(hit.hearts, ALLEY_CONFIG.hearts - 1)
})

test('달리기와 점프와 이중 점프의 몸통 표시 높이는 같다', () => {
  const runBody = drawnBodyHeight(350, 350)
  const jumpBody = drawnBodyHeight(324, 324)
  const doubleBody = drawnBodyHeight(246, 246)
  assert.ok(Math.abs(runBody - SPRITE_BODY_M) < 1e-9)
  assert.ok(Math.abs(jumpBody - runBody) < 1e-9)
  assert.ok(Math.abs(doubleBody - runBody) < 1e-9)
  const paddedJump = 0.75 * (323 / 459)
  assert.ok(drawnBodyHeight(323, 324) > paddedJump * 1.2)
  assert.ok(drawnBodyHeight(214, 342) < runBody)
})

function coinItem(point, id) {
  return {
    id,
    type: 'coin',
    x: point.x,
    y: point.y,
    w: ALLEY_CONFIG.coin.w,
    h: ALLEY_CONFIG.coin.h,
    collected: false,
    pattern: point.pattern,
  }
}

function playTrail(type, { doubleJump = false, slideMode = false, dt = 1 / 60 } = {}) {
  const obstacle = createObstacle(type, 40, 1)
  const trail = coinTrail(obstacle, ALLEY_CONFIG)
  const firstX = trail.coins[0]?.x ?? obstacle.x
  let world = quietWorld({
    distance: Math.max(0, firstX - ALLEY_CONFIG.characterLead - 0.8),
    obstacles: [obstacle],
    coinItems: trail.coins.map(coinItem),
  })
  let jumped = false
  let doubled = false
  let guard = 0
  const end = Math.max(obstacle.x + obstacle.w + 6, trail.coins.at(-1)?.x ?? obstacle.x) + 1

  while (world.distance < end && !world.gameOver && guard < 5000) {
    guard += 1
    let input = empty
    if (slideMode) {
      const pastWire = world.distance + ALLEY_CONFIG.characterLead > obstacle.x + obstacle.w + 0.2
      input = pastWire ? empty : slide
    } else if (
      typeof trail.takeoffDistance === 'number' &&
      !jumped &&
      world.onGround &&
      world.distance + ALLEY_CONFIG.speed * dt >= trail.takeoffDistance
    ) {
      input = jump
      jumped = true
    } else if (
      doubleJump &&
      !doubled &&
      !world.onGround &&
      wantsDoubleJump(world.vy, ALLEY_CONFIG.gravity, dt)
    ) {
      input = jump
      doubled = true
    }
    world = stepWorld(world, input, dt)
  }

  return { world, trail, jumped, doubled }
}

test('동전 경로는 실제 점프 적분과 같은 궤적이고 장애물 밖에 일정 간격으로 놓인다', () => {
  const dt = 1 / 60
  let world = stepWorld(quietWorld(), jump, dt)
  const air = sampleJump(ALLEY_CONFIG, { doubleJump: false, dt })
  let index = 0
  while (!world.onGround && index < air.length) {
    assert.ok(Math.abs(world.y - air[index].y) < 1e-8)
    assert.ok(Math.abs(world.distance - air[index].s) < 1e-8)
    world = stepWorld(world, empty, dt)
    index += 1
  }
  assert.ok(index > 10)

  for (const type of ['trash', 'recycling', 'clothing', 'wire']) {
    const obstacle = createObstacle(type, 40, 1)
    const trail = coinTrail(obstacle, ALLEY_CONFIG)
    assert.ok(trail.coins.length >= 6, type)
    const hit = obstacleHitbox(obstacle)
    for (const coin of trail.coins) {
      assert.equal(boxesOverlap({ ...coin, w: ALLEY_CONFIG.coin.w, h: ALLEY_CONFIG.coin.h }, hit), false, type)
    }
    const gaps = []
    for (let cursor = 1; cursor < trail.coins.length; cursor += 1) {
      gaps.push(trail.coins[cursor].x - trail.coins[cursor - 1].x)
    }
    const spacing = ALLEY_CONFIG.coinSpacing
    const opening = type === 'wire' ? Math.max(obstacle.w, 1.55) : spacing * 2.05
    assert.ok(gaps.every((gap) => gap > spacing * 0.9 && gap < opening), `${type} ${gaps.map((gap) => gap.toFixed(2)).join(',')}`)
  }
})

test('2.4m/s 1단 점프 경로는 쓰레기통과 분리수거함을 넘고, 높은 동전은 달리기로 집히지 않는다', () => {
  for (const type of ['trash', 'recycling']) {
    const played = playTrail(type)
    assert.equal(played.jumped, true, type)
    assert.equal(played.doubled, false, type)
    assert.equal(played.trail.doubleJump, false, type)
    assert.equal(played.world.hits, 0, type)
    assert.ok(played.trail.coins.length >= 6, type)
    const highest = played.trail.coins.reduce((best, coin) => (coin.y > best.y ? coin : best))
    const missed = stepWorld(
      quietWorld({
        distance: highest.x - ALLEY_CONFIG.characterLead - 0.2,
        coinItems: [coinItem(highest, 1)],
      }),
      empty,
      0.05,
    )
    assert.equal(missed.coins, 0, type)
  }
})

test('붙은 작은 수거함 둘은 2단 점프로 통과하고 1단 점프만으로는 부딪힌다', () => {
  assert.equal(passageSurvives(['trash'], 0), true)
  assert.equal(passageSurvives(['recycling'], 0), true)
  assert.equal(passageSurvives(['trash', 'recycling'], PAIR_GAP), true)
  assert.equal(passageSurvives(['trash', 'trash'], PAIR_GAP), true)

  const first = createObstacle('trash', 8, 1)
  const second = createObstacle('recycling', 8 + first.w + PAIR_GAP, 2)
  const trail = pairCoinTrail(first, second, ALLEY_CONFIG)
  let world = quietWorld({
    obstacles: [first, second],
    platformEdge: 1e9,
  })
  let jumped = false
  let guard = 0
  while (guard < 900 && world.distance < second.x + second.w + 1) {
    guard += 1
    const press = !jumped && world.onGround && world.distance + ALLEY_CONFIG.speed / 60 >= trail.takeoffDistance
    world = stepWorld(world, press ? jump : empty, 1 / 60)
    if (press) {
      jumped = true
    }
  }
  assert.equal(jumped, true)
  assert.ok(world.hits >= 1)
})

test('의류 수거함은 2단 점프로 넘어가고 1단 점프로는 부딪힌다', () => {
  const clothing = ALLEY_CONFIG.obstacles.clothing
  assert.equal(clothing.w, 1.24 * 0.8)
  assert.equal(clothing.h, 1.42 * 0.8)
  assert.equal(clothing.y, 0)
  assert.ok(Math.abs(clothing.w / clothing.h - 1.24 / 1.42) < 1e-12)
  assert.equal(ALLEY_CONFIG.obstacles.trash.w, 0.554)
  assert.equal(ALLEY_CONFIG.obstacles.recycling.w, 0.52)
  const placed = createObstacle('clothing', 40, 1)
  assert.equal(placed.w, clothing.w)
  assert.equal(placed.h, clothing.h)
  const doubled = playTrail('clothing', { doubleJump: true })
  const single = playTrail('clothing', { doubleJump: false })
  assert.equal(doubled.doubled, true)
  assert.equal(single.doubled, false)
  assert.equal(doubled.world.hits, 0)
  assert.ok(single.world.hits >= 1)
  assert.equal(doubled.trail.doubleJump, true)
  assert.ok(doubled.trail.coins.some((coin) => coin.y > ALLEY_CONFIG.obstacles.trash.h + 0.8))
  for (const coin of doubled.trail.coins) {
    assert.equal(coinTouchesObstacle({ ...coin, w: ALLEY_CONFIG.coin.w, h: ALLEY_CONFIG.coin.h }, doubled.world.obstacles[0] || createObstacle('clothing', 40, 1)), false)
  }
})

test('표지판 아래에서는 키 큰 슬라이딩 프레임을 쓰지 않는다', () => {
  assert.equal(slideFrameUnderOverhead(0, true), 3)
  assert.equal(slideFrameUnderOverhead(1, true), 3)
  assert.equal(slideFrameUnderOverhead(5, true), 3)
  assert.equal(slideFrameUnderOverhead(2, true), 2)
  assert.equal(slideFrameUnderOverhead(4, true), 4)
  assert.equal(slideFrameUnderOverhead(0, false), 0)
  assert.equal(slideFrameUnderOverhead(5, false), 5)
})

test('여러 시드의 표지판 구간은 같은 미터 규칙으로 통과하고 다리에 동전이 없다', () => {
  for (const seed of [1, 2, 3, 7, 11, 19, 23]) {
    const world = createWorld({ rng: seeded(seed) })
    spawnAhead(world, 70)
    const wires = world.obstacles.filter((obstacle) => obstacle.type === 'wire')
    assert.ok(wires.length > 0, `seed ${seed}`)
    assert.equal(trackClears(world.obstacles), true, `seed ${seed}`)
    for (const wire of wires) {
      const parts = cautionParts(wire)
      for (const coin of world.coinItems) {
        assert.equal(boxesOverlap(coin, parts.left), false, `seed ${seed} left`)
        assert.equal(boxesOverlap(coin, parts.right), false, `seed ${seed} right`)
      }
      const gap = {
        x: parts.left.x + parts.left.w + 0.05,
        y: 0.08,
        w: ALLEY_CONFIG.coin.w,
        h: ALLEY_CONFIG.coin.h,
      }
      assert.equal(boxesOverlap(gap, parts.left), false)
      assert.equal(boxesOverlap(gap, parts.bar), false)
      const slide = { ...gap, y: 0, h: ALLEY_CONFIG.slideBox.h, w: ALLEY_CONFIG.slideBox.w }
      assert.equal(bodyHitsObstacle(slide, wire), false)
      assert.equal(boxesOverlap(slide, { ...gap, y: 0.08 }), true)
    }
  }
})

test('철조망 슬라이딩 경로의 낮은 동전을 연속으로 모은다', () => {
  const slid = playTrail('wire', { slideMode: true })
  const ratio = slid.world.coins / slid.trail.coins.length
  assert.equal(slid.world.hits, 0)
  assert.equal(slid.world.pose, 'run')
  assert.ok(ratio >= 0.85, `${slid.world.coins}/${slid.trail.coins.length}`)
  const wire = createObstacle('wire', 40, 1)
  const parts = cautionParts(wire)
  const under = slid.trail.coins.filter((coin) => coin.x >= parts.left.x + parts.left.w && coin.x + ALLEY_CONFIG.coin.w <= parts.right.x)
  assert.ok(under.length >= 1)
  assert.ok(under.every((coin) => coin.y < 0.2))
  for (const coin of slid.trail.coins) {
    const box = { ...coin, w: ALLEY_CONFIG.coin.w, h: ALLEY_CONFIG.coin.h }
    assert.equal(boxesOverlap(box, parts.left), false)
    assert.equal(boxesOverlap(box, parts.right), false)
  }

  const running = playTrail('wire', { slideMode: false })
  assert.ok(running.world.hits >= 1)
})

test('동전 50개에 피버가 10초 켜지고, 동안에는 게이지가 멈추며 끝나면 0이 된다', () => {
  const coin = { id: 1, type: 'coin', x: 2.2, y: 0.4, w: 0.32, h: 0.32, collected: false }
  const started = stepWorld(quietWorld({ feverCharge: FEVER_COIN_GOAL - 1, coinItems: [{ ...coin }] }), empty, 0.016)
  assert.equal(started.coins, 1)
  assert.equal(started.feverActive, true)
  assert.equal(started.projectileImmune, true)
  assert.equal(started.feverCharge, FEVER_COIN_GOAL)
  assert.equal(started.feverTimeLeft, ALLEY_CONFIG.feverDuration)

  const during = stepWorld(
    quietWorld({
      coins: 1,
      feverActive: true,
      projectileImmune: true,
      feverCharge: FEVER_COIN_GOAL,
      feverTimeLeft: 10,
      coinItems: [{ ...coin, id: 2 }],
    }),
    empty,
    0.016,
  )
  assert.equal(during.coins, 2)
  assert.equal(during.feverCharge, FEVER_COIN_GOAL)
  assert.equal(during.feverActive, true)

  let ticking = quietWorld({
    feverActive: true,
    projectileImmune: true,
    feverCharge: FEVER_COIN_GOAL,
    feverTimeLeft: 10,
    coins: 2,
  })
  ticking = run(ticking, empty, 0.05, 180)
  assert.equal(ticking.feverActive, true)
  assert.ok(ticking.feverTimeLeft < 1.05 && ticking.feverTimeLeft > 0.9)
  const frozen = stepWorld(ticking, { ...empty, paused: true }, 0.05)
  assert.equal(frozen.feverTimeLeft, ticking.feverTimeLeft)
  ticking = run(ticking, empty, 0.05, 20)
  assert.equal(ticking.feverActive, false)
  assert.equal(ticking.projectileImmune, false)
  assert.equal(ticking.feverCharge, 0)
  assert.equal(ticking.feverTimeLeft, 0)
  assert.equal(ticking.coins, 2)

  const again = stepWorld(
    quietWorld({ feverCharge: FEVER_COIN_GOAL - 1, coins: 2, coinItems: [{ ...coin, id: 3 }] }),
    empty,
    0.016,
  )
  assert.equal(again.feverActive, true)
  assert.equal(again.coins, 3)
})

test('피버 중에는 장애물과 투사체가 하트를 깎지 않고 낭떠러지만 게임 오버다', () => {
  const shielded = resolveHazard(
    { hearts: 3, hits: 0, gameOver: false, gameOverReason: '', invulnerableTime: 0, feverActive: true },
    { kind: 'ground' },
  )
  assert.equal(shielded.hearts, 3)
  assert.equal(shielded.hits, 0)
  assert.equal(shielded.gameOver, false)

  const immuneAlone = resolveHazard(
    { hearts: 3, hits: 0, gameOver: false, gameOverReason: '', invulnerableTime: 0, projectileImmune: true, feverActive: false },
    { kind: 'projectile' },
  )
  assert.equal(immuneAlone.hearts, 2)

  const projectile = {
    id: 1,
    type: 'snowball',
    kind: 'projectile',
    x: ALLEY_CONFIG.characterLead,
    y: 0.4,
    w: 0.3,
    h: 0.3,
    struck: false,
  }
  const safe = stepWorld(
    quietWorld({ feverActive: true, projectileImmune: true, hearts: 3, obstacles: [{ ...projectile }] }),
    empty,
    0.016,
  )
  assert.equal(safe.hearts, 3)
  assert.equal(safe.gameOver, false)
  assert.equal(safe.hits, 0)

  const hurt = stepWorld(quietWorld({ hearts: 3, obstacles: [{ ...projectile, struck: false }] }), empty, 0.016)
  assert.equal(hurt.hearts, 2)
  assert.equal(hurt.gameOver, false)

  const pit = {
    id: 2,
    type: 'pit',
    kind: 'pit',
    x: ALLEY_CONFIG.characterLead,
    y: 0,
    w: 1.2,
    h: 0.4,
    struck: false,
  }
  const fell = stepWorld(
    quietWorld({ feverActive: true, projectileImmune: true, hearts: 3, obstacles: [pit] }),
    empty,
    0.016,
  )
  assert.equal(fell.gameOver, true)
  assert.equal(fell.gameOverReason, 'pit')
  assert.equal(fell.hearts, 3)
  const stayed = stepWorld(fell, empty, 0.2)
  assert.equal(stayed.distance, fell.distance)

  const trash = createObstacle('trash', ALLEY_CONFIG.characterLead, 9)
  const wire = createObstacle('wire', ALLEY_CONFIG.characterLead, 10)
  const bumped = stepWorld(
    quietWorld({
      feverActive: true,
      projectileImmune: true,
      hearts: 3,
      feverTimeLeft: 8,
      obstacles: [trash, wire],
    }),
    empty,
    0.016,
  )
  assert.equal(bumped.hits, 0)
  assert.equal(bumped.hearts, 3)
  assert.equal(bumped.gameOver, false)
  assert.equal(bumped.invulnerableTime, 0)
  assert.equal(bumped.feverActive, true)
  assert.equal(bumped.feverTimeLeft, 8 - 0.016)
})

test('피버 무적은 짧은 무적이 끝나도 유지되고, 피버가 끝나면 충돌이 하트를 깎는다', () => {
  const lead = ALLEY_CONFIG.characterLead
  const coin = { id: 1, type: 'coin', x: lead, y: 0.4, w: 0.32, h: 0.32, collected: false }
  let fever = quietWorld({
    feverActive: true,
    hearts: 2,
    invulnerableTime: 0.05,
    feverTimeLeft: 0.1,
    coins: 4,
    coinItems: [coin],
    obstacles: [
      createObstacle('trash', lead, 1),
      createObstacle('recycling', lead + 0.02, 2),
    ],
  })
  fever = stepWorld(fever, empty, 0.016)
  assert.equal(fever.hearts, 2)
  assert.equal(fever.coins, 5)
  assert.equal(fever.feverActive, true)
  assert.ok(fever.invulnerableTime < 0.05)

  fever = stepWorld({
    ...fever,
    invulnerableTime: 0,
    obstacles: [createObstacle('clothing', fever.distance + lead, 3)],
  }, empty, 0.016)
  assert.equal(fever.hearts, 2)
  assert.equal(fever.hits, 0)
  assert.equal(fever.gameOver, false)

  fever = run(fever, empty, 0.05, 2)
  assert.equal(fever.feverActive, false)
  assert.equal(fever.projectileImmune, false)
  const hit = stepWorld({
    ...fever,
    invulnerableTime: 0,
    obstacles: [createObstacle('trash', fever.distance + lead, 4)],
  }, empty, 0.016)
  assert.equal(hit.hearts, 1)
  assert.equal(hit.hits, 1)
  assert.equal(hit.gameOver, false)
  assert.ok(hit.invulnerableTime > 0)
})

test('달리기와 점프와 슬라이딩은 같은 옷 색을 쓴다', () => {
  assert.equal(runnerCoat(), RUNNER_COLORS.coat)
  assert.equal(runnerCoat(), '#d64545')
  for (const pose of ['run', 'jump', 'double', 'slide']) {
    assert.equal(runnerCoat(pose), RUNNER_COLORS.coat)
  }
})

test('장애물과 동전은 월드 좌표에 고정되고 같은 달리기 속도로 다가온다', () => {
  const obstacle = createObstacle('wire', 10, 1)
  const coin = { id: 9, type: 'coin', x: 8, y: 0.4, w: 0.32, h: 0.32, collected: false }
  const before = quietWorld({ obstacles: [obstacle], coinItems: [{ ...coin }], distance: 0 })
  const after = run(before, empty, 0.05, 10)
  assert.ok(Math.abs(after.distance - 1.2) < 0.001)
  assert.equal(after.obstacles[0].x, 10)
  assert.equal(after.coinItems[0].x, 8)

  const fever = run(
    quietWorld({
      obstacles: [createObstacle('wire', 10, 2)],
      coinItems: [{ ...coin, id: 10 }],
      feverActive: true,
      feverTimeLeft: 10,
      distance: 0,
    }),
    empty,
    0.05,
    10,
  )
  assert.ok(Math.abs(fever.distance - 1.92) < 0.001)
  assert.equal(fever.obstacles[0].x, 10)
  assert.equal(fever.coinItems[0].x, 8)
})

test('100m까지는 기본 속도이고 이후 100m마다 0.1씩 늘어난다', () => {
  const marks = [0, 1, 99, 100, 101, 200, 201, 300, 500]
  for (const distance of marks) {
    const steps = distance <= 100 ? 0 : Math.floor((distance - 1) / 100)
    const expected = 2.4 * (1 + 0.1 * steps)
    assert.ok(Math.abs(runSpeed(ALLEY_CONFIG, false, distance) - expected) < 1e-9, String(distance))
    assert.ok(Math.abs(runSpeed(ALLEY_CONFIG, true, distance) - expected * 1.6) < 1e-9, `fever ${distance}`)
  }

  const dt = 1 / 60
  const stepDistance = (distance, fever = false) => {
    const world = quietWorld({
      distance,
      tailX: 1e9,
      platformEdge: 1e9,
      feverActive: fever,
      feverTimeLeft: 10,
      projectileImmune: fever,
    })
    return stepWorld(world, empty, dt).distance - distance
  }

  assert.ok(Math.abs(stepDistance(0) - runSpeed(ALLEY_CONFIG, false, 0) * dt) < 1e-9)
  assert.ok(Math.abs(stepDistance(99) - runSpeed(ALLEY_CONFIG, false, 99) * dt) < 1e-9)
  assert.ok(Math.abs(stepDistance(100) - runSpeed(ALLEY_CONFIG, false, 100) * dt) < 1e-9)
  assert.ok(Math.abs(stepDistance(199) - runSpeed(ALLEY_CONFIG, false, 199) * dt) < 1e-9)
  assert.ok(Math.abs(stepDistance(200) - runSpeed(ALLEY_CONFIG, false, 200) * dt) < 1e-9)
  assert.ok(Math.abs(stepDistance(300) - runSpeed(ALLEY_CONFIG, false, 300) * dt) < 1e-9)
  assert.ok(Math.abs(stepDistance(500) - runSpeed(ALLEY_CONFIG, false, 500) * dt) < 1e-9)
  assert.ok(Math.abs(stepDistance(200, true) - runSpeed(ALLEY_CONFIG, true, 200) * dt) < 1e-9)
  assert.ok(Math.abs(stepDistance(100) - stepDistance(99)) < 1e-9)
  assert.ok(stepDistance(101) > stepDistance(100))
  assert.ok(stepDistance(200, true) > stepDistance(200))

  const restarted = startAlleySession()
  assert.equal(restarted.world.distance, 0)
  assert.ok(Math.abs(runSpeed(ALLEY_CONFIG, false, restarted.world.distance) - 2.4) < 1e-9)
})

test('피버는 이동 속도를 배율만큼 올리고 끝나면 2.4m/s로 돌아오며 타이머는 실제 시간이다', () => {
  assert.equal(runSpeed(ALLEY_CONFIG, false), 2.4)
  assert.equal(runSpeed(ALLEY_CONFIG, true), 2.4 * ALLEY_CONFIG.feverSpeedMultiplier)
  assert.equal(ALLEY_CONFIG.feverSpeedMultiplier, 1.6)
  assert.ok(Math.abs(runSpeed(ALLEY_CONFIG, true) - 3.84) < 1e-9)

  let fever = quietWorld({
    feverActive: true,
    projectileImmune: true,
    feverCharge: FEVER_COIN_GOAL,
    feverTimeLeft: 10,
  })
  fever = run(fever, empty, 0.05, 20)
  assert.ok(Math.abs(fever.distance - 2.4 * ALLEY_CONFIG.feverSpeedMultiplier) < 0.001)
  assert.equal(fever.feverActive, true)
  assert.ok(Math.abs(fever.feverTimeLeft - 9) < 0.001)

  fever = run(fever, empty, 0.05, 180)
  assert.equal(fever.feverActive, false)
  assert.equal(fever.feverTimeLeft, 0)
  const endedAt = fever.distance
  const slowed = run(fever, empty, 0.05, 20)
  assert.ok(Math.abs(slowed.distance - endedAt - 2.4) < 0.001)
})

test('장애물 충돌은 하트 1개만 깎고 무적 뒤에는 다시 깎이며 5개면 게임 오버다', () => {
  const lead = ALLEY_CONFIG.characterLead
  const first = createObstacle('trash', lead, 1)
  const second = createObstacle('recycling', lead + 0.05, 2)
  const overlapped = stepWorld(quietWorld({ obstacles: [first, second] }), empty, 0.016)
  assert.equal(overlapped.hearts, 4)
  assert.equal(overlapped.hits, 1)

  const held = run(overlapped, empty, 0.016, 8)
  assert.equal(held.hearts, 4)
  assert.ok(held.invulnerableTime > 0)

  let open = run(held, empty, 0.05, 30)
  assert.equal(open.invulnerableTime, 0)
  open = stepWorld(
    { ...open, obstacles: [createObstacle('trash', open.distance + lead, 3)] },
    empty,
    0.016,
  )
  assert.equal(open.hearts, 3)

  open = stepWorld(
    { ...open, invulnerableTime: 0, obstacles: [createObstacle('clothing', open.distance + lead, 4)] },
    empty,
    0.016,
  )
  assert.equal(open.hearts, 2)
  assert.equal(open.gameOver, false)

  open = stepWorld(
    { ...open, invulnerableTime: 0, obstacles: [createObstacle('trash', open.distance + lead, 5)] },
    empty,
    0.016,
  )
  assert.equal(open.hearts, 1)

  open = stepWorld(
    { ...open, invulnerableTime: 0, obstacles: [createObstacle('recycling', open.distance + lead, 6)] },
    empty,
    0.016,
  )
  assert.equal(open.hearts, 0)
  assert.equal(open.gameOver, true)
  assert.equal(open.gameOverReason, 'hearts')
  const frozen = stepWorld(open, empty, 0.2)
  assert.equal(frozen.distance, open.distance)

  const crow = {
    id: 8,
    type: 'crow',
    kind: 'crow',
    x: lead,
    y: 0.4,
    w: 0.4,
    h: 0.4,
    struck: false,
  }
  assert.equal(isProjectileKind('crow'), true)
  const pecked = stepWorld(quietWorld({ hearts: 3, obstacles: [crow] }), empty, 0.016)
  assert.equal(pecked.hearts, 2)
  const spared = stepWorld(
    quietWorld({ hearts: 3, feverActive: true, projectileImmune: true, obstacles: [{ ...crow, id: 9 }] }),
    empty,
    0.016,
  )
  assert.equal(spared.hearts, 3)

  const pitDuringIframe = stepWorld(
    quietWorld({
      hearts: 2,
      invulnerableTime: 1,
      feverActive: true,
      projectileImmune: true,
      obstacles: [{
        id: 10,
        type: 'pit',
        kind: 'pit',
        x: lead,
        y: 0,
        w: 1.2,
        h: 0.4,
        struck: false,
      }],
    }),
    empty,
    0.016,
  )
  assert.equal(pitDuringIframe.gameOver, true)
  assert.equal(pitDuringIframe.gameOverReason, 'pit')
  assert.equal(pitDuringIframe.hearts, 2)
})

test('재시작은 점프, 슬라이딩, 피버, 게임 오버 상태를 새 런으로 비운다', () => {
  const cases = [
    {
      name: 'hearts',
      world: {
        distance: 48,
        coins: 11,
        hearts: 0,
        gameOver: true,
        gameOverReason: 'hearts',
        y: 0,
        vy: 0,
        pose: 'run',
        obstacles: [createObstacle('trash', 50, 90)],
        coinItems: [createCoin(51, 0.5, 91)],
        platforms: [{ id: 4, x: 20, y: 0.4, w: 1.8, h: 0.2 }],
      },
    },
    {
      name: 'fever',
      world: {
        distance: 60,
        coins: 30,
        hearts: 1,
        gameOver: true,
        gameOverReason: 'hearts',
        feverActive: true,
        feverCharge: 30,
        feverTimeLeft: 6.5,
        projectileImmune: true,
        invulnerableTime: 0.4,
        hitFlash: 0.2,
        obstacles: [createObstacle('wire', 70, 92)],
      },
    },
    {
      name: 'jump',
      world: {
        distance: 22,
        y: 0.6,
        vy: 2.4,
        onGround: false,
        doubleJumpUsed: true,
        pose: 'double',
        hearts: 0,
        gameOver: true,
        gameOverReason: 'hearts',
      },
    },
    {
      name: 'slide',
      world: {
        distance: 18,
        pose: 'slide',
        hearts: 0,
        gameOver: true,
        gameOverReason: 'hearts',
        invulnerableTime: 1.2,
      },
    },
  ]

  const fingerprints = []
  for (const item of cases) {
    const stale = createWorld({
      rng: seeded(item.name.length + 3),
      tailX: 80,
      nextId: 90,
      lastType: 'clothing',
      ...item.world,
    })
    stale.spawnRun = 2
    stale.lastParts = ['clothing']
    runShow.doubleJumpStarted = 4
    runShow.slideAnimStarted = 5
    runShow.slideExitStarted = 6
    runShow.slideWasActive = true
    runShow.feverMotes.push({ x: 3 })
    runShow.feverSparks.push({ x: 4, age: 0.1 })
    runShow.feverCoinSeen.set(91, { x: 51, y: 0.5 })
    runShow.feverClock = 9

    const session = startAlleySession()
    const world = session.world
    assert.equal(session.paused, false, item.name)
    assert.equal(session.input.jumpPressed, false, item.name)
    assert.equal(session.input.slideHeld, false, item.name)
    assert.equal(world.distance, 0, item.name)
    assert.equal(world.y, 0, item.name)
    assert.equal(world.vy, 0, item.name)
    assert.equal(world.pose, 'run', item.name)
    assert.equal(world.onGround, true, item.name)
    assert.equal(world.doubleJumpUsed, false, item.name)
    assert.equal(world.coins, 0, item.name)
    assert.equal(world.hearts, ALLEY_CONFIG.hearts, item.name)
    assert.equal(world.feverActive, false, item.name)
    assert.equal(world.feverCharge, 0, item.name)
    assert.equal(world.feverTimeLeft, 0, item.name)
    assert.equal(world.projectileImmune, false, item.name)
    assert.equal(world.invulnerableTime, 0, item.name)
    assert.equal(world.hitFlash, 0, item.name)
    assert.equal(world.gameOver, false, item.name)
    assert.equal(world.gameOverReason, '', item.name)
    assert.deepEqual(world.obstacles, [], item.name)
    assert.deepEqual(world.coinItems, [], item.name)
    assert.deepEqual(world.platforms, [], item.name)
    assert.equal(world.lastType, null, item.name)
    assert.equal(world.tailX, 0, item.name)
    assert.equal(world.nextId, 1, item.name)
    assert.equal(runShow.doubleJumpStarted, null, item.name)
    assert.equal(runShow.slideAnimStarted, null, item.name)
    assert.equal(runShow.slideExitStarted, null, item.name)
    assert.equal(runShow.slideWasActive, false, item.name)
    assert.equal(runShow.feverMotes.length, 0, item.name)
    assert.equal(runShow.feverSparks.length, 0, item.name)
    assert.equal(runShow.feverCoinSeen.size, 0, item.name)
    assert.equal(runShow.feverClock, null, item.name)
    assert.notEqual(world.rng, stale.rng, item.name)

    const played = run(world, session.input, 1 / 60, 60)
    assert.equal(played.gameOver, false, item.name)
    assert.equal(played.hearts, ALLEY_CONFIG.hearts, item.name)
    assert.equal(played.pose, 'run', item.name)
    assert.ok(played.distance > 2, item.name)
    assert.ok(played.obstacles.length > 0, item.name)
    assert.ok(played.obstacles.every((obstacle) => obstacle.id !== 90 && obstacle.id !== 92), item.name)
    assert.equal(trackClears(played.obstacles), true, item.name)
    fingerprints.push(played.obstacles.map((obstacle) => `${obstacle.type}@${obstacle.x.toFixed(2)}`).join(','))
  }

  const again = startAlleySession()
  assert.equal(again.world.distance, 0)
  assert.equal(again.world.obstacles.length, 0)
  assert.equal(fingerprints.length, cases.length)
})
