import { createInput } from './input.js'
import { createWorld } from './physics.js'
import { resetAlleyPresentation } from './presentation.js'

function createRunId() {
  return crypto.randomUUID()
}

/** Same starting point as the first frame: a new world, a clear input, and no leftover effects. */
export function startAlleySession() {
  resetAlleyPresentation()
  return {
    world: createWorld(),
    input: createInput(),
    paused: false,
    runId: createRunId(),
  }
}
