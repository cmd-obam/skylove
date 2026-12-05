import { PAIR_GAP, gapBetween, minimumClearGap } from './clearance.js'
import { coinTrail, pairCoinTrail } from './coins.js'
import { overlapsChurchQuiet } from './churchPosters.js'
import { ALLEY_CONFIG, cautionParts, runSpeed, speedStep } from './config.js'
import { boxesOverlap, characterBox, stepKinematics } from './physics.js'
import { platformSpriteBox, platformSurface } from './platforms.js'
import { buildRoute, isRoutePattern } from './routes.js'

const COIN_SEPARATION = 0.02

/** Drawn obstacle pieces a coin must stay clear of. */
export function obstacleSolids(obstacle) {
  if (obstacle.kind === 'overhead') {
    const parts = cautionParts(obstacle)
    return [parts.left, parts.right, parts.bar]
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
  if (tailX >= 24) {
    ids.push('step')
  }
  if (tailX >= 40) {
    ids.push('pair')
  }
  if (tailX >= 52) {
    ids.push('stairs')
  }
  if (tailX >= 80) {
    ids.push('clothing', 'vault')
  }
  return ids
}

function rhythmGap(rng) {
  const roll = rng()
  if (roll < 0.24) {
    return 0.25 + rng() * 0.55
  }
  if (roll < 0.68) {
    return 0.9 + rng() * 1.35
  }
  if (roll < 0.86) {
    return 2.3 + rng() * 2.1
  }
  return 6.4 + rng() * 2.6
}

const ROUTE_BASE = { step: 0.28, stairs: 0.22, vault: 0.22 }

function patternWeight(id, context) {
  const counts = context.counts || {}
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0)
  const routeBase = ROUTE_BASE[id]
  let weight = routeBase || 1
  if (total >= 5) {
    const share = (counts[id] || 0) / total
    if (!routeBase && share >= 0.36) {
      weight *= 0.28
    }
    if (routeBase && share >= 0.2) {
      weight *= 0.3
    }
    if (!routeBase && (counts[id] || 0) === 0) {
      weight *= 4
    }
  }
  const recent = context.recent || []
  if (recent[recent.length - 1] === id) {
    weight *= 0.2
  } else if (recent[recent.length - 2] === id) {
    weight *= 0.5
  }
  return Math.max(0.05, weight)
}

