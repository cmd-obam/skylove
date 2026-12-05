import { ALLEY_FRAME, ALLEY_FINALE_ID, ALLEY_POLE_BY_ID, ALLEY_STREET_IDS } from './background.js'

/** Heavenly Love Church.png is 941×1672. */
const POSTER_ASPECT = 1672 / 941

/** Front of the church door in 5555.png, shifted clear of the right lamp. */
export const CHURCH_DOOR_X = 1800

/** The church front, from the yard before the steps through the right edge of the finale. */
export const CHURCH_QUIET_IMAGE = { start: 1480, end: ALLEY_FRAME.w }

/** Banner width in the street image. Tall enough to read, short enough to leave the roof and logo. */
const BANNER_SOURCE_W = 118
const BANNER_BOTTOM_Y = 598

function streetsBeforeFinale() {
  const once = ALLEY_STREET_IDS.reduce((sum, id) => {
    const pole = ALLEY_POLE_BY_ID[id]
    return sum + (pole.right - pole.left)
  }, 0)
  return once * 2
}

/** Source-pixel position of the church inside one background loop. */
export function churchStrip() {
  const finale = ALLEY_POLE_BY_ID[ALLEY_FINALE_ID]
  const before = streetsBeforeFinale()
  const loop = before + (finale.right - finale.left)
  const imageToStrip = (imageX) => before + (imageX - finale.left)

  return {
    loop,
    door: imageToStrip(CHURCH_DOOR_X),
    quietStart: imageToStrip(CHURCH_QUIET_IMAGE.start),
    quietEnd: imageToStrip(CHURCH_QUIET_IMAGE.end),
  }
}

export function metersPerSource(view) {
  if (!view?.height || !view?.ppm) {
    return 0
  }
  return view.height / (ALLEY_FRAME.h * view.ppm)
}

/** World-meter intervals where the church front is passing, for the current view. */
export function churchQuietZones(view, fromX, toX) {
  const scale = metersPerSource(view)
  if (!(scale > 0) || !(toX > fromX)) {
    return []
  }

  const strip = churchStrip()
  const loop = strip.loop * scale
  const span = strip.quietEnd - strip.quietStart
  const first = Math.floor((fromX - span) / loop) - 1
  const last = Math.ceil(toX / loop) + 1
  const zones = []

  for (let index = first; index <= last; index += 1) {
    const start = strip.quietStart * scale + index * loop
    const end = strip.quietEnd * scale + index * loop
    if (end > fromX && start < toX) {
      zones.push({ start, end })
    }
  }

  return zones
}

export function overlapsChurchQuiet(zones, x, w = 0) {
  if (!zones?.length || !Number.isFinite(x)) {
    return false
  }
  const width = Number.isFinite(w) ? w : 0
  return zones.some((zone) => x < zone.end && x + width > zone.start)
}

/** One banner per church, centered on the door and standing on the road in front of it. */
export function churchBanners(view, distance) {
  if (!view?.height || !view?.width || !view?.ppm || !Number.isFinite(distance)) {
    return []
  }

  const cssPerSource = view.height / ALLEY_FRAME.h
  const strip = churchStrip()
  const loop = strip.loop * cssPerSource
  if (!(loop > 0)) {
    return []
  }

  const width = BANNER_SOURCE_W * cssPerSource
  const height = width * POSTER_ASPECT
  const bottom = (BANNER_BOTTOM_Y / ALLEY_FRAME.h) * view.height
  const left = strip.door * cssPerSource - width / 2 - distance * view.ppm
  const shift = ((left % loop) + loop) % loop
  const copies = [shift]
  if (shift - loop + width > 0) {
    copies.push(shift - loop)
  }

  return copies
    .filter((x, index, all) => all.indexOf(x) === index)
    .filter((x) => x < view.width && x + width > 0)
    .map((x) => ({ x, y: bottom - height, w: width, h: height }))
}
