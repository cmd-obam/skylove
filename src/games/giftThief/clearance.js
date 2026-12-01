import { coinTrail, wantsDoubleJump } from './coins.js'
import { ALLEY_CONFIG } from './config.js'
import { bodyHitsObstacle, characterBox, stepKinematics } from './physics.js'

const gapCache = new Map()

function emptyInput() {
  return { jumpPressed: false, slideHeld: false, pausePressed: false }
}

function cacheKey(lastType, nextType, config) {
  const spec = (type) => {
    const item = type ? config.obstacles[type] : null
    const solid = item?.solid?.map((band) => band.join(',')).join(';') || ''
    return item ? `${item.kind}:${item.h}:${item.y}:${item.w}:${item.hitPad || 0}:${solid}` : '-'
  }

  return [
    spec(lastType),
    spec(nextType),
    config.speed,
    config.gravity,
    config.firstJumpHeight,
    config.secondJumpHeight,
    config.runBox.h,
    config.runBox.w,
    config.runBox.align || 0,
    config.slideBox.h,
    config.slideBox.w,
    config.slideBox.align || 0,
    config.groundInset,
    config.characterLead,
  ].join('|')
}

function makeObstacle(type, x, id, config) {
  const spec = config.obstacles[type]
  return {
    id,
    type,
    kind: spec.kind,
    x,
    y: spec.y,
    w: spec.w,
    h: spec.h,
    hitPad: spec.hitPad || 0,
    solid: spec.solid,
  }
}

function decide(state, obstacles, plans, config, dt) {
  const lead = config.characterLead
  const x = state.distance + lead
  const upcoming = obstacles.find((obstacle) => obstacle.x + obstacle.w > x - 0.01)
  if (!upcoming) {
    return emptyInput()
  }

  if (upcoming.kind === 'overhead') {
    const front = x + config.runBox.w
    const slideFrom = upcoming.x - config.speed * 0.25
    if (front >= slideFrom && x <= upcoming.x + upcoming.w + 0.05) {
      return { jumpPressed: false, slideHeld: true, pausePressed: false }
    }
    return emptyInput()
  }

  const plan = plans.get(upcoming)
  const needDouble = Boolean(plan?.doubleJump)
  if (state.onGround && state.distance + config.speed * dt >= plan.takeoffDistance - 1e-6) {
    return { jumpPressed: true, slideHeld: false, pausePressed: false }
  }
  if (
    needDouble &&
    !state.onGround &&
    !state.doubleJumpUsed &&
    wantsDoubleJump(state.vy, config.gravity, dt)
  ) {
    return { jumpPressed: true, slideHeld: false, pausePressed: false }
  }
  return emptyInput()
}

/**
 * True when a runner can cross these obstacles, in order, with jump, double jump, and slide.
 * The pilot uses the same arcs as the coin trails, so a pass here is a pass in the game.
 */
export function passageSurvives(types, gap, config = ALLEY_CONFIG, dt = 1 / 60) {
  const list = types.filter(Boolean)
  if (list.length === 0 || list.some((type) => !config.obstacles[type])) {
    return false
  }

  const obstacles = []
  let cursor = 40
  for (const type of list) {
    obstacles.push(makeObstacle(type, cursor, obstacles.length + 1, config))
    const last = obstacles[obstacles.length - 1]
    cursor = last.x + last.w + gap
  }

  const plans = new Map()
  for (const obstacle of obstacles) {
    if (obstacle.kind !== 'overhead') {
      plans.set(obstacle, coinTrail(obstacle, config))
    }
  }

  let start = obstacles[0].x - config.characterLead - 6
  for (const obstacle of obstacles) {
    const plan = plans.get(obstacle)
    if (plan && typeof plan.takeoffDistance === 'number') {
      start = Math.min(start, plan.takeoffDistance - 1.2)
    }
  }

  const state = {
    distance: start,
    elapsed: 0,
    y: 0,
    vy: 0,
    onGround: true,
    doubleJumpUsed: false,
    pose: 'run',
  }
  const finish = obstacles[obstacles.length - 1]
  const limit = finish.x + finish.w + 8
  let guard = 0

  while (state.distance < limit && guard < 2400) {
    guard += 1
    const input = decide(state, obstacles, plans, config, dt)
    stepKinematics(state, input, dt, config, config.speed)
    const body = characterBox(state, config)
    for (const obstacle of obstacles) {
      if (bodyHitsObstacle(body, obstacle, config)) {
        return false
      }
    }
  }

  return state.distance >= finish.x + finish.w
}

export function minimumClearGap(lastType, nextType, config = ALLEY_CONFIG) {
  const key = cacheKey(lastType, nextType, config)
  if (gapCache.has(key)) {
    return gapCache.get(key)
  }

  let result = null
  if (config.obstacles[nextType] && passageSurvives([nextType], 0, config)) {
    if (!lastType) {
      result = 0
    } else if (passageSurvives([lastType, nextType], 20, config)) {
      let low = Math.max(0.2, config.minGap || 0)
      let high = 20
      for (let step = 0; step < 11; step += 1) {
        const mid = (low + high) / 2
        if (passageSurvives([lastType, nextType], mid, config)) {
          high = mid
        } else {
          low = mid
        }
      }
      result = high
    }
  }

  gapCache.set(key, result)
  return result
}
