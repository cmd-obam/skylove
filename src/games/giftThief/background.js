/**
 * Winter alley panels, 11.png then 22.png. Both are 2172×724.
 * Each painting has a utility pole at both ends. The next painting is drawn
 * from its left pole so that pole sits on the previous painting's right pole.
 * One scale, one height, and y = 0. The source files are not cropped on disk.
 */
export const ALLEY_FRAME = { w: 2172, h: 724 }
export const ALLEY_PANEL_COUNT = 2

/** Shaft window that matched between the two ends of each file. */
export const ALLEY_POLES = [
  { left: 52, right: 2112 },
  { left: 52, right: 2109 },
]

export function alleyStripLayout(frame = ALLEY_FRAME, poles = ALLEY_POLES) {
  const placements = []
  let cursor = 0
  poles.forEach((pole, index) => {
    const next = poles[(index + 1) % poles.length]
    const advance = pole.right - next.left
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
  })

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
    image.naturalWidth === width && image.naturalHeight === height
  ))
  return uniform ? { w: width, h: height } : null
}

function polesFor(frame, imageCount) {
  if (imageCount === ALLEY_POLES.length && frame.w === ALLEY_FRAME.w && frame.h === ALLEY_FRAME.h) {
    return ALLEY_POLES
  }
  return Array.from({ length: imageCount }, () => ({ left: 0, right: frame.w }))
}

/** Two loops. Each later pole is drawn on top of the previous pole. */
function repeatedStrip(images, frame, layout) {
  const width = layout.loopWidth * 2
  const key = `${width}x${frame.h}:${layout.placements.map((panel) => `${panel.sx}+${panel.advance}`).join(',')}:${images.map((image) => `${image.src}@${image.naturalWidth}x${image.naturalHeight}`).join('|')}`
  if (stripCache?.key === key) {
    return stripCache.canvas
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = frame.h
  const context = canvas.getContext('2d')
  context.imageSmoothingEnabled = false
  for (let loop = 0; loop < 2; loop += 1) {
    layout.placements.forEach((panel, index) => {
      const dx = loop * layout.loopWidth + panel.dx
      context.drawImage(
        images[index],
        panel.sx,
        0,
        panel.sw,
        frame.h,
        dx,
        0,
        panel.sw,
        frame.h,
      )
    })
  }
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

  const frame = sourceFrame(images)
  if (!frame || bufferW < 1 || bufferH < 1) {
    return
  }

  const layout = alleyStripLayout(frame, polesFor(frame, images.length))
  const run = alleyScreenRun(bufferH, world.distance * view.ppm * dprX, layout)
  const strip = repeatedStrip(images, frame, layout)
  const srcPerDest = layout.loopWidth / run.loop
  const windowEnd = run.shift + bufferW

  ctx.save()
  ctx.imageSmoothingEnabled = true
  if (windowEnd <= run.loop * 2) {
    ctx.drawImage(
      strip,
      run.shift * srcPerDest,
      0,
      bufferW * srcPerDest,
      frame.h,
      0,
      0,
      bufferW / dprX,
      bufferH / dprY,
    )
  } else {
    let covered = 0
    let shift = run.shift
    while (covered < bufferW) {
      const slice = Math.min(bufferW - covered, run.loop - shift)
      ctx.drawImage(
        strip,
        shift * srcPerDest,
        0,
        slice * srcPerDest,
        frame.h,
        covered / dprX,
        0,
        slice / dprX,
        bufferH / dprY,
      )
      covered += slice
      shift = 0
    }
  }
  ctx.restore()
}
