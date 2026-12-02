import assert from 'node:assert/strict'
import test from 'node:test'
import { ALLEY_CONFIG, runSpeed } from '../src/games/giftThief/config.js'
import { trackClears } from '../src/games/giftThief/clearance.js'
import { createWorld } from '../src/games/giftThief/physics.js'
import { landsWithSingleJump } from '../src/games/giftThief/hop.js'
import { placePlatforms, platformReach } from '../src/games/giftThief/platforms.js'
import { createCourseSeed, mulberry32 } from '../src/games/giftThief/random.js'
import { buildRoute, isRoutePattern, rehearseRoute, routeSpeeds } from '../src/games/giftThief/routes.js'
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

test('발판 경로는 착지, 발판 위 점프, 큰 장애물, 연속 발판을 속도별로 통과한다', () => {
  assert.equal(ALLEY_CONFIG.speed, 2.4)
  assert.equal(ALLEY_CONFIG.feverSpeedMultiplier, 1.6)
  assert.equal(ALLEY_CONFIG.firstJumpHeight, 0.825)
  assert.equal(ALLEY_CONFIG.secondJumpHeight, 1.05)
  assert.equal(ALLEY_CONFIG.gravity, 22)

  const kinds = ['step', 'stairs', 'vault']
  for (const origin of [40, 300, 500]) {
    for (const kind of kinds) {
      const route = buildRoute(kind, origin, mulberry32((origin + 17) * kind.length), ALLEY_CONFIG)
      assert.ok(route, `${kind} @ ${origin}`)
      const speeds = routeSpeeds(ALLEY_CONFIG, origin)
      const band = rehearseRoute(route, speeds[0], ALLEY_CONFIG, true)
      const fever = rehearseRoute(route, speeds[speeds.length - 1], ALLEY_CONFIG, false)
      assert.ok(band?.landed, `${kind} land ${origin}`)
      assert.equal(band.jumpReset, true, `${kind} reset ${origin}`)
      assert.ok(band.singleCrest > 0.75 && band.singleCrest < 0.95, `${kind} single ${band?.singleCrest}`)
      assert.ok(band.doubleCrest > 1.6 && band.doubleCrest < 2.2, `${kind} double ${band?.doubleCrest}`)
      assert.equal(band.dismounted, true, `${kind} dismount ${origin}`)
      assert.ok(fever?.landed && fever.dismounted, `${kind} fever ${origin}`)
      assert.ok(Math.abs(speeds[speeds.length - 1] - runSpeed(ALLEY_CONFIG, true, origin + 16)) < 1e-5)
      if (kind === 'vault') {
        assert.equal(band.cleared, true)
        assert.equal(band.singleFailed, true)
        assert.equal(band.edgeTakeoff, true)
        assert.equal(band.usedDouble, true)
        const platform = route.platforms[0]
        const obstacle = route.obstacles[0]
        assert.ok(platform.x + platform.w < obstacle.x - 0.05)
        assert.equal(obstacle.type, 'clothing')
      }
      if (kind === 'stairs') {
        assert.ok(route.platforms.length >= 2)
        for (let index = 1; index < route.platforms.length; index += 1) {
          const previous = route.platforms[index - 1]
          assert.ok(route.platforms[index].x >= previous.x + previous.w - 0.02)
        }
      }
      for (const platform of route.platforms) {
        assert.ok(platform.y >= -1e-6)
        assert.ok(platform.w >= 1.45 - 1e-6)
      }
    }
  }

  const impossible = {
    platforms: [{ type: 'footrest', x: 20, y: 1.4, w: 1.6, h: 1.2, surface: 2.6, role: 'step' }],
    obstacles: [],
  }
  assert.equal(rehearseRoute(impossible, 2.4), null)

  const seen = { step: 0, stairs: 0, vault: 0 }
  let routes = 0
  let pieces = 0
  let doubledStairs = 0
  const signatures = new Set()
  for (let seed = 1; seed <= 12; seed += 1) {
    const world = createWorld({ seed: seed * 17 + 3 })
    let guard = 0
    while (world.tailX < 340 && guard < 60) {
      guard += 1
      world.distance = world.tailX
      spawnAhead(world, world.distance)
      placePlatforms(world)
    }
    signatures.add((world.patternCounts?.vault || 0) + ':' + (world.platforms || []).map((item) => `${item.role || 'decor'}@${item.x.toFixed(0)}`).join('|'))
    for (const name of Object.keys(world.patternCounts || {})) {
      pieces += world.patternCounts[name]
    }
    const placed = []
    for (const obstacle of world.obstacles) {
      placed.push({ route: isRoutePattern(obstacle.pattern), role: obstacle.pattern, x: obstacle.x })
    }
    for (const platform of world.platforms || []) {
      if (isRoutePattern(platform.role)) {
        placed.push({ route: true, role: platform.role, x: platform.x })
      }
    }
    placed.sort((left, right) => left.x - right.x)
    let previous = null
    for (const piece of placed) {
      if (piece.route && previous?.route && previous.role === piece.role && piece.x < previous.x + 6) {
        continue
      }
      if (piece.route && previous?.route) {
        assert.fail(`seed ${seed} stacked ${previous.role} ${piece.role}`)
      }
      previous = piece
    }
    for (const name of ['step', 'stairs', 'vault']) {
      seen[name] += world.patternCounts?.[name] || 0
      routes += world.patternCounts?.[name] || 0
    }
    const stairs = (world.platforms || []).filter((platform) => platform.role === 'stairs')
    for (let index = 1; index < stairs.length; index += 1) {
      const gap = stairs[index].x - (stairs[index - 1].x + stairs[index - 1].w)
      if (gap < 3 && stairs[index].surface - stairs[index - 1].surface > 0.45) {
        doubledStairs += 1
      }
    }
    assert.equal(trackClears(world.obstacles), true, `seed ${seed}`)
    for (const platform of world.platforms || []) {
      assert.equal(world.obstacles.some((obstacle) => platform.x < obstacle.x + obstacle.w - 0.05 && platform.x + platform.w > obstacle.x + 0.05), false)
      for (const other of world.platforms || []) {
        if (other !== platform) {
          assert.ok(platform.x >= other.x + other.w - 0.05 || other.x >= platform.x + platform.w - 0.05)
        }
      }
    }
  }
  assert.ok(seen.step >= 3, `step ${seen.step}`)
  assert.ok(seen.stairs >= 3, `stairs ${seen.stairs}`)
  assert.ok(seen.vault >= 3, `vault ${seen.vault}`)
  assert.equal(doubledStairs, 0)
  assert.ok(routes / pieces < 0.4, `route share ${routes}/${pieces}`)
  assert.ok(routes / pieces > 0.04, `route share ${routes}/${pieces}`)
  assert.ok(signatures.size > 8)
})

