import { cautionParts, feetMeetSolid, jumpSpeed } from './config.js'

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function groundHit(obstacle, config) {
  if (obstacle.kind !== 'ground') {
    return { x: obstacle.x, y: obstacle.y, w: obstacle.w, h: obstacle.h }
  }

  const inset = config.groundInset
  return {
    x: obstacle.x + inset,
    y: obstacle.y,
    w: Math.max(0.12, obstacle.w - inset * 2),
    h: Math.max(0.12, obstacle.h - inset),
  }
}

/** True on the airborne frame where a second jump matches the trail. */
export function wantsDoubleJump(vy, gravity, dt) {
  return vy > 0 && vy <= gravity * dt + 1e-9
}

/**
 * Same integrator as the runner: set jump speed, then gravity, then horizontal speed.
 * The optional second jump replaces vertical speed near the first apex.
 */
export function sampleJump(config, { doubleJump = false, dt = 1 / 60 } = {}) {
  let y = 0
  let vy = jumpSpeed(config.firstJumpHeight, config.gravity, dt)
  let s = 0
  let armed = doubleJump
  const samples = []

  for (let frame = 0; frame < 1200; frame += 1) {
    if (armed && wantsDoubleJump(vy, config.gravity, dt)) {
      vy = jumpSpeed(config.secondJumpHeight, config.gravity, dt)
      armed = false
    }

    vy -= config.gravity * dt
    y += vy * dt
    s += config.speed * dt

    if (y <= 0) {
      samples.push({ s, y: 0 })
      break
    }

    samples.push({ s, y })
  }

  return samples
}

export function feetAt(samples, s) {
  if (s <= 0 || samples.length === 0) {
    return 0
  }

  const last = samples[samples.length - 1]
  if (s >= last.s) {
    return 0
  }

  let previous = { s: 0, y: 0 }
  for (const sample of samples) {
    if (sample.s >= s) {
      const span = sample.s - previous.s
      const t = span === 0 ? 1 : (s - previous.s) / span
      return previous.y + (sample.y - previous.y) * t
    }
    previous = sample
  }

  return 0
}

function clearanceCenter(samples, windowHalf, minFeet) {
  const end = samples[samples.length - 1]?.s ?? 0
  let best = null

  for (let s = windowHalf; s <= end - windowHalf; s += 0.02) {
    let low = Infinity
    for (let probe = s - windowHalf; probe <= s + windowHalf + 0.0001; probe += 0.02) {
      low = Math.min(low, feetAt(samples, probe))
    }
    if (low + 1e-6 >= minFeet && (best === null || low > best.low)) {
      best = { s, low }
    }
  }

  return best
}

function solidWindow(obstacle, config, samples) {
  const end = samples[samples.length - 1]?.s ?? 0
  const width = config.runBox.w
  const align = config.runBox.align ?? width
  const center = obstacle.x + obstacle.w / 2
  const solidLeft = obstacle.x
  const solidRight = obstacle.x + obstacle.w
  let best = null

  for (let aligned = 0.02; aligned <= end; aligned += 0.02) {
    let blocked = false
    let sawLeft = false
    let sawRight = false
    let low = Infinity
    const points = [{ s: 0, y: 0 }, ...samples]

    for (const point of points) {
      const left = center + (point.s - aligned) - width / 2 + (align - width) / 2
      const right = left + width
      if (right <= solidLeft + 1e-6) {
        sawLeft = true
      }
      if (left >= solidRight - 1e-6) {
        sawRight = true
      }
      if (right > solidLeft && left < solidRight) {
        low = Math.min(low, point.y)
      }
      if (feetMeetSolid(obstacle, left, right, point.y)) {
        blocked = true
        break
      }
    }

    if (!blocked && sawLeft && sawRight && (best === null || low > best.low)) {
      best = { s: aligned, low }
    }
  }

  return best
}

function feetBlocked(obstacle, left, right, feet) {
  if (obstacle.solid?.length) {
    return feetMeetSolid(obstacle, left, right, feet)
  }
  if (right <= obstacle.x || left >= obstacle.x + obstacle.w) {
    return false
  }
  return feet < (obstacle.y || 0) + obstacle.h
}

/** One double-jump window that clears every listed solid. */
function spanWindow(obstacles, config, samples) {
  const end = samples[samples.length - 1]?.s ?? 0
  const width = config.runBox.w
  const align = config.runBox.align ?? width
  const solidLeft = Math.min(...obstacles.map((item) => item.x))
  const solidRight = Math.max(...obstacles.map((item) => item.x + item.w))
  const center = (solidLeft + solidRight) / 2
  let best = null

  for (let aligned = 0.02; aligned <= end; aligned += 0.02) {
    let blocked = false
    let sawLeft = false
    let sawRight = false
    let low = Infinity
    const points = [{ s: 0, y: 0 }, ...samples]

    for (const point of points) {
      const left = center + (point.s - aligned) - width / 2 + (align - width) / 2
      const right = left + width
      if (right <= solidLeft + 1e-6) {
        sawLeft = true
      }
      if (left >= solidRight - 1e-6) {
        sawRight = true
      }
      if (right > solidLeft && left < solidRight) {
        low = Math.min(low, point.y)
      }
      if (obstacles.some((item) => feetBlocked(item, left, right, point.y))) {
        blocked = true
        break
      }
    }

    if (!blocked && sawLeft && sawRight && (best === null || low > best.low)) {
      best = { s: aligned, low }
    }
  }

  return best
}

