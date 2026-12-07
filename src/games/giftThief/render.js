import { ALLEY_CONFIG, CAUTION_SLIP, ROAD_GROUND_RATIO, RUNNER_COLORS, pixelsPerMeter, runnerCoat } from './config.js'
import { characterBox } from './physics.js'
import { doubleJumpFrame } from './doubleJumpAnim.js'
import { FOOTREST_LAYOUT, platformSpriteBox } from './platforms.js'
import { drawAlleyBackground } from './background.js'
import { churchBanners } from './churchPosters.js'
import { runShow } from './presentation.js'
import { slideFrameUnderOverhead, spritePixelScale } from './spriteScale.js'
import coinImageUrl from './coin.png'
import alley1111Url from './1111.png'
import alley2222Url from './2222.png'
import alley3333Url from './3333.png'
import alley4444Url from './4444.png'
import alley5555Url from './5555.png'
import mainUrl from './main.png'
import runUrl from './run.png'
import jumpUrl from './jump.png'
import jump2Url from './jump2.png'
import petUrl from './pet.png'
import canUrl from './can.png'
import clothingUrl from './Clothing.png'
import slidingUrl from './Sliding.png'
import footrestUrl from './Footrest.png'
import footrest2Url from './Footrest2.png'
import cautionUrl from './Caution Slip.png'
import churchPosterUrl from './Heavenly Love Church.png'
import giftUrl from './gift.png'

function loadSprite(url) {
  const image = new Image()
  image.decoding = 'async'
  image.src = url
  return image
}

const alleySprites = {
  1111: loadSprite(alley1111Url),
  2222: loadSprite(alley2222Url),
  3333: loadSprite(alley3333Url),
  4444: loadSprite(alley4444Url),
  5555: loadSprite(alley5555Url),
}
const mainSprite = loadSprite(mainUrl)
const runSprite = loadSprite(runUrl)
const jumpSprite = loadSprite(jumpUrl)
const jump2Sprite = loadSprite(jump2Url)
const petSprite = loadSprite(petUrl)
const canSprite = loadSprite(canUrl)
const clothingSprite = loadSprite(clothingUrl)
const slideSprite = loadSprite(slidingUrl)
const footrestSprite = loadSprite(footrestUrl)
const footrest2Sprite = loadSprite(footrest2Url)
const cautionSprite = loadSprite(cautionUrl)
const churchPosterSprite = loadSprite(churchPosterUrl)

