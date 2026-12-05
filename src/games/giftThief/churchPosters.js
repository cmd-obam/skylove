import { mulberry32 } from './random.js'

/** Heavenly Love Church.png is 941×1672. */
const POSTER_ASPECT = 1672 / 941

/**
 * A background poster standing on the upper edge of the road.
 * y is the bottom, in meters above the ground.
 */
export const CHURCH_POSTER = {
  width: 0.92,
  height: 0.92 * POSTER_ASPECT,
  roadTop: 0.06,
  lift: 0.05,
  firstMin: 34,
  firstSpan: 18,
  gapMin: 26,
  gapSpan: 18,
  pairChance: 0.5,
  pairGap: 0.55,
}

function posterSeed(seed) {
  let value = (seed ^ 0xc1c0ffee) >>> 0
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d)
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b)
  return (value ^ (value >>> 16)) >>> 0
}

/**
 * Posters whose x overlaps [fromX, toX]. The sequence depends only on the run seed,
 * so scrolling back through the same distance shows the same signs.
 */
export function churchPostersBetween(seed, fromX, toX) {
  if (!Number.isFinite(seed) || !(toX > fromX)) {
    return []
  }

  const rng = mulberry32(posterSeed(seed >>> 0))
  const spec = CHURCH_POSTER
  const posters = []
  let cursor = spec.firstMin + rng() * spec.firstSpan
  let guard = 0

  while (cursor < toX && guard < 500) {
    guard += 1
    const count = rng() < spec.pairChance ? 2 : 1
    const y = spec.roadTop + rng() * spec.lift
    const step = spec.width + spec.pairGap

    for (let index = 0; index < count; index += 1) {
      const x = cursor + index * step
      if (x + spec.width >= fromX && x <= toX) {
        posters.push({ x, y, w: spec.width, h: spec.height })
      }
    }

    cursor += step * (count - 1) + spec.width + spec.gapMin + rng() * spec.gapSpan
  }

  return posters
}
