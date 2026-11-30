export function createInput() {
  return {
    jumpPressed: false,
    slideHeld: false,
    pausePressed: false,
  }
}

export function isJumpKey(key) {
  return key === 'ArrowUp' || key === ' ' || key === 'Spacebar'
}

export function isSlideKey(key) {
  return key === 'ArrowDown'
}

/** Edge jump keys ignore auto-repeat. Slide is a hold. Escape pauses. */
export function applyKey(input, key, down, repeat = false) {
  const next = {
    jumpPressed: input.jumpPressed,
    slideHeld: input.slideHeld,
    pausePressed: false,
  }

  if (isJumpKey(key)) {
    if (down && !repeat) {
      next.jumpPressed = true
    }
    return next
  }

  if (isSlideKey(key)) {
    next.slideHeld = down
    return next
  }

  if (key === 'Escape' && down && !repeat) {
    next.pausePressed = true
  }

  return next
}

/** Pointer buttons. Jump is a press. Slide stays on while the pointer is down. */
export function applyPointer(input, action, down) {
  if (action === 'jump') {
    return {
      ...input,
      jumpPressed: down ? true : input.jumpPressed,
      pausePressed: false,
    }
  }

  if (action === 'slide') {
    return {
      ...input,
      slideHeld: down,
      pausePressed: false,
    }
  }

  return input
}
