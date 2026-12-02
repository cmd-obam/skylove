import { sampleJump } from './coins.js'
import { ALLEY_CONFIG, runSpeed } from './config.js'

/**
 * The fence art stays on its original anchor: the bottom of the old 0.18m box.
 * Landing is the top of that rendered image, where the snow begins.
 * anchorTop is only the historical box top used to place the art. It is not the landing height.
 */
export const FOOTREST_LAYOUT = {
  footrest: {
    w: 1.8,
    anchorTop: 0.58,
    anchorH: 0.18,
    crop: { x: 118, y: 251, w: 1538, h: 496 },
  },
  footrest2: {
    w: 1.7,
    anchorTop: 1.15,
    anchorH: 0.18,
    crop: { x: 155, y: 260, w: 1463, h: 470 },
  },
}

export function platformSurface(platform) {
  if (typeof platform?.surface === 'number') {
    return platform.surface
  }
  return (platform?.y || 0) + (platform?.h || 0)
}

/** World box of the fence art. A placed platform uses its own bottom; otherwise the art stays on the original anchor. */
export function platformSpriteBox(platform) {
  const spec = FOOTREST_LAYOUT[platform.type] || FOOTREST_LAYOUT.footrest
  const h = platform.w * (spec.crop.h / spec.crop.w)
  const bottom = typeof platform.y === 'number' ? platform.y : spec.anchorTop - spec.anchorH

  return {
    x: platform.x,
    y: bottom,
    w: platform.w,
    h,
  }
}

/** Snow line. The crop's top row is the top of the snow, so it is the image top. */
export function platformImageTop(platform) {
  const visual = platformSpriteBox(platform)
  return visual.y + visual.h
}

const MIN_PLATFORM_W = 1.45
const MAX_PLATFORM_W = 2.3
const GROUND_LEAD = 1.8
const OBSTACLE_TAIL = 3.2
const jumpWindowCache = new Map()

function aspectOf(type) {
  const spec = FOOTREST_LAYOUT[type] || FOOTREST_LAYOUT.footrest
  return spec.crop.h / spec.crop.w
}

function jumpWindow(config, doubleJump) {
  const key = `${config.speed}|${config.gravity}|${config.firstJumpHeight}|${config.secondJumpHeight}|${doubleJump ? 1 : 0}`
  if (jumpWindowCache.has(key)) {
    return jumpWindowCache.get(key)
  }
  const samples = sampleJump(config, { doubleJump })
  const crest = samples.reduce((highest, sample) => Math.max(highest, sample.y), 0)
  const window = { crest, single: !doubleJump }
  jumpWindowCache.set(key, window)
  return window
}

/** Highest snow line a jump can still pass above, with room to come down on it. */
export function platformReach(config = ALLEY_CONFIG) {
  const single = jumpWindow(config, false).crest - 0.1
  const doubled = jumpWindow(config, true).crest - 0.16
  return {
    single: Math.min(single, config.firstJumpHeight * 0.86),
    double: Math.min(doubled, (config.firstJumpHeight + config.secondJumpHeight) * 0.86),
  }
}

function airSpanAbove(config, surface, doubleJump) {
  const samples = sampleJump(config, { doubleJump })
  let start = null
  let end = null
  for (const sample of samples) {
    if (sample.y >= surface) {
      if (start == null) {
        start = sample.s
      }
      end = sample.s
    }
  }
  if (start == null || end - start < 0.35) {
    return null
  }
  return { start, end }
}

function landingFits(from, platform, config) {
  const reach = platformReach(config)
  if (platform.surface > reach.double + 1e-6 || platform.y < -1e-6) {
    return false
  }
  if (from.surface <= 0.001) {
    const needsDouble = platform.surface > reach.single
    return airSpanAbove(config, platform.surface, needsDouble) != null && platform.x - from.x >= 1.1
  }

  const rise = platform.surface - from.surface
  const gap = platform.x - (from.x + from.w)
  if (gap < 0.35 || gap > 1.9) {
    return false
  }
  if (rise <= 0.04) {
    return true
  }
  if (rise <= reach.single && gap <= 1.15) {
    return airSpanAbove(config, rise, false) != null
  }
  if (rise <= reach.double && gap >= 0.7) {
    return airSpanAbove(config, rise, true) != null
  }
  return false
}

function pickType(world, rng) {
  const recent = world.platformRecent || []
  const last = recent[recent.length - 1]
  const previous = recent[recent.length - 2]
  let types = ['footrest', 'footrest2']
  if (last && last === previous) {
    types = types.filter((type) => type !== last)
  }
  return types[Math.floor(rng() * types.length)]
}

