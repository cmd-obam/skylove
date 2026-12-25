import { supabase } from '@/lib/supabase'
import {
  clearDailyQtCache,
  getDailyQtAccessCache,
  getDailyQtAccessGeneration,
  getDailyQtAccessPromise,
  getDailyQtAccessUserId,
  markDailyQtAccessRevalidating,
  setDailyQtAccessCache,
  setDailyQtAccessPromise,
} from '@/services/dailyQt/cache'

const DENIED_ACCESS = {
  mode: 'review',
  canAccess: false,
  canWrite: false,
  canReadDrafts: false,
  status: 'denied',
}

const ERROR_ACCESS = {
  mode: 'review',
  canAccess: false,
  canWrite: false,
  canReadDrafts: false,
  status: 'error',
  unavailable: true,
  message: '권한 정보를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.',
}

const MAX_ATTEMPTS = 3
const RETRY_DELAY_MS = 400

let visibilityBound = false

function delay(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function isTransientAccessError(error) {
  const message = String(error?.message || error || '').toLowerCase()
  const status = Number(error?.status || error?.code || 0)

  return (
    status === 408
    || status === 429
    || status >= 500
    || message.includes('failed to fetch')
    || message.includes('network')
    || message.includes('timeout')
    || message.includes('jwt')
    || message.includes('refresh')
    || message.includes('503')
    || message.includes('502')
    || message.includes('504')
  )
}

function mapAccess(row, userId) {
  if (!row || typeof row !== 'object') {
    return null
  }

  const canAccess = row.can_access === true
  return {
    userId,
    mode: row.mode === 'public' || row.mode === 'members' ? row.mode : 'review',
    canAccess,
    canWrite: row.can_write === true,
    canReadDrafts: row.can_read_drafts === true,
    status: canAccess ? 'granted' : 'denied',
  }
}

async function readSessionUserId() {
  const { data } = await supabase.auth.getSession()
  return data.session?.user?.id ?? null
}

function isCurrentRequest(generation, userId) {
  return generation === getDailyQtAccessGeneration()
    && (!userId || userId === getDailyQtAccessUserId() || getDailyQtAccessCache() == null)
}

async function requestAccess(userId, generation) {
  let lastError = null

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const { data, error } = await supabase.rpc('daily_qt_viewer_access')

    if (!isCurrentRequest(generation, userId)) {
      return { stale: true, generation }
    }

    if (!error) {
      const mapped = mapAccess(data, userId)
      if (!mapped) {
        lastError = { message: 'invalid access response' }
      } else {
        const currentUserId = await readSessionUserId()
        if (!isCurrentRequest(generation, userId) || currentUserId !== userId) {
          return { stale: true, generation }
        }
        setDailyQtAccessCache({ ...mapped, generation })
        return mapped
      }
    } else {
      lastError = error
      if (!isTransientAccessError(error) && attempt === 0) {
        const currentUserId = await readSessionUserId()
        if (!currentUserId) {
          const denied = { ...DENIED_ACCESS, userId, generation }
          if (isCurrentRequest(generation, userId)) {
            setDailyQtAccessCache(denied)
          }
          return denied
        }
      }
    }

    if (attempt < MAX_ATTEMPTS - 1) {
      await delay(RETRY_DELAY_MS * (attempt + 1))
    }
  }

  const currentUserId = await readSessionUserId()
  if (!currentUserId) {
    const denied = { ...DENIED_ACCESS, userId, generation }
    if (isCurrentRequest(generation, userId)) {
      setDailyQtAccessCache(denied)
    }
    return denied
  }

  const failed = {
    ...ERROR_ACCESS,
    userId,
    generation,
    detail: lastError?.message || '',
  }

  if (isCurrentRequest(generation, userId)) {
    setDailyQtAccessCache(failed)
  }

  return failed
}

function ensureVisibilityRefresh() {
  if (visibilityBound || typeof document === 'undefined') {
    return
  }

  visibilityBound = true

  const refresh = () => {
    if (document.visibilityState && document.visibilityState !== 'visible') {
      return
    }

    const cache = getDailyQtAccessCache()
    if (cache?.userId) {
      void revalidateDailyQtAccess(cache.userId)
    }
  }

  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('focus', refresh)
}

export async function fetchDailyQtAccess({ force = false, userId = null } = {}) {
  ensureVisibilityRefresh()

  const sessionUserId = await readSessionUserId()
  const generation = getDailyQtAccessGeneration()
  const cache = getDailyQtAccessCache()

  if (!sessionUserId || (userId && userId !== sessionUserId)) {
    const denied = { ...DENIED_ACCESS, userId: sessionUserId, generation }
    return denied
  }

  if (!force && cache && cache.userId === sessionUserId && cache.status !== 'error') {
    return cache
  }

  const pending = getDailyQtAccessPromise()
  if (pending && pending.generation === generation && pending.userId === sessionUserId) {
    return pending.promise
  }

  const promise = requestAccess(sessionUserId, generation)
  setDailyQtAccessPromise({ promise, generation, userId: sessionUserId })

  try {
    const result = await promise
    if (result?.stale) {
      const latest = getDailyQtAccessCache()
      if (latest && latest.userId === sessionUserId) {
        return latest
      }
      return fetchDailyQtAccess({ force: true })
    }
    return result
  } finally {
    const current = getDailyQtAccessPromise()
    if (current?.promise === promise) {
      setDailyQtAccessPromise(null)
    }
  }
}

export async function revalidateDailyQtAccess(userId) {
  if (!userId) {
    return fetchDailyQtAccess({ force: true })
  }

  markDailyQtAccessRevalidating(userId)
  return fetchDailyQtAccess({ force: true, userId })
}

export { clearDailyQtCache }
