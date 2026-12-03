import { useEffect, useRef, useState } from 'react'
import { ALLEY_CONFIG, FEVER_COIN_GOAL } from './config.js'
import { applyKey, applyPointer, createInput, isJumpKey, isSlideKey } from './input.js'
import GiftThiefRanking from './GiftThiefRanking.jsx'
import { stepWorld } from './physics.js'
import { giftThiefScore, shouldSaveGiftThiefRun } from './score.js'
import { startAlleySession } from './session.js'
import { submitGiftThiefRun } from '@/services/giftThief/ranking.js'
import { createView, drawAlley } from './render.js'
import feverImage from './fever.png'
import './AlleyRun.css'

const FEVER_BANNER_MS = 1350
const feverBannerImage = new Image()
feverBannerImage.decoding = 'async'
feverBannerImage.src = feverImage

function idleHud(suspended) {
  return {
    distance: 0,
    coins: 0,
    pose: 'run',
    hit: false,
    paused: false,
    suspended,
    hearts: ALLEY_CONFIG.hearts,
    invulnerable: false,
    feverActive: false,
    feverCharge: 0,
    feverLeft: 0,
    immune: false,
    gameOver: false,
  }
}

function releaseInput(input) {
  return { ...input, jumpPressed: false, slideHeld: false }
}

function ArrowIcon({ direction }) {
  const up = direction === 'up'
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={up ? 'M12 5l7 8h-4.2V19h-5.6v-6H5l7-8z' : 'M12 19l-7-8h4.2V5h5.6v6H19l-7 8z'}
        fill="currentColor"
      />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 5h3.2v14H7V5zm6.8 0H17v14h-3.2V5z" fill="currentColor" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5.5v13l11-6.5-11-6.5z" fill="currentColor" />
    </svg>
  )
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 10.5L12 4l8 6.5V20h-5.2v-5.2H9.2V20H4V10.5z" fill="currentColor" />
    </svg>
  )
}

function RoundPad({ action, label, onDown, onUp }) {
  const [held, setHeld] = useState(false)

  const press = (event) => {
    event.preventDefault()
    setHeld(true)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // A pointer that cannot be captured still starts the action.
    }
    onDown()
  }

  const release = (event) => {
    if (event?.type === 'lostpointercapture' && event.buttons > 0) {
      return
    }
    event?.preventDefault?.()
    setHeld(false)
    onUp()
  }

  return (
    <button
      type="button"
      className={`alley-run__pad alley-run__pad--${action}${held ? ' is-down' : ''}`}
      aria-label={label}
      aria-pressed={held}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <ArrowIcon direction={action === 'jump' ? 'up' : 'down'} />
    </button>
  )
}

function GameOverScore({ distance, coins, record, onRetry }) {
  const score = giftThiefScore(distance, coins)
  const total = record?.success ? record.total : score?.total
  let status = '기록을 저장하는 중입니다.'
  if (record?.success) {
    status = record.rank == null ? '랭킹에 기록되었습니다.' : `${record.rank}위로 기록되었습니다.`
  } else if (record) {
    status = record.message
  }

  return (
    <div className="alley-run__score">
      <p>거리 {score?.distance ?? 0}m</p>
      <p>동전 {score?.coins ?? 0}</p>
      <p className="alley-run__score-total">총점 {total ?? '-'}</p>
      <p>{status}</p>
      {record && !record.success && record.code !== 'auth' ? (
        <button type="button" className="alley-run__menu-exit" onClick={onRetry}>
          다시 저장
        </button>
      ) : null}
    </div>
  )
}

