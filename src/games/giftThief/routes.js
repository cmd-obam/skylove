import { ALLEY_CONFIG, runSpeed } from './config.js'
import { bodyHitsObstacle, characterBox, stepKinematics } from './physics.js'
import { climbSurface, FOOTREST_LAYOUT } from './platforms.js'

const DT = 1 / 60
const MIN_W = 1.45
const MAX_W = 2.3

export const ROUTE_PATTERNS = ['step', 'stairs', 'vault']

export function isRoutePattern(id) {
  return ROUTE_PATTERNS.includes(id)
}

function aspectOf(type) {
  const spec = FOOTREST_LAYOUT[type] || FOOTREST_LAYOUT.footrest
  return spec.crop.h / spec.crop.w
}

function distanceForBodyX(bodyX, config) {
  const probe = characterBox({ distance: 0, pose: 'run', y: 0 }, config)
  return bodyX - probe.x
}

function bodyX(state, config) {
  return characterBox(state, config).x
}

function makeState(distance, y, platforms) {
  return {
    distance,
    elapsed: 0,
    y,
    vy: 0,
    onGround: true,
    doubleJumpUsed: false,
    pose: 'run',
    platforms,
  }
}

function makePlatform(type, x, surface, w, role) {
  if (!(w >= MIN_W - 1e-6) || w > MAX_W + 1e-6) {
    return null
  }
  const h = w * aspectOf(type)
  const y = surface - h
  if (y < -1e-6 || surface < 0.52) {
    return null
  }
  return { type, x, y, w, h, surface: y + h, role }
}

function pickWidth(type, surface, rng, low, high) {
  const cap = Math.min(MAX_W, high, surface / aspectOf(type))
  if (cap < low - 1e-6) {
    return null
  }
  return low + rng() * (cap - low)
}

function pickType(rng) {
  return rng() < 0.5 ? 'footrest' : 'footrest2'
}

function makeClothing(x) {
  const spec = ALLEY_CONFIG.obstacles.clothing
  return {
    type: 'clothing',
    kind: spec.kind,
    x,
    y: spec.y,
    w: spec.w,
    h: spec.h,
    hitPad: spec.hitPad || 0,
    solid: spec.solid,
    struck: false,
    pattern: 'vault',
  }
}

function overlaps(a, b) {
  return a.x < b.x + b.w - 0.04 && a.x + a.w > b.x + 0.04
}

function separated(layout) {
  const pieces = [...layout.platforms, ...layout.obstacles]
  for (let index = 0; index < pieces.length; index += 1) {
    for (let other = index + 1; other < pieces.length; other += 1) {
      if (overlaps(pieces[index], pieces[other])) {
        return false
      }
    }
  }
  return layout.platforms.every((platform) => platform.y >= -1e-6)
}

function layoutStep(origin, rng, config) {
  const type = pickType(rng)
  const surface = climbSurface(rng, 0, true, runSpeed(config, true, origin + 8))
  const width = pickWidth(type, surface, rng, 1.5, 2.15)
  if (width == null) {
    return null
  }
  const platform = makePlatform(type, origin + 2.05 + rng() * 1.15, surface, width, 'step')
  if (!platform) {
    return null
  }
  return {
    platforms: [platform],
    obstacles: [],
    tail: platform.x + platform.w + 2.5,
  }
}

function nearMaxWidth(type, surface, rng, high) {
  const cap = Math.min(MAX_W, high, surface / aspectOf(type) - 0.03)
  if (cap < MIN_W - 1e-6) {
    return null
  }
  const low = Math.max(MIN_W, cap - 0.1)
  return low + rng() * (cap - low)
}

