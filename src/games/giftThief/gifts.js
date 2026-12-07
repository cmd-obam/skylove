/** Gift boxes replace a few coins. The count is fixed per 100m and stable for a seed. */

export const GIFT_BAND_METERS = 100
const GIFT_MIN = 3
const GIFT_MAX = 4
const SLOT_MATCH_METERS = 6

function mix(seed, band) {
  let hash = (seed >>> 0) ^ Math.imul((band + 1) >>> 0, 0x9e3779b1)
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d)
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b)
  return (hash ^ (hash >>> 16)) >>> 0
}

export function giftQuota(seed, band) {
  return GIFT_MIN + (mix(seed, band) % (GIFT_MAX - GIFT_MIN + 1))
}

/** Evenly spaced targets inside the band, nudged a little so the line is not a grid. */
export function giftTargets(seed, band, quota = giftQuota(seed, band)) {
  const start = band * GIFT_BAND_METERS
  const roll = mix(seed, band + 4099)
  const targets = []
  for (let index = 0; index < quota; index += 1) {
    const base = (index + 1) / (quota + 1)
    const nudge = (((roll >>> (index * 3)) & 7) / 7 - 0.5) * 0.05
    const along = Math.min(0.9, Math.max(0.1, base + nudge))
    targets.push(start + along * GIFT_BAND_METERS)
  }
  return targets
}

function markKey(band, index) {
  return `${band}:${index}`
}

/**
 * Turn the coin nearest each target into a gift once that part of the course exists.
 * A collected gift is not replaced. Coins removed before this runs, such as the church
 * front, never take a slot, so a later coin still fills the quota.
 */
export function ensureGifts(world) {
  const seed = world?.seed
  if (!world || !Number.isInteger(seed)) {
    return world
  }

  const horizon = Math.max(world.tailX || 0, world.distance || 0)
  if (!(horizon > 1)) {
    return world
  }

  world.giftMarks = world.giftMarks || {}
  const lastBand = Math.floor((horizon - 0.01) / GIFT_BAND_METERS)

  for (let band = 0; band <= lastBand; band += 1) {
    const start = band * GIFT_BAND_METERS
    const end = start + GIFT_BAND_METERS
    const quota = giftQuota(seed, band)
    const targets = giftTargets(seed, band, quota)
    const reached = world.coinItems.filter((coin) => coin.x >= start && coin.x < end)
    if (reached.length === 0) {
      continue
    }
    const maxX = reached.reduce((max, coin) => Math.max(max, coin.x), start)

    targets.forEach((slot, index) => {
      const key = markKey(band, index)
      if (world.giftMarks[key]) {
        return
      }
      if (maxX + 0.05 < slot) {
        return
      }
      let best = null
      let bestDist = Infinity
      for (const coin of reached) {
        if (coin.type === 'gift') {
          continue
        }
        const dist = Math.abs(coin.x - slot)
        if (dist < bestDist) {
          best = coin
          bestDist = dist
        }
      }
      if (!best || bestDist > 28) {
        return
      }
      const bandClosed = horizon >= end - 0.5
      if (!bandClosed && best.x + 0.45 < slot) {
        return
      }
      best.type = 'gift'
      world.giftMarks[key] = best.id
    })
  }

  return world
}
