import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import AccessDeniedModal from '@/components/auth/AccessDeniedModal'
import LoginRequiredModal from '@/components/auth/LoginRequiredModal'
import { useAuth } from '@/contexts/AuthContext'
import { useDailyQtAccess } from '@/hooks/useDailyQtAccess'
import { buildLoginRedirectPath } from '@/utils/loginRedirect'
import { useCallback } from 'react'
import '@/pages/dailyQt/DailyQt.css'

function DailyQtRoute({ children }) {
  const { isLoggedIn, loading: authLoading } = useAuth()
  const { status, canAccess, retry, message } = useDailyQtAccess()
  const navigate = useNavigate()
  const location = useLocation()
  const returnPath = `${location.pathname}${location.search}${location.hash}`

  const goHome = useCallback(() => {
    navigate('/', { replace: true })
  }, [navigate])

  const goToLogin = useCallback(() => {
    navigate(buildLoginRedirectPath(returnPath), { replace: true })
  }, [navigate, returnPath])

  if (authLoading || status === 'checking' || (status === 'revalidating' && !canAccess)) {
    return (
      <div className="daily-qt-page">
        <div className="daily-qt-shell">
          <section className="daily-qt-card">
            <p className="daily-qt-empty">권한을 확인하는 중입니다.</p>
          </section>
        </div>
      </div>
    )
  }

  if (!isLoggedIn) {
    return <LoginRequiredModal isOpen onLogin={goToLogin} />
  }

  if (status === 'error') {
    return (
      <div className="daily-qt-page">
        <div className="daily-qt-shell">
          <section className="daily-qt-card">
            <p className="daily-qt-notice">
              {message || '권한 정보를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.'}
            </p>
            <div className="daily-qt-form__actions">
              <button type="button" className="daily-qt-primary-button" onClick={() => retry()}>
                다시 시도
              </button>
            </div>
          </section>
        </div>
      </div>
    )
  }

  if (status === 'denied' || !canAccess) {
    return <AccessDeniedModal isOpen onConfirm={goHome} />
  }

  return children ?? <Outlet />
}

export default DailyQtRoute
