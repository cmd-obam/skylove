import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import post1Url from '@/games/giftThief/post1.png'
import post2Url from '@/games/giftThief/post2.png'
import qtMainImage from '@/assets/images/qt/main.png'
import { GIFT_THIEF_PATH } from '@/data/eventMenu'
import { DAILY_QT_PATH, dailyQtDetailPath } from '@/data/dailyQt'
import {
  GIFT_THIEF_TITLE,
  PROMO_FADE_MS,
  PROMO_HIDE_DATE_KEY,
  PROMO_SLIDE_MS,
  giftThiefPromoPhase,
  nextPromoSlide,
  seoulDateKey,
} from '@/data/giftThiefPromo'
import {
  HOME_PROMO_HIDE_KEY,
  buildHomePromoSlides,
  clampPromoSlideIndex,
  isHomePromoHiddenToday,
} from '@/data/homePromoSlides'
import { useAuth } from '@/contexts/AuthContext'
import { useDailyQtAccess } from '@/hooks/useDailyQtAccess'
import { fetchDailyQtFeaturedPost } from '@/services/dailyQt/posts'
import { buildLoginRedirectPath } from '@/utils/loginRedirect'
import { formatSeoulMeditationDate } from '@/data/homePromoSlides'
import './ChristmasPromoPopup.css'

const SLIDE_IMAGES = {
  post1: post1Url,
  post2: post2Url,
  meditation: qtMainImage,
}

function readHiddenToday() {
  if (typeof window === 'undefined') {
    return false
  }

  const today = seoulDateKey(new Date())
  return isHomePromoHiddenToday([
    window.localStorage.getItem(HOME_PROMO_HIDE_KEY) || '',
    window.localStorage.getItem(PROMO_HIDE_DATE_KEY) || '',
  ], today)
}

