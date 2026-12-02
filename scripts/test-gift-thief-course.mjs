import assert from 'node:assert/strict'
import test from 'node:test'
import { ALLEY_CONFIG } from '../src/games/giftThief/config.js'
import { trackClears } from '../src/games/giftThief/clearance.js'
import { createWorld } from '../src/games/giftThief/physics.js'
import { placePlatforms, platformReach } from '../src/games/giftThief/platforms.js'
import { createCourseSeed } from '../src/games/giftThief/random.js'
import { coinTouchesObstacle, commitGroundCoins, settlePlatformCoins, spawnAhead } from '../src/games/giftThief/spawn.js'
import { startAlleySession } from '../src/games/giftThief/session.js'

const DISTANCE = 220

function courseOf(seed) {
  const world = createWorld({ seed })
  let guard = 0
  while (world.tailX < DISTANCE && guard < 40) {
    guard += 1
    world.distance = world.tailX
    spawnAhead(world, world.distance)
    placePlatforms(world)
    commitGroundCoins(world)
    settlePlatformCoins(world)
  }
  return world
}

function signature(world) {
  const obstacles = world.obstacles.map((item) => `${item.type}@${item.x.toFixed(1)}`).join('|')
  const platforms = (world.platforms || []).map((item) => `${item.type}@${item.x.toFixed(1)}:${item.surface.toFixed(2)}`).join('|')
  return `${obstacles}#${platforms}`
}

test('500m까지 빨라져도 장애물과 발판과 동전이 겹치지 않고 통과된다', () => {
  for (const seed of [11, 29, 83]) {
    const world = createWorld({ seed })
    let guard = 0
    while (world.tailX < 520 && guard < 80) {
      guard += 1
      world.distance = world.tailX
      spawnAhead(world, world.distance)
      placePlatforms(world)
      commitGroundCoins(world)
      settlePlatformCoins(world)
    }
    assert.ok(world.tailX >= 520, `seed ${seed}`)
    assert.equal(trackClears(world.obstacles), true, `seed ${seed}`)
    for (let index = 1; index < world.obstacles.length; index += 1) {
      const gap = world.obstacles[index].x - (world.obstacles[index - 1].x + world.obstacles[index - 1].w)
      assert.ok(gap > 0.05, `seed ${seed}`)
    }
    for (const coin of world.coinItems) {
      assert.equal(world.obstacles.some((obstacle) => coinTouchesObstacle(coin, obstacle)), false, `seed ${seed}`)
    }
    for (let index = 1; index < world.platforms.length; index += 1) {
      const previous = world.platforms[index - 1]
      assert.ok(world.platforms[index].x >= previous.x + previous.w - 0.02, `seed ${seed}`)
    }
  }
})

test('같은 시드는 같은 코스이고 다른 시드는 다른 코스다', () => {
  const left = courseOf(481516)
  const right = courseOf(481516)
  const other = courseOf(481517)
  assert.equal(signature(left), signature(right))
  assert.equal(
    left.coinItems.map((coin) => `${coin.pattern}@${coin.x.toFixed(2)}:${coin.y.toFixed(2)}`).join('|'),
    right.coinItems.map((coin) => `${coin.pattern}@${coin.x.toFixed(2)}:${coin.y.toFixed(2)}`).join('|'),
  )
  assert.notEqual(signature(left), signature(other))
  assert.equal(left.seed, 481516)
  assert.equal(left.rng === right.rng, false)
})

test('재시작은 새 시드를 만들고 그 시드로 코스를 다시 만들 수 있다', () => {
  const seeds = new Set()
  for (let index = 0; index < 20; index += 1) {
    const session = startAlleySession()
    assert.equal(Number.isInteger(session.seed), true)
    assert.equal(session.world.seed, session.seed)
    assert.equal(session.world.distance, 0)
    assert.equal(session.world.obstacles.length, 0)
    seeds.add(session.seed)
  }
  assert.ok(seeds.size >= 18, `seeds ${seeds.size}`)
  assert.equal(Number.isInteger(createCourseSeed()), true)
})