function AlleyRun({ suspended = false, showTouchControls = false, onExit }) {
  const rootRef = useRef(null)
  const canvasRef = useRef(null)
  const worldRef = useRef(null)
  const inputRef = useRef(createInput())
  const pausedRef = useRef(false)
  const suspendedRef = useRef(suspended)
  const [hud, setHud] = useState(() => idleHud(false))
  const feverSeen = useRef(false)
  const bannerSeq = useRef(0)
  const runIdRef = useRef(null)
  const [feverBanner, setFeverBanner] = useState(null)
  const [runRecord, setRunRecord] = useState(null)
  const [rankingOpen, setRankingOpen] = useState(false)

  if (worldRef.current == null) {
    const session = startAlleySession()
    worldRef.current = session.world
    inputRef.current = session.input
    runIdRef.current = session.runId
  }

  useEffect(() => {
    if (!shouldSaveGiftThiefRun(hud.gameOver)) {
      return undefined
    }
    const runId = runIdRef.current
    let active = true
    submitGiftThiefRun({ runId, distance: hud.distance, coins: hud.coins }).then((result) => {
      if (active && runIdRef.current === runId) {
        setRunRecord(result)
      }
    })
    return () => {
      active = false
    }
  }, [hud.gameOver, hud.distance, hud.coins])

  useEffect(() => {
    suspendedRef.current = suspended
    if (suspended) {
      inputRef.current = releaseInput(inputRef.current)
    }
  })

  useEffect(() => {
    feverBannerImage.decode?.().catch(() => {})
  }, [])

  useEffect(() => {
    if (!hud.feverActive || hud.gameOver) {
      feverSeen.current = false
      setFeverBanner(null)
      return undefined
    }
    if (feverSeen.current) {
      return undefined
    }
    feverSeen.current = true
    bannerSeq.current += 1
    const id = bannerSeq.current
    setFeverBanner({ id })
    const timer = window.setTimeout(() => {
      setFeverBanner((current) => (current?.id === id ? null : current))
    }, FEVER_BANNER_MS)
    return () => {
      window.clearTimeout(timer)
      feverSeen.current = false
    }
  }, [hud.feverActive, hud.gameOver])

  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    let frameId = 0
    let last = performance.now()

    const blockTouchMove = (event) => {
      event.preventDefault()
    }

    const dropPointers = () => {
      inputRef.current = releaseInput(inputRef.current)
    }

    const onKeyDown = (event) => {
      if (isJumpKey(event.key) || isSlideKey(event.key) || event.key === 'Escape') {
        event.preventDefault()
      }
      inputRef.current = applyKey(inputRef.current, event.key, true, event.repeat)
      if (event.key === 'Escape' && !event.repeat && !suspendedRef.current) {
        pausedRef.current = !pausedRef.current
        inputRef.current = releaseInput(inputRef.current)
        setHud((current) => ({ ...current, paused: pausedRef.current }))
      }
    }

    const onKeyUp = (event) => {
      if (isSlideKey(event.key)) {
        event.preventDefault()
      }
      inputRef.current = applyKey(inputRef.current, event.key, false, false)
    }

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const cssWidth = Math.max(1, rect.width)
      const cssHeight = Math.max(1, rect.height)
      const bufferWidth = Math.floor(cssWidth * dpr)
      const bufferHeight = Math.floor(cssHeight * dpr)

      if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
        canvas.width = bufferWidth
        canvas.height = bufferHeight
      }

      const frozen = suspendedRef.current || pausedRef.current
      worldRef.current = stepWorld(
        worldRef.current,
        { ...inputRef.current, paused: frozen },
        frozen ? 0 : dt,
      )
      inputRef.current.jumpPressed = false
      inputRef.current.pausePressed = false
      if (frozen || worldRef.current.gameOver) {
        inputRef.current = releaseInput(inputRef.current)
      }

      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      const view = createView(cssWidth, cssHeight)
      view.feverFx = worldRef.current.feverActive && !frozen && !worldRef.current.gameOver
      drawAlley(context, worldRef.current, view)

      const world = worldRef.current
      const nextHud = {
        distance: Math.floor(world.distance),
        coins: world.coins,
        pose: world.pose,
        hit: world.hitFlash > 0,
        paused: pausedRef.current,
        suspended: suspendedRef.current,
        hearts: world.hearts,
        invulnerable: world.invulnerableTime > 0,
        feverActive: world.feverActive,
        feverCharge: world.feverCharge,
        feverLeft: Math.round(world.feverTimeLeft * 10) / 10,
        immune: world.projectileImmune,
        gameOver: world.gameOver,
      }
      setHud((current) =>
        current.distance === nextHud.distance &&
        current.coins === nextHud.coins &&
        current.pose === nextHud.pose &&
        current.hit === nextHud.hit &&
        current.paused === nextHud.paused &&
        current.suspended === nextHud.suspended &&
        current.hearts === nextHud.hearts &&
        current.invulnerable === nextHud.invulnerable &&
        current.feverActive === nextHud.feverActive &&
        current.feverCharge === nextHud.feverCharge &&
        current.feverLeft === nextHud.feverLeft &&
        current.immune === nextHud.immune &&
        current.gameOver === nextHud.gameOver
          ? current
          : nextHud,
      )

      frameId = requestAnimationFrame(frame)
    }

    root.addEventListener('touchmove', blockTouchMove, { passive: false })
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('orientationchange', dropPointers)
    frameId = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(frameId)
      root.removeEventListener('touchmove', blockTouchMove)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('orientationchange', dropPointers)
      dropPointers()
    }
  }, [])

  const restart = () => {
    const session = startAlleySession()
    worldRef.current = session.world
    inputRef.current = session.input
    runIdRef.current = session.runId
    pausedRef.current = false
    feverSeen.current = false
    bannerSeq.current += 1
    setFeverBanner(null)
    setRunRecord(null)
    setRankingOpen(false)
    setHud(idleHud(suspendedRef.current))
  }

  const togglePause = () => {
    if (suspendedRef.current) {
      return
    }
    inputRef.current = releaseInput(inputRef.current)
    pausedRef.current = !pausedRef.current
    setHud((current) => ({ ...current, paused: pausedRef.current }))
  }

  return (
    <div
      ref={rootRef}
      className={showTouchControls ? 'alley-run alley-run--touch' : 'alley-run'}
      data-pose={hud.pose}
      data-distance={hud.distance}
      data-coins={hud.coins}
      data-paused={hud.paused ? 'true' : 'false'}
      data-hit={hud.hit ? 'true' : 'false'}
      data-suspended={hud.suspended ? 'true' : 'false'}
      data-hearts={hud.hearts}
      data-invulnerable={hud.invulnerable ? 'true' : 'false'}
      data-fever={hud.feverActive ? 'true' : 'false'}
      data-fever-charge={hud.feverCharge}
      data-fever-left={hud.feverLeft}
      data-immune={hud.immune ? 'true' : 'false'}
      data-game-over={hud.gameOver ? 'true' : 'false'}
      data-fever-banner={feverBanner && hud.feverActive && !hud.gameOver ? 'true' : 'false'}
      data-fever-fx={hud.feverActive && !hud.paused && !hud.suspended && !hud.gameOver ? 'true' : 'false'}
    >
      <canvas ref={canvasRef} className="alley-run__canvas" aria-label="골목길 러닝" />
      {hud.gameOver ? null : (
      <div className="alley-run__hud">
        <div className="alley-run__status">
          <div className="alley-run__hearts" aria-label={`하트 ${hud.hearts}개`}>
            {Array.from({ length: ALLEY_CONFIG.hearts }, (_, index) => (
              <span key={index} className={index < hud.hearts ? 'is-full' : 'is-empty'}>
                ♥
              </span>
            ))}
          </div>
          <p className="alley-run__coins">
            <span className="alley-run__coin-icon" aria-hidden="true" />
            <span>{hud.coins}</span>
          </p>
        </div>
        <div className="alley-run__center">
          <p className="alley-run__distance">{hud.distance} m</p>
          {hud.feverActive ? (
            <p className="alley-run__fever">FEVER TIME {hud.feverLeft.toFixed(1)}</p>
          ) : (
            <div
              className="alley-run__gauge"
              role="meter"
              aria-label="피버 게이지"
              aria-valuemin={0}
              aria-valuemax={FEVER_COIN_GOAL}
              aria-valuenow={hud.feverCharge}
            >
              <span style={{ width: `${(hud.feverCharge / FEVER_COIN_GOAL) * 100}%` }} />
              <em>
                {hud.feverCharge}/{FEVER_COIN_GOAL}
              </em>
            </div>
          )}
        </div>
        <div className="alley-run__actions">
          <button
            type="button"
            className="alley-run__pause"
            aria-label={hud.paused ? '계속' : '일시정지'}
            onClick={togglePause}
          >
            {showTouchControls ? (hud.paused ? <PlayIcon /> : <PauseIcon />) : (hud.paused ? '계속' : '일시정지')}
          </button>
          <button type="button" className="alley-run__home" aria-label="홈" onClick={onExit}>
            {showTouchControls ? <HomeIcon /> : '홈'}
          </button>
        </div>
      </div>
      )}
      {showTouchControls && !hud.gameOver ? (
        <div className="alley-run__controls">
          <RoundPad
            action="jump"
            label="점프"
            onDown={() => {
              inputRef.current = applyPointer(inputRef.current, 'jump', true)
            }}
            onUp={() => {}}
          />
          <RoundPad
            action="slide"
            label="슬라이딩"
            onDown={() => {
              inputRef.current = applyPointer(inputRef.current, 'slide', true)
            }}
            onUp={() => {
              inputRef.current = applyPointer(inputRef.current, 'slide', false)
            }}
          />
        </div>
      ) : null}
      {feverBanner && hud.feverActive && !hud.gameOver ? (
        <div
          key={feverBanner.id}
          className={hud.paused || hud.suspended ? 'alley-run__fever-banner is-held' : 'alley-run__fever-banner'}
          data-fever-banner-id={feverBanner.id}
        >
          <span className="alley-run__fever-flash" />
          {Array.from({ length: 12 }, (_, index) => (
            <i key={index} style={{ '--i': index }} />
          ))}
          <img src={feverImage} alt="" draggable="false" />
        </div>
      ) : null}
      {hud.gameOver && !rankingOpen ? (
        <div className="alley-run__menu" role="dialog" aria-label="게임 오버">
          <p className="alley-run__menu-title">게임 오버</p>
          <GameOverScore
            distance={hud.distance}
            coins={hud.coins}
            record={runRecord}
            onRetry={() => {
              const runId = runIdRef.current
              setRunRecord(null)
              submitGiftThiefRun({ runId, distance: hud.distance, coins: hud.coins }).then((result) => {
                if (runIdRef.current === runId) setRunRecord(result)
              })
            }}
          />
          <button type="button" className="alley-run__menu-exit" onClick={() => setRankingOpen(true)}>
            랭킹 보기
          </button>
          <button type="button" className="alley-run__menu-restart" onClick={restart}>
            재시작
          </button>
          <button type="button" className="alley-run__menu-exit" onClick={onExit}>
            홈으로 이동
          </button>
        </div>
      ) : null}
      {hud.gameOver && rankingOpen ? (
        <div className="alley-run__menu alley-run__menu--rank" role="dialog" aria-label="선물도둑 잡기 랭킹">
          <GiftThiefRanking
            highlightRunId={runIdRef.current}
            distance={hud.distance}
            coins={hud.coins}
            record={runRecord}
            onClose={() => setRankingOpen(false)}
            onRestart={restart}
            onExit={onExit}
          />
        </div>
      ) : null}
      {hud.paused && !hud.suspended && !hud.gameOver ? (
        <div className="alley-run__menu" role="dialog" aria-label="일시정지">
          <p className="alley-run__menu-title">일시정지</p>
          <button type="button" className="alley-run__menu-resume" onClick={togglePause}>
            계속하기
          </button>
          <button type="button" className="alley-run__menu-exit" onClick={onExit}>
            나가기
          </button>
        </div>
      ) : null}
    </div>
  )
}

export default AlleyRun
