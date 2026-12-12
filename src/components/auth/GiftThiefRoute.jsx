import { Outlet } from 'react-router-dom'
import LoginRequiredModal from '@/components/auth/LoginRequiredModal'
import { useGiftThiefRouteGuard } from '@/hooks/useGiftThiefRouteGuard'

function GiftThiefRoute({ children }) {
  const { loading, isAllowed, goToLogin } = useGiftThiefRouteGuard()

  if (loading) {
    return null
  }

  if (!isAllowed) {
    return <LoginRequiredModal isOpen onLogin={goToLogin} />
  }

  return children ?? <Outlet />
}

export default GiftThiefRoute
