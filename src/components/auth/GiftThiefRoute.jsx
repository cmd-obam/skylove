import { Outlet } from 'react-router-dom'
import AccessDeniedModal from '@/components/auth/AccessDeniedModal'
import { useGiftThiefRouteGuard } from '@/hooks/useGiftThiefRouteGuard'

function GiftThiefRoute({ children }) {
  const { loading, isAllowed, goMypage } = useGiftThiefRouteGuard()

  if (loading) {
    return null
  }

  if (!isAllowed) {
    return <AccessDeniedModal isOpen onConfirm={goMypage} />
  }

  return children ?? <Outlet />
}

export default GiftThiefRoute
