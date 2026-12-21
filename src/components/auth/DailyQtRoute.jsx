import { Outlet } from 'react-router-dom'
import AccessDeniedModal from '@/components/auth/AccessDeniedModal'
import { useDailyQtAccess } from '@/hooks/useDailyQtAccess'
import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

function DailyQtRoute({ children }) {
  const { loading, canAccess } = useDailyQtAccess()
  const navigate = useNavigate()

  const goHome = useCallback(() => {
    navigate('/', { replace: true })
  }, [navigate])

  if (loading) {
    return null
  }

  if (!canAccess) {
    return <AccessDeniedModal isOpen onConfirm={goHome} />
  }

  return children ?? <Outlet />
}

export default DailyQtRoute
