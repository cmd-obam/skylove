import { useEffect, useRef, useState } from 'react'
import { CHURCH_POINT } from '@/data/location'
import {
  churchContact,
  naverDirectionsUrl,
  naverPlaceUrl,
  openNaverMap,
} from '@/components/location/naverMapLinks'
import './NaverChurchMap.css'

const CLIENT_ID = import.meta.env.VITE_NAVER_MAP_CLIENT_ID?.trim() || ''

let naverLoader = null
const authListeners = new Set()

function loadNaverMaps(clientId) {
  if (window.naver?.maps?.Map) {
    return Promise.resolve()
  }
  if (window.naver?.maps && !window.naver.maps.Map) {
    return Promise.reject(new Error('naver auth failed'))
  }
  if (!naverLoader) {
    naverLoader = new Promise((resolve, reject) => {
      let settled = false
      const succeed = () => {
        if (settled || !window.naver?.maps?.Map) {
          return
        }
        settled = true
        resolve()
      }
      const fail = (error) => {
        if (settled) {
          return
        }
        settled = true
        naverLoader = null
        reject(error)
      }
      window.navermap_authFailure = () => {
        naverLoader = null
        authListeners.forEach((listener) => listener())
        fail(new Error('naver auth failed'))
      }
      const script = document.createElement('script')
      script.async = true
      script.dataset.naverMap = 'ncpKeyId'
      script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(clientId)}`
      script.onload = () => window.setTimeout(succeed, 300)
      script.onerror = () => fail(new Error('naver map script failed'))
      document.head.appendChild(script)
      window.setTimeout(() => {
        if (settled) {
          return
        }
        if (window.naver?.maps?.Map) {
          succeed()
          return
        }
        authListeners.forEach((listener) => listener())
        fail(new Error('naver auth failed'))
      }, 4000)
    })
  }
  return naverLoader
}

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

function NaverChurchMap() {
  const mapNode = useRef(null)
  const mapRef = useRef(null)
  const [failed, setFailed] = useState(!CLIENT_ID)
  const [ready, setReady] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const contact = churchContact()

  useEffect(() => {
    if (!CLIENT_ID || !mapNode.current) {
      return undefined
    }

    let cancelled = false
    let marker = null
    let resizeObserver = null
    const markFailed = () => {
      if (!cancelled) {
        setFailed(true)
      }
    }
    authListeners.add(markFailed)

    const focusChurch = (map) => {
      const naver = window.naver
      if (!naver?.maps || !map) {
        return
      }
      map.setCenter(new naver.maps.LatLng(CHURCH_POINT.latitude, CHURCH_POINT.longitude))
      map.setZoom(CHURCH_POINT.zoom)
    }

    loadNaverMaps(CLIENT_ID)
      .then(() => {
        if (cancelled || !mapNode.current || !window.naver?.maps?.Map) {
          markFailed()
          return
        }
        const naver = window.naver
        const center = new naver.maps.LatLng(CHURCH_POINT.latitude, CHURCH_POINT.longitude)
        const map = new naver.maps.Map(mapNode.current, {
          center,
          zoom: CHURCH_POINT.zoom,
          zoomControl: false,
          scaleControl: false,
          mapDataControl: false,
        })
        mapRef.current = map
        marker = new naver.maps.Marker({
          position: center,
          map,
          title: CHURCH_POINT.name,
          clickable: true,
          icon: {
            content: `<div class="naver-church-pin"><strong>${CHURCH_POINT.name}</strong><i></i></div>`,
            anchor: new naver.maps.Point(0, 0),
          },
        })
        naver.maps.Event.addListener(marker, 'click', () => {
          setInfoOpen(true)
          focusChurch(map)
        })
        resizeObserver = new ResizeObserver(() => {
          naver.maps.Event.trigger(map, 'resize')
          const current = map.getCenter()
          if (current) {
            map.setCenter(current)
          }
        })
        resizeObserver.observe(mapNode.current)
        if (!cancelled) {
          setReady(true)
          setFailed(false)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true)
        }
      })

    return () => {
      cancelled = true
      authListeners.delete(markFailed)
      resizeObserver?.disconnect()
      marker?.setMap(null)
      mapRef.current?.destroy?.()
      mapRef.current = null
    }
  }, [])

  const changeZoom = (delta) => {
    const map = mapRef.current
    if (!map) {
      return
    }
    map.setZoom(map.getZoom() + delta)
  }

  const returnToChurch = () => {
    const map = mapRef.current
    const naver = window.naver
    if (!map || !naver?.maps) {
      return
    }
    map.setCenter(new naver.maps.LatLng(CHURCH_POINT.latitude, CHURCH_POINT.longitude))
    map.setZoom(CHURCH_POINT.zoom)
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
      <div ref={mapNode} className="naver-church-map__canvas" aria-label="하늘사랑교회 네이버 지도" />
      {ready ? (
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
      ) : null}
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