function pickWeighted(ids, rng, context) {
  const weights = ids.map((id) => patternWeight(id, context))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  let cursor = rng() * total
  for (let index = 0; index < ids.length; index += 1) {
    cursor -= weights[index]
    if (cursor <= 0) {
      return ids[index]
    }
  }
  return ids[ids.length - 1]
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

function bandConfig(config, distance) {
  const speed = runSpeed(config, false, distance)
  return Math.abs(speed - config.speed) < 1e-12 ? config : { ...config, speed }
}

/** A 0.1 speed step must not land in the middle of a jump. */
function alignToSpeedBand(x, config) {
  const runway = config.characterLead + 4
  const approach = x - runway
  if (!(x > 0) || approach < 0) {
    return x
  }
  const approachStep = speedStep(approach)
  if (approachStep === speedStep(x)) {
    return x
  }
  return (approachStep + 1) * 100 + 1 + runway
}

function buildChoice(id, lastType, rng, config, context) {
  const previous = context.lastParts
  const speedConfig = bandConfig(config, (context.tailX || 0) + 24)
  if (isRoutePattern(id)) {
    if (isRoutePattern(context.lastPattern) || (context.tailX || 0) < 18) {
      return null
    }
    if (id === 'vault' && lastType === 'clothing' && (context.repeatCount || 0) >= 2) {
      return null
    }
    const origin = alignToSpeedBand((context.tailX || 0) + 2.4, config) - 2.4
    return buildRoute(id, Math.max(context.tailX || 0, origin), context.platformRng || rng, config)
  }
  if (id === 'pair') {
    const [first, second] = pickPairParts(rng, lastType, context.repeatCount || 0)
    const nextParts = [first, second]
    const minimum = previous?.length ? gapBetween(previous, nextParts, speedConfig) : 0
    if (minimum == null || !Number.isFinite(minimum)) {
      return null
    }
    const open = rhythmGap(rng)
    return {
      pattern: 'pair',
      parts: nextParts,
      gap: (previous?.length ? minimum : 0) + open,
      open,
      innerGap: PAIR_GAP,
    }
  }

  const minimum = previous?.length ? gapBetween(previous, [id], speedConfig) : 0
  if (minimum == null || !Number.isFinite(minimum)) {
    return null
  }
  const open = rhythmGap(rng)
  return { pattern: id, parts: [id], gap: (previous?.length ? minimum : 0) + open, open, innerGap: 0 }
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
  const skipped = new Set()
  for (let attempt = 0; attempt < 16 && ids.length > 0; attempt += 1) {
    const open = ids.filter((id) => !skipped.has(id))
    if (open.length === 0) {
      break
    }
    const id = pickWeighted(open, rng, attemptContext)
    const choice = buildChoice(id, lastType, rng, config, attemptContext)
    if (choice) {
      return choice
    }
    if (isRoutePattern(id)) {
      skipped.add(id)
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

function rememberPattern(world, pattern, parts) {
  let run = world.spawnRun || 0
  let type = world.lastType
  for (const part of parts) {
    run = part === type ? run + 1 : 1
    type = part
  }
  if (parts.length > 0) {
    world.spawnRun = run
    world.lastType = type
    world.lastParts = parts.slice()
  }
  world.patternRun = pattern === world.lastPattern ? (world.patternRun || 0) + 1 : 1
  world.lastPattern = pattern
  world.recentPatterns = [...(world.recentPatterns || []), pattern].slice(-4)
  world.spawnCounts = world.spawnCounts || {}
  world.patternCounts = world.patternCounts || {}
  for (const part of parts) {
    world.spawnCounts[part] = (world.spawnCounts[part] || 0) + 1
  }
  world.patternCounts[pattern] = (world.patternCounts[pattern] || 0) + 1
}

function quietBlockEnd(items, zones) {
  if (!zones?.length) {
    return null
  }
  let end = null
  for (const item of items) {
    if (!item || !overlapsChurchQuiet(zones, item.x, item.w)) {
      continue
    }
    for (const zone of zones) {
      if (item.x < zone.end && item.x + (item.w || 0) > zone.start) {
        end = end == null ? zone.end : Math.max(end, zone.end)
      }
    }
  }
  return end
}

function placeRoute(world, choice, config) {
  world.platforms = world.platforms || []
  for (const platform of choice.platforms) {
    world.nextId += 1
    world.platforms.push({ ...platform, id: world.nextId })
    world.platformCount = (world.platformCount || 0) + 1
    world.platformRecent = [...(world.platformRecent || []), platform.type].slice(-4)
  }

  const spawned = []
  for (const spec of choice.obstacles) {
    world.nextId += 1
    const obstacle = {
      ...spec,
      id: world.nextId,
      pattern: choice.pattern,
      group: world.nextId,
    }
    spawned.push(obstacle)
  }

  if (spawned.length > 0) {
    const speedConfig = bandConfig(config, spawned[0].x)
    const trail = coinTrail(spawned[0], speedConfig, { minX: world.tailX })
    for (const obstacle of spawned) {
      world.coinItems = world.coinItems.filter((coin) => !coinTouchesObstacle(coin, obstacle))
    }
    placeTrail(world, trail, [...world.obstacles, ...spawned], config)
    world.obstacles.push(...spawned)
  }

  world.tailX = choice.tail
  world.platforms.sort((left, right) => left.x - right.x || (left.id || 0) - (right.id || 0))
  rememberPattern(world, choice.pattern, choice.parts || [])
  return world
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
      counts: world.patternCounts || {},
      recent: world.recentPatterns || [],
      platformRng: world.platformRng,
    })
    if (!choice) {
      break
    }
    if (choice.route) {
      const blocked = quietBlockEnd(
        [...(choice.platforms || []), ...(choice.obstacles || [])],
        world.churchQuiet,
      )
      if (blocked != null) {
        world.tailX = Math.max(world.tailX, blocked)
        continue
      }
      placeRoute(world, choice, config)
      continue
    }
    const gap = world.lastParts?.length
      ? choice.gap
      : config.firstObstacleAt + Math.min(choice.open || 0, 4) * 0.45

    const spawned = []
    let cursor = alignToSpeedBand(world.tailX + gap, config)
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

    const blocked = quietBlockEnd(spawned, world.churchQuiet)
    if (blocked != null) {
      world.tailX = Math.max(world.tailX, blocked)
      continue
    }

    const speedConfig = bandConfig(config, spawned[0].x)
    const smallBin = spawned.length === 1 && (spawned[0].type === 'trash' || spawned[0].type === 'recycling')
    const useFlat = smallBin && queueFlatCoins(world, world.tailX, spawned[0].x, config)
    if (!useFlat) {
      queueRewardCoins(world, world.tailX, spawned[0].x, config)
    }
    const trail = useFlat
      ? { coins: [] }
      : spawned.length === 2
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
    world.recentPatterns = [...(world.recentPatterns || []), choice.pattern].slice(-4)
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

function queueFlatCoins(world, gapStart, obstacleX, config) {
  const rng = world.coinRng || world.rng || Math.random
  const roll = rng()
  const x0 = gapStart + 0.55
  const x1 = obstacleX - 1.35
  if (roll > 0.98 || x1 - x0 < config.coinSpacing * 3) {
    return false
  }
  world.pendingGroundCoins = world.pendingGroundCoins || []
  world.pendingGroundCoins.push({ x0, x1, y: config.runCoinY, pattern: 'run' })
  return true
}

function queueRewardCoins(world, gapStart, obstacleX, config) {
  const rng = world.coinRng || world.rng || Math.random
  const x0 = gapStart + 0.7
  const x1 = obstacleX - 1.45
  if (rng() > 0.15 || x1 - x0 < config.coinSpacing * 4) {
    return
  }
  world.pendingGroundCoins = world.pendingGroundCoins || []
  world.pendingGroundCoins.push({ x0, x1, y: config.runCoinY, pattern: 'reward' })
}

function longestOpenSpan(span, blockers) {
  const cuts = [span.x0, span.x1]
  for (const blocker of blockers) {
    const left = Math.max(span.x0, blocker.x)
    const right = Math.min(span.x1, blocker.x + blocker.w)
    if (right > left) {
      cuts.push(left, right)
    }
  }
  cuts.sort((left, right) => left - right)
  let best = null
  for (let index = 0; index < cuts.length - 1; index += 1) {
    const start = cuts[index]
    const end = cuts[index + 1]
    const blocked = blockers.some((blocker) => start < blocker.x + blocker.w - 0.001 && end > blocker.x + 0.001)
    if (!blocked && (best == null || end - start > best.x1 - best.x0)) {
      best = { x0: start, x1: end }
    }
  }
  return best
}

/** Lay one flat row in the open approach. Platforms and obstacles are already placed. */
export function commitGroundCoins(world, config = ALLEY_CONFIG) {
  const pending = world.pendingGroundCoins || []
  world.pendingGroundCoins = []
  const blockers = [
    ...(world.platforms || []).map((platform) => ({ x: platform.x - 0.2, w: platform.w + 0.4 })),
    ...world.obstacles.map((obstacle) => ({ x: obstacle.x - 0.25, w: obstacle.w + 0.5 })),
    ...(world.churchQuiet || []).map((zone) => ({ x: zone.start, w: zone.end - zone.start })),
  ]

  for (const span of pending) {
    const open = longestOpenSpan(span, blockers)
    if (!open || open.x1 - open.x0 < config.coinSpacing * 3) {
      continue
    }
    let previous = open.x0 - config.coinSpacing
    for (let x = open.x0; x + config.coin.w < open.x1; x += config.coinSpacing) {
      if (x < previous + config.coinSpacing * 0.8 - 0.001) {
        continue
      }
      const coin = { x, y: span.y, w: config.coin.w, h: config.coin.h }
      const crowded = world.coinItems.some((item) => Math.abs(item.x - x) < config.coinSpacing * 0.8)
      if (crowded || world.obstacles.some((obstacle) => coinTouchesObstacle(coin, obstacle))) {
        continue
      }
      world.nextId += 1
      world.coinItems.push({
        ...createCoin(x, span.y, world.nextId, config),
        pattern: span.pattern,
      })
      previous = x
    }
  }

  return world
}

function coinBuriedInPlatform(coin, platform) {
  const visual = platformSpriteBox(platform)
  const surface = platformSurface(platform)
  const overlapsX = coin.x < visual.x + visual.w && coin.x + coin.w > visual.x
  if (!overlapsX) {
    return false
  }
  return coin.y + coin.h * 0.5 < surface + 0.06
}

function coinSharesLane(items, x, config) {
  return items.some((item) => Math.abs(item.x - x) < config.coinSpacing * 0.8)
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
    const y = surface + 0.18
    let placedOnDeck = 0
    for (let x = platform.x + 0.18; x + config.coin.w < platform.x + platform.w - 0.1; x += config.coinSpacing) {
      const coin = { x, y, w: config.coin.w, h: config.coin.h }
      if (world.obstacles.some((item) => coinTouchesObstacle(coin, item))) {
        continue
      }
      if (coinSharesLane(world.coinItems, x, config)) {
        continue
      }
      world.nextId += 1
      world.coinItems.push({
        ...createCoin(x, y, world.nextId, config),
        pattern: 'platform',
      })
      placedOnDeck += 1
    }
    if (placedOnDeck === 0) {
      const x = platform.x + (platform.w - config.coin.w) * 0.5
      const coin = { x, y, w: config.coin.w, h: config.coin.h }
      const clear = !coinSharesLane(world.coinItems, x, config)
        && !world.obstacles.some((item) => coinTouchesObstacle(coin, item))
        && !coinBuriedInPlatform(coin, platform)
      if (clear) {
        world.nextId += 1
        world.coinItems.push({
          ...createCoin(x, y, world.nextId, config),
          pattern: 'platform',
        })
      }
    }
  }

  const ordered = platforms.slice().sort((left, right) => left.x - right.x)
  world.hopCoinGaps = world.hopCoinGaps || new Set()
  for (let index = 0; index < ordered.length - 1; index += 1) {
    const from = ordered[index]
    const next = ordered[index + 1]
    const gap = next.x - (from.x + from.w)
    const rise = next.surface - from.surface
    const key = `${from.id}:${next.id}`
    if (world.hopCoinGaps.has(key) || rise < 0.12 || rise > 0.5 || gap < 0.32 || gap > 1.35) {
      continue
    }
    world.hopCoinGaps.add(key)
    const distance = Math.max(from.x, next.x)
    const band = runSpeed(config, false, distance)
    const fever = runSpeed(config, true, distance)
    const slow = landingBodies(from, next, band, config)
    const fast = landingBodies(from, next, fever, config)
    if (slow.length === 0 && fast.length === 0) {
      continue
    }
    const spots = []
    const open = next.x - (from.x + from.w)
    if (open >= config.coin.w + 0.12) {
      for (let x = from.x + from.w + 0.04; x + config.coin.w < next.x - 0.02 && spots.length < 3; x += config.coinSpacing * 0.55) {
        spots.push(x)
      }
    } else if (open >= config.coin.w * 0.7) {
      spots.push(from.x + from.w + (open - config.coin.w) / 2)
    }
    let placed = 0
    let previousX = -Infinity
    for (const x of spots) {
      if (x < previousX + config.coinSpacing * 0.8) {
        continue
      }
      const primary = slow.length ? slow : fast
      const secondary = fast.length ? fast : primary
      const y = sharedHopY(primary, secondary, x, config) ?? arcHopY(primary, x, config)
      if (y == null) {
        continue
      }
      const coin = { x, y, w: config.coin.w, h: config.coin.h }
      if (platforms.some((platform) => coinBuriedInPlatform(coin, platform))) {
        continue
      }
      if (world.obstacles.some((item) => coinTouchesObstacle(coin, item))) {
        continue
      }
      if (coinSharesLane(world.coinItems, x, config)) {
        continue
      }
      world.nextId += 1
      world.coinItems.push({
        ...createCoin(x, y, world.nextId, config),
        pattern: 'hop',
      })
      previousX = x
      placed += 1
    }
  }

  fillSparseCoins(world, config)
  return world
}

function fillSparseCoins(world, config) {
  const coins = world.coinItems.slice().sort((left, right) => left.x - right.x)
  const start = Math.max(0, (world.coinFillEdge || 0) - 12)
  world.coinFillEdge = Math.max(world.coinFillEdge || 0, world.tailX - config.coinSpacing * 6)
  const blockers = [
    ...(world.platforms || []).map((platform) => ({ x: platform.x - 0.15, w: platform.w + 0.3 })),
    ...world.obstacles.map((obstacle) => ({ x: obstacle.x - 0.2, w: obstacle.w + 0.4 })),
  ]
  const points = coins.filter((coin) => coin.x >= start)
  for (let index = 0; index < points.length - 1; index += 1) {
    const left = points[index].x + config.coin.w + 0.15
    const right = points[index + 1].x - 0.15
    if (right - left < config.coinSpacing * 2) {
      continue
    }
    const open = longestOpenSpan({ x0: left, x1: right }, blockers)
    if (!open || open.x1 - open.x0 < config.coinSpacing * 2) {
      continue
    }
    let placed = 0
    let previous = open.x0 - config.coinSpacing
    for (let x = open.x0; x + config.coin.w < open.x1 && placed < 36; x += config.coinSpacing) {
      if (x < previous + config.coinSpacing * 0.8 - 0.001) {
        continue
      }
      const coin = { x, y: config.runCoinY, w: config.coin.w, h: config.coin.h }
      if ((world.platforms || []).some((platform) => coinBuriedInPlatform(coin, platform))) {
        continue
      }
      if (world.obstacles.some((obstacle) => coinTouchesObstacle(coin, obstacle))) {
        continue
      }
      if (world.coinItems.some((item) => Math.abs(item.x - x) < config.coinSpacing * 0.8)) {
        continue
      }
      world.nextId += 1
      world.coinItems.push({
        ...createCoin(x, config.runCoinY, world.nextId, config),
        pattern: open.x1 - open.x0 >= config.coinSpacing * 6 ? 'reward' : 'run',
      })
      previous = x
      placed += 1
    }
  }
}

const HOP_DT = 1 / 60

function landingBodies(from, next, speed, config) {
  const boxes = []
  const probe = characterBox({ distance: 0, pose: 'run', y: 0 }, config)
  const start = from.x + 0.08
  const end = from.x + from.w - 0.08
  for (let body = start; body <= end + 1e-6; body += 0.07) {
    const takeoffDistance = body - probe.x
    const state = {
      distance: takeoffDistance - speed * HOP_DT,
      elapsed: 0,
      y: from.surface,
      vy: 0,
      onGround: true,
      doubleJumpUsed: false,
      pose: 'run',
      platforms: [from, next],
    }
    let jumped = false
    const samples = []
    let landed = false
    for (let frame = 0; frame < 220; frame += 1) {
      const input = { jumpPressed: false, slideHeld: false, pausePressed: false }
      if (!jumped && state.onGround && state.distance + speed * HOP_DT >= takeoffDistance - 1e-6) {
        input.jumpPressed = true
      }
      stepKinematics(state, input, HOP_DT, config, speed)
      if (input.jumpPressed) {
        jumped = true
      }
      if (!jumped) {
        continue
      }
      const box = characterBox(state, config)
      if (box.x + box.w > from.x + from.w && box.x < next.x) {
        samples.push(box)
      }
      const overNext = box.x + box.w > next.x + 0.05 && box.x < next.x + next.w - 0.05
      if (state.onGround && overNext && Math.abs(state.y - next.surface) <= 0.03) {
        landed = true
        break
      }
      if (state.onGround && state.y <= from.surface + 0.03 && state.distance > takeoffDistance + 0.12) {
        break
      }
    }
    if (landed) {
      boxes.push(...samples)
    }
  }
  return boxes
}

function arcHopY(boxes, x, config) {
  const coin = { x, y: 0, w: config.coin.w, h: config.coin.h }
  const hits = boxes.filter((box) => box.x < x + coin.w && box.x + box.w > x)
  if (hits.length === 0) {
    return null
  }
  const low = Math.min(...hits.map((box) => box.y))
  const high = Math.max(...hits.map((box) => box.y + box.h - coin.h))
  if (!(high >= low)) {
    return low
  }
  return (low + high) / 2
}

function sharedHopY(slowBoxes, fastBoxes, x, config) {
  const coin = { x, y: 0, w: config.coin.w, h: config.coin.h }
  let low = Infinity
  let high = -Infinity
  for (const box of [...slowBoxes, ...fastBoxes]) {
    if (box.x < x + coin.w && box.x + box.w > x) {
      low = Math.min(low, box.y)
      high = Math.max(high, box.y + box.h - coin.h)
    }
  }
  if (!(high >= low)) {
    return null
  }
  for (let y = low; y <= high + 0.001; y += 0.04) {
    coin.y = y
    const slow = slowBoxes.some((box) => boxesOverlap(box, coin))
    const fast = fastBoxes.some((box) => boxesOverlap(box, coin))
    if (slow && fast) {
      return y
    }
  }
  return null
}
