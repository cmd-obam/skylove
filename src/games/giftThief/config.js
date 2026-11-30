/**
 * Stage 1 alley, in meters and seconds.
 * Jump heights are independent so the first hop and the double hop can be tuned apart.
 * `coins` is reserved for a later fever; reaching 30 does not start one in this stage.
 */
export const FEVER_COIN_GOAL = 30

export const ALLEY_CONFIG = {
  speed: 10,
  gravity: 22,
  firstJumpHeight: 1.2,
  secondJumpHeight: 0.85,
  characterLead: 2.15,
  runBox: { w: 0.46, h: 1.5 },
  slideBox: { w: 0.78, h: 0.52 },
  maxDt: 0.05,
  lookahead: 28,
  firstObstacleAt: 14,
  minGap: 8,
  tallGap: 11,
  mixedGap: 9.5,
  gapJitter: 3.2,
  hitFlash: 0.4,
  groundInset: 0.04,
  obstacles: {
    trash: { kind: 'ground', w: 0.62, h: 0.7, y: 0 },
    recycling: { kind: 'ground', w: 0.78, h: 0.98, y: 0 },
    clothing: { kind: 'ground', w: 0.86, h: 1.42, y: 0 },
    wire: { kind: 'overhead', w: 1.55, h: 6, y: 1.05 },
  },
  coin: { w: 0.32, h: 0.32 },
  coinHeights: [0.42, 1.62, 2.9],
}

export function jumpSpeed(height, gravity = ALLEY_CONFIG.gravity) {
  return Math.sqrt(2 * gravity * height)
}

/**
 * Keep the runner on the left and inside the sky.
 * A tall window must not enlarge the world until the runner sits in the middle
 * and obstacles pass through a few meters of view.
 */
export function pixelsPerMeter(viewWidth, viewHeight = viewWidth, config = ALLEY_CONFIG) {
  const byHeight = (viewHeight * 0.34) / config.runBox.h
  const byLead = (viewWidth * 0.18) / config.characterLead
  return Math.min(byHeight, byLead)
}