function pickSurface(rng, fromSurface, reach, first) {
  const roll = rng()
  const band = roll < 0.4 ? 'low' : roll < 0.72 ? 'mid' : 'high'
  const ranges = {
    low: [0.52, Math.max(0.58, reach.single)],
    mid: [Math.max(reach.single + 0.12, 0.9), Math.min(1.18, reach.double)],
    high: [Math.min(1.28, reach.double - 0.08), reach.double],
  }
  const [low, high] = ranges[band]
  let surface = low + rng() * Math.max(0.02, high - low)
  if (!first) {
    const cap = fromSurface + (rng() < 0.35 ? reach.double : reach.single)
    surface = Math.min(surface, cap)
  }
  return Math.max(0.52, Math.min(surface, reach.double))
}

function pickWidth(type, surface, rng) {
  const roll = rng()
  const maxW = surface / aspectOf(type)
  if (maxW < MIN_PLATFORM_W) {
    return null
  }
  const cap = Math.min(MAX_PLATFORM_W, maxW)
  return MIN_PLATFORM_W + roll * (cap - MIN_PLATFORM_W)
}

function pushPlatform(world, type, x, surface, w) {
  const h = w * aspectOf(type)
  const y = surface - h
  if (y < -1e-6) {
    return null
  }
  world.nextId += 1
  const platform = {
    id: world.nextId,
    type,
    x,
    w,
    y,
    h,
    surface: y + h,
  }
  world.platforms.push(platform)
  world.platformCount = (world.platformCount || 0) + 1
  world.platformRecent = [...(world.platformRecent || []), type].slice(-4)
  return platform
}

function fillGap(world, gapStart, gapEnd, rng, config) {
  const span = gapEnd - gapStart
  const roll = rng()
  let wanted = 0
  if (span >= 14 && roll > 0.55) {
    wanted = 3
  } else if (span >= 9.6 && roll > 0.34) {
    wanted = 2
  } else if (span >= GROUND_LEAD + MIN_PLATFORM_W + OBSTACLE_TAIL && roll > 0.18) {
    wanted = 1
  }
  if (wanted === 0) {
    return
  }

  const reach = platformReach(config)
  let cursor = gapStart + GROUND_LEAD
  let from = { x: gapStart, w: 0, surface: 0 }
  for (let index = 0; index < wanted; index += 1) {
    let stepGap = index === 0 ? 0 : 0.42 + rng() * (rng() < 0.65 ? 0.5 : 0.9)
    const type = pickType(world, rng)
    const surface = pickSurface(rng, from.surface, reach, index === 0)
    const width = pickWidth(type, surface, rng)
    if (width == null) {
      break
    }
    let x = index === 0 ? cursor : from.x + from.w + stepGap
    if (x + width > gapEnd - OBSTACLE_TAIL) {
      if (index === 0) {
        break
      }
      stepGap = 0.42
      x = from.x + from.w + stepGap
      if (x + width > gapEnd - OBSTACLE_TAIL) {
        break
      }
    }
    const candidate = { x, w: width, surface, y: surface - width * aspectOf(type) }
    const blocked = (world.platforms || []).some((platform) =>
      candidate.x < platform.x + platform.w - 0.05 && candidate.x + candidate.w > platform.x + 0.05)
    if (blocked) {
      break
    }
    const local = Math.abs(runSpeed(config, false, x) - config.speed) < 1e-12
      ? config
      : { ...config, speed: runSpeed(config, false, x) }
    if (!landingFits(from, candidate, local)) {
      const lowered = Math.min(surface, from.surface + (index === 0 ? reach.double : reach.single))
      candidate.surface = Math.max(0.52, lowered)
      candidate.y = candidate.surface - width * aspectOf(type)
      if (candidate.y < 0 || !landingFits(from, candidate, local)) {
        break
      }
    }
    const placed = pushPlatform(world, type, x, candidate.surface, width)
    if (!placed) {
      break
    }
    from = placed
    cursor = placed.x + placed.w
  }
}

/** Footrests in open gaps. Width, height, and which gap is used change with the platform stream. */
export function placePlatforms(world, config = ALLEY_CONFIG) {
  if (!Array.isArray(world.platforms)) {
    world.platforms = []
  }
  if (world.tailX > world.distance + config.lookahead + 30) {
    return world
  }

  const rng = world.platformRng || world.rng || Math.random
  const obstacles = world.obstacles.slice().sort((left, right) => left.x - right.x)
  let edge = world.platformEdge || 10
  for (const obstacle of obstacles) {
    if (obstacle.x > edge + 0.4) {
      fillGap(world, edge, obstacle.x, rng, config)
    }
    edge = Math.max(edge, obstacle.x + obstacle.w)
  }
  world.platformEdge = edge
  world.platforms.sort((left, right) => left.x - right.x || (left.id || 0) - (right.id || 0))
  return world
}
