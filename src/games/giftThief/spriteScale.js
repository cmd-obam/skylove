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

// Enter frames 0–1 and the stand-up frame 5 are taller than the 0.60m bar.
const SLIDE_FRAMES_ABOVE_BAR = new Set([0, 1, 5])
const SLIDE_FRAME_UNDER_BAR = 3

/** While the body overlaps the sign, keep a crawl frame whose pom-pom is under the bar. */
export function slideFrameUnderOverhead(frameIndex, overlapping) {
  if (overlapping && SLIDE_FRAMES_ABOVE_BAR.has(frameIndex)) {
    return SLIDE_FRAME_UNDER_BAR
  }
  return frameIndex
}
