/** Module-level animation clocks and fever particles. A new run must clear these. */
export const runShow = {
  doubleJumpStarted: null,
  slideAnimStarted: null,
  slideExitStarted: null,
  slideWasActive: false,
  feverMotes: [],
  feverSparks: [],
  feverCoinSeen: new Map(),
  feverClock: null,
}

export function resetAlleyPresentation() {
  runShow.doubleJumpStarted = null
  runShow.slideAnimStarted = null
  runShow.slideExitStarted = null
  runShow.slideWasActive = false
  runShow.feverMotes.length = 0
  runShow.feverSparks.length = 0
  runShow.feverCoinSeen = new Map()
  runShow.feverClock = null
}
