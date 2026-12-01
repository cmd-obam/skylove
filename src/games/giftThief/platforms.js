import { ALLEY_CONFIG } from './config.js'

/**
 * Snow-crest ratios are the median opaque top inside each crop.
 * surface is the walkable world height. The sprite hangs below that line.
 */
export const FOOTREST_LAYOUT = {
  footrest: {
    w: 1.8,
    surface: 0.58,
    crop: { x: 118, y: 251, w: 1538, h: 496 },
    snowFromTop: 16 / 496,
  },
  footrest2: {
    w: 1.7,
    surface: 1.15,
    crop: { x: 155, y: 260, w: 1463, h: 470 },
    snowFromTop: 14 / 470,
  },
}

export function platformSurface(platform) {
  if (typeof platform?.surface === 'number') {
    return platform.surface
  }
  return (platform?.y || 0) + (platform?.h || 0)
}

/** World box for the fence art. Its snow crest sits on the landing surface. */
export function platformSpriteBox(platform) {
  const spec = FOOTREST_LAYOUT[platform.type] || FOOTREST_LAYOUT.footrest
  const surface = platformSurface(platform)
  const visualH = platform.w * (spec.crop.h / spec.crop.w)
  const visualBottom = surface - (1 - spec.snowFromTop) * visualH

  return {
    x: platform.x,
    y: visualBottom,
    w: platform.w,
    h: visualH,
  }
}

function placeInGap(world, gapStart, gapEnd) {
  const span = gapEnd - gapStart
  const count = world.platformCount || 0
  const type = count % 2 === 0 ? 'footrest' : 'footrest2'
  const spec = FOOTREST_LAYOUT[type]
  const lead = 0.45
  const tail = 2.2
  if (span < spec.w + lead + tail) {
    return
  }

  const x = gapStart + lead
  if (x + spec.w > gapEnd - tail) {
    return
  }

  world.nextId += 1
  world.platforms.push({
    id: world.nextId,
    type,
    x,
    w: spec.w,
    surface: spec.surface,
    y: spec.surface,
    h: 0,
  })
  world.platformCount = count + 1
}

/** Footrest ledges in open gaps. Obstacle spacing and coins stay as they are. */
export function placePlatforms(world, config = ALLEY_CONFIG) {
  if (!Array.isArray(world.platforms)) {
    world.platforms = []
  }
  if (world.tailX > world.distance + config.lookahead + 30) {
    return world
  }

  const obstacles = world.obstacles.slice().sort((left, right) => left.x - right.x)
  let edge = world.platformEdge || 10
  for (const obstacle of obstacles) {
    placeInGap(world, edge, obstacle.x)
    edge = Math.max(edge, obstacle.x + obstacle.w)
  }
  world.platformEdge = edge
  return world
}
