import { ALLEY_CONFIG } from './config.js'

export function requiredGap(lastType, nextType, config = ALLEY_CONFIG) {
  const next = config.obstacles[nextType]
  const prev = lastType ? config.obstacles[lastType] : null
  let gap = config.minGap

  if (!next) {
    return gap
  }

  if (next.kind === 'ground' && next.h >= 1.2) {
    gap = Math.max(gap, config.tallGap)
  }

  if (prev?.kind === 'ground' && prev.h >= 1.2) {
    gap = Math.max(gap, config.tallGap)
  }

  if (prev && prev.kind !== next.kind) {
    gap = Math.max(gap, config.mixedGap)
  }

  return gap
}

export function isSpawnAllowed(lastType, nextType, gap, config = ALLEY_CONFIG) {
  if (!config.obstacles[nextType] || !(gap >= 0)) {
    return false
  }

  return gap + 0.0001 >= requiredGap(lastType, nextType, config)
}

export function chooseSpawn(lastType, rng, config = ALLEY_CONFIG) {
  const types = Object.keys(config.obstacles)

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const type = types[Math.floor(rng() * types.length)]
    const gap = requiredGap(lastType, type, config) + rng() * config.gapJitter
    if (isSpawnAllowed(lastType, type, gap, config)) {
      return { type, gap }
    }
  }

  return {
    type: 'trash',
    gap: requiredGap(lastType, 'trash', config),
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

function coinsBetween(fromX, toX, world, config) {
  const spanStart = fromX + 0.6
  const spanEnd = toX - 0.9
  if (spanEnd - spanStart < 2.2) {
    return []
  }

  const count = 1 + Math.floor(world.rng() * 3)
  const coins = []

  for (let index = 0; index < count; index += 1) {
    const t = (index + 1) / (count + 1)
    const height = config.coinHeights[Math.floor(world.rng() * config.coinHeights.length)]
    world.nextId += 1
    coins.push(createCoin(spanStart + (spanEnd - spanStart) * t, height, world.nextId, config))
  }

  return coins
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
    const coins = coinsBetween(world.tailX, x, world, config)
    world.obstacles.push(obstacle)
    world.coinItems.push(...coins)
    world.tailX = x + obstacle.w
    world.lastType = choice.type
  }

  return world
}
