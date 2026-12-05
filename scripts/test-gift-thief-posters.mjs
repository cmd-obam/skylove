import assert from 'node:assert/strict'
import test from 'node:test'
import { ALLEY_FRAME } from '../src/games/giftThief/background.js'
import {
  churchBanners,
  churchQuietZones,
  churchStrip,
  overlapsChurchQuiet,
} from '../src/games/giftThief/churchPosters.js'
import { ALLEY_CONFIG, pixelsPerMeter } from '../src/games/giftThief/config.js'
import { createInput } from '../src/games/giftThief/input.js'
import { createWorld, stepWorld } from '../src/games/giftThief/physics.js'

const view = {
  width: 1280,
  height: 720,
  ppm: pixelsPerMeter(1280, 720),
}

test('배너는 교회 문 앞에 한 장이고 다음 교회와 붙어 있지 않다', () => {
  const strip = churchStrip()
  assert.ok(strip.door > strip.quietStart && strip.door < strip.quietEnd)
  assert.ok(strip.quietEnd - strip.quietStart < strip.loop * 0.2)

  const cssPerSource = view.height / ALLEY_FRAME.h
  const loop = strip.loop * cssPerSource
  const distance = (strip.door * cssPerSource - 500) / view.ppm
  const door = strip.door * cssPerSource - distance * view.ppm
  const doorOnScreen = ((door % loop) + loop) % loop
  const banners = churchBanners(view, distance)
  assert.equal(banners.length, 1)
  const center = banners[0].x + banners[0].w / 2
  const centerOnScreen = ((center % loop) + loop) % loop
  assert.ok(Math.abs(centerOnScreen - doorOnScreen) < 1.5)

  const ground = view.height * 0.84
  assert.ok(banners[0].y + banners[0].h <= ground + 1)
  assert.ok(banners[0].y > view.height * 0.28)

  const scale = view.height / (ALLEY_FRAME.h * view.ppm)
  const loopMeters = strip.loop * scale
  const zones = churchQuietZones(view, 0, loopMeters * 3)
  assert.ok(zones.length >= 3)
  for (let index = 1; index < zones.length; index += 1) {
    assert.ok(zones[index].start - zones[index - 1].end > 40)
  }
  const doorMeter = strip.door * scale
  assert.ok(zones.some((zone) => doorMeter > zone.start && doorMeter < zone.end))
})

test('교회 앞 구간에는 장애물과 발판과 동전이 놓이지 않는다', () => {
  let world = createWorld({ seed: 3, hearts: 99 })
  const input = createInput()
  const dt = 1 / 60
  for (let step = 0; step < 3600 && !world.gameOver; step += 1) {
    world = stepWorld(world, input, dt, ALLEY_CONFIG, view)
  }

  const zones = churchQuietZones(view, 0, world.distance + ALLEY_CONFIG.lookahead)
  const inside = (item) => overlapsChurchQuiet(zones, item.x, item.w)
  assert.equal(world.obstacles.filter(inside).length, 0)
  assert.equal((world.platforms || []).filter(inside).length, 0)
  assert.equal(world.coinItems.filter(inside).length, 0)
  assert.ok(zones.length > 0)
})
