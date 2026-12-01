import { ALLEY_CONFIG } from './config.js'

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

/** World box of the fence art. The bottom stays on the original anchor, so the picture does not move. */
export function platformSpriteBox(platform) {
  const spec = FOOTREST_LAYOUT[platform.type] || FOOTREST_LAYOUT.footrest
  const bottom = spec.anchorTop - spec.anchorH
  const h = platform.w * (spec.crop.h / spec.crop.w)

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

  const visual = platformSpriteBox({ type, x, w: spec.w })
  const surface = visual.y + visual.h
  world.nextId += 1
  world.platforms.push({
    id: world.nextId,
    type,
    x,
    w: spec.w,
    surface,
    y: visual.y,
    h: visual.h,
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
