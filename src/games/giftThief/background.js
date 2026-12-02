/**
 * Winter street panels, 2172×724.
 * 111–444 share one lamp at each end. A run is eight of those panels, and
 * 555 is always last. The next painting starts at its left pole, on top of
 * the previous painting's right pole, so one pole remains. 555's right side
 * is the church and tree, so the loop returns on the last pixel of 555.
 * One scale, one height, and y = 0. The source files are not cropped on disk.
 */
export const ALLEY_FRAME = { w: 2172, h: 724 }
export const ALLEY_STREET_IDS = [111, 222, 333, 444]
export const ALLEY_FINALE_ID = 555
export const ALLEY_RUN_LENGTH = 8

/** Left edge of the left lamp, and left edge of the right lamp. 555 keeps its right edge. */
export const ALLEY_STREET_POLE = { left: 42, right: 2102 }
export const ALLEY_FINALE_POLE = { left: 64, right: ALLEY_FRAME.w }

/**
 * Eight street panels. Each of 111–444 appears twice, and the same picture
 * is never placed against itself.
 */
export const ALLEY_PATTERNS = [
  [111, 222, 333, 444, 222, 333, 444, 111],
  [111, 333, 222, 444, 333, 111, 444, 222],
  [111, 444, 222, 333, 444, 111, 333, 222],
  [222, 444, 111, 333, 444, 333, 111, 222],
  [222, 111, 444, 333, 111, 333, 222, 444],
  [333, 111, 444, 222, 111, 222, 444, 333],
  [333, 444, 111, 222, 444, 222, 333, 111],
  [444, 111, 333, 222, 111, 444, 222, 333],
  [444, 222, 111, 333, 222, 444, 333, 111],
  [222, 333, 111, 444, 333, 222, 444, 111],
  [111, 222, 444, 333, 222, 111, 333, 444],
  [333, 222, 444, 111, 222, 333, 111, 444],
]

const chosenOrders = new Map()
const PATTERN_MEMORY = 'gift-thief-alley-pattern'
let previousPatternIndex = -1

function rememberedPatternIndex() {
  if (previousPatternIndex >= 0) {
    return previousPatternIndex
  }
  try {
    const index = Number(globalThis.sessionStorage?.getItem(PATTERN_MEMORY))
    return Number.isInteger(index) && index >= 0 ? index : -1
  } catch {
    return -1
  }
}

function rememberPatternIndex(index) {
  previousPatternIndex = index
  try {
    globalThis.sessionStorage?.setItem(PATTERN_MEMORY, String(index))
  } catch {
    // The in-memory index still keeps one visit from repeating the same street.
  }
}

function patternIndexFor(seed) {
  const count = ALLEY_PATTERNS.length
  const key = Number.isInteger(seed) ? seed >>> 0 : 0
  return count > 0 ? key % count : 0
}

/** The street order a seed would show before the "not the same as last game" adjustment. */
export function alleyOrderForSeed(seed) {
  return [...ALLEY_PATTERNS[patternIndexFor(seed)], ALLEY_FINALE_ID]
}

/** Pick this game's street. A new start does not repeat the previous combination. */
export function beginAlleyBackground(seed) {
  const key = Number.isInteger(seed) ? seed >>> 0 : 0
  const saved = chosenOrders.get(key)
  if (saved) {
    return saved
  }
  const count = ALLEY_PATTERNS.length
  let index = patternIndexFor(key)
  if (index === rememberedPatternIndex() && count > 1) {
    index = (index + 1 + (key % (count - 1))) % count
  }
  rememberPatternIndex(index)
  const order = [...ALLEY_PATTERNS[index], ALLEY_FINALE_ID]
  chosenOrders.set(key, order)
  return order
}

export function alleyOrderForWorld(seed) {
  const key = Number.isInteger(seed) ? seed >>> 0 : 0
  return chosenOrders.get(key) || alleyOrderForSeed(key)
}

export function resetAlleyBackgroundChoice() {
  chosenOrders.clear()
  previousPatternIndex = -1
  try {
    globalThis.sessionStorage?.removeItem(PATTERN_MEMORY)
  } catch {
    // Nothing stored in this runtime.
  }
}

export function alleyPolesFor(order) {
  return order.map((id) => (id === ALLEY_FINALE_ID ? ALLEY_FINALE_POLE : ALLEY_STREET_POLE))
}

export const ALLEY_PANEL_COUNT = ALLEY_RUN_LENGTH + 1
export const ALLEY_POLES = alleyPolesFor(alleyOrderForSeed(0))

