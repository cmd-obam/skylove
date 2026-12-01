import { PAIR_GAP, gapBetween, minimumClearGap } from './clearance.js'
import { coinTrail, pairCoinTrail } from './coins.js'
import { ALLEY_CONFIG, CAUTION_SLIP, runSpeed } from './config.js'
import { boxesOverlap } from './physics.js'
import { platformSpriteBox, platformSurface } from './platforms.js'

const COIN_SEPARATION = 0.02

/** Drawn obstacle pieces a coin must stay clear of. */
export function obstacleSolids(obstacle) {
  if (obstacle.kind === 'overhead') {
    const { crop, openingPx, post } = CAUTION_SLIP
    const visualH = obstacle.w * (crop.h / crop.w)
    const barY = visualH * (openingPx / crop.h)
    const postW = obstacle.w * post
    const band = Math.max(0.2, visualH - barY)
    return [
      { x: obstacle.x, y: barY, w: obstacle.w, h: band },
      { x: obstacle.x, y: 0, w: postW, h: visualH },
      { x: obstacle.x + obstacle.w - postW, y: 0, w: postW, h: visualH },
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

const SMALL_BINS = ['trash', 'recycling']

function unlockedPatterns(tailX) {
  const ids = ['trash', 'recycling', 'wire']
  if (tailX >= 40) {
    ids.push('pair')
  }
  if (tailX >= 80) {
    ids.push('clothing')
  }
  return ids
}

function spacingJitter(tailX, rng, config) {
  const progress = Math.min(1, Math.max(0, tailX) / 200)
  return rng() * config.gapJitter * (1.4 - 0.8 * progress)
}

function pickPairParts(rng, lastType, repeatCount) {
  let firstOptions = [...SMALL_BINS]
  if (lastType && repeatCount >= 2) {
    firstOptions = firstOptions.filter((type) => type !== lastType)
  }
  const first = firstOptions[Math.floor(rng() * firstOptions.length)]
  const runAfterFirst = first === lastType ? repeatCount + 1 : 1
  let secondOptions = [...SMALL_BINS]
  if (runAfterFirst >= 2) {
    secondOptions = secondOptions.filter((type) => type !== first)
  }
  const second = secondOptions[Math.floor(rng() * secondOptions.length)]
  return [first, second]
}

function buildChoice(id, lastType, rng, config, context) {
  const tailX = context.tailX || 0
  const previous = context.lastParts
  if (id === 'pair') {
    const [first, second] = pickPairParts(rng, lastType, context.repeatCount || 0)
    const nextParts = [first, second]
    const minimum = previous?.length ? gapBetween(previous, nextParts, config) : 0
    if (minimum == null || !Number.isFinite(minimum)) {
      return null
    }
    return {
      pattern: 'pair',
      parts: nextParts,
      gap: (previous?.length ? minimum : 0) + spacingJitter(tailX, rng, config),
      innerGap: PAIR_GAP,
    }
  }

  const minimum = previous?.length ? gapBetween(previous, [id], config) : 0
  if (minimum == null || !Number.isFinite(minimum)) {
    return null
  }
  const gap = (previous?.length ? minimum : 0) + spacingJitter(tailX, rng, config)
  return { pattern: id, parts: [id], gap, innerGap: 0 }
}

export function chooseSpawn(lastType, rng, config = ALLEY_CONFIG, repeatCount = 0, context = {}) {
  const tailX = context.tailX || 0
  let ids = unlockedPatterns(tailX)
  if (context.lastPattern && (context.patternRun || 0) >= 2 && ids.length > 1) {
    const others = ids.filter((id) => id !== context.lastPattern)
    if (others.length > 0) {
      ids = others
    }
  }
  if (lastType && repeatCount >= 2) {
    const others = ids.filter((id) => id === 'pair' || id !== lastType)
    if (others.length > 0) {
      ids = others
    }
  }

  const attemptContext = { ...context, tailX, repeatCount }
  for (let attempt = 0; attempt < 16 && ids.length > 0; attempt += 1) {
    const id = ids[Math.floor(rng() * ids.length)]
    const choice = buildChoice(id, lastType, rng, config, attemptContext)
    if (choice) {
      return choice
    }
  }

  for (const id of ['trash', 'recycling', 'wire']) {
    const choice = buildChoice(id, lastType, rng, config, attemptContext)
    if (choice) {
      return choice
    }
  }
  return null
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
    solid: spec.solid,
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

function placeTrail(world, trail, placed, config) {
  const slot = config.coinSpacing * 0.8
  let lastX = world.coinItems.reduce((max, item) => Math.max(max, item.x), -Infinity)
  for (const point of trail.coins) {
    const coin = { x: point.x, y: point.y, w: config.coin.w, h: config.coin.h }
    if (point.x < lastX + slot - 0.001) {
      continue
    }
    if (placed.some((item) => coinTouchesObstacle(coin, item))) {
      continue
    }
    world.nextId += 1
    world.coinItems.push({
      ...createCoin(point.x, point.y, world.nextId, config),
      pattern: point.pattern,
    })
    lastX = point.x
  }
}

/** Fill the track ahead of the runner. Spacing uses the last spawned edge, not live objects. */
export function spawnAhead(world, distance, config = ALLEY_CONFIG) {
  let guard = 0

  while (world.tailX < distance + config.lookahead && guard < 6) {
    guard += 1
    const choice = chooseSpawn(world.lastType, world.rng, config, world.spawnRun || 0, {
      tailX: world.tailX,
      lastPattern: world.lastPattern,
      lastParts: world.lastParts,
      patternRun: world.patternRun || 0,
      repeatCount: world.spawnRun || 0,
    })
    if (!choice) {
      break
    }
    const gap = world.lastParts?.length
      ? choice.gap
      : Math.max(choice.gap, config.firstObstacleAt)

    const speedConfig = { ...config, speed: runSpeed(config, world.feverActive) }
    const spawned = []
    let cursor = world.tailX + gap
    world.nextId += 1
    const group = world.nextId
    for (let index = 0; index < choice.parts.length; index += 1) {
      world.nextId += 1
      const obstacle = createObstacle(choice.parts[index], cursor, world.nextId, config)
      obstacle.pattern = choice.pattern
      obstacle.group = group
      spawned.push(obstacle)
      cursor = obstacle.x + obstacle.w + (index === 0 ? choice.innerGap : 0)
    }

    const trail = spawned.length === 2
      ? pairCoinTrail(spawned[0], spawned[1], speedConfig, { minX: world.tailX })
      : coinTrail(spawned[0], speedConfig, { minX: world.tailX })

    for (const obstacle of spawned) {
      world.coinItems = world.coinItems.filter((coin) => !coinTouchesObstacle(coin, obstacle))
    }
    placeTrail(world, trail, [...world.obstacles, ...spawned], config)
    world.obstacles.push(...spawned)

    let run = world.spawnRun || 0
    let type = world.lastType
    for (const part of choice.parts) {
      run = part === type ? run + 1 : 1
      type = part
    }
    world.spawnRun = run
    world.lastType = type
    world.lastParts = choice.parts.slice()
    world.patternRun = choice.pattern === world.lastPattern ? (world.patternRun || 0) + 1 : 1
    world.lastPattern = choice.pattern
    world.tailX = spawned[spawned.length - 1].x + spawned[spawned.length - 1].w
    world.spawnCounts = world.spawnCounts || {}
    world.patternCounts = world.patternCounts || {}
    for (const part of choice.parts) {
      world.spawnCounts[part] = (world.spawnCounts[part] || 0) + 1
    }
    world.patternCounts[choice.pattern] = (world.patternCounts[choice.pattern] || 0) + 1
    if (import.meta.env?.DEV) {
      const total = Object.values(world.spawnCounts).reduce((sum, count) => sum + count, 0)
      if (total === 1 || total % 12 === 0) {
        console.info('[gift-thief] obstacles', { ...world.spawnCounts, patterns: { ...world.patternCounts } })
      }
    }
  }

  return world
}

function coinBuriedInPlatform(coin, platform) {
  const visual = platformSpriteBox(platform)
  const surface = platformSurface(platform)
  const brick = { x: visual.x, y: visual.y, w: visual.w, h: Math.max(0.01, surface - visual.y) }
  if (!boxesOverlap(coin, brick)) {
    return false
  }
  return coin.y + coin.h * 0.5 < surface - 0.04
}

/** Drop coins that sit inside a fence, and lay one row on an empty footrest. */
export function settlePlatformCoins(world, config = ALLEY_CONFIG) {
  const platforms = world.platforms || []
  if (platforms.length === 0) {
    return world
  }

  world.coinItems = world.coinItems.filter((coin) => !platforms.some((platform) => coinBuriedInPlatform(coin, platform)))

  for (const platform of platforms) {
    if (platform.coined) {
      continue
    }
    platform.coined = true
    const surface = platformSurface(platform)
    const occupied = world.coinItems.some((coin) => {
      const center = coin.y + coin.h / 2
      return center >= surface - 0.02 && coin.x < platform.x + platform.w && coin.x + coin.w > platform.x
    })
    if (occupied) {
      continue
    }
    const y = surface + 0.12
    for (let x = platform.x + 0.3; x + config.coin.w < platform.x + platform.w - 0.15; x += config.coinSpacing) {
      const coin = { x, y, w: config.coin.w, h: config.coin.h }
      if (world.obstacles.some((item) => coinTouchesObstacle(coin, item))) {
        continue
      }
      if (world.coinItems.some((item) => Math.abs(item.x - x) < config.coinSpacing * 0.8)) {
        continue
      }
      world.nextId += 1
      world.coinItems.push({
        ...createCoin(x, y, world.nextId, config),
        pattern: 'platform',
      })
    }
  }

  return world
}
