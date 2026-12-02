/**
 * Winter alley panels, drawn in full.
 * 11.png and 22.png are both 2172×724 (exactly 3:1). The renderer uses that
 * bitmap size, one scale, one destination height, and y = 0 for every panel.
 * Destination edges meet on integer device pixels. Nothing is cropped,
 * stretched per panel, overlapped, or blurred to hide a join.
 */
export const ALLEY_FRAME = { w: 2172, h: 724 }
export const ALLEY_PANEL_COUNT = 2

export function alleyStripLayout(frame = ALLEY_FRAME, panelCount = ALLEY_PANEL_COUNT) {
  const placements = []
  for (let index = 0; index < panelCount; index += 1) {
    placements.push({
      sx: 0,
      sy: 0,
      sw: frame.w,
      sh: frame.h,
      dx: index * frame.w,
    })
  }

  return {
    placements,
    frameHeight: frame.h,
    frameWidth: frame.w,
    loopWidth: frame.w * panelCount,
  }
}

/** Integer destination tiles. scrollPixels is in the same pixel space as viewHeight. */
export function alleyScreenRun(viewHeight, scrollPixels, layout = alleyStripLayout()) {
  const height = Math.max(1, Math.round(viewHeight))
  const scale = height / layout.frameHeight
  const edges = [0]
  layout.placements.forEach((panel) => {
    const previous = edges[edges.length - 1]
    edges.push(previous + Math.round(panel.sw * scale))
  })

  const loop = edges[edges.length - 1]
  const scroll = Number.isFinite(scrollPixels) ? Math.round(scrollPixels) : 0
  const shift = loop > 0 ? ((scroll % loop) + loop) % loop : 0
  const rects = layout.placements.map((_, index) => {
    const x = edges[index] - shift
    const end = edges[index + 1] - shift
    return { x, y: 0, w: end - x, h: height, end }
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

/** Two native loops, copied 1:1, so a scroll window can cross the repeat inside one bitmap. */
function repeatedStrip(images, frame) {
  const width = frame.w * images.length * 2
  const key = `${width}x${frame.h}:${images.map((image) => `${image.src}@${image.naturalWidth}x${image.naturalHeight}`).join('|')}`
  if (stripCache?.key === key) {
    return stripCache.canvas
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = frame.h
  const context = canvas.getContext('2d')
  context.imageSmoothingEnabled = false
  for (let loop = 0; loop < 2; loop += 1) {
    images.forEach((image, index) => {
      const x = (loop * images.length + index) * frame.w
      context.drawImage(image, 0, 0, frame.w, frame.h, x, 0, frame.w, frame.h)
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

  const layout = alleyStripLayout(frame, images.length)
  const run = alleyScreenRun(bufferH, world.distance * view.ppm * dprX, layout)
  const strip = repeatedStrip(images, frame)
  const srcPerDest = layout.loopWidth / run.loop
  // The strip is two native loops. One draw keeps the join and the repeat
  // inside the bitmap, on a destination that covers the integer buffer.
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
