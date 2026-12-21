import { supabase } from '@/lib/supabase'
import {
  clearDailyQtCache,
  getDailyQtAccessCache,
  getDailyQtAccessPromise,
  setDailyQtAccessCache,
  setDailyQtAccessPromise,
} from '@/services/dailyQt/cache'

const DENIED_ACCESS = {
  mode: 'review',
  canAccess: false,
  canWrite: false,
  canReadDrafts: false,
}

function mapAccess(row) {
  if (!row || typeof row !== 'object') {
    return DENIED_ACCESS
  }

  return {
    mode: row.mode === 'public' ? 'public' : 'review',
    canAccess: row.can_access === true,
    canWrite: row.can_write === true,
    canReadDrafts: row.can_read_drafts === true,
  }
}

export async function fetchDailyQtAccess({ force = false } = {}) {
  if (!force && getDailyQtAccessCache()) {
    return getDailyQtAccessCache()
  }

  if (!force && getDailyQtAccessPromise()) {
    return getDailyQtAccessPromise()
  }

  const promise = (async () => {
    const { data, error } = await supabase.rpc('daily_qt_viewer_access')

    if (error) {
      const denied = { ...DENIED_ACCESS, unavailable: true, message: error.message }
      setDailyQtAccessCache(denied)
      return denied
    }

    const access = mapAccess(data)
    setDailyQtAccessCache(access)
    return access
  })()

  setDailyQtAccessPromise(promise)

  try {
    return await promise
  } finally {
    setDailyQtAccessPromise(null)
  }
}

export { clearDailyQtCache }
