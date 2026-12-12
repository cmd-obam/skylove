import { supabase } from '@/lib/supabase'
import { createRunSubmitter, giftThiefScore } from '@/games/giftThief/score.js'

function saveMessage(error) {
  const text = String(error?.message || error?.details || '')
  if (/authentication required/i.test(text)) {
    return '로그인한 회원의 기록만 랭킹에 남습니다.'
  }
  if (/invalid score/i.test(text)) {
    return '점수 값이 올바르지 않아 저장하지 못했습니다.'
  }
  return '기록을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}

async function sendRun({ runId, distance, coins }) {
  const score = giftThiefScore(distance, coins)
  if (!score) {
    return { success: false, code: 'invalid', message: '점수 값이 올바르지 않아 저장하지 못했습니다.' }
  }

  const { data: sessionData } = await supabase.auth.getSession()
  if (!sessionData?.session?.user) {
    return { success: false, code: 'auth', message: '로그인한 회원의 기록만 랭킹에 남습니다.' }
  }

  const { data, error } = await supabase.rpc('submit_gift_thief_run', {
    p_run_id: runId,
    p_distance: score.distance,
    p_coins: score.coins,
  })

  if (error) {
    return { success: false, code: 'error', message: saveMessage(error) }
  }

  const row = Array.isArray(data) ? data[0] : data
  return {
    success: true,
    runId: row?.run_id ?? runId,
    distance: Number(row?.distance_m ?? score.distance),
    coins: Number(row?.coins ?? score.coins),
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

export async function fetchGiftThiefRanking(limitCount = 50) {
  const { data, error } = await supabase.rpc('get_gift_thief_ranking', {
    limit_count: limitCount,
  })

  if (error) {
    return { success: false, rows: [], message: '랭킹을 불러오지 못했습니다.' }
  }

  const { data: sessionData } = await supabase.auth.getSession()
  const rows = (data ?? []).map((row) => ({
    rank: Number(row.rank),
    runId: row.run_id,
    userId: row.user_id ?? null,
    name: row.display_name || '회원',
    distance: Number(row.distance_m),
    coins: Number(row.coins),
    total: Number(row.total_score),
  }))

  return {
    success: true,
    rows,
    currentUserId: sessionData?.session?.user?.id ?? null,
    message: '',
  }
}
