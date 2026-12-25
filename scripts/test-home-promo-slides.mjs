import {
  buildHomePromoSlides,
  clampPromoSlideIndex,
  formatSeoulMeditationDate,
  isHomePromoHiddenToday,
} from '../src/data/homePromoSlides.js'
import { nextPromoSlide } from '../src/data/giftThiefPromo.js'

function assert(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

const guestSlides = buildHomePromoSlides({ christmasActive: true, meditationActive: false })
assert(guestSlides.length === 2, 'guest does not see the meditation slide')
assert(guestSlides[0].id === 'christmas-event-01', 'first slide is christmas image 1')
assert(guestSlides[1].id === 'christmas-event-02', 'second slide is christmas image 2')

const memberSlides = buildHomePromoSlides({ christmasActive: true, meditationActive: true })
assert(memberSlides.length === 3, 'logged-in member sees christmas slides and meditation')
assert(memberSlides[2].id === 'daily-meditation', 'member also sees the meditation slide')

const christmasOnly = buildHomePromoSlides({ christmasActive: true, meditationActive: false })
assert(christmasOnly.length === 2, 'christmas slides stay available without meditation')

const adminSlides = buildHomePromoSlides({ christmasActive: true, meditationActive: true })
assert(adminSlides.length === 3, 'admin sees three slides')
assert(adminSlides[2].id === 'daily-meditation', 'third slide is meditation')
assert(adminSlides[2].order === 3, 'meditation order is recalculated')

const afterEvent = buildHomePromoSlides({ christmasActive: false, meditationActive: true })
assert(afterEvent.length === 1, 'meditation remains after the event closes')
assert(afterEvent[0].id === 'daily-meditation', 'meditation becomes the first slide')
assert(afterEvent[0].order === 1, 'remaining slide order starts at 1')

const closed = buildHomePromoSlides({ christmasActive: false, meditationActive: false })
assert(closed.length === 0, 'no slides when both banners are inactive')

assert(nextPromoSlide(2, 3, 1) === 0, 'last slide wraps to the first')
assert(nextPromoSlide(0, 3, -1) === 2, 'first slide wraps to the last')
assert(clampPromoSlideIndex(4, 2) === 1, 'index clamps when the slide list shrinks')
assert(isHomePromoHiddenToday(['2026-12-22'], '2026-12-22'), 'today hide key suppresses the popup')
assert(!isHomePromoHiddenToday(['2026-12-21'], '2026-12-22'), 'yesterday hide key does not suppress today')
assert(
  formatSeoulMeditationDate(new Date('2026-12-24T03:00:00+09:00')) === '12월 24일 목요일',
  'meditation date uses the Seoul calendar day',
)

console.log('home promo slide checks passed')
