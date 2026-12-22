import { useCallback, useEffect, useMemo, useState } from 'react'
import ChristmasPromoPopup from '@/components/home/ChristmasPromoPopup'
import DailyMeditationPopup, {
  DAILY_MEDITATION_HIDE_KEY,
  shouldShowDailyMeditationPopup,
} from '@/components/home/DailyMeditationPopup'
import { PROMO_HIDE_DATE_KEY, seoulDateKey, shouldShowGiftThiefPromo } from '@/data/giftThiefPromo'
import { useDailyQtAccess } from '@/hooks/useDailyQtAccess'
import './DailyMeditationPopup.css'

function readChristmasOpen() {
  if (typeof window === 'undefined') {
    return false
  }
  return shouldShowGiftThiefPromo({
    pathname: '/',
    now: new Date(),
    hiddenDate: window.localStorage.getItem(PROMO_HIDE_DATE_KEY) || '',
  })
}

function HomePromoPopups() {
  const { canAccess, loading, status } = useDailyQtAccess()
  const accessReady = !loading && status !== 'checking'
  const [christmasOpen, setChristmasOpen] = useState(readChristmasOpen)
  const [meditationOpen, setMeditationOpen] = useState(false)
  const [mobileIndex, setMobileIndex] = useState(0)

  useEffect(() => {
    if (!accessReady || !canAccess) {
      setMeditationOpen(false)
      return
    }

    const hiddenDate = window.localStorage.getItem(DAILY_MEDITATION_HIDE_KEY) || ''
    setMeditationOpen(shouldShowDailyMeditationPopup(hiddenDate))
  }, [accessReady, canAccess])

  const dismissChristmas = useCallback((hideToday) => {
    if (hideToday) {
      window.localStorage.setItem(PROMO_HIDE_DATE_KEY, seoulDateKey(new Date()))
    }
    setChristmasOpen(false)
  }, [])

  const dismissMeditation = useCallback((hideToday) => {
    if (hideToday) {
      window.localStorage.setItem(DAILY_MEDITATION_HIDE_KEY, seoulDateKey(new Date()))
    }
    setMeditationOpen(false)
  }, [])

  const slides = useMemo(() => {
    const next = []
    if (christmasOpen) next.push('christmas')
    if (meditationOpen) next.push('meditation')
    return next
  }, [christmasOpen, meditationOpen])

  useEffect(() => {
    if (slides.length === 0) {
      return undefined
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event) => {
      if (event.key !== 'Escape') {
        return
      }
      if (christmasOpen) dismissChristmas(false)
      if (meditationOpen) dismissMeditation(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [christmasOpen, dismissChristmas, dismissMeditation, meditationOpen, slides.length])

  useEffect(() => {
    if (mobileIndex >= slides.length) {
      setMobileIndex(0)
    }
  }, [mobileIndex, slides.length])

  if (!christmasOpen && !meditationOpen) {
    return christmasOpen ? null : <ChristmasPromoPopup />
  }

  if (christmasOpen && !meditationOpen) {
    return <ChristmasPromoPopup />
  }

  if (!christmasOpen && meditationOpen) {
    return <DailyMeditationPopup onDismiss={dismissMeditation} />
  }

  const current = slides[mobileIndex] || slides[0]

  return (
    <div className="home-promo" role="presentation">
      <div className="home-promo__backdrop" />
      <div>
        <div className="home-promo__stage is-switching">
          <div className={`home-promo__slide${current === 'christmas' ? ' is-current' : ''}`}>
            <ChristmasPromoPopup open onDismiss={dismissChristmas} embedded />
          </div>
          <div className={`home-promo__slide${current === 'meditation' ? ' is-current' : ''}`}>
            <DailyMeditationPopup onDismiss={dismissMeditation} embedded />
          </div>
        </div>
        <div className="home-promo__nav" aria-label="배너 위치">
          <button type="button" aria-label="이전 배너" onClick={() => setMobileIndex((index) => (index + slides.length - 1) % slides.length)}>
            ‹
          </button>
          <span>{mobileIndex + 1} / {slides.length}</span>
          <button type="button" aria-label="다음 배너" onClick={() => setMobileIndex((index) => (index + 1) % slides.length)}>
            ›
          </button>
        </div>
      </div>
    </div>
  )
}

export default HomePromoPopups
