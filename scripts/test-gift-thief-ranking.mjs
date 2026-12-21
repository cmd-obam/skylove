import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bestGiftThiefRuns,
  compareGiftThiefRuns,
  createRunSubmitter,
  giftThiefDeveloperMessage,
  giftThiefScore,
  rankGiftThiefRuns,
  shouldSaveGiftThiefRun,
  withCurrentRankingNames,
} from '../src/games/giftThief/score.js'
import { startAlleySession } from '../src/games/giftThief/session.js'

test('거리의 소수점은 버리고 동전과 선물 점수를 더한다', () => {
  assert.deepEqual(giftThiefScore(100, 50), {
    distance: 100,
    coins: 50,
    gifts: 0,
    giftPoints: 0,
    total: 150,
  })
  assert.deepEqual(giftThiefScore(350, 120, 3), {
    distance: 350,
    coins: 120,
    gifts: 3,
    giftPoints: 15,
    total: 485,
  })
  assert.deepEqual(giftThiefScore(99.9, 10, 1.9), {
    distance: 99,
    coins: 10,
    gifts: 1,
    giftPoints: 5,
    total: 114,
  })
  assert.equal(giftThiefScore(-1, 10), null)
  assert.equal(giftThiefScore(10, -1), null)
  assert.equal(giftThiefScore(10, 0, -1), null)
  assert.equal(giftThiefScore(1000001, 0), null)
})

test('개발자 기록 안내는 본인 최고 총점과 비교한다', () => {
  assert.equal(giftThiefDeveloperMessage(null, 100), '아직 도전 전입니다!')
  assert.equal(giftThiefDeveloperMessage(2000, null), '개발자의 기록에 도전해보세요!')
  assert.equal(giftThiefDeveloperMessage(2000, 1999), '개발자의 기록에 도전해보세요!')
  assert.equal(giftThiefDeveloperMessage(2000, 2000), '개발자와 같은 기록이에요!')
  assert.equal(giftThiefDeveloperMessage(2000, 2001), '개발자의 기록을 넘어섰어요!')
})

test('랭킹은 총점, 거리, 동전, 먼저 기록한 순서다', () => {
  const rows = rankGiftThiefRuns([
    { id: 'low', total: 100, distance: 80, coins: 20, createdAt: 1 },
    { id: 'high', total: 200, distance: 100, coins: 100, createdAt: 5 },
    { id: 'far', total: 150, distance: 120, coins: 30, createdAt: 4 },
    { id: 'near', total: 150, distance: 90, coins: 60, createdAt: 2 },
    { id: 'coins', total: 150, distance: 90, coins: 60, createdAt: 3 },
    { id: 'early', total: 150, distance: 90, coins: 60, createdAt: 1 },
  ])

  assert.deepEqual(rows.map((row) => row.id), ['high', 'far', 'early', 'near', 'coins', 'low'])
  assert.deepEqual(rows.map((row) => row.rank), [1, 2, 3, 4, 5, 6])
  assert.ok(compareGiftThiefRuns(rows[2], rows[3]) < 0)
})

test('랭킹은 사용자마다 최고 총점 한 줄만 보여 준다', () => {
  const runs = [
    ...[299, 599, 466, 388, 699].map((total, index) => ({
      userId: 'A',
      id: `A-${index}`,
      total,
      distance: total,
      coins: 0,
      createdAt: index,
    })),
    ...[602, 1765, 394, 304].map((total, index) => ({
      userId: 'B',
      id: `B-${index}`,
      total,
      distance: total,
      coins: 0,
      createdAt: index,
    })),
  ]

  const ranked = bestGiftThiefRuns(runs)

  assert.deepEqual(
    ranked.map((row) => [row.userId, row.total, row.rank]),
    [
      ['B', 1765, 1],
      ['A', 699, 2],
    ],
  )
})

test('닉네임을 바꾸면 같은 회원 기록의 표시 이름만 바뀐다', () => {
  const runs = [
    { userId: 'member-1', total: 470, distance: 350, coins: 120 },
    { userId: 'member-1', total: 109, distance: 99, coins: 10 },
  ]
  const before = withCurrentRankingNames(runs, new Map([
    ['member-1', { name: '김하늘', nickname: '산타', nicknameEnabled: false }],
  ]))
  const after = withCurrentRankingNames(runs, new Map([
    ['member-1', { name: '김하늘', nickname: '산타', nicknameEnabled: true }],
  ]))

  assert.deepEqual(before.map((row) => row.name), ['김하늘', '김하늘'])
  assert.deepEqual(after.map((row) => row.name), ['산타', '산타'])
  assert.equal(after[0].total, 470)
  assert.equal(after[1].distance, 99)
  assert.equal(after[0].userId, 'member-1')
})

test('게임 오버 기록은 한 번만 저장되고 재시작 기록은 새로 저장된다', async () => {
  assert.equal(shouldSaveGiftThiefRun(false), false)
  assert.equal(shouldSaveGiftThiefRun(true), true)

  const calls = []
  const submit = createRunSubmitter(async (input) => {
    calls.push(input.runId)
    if (input.runId === 'fail') {
      return { success: false, code: 'error' }
    }
    return { success: true, runId: input.runId }
  })

  const [first, second] = await Promise.all([
    submit({ runId: 'run-a', distance: 10, coins: 1 }),
    submit({ runId: 'run-a', distance: 10, coins: 1 }),
  ])
  assert.equal(first.success, true)
  assert.equal(second.success, true)
  assert.deepEqual(calls, ['run-a'])

  const failed = await submit({ runId: 'fail', distance: 1, coins: 1 })
  assert.equal(failed.success, false)
  const retried = await submit({ runId: 'fail', distance: 1, coins: 1 })
  assert.equal(retried.success, false)
  assert.equal(calls.filter((id) => id === 'fail').length, 2)

  const next = await submit({ runId: 'run-b', distance: 20, coins: 2 })
  assert.equal(next.success, true)
  assert.deepEqual(calls, ['run-a', 'fail', 'fail', 'run-b'])

  const firstSession = startAlleySession()
  const secondSession = startAlleySession()
  assert.notEqual(firstSession.runId, secondSession.runId)
  assert.equal(firstSession.world.distance, 0)
  assert.equal(firstSession.world.coins, 0)
  assert.equal(secondSession.world.gameOver, false)
})
