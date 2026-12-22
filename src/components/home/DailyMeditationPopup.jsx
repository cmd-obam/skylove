import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import qtMainImage from '@/assets/images/qt/main.png'
import { DAILY_QT_PATH, dailyQtDetailPath } from '@/data/dailyQt'
import { seoulDateKey } from '@/data/giftThiefPromo'
import { fetchDailyQtFeaturedPost } from '@/services/dailyQt/posts'
import './DailyMeditationPopup.css'

export const DAILY_MEDITATION_HIDE_KEY = 'daily-meditation-popup-dismissed'

export function shouldShowDailyMeditationPopup(hiddenDate = '') {
  return hiddenDate !== seoulDateKey(new Date())
}

function DailyMeditationPopup({ onDismiss, embedded = false }) {
  const [hideToday, setHideToday] = useState(false)
  const [target, setTarget] = useState({ path: DAILY_QT_PATH, label: '매일 묵상 바로가기' })

  useEffect(() => {
    let cancelled = false

    async function load() {
      const result = await fetchDailyQtFeaturedPost()
      if (cancelled) {
        return
      }

      if (result.post?.id) {
        setTarget({
          path: dailyQtDetailPath(result.post.id),
          label: result.isToday ? '오늘의 묵상 읽기 →' : '최근 묵상 읽기 →',
        })
        return
      }

      setTarget({ path: DAILY_QT_PATH, label: '매일 묵상 바로가기 →' })
    }

    load()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    if (!embedded) {
      document.body.style.overflow = 'hidden'
    }
    const onKey = (event) => {
      if (event.key === 'Escape') {
        onDismiss(hideToday)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      if (!embedded) {
        document.body.style.overflow = previousOverflow
      }
      window.removeEventListener('keydown', onKey)
    }
  }, [embedded, hideToday, onDismiss])

  const panel = (
    <div className="daily-meditation-promo__panel" role="dialog" aria-modal="true" aria-label="매일 묵상">
      <button
        type="button"
        className="daily-meditation-promo__close"
        aria-label="닫기"
        onClick={() => onDismiss(hideToday)}
      >
        ×
      </button>
      <Link className="daily-meditation-promo__link" to={target.path} onClick={() => onDismiss(false)}>
        <img className="daily-meditation-promo__image" src={qtMainImage} alt="" />
        <span className="daily-meditation-promo__shade" aria-hidden="true" />
        <span className="daily-meditation-promo__copy">
          <span className="daily-meditation-promo__eyebrow">DAILY MEDITATION</span>
          <strong className="daily-meditation-promo__title">매일 묵상</strong>
          <span className="daily-meditation-promo__subtitle">하루의 시작을 하나님의 말씀과 함께</span>
          <span className="daily-meditation-promo__cta">{target.label}</span>
        </span>
      </Link>
      <div className="daily-meditation-promo__actions">
        <label className="daily-meditation-promo__hide">
          <input
            type="checkbox"
            checked={hideToday}
            onChange={(event) => setHideToday(event.target.checked)}
          />
          오늘 하루 보지 않기
        </label>
        <button type="button" className="daily-meditation-promo__dismiss" onClick={() => onDismiss(hideToday)}>
          닫기
        </button>
      </div>
    </div>
  )

  if (embedded) {
    return panel
  }

  return (
    <div className="daily-meditation-promo" role="presentation">
      <div className="daily-meditation-promo__backdrop" />
      {panel}
    </div>
  )
}

export default DailyMeditationPopup
