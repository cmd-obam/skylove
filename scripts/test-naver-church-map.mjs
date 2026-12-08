import assert from 'node:assert/strict'
import test from 'node:test'
import { CHURCH_POINT } from '../src/data/location.js'
import {
  isMobileMapDevice,
  naverAppPlaceUrl,
  naverAppRouteUrl,
  naverDirectionsUrl,
  naverPlaceUrl,
} from '../src/components/location/naverMapLinks.js'

test('교회 좌표는 네이버 장소 13129595에 등록된 값이다', () => {
  assert.equal(CHURCH_POINT.latitude, 36.7699866)
  assert.equal(CHURCH_POINT.longitude, 127.1328297)
  assert.equal(CHURCH_POINT.placeId, '13129595')
  assert.equal(CHURCH_POINT.zoom, 16)
  assert.equal(CHURCH_POINT.name, '하늘사랑교회')
})

test('네이버 지도와 길찾기는 같은 교회 장소를 가리킨다', () => {
  assert.equal(naverPlaceUrl(), 'https://map.naver.com/p/entry/place/13129595')
  const directions = naverDirectionsUrl()
  assert.match(directions, /^https:\/\/map\.naver\.com\/p\/directions\//)
  assert.match(directions, /127\.1328297,36\.7699866/)
  assert.match(directions, /13129595/)
  assert.match(naverAppPlaceUrl(), /^nmap:\/\/place\?/)
  assert.match(naverAppRouteUrl(), /^nmap:\/\/route\/car\?/)
  assert.match(naverAppRouteUrl(), /dlat=36\.7699866/)
  assert.match(naverAppRouteUrl(), /dlng=127\.1328297/)
})

test('휴대폰에서만 네이버 지도 앱 연결을 시도한다', () => {
  assert.equal(isMobileMapDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), true)
  assert.equal(isMobileMapDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), false)
})
