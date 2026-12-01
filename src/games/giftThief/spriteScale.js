/** Standing Santa body height, matching the run sheet before hit boxes were separated. */
export const SPRITE_BODY_M = 0.75 * (350 / 355)

/** Meters per source pixel so every sheet's reference body is the same height. */
export function spritePixelScale(sheetPx) {
  return SPRITE_BODY_M / sheetPx
}

/** On-screen body height in meters. Slide poses pass their shorter body pixel count. */
export function drawnBodyHeight(bodyPx, sheetPx) {
  return bodyPx * spritePixelScale(sheetPx)
}
