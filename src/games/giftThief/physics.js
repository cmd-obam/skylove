import { ALLEY_CONFIG, jumpSpeed } from './config.js'
import { spawnAhead } from './spawn.js'

export function createWorld({
  rng = Math.random,
  nextId = 1,
  tailX = 0,
  obstacles = [],
  coinItems = [],
} = {}) {
  return {
    distance: 0,
    elapsed: 0,
    y: 0,
    vy: 0,
    onGround: true,
    doubleJumpUsed: false,
    pose: 'run',
    coins: 0,
    feverActive: false,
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
 * Paused or zero dt leaves the world untouched. Fever is not started here.
 */
export function stepWorld(world, input, dt, config = ALLEY_CONFIG) {
  if (!input || input.paused || !(dt > 0)) {
    return world
  }

  const safeDt = Math.min(config.maxDt, dt)
  const next = {
    ...world,
    obstacles: world.obstacles.map((item) => ({ ...item })),
    coinItems: world.coinItems.map((item) => ({ ...item })),
  }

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

    if (boxesOverlap(body, obstacleHitbox(obstacle, config))) {
      obstacle.struck = true
      next.hits += 1
      next.hitFlash = config.hitFlash
    }
  }

  for (const coin of next.coinItems) {
    if (coin.collected) {
      continue
    }

    if (boxesOverlap(body, coin)) {
      coin.collected = true
      next.coins += 1
    }
  }

  const cullBefore = next.distance - 2
  next.obstacles = next.obstacles.filter((item) => item.x + item.w > cullBefore)
  next.coinItems = next.coinItems.filter((item) => !item.collected && item.x + item.w > cullBefore)

  return next
}
