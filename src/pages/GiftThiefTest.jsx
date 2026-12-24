import { useCallback, useEffect, useRef, useState } from 'react'
import AlleyRun from '@/games/giftThief/AlleyRun'
import GiftThiefGuide from '@/games/giftThief/GiftThiefGuide'
import GiftThiefRanking from '@/games/giftThief/GiftThiefRanking'
import GiftThiefStory from '@/games/giftThief/GiftThiefStory'
import mainScreenUrl from '@/games/giftThief/Main Screen.png'
import {
  GIFT_THIEF_ENDED_NOTICE,
  GIFT_THIEF_TITLE,
  applyGiftThiefPageMeta,
  giftThiefPlayOpen,
} from '@/data/giftThiefPromo'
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
  const [rankingOpen, setRankingOpen] = useState(false)

  useEffect(() => applyGiftThiefPageMeta(), [])

  useEffect(() => {
    phaseRef.current = phase
  }, [phase])

  useEffect(() => {
    if (phase !== 'ready') {
      setRankingOpen(false)
    }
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
    setNotice(message || '')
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

      modeRef.current = 'fallback'
      setFullscreenMode('fallback')
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)
    document.addEventListener('webkitfullscreenchange', onFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange)
    }
  }, [resetToPage])

  useEffect(() => {
    if (phase !== 'session') {
      return undefined
    }

    const previousOverflow = document.body.style.overflow
    document.body.classList.add('gt-game-active')
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.classList.remove('gt-game-active')
      document.body.style.overflow = previousOverflow
    }
  }, [phase])

  const handleStart = async () => {
    if (!giftThiefPlayOpen()) {
      return
    }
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
        : '전체 화면 진입에 실패했습니다. 화면을 채운 대체 모드로 게임을 계속합니다.',
    )
  }

  const handleExit = async () => {
    userExitRef.current = true
    await exitDocumentFullscreen()
    resetToPage()
    userExitRef.current = false
  }

  const playOpen = giftThiefPlayOpen()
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
    phase === 'guide' ? 'gt-stage--guide' : '',
    phase === 'story' ? 'gt-stage--story' : '',
    fullscreenMode === 'fallback' ? 'gt-stage--fallback' : '',
  ]
    .filter(Boolean)
    .join(' ')

  if (!playOpen) {
    return (
      <div className="gt-page gt-page--ranking">
        <div className="gt-column">
          <div className="gt-page__intro">
            <p className="gt-kicker">이벤트</p>
            <h1 className="gt-title">{GIFT_THIEF_TITLE} 랭킹</h1>
            <p className="gt-notice" role="status">
              {GIFT_THIEF_ENDED_NOTICE}
            </p>
          </div>
          <div className="gt-ranking-page">
            <GiftThiefRanking page />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`gt-page${handheld ? ' gt-page--handheld' : ' gt-page--desktop'}`}>
      <div className="gt-column">
        <div className="gt-page__intro">
          <p className="gt-kicker">이벤트</p>
          <h1 className="gt-title">{GIFT_THIEF_TITLE}</h1>
          {notice ? (
            <p className="gt-notice" role="status">
              {notice}
            </p>
          ) : null}
        </div>

        <div
          ref={stageRef}
          className={stageClassName}
          data-screen={screenName}
          data-fullscreen={fullscreenMode}
        >
          {phase === 'ready' ? (
            <div className="gt-ready">
              <div className="gt-ready__frame">
                <img className="gt-ready__art" src={mainScreenUrl} alt={GIFT_THIEF_TITLE} />
                <button
                  type="button"
                  className="gt-start"
                  tabIndex={rankingOpen ? -1 : 0}
                  onClick={() => setPhase('story')}
                >
                  게임 시작
                </button>
                <button
                  type="button"
                  className="gt-rank-icon"
                  aria-label="랭킹 보기"
                  title="랭킹 보기"
                  tabIndex={rankingOpen ? -1 : 0}
                  onClick={() => setRankingOpen(true)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M7 3h10v2h3v3.2a4.8 4.8 0 0 1-4.2 4.76A5 5 0 0 1 13 16.1V18h3v2H8v-2h3v-1.9a5 5 0 0 1-2.8-3.14A4.8 4.8 0 0 1 4 8.2V5h3V3zm.15 4H6.1A2.8 2.8 0 0 0 7.2 9.7c.05-.8.05-1.7-.05-2.7zm9.7 0c-.1 1-.1 1.9-.05 2.7A2.8 2.8 0 0 0 17.9 7h-1.05z"
                    />
                  </svg>
                </button>
                {rankingOpen ? (
                  <div
                    className="gt-ranking-layer"
                    onClick={() => setRankingOpen(false)}
                  >
                    <div
                      className="gt-ranking-layer__dialog"
                      role="dialog"
                      aria-label={`${GIFT_THIEF_TITLE} 랭킹`}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <GiftThiefRanking onClose={() => setRankingOpen(false)} />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {phase === 'story' ? <GiftThiefStory onDone={() => setPhase('guide')} /> : null}

          {phase === 'guide' ? (
            <GiftThiefGuide onStart={handleStart} onBack={() => setPhase('ready')} />
          ) : null}

          {phase === 'session' ? (
            <AlleyRun suspended={showRotate} showTouchControls={handheld} onExit={handleExit} />
          ) : null}

          {showRotate ? (
            <div className="gt-gate gt-gate--cover" role="status" aria-live="polite">
              <p className="gt-gate__message">{showPause ? PAUSE_MESSAGE : ROTATE_MESSAGE}</p>
              <p className="gt-gate__note">{lockGuide(lockInfo)}</p>
              {fullscreenMode === 'fallback' && notice ? <p className="gt-gate__note">{notice}</p> : null}
              <button type="button" className="gt-button gt-button--ghost" onClick={handleExit}>
                전체 화면 해제
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export default GiftThiefTest
