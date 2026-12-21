import { supabase } from '@/lib/supabase'
import { fetchDailyQtAccess } from '@/services/dailyQt/access'

export async function recordDailyQtParticipation(postId) {
  const access = await fetchDailyQtAccess()
  if (!access.canAccess) {
    return { success: false, message: '권한이 없습니다.' }
  }

  const { data, error } = await supabase.rpc('record_daily_qt_participation', {
    p_post_id: postId,
  })

  if (error) {
    return { success: false, message: error.message }
  }

  return { success: true, result: data }
}

export async function fetchTodayDailyQtParticipants() {
  const access = await fetchDailyQtAccess()
  if (!access.canAccess) {
    return { success: false, message: '권한이 없습니다.', participants: [], count: 0 }
  }

  const [{ data, error }, countResult] = await Promise.all([
    supabase.rpc('list_daily_qt_participants'),
    supabase.rpc('count_daily_qt_participants'),
  ])

  if (error) {
    return { success: false, message: error.message, participants: [], count: 0 }
  }

  const participants = (data ?? []).map((row) => ({
    displayName: row.display_name || '회원',
    roleLabel: row.role_label || '',
    participatedAt: row.participated_at,
    nameVisible: row.name_visible !== false,
  }))

  return {
    success: true,
    participants,
    count: Number(countResult.data ?? participants.length),
  }
}