function HomePromoPopups() {
  const { isLoggedIn, loading: authLoading } = useAuth()
  const { canAccess, loading, status } = useDailyQtAccess()
  const accessReady = !loading && status !== 'checking'
  const christmasActive = giftThiefPromoPhase(new Date()) !== 'closed'
  const meditationActive = Boolean(isLoggedIn && accessReady && canAccess)
  const slides = buildHomePromoSlides({ christmasActive, meditationActive })
  const [hiddenToday, setHiddenToday] = useState(readHiddenToday)
  const [dismissed, setDismissed] = useState(false)
  const [index, setIndex] = useState(0)
  const [hideToday, setHideToday] = useState(false)
  const [meditationPath, setMeditationPath] = useState(DAILY_QT_PATH)
  const dragRef = useRef(null)
  const slideCount = slides.length
  const safeIndex = clampPromoSlideIndex(index, slideCount)
  const current = slides[safeIndex] || null
  const multi = slideCount > 1
  const open = !hiddenToday && !dismissed && slideCount > 0

  useEffect(() => {
    setIndex((currentIndex) => clampPromoSlideIndex(currentIndex, slideCount))
  }, [slideCount])

  useEffect(() => {
    if (!isLoggedIn || !accessReady || !canAccess) {
      setMeditationPath(DAILY_QT_PATH)
      return undefined
    }

    let cancelled = false

    async function load() {
      try {
        const result = await fetchDailyQtFeaturedPost()
        if (cancelled) {
          return
        }
        if (result.post?.id) {
          setMeditationPath(dailyQtDetailPath(result.post.id))
          return
        }
      } catch {
        // Keep the list path when the featured post cannot be loaded.
      }
      if (!cancelled) {
        setMeditationPath(DAILY_QT_PATH)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [accessReady, canAccess, isLoggedIn])

  const dismiss = useCallback((persistHide) => {
    const today = seoulDateKey(new Date())
    if (persistHide) {
      window.localStorage.setItem(HOME_PROMO_HIDE_KEY, today)
      window.localStorage.setItem(PROMO_HIDE_DATE_KEY, today)
    } else {
      window.localStorage.removeItem(HOME_PROMO_HIDE_KEY)
      window.localStorage.removeItem(PROMO_HIDE_DATE_KEY)
    }
    setHiddenToday(Boolean(persistHide))
    setDismissed(true)
  }, [])

  const show = useCallback((step) => {
    if (slideCount < 2) {
      return
    }
    setIndex((currentIndex) => nextPromoSlide(currentIndex, slideCount, step))
  }, [slideCount])

  useEffect(() => {
    if (!open || !multi) {
      return undefined
    }

    const timer = window.setTimeout(() => {
      setIndex((currentIndex) => nextPromoSlide(currentIndex, slideCount, 1))
    }, PROMO_SLIDE_MS)

    return () => window.clearTimeout(timer)
  }, [multi, open, safeIndex, slideCount])

  useEffect(() => {
    if (!open) {
      return undefined
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event) => {
      if (event.key === 'Escape') {
        dismiss(hideToday)
      } else if (event.key === 'ArrowRight') {
        show(1)
      } else if (event.key === 'ArrowLeft') {
        show(-1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [dismiss, hideToday, open, show])

  const onPointerDown = (event) => {
    if (!multi) {
      return
    }
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return
    }
    dragRef.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
  }

  const onPointerUp = (event) => {
    const start = dragRef.current
    dragRef.current = null
    if (!multi || !start || start.id !== event.pointerId) {
      return
    }
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) {
      return
    }
    show(dx < 0 ? 1 : -1)
  }

  if (!open || !current) {
    return null
  }

  const frameSlide = christmasActive ? slides.find((slide) => slide.type === 'christmas') : current
  const ctaIsMeditation = current.type === 'meditation'
  const guestMeditation = ctaIsMeditation && !authLoading && !isLoggedIn
  const ctaPath = ctaIsMeditation
    ? (guestMeditation ? buildLoginRedirectPath(DAILY_QT_PATH) : meditationPath)
    : GIFT_THIEF_PATH
  const ctaLabel = ctaIsMeditation
    ? (guestMeditation ? '로그인하고 매일 묵상 보기' : '매일 묵상 바로가기')
    : '이벤트 참여하기'
  const meditationDate = formatSeoulMeditationDate(new Date())

  return (
    <div className="xmas-promo" role="presentation">
      <div className="xmas-promo__backdrop" />
      <div
        className={`xmas-promo__panel${ctaIsMeditation ? ' xmas-promo__panel--meditation' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={ctaIsMeditation ? '매일 묵상' : GIFT_THIEF_TITLE}
        style={{
          '--xmas-fade': `${PROMO_FADE_MS}ms`,
          '--slide-w': frameSlide.width,
          '--slide-h': frameSlide.height,
        }}
      >
        <div
          className="xmas-promo__frame"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            dragRef.current = null
          }}
        >
          <button
            type="button"
            className="xmas-promo__close"
            aria-label="닫기"
            onClick={() => dismiss(hideToday)}
          >
            ×
          </button>
          {slides.map((slide, slideIndex) => {
            const active = slideIndex === safeIndex
            if (slide.type === 'meditation') {
              return (
                <div
                  key={slide.id}
                  className={active ? 'xmas-promo__slide xmas-promo__meditation xmas-promo__slide--active' : 'xmas-promo__slide xmas-promo__meditation'}
                  aria-hidden={active ? undefined : true}
                >
                  <div className="xmas-promo__meditation-visual">
                    <img
                      className="xmas-promo__meditation-image"
                      src={SLIDE_IMAGES[slide.imageKey]}
                      alt={slide.alt}
                      draggable="false"
                    />
                    <span className="xmas-promo__meditation-fade" aria-hidden="true" />
                  </div>
                  <div className="xmas-promo__meditation-copy">
                    <p className="xmas-promo__meditation-date">{meditationDate}</p>
                    <p className="xmas-promo__meditation-eyebrow">DAILY MEDITATION</p>
                    <strong className="xmas-promo__meditation-title">매일 묵상</strong>
                    <p className="xmas-promo__meditation-subtitle">하루의 시작을 하나님의 말씀과 함께</p>
                  </div>
                </div>
              )
            }

            return (
              <img
                key={slide.id}
                className={active ? 'xmas-promo__slide xmas-promo__slide--active' : 'xmas-promo__slide'}
                src={SLIDE_IMAGES[slide.imageKey]}
                alt={slide.alt}
                draggable="false"
                aria-hidden={active ? undefined : true}
              />
            )
          })}
          {multi ? (
            <>
              <button
                type="button"
                className="xmas-promo__arrow xmas-promo__arrow--prev"
                aria-label="이전 이미지"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => show(-1)}
              >
                ‹
              </button>
              <button
                type="button"
                className="xmas-promo__arrow xmas-promo__arrow--next"
                aria-label="다음 이미지"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => show(1)}
              >
                ›
              </button>
              <div className="xmas-promo__dots" role="tablist" aria-label="홍보 이미지 순서">
                {slides.map((slide, slideIndex) => (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-label={`${slideIndex + 1}번째 이미지`}
                    aria-selected={slideIndex === safeIndex}
                    className={slideIndex === safeIndex ? 'is-current' : ''}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => setIndex(slideIndex)}
                  />
                ))}
              </div>
            </>
          ) : null}
        </div>
        <div className="xmas-promo__actions">
          <Link
            className={`xmas-promo__join xmas-promo__join--live${ctaIsMeditation ? ' xmas-promo__join--meditation' : ''}`}
            to={ctaPath}
            onClick={(event) => {
              if (ctaIsMeditation && authLoading) {
                event.preventDefault()
                return
              }
              dismiss(hideToday)
            }}
          >
            <span>{ctaLabel}</span>
            {ctaIsMeditation ? <span className="xmas-promo__join-arrow" aria-hidden="true" /> : null}
          </Link>
          <div className="xmas-promo__row">
            <label className="xmas-promo__hide">
              <input
                type="checkbox"
                checked={hideToday}
                onChange={(event) => setHideToday(event.target.checked)}
              />
              오늘 하루 보지 않기
            </label>
            <button type="button" className="xmas-promo__dismiss" onClick={() => dismiss(hideToday)}>
              닫기
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default HomePromoPopups
