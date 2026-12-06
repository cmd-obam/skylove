/** Pre-run countdown. Time here never enters the world step. */

export const COUNTDOWN_MARKS = [
  { label: '3', hint: '잠시 후 게임이 시작됩니다', ms: 1000, kind: 'number' },
  { label: '2', hint: '잠시 후 게임이 시작됩니다', ms: 1000, kind: 'number' },
  { label: '1', hint: '잠시 후 게임이 시작됩니다', ms: 1000, kind: 'number' },
  { label: '시작!', hint: '', ms: 500, kind: 'go' },
]

/** Extra gap past the current mark. A slept tab restarts at 3 instead of skipping ahead. */
const STALL_GAP_MS = 800

export function beginCountdown() {
  return {
    phase: 'countdown',
    presented: false,
    clock: null,
  }
}

function freshClock(now) {
  return { step: 0, startedAt: now, holding: false, holdElapsed: 0 }
}

function holdClock(clock, now) {
  if (clock.holding) {
    return clock
  }
  return {
    ...clock,
    holding: true,
    holdElapsed: Math.max(0, now - clock.startedAt),
  }
}

/** Freeze the current number when the tab is hidden. The frame loop may not tick. */
export function pauseCountdown(state, now) {
  if (!state || state.phase !== 'countdown' || !state.clock) {
    return state
  }
  return { ...state, clock: holdClock(state.clock, now) }
}

function showOf(clock) {
  return COUNTDOWN_MARKS[clock.step] || null
}

/**
 * One frame of the countdown gate.
 * The world stays frozen until the count finishes.
 * The finishing frame is also frozen so the first playing frame starts a new dt.
 */
export function advanceCountdown(state, now, gate) {
  if (!state || state.phase === 'playing') {
    return { state: state?.phase === 'playing' ? state : beginCountdown(), frozen: false, show: null, resetInput: false, started: false }
  }

  const blocked = Boolean(gate?.suspended || gate?.hidden || !gate?.ready || !gate?.sized)

  if (!state.presented) {
    if (blocked) {
      return { state, frozen: true, show: null, resetInput: false, started: false }
    }
    return {
      state: { ...state, presented: true, clock: null },
      frozen: true,
      show: null,
      resetInput: false,
      started: false,
    }
  }

  if (gate?.suspended) {
    return {
      state: beginCountdown(),
      frozen: true,
      show: null,
      resetInput: true,
      started: false,
    }
  }

  if (!state.clock) {
    if (blocked) {
      return { state, frozen: true, show: null, resetInput: false, started: false }
    }
    const clock = freshClock(now)
    return {
      state: { ...state, clock },
      frozen: true,
      show: showOf(clock),
      resetInput: false,
      started: false,
    }
  }

  if (blocked) {
    return {
      state: { ...state, clock: holdClock(state.clock, now) },
      frozen: true,
      show: showOf(state.clock),
      resetInput: false,
      started: false,
    }
  }

  let clock = state.clock
  if (clock.holding) {
    clock = {
      ...clock,
      startedAt: now - clock.holdElapsed,
      holding: false,
      holdElapsed: 0,
    }
  }

  const mark = COUNTDOWN_MARKS[clock.step]
  if (now - clock.startedAt > mark.ms + STALL_GAP_MS) {
    clock = freshClock(now)
    return {
      state: { ...state, clock },
      frozen: true,
      show: showOf(clock),
      resetInput: true,
      started: false,
    }
  }

  if (now - clock.startedAt >= mark.ms) {
    const step = clock.step + 1
    if (step >= COUNTDOWN_MARKS.length) {
      return {
        state: { phase: 'playing', presented: true, clock: null },
        frozen: true,
        show: null,
        resetInput: true,
        started: true,
      }
    }
    clock = { step, startedAt: now, holding: false, holdElapsed: 0 }
  }

  return {
    state: { ...state, clock },
    frozen: true,
    show: showOf(clock),
    resetInput: false,
    started: false,
  }
}
