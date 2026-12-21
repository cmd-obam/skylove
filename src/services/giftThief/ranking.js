import { supabase } from '@/lib/supabase'
import { giftThiefPromoPhase, giftThiefRankingOpen } from '@/data/giftThiefPromo.js'
import { createRunSubmitter, giftThiefScore } from '@/games/giftThief/score.js'

export const GIFT_THIEF_TEST_RANKING_MESSAGE =
  '오늘은 테스트 기간입니다. 12월 18일부터 12월 23일까지 랭킹에 기록됩니다.'

export const GIFT_THIEF_RANKING_CLOSED_MESSAGE =
  '랭킹 기간은 12월 18일부터 12월 23일까지입니다.'

function rankingHoldMessage() {
  return giftThiefPromoPhase() === 'preview'
    ? GIFT_THIEF_TEST_RANKING_MESSAGE
    : GIFT_THIEF_RANKING_CLOSED_MESSAGE
}

function saveMessage(error) {
  const text = String(error?.message || error?.details || '')
  if (/ranking not open/i.test(text)) {
    return rankingHoldMessage()
  }
  if (/authentication required/i.test(text)) {
    return '로그인한 회원의 기록만 랭킹에 남습니다.'
  }
  if (/invalid score/i.test(text)) {
    return '점수 값이 올바르지 않아 저장하지 못했습니다.'
  }
  return '기록을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}

async function sendRun({ runId, distance, coins, gifts = 0 }) {
  const score = giftThiefScore(distance, coins, gifts)
  if (!score) {
    return { success: false, code: 'invalid', message: '점수 값이 올바르지 않아 저장하지 못했습니다.' }
  }

  const { data: sessionData } = await supabase.auth.getSession()
  if (!sessionData?.session?.user) {
    return { success: false, code: 'auth', message: '로그인한 회원의 기록만 랭킹에 남습니다.' }
  }

  if (!giftThiefRankingOpen()) {
    const preview = giftThiefPromoPhase() === 'preview'
    return {
      success: false,
      code: preview ? 'preview' : 'closed',
      message: rankingHoldMessage(),
      distance: score.distance,
      coins: score.coins,
      gifts: score.gifts,
      giftPoints: score.giftPoints,
      total: score.total,
      rank: null,
      inserted: false,
    }
  }

  const { data, error } = await supabase.rpc('submit_gift_thief_run', {
    p_run_id: runId,
    p_distance: score.distance,
    p_coins: score.coins,
    p_gifts: score.gifts,
  })

  if (error) {
    const message = saveMessage(error)
    return {
      success: false,
      code: message === GIFT_THIEF_TEST_RANKING_MESSAGE
        ? 'preview'
        : message === GIFT_THIEF_RANKING_CLOSED_MESSAGE
          ? 'closed'
          : 'error',
      message,
      distance: score.distance,
      coins: score.coins,
      gifts: score.gifts,
      giftPoints: score.giftPoints,
      total: score.total,
      rank: null,
      inserted: false,
    }
  }

  const row = Array.isArray(data) ? data[0] : data
  return {
    success: true,
    runId: row?.run_id ?? runId,
    distance: Number(row?.distance_m ?? score.distance),
    coins: Number(row?.coins ?? score.coins),
    gifts: score.gifts,
    giftPoints: score.giftPoints,
    total: Number(row?.total_score ?? score.total),
    rank: row?.rank == null ? null : Number(row.rank),
    inserted: Boolean(row?.inserted),
    message: '',
  }
}

const submitRun = createRunSubmitter(sendRun)

export function submitGiftThiefRun(input) {
  return submitRun(input)
}

function mapDeveloperBest(data) {
  const row = Array.isArray(data) ? data[0] : data
  if (!row || row.total_score == null) return null
  return {
    distance: Number(row.distance_m),
    coins: Number(row.coins),
    total: Number(row.total_score),
  }
}

export async function fetchGiftThiefRanking(limitCount = 50) {
  const [rankingResult, developerResult, sessionResult] = await Promise.all([
    supabase.rpc('get_gift_thief_ranking', { limit_count: limitCount }),
    supabase.rpc('get_gift_thief_developer_best'),
    supabase.auth.getSession(),
  ])

  if (rankingResult.error) {
    return { success: false, rows: [], developer: null, developerStatus: 'error', message: '랭킹을 불러오지 못했습니다.' }
  }

  const rows = (rankingResult.data ?? []).map((row) => ({
    rank: Number(row.rank),
    runId: row.run_id,
    userId: row.user_id ?? null,
    name: row.display_name || '회원',
    distance: Number(row.distance_m),
    coins: Number(row.coins),
    total: Number(row.total_score),
  }))
  const developer = developerResult.error ? null : mapDeveloperBest(developerResult.data)

  return {
    success: true,
    rows,
    developer,
    developerStatus: developerResult.error ? 'error' : developer ? 'ready' : 'empty',
    currentUserId: sessionResult.data?.session?.user?.id ?? null,
    message: '',
  }
}
