import { characterBox, stepKinematics } from './physics.js'

const DT = 1 / 60

function distanceForBodyX(bodyX, config) {
  const probe = characterBox({ distance: 0, pose: 'run', y: 0 }, config)
  return bodyX - probe.x
}

/**
 * Single jump from one snow line onto the next.
 * Succeeds only when the feet pass down through the target top while the body
 * is still over that platform. The apex alone is not enough.
 */
export function landsWithSingleJump(from, target, speed, config) {
  if (!(speed > 0) || !target || !(target.w > 0)) {
    return false
  }
  const fromY = from?.surface || 0
  const rise = target.surface - fromY
  if (rise > config.firstJumpHeight - 0.06) {
    return false
  }

  const onDeck = (from?.w || 0) > 0.2
  const start = onDeck ? from.x + 0.06 : Math.max(0, target.x - 4.6)
  const end = onDeck ? from.x + from.w - 0.05 : target.x + Math.min(0.45, target.w * 0.3)
  const step = onDeck ? 0.1 : 0.16
  for (let body = start; body <= end + 1e-6; body += step) {
    if (singleHop(body, fromY, onDeck ? from : null, target, speed, config)) {
      return true
    }
  }
  return false
}

function singleHop(takeoffBody, fromY, fromPlatform, target, speed, config) {
  const platforms = fromPlatform ? [fromPlatform, target] : [target]
  const takeoffDistance = distanceForBodyX(takeoffBody, config)
  const state = {
    distance: takeoffDistance - speed * DT,
    elapsed: 0,
    y: fromY,
    vy: 0,
    onGround: true,
    doubleJumpUsed: false,
    pose: 'run',
    platforms,
  }
  let jumped = false

  for (let frame = 0; frame < 320; frame += 1) {
    const input = { jumpPressed: false, slideHeld: false, pausePressed: false }
    if (!jumped && state.onGround && state.distance + speed * DT >= takeoffDistance - 1e-6) {
      input.jumpPressed = true
    }
    stepKinematics(state, input, DT, config, speed)
    if (input.jumpPressed) {
      jumped = true
    }
    if (!jumped) {
      continue
    }

    const box = characterBox(state, config)
    const over = box.x + box.w > target.x + 0.05 && box.x < target.x + target.w - 0.05
    if (state.onGround && over && Math.abs(state.y - target.surface) <= 0.03 && state.doubleJumpUsed === false) {
      return true
    }
    if (state.onGround && state.y <= fromY + 0.03 && state.distance > takeoffDistance + 0.12) {
      return false
    }
    if (box.x > target.x + target.w + 0.08) {
      return false
    }
  }
  return false
}