function layoutStairs(origin, rng, config) {
  const count = rng() < 0.35 ? 2 : 3
  const fast = runSpeed(config, true, origin + 16)
  const gap = (0.36 + Math.max(0, fast - 3.84) * 0.25) * (0.9 + rng() * 0.2)
  const platforms = []
  let from = 0
  for (let index = 0; index < count; index += 1) {
    const type = pickType(rng)
    const speed = runSpeed(config, true, origin + 8)
    const surface = index === 0
      ? climbSurface(rng, 0, true, speed)
      : Math.min(from + 0.42, climbSurface(rng, from, false, speed))
    const width = nearMaxWidth(type, surface, rng, index === count - 1 ? 2.15 : 1.9)
    if (width == null) {
      return null
    }
    const previous = platforms[index - 1]
    const x = previous
      ? previous.x + previous.w + gap
      : origin + 2.0 + rng() * 0.7
    const platform = makePlatform(type, x, surface, width, 'stairs')
    if (!platform || (previous && platform.surface > previous.surface + 1.15)) {
      return null
    }
    platforms.push(platform)
    from = platform.surface
  }
  const last = platforms[platforms.length - 1]
  return {
    platforms,
    obstacles: [],
    tail: last.x + last.w + 2.4,
  }
}

function layoutVault(origin, rng, config) {
  const type = pickType(rng)
  const slow = runSpeed(config, false, origin)
  const surface = 0.52 + rng() * 0.04
  const width = nearMaxWidth(type, surface, rng, 1.68)
  if (width == null) {
    return null
  }
  const platform = makePlatform(type, origin + 2.15 + rng() * 0.85, surface, width, 'vault')
  if (!platform) {
    return null
  }
  const gap = (0.36 + Math.max(0, slow - 2.4) * 0.42) * (0.94 + rng() * 0.12)
  const obstacle = makeClothing(platform.x + platform.w + gap)
  return {
    platforms: [platform],
    obstacles: [obstacle],
    tail: obstacle.x + obstacle.w,
  }
}

function emptyInput() {
  return { jumpPressed: false, slideHeld: false, pausePressed: false }
}

function hitObstacle(state, obstacles, config) {
  const body = characterBox(state, config)
  return obstacles.find((obstacle) => bodyHitsObstacle(body, obstacle, config)) || null
}

function onPlatform(state, platform, config) {
  return state.onGround
    && Math.abs(state.y - platform.surface) <= 0.02
    && bodyX(state, config) + characterBox(state, config).w > platform.x + 0.02
    && bodyX(state, config) < platform.x + platform.w - 0.02
}

/**
 * One rehearsed hop. A double jump is requested only when the rise needs it.
 * Returns the landing state, or null when this takeoff misses.
 */
function flyHop(speed, from, takeoffDistance, target, platforms, obstacles, config, useDouble) {
  const state = makeState(takeoffDistance - speed * DT, from.y, platforms)
  let jumped = false
  let doubled = false
  let peak = from.y
  const rise = target.surface - from.y

  for (let frame = 0; frame < 280; frame += 1) {
    const input = emptyInput()
    if (!jumped && state.onGround && state.distance + speed * DT >= takeoffDistance - 1e-6) {
      input.jumpPressed = true
    }
    if (
      useDouble
      && jumped
      && !doubled
      && !state.onGround
      && state.vy > 0
      && state.vy <= config.gravity * DT + 1e-6
    ) {
      input.jumpPressed = true
    }
    stepKinematics(state, input, DT, config, speed)
    if (input.jumpPressed && !jumped) {
      jumped = true
    } else if (input.jumpPressed) {
      doubled = true
    }
    peak = Math.max(peak, state.y)
    if (hitObstacle(state, obstacles, config)) {
      return null
    }
    if (jumped && onPlatform(state, target, config)) {
      return {
        state,
        doubled,
        peak,
        rise,
        jumpReset: state.doubleJumpUsed === false && state.onGround,
      }
    }
    if (jumped && state.onGround && state.y <= from.y + 0.02 && state.distance > takeoffDistance + 0.12) {
      return null
    }
  }
  return null
}

