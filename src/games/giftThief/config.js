/**
 * Stage 1 alley, in meters and seconds.
 * Jump heights stay independent of run speed.
 * Coin trails follow these jump values; fever starts at FEVER_COIN_GOAL.
 */
export const FEVER_COIN_GOAL = 50

/**
 * Feet, bins, and landings share this fraction of the view height.
 * It is the asphalt row in the 724px street panels. Touch controls do not move it.
 */
export const ROAD_GROUND_RATIO = 0.84

/** Caution Slip.png cropped to the barricade. openingPx is the clear gap under the bar. */
export const CAUTION_SLIP = {
  crop: { x: 14, y: 72, w: 1508, h: 847 },
  openingPx: 507,
  // Opaque A-frame legs, as fractions of the crop width.
  legs: { left: [0.0371, 0.1711], right: [0.8296, 0.9615] },
}

/** Bar plus the two legs. The bar underside stays on obstacle.y. */
export function cautionParts(obstacle) {
  const barY = obstacle.y
  const leg = (span) => ({
    x: obstacle.x + obstacle.w * span[0],
    y: 0,
    w: obstacle.w * (span[1] - span[0]),
    h: barY,
  })

  return {
    left: leg(CAUTION_SLIP.legs.left),
    right: leg(CAUTION_SLIP.legs.right),
    bar: { x: obstacle.x, y: barY, w: obstacle.w, h: obstacle.h },
  }
}

/** World size that keeps the bar underside on barY and the feet on the ground. */
export function cautionSlipBox(barY = 0.6) {
  const { crop, openingPx } = CAUTION_SLIP
  const h = barY * (crop.h / openingPx)
  const w = h * (crop.w / crop.h)
  return { w, h }
}

const CAUTION_BOX = cautionSlipBox(0.6)

export const ALLEY_CONFIG = {
  speed: 2.4,
  gravity: 22,
  firstJumpHeight: 0.825,
  secondJumpHeight: 1.05,
  characterLead: 2.15,
  runnerScale: 0.75,
  runBox: { w: 0.23 * 0.85, h: 0.75 * 0.85, align: 0.23 },
  slideBox: { w: 0.39 * 0.85, h: 0.26 * 0.85, align: 0.39 },
  maxDt: 0.05,
  lookahead: 42,
  firstObstacleAt: 16,
  minGap: 0.45,
  reactionTime: 0.25,
  gapJitter: 1.15,
  hitFlash: 0.4,
  groundInset: 0,
  hearts: 3,
  feverDuration: 10,
  feverSpeedMultiplier: 1.6,
  invulnerableTime: 1.2,
  coinSpacing: 0.5,
  coinApproach: 5.2,
  coinLanding: 3.4,
  coinLift: 0.5,
  slideCoinY: 0.08,
  slideLead: 2.8,
  slideTail: 1.4,
  slideRise: 2.1,
  runCoinY: 0.5,
  obstacles: {
    trash: {
      kind: 'ground',
      w: 0.554,
      h: 0.65,
      y: 0,
      hitPad: 0.075,
      // Solid body inside the opaque can. The wide band is the bin, the narrow band is the lid.
      // Tops stay under the single-jump arc at 2.4m/s; the sprite itself is unchanged.
      solid: [
        [0.08, 0.92, 0.5],
        [0.34, 0.66, 0.8],
      ],
    },
    recycling: {
      kind: 'ground',
      w: 0.52,
      h: 0.6,
      y: 0,
      hitPad: 0.074,
      solid: [
        [0.08, 0.92, 0.55],
        [0.32, 0.68, 0.86],
      ],
    },
    clothing: {
      kind: 'ground',
      w: 1.24 * 0.8,
      h: 1.42 * 0.8,
      y: 0,
      hitPad: 0.063,
      // Opaque body of Clothing.png, drawn at 80% of the previous world size.
      // The tall core is the lid; the wide band is the bin. Feet stay on y = 0.
      solid: [
        [0.08, 0.92, 0.42],
        [0.29, 0.71, 0.78],
      ],
    },
    // Caution Slip barricade. y is the underside of the sign; the picture stands on the ground.
    // Crawl hold frames put the pom-pom at 0.553m, so 0.60m clears the tip
    // and stays under the standing hit box (0.6375m).
    wire: { kind: 'overhead', w: CAUTION_BOX.w, h: 6, y: 0.6 },
  },
  coin: { w: 0.32, h: 0.32 },
}

/**
 * True when the feet cut a solid column of a bin.
 * Bands are [start, end, top] fractions of the sprite. No band means use the rectangle instead.
 * Feet above every overlapping column clear it, even if the rectangles would still overlap.
 */
export function feetMeetSolid(obstacle, left, right, feet) {
  const columns = obstacle?.solid
  if (!columns?.length) {
    return false
  }

  const base = obstacle.y || 0
  for (const [start, end, top] of columns) {
    const x0 = obstacle.x + obstacle.w * start
    const x1 = obstacle.x + obstacle.w * end
    if (right <= x0 || left >= x1) {
      continue
    }
    if (feet < base + obstacle.h * top - 1e-4) {
      return true
    }
  }

  return false
}

export function jumpSpeed(height, gravity = ALLEY_CONFIG.gravity, dt = 0) {
  const analytic = Math.sqrt(2 * gravity * height)
  if (!(dt > 0)) {
    return analytic
  }
  // The launch frame applies gravity before moving, so half a step restores the target rise.
  return analytic + gravity * dt * 0.5
}

/** One coat for running, jumping, double jumping, and sliding. */
export const RUNNER_COLORS = {
  coat: '#d64545',
  skin: '#f0c9a0',
  legs: '#243044',
  hat: '#f4f7fb',
}

export function runnerCoat() {
  return RUNNER_COLORS.coat
}

/** 0 through 100 are step 0. 101 through 200 are step 1. */
export function speedStep(distance) {
  if (!Number.isFinite(distance) || distance <= 100) {
    return 0
  }

  return Math.floor((distance - 1) / 100)
}

/**
 * Speed multiplier. 1 through 100 stay at 1.
 * 101 through 200 are 1.1, 201 through 300 are 1.2, and so on.
 */
export function speedMultiplier(distance) {
  return 1 + 0.1 * speedStep(distance)
}

/**
 * World speed. The base pace is config.speed, then speedMultiplier.
 * Fever multiplies that band once. It is not applied inside the band again.
 */
export function runSpeed(config = ALLEY_CONFIG, feverActive = false, distance = 0) {
  const fever = feverActive ? config.feverSpeedMultiplier : 1
  return config.speed * speedMultiplier(distance) * fever
}

/**
 * Keep the runner on the left and inside the sky.
 * A tall window must not enlarge the world until the runner sits in the middle
 * and obstacles pass through a few meters of view.
 */
export function pixelsPerMeter(viewWidth, viewHeight = viewWidth, config = ALLEY_CONFIG) {
  // 0.24 keeps the world scale that 0.48 produced for the previous 1.5m runner.
  const byHeight = (viewHeight * 0.24) / (config.runnerScale || config.runBox.h)
  const byLead = (viewWidth * 0.24) / config.characterLead
  return Math.min(byHeight, byLead)
}
