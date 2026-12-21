import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { fetchDailyQtAccess } from '@/services/dailyQt/access'
import {
  getDailyQtAccessCache,
  subscribeDailyQtAccess,
} from '@/services/dailyQt/cache'

const INITIAL = {
  loading: true,
  mode: 'review',
  canAccess: false,
  canWrite: false,
  canReadDrafts: false,
}

export function useDailyQtAccess() {
  const { loading: authLoading, user } = useAuth()
  const [access, setAccess] = useState(() => getDailyQtAccessCache() ?? INITIAL)

  useEffect(() => subscribeDailyQtAccess((next) => {
    if (!next) {
      setAccess({ ...INITIAL, loading: false })
      return
    }

    setAccess({ ...next, loading: false })
  }), [])

  useEffect(() => {
    if (authLoading) {
      setAccess((current) => ({ ...current, loading: current.canAccess ? false : true }))
      return undefined
    }

    let cancelled = false

    async function load() {
      const result = await fetchDailyQtAccess({ force: true })
      if (!cancelled) {
        setAccess({ ...result, loading: false })
      }
    }

    load()

    return () => {
      cancelled = true
    }
  }, [authLoading, user?.id])

  return {
    loading: authLoading || access.loading,
    mode: access.mode ?? 'review',
    canAccess: Boolean(access.canAccess),
    canWrite: Boolean(access.canWrite),
    canReadDrafts: Boolean(access.canReadDrafts),
  }
}
