export const GIFT_THIEF_TITLE = '나도 산타크로스가 되어'

export const GIFT_THIEF_DESCRIPTION =
  '산타크로스가 되어 선물을 모아 배달하는 하늘사랑교회 성탄절 미니게임입니다.'

export const PROMO_SLIDE_MS = 5000
export const PROMO_FADE_MS = 300
export const STORY_HOLD_MS = 5000

export const PROMO_HIDE_DATE_KEY = 'hlck-gift-thief-promo-hide-date'

const PROMO_START = '2026-12-10'
const EVENT_START = '2026-12-18'
const PROMO_END = '2026-12-24'

export const GIFT_THIEF_OPEN_LABEL = '12월 18일부터 이용 가능'

const META_SELECTORS = [
  'meta[name="description"]',
  'meta[property="og:title"]',
  'meta[property="og:description"]',
  'meta[name="twitter:title"]',
  'meta[name="twitter:description"]',
]

export function seoulDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

/** preview: Dec 10–17, open: Dec 18–23, closed outside that window. Seoul dates. */
export function giftThiefPromoPhase(date = new Date()) {
  const key = seoulDateKey(date)
  if (key < PROMO_START || key >= PROMO_END) {
    return 'closed'
  }
  if (key < EVENT_START) {
    return 'preview'
  }
  return 'open'
}

/** Ranking rows count from 18 December through 23 December. */
export function giftThiefRankingOpen(date = new Date()) {
  return giftThiefPromoPhase(date) === 'open'
}

/** Play stays open through the preview and ranking days. After that, ranking only. */
export function giftThiefPlayOpen(date = new Date()) {
  const phase = giftThiefPromoPhase(date)
  return phase === 'preview' || phase === 'open'
}

export const GIFT_THIEF_ENDED_NOTICE =
  '미니게임이 종료되어 랭킹만 확인할 수 있습니다.'

export function shouldShowGiftThiefPromo({
  pathname = '/',
  now = new Date(),
  hiddenDate = '',
} = {}) {
  if (pathname !== '/') {
    return false
  }
  if (giftThiefPromoPhase(now) === 'closed') {
    return false
  }
  if (hiddenDate && hiddenDate === seoulDateKey(now)) {
    return false
  }
  return true
}

export function nextPromoSlide(index, count, step = 1) {
  const size = Math.max(1, count)
  const current = Number.isFinite(index) ? index : 0
  return ((current + step) % size + size) % size
}

export function applyGiftThiefPageMeta() {
  const previousTitle = document.title
  document.title = `${GIFT_THIEF_TITLE} | 하늘사랑교회`
  const previous = META_SELECTORS.map((selector) => {
    const node = document.querySelector(selector)
    if (!node) {
      return null
    }
    const content = node.getAttribute('content')
    const next = selector.includes('title') ? `${GIFT_THIEF_TITLE} | 하늘사랑교회` : GIFT_THIEF_DESCRIPTION
    node.setAttribute('content', next)
    return { node, content }
  })

  return () => {
    document.title = previousTitle
    previous.forEach((entry) => {
      if (!entry) {
        return
      }
      if (entry.content == null) {
        entry.node.removeAttribute('content')
      } else {
        entry.node.setAttribute('content', entry.content)
      }
    })
  }
}