const MAIN_FRAME = { x: 282, y: 79, w: 1032, h: 888, body: { x: 0, y: 0, w: 1032, h: 888 } }
const SHEET_PX = { main: 888, run: 350, jump: 324, jump2: 246, slide: 342 }
const RUN_FRAMES = [
  { x: 17, y: 193, w: 349, h: 355, body: { x: 0, y: 1, w: 349, h: 350 } },
  { x: 384, y: 193, w: 338, h: 355, body: { x: 0, y: 1, w: 338, h: 333 } },
  { x: 747, y: 193, w: 332, h: 355, body: { x: 0, y: 0, w: 332, h: 335 } },
  { x: 1109, y: 193, w: 324, h: 355, body: { x: 0, y: 6, w: 324, h: 346 } },
  { x: 1471, y: 193, w: 324, h: 355, body: { x: 0, y: 6, w: 324, h: 349 } },
  { x: 1831, y: 193, w: 325, h: 355, body: { x: 0, y: 6, w: 325, h: 345 } },
]
const JUMP_FRAMES = [
  { x: 28, y: 124, w: 318, h: 459, body: { x: 0, y: 136, w: 318, h: 323 } },
  { x: 379, y: 124, w: 323, h: 459, body: { x: 0, y: 128, w: 323, h: 331 } },
  { x: 738, y: 124, w: 318, h: 459, body: { x: 0, y: 62, w: 318, h: 324 } },
  { x: 1090, y: 124, w: 334, h: 459, body: { x: 0, y: 0, w: 334, h: 302 } },
  { x: 1456, y: 124, w: 330, h: 459, body: { x: 0, y: 58, w: 330, h: 327 } },
  { x: 1814, y: 124, w: 325, h: 459, body: { x: 0, y: 141, w: 325, h: 318 } },
]
const JUMP2_FRAMES = [
  { x: 13, y: 296, w: 245, h: 246, body: { x: 0, y: 0, w: 245, h: 246 } },
  { x: 278, y: 314, w: 236, h: 229, body: { x: 0, y: 0, w: 236, h: 229 } },
  { x: 527, y: 224, w: 248, h: 259, body: { x: 0, y: 0, w: 248, h: 259 } },
  { x: 799, y: 220, w: 261, h: 228, body: { x: 0, y: 0, w: 261, h: 228 } },
  { x: 1101, y: 218, w: 245, h: 254, body: { x: 0, y: 0, w: 245, h: 254 } },
  { x: 1357, y: 227, w: 264, h: 228, body: { x: 0, y: 0, w: 264, h: 228 } },
  { x: 1639, y: 260, w: 241, h: 253, body: { x: 0, y: 0, w: 241, h: 253 } },
  { x: 1916, y: 296, w: 245, h: 247, body: { x: 0, y: 0, w: 245, h: 247 } },
]
const PET_CROP = { x: 227, y: 101, w: 865, h: 999 }
const CAN_CROP = { x: 226, y: 96, w: 862, h: 1011 }
const CLOTHING_CROP = { x: 218, y: 84, w: 867, h: 993 }
const SLIDE_FRAMES = [
  { x: 12, y: 183, w: 331, h: 342, body: { x: 0, y: 0, w: 331, h: 342 } },
  { x: 356, y: 183, w: 313, h: 342, body: { x: 0, y: 48, w: 313, h: 281 } },
  { x: 708, y: 183, w: 345, h: 342, body: { x: 0, y: 78, w: 345, h: 252 } },
  { x: 1080, y: 183, w: 374, h: 342, body: { x: 0, y: 115, w: 374, h: 214 } },
  { x: 1480, y: 183, w: 321, h: 342, body: { x: 0, y: 74, w: 321, h: 256 } },
  { x: 1826, y: 183, w: 331, h: 342, body: { x: 0, y: 0, w: 331, h: 342 } },
]
const SLIDE_ENTER = [0, 1]
const SLIDE_HOLD = [2, 3, 4]
const SLIDE_EXIT_FRAME = 5
const SLIDE_FRAME_TIME = 0.07
const FOOTREST_CROP = FOOTREST_LAYOUT.footrest.crop
const FOOTREST2_CROP = FOOTREST_LAYOUT.footrest2.crop

const coinSprite = new Image()
coinSprite.decoding = 'async'
coinSprite.src = coinImageUrl
const giftSprite = loadSprite(giftUrl)

const COIN_CROP = { x: 334, y: 91, size: 866 }
const GIFT_CROP = { x: 313, y: 264, w: 628, h: 639 }

export function createView(width, height, config = ALLEY_CONFIG, groundRatio = ROAD_GROUND_RATIO) {
  const ppm = pixelsPerMeter(width, height, config)
  const groundY = height * groundRatio

  return { width, height, ppm, groundY }
}

export function worldBoxToScreen(box, distance, view) {
  const width = box.w * view.ppm
  const height = box.h * view.ppm
  const x = (box.x - distance) * view.ppm
  const bottom = view.groundY - box.y * view.ppm

  return { x, y: bottom - height, w: width, h: height }
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawBackground(ctx, world, view) {
  drawAlleyBackground(ctx, world, view, alleySprites)
}

function drawChurchPosters(ctx, world, view) {
  if (!spriteReady(churchPosterSprite)) {
    return
  }

  for (const banner of churchBanners(view, world?.distance || 0)) {
    ctx.drawImage(churchPosterSprite, banner.x, banner.y, banner.w, banner.h)
  }
}

function spriteReady(image) {
  return image.complete && image.naturalWidth > 0
}

/** Street panels and the runner must be decoded before the start count. */
export function alleyAssetsReady() {
  const streets = Object.values(alleySprites).every(spriteReady)
  return streets && spriteReady(runSprite) && spriteReady(mainSprite) && spriteReady(coinSprite) && spriteReady(giftSprite)
}

function drawCropped(ctx, image, crop, x, y, w, h) {
  ctx.drawImage(image, crop.x, crop.y, crop.w, crop.h, x, y, w, h)
}

function drawTrash(ctx, rect) {
  ctx.fillStyle = '#2f6a45'
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6)
  ctx.fill()
  ctx.fillStyle = '#214c31'
  ctx.fillRect(rect.x - rect.w * 0.06, rect.y, rect.w * 1.12, rect.h * 0.16)
}

