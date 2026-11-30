import { ALLEY_CONFIG, FEVER_COIN_GOAL, jumpSpeed } from './config.js'
import { spawnAhead } from './spawn.js'

export function createWorld({
  rng = Math.random,
  nextId = 1,
  tailX = 0,
  obstacles = [],
  coinItems = [],
  distance = 0,
  coins = 0,
  hearts = ALLEY_CONFIG.hearts,
  feverActive = false,
  feverCharge = 0,
  feverTimeLeft = 0,
  projectileImmune = false,
  gameOver = false,
  gameOverReason = '',
} = {}) {
  return {
    distance,
    elapsed: 0,
    y: 0,
    vy: 0,
    onGround: true,
    doubleJumpUsed: false,
    pose: 'run',
    coins,
    hearts,
    feverActive,
    feverCharge,
    feverTimeLeft,
    projectileImmune,
    gameOver,
    gameOverReason,
    hitFlash: 0,
    hits: 0,
    obstacles,
    coinItems,
    tailX,
    lastType: null,
    nextId,
    rng,
  }
}

/**
 * Projectile hits check `projectileImmune` on their own.
 * Fever turns that flag on, but a pit is still an immediate game over.
 * Ground obstacles do not come through here.
 */
export function resolveHazard(world, hazard) {
  if (!hazard || world.gameOver) {
    return world
  }

  if (hazard.kind === 'pit') {
    return { ...world, gameOver: true, gameOverReason: 'pit' }
  }

  if (hazard.kind === 'projectile') {
    if (world.projectileImmune) {
      return world
    }

    const hearts = Math.max(0, world.hearts - 1)
    return {
      ...world,
      hearts,
      gameOver: hearts <= 0,
      gameOverReason: hearts <= 0 ? 'hearts' : world.gameOverReason,
    }
  }

  return world
}

export function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

export function characterBox(world, config = ALLEY_CONFIG) {
  const sliding = world.onGround && world.pose === 'slide'
  const box = sliding ? config.slideBox : config.runBox

  return {
    x: world.distance + config.characterLead,
    y: world.y,
    w: box.w,
    h: box.h,
  }
}

export function obstacleHitbox(obstacle, config = ALLEY_CONFIG) {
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

function launch(world, height, config, pose) {
  world.vy = jumpSpeed(height, config.gravity)
  world.onGround = false
  world.pose = pose
}

/**
 * Advance one frame.
 * Jump count follows ground contact: the first hop leaves the ground,
 * one extra hop is allowed anywhere in the air, and landing clears it.
 * Paused, game over, or zero dt leaves the world untouched.
 * Fever duration uses the same dt as movement. Coins collected during fever do not charge it.
 */
export function stepWorld(world, input, dt, config = ALLEY_CONFIG) {
  if (world.gameOver || !input || input.paused || !(dt > 0)) {
    return world
  }

  const safeDt = Math.min(config.maxDt, dt)
  const next = {
    ...world,
    obstacles: world.obstacles.map((item) => ({ ...item })),
    coinItems: world.coinItems.map((item) => ({ ...item })),
  }
  const feverWasActive = next.feverActive

  if (input.jumpPressed && next.onGround) {
    launch(next, config.firstJumpHeight, config, 'jump')
    next.doubleJumpUsed = false
  } else if (input.jumpPressed && !next.onGround && !next.doubleJumpUsed) {
    launch(next, config.secondJumpHeight, config, 'double')
    next.doubleJumpUsed = true
  }

  if (!next.onGround) {
    next.vy -= config.gravity * safeDt
    next.y += next.vy * safeDt

    if (next.y <= 0) {
      next.y = 0
      next.vy = 0
      next.onGround = true
      next.doubleJumpUsed = false
      next.pose = input.slideHeld ? 'slide' : 'run'
    }
  } else if (input.slideHeld) {
    next.y = 0
    next.vy = 0
    next.pose = 'slide'
  } else {
    next.y = 0
    next.vy = 0
    next.pose = 'run'
  }

  next.distance += config.speed * safeDt
  next.elapsed += safeDt
  next.hitFlash = Math.max(0, next.hitFlash - safeDt)

  spawnAhead(next, next.distance, config)

  const body = characterBox(next, config)

  for (const obstacle of next.obstacles) {
    if (obstacle.struck) {
      continue
    }

    const hitbox = obstacle.kind === 'projectile' || obstacle.kind === 'pit'
      ? obstacle
      : obstacleHitbox(obstacle, config)

    if (!boxesOverlap(body, hitbox)) {
      continue
    }

    if (obstacle.kind === 'projectile' || obstacle.kind === 'pit') {
      obstacle.struck = true
      const resolved = resolveHazard(next, { kind: obstacle.kind })
      next.hearts = resolved.hearts
      next.gameOver = resolved.gameOver
      next.gameOverReason = resolved.gameOverReason
      if (obstacle.kind === 'projectile' && !next.projectileImmune && resolved.hearts !== world.hearts) {
        next.hitFlash = config.hitFlash
      }
      continue
    }

    obstacle.struck = true
    next.hits += 1
    next.hitFlash = config.hitFlash
  }

  for (const coin of next.coinItems) {
    if (coin.collected) {
      continue
    }

    if (boxesOverlap(body, coin)) {
      coin.collected = true
      next.coins += 1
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

  return next
}
