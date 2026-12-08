import { CHURCH_POINT, LOCATION_DATA } from '../../data/location.js'

const APP_NAME = 'hlckm.co.kr'

export function naverPlaceUrl() {
  return `https://map.naver.com/p/entry/place/${CHURCH_POINT.placeId}`
}

export function naverDirectionsUrl() {
  const name = encodeURIComponent(CHURCH_POINT.name)
  const { longitude, latitude, placeId } = CHURCH_POINT
  return `https://map.naver.com/p/directions/-/${longitude},${latitude},${name},${placeId},PLACE_POI/-/car`
}

export function naverAppPlaceUrl() {
  const { latitude, longitude, name } = CHURCH_POINT
  return `nmap://place?lat=${latitude}&lng=${longitude}&name=${encodeURIComponent(name)}&appname=${APP_NAME}`
}

export function naverAppRouteUrl() {
  const { latitude, longitude, name } = CHURCH_POINT
  return `nmap://route/car?dlat=${latitude}&dlng=${longitude}&dname=${encodeURIComponent(name)}&appname=${APP_NAME}`
}

function androidIntent(appUrl, webUrl) {
  const path = appUrl.replace(/^nmap:\/\//, '')
  return `intent://${path}#Intent;scheme=nmap;package=com.nhn.android.nmap;S.browser_fallback_url=${encodeURIComponent(webUrl)};end`
}

export function isMobileMapDevice(userAgent = '') {
  return /Android|iPhone|iPad|iPod/i.test(userAgent)
}

/** Mobile opens the Naver map app when it is installed, and the web map otherwise. */
export function openNaverMap(kind) {
  const webUrl = kind === 'route' ? naverDirectionsUrl() : naverPlaceUrl()
  const appUrl = kind === 'route' ? naverAppRouteUrl() : naverAppPlaceUrl()
  const agent = navigator.userAgent || ''

  if (!isMobileMapDevice(agent)) {
    window.open(webUrl, '_blank', 'noopener,noreferrer')
    return
  }

  if (/Android/i.test(agent)) {
    window.location.href = androidIntent(appUrl, webUrl)
    return
  }

  const started = Date.now()
  window.location.href = appUrl
  window.setTimeout(() => {
    if (document.hidden || Date.now() - started > 1600) {
      return
    }
    window.location.href = webUrl
  }, 900)
}

export function churchContact() {
  return {
    name: LOCATION_DATA.churchName,
    legalName: LOCATION_DATA.legalName,
    address: LOCATION_DATA.address,
    phone: LOCATION_DATA.phone,
  }
}
