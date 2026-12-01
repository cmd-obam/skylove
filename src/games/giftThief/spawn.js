import { minimumClearGap } from './clearance.js'
import { coinTrail } from './coins.js'
import { ALLEY_CONFIG, runSpeed } from './config.js'
import { boxesOverlap } from './physics.js'

const COIN_SEPARATION = 0.02

/** Drawn obstacle pieces a coin must stay clear of. */
export function obstacleSolids(obstacle) {
  if (obstacle.kind === 'overhead') {
    const band = 0.28
    const post = 0.2
    return [
      { x: obstacle.x, y: obstacle.y, w: obstacle.w, h: band },
      { x: obstacle.x, y: 0, w: post, h: obstacle.y + band },
      { x: obstacle.x + obstacle.w - post, y: 0, w: post, h: obstacle.y + band },
    ]
  }

  const overhang = obstacle.type === 'trash' ? obstacle.w * 0.06 : 0
  return [{
    x: obstacle.x - overhang,
    y: obstacle.y,
    w: obstacle.w + overhang * 2,
    h: obstacle.h,
  }]
}

export function coinTouchesObstacle(coin, obstacle) {
  return obstacleSolids(obstacle).some((solid) => boxesOverlap(coin, {
    x: solid.x - COIN_SEPARATION,
    y: solid.y - COIN_SEPARATION,
    w: solid.w + COIN_SEPARATION * 2,
    h: solid.h + COIN_SEPARATION * 2,
  }))
}

export function requiredGap(lastType, nextType, config = ALLEY_CONFIG) {
  const minimum = minimumClearGap(lastType, nextType, config)
  if (minimum == null) {
    return Number.POSITIVE_INFINITY
  }
  if (!lastType) {
    return 0
  }

  return Math.max(config.minGap, minimum + config.reactionTime * config.speed)
}

export function isSpawnAllowed(lastType, nextType, gap, config = ALLEY_CONFIG) {
  if (!config.obstacles[nextType] || !(gap >= 0)) {
    return false
  }

  return gap + 0.0001 >= requiredGap(lastType, nextType, config)
}

export function chooseSpawn(lastType, rng, config = ALLEY_CONFIG) {
  const types = Object.keys(config.obstacles).filter((type) => Number.isFinite(requiredGap(lastType, type, config)))

  for (let attempt = 0; attempt < 12 && types.length > 0; attempt += 1) {
    const type = types[Math.floor(rng() * types.length)]
    const gap = requiredGap(lastType, type, config) + rng() * config.gapJitter
    if (isSpawnAllowed(lastType, type, gap, config)) {
      return { type, gap }
    }
  }

  const fallback = types[0] || 'trash'
  const gap = requiredGap(lastType, fallback, config)
  return {
    type: fallback,
    gap: Number.isFinite(gap) ? gap : config.firstObstacleAt,
  }
}

export function createObstacle(type, x, id, config = ALLEY_CONFIG) {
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
    struck: false,
  }
}

export function createCoin(x, y, id, config = ALLEY_CONFIG) {
  return {
    id,
    type: 'coin',
    x,
    y,
    w: config.coin.w,
    h: config.coin.h,
    collected: false,
  }
}

/** Fill the track ahead of the runner. Spacing uses the last spawned edge, not live objects. */
export function spawnAhead(world, distance, config = ALLEY_CONFIG) {
  let guard = 0

  while (world.tailX < distance + config.lookahead && guard < 6) {
    guard += 1
    const choice = chooseSpawn(world.lastType, world.rng, config)
    const gap = world.lastType
      ? choice.gap
      : Math.max(choice.gap, config.firstObstacleAt)

    if (!isSpawnAllowed(world.lastType, choice.type, gap, config)) {
      break
    }

    const x = world.tailX + gap
    world.nextId += 1
    const obstacle = createObstacle(choice.type, x, world.nextId, config)
    const trail = coinTrail(
      obstacle,
      { ...config, speed: runSpeed(config, world.feverActive) },
      { minX: world.tailX },
    )
    world.coinItems = world.coinItems.filter((coin) => !coinTouchesObstacle(coin, obstacle))
    const placed = [...world.obstacles, obstacle]
    const slot = config.coinSpacing * 0.8
    for (const point of trail.coins) {
      const coin = { x: point.x, y: point.y, w: config.coin.w, h: config.coin.h }
      const stacked = world.coinItems.some((item) => Math.abs(item.x - point.x) < slot)
      if (stacked || placed.some((item) => coinTouchesObstacle(coin, item))) {
        continue
      }
      world.nextId += 1
      world.coinItems.push({
        ...createCoin(point.x, point.y, world.nextId, config),
        pattern: point.pattern,
      })
    }
    world.obstacles.push(obstacle)
    world.tailX = x + obstacle.w
    world.lastType = choice.type
  }

  return world
}
