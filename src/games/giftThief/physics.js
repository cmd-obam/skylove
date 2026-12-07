import { ALLEY_CONFIG, FEVER_COIN_GOAL, cautionParts, feetMeetSolid, jumpSpeed, runSpeed } from './config.js'
import { placePlatforms, platformSurface } from './platforms.js'
import { createCourseSeed, createCourseStreams, mulberry32 } from './random.js'
import { churchQuietZones, overlapsChurchQuiet } from './churchPosters.js'
import { ensureGifts } from './gifts.js'
import { commitGroundCoins, settlePlatformCoins, spawnAhead } from './spawn.js'

export function createWorld({
  seed,
  rng,
  platformRng,
  coinRng,
  nextId = 1,
  tailX = 0,
  obstacles = [],
  coinItems = [],
  platforms = [],
  platformEdge = 0,
  platformCount = 0,
  distance = 0,
  coins = 0,
  gifts = 0,
  hearts = ALLEY_CONFIG.hearts,
  feverActive = false,
  feverCharge = 0,
  feverTimeLeft = 0,
  projectileImmune = false,
  invulnerableTime = 0,
  gameOver = false,
  gameOverReason = '',
} = {}) {
  const courseSeed = Number.isInteger(seed) ? (seed >>> 0) : (rng ? null : createCourseSeed())
  const streams = courseSeed == null ? null : createCourseStreams(courseSeed)

  return {
    distance,
    elapsed: 0,
    y: 0,
    vy: 0,
    onGround: true,
    doubleJumpUsed: false,
    pose: 'run',
    coins,
    gifts,
    hearts,
    feverActive,
    feverCharge,
    feverTimeLeft,
    projectileImmune,
    invulnerableTime,
    gameOver,
    gameOverReason,
    hitFlash: 0,
    hits: 0,
    obstacles,
    coinItems,
    platforms,
    platformEdge,
    platformCount,
    tailX,
    lastType: null,
    nextId,
    seed: streams?.seed ?? (Number.isInteger(seed) ? (seed >>> 0) : null),
    rng: rng || streams?.obstacle || Math.random,
    platformRng: platformRng || streams?.platform || mulberry32(0x504c4154),
    coinRng: coinRng || streams?.coin || mulberry32(0x434f494e),
    recentPatterns: [],
    pendingGroundCoins: [],
    platformRecent: [],
  }
}

export function isProjectileKind(kind) {
  return kind === 'projectile' || kind === 'crow' || kind === 'snowball'
}

/**
 * Pits end the run immediately, including during fever.
 * feverActive is the whole-duration shield for obstacles, snowballs, and crows.
 * invulnerableTime is only the short window after a normal hit, and it does not replace fever.
 */
export function resolveHazard(world, hazard, config = ALLEY_CONFIG) {
  if (!hazard || world.gameOver) {
    return world
  }

  if (hazard.kind === 'pit') {
    return { ...world, gameOver: true, gameOverReason: 'pit' }
  }

  const hurts = isProjectileKind(hazard.kind) || hazard.kind === 'ground' || hazard.kind === 'overhead'
  if (!hurts) {
    return world
  }

  if (world.feverActive) {
    return world
  }

  if (world.invulnerableTime > 0) {
    return world
  }

  const hearts = Math.max(0, world.hearts - 1)
  return {
    ...world,
    hearts,
    hits: world.hits + 1,
    hitFlash: config.hitFlash,
    invulnerableTime: config.invulnerableTime,
    gameOver: hearts <= 0,
    gameOverReason: hearts <= 0 ? 'hearts' : world.gameOverReason,
  }
}

export function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

export function characterBox(world, config = ALLEY_CONFIG) {
  const box = world.pose === 'slide' ? config.slideBox : config.runBox
  const align = box.align ?? box.w

  return {
    x: world.distance + config.characterLead + (align - box.w) / 2,
    y: world.y,
    w: box.w,
    h: box.h,
  }
}

function solidColumns(obstacle, config) {
  if (obstacle?.solid?.length) {
    return obstacle.solid
  }
  return config.obstacles?.[obstacle?.type]?.solid
}