function jumpWindow(obstacle, config, samples) {
  if (obstacle.solid?.length) {
    return solidWindow(obstacle, config, samples)
  }

  const hit = groundHit(obstacle, config)
  const windowHalf = obstacle.w / 2 + config.runBox.w / 2
  return clearanceCenter(samples, windowHalf, hit.y + hit.h)
}

function jumpTrail(obstacle, config, samples) {
  const hit = groundHit(obstacle, config)
  const apex = samples.reduce((best, sample) => (sample.y > best.y ? sample : best), samples[0])
  const aligned = jumpWindow(obstacle, config, samples) ?? { s: apex.s, low: apex.y }
  const center = obstacle.x + obstacle.w / 2
  const end = samples[samples.length - 1].s + config.coinLanding
  const coins = []

  for (let s = -config.coinApproach; s <= end + 0.001; s += config.coinSpacing) {
    const feet = feetAt(samples, s)
    const y = feet + config.coinLift
    const x = center + (s - aligned.s) - config.coin.w / 2
    const coin = { x, y, w: config.coin.w, h: config.coin.h, pattern: obstacle.type }
    const bodyTop = feet + config.runBox.h
    const coinTop = y + config.coin.h
    if (coinTop <= feet + 0.001 || y >= bodyTop - 0.001) {
      continue
    }
    if (overlaps(coin, hit)) {
      continue
    }
    coins.push({ x, y, pattern: obstacle.type })
  }

  return {
    coins,
    takeoffDistance: center - aligned.s - config.characterLead - config.runBox.w / 2,
    align: aligned.s,
  }
}

function slideTrail(obstacle, config) {
  const start = obstacle.x - config.slideLead
  const wireEnd = obstacle.x + obstacle.w
  const riseStart = wireEnd + config.slideTail
  const end = riseStart + config.slideRise
  const coins = []

  const parts = cautionParts(obstacle)
  for (let x = start; x <= end + 0.001; x += config.coinSpacing) {
    const t = x <= riseStart ? 0 : Math.min(1, (x - riseStart) / config.slideRise)
    const y = config.slideCoinY + (config.runCoinY - config.slideCoinY) * t
    const coin = { x, y, w: config.coin.w, h: config.coin.h }
    if (overlaps(coin, parts.left) || overlaps(coin, parts.right) || overlaps(coin, parts.bar)) {
      continue
    }
    coins.push({ x, y, pattern: obstacle.type })
  }

  return { coins, takeoffDistance: null, align: null }
}

/** One arch over two small bins that are placed as a single double-jump pattern. */
export function pairCoinTrail(first, second, config, { minX = -Infinity } = {}) {
  const samples = sampleJump(config, { doubleJump: true })
  const obstacles = [first, second]
  const solidLeft = first.x
  const solidRight = second.x + second.w
  const center = (solidLeft + solidRight) / 2
  const aligned = spanWindow(obstacles, config, samples)
    ?? { s: samples.reduce((best, sample) => (sample.y > best.y ? sample : best), samples[0]).s, low: 0 }
  const end = samples[samples.length - 1].s + config.coinLanding
  const coins = []

  for (let s = -config.coinApproach; s <= end + 0.001; s += config.coinSpacing) {
    const feet = feetAt(samples, s)
    const y = feet + config.coinLift
    const x = center + (s - aligned.s) - config.coin.w / 2
    const coin = { x, y, w: config.coin.w, h: config.coin.h, pattern: 'pair' }
    const bodyTop = feet + config.runBox.h
    if (y + config.coin.h <= feet + 0.001 || y >= bodyTop - 0.001) {
      continue
    }
    if (obstacles.some((item) => overlaps(coin, groundHit(item, config)))) {
      continue
    }
    coins.push(coin)
  }

  return {
    coins: coins.filter((coin) => coin.x >= minX + 0.05),
    takeoffDistance: center - aligned.s - config.characterLead - config.runBox.w / 2,
    align: aligned.s,
    doubleJump: true,
  }
}

/** Coins for one obstacle, spaced along the jump or slide the player actually uses. */
export function coinTrail(obstacle, config, { minX = -Infinity } = {}) {
  const hitTop = obstacle.kind === 'ground' ? obstacle.h - (config.groundInset || 0) : 0
  let doubleJump = hitTop > config.firstJumpHeight
  let samples = obstacle.kind === 'overhead' ? null : sampleJump(config, { doubleJump })
  if (samples && !doubleJump && !jumpWindow(obstacle, config, samples)) {
    doubleJump = true
    samples = sampleJump(config, { doubleJump: true })
  }
  const trail = obstacle.kind === 'overhead'
    ? slideTrail(obstacle, config)
    : jumpTrail(obstacle, config, samples)

  trail.doubleJump = doubleJump
  trail.coins = trail.coins.filter((coin) => coin.x >= minX + 0.05)
  return trail
}