test('기본 발판 연결은 1단 점프의 착지 시점과 수평 거리로 도달한다', () => {
  const speeds = [
    ALLEY_CONFIG.speed,
    runSpeed(ALLEY_CONFIG, false, 500),
    runSpeed(ALLEY_CONFIG, true, 500),
  ]
  let groundHops = 0
  let rises = 0
  let chains = 0
  for (let seed = 1; seed <= 24; seed += 1) {
    const world = courseOf(seed * 131 + 9)
    const platforms = (world.platforms || []).slice().sort((left, right) => left.x - right.x)
    platforms.forEach((platform, index) => {
      const earlier = platforms[index - 1]
      const gap = earlier ? platform.x - (earlier.x + earlier.w) : Infinity
      const fromDeck = earlier && gap < 1.2
      const from = fromDeck
        ? earlier
        : { x: Math.max(0, platform.x - 6), w: 0, surface: 0 }
      if (!fromDeck && platform.surface > 0.72) {
        return
      }
      const speed = runSpeed(ALLEY_CONFIG, false, platform.x)
      const fever = runSpeed(ALLEY_CONFIG, true, platform.x)
      assert.equal(landsWithSingleJump(from, platform, speed, ALLEY_CONFIG), true, `seed ${seed} band ${index}`)
      assert.equal(landsWithSingleJump(from, platform, fever, ALLEY_CONFIG), true, `seed ${seed} fever ${index}`)
      if (!fromDeck) {
        groundHops += 1
      } else if (platform.surface > earlier.surface + 0.05) {
        rises += 1
        chains += 1
      } else {
        chains += 1
      }
    })
  }
  assert.ok(groundHops >= 8, `ground ${groundHops}`)
  assert.ok(rises >= 4, `rises ${rises}`)
  assert.ok(chains >= 8, `chains ${chains}`)
  assert.ok(speeds[2] > speeds[1] && speeds[1] > speeds[0])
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
    let lastEdge = world.obstacles[0] ? world.obstacles[0].x + world.obstacles[0].w : 0
    for (let index = 1; index < world.obstacles.length; index += 1) {
      const item = world.obstacles[index]
      typeRun = item.type === world.obstacles[index - 1].type ? typeRun + 1 : 1
      assert.ok(typeRun <= 2, sequence)
      if (item.group !== lastGroup) {
        const routeBetween = (world.platforms || []).some((platform) => platform.role && platform.x > lastEdge && platform.x < item.x)
        patternRun = item.pattern === lastPattern && !routeBetween ? patternRun + 1 : 1
        assert.ok(patternRun <= 2, sequence)
        lastGroup = item.group
        lastPattern = item.pattern
        lastEdge = item.x + item.w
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
