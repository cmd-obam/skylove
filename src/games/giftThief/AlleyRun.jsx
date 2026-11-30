import { useEffect, useRef, useState } from 'react'
import { applyKey, applyPointer, createInput, isJumpKey, isSlideKey } from './input.js'
import { createWorld, stepWorld } from './physics.js'
import { createView, drawAlley } from './render.js'
import './AlleyRun.css'

function HoldButton({ label, className, onDown, onUp }) {
  return (
    <button
      type="button"
      className={className}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        event.preventDefault()
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          // A pointer that cannot be captured still starts the action.
        }
        onDown()
      }}
      onPointerUp={(event) => {
        event.preventDefault()
        onUp()
      }}
      onPointerCancel={() => onUp()}
    >
      {label}
    </button>
  )
}

function AlleyRun({ suspended = false, showTouchControls = false, onExit }) {
  const rootRef = useRef(null)
  const canvasRef = useRef(null)
  const worldRef = useRef(null)
  const inputRef = useRef(createInput())
  const pausedRef = useRef(false)
  const suspendedRef = useRef(suspended)
  const showTouchRef = useRef(showTouchControls)
  const [hud, setHud] = useState({
    distance: 0,
    coins: 0,
    pose: 'run',
    hit: false,
    paused: false,
    suspended: false,
  })

  if (worldRef.current == null) {
    worldRef.current = createWorld()
  }

  useEffect(() => {
    suspendedRef.current = suspended
    showTouchRef.current = showTouchControls
  })

  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    let frameId = 0
    let last = performance.now()

    const blockTouchMove = (event) => {
      event.preventDefault()
    }

    const onKeyDown = (event) => {
      if (isJumpKey(event.key) || isSlideKey(event.key) || event.key === 'Escape') {
        event.preventDefault()
      }
      inputRef.current = applyKey(inputRef.current, event.key, true, event.repeat)
      if (event.key === 'Escape' && !event.repeat && !suspendedRef.current) {
        pausedRef.current = !pausedRef.current
        inputRef.current.pausePressed = false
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

      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawAlley(
        context,
        worldRef.current,
        createView(cssWidth, cssHeight, undefined, showTouchRef.current ? 0.68 : 0.84),
      )

      const world = worldRef.current
      const nextHud = {
        distance: Math.floor(world.distance),
        coins: world.coins,
        pose: world.pose,
        hit: world.hitFlash > 0,
        paused: pausedRef.current,
        suspended: suspendedRef.current,
      }
      setHud((current) =>
        current.distance === nextHud.distance &&
        current.coins === nextHud.coins &&
        current.pose === nextHud.pose &&
        current.hit === nextHud.hit &&
        current.paused === nextHud.paused &&
        current.suspended === nextHud.suspended
          ? current
          : nextHud,
      )

      frameId = requestAnimationFrame(frame)
    }

    root.addEventListener('touchmove', blockTouchMove, { passive: false })
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    frameId = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(frameId)
      root.removeEventListener('touchmove', blockTouchMove)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [])

  const togglePause = () => {
    if (suspendedRef.current) {
      return
    }
    pausedRef.current = !pausedRef.current
    setHud((current) => ({ ...current, paused: pausedRef.current }))
  }

  return (
    <div
      ref={rootRef}
      className="alley-run"
      data-pose={hud.pose}
      data-distance={hud.distance}
      data-coins={hud.coins}
      data-paused={hud.paused ? 'true' : 'false'}
      data-hit={hud.hit ? 'true' : 'false'}
      data-suspended={hud.suspended ? 'true' : 'false'}
    >
      <canvas ref={canvasRef} className="alley-run__canvas" aria-label="골목길 러닝" />
      <div className="alley-run__hud">
        <p className="alley-run__distance">{hud.distance} m</p>
        <p className="alley-run__coins">동전 {hud.coins}</p>
      </div>
      <button type="button" className="alley-run__pause" onClick={togglePause}>
        {hud.paused ? '계속' : '일시정지'}
      </button>
      {showTouchControls ? (
        <div className="alley-run__controls">
          <HoldButton
            label="슬라이딩"
            className="alley-run__slide"
            onDown={() => {
              inputRef.current = applyPointer(inputRef.current, 'slide', true)
            }}
            onUp={() => {
              inputRef.current = applyPointer(inputRef.current, 'slide', false)
            }}
          />
          <HoldButton
            label="점프"
            className="alley-run__jump"
            onDown={() => {
              inputRef.current = applyPointer(inputRef.current, 'jump', true)
            }}
            onUp={() => {}}
          />
        </div>
      ) : null}
      {hud.paused && !hud.suspended ? (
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
