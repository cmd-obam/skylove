export const HOME_PROMO_HIDE_KEY = 'home-promo-popup-dismissed'

export const CHRISTMAS_PROMO_SLIDE_DEFS = [
  {
    id: 'christmas-event-01',
    type: 'christmas',
    imageKey: 'post1',
    alt: '나도 산타크로스가 되어 4컷 만화',
    width: 1122,
    height: 1402,
  },
  {
    id: 'christmas-event-02',
    type: 'christmas',
    imageKey: 'post2',
    alt: '12월 19일부터 12월 23일까지 선물 배달 기간',
    width: 1254,
    height: 1254,
  },
]

export const MEDITATION_PROMO_SLIDE = {
  id: 'daily-meditation',
  type: 'meditation',
  imageKey: 'meditation',
  alt: '매일 묵상',
  width: 1939,
  height: 811,
}

export function buildHomePromoSlides({
  christmasActive = false,
  meditationActive = false,
} = {}) {
  const slides = []

  if (christmasActive) {
    slides.push(...CHRISTMAS_PROMO_SLIDE_DEFS)
  }

  if (meditationActive) {
    slides.push(MEDITATION_PROMO_SLIDE)
  }

  return slides.map((slide, index) => ({
    ...slide,
    order: index + 1,
  }))
}

export function clampPromoSlideIndex(index, count) {
  if (!count || count < 1) {
    return 0
  }

  const current = Number.isFinite(index) ? index : 0
  if (current < 0) {
    return 0
  }
  if (current >= count) {
    return count - 1
  }
  return current
}

export function isHomePromoHiddenToday(hiddenDates = [], today = '') {
  return hiddenDates.some((value) => value && value === today)
}

export function formatSeoulMeditationDate(date = new Date()) {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(date)
}