export function alleyStripLayout(frame = ALLEY_FRAME, poles = alleyPolesFor(alleyOrderForSeed(0))) {
  const placements = []
  let cursor = 0
  for (const pole of poles) {
    const advance = pole.right - pole.left
    placements.push({
      sx: pole.left,
      sy: 0,
      sw: frame.w - pole.left,
      sh: frame.h,
      dx: cursor,
      advance,
      poleLeft: pole.left,
      poleRight: pole.right,
    })
    cursor += advance
  }

  return {
    placements,
    frameHeight: frame.h,
    frameWidth: frame.w,
    loopWidth: cursor,
  }
}

/** Integer destination tiles. scrollPixels is in the same pixel space as viewHeight. */
export function alleyScreenRun(viewHeight, scrollPixels, layout = alleyStripLayout()) {
  const height = Math.max(1, Math.round(viewHeight))
  const scale = height / layout.frameHeight
  const edges = [0]
  let source = 0
  layout.placements.forEach((panel) => {
    source += panel.advance
    edges.push(Math.round(source * scale))
  })

  const loop = Math.max(1, edges[edges.length - 1])
  const scroll = Number.isFinite(scrollPixels) ? Math.round(scrollPixels) : 0
  const shift = ((scroll % loop) + loop) % loop
  const rects = layout.placements.map((panel, index) => {
    const x = edges[index] - shift
    const end = edges[index + 1] - shift
    return {
      x,
      y: 0,
      w: end - x,
      h: height,
      end,
      pole: Math.round((panel.dx + panel.poleLeft - layout.placements[0].sx) * scale) - shift,
    }
  })

  return {
    rects,
    loop,
    scale,
    height,
    shift,
    next: loop - shift,
  }
}

let stripCache = null

function sourceFrame(images) {
  const width = images[0]?.naturalWidth || 0
  const height = images[0]?.naturalHeight || 0
  const uniform = width > 0 && height > 0 && images.every((image) => (
    image.complete && image.naturalWidth === width && image.naturalHeight === height
  ))
  return uniform ? { w: width, h: height } : null
}

/** One loop. Each later pole is drawn on top of the previous pole. */
function repeatedStrip(images, frame, layout) {
  const width = layout.loopWidth
  const key = `${width}x${frame.h}:${layout.placements.map((panel) => `${panel.sx}+${panel.advance}`).join(',')}:${images.map((image) => `${image.src}@${image.naturalWidth}x${image.naturalHeight}`).join('|')}`
  if (stripCache?.key === key) {
    return stripCache.canvas
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = frame.h
  const context = canvas.getContext('2d')
  context.imageSmoothingEnabled = false
  layout.placements.forEach((panel, index) => {
    context.drawImage(
      images[index],
      panel.sx,
      0,
      panel.sw,
      frame.h,
      panel.dx,
      0,
      panel.sw,
      frame.h,
    )
  })
  stripCache = { key, canvas }
  return canvas
}

export function drawAlleyBackground(ctx, world, view, images) {
  const transform = ctx.getTransform()
  const dprX = transform.a || 1
  const dprY = transform.d || 1
  const bufferW = ctx.canvas.width
  const bufferH = ctx.canvas.height

  ctx.fillStyle = '#16324f'
  ctx.fillRect(0, 0, view.width, view.height)

  if (bufferW < 1 || bufferH < 1) {
    return
  }

  const order = alleyOrderForWorld(world?.seed)
  const panels = order.map((id) => images?.[id]).filter((image) => image)
  if (panels.length !== order.length) {
    return
  }
  const frameOfPanels = sourceFrame(panels)
  if (!frameOfPanels) {
    return
  }

  const layout = alleyStripLayout(frameOfPanels, alleyPolesFor(order))
  const run = alleyScreenRun(bufferH, world.distance * view.ppm * dprX, layout)
  const strip = repeatedStrip(panels, frameOfPanels, layout)
  const srcPerDest = layout.loopWidth / run.loop

  ctx.save()
  ctx.imageSmoothingEnabled = true
  let covered = 0
  let shift = run.shift
  while (covered < bufferW) {
    const slice = Math.min(bufferW - covered, run.loop - shift)
    ctx.drawImage(
      strip,
      shift * srcPerDest,
      0,
      slice * srcPerDest,
      frameOfPanels.h,
      covered / dprX,
      0,
      slice / dprX,
      bufferH / dprY,
    )
    covered += slice
    shift = 0
  }
  ctx.restore()
}
