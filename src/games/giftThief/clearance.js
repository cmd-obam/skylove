import { coinTrail, pairCoinTrail, wantsDoubleJump } from './coins.js'
import { ALLEY_CONFIG, runSpeed } from './config.js'
import { bodyHitsObstacle, characterBox, stepKinematics } from './physics.js'

const gapCache = new Map()
const pairGapCache = new Map()

/** Inner gap that makes two small bins one double-jump pattern, not two separate hops. */
export const PAIR_GAP = 0.2
const SMALL_BINS = new Set(['trash', 'recycling'])

export function isTightPair(left, right) {
  if (!left || !right || !SMALL_BINS.has(left.type) || !SMALL_BINS.has(right.type)) {
    return false
  }
  const gap = right.x - (left.x + left.w)
  return Math.abs(gap - PAIR_GAP) <= 0.03
}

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

function paceSpeed(config, distance, followDistance) {
  return followDistance ? runSpeed(config, false, distance) : config.speed
}

function decide(state, obstacles, plans, config, dt, speed) {
  const lead = config.characterLead
  const x = state.distance + lead
  const upcoming = obstacles.find((obstacle) => obstacle.x + obstacle.w > x - 0.01)
  if (!upcoming) {
    return emptyInput()
  }

  if (upcoming.kind === 'overhead') {
    const front = x + config.runBox.w
    const slideFrom = upcoming.x - speed * 0.25
    if (front >= slideFrom && x <= upcoming.x + upcoming.w + 0.05) {
      return { jumpPressed: false, slideHeld: true, pausePressed: false }
    }
    return emptyInput()
  }

  const plan = plans.get(upcoming)
  if (!plan || plan.skip) {
    return emptyInput()
  }
  const needDouble = Boolean(plan?.doubleJump)
  if (state.onGround && state.distance + speed * dt >= plan.takeoffDistance - 1e-6) {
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

  const plans = planObstacles(obstacles, config)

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
  const guardLimit = Math.ceil((limit - start) / Math.max(0.01, config.speed * dt)) + 180
  let guard = 0

  while (state.distance < limit && guard < guardLimit) {
    guard += 1
    const input = decide(state, obstacles, plans, config, dt, config.speed)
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

function planConfig(config, obstacle, followDistance) {
  if (!followDistance) {
    return config
  }
  const speed = runSpeed(config, false, obstacle.x)
  return speed === config.speed ? config : { ...config, speed }
}

function planObstacles(obstacles, config, followDistance = false) {
  const plans = new Map()
  for (let index = 0; index < obstacles.length; index += 1) {
    const obstacle = obstacles[index]
    const next = obstacles[index + 1]
    const local = planConfig(config, obstacle, followDistance)
    if (isTightPair(obstacle, next)) {
      const trail = pairCoinTrail(obstacle, next, local)
      plans.set(obstacle, trail)
      plans.set(next, { ...trail, skip: true })
      index += 1
      continue
    }
    if (obstacle.kind !== 'overhead') {
      plans.set(obstacle, coinTrail(obstacle, local))
    }
  }
  return plans
}

function simulateTrack(obstacles, config = ALLEY_CONFIG, dt = 1 / 60, followDistance = false) {
  if (obstacles.length === 0) {
    return { cleared: false, hit: null, state: null }
  }
  const plans = planObstacles(obstacles, config, followDistance)
  let start = obstacles[0].x - config.characterLead - 6
  for (const obstacle of obstacles) {
    const plan = plans.get(obstacle)
    if (plan && !plan.skip && typeof plan.takeoffDistance === 'number') {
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
  const guardLimit = Math.ceil((limit - start) / Math.max(0.01, config.speed * dt)) + 180
  let guard = 0

  while (state.distance < limit && guard < guardLimit) {
    guard += 1
    const speed = paceSpeed(config, state.distance, followDistance)
    const input = decide(state, obstacles, plans, config, dt, speed)
    stepKinematics(state, input, dt, config, speed)
    const body = characterBox(state, config)
    for (const obstacle of obstacles) {
      if (bodyHitsObstacle(body, obstacle, config)) {
        return {
          cleared: false,
          hit: {
            type: obstacle.type,
            pattern: obstacle.pattern,
            x: obstacle.x,
            index: obstacles.indexOf(obstacle),
            y: state.y,
            vy: state.vy,
            pose: state.pose,
            distance: state.distance,
            onGround: state.onGround,
          },
          state,
        }
      }
    }
  }

  return {
    cleared: state.distance >= finish.x + finish.w,
    hit: null,
    state,
  }
}

export function trackClears(obstacles, config = ALLEY_CONFIG, dt = 1 / 60) {
  return simulateTrack(obstacles, config, dt, true).cleared
}

/** First contact on a placed track, for spawn checks. */
export function trackHit(obstacles, config = ALLEY_CONFIG, dt = 1 / 60) {
  return simulateTrack(obstacles, config, dt, true).hit
}

function placeSequence(steps, config) {
  const obstacles = []
  let cursor = 40
  for (const step of steps) {
    cursor += step.gap || 0
    const obstacle = makeObstacle(step.type, cursor, obstacles.length + 1, config)
    obstacles.push(obstacle)
    cursor = obstacle.x + obstacle.w
  }
  return obstacles
}

function stepsFor(parts, leadingGap) {
  if (!parts || parts.length === 0) {
    return []
  }
  const steps = [{ type: parts[0], gap: leadingGap }]
  if (parts.length > 1) {
    steps.push({ type: parts[1], gap: PAIR_GAP })
  }
  return steps
}

/**
 * Minimum runway between two patterns.
 * A pair is simulated as one double jump, so the next takeoff waits until that landing.
 * Null when no gap up to 12m works.
 */
export function gapBetween(previousParts, nextParts, config = ALLEY_CONFIG) {
  const key = ['between', ...(previousParts || []), '>', ...(nextParts || []), config.speed, config.gravity].join('|')
  if (pairGapCache.has(key)) {
    return pairGapCache.get(key)
  }

  const known = [...(previousParts || []), ...(nextParts || [])].every((type) => config.obstacles[type])
  const fits = (gap) => simulateTrack(placeSequence([
    ...stepsFor(previousParts, 0),
    ...stepsFor(nextParts, gap),
  ], config), config, 1 / 60, false).cleared

  let result = null
  if (known && previousParts?.length && nextParts?.length && fits(12)) {
    let low = Math.max(0.2, config.minGap || 0)
    let high = 12
    for (let step = 0; step < 10; step += 1) {
      const mid = (low + high) / 2
      if (fits(mid)) {
        high = mid
      } else {
        low = mid
      }
    }
    result = Math.max(config.minGap, high + config.reactionTime * config.speed)
  }

  pairGapCache.set(key, result)
  return result
}