/** Body against the real bin columns, or the padded rectangle for every other hazard. */
export function bodyHitsObstacle(body, obstacle, config = ALLEY_CONFIG) {
  const solid = solidColumns(obstacle, config)
  if (obstacle?.kind === 'ground' && solid?.length) {
    return feetMeetSolid({ ...obstacle, solid }, body.x, body.x + body.w, body.y)
  }

  if (obstacle.kind === 'overhead') {
    const parts = cautionParts(obstacle)
    if (boxesOverlap(body, parts.bar)) {
      return true
    }
    // A body as short as the slide box clears the legs and the bar.
    // Anything taller hits a leg on the way into the opening.
    if (body.h <= config.slideBox.h + 1e-4) {
      return false
    }
    return boxesOverlap(body, parts.left) || boxesOverlap(body, parts.right)
  }

  const direct = obstacle.kind === 'pit' || isProjectileKind(obstacle.kind)
  return boxesOverlap(body, direct ? obstacle : obstacleHitbox(obstacle, config))
}

export function obstacleHitbox(obstacle, config = ALLEY_CONFIG) {
  if (obstacle.kind !== 'ground') {
    return { x: obstacle.x, y: obstacle.y, w: obstacle.w, h: obstacle.h }
  }

  const inset = config.groundInset
  const pad = obstacle.hitPad || 0

  return {
    x: obstacle.x + inset + obstacle.w * pad,
    y: obstacle.y,
    w: Math.max(0.12, obstacle.w * (1 - pad * 2) - inset * 2),
    h: Math.max(0.12, obstacle.h - inset),
  }
}

function bodySpan(state, config) {
  const box = characterBox(state, config)
  return { left: box.x, right: box.x + box.w }
}

function groundSupport(state, config) {
  const { left, right } = bodySpan(state, config)
  let support = 0
  for (const platform of state.platforms || []) {
    const surface = platformSurface(platform)
    if (right <= platform.x || left >= platform.x + platform.w) {
      continue
    }
    if (Math.abs(state.y - surface) <= 0.08) {
      support = Math.max(support, surface)
    }
  }
  return support
}

function crossedPlatform(state, y0, config) {
  const { left, right } = bodySpan(state, config)
  let floor = -1
  for (const platform of state.platforms || []) {
    const surface = platformSurface(platform)
    if (right <= platform.x || left >= platform.x + platform.w) {
      continue
    }
    // Feet must already be on or above the snow line, then pass down through it.
    if (y0 >= surface - 1e-4 && state.y <= surface && surface > floor) {
      floor = surface
    }
  }
  return floor
}

/**
 * Jump, slide, and run for one frame.
 * A second jump replaces vertical speed, so the extra rise is measured from the current height.
 * Slide lowers the hit box in the air as well as on the ground.
 * A slide pose swallows jump input, so it cannot start a hop or stay queued for the landing.
 */
export function stepKinematics(state, input, dt, config = ALLEY_CONFIG, speed = config.speed) {
  const safeDt = Math.min(config.maxDt, dt)
  if (!(safeDt > 0)) {
    return state
  }

  const sliding = state.pose === 'slide'
  const jumpPressed = Boolean(input?.jumpPressed) && !sliding
  const slideHeld = Boolean(input?.slideHeld)
  const support = groundSupport(state, config)
  if (state.onGround && state.y > support + 0.03) {
    state.onGround = false
  }

  if (jumpPressed && state.onGround) {
    state.vy = jumpSpeed(config.firstJumpHeight, config.gravity, safeDt)
    state.onGround = false
    state.doubleJumpUsed = false
    state.pose = 'jump'
  } else if (jumpPressed && !state.onGround && !state.doubleJumpUsed) {
    state.vy = jumpSpeed(config.secondJumpHeight, config.gravity, safeDt)
    state.onGround = false
    state.doubleJumpUsed = true
    state.pose = 'double'
  }

  if (!state.onGround) {
    if (slideHeld) {
      state.pose = 'slide'
    } else if (state.pose === 'slide') {
      state.pose = state.doubleJumpUsed ? 'double' : 'jump'
    }

    const y0 = state.y
    state.vy -= config.gravity * safeDt
    state.y += state.vy * safeDt

    const floor = state.y <= 0 ? 0 : state.vy <= 0 ? crossedPlatform(state, y0, config) : -1
    if (floor >= 0 && state.y <= floor) {
      state.y = floor
      state.vy = 0
      state.onGround = true
      state.doubleJumpUsed = false
      state.pose = slideHeld ? 'slide' : 'run'
    }
  } else if (slideHeld) {
    state.y = groundSupport(state, config)
    state.vy = 0
    state.pose = 'slide'
  } else {
    state.y = groundSupport(state, config)
    state.vy = 0
    state.pose = 'run'
  }

  state.distance += speed * safeDt
  state.elapsed += safeDt
  return state
}

