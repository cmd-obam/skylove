import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import AccessDeniedModal from '@/components/auth/AccessDeniedModal'
import LoginRequiredModal from '@/components/auth/LoginRequiredModal'
import { useDailyQtAccess } from '@/hooks/useDailyQtAccess'
import { useAuth } from '@/contexts/AuthContext'
import { useCallback } from 'react'
import { buildLoginRedirectPath } from '@/utils/loginRedirect'
import '@/pages/dailyQt/DailyQt.css'

function DailyQtRoute({ children }) {
  const { status, canAccess, retry, message } = useDailyQtAccess()
  const { isLoggedIn, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const goHome = useCallback(() => {
    navigate('/', { replace: true })
  }, [navigate])

  const goToLogin = useCallback(() => {
    const returnPath = `${location.pathname}${location.search}${location.hash}`
    navigate(buildLoginRedirectPath(returnPath), { replace: true })
  }, [location.hash, location.pathname, location.search, navigate])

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

  if (!isLoggedIn) {
    return <LoginRequiredModal isOpen onLogin={goToLogin} />
  }

  if (status === 'denied' || !canAccess) {
    return <AccessDeniedModal isOpen onConfirm={goHome} />
  }

  return children ?? <Outlet />
}

export default DailyQtRoute
