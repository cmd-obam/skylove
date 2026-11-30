import { useCallback, useEffect, useRef, useState } from 'react'
import {
  PAUSE_MESSAGE,
  ROTATE_MESSAGE,
  resolveGiftThiefScreen,
  shouldLockLandscape,
} from '@/pages/giftThiefStage'
import './GiftThiefTest.css'

function detectHandheld() {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return false
  }

  if (navigator.userAgentData?.mobile === true) {
    return true
  }

  const ua = navigator.userAgent || ''
  if (/Android|iPhone|iPad|iPod/i.test(ua)) {
    return true
  }

  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) {
    return true
  }

  const coarse = window.matchMedia('(pointer: coarse)').matches
  const noHover = window.matchMedia('(hover: none)').matches
  const shortSide = Math.min(window.screen?.width || 0, window.screen?.height || 0)

  return Boolean(coarse && noHover && shortSide > 0 && shortSide <= 1024)
}

function readPortrait() {
  const portraitQuery = window.matchMedia('(orientation: portrait)')
  if (portraitQuery.media !== 'not all') {
    return portraitQuery.matches
  }

  const type = window.screen?.orientation?.type
  if (type) {
    return type.startsWith('portrait')
  }

  if (typeof window.orientation === 'number') {
    return Math.abs(window.orientation) !== 90
  }

  return window.innerHeight > window.innerWidth
}

function getFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null
}

function fullscreenApiSupported() {
  const proto = typeof HTMLElement === 'undefined' ? null : HTMLElement.prototype
  return Boolean(
    proto?.requestFullscreen || proto?.webkitRequestFullscreen || proto?.webkitRequestFullScreen,
  )
}

function orientationLockSupported() {
  return typeof window !== 'undefined' && typeof window.screen?.orientation?.lock === 'function'
}

async function requestStageFullscreen(element) {
  const request =
    element?.requestFullscreen?.bind(element) ||
    element?.webkitRequestFullscreen?.bind(element) ||
    element?.webkitRequestFullScreen?.bind(element)

  if (!request) {
    return { ok: false, reason: 'unsupported' }
  }

  try {
    const result = request()
    if (result && typeof result.then === 'function') {
      await result
    }
    if (!getFullscreenElement()) {
      return { ok: false, reason: 'not-active' }
    }
    return { ok: true, reason: '' }
  } catch (error) {
    return { ok: false, reason: error?.name || 'rejected' }
  }
}

async function tryLockLandscape() {
  const lock = window.screen?.orientation?.lock
  if (typeof lock !== 'function') {
    return { supported: false, locked: false, reason: 'unsupported' }
  }

  try {
    await lock.call(window.screen.orientation, 'landscape')
    return { supported: true, locked: true, reason: '' }
  } catch (error) {
    return { supported: true, locked: false, reason: error?.name || 'failed' }
  }
}

async function exitDocumentFullscreen() {
  const exit =
    document.exitFullscreen?.bind(document) ||
    document.webkitExitFullscreen?.bind(document) ||
    document.webkitCancelFullScreen?.bind(document)

  if (!exit || !getFullscreenElement()) {
    return
  }

  try {
    const result = exit()
    if (result && typeof result.then === 'function') {
      await result
    }
  } catch {
    // The browser may already have left fullscreen.
  }
}

function lockLabel(lockInfo, handheld) {
  if (!lockInfo.supported) {
    return '미지원 · 회전 안내 유지'
  }

  if (lockInfo.locked) {
    return '가로 잠금됨'
  }

  if (!handheld || lockInfo.reason === 'desktop') {
    return '데스크톱에서는 요청하지 않음'
  }

  if (lockInfo.reason === 'skipped') {
    return '전체 화면 실패로 요청하지 않음'
  }

  return '잠금 실패 · 회전 안내 유지'
}

function lockGuide(lockInfo) {
  if (!lockInfo.supported) {
    return '이 브라우저는 가로 방향 잠금을 지원하지 않습니다. 기기를 직접 돌려 주세요.'
  }

  if (lockInfo.reason === 'skipped') {
    return '전체 화면이 열리지 않아 방향 잠금은 시도하지 않았습니다. 기기를 직접 돌려 주세요.'
  }

  if (lockInfo.locked) {
    return '가로 방향이 풀렸습니다. 기기를 다시 가로로 돌려 주세요.'
  }

  return '가로 방향 잠금이 허용되지 않았습니다. 기기를 직접 돌려 주세요.'
}

