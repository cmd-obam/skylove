/** Mulberry32. The same seed always returns the same sequence. */
export function mulberry32(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function mixSeed(seed, salt) {
  let value = (seed ^ salt) >>> 0
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d)
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b)
  return (value ^ (value >>> 16)) >>> 0
}

/** One seed, three streams. Obstacle rolls do not move the platform or coin sequence. */
export function createCourseStreams(seed) {
  const normalized = seed >>> 0
  return {
    seed: normalized,
    obstacle: mulberry32(mixSeed(normalized, 0xa11e0b57)),
    platform: mulberry32(mixSeed(normalized, 0xf0075e2d)),
    coin: mulberry32(mixSeed(normalized, 0xc01a9c3e)),
  }
}

export function createCourseSeed() {
  if (globalThis.crypto?.getRandomValues) {
    const buffer = new Uint32Array(1)
    globalThis.crypto.getRandomValues(buffer)
    return buffer[0] || 1
  }
  return ((Math.floor(Math.random() * 0x100000000) ^ Date.now()) >>> 0) || 1
}
