import { useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { canPlayGiftThief } from '@/services/auth/roles'

/** 나도 산타크로스가 되어. 최고관리자, 관리자, 담임목사만 입장 */
export function useGiftThiefRouteGuard() {
  const { profile, isLoggedIn, loading } = useAuth()
  const navigate = useNavigate()
  const isAllowed = useMemo(
    () => isLoggedIn && canPlayGiftThief(profile),
    [isLoggedIn, profile],
  )

  const goMypage = useCallback(() => {
    navigate('/member/edit', { replace: true })
  }, [navigate])

  return {
    loading,
    isAllowed,
    goMypage,
  }
}