function seekHop(speed, from, target, platforms, obstacles, config) {
  const useDouble = target.surface - from.y > config.firstJumpHeight * 0.72
  const startBody = from.platform ? from.platform.x + 0.04 : Math.max(0, target.x - 6.4)
  const endBody = from.platform ? from.platform.x + from.platform.w - 0.04 : target.x + Math.min(0.5, target.w * 0.35)
  const step = from.platform ? 0.05 : 0.1
  for (let body = startBody; body <= endBody + 1e-6; body += step) {
    const landed = flyHop(
      speed,
      from,
      distanceForBodyX(body, config),
      target,
      platforms,
      obstacles,
      config,
      useDouble,
    )
    if (landed) {
      return landed
    }
  }
  return null
}

function crestFrom(speed, platform, platforms, config, useDouble) {
  const takeoff = distanceForBodyX(platform.x + Math.min(0.45, platform.w * 0.25), config)
  const state = makeState(takeoff - speed * DT, platform.surface, platforms)
  let jumped = false
  let doubled = false
  let peak = platform.surface
  for (let frame = 0; frame < 240; frame += 1) {
    const input = emptyInput()
    if (!jumped && state.onGround && state.distance + speed * DT >= takeoff - 1e-6) {
      input.jumpPressed = true
    }
    if (useDouble && jumped && !doubled && !state.onGround && state.vy > 0 && state.vy <= config.gravity * DT + 1e-6) {
      input.jumpPressed = true
    }
    stepKinematics(state, input, DT, config, speed)
    if (input.jumpPressed && !jumped) {
      jumped = true
    } else if (input.jumpPressed) {
      doubled = true
    }
    peak = Math.max(peak, state.y)
    if (jumped && state.onGround && state.y <= platform.surface + 0.02 && state.distance > takeoff + 0.15) {
      break
    }
  }
  return jumped ? peak - platform.surface : 0
}

function flyVault(speed, platform, obstacle, platforms, config, takeoffBody, useDouble) {
  const takeoff = distanceForBodyX(takeoffBody, config)
  const state = makeState(takeoff - speed * DT, platform.surface, platforms)
  let jumped = false
  let doubled = false
  let peak = platform.surface
  for (let frame = 0; frame < 320; frame += 1) {
    const input = emptyInput()
    const box = characterBox(state, config)
    if (!jumped && state.onGround && box.x >= takeoffBody - 1e-6) {
      input.jumpPressed = true
    }
    if (useDouble && jumped && !doubled && !state.onGround && state.vy > 0 && state.vy <= config.gravity * DT + 1e-6) {
      input.jumpPressed = true
    }
    stepKinematics(state, input, DT, config, speed)
    if (input.jumpPressed && !jumped) {
      jumped = true
    } else if (input.jumpPressed) {
      doubled = true
    }
    peak = Math.max(peak, state.y)
    if (hitObstacle(state, [obstacle], config)) {
      return { cleared: false, doubled, peak, state }
    }
    if (jumped && state.onGround && state.y <= 0.02 && box.x > obstacle.x) {
      const landedPast = characterBox(state, config).x > obstacle.x + obstacle.w - 0.02
      return {
        cleared: landedPast && state.doubleJumpUsed === false,
        doubled,
        peak,
        state,
        edge: takeoffBody >= platform.x + platform.w - 0.6,
      }
    }
  }
  return { cleared: false, doubled, peak, state }
}

function seekVault(speed, platform, obstacle, platforms, config, requireSingleFail) {
  let best = null
  const edgeAt = platform.x + platform.w - 0.9
  for (let body = platform.x + 0.08; body <= platform.x + platform.w - 0.04; body += 0.05) {
    const doubled = flyVault(speed, platform, obstacle, platforms, config, body, true)
    if (!doubled.cleared || !doubled.doubled) {
      continue
    }
    if (requireSingleFail) {
      const single = flyVault(speed, platform, obstacle, platforms, config, body, false)
      if (single.cleared) {
        continue
      }
    }
    best = { ...doubled, edge: body >= edgeAt - 1e-6, takeoffBody: body }
  }
  if (!best) {
    return null
  }
  return requireSingleFail && !best.edge ? null : best
}

