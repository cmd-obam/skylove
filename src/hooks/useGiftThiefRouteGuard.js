import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { buildLoginRedirectPath } from '@/utils/loginRedirect'

/** 나도 산타크로스가 되어. 로그인한 회원만 입장 */
export function useGiftThiefRouteGuard() {
  const { isLoggedIn, loading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const returnPath = `${location.pathname}${location.search}${location.hash}`

  const goToLogin = useCallback(() => {
    navigate(buildLoginRedirectPath(returnPath), { replace: true })
  }, [navigate, returnPath])

  return {
    loading,
    isAllowed: isLoggedIn,
    goToLogin,
  }
}
