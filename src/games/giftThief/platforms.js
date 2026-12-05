import { sampleJump } from './coins.js'
import { overlapsChurchQuiet } from './churchPosters.js'
import { ALLEY_CONFIG, runSpeed } from './config.js'
import { landsWithSingleJump } from './hop.js'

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

function landingFits(from, platform, config) {
  if (platform.y < -1e-6 || !(platform.surface >= 0.52)) {
    return false
  }
  const gap = from.w > 0.2 ? platform.x - (from.x + from.w) : platform.x - (from.x || 0)
  if (from.w > 0.2 && (gap < 0.32 || gap > 0.95)) {
    return false
  }
  const band = config.speed
  const fever = band * (config.feverSpeedMultiplier || 1)
  return landsWithSingleJump(from, platform, band, config)
    && landsWithSingleJump(from, platform, fever, config)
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

export function climbSurface(rng, fromSurface, first, speed = 2.4) {
  const fast = Math.min(1, Math.max(0, (speed - 2.4) / 6))
  if (first || fromSurface <= 0.001) {
    const top = 0.7 - fast * 0.14
    return top - 0.06 + rng() * 0.06
  }
  const rise = Math.max(0.22, 0.36 - fast * 0.12)
  return fromSurface + rise + rng() * 0.04
}

function surfaceSteps(desired, floor) {
  const steps = []
  for (let surface = desired; surface >= floor - 1e-6; surface -= 0.04) {
    steps.push(Number(surface.toFixed(3)))
  }
  return steps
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

  let cursor = gapStart + GROUND_LEAD
  let from = { x: gapStart, w: 0, surface: 0 }
  for (let index = 0; index < wanted; index += 1) {
    let stepGap = index === 0 ? 0 : 0.4 + rng() * 0.28
    const type = pickType(world, rng)
    const first = index === 0
    const localSpeed = runSpeed(config, false, cursor)
    const desired = climbSurface(rng, from.surface, first, localSpeed)
    const fast = Math.min(1, Math.max(0, (localSpeed - 2.4) / 6))
    const floor = first ? 0.52 + (1 - fast) * 0.08 : from.surface + 0.18
    const local = Math.abs(localSpeed - config.speed) < 1e-12
      ? config
      : { ...config, speed: localSpeed }
    let placed = null
    for (const surface of surfaceSteps(desired, floor)) {
      const width = pickWidth(type, surface, rng)
      if (width == null) {
        continue
      }
      let x = first ? cursor : from.x + from.w + stepGap
      if (x + width > gapEnd - OBSTACLE_TAIL) {
        if (first) {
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
      if (
        blocked
        || overlapsChurchQuiet(world.churchQuiet, x, width)
        || candidate.y < 0
        || !landingFits(from, candidate, local)
      ) {
        continue
      }
      placed = pushPlatform(world, type, x, candidate.surface, width)
      if (placed) {
        break
      }
    }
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
