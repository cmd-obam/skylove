import { Outlet, useNavigate } from 'react-router-dom'
import AccessDeniedModal from '@/components/auth/AccessDeniedModal'
import { useDailyQtAccess } from '@/hooks/useDailyQtAccess'
import { useCallback } from 'react'
import '@/pages/dailyQt/DailyQt.css'

function DailyQtWriteRoute({ children }) {
  const { status, canAccess, canWrite } = useDailyQtAccess()
  const navigate = useNavigate()

  const goList = useCallback(() => {
    navigate('/daily-qt', { replace: true })
  }, [navigate])

  if (status === 'checking' || (status === 'revalidating' && canAccess && !canWrite)) {
    return (
      <div className="daily-qt-page">
        <div className="daily-qt-shell">
          <section className="daily-qt-card">
            <p className="daily-qt-empty">작성 권한을 확인하는 중입니다.</p>
          </section>
        </div>
      </div>
    )
  }

  if (!canWrite) {
    return <AccessDeniedModal isOpen onConfirm={goList} />
  }

  return children ?? <Outlet />
}

export default DailyQtWriteRoute
