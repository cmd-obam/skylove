import { ALLEY_CONFIG } from './config.js'

const FOOTREST = { type: 'footrest', w: 1.8, h: 0.18, top: 0.82 }
const FOOTREST2 = { type: 'footrest2', w: 1.7, h: 0.18, top: 1.58 }

function placeInGap(world, gapStart, gapEnd) {
  const span = gapEnd - gapStart
  const count = world.platformCount || 0
  const spec = count % 2 === 0 ? FOOTREST : FOOTREST2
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
    type: spec.type,
    x,
    y: spec.top - spec.h,
    w: spec.w,
    h: spec.h,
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
