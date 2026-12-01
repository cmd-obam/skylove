/** One pass through jump2.png, left to right. Frames 3–5 are the somersault. */
export const DOUBLE_JUMP_FRAME = 0.06
export const DOUBLE_JUMP_ORDER = [0, 1, 2, 3, 4, 5, 6, 7]

/**
 * Frame of the tumble, or null once it has finished and the airborne pose should take over.
 * started is the world time of the second jump.
 */
export function doubleJumpFrame(elapsed, started) {
  const index = Math.floor(Math.max(0, elapsed - started) / DOUBLE_JUMP_FRAME)
  if (index < DOUBLE_JUMP_ORDER.length) {
    return DOUBLE_JUMP_ORDER[index]
  }
  return null
}