/**
 * Advance one frame.
 * Jump count follows ground contact: the first hop leaves the ground,
 * one extra hop is allowed anywhere in the air, and landing clears it.
 * Paused, game over, or zero dt leaves the world untouched.
 * Fever duration uses the same dt as movement. Coins collected during fever do not charge it.
 */
function dropChurchClutter(world) {
  const zones = world.churchQuiet
  if (!zones?.length) {
    return
  }
  const keep = (item) => !overlapsChurchQuiet(zones, item.x, item.w)
  world.obstacles = world.obstacles.filter(keep)
  world.platforms = (world.platforms || []).filter(keep)
  world.coinItems = world.coinItems.filter(keep)
}

export function stepWorld(world, input, dt, config = ALLEY_CONFIG, view = null) {
  if (world.gameOver || !input || input.paused || !(dt > 0)) {
    return world
  }

  const next = {
    ...world,
    obstacles: world.obstacles.map((item) => ({ ...item })),
    coinItems: world.coinItems.map((item) => ({ ...item })),
    platforms: (world.platforms || []).map((item) => ({ ...item })),
    platformEdge: world.platformEdge || 0,
    platformCount: world.platformCount || 0,
    recentPatterns: [...(world.recentPatterns || [])],
    pendingGroundCoins: (world.pendingGroundCoins || []).map((item) => ({ ...item })),
    platformRecent: [...(world.platformRecent || [])],
    giftMarks: { ...(world.giftMarks || {}) },
  }
  const feverWasActive = next.feverActive
  const safeDt = Math.min(config.maxDt, dt)

  stepKinematics(next, input, safeDt, config, runSpeed(config, feverWasActive, next.distance))
  next.hitFlash = Math.max(0, next.hitFlash - safeDt)
  next.invulnerableTime = Math.max(0, next.invulnerableTime - safeDt)

  next.churchQuiet = view
    ? churchQuietZones(view, next.distance - 12, next.distance + config.lookahead + 36)
    : null
  spawnAhead(next, next.distance, config)
  placePlatforms(next, config)
  commitGroundCoins(next, config)
  settlePlatformCoins(next, config)
  dropChurchClutter(next)
  ensureGifts(next)

  const body = characterBox(next, config)

  for (const obstacle of next.obstacles) {
    if (obstacle.struck) {
      continue
    }

    if (!bodyHitsObstacle(body, obstacle, config)) {
      continue
    }

    if (next.feverActive && obstacle.kind !== 'pit') {
      continue
    }

    obstacle.struck = true
    const resolved = resolveHazard(next, { kind: obstacle.kind }, config)
    next.hearts = resolved.hearts
    next.hits = resolved.hits
    next.hitFlash = resolved.hitFlash
    next.invulnerableTime = resolved.invulnerableTime
    next.gameOver = resolved.gameOver
    next.gameOverReason = resolved.gameOverReason
  }

  for (const coin of next.coinItems) {
    if (coin.collected) {
      continue
    }

    if (boxesOverlap(body, coin)) {
      coin.collected = true
      next.coins += 1
      if (coin.type === 'gift') {
        next.gifts += 1
      }
      if (!next.feverActive) {
        next.feverCharge += 1
        if (next.feverCharge >= FEVER_COIN_GOAL) {
          next.feverActive = true
          next.projectileImmune = true
          next.feverTimeLeft = config.feverDuration
        }
      }
    }
  }

  if (feverWasActive) {
    next.feverTimeLeft -= safeDt
    if (next.feverTimeLeft <= 0) {
      next.feverActive = false
      next.projectileImmune = false
      next.feverTimeLeft = 0
      next.feverCharge = 0
    }
  }

  const cullBefore = next.distance - 2
  next.obstacles = next.obstacles.filter((item) => item.x + item.w > cullBefore)
  next.coinItems = next.coinItems.filter((item) => !item.collected && item.x + item.w > cullBefore)
  next.platforms = (next.platforms || []).filter((item) => item.x + item.w > cullBefore)

  return next
}