function walksOff(speed, platform, platforms, obstacles, config) {
  const state = makeState(distanceForBodyX(platform.x + 0.15, config), platform.surface, platforms)
  for (let frame = 0; frame < 360; frame += 1) {
    stepKinematics(state, emptyInput(), DT, config, speed)
    if (hitObstacle(state, obstacles, config)) {
      return false
    }
    const box = characterBox(state, config)
    if (state.onGround && state.y <= 0.02 && box.x > platform.x + platform.w + 0.2) {
      return state.doubleJumpUsed === false
    }
  }
  return false
}

function speedsFor(config, origin) {
  const near = runSpeed(config, false, origin)
  const far = runSpeed(config, false, origin + 16)
  const fever = runSpeed(config, true, origin + 16)
  return [...new Set([near, far, fever].map((speed) => speed.toFixed(6)))].map(Number)
}

/**
 * Replay the route at one horizontal speed.
 * Null means this speed cannot land, clear, or step off safely.
 */
export function rehearseRoute(layout, speed, config = ALLEY_CONFIG, requireSingleFail = true) {
  if (!layout || !separated(layout) || !(speed > 0)) {
    return null
  }

  let from = { y: 0, platform: null }
  let jumpReset = false
  let usedDouble = false
  const obstacles = layout.obstacles || []

  for (const platform of layout.platforms) {
    const landed = seekHop(speed, from, platform, layout.platforms, obstacles, config)
    if (!landed?.jumpReset) {
      return null
    }
    jumpReset = true
    usedDouble = usedDouble || landed.doubled
    from = { y: platform.surface, platform }
  }

  const deck = layout.platforms[0]
  const singleCrest = crestFrom(speed, deck, layout.platforms, config, false)
  const doubleCrest = crestFrom(speed, deck, layout.platforms, config, true)
  if (singleCrest < config.firstJumpHeight * 0.9 || doubleCrest < config.firstJumpHeight + config.secondJumpHeight * 0.75) {
    return null
  }

  const report = {
    landed: true,
    jumpReset,
    usedDouble,
    singleCrest,
    doubleCrest,
    cleared: obstacles.length === 0,
    singleFailed: obstacles.length === 0,
    edgeTakeoff: true,
    dismounted: false,
  }

  if (obstacles.length === 0) {
    report.dismounted = walksOff(speed, layout.platforms[layout.platforms.length - 1], layout.platforms, obstacles, config)
    return report.dismounted ? report : null
  }

  const vault = seekVault(speed, layout.platforms[layout.platforms.length - 1], obstacles[0], layout.platforms, config, requireSingleFail)
  if (!vault) {
    return null
  }
  report.cleared = true
  report.singleFailed = requireSingleFail
  report.edgeTakeoff = Boolean(vault.edge)
  report.usedDouble = true
  report.dismounted = true
  report.jumpReset = vault.cleared
  return report
}

export function routeSpeeds(config, origin) {
  return speedsFor(config, origin)
}

/**
 * A platform route that survives every speed the player can have there, including fever.
 * Null when no random layout in this attempt is actually playable.
 */
export function buildRoute(kind, origin, rng, config = ALLEY_CONFIG) {
  if (!isRoutePattern(kind) || !(origin >= 0)) {
    return null
  }
  const speeds = speedsFor(config, origin)
  const lay = kind === 'vault' ? layoutVault : kind === 'stairs' ? layoutStairs : layoutStep
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const layout = lay(origin, rng, config)
    if (!layout) {
      continue
    }
    const band = speeds[0]
    const playable = speeds.every((speed) => rehearseRoute(layout, speed, config, speed === band))
    if (playable) {
      return {
        ...layout,
        pattern: kind,
        route: true,
        parts: layout.obstacles.map((obstacle) => obstacle.type),
        gap: 0,
        open: 0,
        innerGap: 0,
      }
    }
  }
  return null
}