function drawRecycling(ctx, rect) {
  ctx.fillStyle = '#2d74c4'
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5)
  ctx.fill()
  ctx.fillStyle = '#f4f7fb'
  ctx.fillRect(rect.x + rect.w * 0.18, rect.y + rect.h * 0.22, rect.w * 0.64, rect.h * 0.12)
  ctx.fillRect(rect.x + rect.w * 0.42, rect.y + rect.h * 0.18, rect.w * 0.16, rect.h * 0.42)
}

function drawClothing(ctx, rect) {
  ctx.fillStyle = '#c47a32'
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 4)
  ctx.fill()
  ctx.fillStyle = '#8d541c'
  ctx.fillRect(rect.x + rect.w * 0.22, rect.y + rect.h * 0.18, rect.w * 0.56, rect.h * 0.1)
  ctx.fillStyle = '#f6e2c4'
  ctx.fillRect(rect.x + rect.w * 0.3, rect.y + rect.h * 0.38, rect.w * 0.4, rect.h * 0.16)
}

function drawWire(ctx, rect, view) {
  const bandTop = rect.y
  const bandHeight = Math.min(rect.h, view.ppm * 0.28)
  ctx.fillStyle = '#66717c'
  ctx.fillRect(rect.x, bandTop, 8, view.groundY - bandTop)
  ctx.fillRect(rect.x + rect.w - 8, bandTop, 8, view.groundY - bandTop)
  ctx.fillStyle = '#3e4650'
  ctx.fillRect(rect.x, bandTop, rect.w, bandHeight)
  ctx.strokeStyle = '#d7dde3'
  ctx.lineWidth = 2
  ctx.beginPath()
  const twists = Math.max(4, Math.floor(rect.w / 16))
  for (let index = 0; index <= twists; index += 1) {
    const x = rect.x + (rect.w * index) / twists
    const y = bandTop + (index % 2 === 0 ? 4 : bandHeight - 4)
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}

function drawObstacle(ctx, obstacle, distance, view) {
  if (obstacle.type === 'wire' && spriteReady(cautionSprite)) {
    const crop = CAUTION_SLIP.crop
    const visual = {
      x: obstacle.x,
      y: 0,
      w: obstacle.w,
      h: obstacle.w * (crop.h / crop.w),
    }
    const rect = worldBoxToScreen(visual, distance, view)
    if (rect.x > view.width + 40 || rect.x + rect.w < -40) {
      return
    }
    drawCropped(ctx, cautionSprite, crop, rect.x, rect.y, rect.w, rect.h)
    return
  }

  const visual =
    obstacle.kind === 'overhead'
      ? { ...obstacle, h: 0.28 }
      : obstacle
  const rect = worldBoxToScreen(visual, distance, view)
  if (rect.x > view.width + 40 || rect.x + rect.w < -40) {
    return
  }

  if (obstacle.type === 'trash' && spriteReady(canSprite)) drawCropped(ctx, canSprite, CAN_CROP, rect.x, rect.y, rect.w, rect.h)
  else if (obstacle.type === 'recycling' && spriteReady(petSprite)) drawCropped(ctx, petSprite, PET_CROP, rect.x, rect.y, rect.w, rect.h)
  else if (obstacle.type === 'clothing' && spriteReady(clothingSprite)) drawCropped(ctx, clothingSprite, CLOTHING_CROP, rect.x, rect.y, rect.w, rect.h)
  else if (obstacle.type === 'trash') drawTrash(ctx, rect)
  else if (obstacle.type === 'recycling') drawRecycling(ctx, rect)
  else if (obstacle.type === 'clothing') drawClothing(ctx, rect)
  else drawWire(ctx, rect, view)
}

function drawPlatform(ctx, platform, distance, view) {
  const visual = platformSpriteBox(platform)
  const rect = worldBoxToScreen(visual, distance, view)
  if (rect.x > view.width + 40 || rect.x + rect.w < -40) {
    return
  }
  const sprite = platform.type === 'footrest2' ? footrest2Sprite : footrestSprite
  const crop = platform.type === 'footrest2' ? FOOTREST2_CROP : FOOTREST_CROP
  if (!spriteReady(sprite)) {
    return
  }
  drawCropped(ctx, sprite, crop, rect.x, rect.y, rect.w, rect.h)
}

function drawCoin(ctx, coin, distance, view, time) {
  const rect = worldBoxToScreen(coin, distance, view)
  if (rect.x > view.width + 20 || rect.x + rect.w < -20) {
    return
  }

  const cx = rect.x + rect.w / 2
  const cy = rect.y + rect.h / 2
  const pulse = 0.96 + Math.sin(time * 6 + coin.x) * 0.04
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(pulse, pulse)
  if (view.feverFx) {
    ctx.strokeStyle = 'rgba(255, 236, 170, 0.9)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, rect.w * 0.78, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#fff4c4'
    for (let index = 0; index < 4; index += 1) {
      const angle = time * 5 + index * (Math.PI / 2) + coin.x
      ctx.fillRect(Math.cos(angle) * rect.w * 0.95 - 1.5, Math.sin(angle) * rect.h * 0.95 - 1.5, 3, 3)
    }
  }
  if (coin.type === 'gift' && spriteReady(giftSprite)) {
    const w = rect.w * 1.7
    const h = w * (GIFT_CROP.h / GIFT_CROP.w)
    ctx.drawImage(giftSprite, GIFT_CROP.x, GIFT_CROP.y, GIFT_CROP.w, GIFT_CROP.h, -w / 2, -h / 2, w, h)
  } else if (coinSprite.complete && coinSprite.naturalWidth > 0) {
    ctx.drawImage(
      coinSprite,
      COIN_CROP.x,
      COIN_CROP.y,
      COIN_CROP.size,
      COIN_CROP.size,
      -rect.w / 2,
      -rect.h / 2,
      rect.w,
      rect.h,
    )
  } else {
    ctx.fillStyle = '#f0c14a'
    ctx.beginPath()
    ctx.arc(0, 0, rect.w / 2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function overlapsOverhead(world) {
  const box = characterBox(world, ALLEY_CONFIG)
  return (world.obstacles || []).some((obstacle) => (
    obstacle.kind === 'overhead'
    && box.x < obstacle.x + obstacle.w
    && box.x + box.w > obstacle.x
  ))
}

function slidePicture(world, frameIndex) {
  const safeIndex = slideFrameUnderOverhead(frameIndex, overlapsOverhead(world))
  return { image: slideSprite, crop: SLIDE_FRAMES[safeIndex], sheetPx: SHEET_PX.slide }
}

function slideSantaFrame(world) {
  if (!spriteReady(slideSprite)) {
    return null
  }
  if (world.pose === 'slide') {
    runShow.slideWasActive = true
    runShow.slideExitStarted = null
    if (runShow.slideAnimStarted == null || world.elapsed < runShow.slideAnimStarted) {
      runShow.slideAnimStarted = world.elapsed
    }
    const elapsed = world.elapsed - runShow.slideAnimStarted
    const enterEnd = SLIDE_ENTER.length * SLIDE_FRAME_TIME
    let frameIndex
    if (elapsed < enterEnd) {
      frameIndex = SLIDE_ENTER[Math.min(SLIDE_ENTER.length - 1, Math.floor(elapsed / SLIDE_FRAME_TIME))]
    } else {
      const holdElapsed = elapsed - enterEnd
      frameIndex = SLIDE_HOLD[Math.floor(holdElapsed / SLIDE_FRAME_TIME) % SLIDE_HOLD.length]
    }
    return slidePicture(world, frameIndex)
  }
  if (runShow.slideWasActive) {
    if (runShow.slideExitStarted == null || world.elapsed < runShow.slideExitStarted) {
      runShow.slideExitStarted = world.elapsed
    }
    const exitElapsed = world.elapsed - runShow.slideExitStarted
    if (exitElapsed < SLIDE_FRAME_TIME) {
      return slidePicture(world, SLIDE_EXIT_FRAME)
    }
    runShow.slideWasActive = false
    runShow.slideAnimStarted = null
    runShow.slideExitStarted = null
  }
  return null
}

function santaFrame(world) {
  const sliding = slideSantaFrame(world)
  if (sliding) {
    return sliding
  }
  if (world.pose !== 'double') {
    runShow.doubleJumpStarted = null
  } else if (spriteReady(jump2Sprite)) {
    if (runShow.doubleJumpStarted == null || world.elapsed < runShow.doubleJumpStarted) {
      runShow.doubleJumpStarted = world.elapsed
    }
    const frame = doubleJumpFrame(world.elapsed, runShow.doubleJumpStarted)
    if (frame != null) {
      return { image: jump2Sprite, crop: JUMP2_FRAMES[frame], sheetPx: SHEET_PX.jump2 }
    }
  }
  if (world.pose === 'jump' && spriteReady(jumpSprite)) {
    const crop = JUMP_FRAMES[Math.floor(world.elapsed * 12) % JUMP_FRAMES.length]
    return { image: jumpSprite, crop, sheetPx: SHEET_PX.jump }
  }
  if (world.pose === 'double' && spriteReady(jumpSprite)) {
    const bank = world.vy > 0 ? [0, 1, 2] : [3, 4, 5]
    const crop = JUMP_FRAMES[bank[Math.floor(world.elapsed * 12) % bank.length]]
    return { image: jumpSprite, crop, sheetPx: SHEET_PX.jump }
  }
  if (world.onGround && spriteReady(runSprite)) {
    const crop = RUN_FRAMES[Math.floor(world.distance * 3) % RUN_FRAMES.length]
    return { image: runSprite, crop, sheetPx: SHEET_PX.run }
  }
  if (spriteReady(mainSprite)) {
    return { image: mainSprite, crop: MAIN_FRAME, sheetPx: SHEET_PX.main }
  }
  return null
}

function drawRunner(ctx, world, view) {
  const box = characterBox(world, ALLEY_CONFIG)
  const rect = worldBoxToScreen(box, world.distance, view)
  const sliding = world.pose === 'slide'
  const coat = runnerCoat()
  if (view.feverFx) {
    drawRunnerHalo(ctx, rect)
  }
  ctx.save()
  ctx.translate(rect.x, rect.y + rect.h)
  if (world.invulnerableTime > 0 && Math.floor(world.elapsed * 14) % 2 === 0) {
    ctx.globalAlpha = 0.28
  }

  if (world.hitFlash > 0) {
    ctx.fillStyle = `rgba(255, 90, 90, ${Math.min(0.45, world.hitFlash)})`
    ctx.fillRect(-6, -rect.h - 8, rect.w + 12, rect.h + 16)
  }

  const santa = santaFrame(world)
  if (santa) {
    const body = santa.crop.body || { x: 0, y: 0, w: santa.crop.w, h: santa.crop.h }
    const scale = spritePixelScale(santa.sheetPx || body.h) * view.ppm
    const cropLeft = rect.w / 2 - (body.x + body.w / 2) * scale
    const cropTop = -(body.y + body.h) * scale
    drawCropped(
      ctx,
      santa.image,
      santa.crop,
      cropLeft,
      cropTop,
      santa.crop.w * scale,
      santa.crop.h * scale,
    )
  } else if (sliding) {
    ctx.fillStyle = coat
    roundRect(ctx, 0, -rect.h, rect.w, rect.h, 8)
    ctx.fill()
    ctx.fillStyle = RUNNER_COLORS.skin
    ctx.beginPath()
    ctx.arc(rect.w * 0.78, -rect.h * 0.55, Math.min(rect.h * 0.34, rect.w * 0.22), 0, Math.PI * 2)
    ctx.fill()
  } else {
    const stride = world.onGround ? Math.sin(world.distance * 7) * rect.h * 0.05 : 0
    ctx.fillStyle = RUNNER_COLORS.legs
    ctx.fillRect(rect.w * 0.18, -rect.h * 0.46, rect.w * 0.22, rect.h * 0.46 + stride)
    ctx.fillRect(rect.w * 0.58, -rect.h * 0.46, rect.w * 0.22, rect.h * 0.46 - stride)
    ctx.fillStyle = coat
    roundRect(ctx, rect.w * 0.08, -rect.h * 0.92, rect.w * 0.84, rect.h * 0.52, 8)
    ctx.fill()
    ctx.fillStyle = RUNNER_COLORS.skin
    ctx.beginPath()
    ctx.arc(rect.w * 0.5, -rect.h + rect.w * 0.34, rect.w * 0.32, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = RUNNER_COLORS.hat
    ctx.fillRect(rect.w * 0.16, -rect.h - rect.w * 0.08, rect.w * 0.68, rect.h * 0.08)
  }

  ctx.restore()

  if (world.hitFlash > 0.05) {
    ctx.fillStyle = '#ffd0d0'
    ctx.font = `700 ${Math.max(40, rect.h * 0.55)}px sans-serif`
    ctx.textAlign = 'left'
    ctx.fillText('충돌', rect.x + rect.w + 8, rect.y)
  }
}

const FEVER_MOTE_LIMIT = 14
const FEVER_SPARK_LIMIT = 8

function resetFeverVisuals() {
  runShow.feverMotes.length = 0
  runShow.feverSparks.length = 0
  runShow.feverCoinSeen = new Map()
  runShow.feverClock = null
}

function feverStep(world) {
  if (runShow.feverClock == null) {
    runShow.feverClock = world.elapsed
    return 0
  }
  const dt = Math.min(0.05, Math.max(0, world.elapsed - runShow.feverClock))
  runShow.feverClock = world.elapsed
  return dt
}

function drawEdgeGlow(ctx, view) {
  const { width, height } = view
  const edge = Math.max(18, Math.min(width, height) * 0.06)
  const paint = (gradient, x, y, w, h) => {
    ctx.fillStyle = gradient
    ctx.fillRect(x, y, w, h)
  }
  const top = ctx.createLinearGradient(0, 0, 0, edge)
  top.addColorStop(0, 'rgba(255, 208, 90, 0.34)')
  top.addColorStop(1, 'rgba(255, 208, 90, 0)')
  paint(top, 0, 0, width, edge)
  const bottom = ctx.createLinearGradient(0, height - edge, 0, height)
  bottom.addColorStop(0, 'rgba(255, 208, 90, 0)')
  bottom.addColorStop(1, 'rgba(255, 208, 90, 0.28)')
  paint(bottom, 0, height - edge, width, edge)
  const left = ctx.createLinearGradient(0, 0, edge, 0)
  left.addColorStop(0, 'rgba(255, 196, 70, 0.3)')
  left.addColorStop(1, 'rgba(255, 196, 70, 0)')
  paint(left, 0, 0, edge, height)
  const right = ctx.createLinearGradient(width - edge, 0, width, 0)
  right.addColorStop(0, 'rgba(255, 196, 70, 0)')
  right.addColorStop(1, 'rgba(255, 196, 70, 0.3)')
  paint(right, width - edge, 0, edge, height)
}

function drawSpeedLines(ctx, world, view) {
  const spanBase = Math.min(120, view.width * 0.16)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.strokeStyle = 'rgba(255, 228, 150, 0.38)'
  ctx.lineWidth = 2
  for (let index = 0; index < 7; index += 1) {
    const span = spanBase + (index % 3) * 18
    const y = view.height * (0.16 + index * 0.09)
    const travel = (world.distance * view.ppm * 1.35 + index * span * 1.7) % (view.width + span)
    const x = view.width + span - travel
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x - span, y)
    ctx.stroke()
  }
  ctx.restore()
}

function drawFeverMotes(ctx, world, view, dt) {
  if (runShow.feverMotes.length < FEVER_MOTE_LIMIT && world.elapsed * 10 % 1 < dt * 10 + 0.15) {
    runShow.feverMotes.push({
      x: view.width + 8,
      y: view.height * (0.12 + ((runShow.feverMotes.length * 37) % 70) / 100),
      speed: 180 + (runShow.feverMotes.length % 5) * 40,
      size: 2 + (runShow.feverMotes.length % 3),
    })
  }
  ctx.fillStyle = 'rgba(255, 220, 120, 0.75)'
  for (let index = runShow.feverMotes.length - 1; index >= 0; index -= 1) {
    const mote = runShow.feverMotes[index]
    mote.x -= mote.speed * dt
    if (mote.x < -8) {
      runShow.feverMotes.splice(index, 1)
      continue
    }
    ctx.fillRect(mote.x, mote.y, mote.size, mote.size)
  }
}

function drawRunnerHalo(ctx, rect) {
  const cx = rect.x + rect.w / 2
  const cy = rect.y + rect.h * 0.42
  const radius = Math.max(rect.w, rect.h) * 1.45
  const glow = ctx.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius)
  glow.addColorStop(0, 'rgba(255, 214, 96, 0.36)')
  glow.addColorStop(1, 'rgba(255, 214, 96, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fill()
}

function drawCoinBursts(ctx, world, view, dt) {
  const present = new Set()
  for (const coin of world.coinItems) {
    present.add(coin.id)
    runShow.feverCoinSeen.set(coin.id, { x: coin.x, y: coin.y + coin.h / 2 })
  }
  for (const [id, spot] of runShow.feverCoinSeen) {
    if (present.has(id)) {
      continue
    }
    runShow.feverCoinSeen.delete(id)
    if (spot.x > world.distance && runShow.feverSparks.length < FEVER_SPARK_LIMIT) {
      runShow.feverSparks.push({ ...spot, age: 0 })
    }
  }
  ctx.save()
  for (let index = runShow.feverSparks.length - 1; index >= 0; index -= 1) {
    const spark = runShow.feverSparks[index]
    spark.age += dt
    if (spark.age > 0.42) {
      runShow.feverSparks.splice(index, 1)
      continue
    }
    const rect = worldBoxToScreen({ x: spark.x, y: spark.y, w: 0, h: 0 }, world.distance, view)
    const alpha = 1 - spark.age / 0.42
    ctx.globalAlpha = alpha
    ctx.fillStyle = '#ffe7a1'
    for (let ray = 0; ray < 5; ray += 1) {
      const angle = ray * ((Math.PI * 2) / 5) + spark.age * 6
      const reach = 8 + spark.age * 46
      ctx.fillRect(rect.x + Math.cos(angle) * reach, rect.y + Math.sin(angle) * reach, 3, 3)
    }
  }
  ctx.restore()
}

function drawFeverVisuals(ctx, world, view) {
  if (!view.feverFx) {
    resetFeverVisuals()
    return
  }
  const dt = feverStep(world)
  drawEdgeGlow(ctx, view)
  drawSpeedLines(ctx, world, view)
  drawFeverMotes(ctx, world, view, dt)
  drawCoinBursts(ctx, world, view, dt)
}

export function drawAlley(ctx, world, view) {
  const shake = world.hitFlash > 0 ? Math.sin(world.elapsed * 40) * 4 * (world.hitFlash / 0.4) : 0
  ctx.clearRect(0, 0, view.width, view.height)
  ctx.save()
  ctx.translate(shake, 0)
  drawBackground(ctx, world, view)
  drawChurchPosters(ctx, world, view)

  for (const platform of world.platforms || []) {
    drawPlatform(ctx, platform, world.distance, view)
  }

  for (const obstacle of world.obstacles) {
    drawObstacle(ctx, obstacle, world.distance, view)
  }

  for (const coin of world.coinItems) {
    drawCoin(ctx, coin, world.distance, view, world.elapsed)
  }

  drawRunner(ctx, world, view)
  for (const obstacle of world.obstacles) {
    if (obstacle.kind === 'overhead') {
      drawObstacle(ctx, obstacle, world.distance, view)
    }
  }
  drawFeverVisuals(ctx, world, view)
  ctx.restore()
}
