/**
 * Four winter alley panels.
 * Pictures that meet on a lamp pole used to show two poles, because each frame
 * cuts one pole in half. The crop drops that sliced pole and keeps the next
 * picture's complete pole, so the street meets on one pole. One source pixel
 * of overlap is scaled into the join so the panels meet without a gap.
 */
export const ALLEY_FRAME = { w: 2172, h: 724 }
export const ALLEY_OVERLAP = 1

export const ALLEY_PANELS = [
  { sx: 78, ex: 2066 },
  { sx: 78, ex: 2172 },
  { sx: 70, ex: 2172 },
  { sx: 0, ex: 2066 },
]

export function alleyStripLayout(panels = ALLEY_PANELS, overlap = ALLEY_OVERLAP, frame = ALLEY_FRAME) {
  const placements = []
  let x = 0
  for (const panel of panels) {
    const sw = panel.ex - panel.sx
    placements.push({ sx: panel.sx, sw, dx: x })
    x += sw - overlap
  }

  return {
    placements,
    overlap,
    frameHeight: frame.h,
    frameWidth: frame.w,
    loopWidth: x,
  }
}

export function alleyScreenRun(viewHeight, scrollPixels, layout = alleyStripLayout()) {
  const scale = viewHeight / layout.frameHeight
  const widths = layout.placements.map((panel) => Math.max(1, Math.round(panel.sw * scale)))
  const loop = widths.reduce((sum, panelWidth) => sum + panelWidth, 0)
  const shift = ((scrollPixels % loop) + loop) % loop
  let cursor = -shift
  const rects = widths.map((panelWidth) => {
    const drawX = Math.round(cursor)
    const drawEnd = Math.round(cursor + panelWidth)
    const drawW = Math.max(1, drawEnd - drawX + layout.overlap)
    cursor += panelWidth
    return { x: drawX, w: drawW, end: drawX + drawW }
  })

  return { rects, loop, scale, next: Math.round(cursor) }
}

export function drawAlleyBackground(ctx, world, view, images) {
  const { width, height } = view
  ctx.fillStyle = '#16324f'
  ctx.fillRect(0, 0, width, height)

  const ready = images.every((image) => image.complete && image.naturalWidth > 0)
  if (!ready) {
    return
  }

  const layout = alleyStripLayout()
  const run = alleyScreenRun(height, world.distance * view.ppm, layout)

  ctx.imageSmoothingEnabled = true
  for (let copy = 0; copy < 6; copy += 1) {
    const offset = copy * run.loop
    if (run.rects[0].x + offset >= width) {
      break
    }
    layout.placements.forEach((panel, index) => {
      const rect = run.rects[index]
      const drawX = rect.x + offset
      if (drawX >= width || rect.end + offset <= 0) {
        return
      }
      ctx.drawImage(
        images[index],
        panel.sx,
        0,
        panel.sw,
        layout.frameHeight,
        drawX,
        0,
        rect.w,
        height,
      )
    })
  }
}