function fullscreenLabel(mode) {
  if (mode === 'native') return '진입함'
  if (mode === 'fallback') return '진입 실패 · 대체 화면'
  return '대기'
}

function GiftThiefTest() {
  const stageRef = useRef(null)
  const phaseRef = useRef('ready')
  const modeRef = useRef('idle')
  const userExitRef = useRef(false)
  const enteredAtRef = useRef(0)
  const [handheld, setHandheld] = useState(() => detectHandheld())
  const [phase, setPhase] = useState('ready')
  const [fullscreenMode, setFullscreenMode] = useState('idle')
  const [portrait, setPortrait] = useState(false)
  const [seenLandscape, setSeenLandscape] = useState(false)
  const [lockInfo, setLockInfo] = useState({
    supported: orientationLockSupported(),
    locked: false,
    reason: '',
  })
  const [notice, setNotice] = useState('')

  useEffect(() => {
    phaseRef.current = phase
  }, [phase])

  useEffect(() => {
    modeRef.current = fullscreenMode
  }, [fullscreenMode])

  const resetToPage = useCallback((message) => {
    setPhase('ready')
    setFullscreenMode('idle')
    setSeenLandscape(false)
    setPortrait(false)
    setLockInfo({
      supported: orientationLockSupported(),
      locked: false,
      reason: '',
    })
    enteredAtRef.current = 0
    if (message) {
      setNotice(message)
    }
  }, [])

  useEffect(() => {
    const syncHandheld = () => {
      if (phaseRef.current === 'ready') {
        setHandheld(detectHandheld())
      }
    }

    window.addEventListener('resize', syncHandheld)
    return () => window.removeEventListener('resize', syncHandheld)
  }, [])

  useEffect(() => {
    if (phase !== 'session') {
      return undefined
    }

    const syncOrientation = () => {
      const nextPortrait = handheld && readPortrait()
      setPortrait(nextPortrait)
      if (!nextPortrait) {
        setSeenLandscape(true)
      }
    }

    syncOrientation()
    window.addEventListener('resize', syncOrientation)
    window.addEventListener('orientationchange', syncOrientation)
    window.screen?.orientation?.addEventListener?.('change', syncOrientation)
    const portraitQuery = window.matchMedia('(orientation: portrait)')
    portraitQuery.addEventListener?.('change', syncOrientation)

    return () => {
      window.removeEventListener('resize', syncOrientation)
      window.removeEventListener('orientationchange', syncOrientation)
      window.screen?.orientation?.removeEventListener?.('change', syncOrientation)
      portraitQuery.removeEventListener?.('change', syncOrientation)
    }
  }, [handheld, phase])

  useEffect(() => {
    const onFullscreenChange = () => {
      if (getFullscreenElement()) {
        if (!enteredAtRef.current) {
          enteredAtRef.current = Date.now()
        }
        return
      }

      if (phaseRef.current !== 'session' || modeRef.current !== 'native' || userExitRef.current) {
        return
      }

      const elapsed = Date.now() - (enteredAtRef.current || Date.now())
      if (elapsed < 700) {
        modeRef.current = 'fallback'
        setFullscreenMode('fallback')
        setNotice('전체 화면이 바로 종료되어 화면을 채운 대체 모드로 전환했습니다.')
        return
      }

      resetToPage('전체 화면을 해제하고 페이지로 돌아왔습니다.')
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)
    document.addEventListener('webkitfullscreenchange', onFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange)
    }
  }, [resetToPage])

  useEffect(() => {
    if (fullscreenMode !== 'fallback') {
      return undefined
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        userExitRef.current = true
        resetToPage('전체 화면을 해제하고 페이지로 돌아왔습니다.')
        userExitRef.current = false
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [fullscreenMode, resetToPage])

  const handleStart = async () => {
    const stage = stageRef.current
    const nextHandheld = detectHandheld()
    const fullscreenResult = await requestStageFullscreen(stage)
    let nextLock = {
      supported: orientationLockSupported(),
      locked: false,
      reason: '',
    }

    if (
      shouldLockLandscape({
        fullscreenActive: fullscreenResult.ok,
        handheld: nextHandheld,
        orientationLockSupported: nextLock.supported,
      })
    ) {
      nextLock = await tryLockLandscape()
    } else if (!nextLock.supported) {
      nextLock = { supported: false, locked: false, reason: 'unsupported' }
    } else if (!fullscreenResult.ok) {
      nextLock = { ...nextLock, locked: false, reason: 'skipped' }
    } else {
      nextLock = { ...nextLock, locked: false, reason: 'desktop' }
    }

    const nextMode = fullscreenResult.ok ? 'native' : 'fallback'
    enteredAtRef.current = fullscreenResult.ok ? Date.now() : 0
    modeRef.current = nextMode
    setHandheld(nextHandheld)
    setLockInfo(nextLock)
    setFullscreenMode(nextMode)
    setSeenLandscape(false)
    setPortrait(nextHandheld && readPortrait())
    setPhase('session')
    setNotice(
      fullscreenResult.ok
        ? ''
        : '전체 화면 진입에 실패했습니다. 화면을 채운 대체 모드로 테스트를 계속합니다.',
    )
  }

  const handleExit = async () => {
    userExitRef.current = true
    await exitDocumentFullscreen()
    resetToPage('전체 화면을 해제하고 페이지로 돌아왔습니다.')
    userExitRef.current = false
  }

  const screenName = resolveGiftThiefScreen({
    phase,
    handheld,
    portrait,
    seenLandscape,
  })
  const showRotate = screenName === 'rotate' || screenName === 'pause'
  const showPause = screenName === 'pause'
  const stageClassName = [
    'gt-stage',
    handheld ? 'gt-stage--handheld' : 'gt-stage--desktop',
    phase === 'session' ? 'gt-stage--session' : '',
    fullscreenMode === 'fallback' ? 'gt-stage--fallback' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={`gt-page${handheld ? ' gt-page--handheld' : ' gt-page--desktop'}`}>
      <div className="gt-page__intro">
        <p className="gt-kicker">이벤트 · 테스트</p>
        <h1 className="gt-title">선물도둑 잡기</h1>
        <p className="gt-lead">
          성탄절 게임의 실행 환경만 확인하는 화면입니다. 게임 플레이와 점수 저장은 포함되지 않습니다.
        </p>
        {notice ? (
          <p className="gt-notice" role="status">
            {notice}
          </p>
        ) : null}
        <ul className="gt-support">
          <li>Fullscreen API: {fullscreenApiSupported() ? '지원' : '미지원'}</li>
          <li>Screen Orientation API: {orientationLockSupported() ? '지원' : '미지원'}</li>
        </ul>
      </div>

      <div
        ref={stageRef}
        className={stageClassName}
        data-screen={screenName}
        data-fullscreen={fullscreenMode}
      >
        {phase === 'ready' ? (
          <div className="gt-ready">
            <p className="gt-ready__label">{handheld ? '세로 화면' : '가로 테스트 영역'}</p>
            <button type="button" className="gt-button gt-button--primary" onClick={handleStart}>
              게임 시작
            </button>
            <p className="gt-ready__hint">시작을 누르면 전체 화면 전환을 요청합니다.</p>
          </div>
        ) : null}

        {showRotate ? (
          <div className="gt-gate" role="status" aria-live="polite">
            <p className="gt-gate__message">{showPause ? PAUSE_MESSAGE : ROTATE_MESSAGE}</p>
            <p className="gt-gate__note">{lockGuide(lockInfo)}</p>
            {fullscreenMode === 'fallback' && notice ? <p className="gt-gate__note">{notice}</p> : null}
            <button type="button" className="gt-button gt-button--ghost" onClick={handleExit}>
              전체 화면 해제
            </button>
          </div>
        ) : null}

        {phase === 'session' && !showRotate ? (
          <div className="gt-test">
            <p className="gt-test__badge">테스트 화면</p>
            <h2 className="gt-test__title">가로 실행 환경</h2>
            <p className="gt-test__copy">화면 방향과 전체 화면 전환을 확인하는 자리입니다.</p>
            <ul className="gt-status">
              <li>전체 화면: {fullscreenLabel(fullscreenMode)}</li>
              <li>방향 잠금: {lockLabel(lockInfo, handheld)}</li>
              <li>화면 방향: {handheld ? (portrait ? '세로' : '가로') : '가로(데스크톱)'}</li>
            </ul>
            {fullscreenMode === 'fallback' ? (
              <p className="gt-test__fallback">{notice}</p>
            ) : null}
            <button type="button" className="gt-button gt-button--ghost" onClick={handleExit}>
              전체 화면 해제
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default GiftThiefTest
