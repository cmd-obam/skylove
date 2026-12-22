import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import post1Url from '@/games/giftThief/post1.png'
import post2Url from '@/games/giftThief/post2.png'
import { GIFT_THIEF_PATH } from '@/data/eventMenu'
import {
  GIFT_THIEF_TITLE,
  PROMO_FADE_MS,
  PROMO_HIDE_DATE_KEY,
  PROMO_SLIDE_MS,
  nextPromoSlide,
  seoulDateKey,
  shouldShowGiftThiefPromo,
} from '@/data/giftThiefPromo'
import './ChristmasPromoPopup.css'

const SLIDES = [
  { src: post1Url, alt: '나도 산타크로스가 되어 4컷 만화', width: 1122, height: 1402 },
  { src: post2Url, alt: '12월 19일부터 12월 23일까지 선물 배달 기간', width: 1254, height: 1254 },
]

function readPromoOpen() {
  if (typeof window === 'undefined') {
    return false
  }
  return shouldShowGiftThiefPromo({
    pathname: '/',
    now: new Date(),
    hiddenDate: window.localStorage.getItem(PROMO_HIDE_DATE_KEY) || '',
  })
}

function ChristmasPromoDialog({ onDismiss, embedded = false }) {
  const [index, setIndex] = useState(0)
  const [hideToday, setHideToday] = useState(false)
  const dragRef = useRef(null)
  const slide = SLIDES[index]

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIndex((current) => nextPromoSlide(current, SLIDES.length, 1))
    }, PROMO_SLIDE_MS)
    return () => window.clearTimeout(timer)
  }, [index])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    if (!embedded) {
      document.body.style.overflow = 'hidden'
    }
    const onKey = (event) => {
      if (event.key === 'Escape') {
        onDismiss(hideToday)
      } else if (event.key === 'ArrowRight') {
        setIndex((current) => nextPromoSlide(current, SLIDES.length, 1))
      } else if (event.key === 'ArrowLeft') {
        setIndex((current) => nextPromoSlide(current, SLIDES.length, -1))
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

  const show = (step) => {
    setIndex((current) => nextPromoSlide(current, SLIDES.length, step))
  }

  const onPointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return
    }
    dragRef.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
  }

  const onPointerUp = (event) => {
    const start = dragRef.current
    dragRef.current = null
    if (!start || start.id !== event.pointerId) {
      return
    }
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) {
      return
    }
    show(dx < 0 ? 1 : -1)
  }

  const panel = (
      <div
        className="xmas-promo__panel"
        role="dialog"
        aria-modal="true"
        aria-label={GIFT_THIEF_TITLE}
        style={{
          '--xmas-fade': `${PROMO_FADE_MS}ms`,
          '--slide-w': slide.width,
          '--slide-h': slide.height,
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
            onClick={() => onDismiss(hideToday)}
          >
            ×
          </button>
          {SLIDES.map((slide, slideIndex) => (
            <img
              key={slide.src}
              className={slideIndex === index ? 'xmas-promo__slide xmas-promo__slide--active' : 'xmas-promo__slide'}
              src={slide.src}
              alt={slide.alt}
              draggable="false"
              aria-hidden={slideIndex === index ? undefined : true}
            />
          ))}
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
            {SLIDES.map((slide, slideIndex) => (
              <button
                key={slide.src}
                type="button"
                role="tab"
                aria-label={`${slideIndex + 1}번째 이미지`}
                aria-selected={slideIndex === index}
                className={slideIndex === index ? 'is-current' : ''}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => setIndex(slideIndex)}
              />
            ))}
          </div>
        </div>
        <div className="xmas-promo__actions">
          <Link className="xmas-promo__join xmas-promo__join--live" to={GIFT_THIEF_PATH} onClick={() => onDismiss(hideToday)}>
            이벤트 참여하기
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
            <button type="button" className="xmas-promo__dismiss" onClick={() => onDismiss(hideToday)}>
              닫기
            </button>
          </div>
        </div>
      </div>
  )

  if (embedded) {
    return panel
  }

  return (
    <div className="xmas-promo" role="presentation">
      <div className="xmas-promo__backdrop" />
      {panel}
    </div>
  )
}

function ChristmasPromoPopup({ open: openProp, onDismiss, embedded = false }) {
  const controlled = typeof openProp === 'boolean'
  const [uncontrolledOpen, setUncontrolledOpen] = useState(readPromoOpen)
  const open = controlled ? openProp : uncontrolledOpen
  const dismiss = useCallback((hideToday) => {
    if (hideToday) {
      window.localStorage.setItem(PROMO_HIDE_DATE_KEY, seoulDateKey(new Date()))
    } else {
      window.localStorage.removeItem(PROMO_HIDE_DATE_KEY)
    }
    if (controlled) {
      onDismiss?.(hideToday)
      return
    }
    setUncontrolledOpen(false)
  }, [controlled, onDismiss])

  if (!open) {
    return null
  }

  return <ChristmasPromoDialog onDismiss={dismiss} embedded={embedded} />
}

export default ChristmasPromoPopup
