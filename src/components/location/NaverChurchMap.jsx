import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CHURCH_POINT } from '@/data/location'
import {
  churchContact,
  naverDirectionsUrl,
  naverPlaceUrl,
  openNaverMap,
} from '@/components/location/naverMapLinks'
import './NaverChurchMap.css'

const CHURCH_LAT_LNG = [CHURCH_POINT.latitude, CHURCH_POINT.longitude]
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

function MapLinks() {
  return (
    <div className="naver-church-map__links">
      <a
        href={naverPlaceUrl()}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')) {
            return
          }
          event.preventDefault()
          openNaverMap('place')
        }}
      >
        네이버 지도
      </a>
      <a
        href={naverDirectionsUrl()}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')) {
            return
          }
          event.preventDefault()
          openNaverMap('route')
        }}
      >
        길찾기
      </a>
    </div>
  )
}

function MapFallback() {
  const contact = churchContact()
  return (
    <div className="naver-church-map__fallback" role="status">
      <p className="naver-church-map__fallback-title">{contact.name}</p>
      <p>{contact.legalName}</p>
      <p>{contact.address}</p>
      <p>
        <a href={`tel:${contact.phone.replace(/-/g, '')}`}>{contact.phone}</a>
      </p>
      <MapLinks />
    </div>
  )
}

function NaverChurchMap({ scrollWheelZoom = true }) {
  const mapNode = useRef(null)
  const mapRef = useRef(null)
  const [failed, setFailed] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const contact = churchContact()

  useEffect(() => {
    const node = mapNode.current
    if (!node || !L?.map) {
      return undefined
    }

    let cancelled = false
    let map = null
    let resizeObserver = null

    try {
      map = L.map(node, {
        center: CHURCH_LAT_LNG,
        zoom: CHURCH_POINT.zoom,
        minZoom: 12,
        maxZoom: 18,
        zoomControl: false,
        attributionControl: true,
        scrollWheelZoom,
      })
      map.attributionControl.setPrefix(false)
      const tiles = L.tileLayer(TILE_URL, {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      })
      let tileErrors = 0
      tiles.on('tileerror', () => {
        tileErrors += 1
        if (tileErrors >= 6 && !cancelled) {
          setFailed(true)
        }
      })
      tiles.addTo(map)

      const marker = L.marker(CHURCH_LAT_LNG, {
        title: CHURCH_POINT.name,
        keyboard: true,
        icon: L.divIcon({
          className: 'naver-church-pin-wrap',
          html: `<div class="naver-church-pin"><strong>${CHURCH_POINT.name}</strong><i></i></div>`,
          iconSize: [1, 1],
          iconAnchor: [0, 0],
        }),
      })
      marker.on('click', () => {
        setInfoOpen(true)
        map.setView(CHURCH_LAT_LNG, CHURCH_POINT.zoom)
      })
      marker.addTo(map)
      mapRef.current = map

      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize()
      })
      resizeObserver.observe(node)
    } catch {
      window.setTimeout(() => {
        if (!cancelled) {
          setFailed(true)
        }
      }, 0)
    }

    return () => {
      cancelled = true
      resizeObserver?.disconnect()
      map?.remove()
      mapRef.current = null
    }
  }, [scrollWheelZoom])

  const changeZoom = (delta) => {
    const map = mapRef.current
    if (!map) {
      return
    }
    map.setZoom(map.getZoom() + delta)
  }

  const returnToChurch = () => {
    const map = mapRef.current
    if (!map) {
      return
    }
    map.setView(CHURCH_LAT_LNG, CHURCH_POINT.zoom)
    setInfoOpen(true)
  }

  if (failed) {
    return (
      <div className="naver-church-map naver-church-map--fallback">
        <MapFallback />
      </div>
    )
  }

  return (
    <div className="naver-church-map">
      <div ref={mapNode} className="naver-church-map__canvas" aria-label="하늘사랑교회 지도" />
      <div className="naver-church-map__tools">
        <button type="button" onClick={() => changeZoom(1)} aria-label="지도 확대">
          +
        </button>
        <button type="button" onClick={() => changeZoom(-1)} aria-label="지도 축소">
          −
        </button>
        <button type="button" onClick={returnToChurch}>
          교회 위치
        </button>
      </div>
      {infoOpen ? (
        <div className="naver-church-map__card" role="dialog" aria-label="하늘사랑교회 위치">
          <button type="button" className="naver-church-map__card-close" onClick={() => setInfoOpen(false)} aria-label="닫기">
            ×
          </button>
          <p className="naver-church-map__card-name">{contact.name}</p>
          <p>{contact.legalName}</p>
          <p>{contact.address}</p>
          <p>
            <a href={`tel:${contact.phone.replace(/-/g, '')}`}>{contact.phone}</a>
          </p>
        </div>
      ) : null}
      <MapLinks />
    </div>
  )
}

export default NaverChurchMap
