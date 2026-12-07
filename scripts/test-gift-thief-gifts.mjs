import assert from 'node:assert/strict'
import test from 'node:test'
import { GIFT_BAND_METERS, ensureGifts, giftQuota } from '../src/games/giftThief/gifts.js'
import { createWorld, stepWorld } from '../src/games/giftThief/physics.js'
import { commitGroundCoins, settlePlatformCoins, spawnAhead } from '../src/games/giftThief/spawn.js'
import { placePlatforms } from '../src/games/giftThief/platforms.js'

function layCourse(seed, distance) {
  const world = createWorld({ seed })
  let guard = 0
  while (world.tailX < distance && guard < 80) {
    guard += 1
    world.distance = world.tailX
    spawnAhead(world, world.distance)
    placePlatforms(world)
    commitGroundCoins(world)
    settlePlatformCoins(world)
  }
  ensureGifts(world)
  return world
}

function giftsInBand(world, band) {
  const start = band * GIFT_BAND_METERS
  const end = start + GIFT_BAND_METERS
  return world.coinItems.filter((coin) => coin.type === 'gift' && coin.x >= start && coin.x < end)
}

test('100m마다 선물상자는 3개 또는 4개이고 같은 시드는 같은 자리다', () => {
  for (const seed of [3, 11, 29, 83]) {
    const world = layCourse(seed, 360)
    const again = layCourse(seed, 360)
    for (let band = 0; band < 3; band += 1) {
      const gifts = giftsInBand(world, band)
      const quota = giftQuota(seed, band)
      assert.equal(gifts.length, quota, `seed ${seed} band ${band}`)
      assert.ok(quota === 3 || quota === 4)
      const xs = gifts.map((coin) => coin.x).sort((left, right) => left - right)
      for (let index = 1; index < xs.length; index += 1) {
        assert.ok(xs[index] - xs[index - 1] > 8, `seed ${seed} band ${band} ${xs.join(',')}`)
      }
      const repeat = giftsInBand(again, band).map((coin) => coin.x.toFixed(2)).sort()
      assert.deepEqual(xs.map((x) => x.toFixed(2)), repeat, `seed ${seed} band ${band}`)
    }
    const coins = world.coinItems.filter((coin) => coin.x < 300 && coin.type !== 'gift').length
    const gifts = world.coinItems.filter((coin) => coin.x < 300 && coin.type === 'gift').length
    assert.ok(coins > gifts * 5, `coins ${coins} gifts ${gifts}`)
  }
})

test('다른 시드는 선물 위치가 달라질 수 있다', () => {
  const left = layCourse(3, 220).coinItems.filter((coin) => coin.type === 'gift').map((coin) => coin.x.toFixed(2)).join('|')
  const right = layCourse(29, 220).coinItems.filter((coin) => coin.type === 'gift').map((coin) => coin.x.toFixed(2)).join('|')
  assert.notEqual(left, right)
})

test('선물을 집으면 좌상단 선물 수가 늘고 점수도 같이 오른다', () => {
  const world = createWorld({
    seed: 5,
    distance: 20,
    tailX: 20 + 42 + 31,
    coinItems: [{ id: 7, type: 'gift', x: 22.16, y: 0.1, w: 0.32, h: 0.32, collected: false }],
  })
  const stepped = stepWorld(world, { jumpPressed: false, slideHeld: false, paused: false }, 1 / 60)
  assert.equal(stepped.gifts, 1)
  assert.equal(stepped.coins, 1)
  assert.equal(stepped.coinItems.some((coin) => coin.id === 7), false)
})

test('이미 나온 선물을 집어도 그 자리에 새 선물을 채우지 않는다', () => {
  const world = layCourse(11, 160)
  const before = world.coinItems.filter((coin) => coin.type === 'gift').length
  const picked = world.coinItems.find((coin) => coin.type === 'gift')
  world.coinItems = world.coinItems.filter((coin) => coin !== picked)
  ensureGifts(world)
  const after = world.coinItems.filter((coin) => coin.type === 'gift').length
  assert.equal(after, before - 1)
})
