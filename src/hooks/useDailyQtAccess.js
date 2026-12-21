import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { fetchDailyQtAccess, revalidateDailyQtAccess } from '@/services/dailyQt/access'
import {
  getDailyQtAccessCache,
  subscribeDailyQtAccess,
} from '@/services/dailyQt/cache'

const CHECKING = {
  loading: true,
  status: 'checking',
  mode: 'review',
  canAccess: false,
  canWrite: false,
  canReadDrafts: false,
  message: '',
}

function fromCache(cache, userId) {
  if (!cache || cache.cleared) {
    return CHECKING
  }

  if (userId && cache.userId && cache.userId !== userId) {
    return CHECKING
  }

  const status = cache.status || (cache.canAccess ? 'granted' : 'denied')
  const keepGranted = status === 'revalidating' && cache.canAccess

  return {
    loading: status === 'checking',
    status,
    mode: cache.mode ?? 'review',
    canAccess: Boolean(cache.canAccess) || keepGranted,
    canWrite: Boolean(cache.canWrite),
    canReadDrafts: Boolean(cache.canReadDrafts),
    message: cache.message || '',
  }
}

export function useDailyQtAccess() {
  const { loading: authLoading, user } = useAuth()
  const userId = user?.id ?? null
  const [access, setAccess] = useState(() => fromCache(getDailyQtAccessCache(), userId))

  useEffect(() => subscribeDailyQtAccess((next) => {
    if (!next || next.cleared) {
      setAccess((current) => {
        if (!userId) {
          return authLoading
            ? CHECKING
            : { ...CHECKING, loading: false, status: 'denied' }
        }

        return current.canAccess
          ? { ...current, status: 'revalidating', loading: false }
          : CHECKING
      })
      return
    }

    setAccess(fromCache(next, userId))
  }), [authLoading, userId])

  useEffect(() => {
    if (authLoading) {
      setAccess((current) => (
        current.canAccess
          ? { ...current, status: 'revalidating', loading: false }
          : { ...CHECKING }
      ))
      return undefined
    }

    if (!userId) {
      setAccess({
        ...CHECKING,
        loading: false,
        status: 'denied',
      })
      return undefined
    }

    let cancelled = false
    const cache = getDailyQtAccessCache()
    const sameUserGrant = cache?.userId === userId && cache.canAccess

    if (sameUserGrant) {
      setAccess(fromCache({ ...cache, status: 'revalidating' }, userId))
    } else {
      setAccess(CHECKING)
    }

    async function load() {
      const result = sameUserGrant
        ? await revalidateDailyQtAccess(userId)
        : await fetchDailyQtAccess({ force: true, userId })

      if (!cancelled) {
        setAccess(fromCache(result, userId))
      }
    }

    load()

    return () => {
      cancelled = true
    }
  }, [authLoading, userId])

  const retry = useCallback(() => {
    if (!userId) {
      return Promise.resolve()
    }

    setAccess(CHECKING)
    return fetchDailyQtAccess({ force: true, userId }).then((result) => {
      setAccess(fromCache(result, userId))
      return result
    })
  }, [userId])

  return {
    loading: authLoading || access.loading || access.status === 'checking',
    status: access.status,
    mode: access.mode ?? 'review',
    canAccess: Boolean(access.canAccess),
    canWrite: Boolean(access.canWrite),
    canReadDrafts: Boolean(access.canReadDrafts),
    message: access.message,
    retry,
  }
}
