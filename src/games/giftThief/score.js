import { getPublicDisplayName } from '../../utils/getPublicDisplayName.js'

/** Completed meters, coins, and gift boxes. One gift is worth GIFT_THIEF_GIFT_POINTS. */
export const GIFT_THIEF_SCORE_MAX = 1000000
export const GIFT_THIEF_GIFT_POINTS = 5

export function giftThiefScore(distance, coins, gifts = 0) {
  const meters = Math.floor(Number(distance))
  const coinCount = Math.floor(Number(coins))
  const giftCount = Math.floor(Number(gifts))
  if (!Number.isInteger(meters) || !Number.isInteger(coinCount) || !Number.isInteger(giftCount)) {
    return null
  }
  if (
    meters < 0 ||
    coinCount < 0 ||
    giftCount < 0 ||
    meters > GIFT_THIEF_SCORE_MAX ||
    coinCount > GIFT_THIEF_SCORE_MAX ||
    giftCount > GIFT_THIEF_SCORE_MAX
  ) {
    return null
  }
  const giftPoints = giftCount * GIFT_THIEF_GIFT_POINTS
  return {
    distance: meters,
    coins: coinCount,
    gifts: giftCount,
    giftPoints,
    total: meters + coinCount + giftPoints,
  }
}

/** A run is stored only after the hearts run out. Leaving for home does not qualify. */
export function shouldSaveGiftThiefRun(gameOver) {
  return gameOver === true
}

export function compareGiftThiefRuns(left, right) {
  if (right.total !== left.total) return right.total - left.total
  if (right.distance !== left.distance) return right.distance - left.distance
  if (right.coins !== left.coins) return right.coins - left.coins
  return left.createdAt - right.createdAt
}

export function rankGiftThiefRuns(rows) {
  return [...rows].sort(compareGiftThiefRuns).map((row, index) => ({ ...row, rank: index + 1 }))
}

/** One row per player: the run that sorts first for that user. */
export function bestGiftThiefRuns(rows) {
  const bestByUser = new Map()

  for (const row of rows) {
    const current = bestByUser.get(row.userId)
    if (!current || compareGiftThiefRuns(row, current) < 0) {
      bestByUser.set(row.userId, row)
    }
  }

  return rankGiftThiefRuns([...bestByUser.values()])
}

/** Side-panel copy. A missing personal best keeps the default challenge. */
export function giftThiefDeveloperMessage(developerTotal, myBestTotal) {
  if (developerTotal == null) return '아직 도전 전입니다!'
  if (myBestTotal == null || !Number.isFinite(myBestTotal)) return '개발자의 기록에 도전해보세요!'
  if (myBestTotal > developerTotal) return '개발자의 기록을 넘어섰어요!'
  if (myBestTotal === developerTotal) return '개발자와 같은 기록이에요!'
  return '개발자의 기록에 도전해보세요!'
}

export function formatGiftThiefCount(value) {
  return Number(value).toLocaleString('ko-KR')
}

/** Live profile label. The run stays attached to userId, so a nickname edit does not delete it. */
export function giftThiefRankingName(profile) {
  return getPublicDisplayName(profile, { fallback: '회원' })
}

export function withCurrentRankingNames(rows, profilesById) {
  return rows.map((row) => ({
    ...row,
    name: giftThiefRankingName(profilesById.get(row.userId)),
  }))
}

/** One in-flight or completed save per run. A failed save can be tried again; a new run is separate. */
export function createRunSubmitter(send) {
  const pending = new Map()

  return function submit(input) {
    const runId = input?.runId
    if (!runId) {
      return Promise.resolve({
        success: false,
        code: 'invalid',
        message: '게임 기록을 확인하지 못했습니다.',
      })
    }

    const current = pending.get(runId)
    if (current) return current

    const task = Promise.resolve()
      .then(() => send(input))
      .then((result) => {
        if (!result?.success) pending.delete(runId)
        return result
      })
      .catch((error) => {
        pending.delete(runId)
        throw error
      })

    pending.set(runId, task)
    return task
  }
}