test('시드 100개의 장애물, 발판, 동전은 서로 다르고 넘을 수 있다', () => {
  const reach = platformReach(ALLEY_CONFIG)
  const totals = { trash: 0, recycling: 0, clothing: 0, wire: 0 }
  const patterns = {}
  const coinPatterns = {}
  const surfaces = []
  const firstPlatformX = []
  const sequences = new Set()
  const gapSets = []
  let impossible = 0
  let platformOverlaps = 0
  let buried = 0
  let coinHits = 0
  let brokenRows = 0
  let chained = 0
  let groundRuns = 0
  let flatCoins = 0
  let platformCoins = 0

  for (let seed = 1; seed <= 100; seed += 1) {
    const world = courseOf(seed * 997 + 13)
    const sequence = world.obstacles.map((item) => item.pattern || item.type).join(',')
    sequences.add(sequence)
    assert.equal(trackClears(world.obstacles), true, `seed ${seed}`)
    if (!trackClears(world.obstacles)) {
      impossible += 1
    }

    let typeRun = 1
    let patternRun = 1
    let lastGroup = world.obstacles[0]?.group
    let lastPattern = world.obstacles[0]?.pattern
    for (let index = 1; index < world.obstacles.length; index += 1) {
      const item = world.obstacles[index]
      typeRun = item.type === world.obstacles[index - 1].type ? typeRun + 1 : 1
      assert.ok(typeRun <= 2, sequence)
      if (item.group !== lastGroup) {
        patternRun = item.pattern === lastPattern ? patternRun + 1 : 1
        assert.ok(patternRun <= 2, sequence)
        lastGroup = item.group
        lastPattern = item.pattern
      }
    }
    assert.ok(world.obstacles.filter((item) => item.x < 40).every((item) => item.type !== 'clothing' && item.pattern !== 'pair'))
    assert.ok(world.obstacles.filter((item) => item.type === 'clothing').every((item) => item.x >= 80))

    const gaps = []
    for (let index = 1; index < world.obstacles.length; index += 1) {
      const previous = world.obstacles[index - 1]
      const next = world.obstacles[index]
      const gap = next.x - (previous.x + previous.w)
      gaps.push(gap)
      assert.ok(gap > 0.05, `seed ${seed} gap ${gap}`)
    }
    gapSets.push(Math.max(...gaps) - Math.min(...gaps))

    for (const type of Object.keys(totals)) {
      totals[type] += world.spawnCounts?.[type] || 0
    }
    for (const [pattern, count] of Object.entries(world.patternCounts || {})) {
      patterns[pattern] = (patterns[pattern] || 0) + count
    }
    if ((world.patternCounts?.trash || 0) + (world.patternCounts?.recycling || 0) + (world.patternCounts?.wire || 0) > 0) {
      groundRuns += 1
    }

    const platforms = world.platforms || []
    if (platforms[0]) {
      firstPlatformX.push(platforms[0].x)
    }
    for (let index = 0; index < platforms.length; index += 1) {
      const platform = platforms[index]
      surfaces.push(platform.surface)
      assert.ok(platform.w >= 1.45 - 1e-6, `seed ${seed} width`)
      assert.ok(platform.surface <= reach.double + 1e-6, `seed ${seed} high ${platform.surface}`)
      assert.ok(platform.y >= -1e-6, `seed ${seed} buried`)
      if (platform.y < -1e-6) {
        buried += 1
      }
      assert.equal(Math.abs(platform.surface - (platform.y + platform.h)) < 1e-6, true)
      for (const obstacle of world.obstacles) {
        const separated = platform.x + platform.w <= obstacle.x + 0.05 || obstacle.x + obstacle.w <= platform.x + 0.05
        assert.equal(separated, true, `seed ${seed} platform on obstacle`)
      }
      const next = platforms[index + 1]
      if (!next) {
        continue
      }
      if (next.x < platform.x + platform.w - 0.02) {
        platformOverlaps += 1
      }
      assert.ok(next.x >= platform.x + platform.w - 0.02, `seed ${seed} stacked platforms`)
      if (next.x - (platform.x + platform.w) < 2.2) {
        chained += 1
      }
    }

    const coins = world.coinItems.slice().sort((left, right) => left.x - right.x)
    const seen = new Set()
    for (const coin of coins) {
      seen.add(coin.pattern)
      coinPatterns[coin.pattern] = (coinPatterns[coin.pattern] || 0) + 1
      for (const obstacle of world.obstacles) {
        if (coinTouchesObstacle(coin, obstacle)) {
          coinHits += 1
        }
        assert.equal(coinTouchesObstacle(coin, obstacle), false, `seed ${seed}`)
      }
    }
    if (seen.has('run')) {
      flatCoins += 1
    }
    if (seen.has('platform')) {
      platformCoins += 1
    }
    for (let index = 1; index < coins.length; index += 1) {
      const gap = coins[index].x - coins[index - 1].x
      if (gap < ALLEY_CONFIG.coinSpacing * 0.8 - 0.001) {
        brokenRows += 1
      }
      assert.ok(gap >= ALLEY_CONFIG.coinSpacing * 0.8 - 0.001, `seed ${seed} coins ${gap}`)
    }
    assert.ok(seen.size >= 2, `seed ${seed} patterns ${[...seen].join(',')}`)
  }

  const obstacleTotal = Object.values(totals).reduce((sum, count) => sum + count, 0)
  for (const type of Object.keys(totals)) {
    const share = totals[type] / obstacleTotal
    assert.ok(share > 0.08 && share < 0.45, `${type} ${share} ${JSON.stringify(totals)}`)
  }
  assert.ok(patterns.pair > 0)
  assert.ok(patterns.clothing > 0)
  assert.ok(sequences.size >= 95, `unique ${sequences.size}`)
  assert.ok(Math.min(...gapSets) > 1.5, `gap spread ${Math.min(...gapSets)}`)

  const low = Math.min(...surfaces)
  const high = Math.max(...surfaces)
  assert.ok(surfaces.length > 100, `platforms ${surfaces.length}`)
  assert.ok(high - low > 0.6, `surface ${low}..${high}`)
  assert.ok(new Set(surfaces.map((value) => value.toFixed(2))).size > 12)
  assert.ok(new Set(firstPlatformX.map((value) => value.toFixed(1))).size > 15)

  assert.ok(flatCoins >= 20, `flat courses ${flatCoins}`)
  assert.ok(platformCoins >= 20, `platform coin courses ${platformCoins}`)
  assert.ok(coinPatterns.run > 0)
  assert.ok(coinPatterns.platform > 0)
  assert.ok(coinPatterns.wire > 0 || coinPatterns.slide > 0)
  assert.ok(groundRuns === 100)
  assert.equal(impossible, 0)
  assert.equal(platformOverlaps, 0)
  assert.equal(buried, 0)
  assert.equal(coinHits, 0)
  assert.equal(brokenRows, 0)
  assert.ok(chained > 10, `chained ${chained}`)

  console.info('[gift-thief] course sample', {
    totals,
    patterns,
    coinPatterns,
    unique: sequences.size,
    platforms: surfaces.length,
    surface: [Number(low.toFixed(3)), Number(high.toFixed(3))],
    flatCoins,
    platformCoins,
    chained,
  })
})
