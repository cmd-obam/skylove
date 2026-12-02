import { beginAlleyBackground } from './background.js'
import { createInput } from './input.js'
import { createWorld } from './physics.js'
import { resetAlleyPresentation } from './presentation.js'
import { createCourseSeed } from './random.js'

function createRunId() {
  return crypto.randomUUID()
}

/** Same starting point as the first frame: a new world, a clear input, and no leftover effects. */
export function startAlleySession() {
  resetAlleyPresentation()
  const seed = createCourseSeed()
  beginAlleyBackground(seed)
  return {
    world: createWorld({ seed }),
    input: createInput(),
    paused: false,
    runId: createRunId(),
    seed,
  }
}
